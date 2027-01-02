import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { DEFAULT_NEGATIVE } from "@/lib/portrait-negative";
import { BARE_LORI, rejectPortraitText } from "@/lib/portrait-guard";
import { drawBrief, isTraitCat, noteFor, pictureNotes, stripPictureNotes, writerLine } from "@/lib/portrait-gloss";
import { fallbackPose, poseNudge, poseRedo, poseSpecified } from "@/lib/portrait-pose";
import { addPortraitUse } from "@/lib/usage.functions";

type Side = "omote" | "ura" | "chaotic";
type Mode = "omote" | "ura" | "chaotic" | "mix";
type CardIn = { name: string; cat: string; side: Side; note?: string; noted?: boolean };

const SIDES: Side[] = ["omote", "ura", "chaotic"];
const MODES: Mode[] = ["omote", "ura", "chaotic", "mix"];

function asRedraw(input: { redraw?: string; shift?: boolean }): "" | "same" | "motifs" | "shift" {
  if (input?.redraw === "same" || input?.redraw === "motifs" || input?.redraw === "shift") return input.redraw;
  if (input?.shift === true) return "shift";
  return "";
}

const globalRef = globalThis as typeof globalThis & {
  __attrPortraitStash?: Map<string, { bytes: Uint8Array; mime: string; url: string }>;
};
const stashed = (globalRef.__attrPortraitStash ??= new Map());

export type JobNote = (label: string, weight: number) => void;

function band(note: JobNote | undefined, from: number, to: number): JobNote | undefined {
  if (!note) return undefined;
  return (label, weight) => note(label, from + (to - from) * Math.min(1, Math.max(0, weight)));
}

function startOfJstDay() {
  const shifted = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - 9 * 60 * 60 * 1000);
}

const PORTRAIT_LIMITS = { mineHour: 5, mineDay: 24, allHour: 8, allDay: 40 };

type QuotaRow = {
  user_hour: number;
  all_hour: number;
  user_day: number;
  all_day: number;
  last_at: string | null;
};

async function quotaRow(userId: string | null): Promise<QuotaRow> {
  const sql = await getSql();
  const today = startOfJstDay();
  const who = userId ?? "";
  await sql`delete from portrait_uses where created_at < now() - interval '2 days'`;
  const [row] = await sql<QuotaRow>`
    select
      count(*) filter (where user_id = ${who} and created_at > now() - interval '1 hour') as user_hour,
      count(*) filter (where created_at > now() - interval '1 hour') as all_hour,
      count(*) filter (where user_id = ${who} and created_at >= ${today}) as user_day,
      count(*) filter (where created_at >= ${today}) as all_day,
      max(created_at) filter (where user_id = ${who}) as last_at
    from portrait_uses
  `;
  return row ?? { user_hour: 0, all_hour: 0, user_day: 0, all_day: 0, last_at: null };
}

async function takeSlot(userId: string) {
  const row = await quotaRow(userId);
  const last = row.last_at ? new Date(row.last_at).getTime() : 0;
  if (last && Date.now() - last < 20_000) return { ok: false as const, error: "直前の生成から20秒経っていません。" };
  if (Number(row.user_hour) >= PORTRAIT_LIMITS.mineHour) {
    return { ok: false as const, error: `1時間の上限（${PORTRAIT_LIMITS.mineHour}枚）を超えています。` };
  }
  if (Number(row.user_day) >= PORTRAIT_LIMITS.mineDay) {
    return { ok: false as const, error: `今日の上限（${PORTRAIT_LIMITS.mineDay}枚）を超えています。日付が変わると戻ります。` };
  }
  if (Number(row.all_hour) >= PORTRAIT_LIMITS.allHour) {
    return { ok: false as const, error: `全体の1時間上限（${PORTRAIT_LIMITS.allHour}枚）に達しています。` };
  }
  if (Number(row.all_day) >= PORTRAIT_LIMITS.allDay) {
    return { ok: false as const, error: `全体の1日上限（${PORTRAIT_LIMITS.allDay}枚）に達しています。` };
  }
  const sql = await getSql();
  const [inserted] = await sql<{ id: number }>`
    insert into portrait_uses (user_id) values (${userId}) returning id
  `;
  return { ok: true as const, id: Number(inserted?.id) };
}

const optionalUser = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const { getBearerToken } = await import("@/lib/auth/client");
    return next({ sendContext: { bearerToken: getBearerToken() ?? undefined } });
  })
  .server(async ({ next, context }) => {
    const { getSessionUser } = await import("@/lib/auth/verify.server");
    const user = await getSessionUser(context.bearerToken).catch(() => null);
    return next({ context: { userId: user?.id ?? null } });
  });

export const portraitQuota = createServerFn({ method: "POST" })
  .middleware([optionalUser])
  .handler(async ({ context }) => {
    const row = await quotaRow(context.userId);
    return {
      signedIn: Boolean(context.userId),
      mineHour: context.userId ? Number(row.user_hour) : null,
      mineDay: context.userId ? Number(row.user_day) : null,
      allHour: Number(row.all_hour),
      allDay: Number(row.all_day),
      limits: PORTRAIT_LIMITS,
    };
  });

async function releaseSlot(id: number) {
  if (!id) return;
  const sql = await getSql();
  await sql`delete from portrait_uses where id = ${id}`;
}

async function stashImage(userId: string, url: string) {
  try {
    const img = await fetch(url);
    if (!img.ok) return false;
    const mime = (img.headers.get("content-type") || "image/png").split(";")[0].trim();
    if (!mime.startsWith("image/")) return false;
    const bytes = new Uint8Array(await img.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > 16_000_000) return false;
    stashed.set(userId, { bytes, mime, url });
    return true;
  } catch {
    return false;
  }
}
function clean(value: string, max: number) {
  return value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max);
}

function failureDetail(raw: string) {
  let detail = "";
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object") {
      const body = parsed as { error?: unknown; message?: unknown };
      const err = body.error ?? body.message;
      if (typeof err === "string") detail = err;
      else if (err && typeof err === "object") {
        const rec = err as { message?: unknown; code?: unknown };
        detail = [rec.message, rec.code].filter((part) => typeof part === "string").join(" / ");
      }
    } else if (typeof parsed === "string") {
      detail = parsed;
    }
  } catch {
    detail = raw;
  }
  return clean(detail, 280);
}

async function failureReason(res: Response) {
  const detail = failureDetail(await res.text().catch(() => ""));
  return detail ? `生成に失敗しました（${res.status}）。${detail}` : `生成に失敗しました（${res.status}）。`;
}

const LOCKED_NEGATIVE = "nudity, underwear only, sexual act";

const AS_ITEM = new Set(["食べ物・飲み物", "武器", "小物・装備", "オタク道具", "香と煙", "カオスの花", "色・音・しるし"]);

const AS_PROP = new Set([
  "塔・廃墟・迷宮",
  "深海・宇宙",
  "庭・標本",
  "街・学校の裏",
  "異界の食卓",
  "コズミックホラー",
  "怪談・都市伝説",
]);

function messageText(content: unknown) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
      return "";
    })
    .join("");
}

function stripBriefChrome(text: string) {
  return text
    .replace(/```[a-zA-Z]*\n?|```/g, "")
    .replace(/^\s*(キャラ像|本文|出力)\s*[:：]\s*/u, "")
    .trim();
}

function stripUnsafeBrief(text: string) {
  return text
    .replace(/\blolitas?\b/gi, "")
    .replace(/\bloli\b/gi, "")
    .replace(/\bshotas?\b/gi, "")
    .replace(/ショタ|ロリコン|全裸|ヌード|裸婦|性交|セックス|わいせつ|ポルノ|中出し|児童|未成年|小学生|中学生/g, "")
    .replace(new RegExp(BARE_LORI.source, "g"), "")
    .replace(/\b(nude|naked|nsfw|porn)\b/gi, "")
    .replace(/sexual\s+act/gi, "")
    .replace(/。{2,}/g, "。")
    .trim();
}

function fallbackBrief() {
  return "言葉にしない熱が、仕草の手前で揺れている。";
}

type FlavorForm =
  | "prose"
  | "hokku"
  | "senryu"
  | "tanka"
  | "sonnet"
  | "zekku"
  | "goose"
  | "rap"
  | "riddle"
  | "dodoitsu"
  | "chant"
  | "graffiti"
  | "catch";
type ProsePattern = "question" | "break" | "rhetoric" | "omit" | "order" | "line";

function rollFormalForm(avoid?: FlavorForm): FlavorForm {
  const forms: FlavorForm[] = [
    "hokku",
    "senryu",
    "tanka",
    "sonnet",
    "zekku",
    "goose",
    "rap",
    "riddle",
    "dodoitsu",
    "chant",
    "graffiti",
    "catch",
  ];
  const pool = avoid ? forms.filter((form) => form !== avoid) : forms;
  return pool[Math.floor(Math.random() * pool.length)] ?? "hokku";
}

function formLabel(form: FlavorForm) {
  const labels: Record<FlavorForm, string> = {
    prose: "散文",
    hokku: "俳句",
    senryu: "川柳",
    tanka: "短歌",
    sonnet: "ソネット",
    zekku: "五言絶句",
    goose: "マザーグース",
    rap: "ラップ",
    riddle: "なぞなぞ",
    dodoitsu: "都々逸",
    chant: "唱え",
    graffiti: "落書き",
    catch: "キャッチ",
  };
  return labels[form];
}

function patternLabel(pattern: ProsePattern) {
  const labels: Record<ProsePattern, string> = {
    question: "疑問",
    break: "言いさし",
    rhetoric: "反語",
    omit: "省略",
    order: "命令",
    line: "セリフ",
  };
  return labels[pattern];
}

function briefChoice(form: FlavorForm, pattern: ProsePattern | "", switchedFrom: FlavorForm | "", redo: "" | "same" | "shift", loose: boolean) {
  const name = formLabel(form);
  const margin = form === "prose" && pattern ? `余白は${patternLabel(pattern)}です。` : "";
  if (switchedFrom) return `「${formLabel(switchedFrom)}」が通らなかったので、${name}に切り替えました。${margin}`;
  if (loose) return `「${name}」に収まりきらなかったので、近い文を残しました。${margin}`;
  if (redo === "same") return margin ? `同じ型です。${margin}` : "";
  if (redo === "shift") return `別の型として${name}を選びました。${margin}`;
  return `型は${name}にしました。${margin}`;
}

function shortForm(form: FlavorForm) {
  return (
    form === "goose" ||
    form === "rap" ||
    form === "riddle" ||
    form === "dodoitsu" ||
    form === "chant" ||
    form === "graffiti" ||
    form === "catch"
  );
}

function pickProsePattern(): ProsePattern {
  const patterns: ProsePattern[] = ["question", "break", "rhetoric", "omit", "order", "line"];
  return patterns[Math.floor(Math.random() * patterns.length)] ?? "question";
}

function prosePatternLine(pattern: ProsePattern) {
  if (pattern === "question") return "余白は疑問文。最後の文を問いにしろ。答えは書くな。読み手が想像で埋める。";
  if (pattern === "break") return "余白は言いさし。最後は結論の手前で切れ。句点で閉じるな。";
  if (pattern === "rhetoric") return "余白は反語。問いの形で、言いたいことの手前に止めろ。答えも説明も書くな。";
  if (pattern === "order") return "余白は命令。作中の誰か、または読み手へ、短い指示を一つ置け。理由も、従ったあとも書くな。";
  if (pattern === "line") return "余白はセリフ。かぎ括弧の台詞を本体にしろ。地の文は一句まで。台詞の意味は解説するな。";
  return "余白は省略。二つのことのあいだを説明でつなぐな。関係は読み手に渡せ。";
}

function jpCount(count: number) {
  return ["零", "一", "二", "三", "四", "五", "六"][count] ?? String(count);
}

function assignProse(cards: CardIn[], pattern?: ProsePattern) {
  const splits: [number, number][] = [
    [1, 1],
    [1, 1],
    [1, 2],
    [2, 1],
    [2, 1],
    [2, 2],
    [2, 2],
    [1, 3],
    [3, 1],
    [2, 3],
    [3, 2],
  ];
  const picked = splits[Math.floor(Math.random() * splits.length)] ?? [2, 2];
  const [directN, metaphorN] = picked;
  const order = [...cards].sort(() => Math.random() - 0.5);
  const line = (card: CardIn) => `${card.name}（${card.cat}）`;
  return {
    pattern: pattern ?? pickProsePattern(),
    directN,
    metaphorN,
    direct: order.slice(0, directN).map(line).join("、"),
    metaphor: order.slice(directN, directN + metaphorN).map(line).join("、"),
    rest: order.slice(directN + metaphorN).map(line).join("、"),
  };
}

function briefRequest(
  lines: string,
  sense: string,
  outside: boolean,
  form: FlavorForm,
  prose: ReturnType<typeof assignProse> | null,
) {
  const view =
    form === "zekku"
      ? "語りは詩の中に溶かせ。一人称も台詞も書くな。書き下しは訓読だけにして、説明にしない。"
      : form === "goose"
        ? "語りは節そのもの。解説も日記もするな。"
        : form === "rap"
          ? "語りはラップの文句そのもの。自己紹介も解説もするな。"
          : form === "riddle"
            ? "語りは問いそのもの。答えも解説もするな。"
            : form === "senryu"
              ? "語りは人の癖を突く一句。季語も説明もするな。"
              : form === "dodoitsu"
                ? "語りは口ずさみそのもの。説明も教訓もするな。"
                : form === "chant"
                  ? "語りは唱えそのもの。効果の解説はするな。"
                  : form === "graffiti"
                    ? "語りは壁に残った一行。署名も説明もするな。"
                    : form === "catch"
                      ? "語りは広告の一文。商品説明はするな。"
                      : form === "prose"
        ? outside
          ? "語りは第三者。状況の報告にはしない。"
          : "語りは本人に寄せてよい。日記にも状況説明にもしない。"
        : outside
          ? "語りは第三者。心の独白や一人称の日記にはしない。台詞を入れるなら、その場の誰かが一言いったせりふ。"
          : "語りは本人。口にしない気持ちを言い切るか、本人の短い台詞にする。日記や説明にはしない。";
  const shape =
    form === "prose" && prose
      ? [
          "形式は散文。カードの下に置く一言にしろ。ルール説明でも、絵のキャプションでも、人物紹介でもない。",
          "一文か二文。三文は超えるな。二百二十字まで。改行するな。どこにいて何があるかは書くな。",
          "世界の内側から漏れる声にしろ。解説者の声にするな。「この者は」「〜という性格だ」で定義するな。",
          `直接触れる属性は次の${jpCount(prose.directN)}つだけ。名指しや定義はするな。意味が一言に滲むように置け: ${prose.direct}`,
          `暗喩で触れる属性は次の${jpCount(prose.metaphorN)}つ。語そのものは出すな。別の像にずらして滲ませろ: ${prose.metaphor}`,
          `次は文章に入れるな。名もほのめかしも書くな。絵では、その人の属性として描け。人に描きにくければ持ち物か背景で代用してよい: ${prose.rest}`,
          prosePatternLine(prose.pattern),
          prose.pattern === "line"
            ? "「その場では」「ながら」「空気は」で始めるな。台詞はかぎ括弧で一つ。話者の新しい名は付けるな。地の文で台詞を説明するな。"
            : "「その場では」「ながら」「空気は」で始めるな。台詞を使うならかぎ括弧で一つまで。話者の新しい名は付けるな。",
        ].join("\n")
      : form === "hokku" || form === "senryu"
        ? form === "senryu"
          ? "形式は川柳。五・七・五。三行だけを、行ごとに改行して返せ。季語は足すな。人の癖を突け。題、解説、作者名は書くな。結びの行で印象を切れ。"
          : "形式は俳句。五・七・五。三行だけを、行ごとに改行して返せ。題、季語の注、解説、作者名は書くな。季語が属性に無ければ足すな。結びの行で印象を切れ。"
        : form === "tanka"
          ? "形式は短歌。五・七・五・七・七。五行だけを、行ごとに改行して返せ。題も解説も書くな。結句で印象を置け。"
          : form === "zekku"
            ? "形式は五言絶句。先に白文を四行、各行は漢字五字だけ。空行を一つ置いてから、書き下しを四行。書き下しは各句の訓読で、かなを含める。現代語訳、題、解説、見出しの「書き下し」は書くな。韻は踏めれば踏む。最後の句で印象を切れ。属性の漢字を一句ずつ割り当てるな。"
            : form === "goose"
              ? "形式はマザーグースの節。二行から四行。行ごとに改行。唱歌の拍で、同じ語か同じ結びを一度繰り返せ。意味は少しずらしてよい。説明も教訓も書くな。既存の童謡や歌の文句は使うな。年齢を幼くするな。子どもは描くな。節の調子だけを借りろ。題は付けるな。"
              : form === "rap"
                ? "形式はオリジナルの四行ラップ。行ごとに改行。各行は短く、行末の音か拍を揃えろ。四行のうち二行以上は、同じ母音か同じ語尾で踏め。既存の曲、有名人の韻、サビの文句は使うな。説明も題も書くな。年齢を幼くするな。"
                : form === "riddle"
                  ? "形式はなぞなぞ。問いを一行か二行。行ごとに改行してよい。答えは書くな。絵と読み手が答える。既存のなぞなぞは使うな。「なぞなぞ」「答え」「ヒント」という見出しは書くな。年齢を幼くするな。子どもは描くな。"
                  : form === "dodoitsu"
                    ? "形式は都々逸。七・七・七・五。四行だけを、行ごとに改行。口語で、恋か愚痴の調子。題も解説も書くな。既存の都々逸は使うな。結びの行で印象を置け。"
                    : form === "chant"
                      ? "形式は詠唱。一行か二行。行ごとに改行してよい。魔法、祈り、誓いの唱えだけ。効果の説明、題、詠唱という見出しは書くな。既存の呪文は使うな。"
                      : form === "graffiti"
                        ? "形式は落書。一行だけ。壁に残った文句。署名、日付、説明は書くな。既存の標語は使うな。"
                        : form === "catch"
                          ? "形式はキャッチコピー。一行だけ。広告の一文。商品の説明、社名、題は書くな。既存の広告文句は使うな。"
                          : "形式はソネット。十四行。各行は短く、行ごとに改行して返せ。題、行番号、解説は書くな。前半で像を置き、最後の二行で印象をひっくり返せ。韻は踏めなくてもよい。説明文にするな。";
  const lead =
    form === "prose"
      ? [
          "カードの下に置くフレーバーテキストを書け。絵の説明にも、人物の紹介にもするな。",
          `属性は文章に全部入れない。${jpCount(prose?.directN ?? 2)}つは一言に滲ませ、${jpCount(prose?.metaphorN ?? 2)}つは暗喩。残りは絵に任せ、文章と絵を相補にしろ。`,
        ]
      : shortForm(form)
        ? [
            form === "rap"
              ? "カードの下に置く、四行のラップを書け。絵の説明にも、曲の解説にもするな。"
              : form === "riddle"
                ? "カードの下に置く、なぞなぞの問いだけを書け。答えも解説もするな。"
                : form === "dodoitsu"
                  ? "カードの下に置く、都々逸を書け。絵の説明にも、教訓にもするな。"
                  : form === "chant"
                    ? "カードの下に置く、詠唱を書け。効果の解説はするな。"
                    : form === "graffiti"
                      ? "カードの下に置く、落書の一行を書け。署名はするな。"
                      : form === "catch"
                        ? "カードの下に置く、キャッチコピーを一行書け。説明はするな。"
                        : "カードの下に置く、短い節を書け。絵の説明にも、教訓にもするな。",
            "属性は一つか二つだけ、この型の像にしろ。残りは絵で、その人の属性として描け。人に描きにくければ持ち物か背景で代用してよい。",
          ]
        : [
          "6つの属性から、一読で残るフレーバーテキストを書け。",
          "インパクトを優先しろ。綺麗なだけの文、説明、要約、属性の言い換えは書くな。",
          "キーワードは並べない。意味は暗喩の向きだけに使え。",
          "見た目、服、持ち物、場所、種族は言葉にしない。それらは絵が残す。",
        ];
  return [
    ...lead,
    shape,
    view,
    form === "prose" ? "" : lines,
    "新しい職業、新しい種族、新しい事件、新しい固有名は足すな。",
    "服の指定はするな。性的な行為は書かない。年齢を幼くするな。",
    "注釈、括弧の補足、単語の列挙は書くな。かぎ括弧は台詞だけに使え。",
    sense,
    "作品の本文だけを返す。",
  ]
    .filter(Boolean)
    .join("\n");
}

const TEXT_MODEL_FALLBACK = "grok-4.7";
let textModelCache: { id: string; until: number } | null = null;

async function latestTextModel(apiKey: string) {
  const now = Date.now();
  if (textModelCache && textModelCache.until > now) return textModelCache.id;
  try {
    const res = await fetch("https://api.x.ai/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return textModelCache?.id ?? TEXT_MODEL_FALLBACK;
    const body = (await res.json()) as { data?: { id?: string; created?: number }[] };
    const best = (body.data ?? [])
      .filter((model) => /^grok-4\.\d+$/.test(model.id ?? ""))
      .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))[0];
    const id = best?.id || TEXT_MODEL_FALLBACK;
    textModelCache = { id, until: now + 60 * 60 * 1000 };
    return id;
  } catch {
    return textModelCache?.id ?? TEXT_MODEL_FALLBACK;
  }
}

async function askBrief(apiKey: string, prompt: string, temperature: number) {
  const model = await latestTextModel(apiKey);
  const send = (effort: boolean) =>
    fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: 420,
        ...(effort ? { reasoning_effort: "low" } : {}),
        messages: [{ role: "user", content: prompt }],
      }),
    });
  let res = await send(true);
  if (res.status === 400) {
    const detail = await res.text();
    if (!/reasoning/i.test(detail)) return "";
    res = await send(false);
  }
  if (!res.ok) return "";
  const body = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
  return messageText(body.choices?.[0]?.message?.content ?? "");
}

function keepBrief(raw: string, cards: CardIn[]) {
  const text = stripUnsafeBrief(stripBriefChrome(clean(raw, 900)));
  if (!text || rejectPortraitText("style", text)) return null;
  return text;
}

const READING_RULE =
  "属性の語は、補足があるならその補足の意味だけを使え。補足が無くても、カテゴリが示す種類のまま読め。名前を漢字や部分語に分解して、別の物、道具、食べ物、紙、枠に変えるな。";

const PLAIN_PROSE =
  "本文は現代の平易な地の文で書け。口調、方言、一人称、語尾、古語、翻訳調、ネットスラング、ミームの言い回しは、この説明の文体に使うな。それらはその人がそう話す属性であり、語り手の口調にはしない。台詞で真似るな。";

const SPEECH_CATS = new Set(["口調", "方言", "一人称・呼び方", "声"]);

const PERSON_FIRST: Record<string, string> = {
  "得意・技能": "できる本人。職場、道具、車、料理を主役にするな",
  競技: "その競技の本人。会場、コース、景色を主役にするな",
  "学びの場": "そこで学ぶ本人。校舎や地図を主役にするな。子どもにはしない",
  生活圏: "この人の暮らし方。建物、部屋、車を主役にするな",
  "日常の趣味": "この人の趣味。道具、景色、成果物を主役にするな",
  相棒: "本人のそばの小さな連れ。連れを主役にするな。本人から離すな",
  "炎・氷・雷": "その人に宿る属性。火事、海、嵐、空を主役にするな",
  武器: "その人が持つ武器。武器だけを主役にするな",
};

function cardLines(cards: CardIn[]) {
  return cards
    .map((card, index) => {
      const note = pictureNotes([card])[0]?.note ?? "";
      const kind = PERSON_FIRST[card.cat]
        ? PERSON_FIRST[card.cat]
        : AS_ITEM.has(card.cat)
          ? "この人の記号になる品。身につける、手にする、そばに置く、のどれでもよい。手で扱わせる必要はない"
          : AS_PROP.has(card.cat)
            ? "まずこの人の属性として読め。人に描きにくいときだけ、すぐ後ろの背景で代用してよい。別の主役にするな"
            : SPEECH_CATS.has(card.cat)
              ? "この人の話し方や声。説明文の文体にはしない。方言、語尾、一人称で地の文を書くな"
              : isTraitCat(card.cat)
                ? "この人の気質や口調。続柄、職業、年齢、種族、衣装、道具、相方にはしない"
                : "この人の属性。体、気質、関係、見た目で見せる。語の一部を別の物にするな";
      const gloss = note ? `補足の意味: ${note}` : "補足はない。カテゴリの種類のまま読め";
      return `${index + 1}. ${card.name}（${card.cat}）。${gloss}。${kind}`;
    })
    .join("\n");
}

function cleanFlavor(value: string, max: number) {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

function keepFlavor(raw: string) {
  const stripped = stripUnsafeBrief(stripBriefChrome(cleanFlavor(raw, 700))).replace(
    /^\s*(俳句|川柳|短歌|ソネット|散文|五言絶句|絶句|マザーグース|童謡|ラップ|なぞなぞ|謎々|都々逸|詠唱|落書|落書き|キャッチ(?:コピー)?)\s*[:：]?\s*/u,
    "",
  );
  const text = stripped.trim();
  if (!text || rejectPortraitText("style", text)) return null;
  return text;
}

function flavorLines(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function normalizeFlavor(text: string, form: FlavorForm) {
  let lines = flavorLines(text).filter(
    (line) => !/^(俳句|川柳|短歌|ソネット|五言絶句|絶句|マザーグース|童謡|ラップ|なぞなぞ|謎々|都々逸|詠唱|落書|落書き|キャッチ(?:コピー)?|題|解説|答え|ヒント)/.test(line),
  );
  if (form === "prose") return lines.join("").trim();
  if (form === "riddle") {
    const end = lines.findIndex((line) => /[？?]$/.test(line) || /(だ|だろ|かな|なんだ|だろう)。?$/.test(line));
    lines = lines.slice(0, end >= 0 ? Math.min(end + 1, 2) : 2);
  } else if (form === "catch" || form === "graffiti") lines = lines.slice(0, 1);
  else if (form === "chant") lines = lines.slice(0, 2);
  else if (form === "hokku" || form === "senryu") lines = lines.slice(0, 3);
  else if (form === "tanka") lines = lines.slice(0, 5);
  else if (form === "dodoitsu" || form === "rap" || form === "goose") lines = lines.slice(0, 4);
  else if (form === "sonnet") lines = lines.slice(0, 14);
  return lines.join("\n");
}

function fiveKanji(line: string) {
  const body = line.replace(/[^\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/g, "");
  return body.length === 5;
}

function zekkuParts(text: string) {
  const lines = flavorLines(text).filter((line) => !/^(書き下し|訓読|読み)/.test(line));
  return { verse: lines.slice(0, 4), reading: lines.slice(4, 8), extra: lines.length > 8 };
}

function tightZekku(text: string) {
  const { verse, reading, extra } = zekkuParts(text);
  if (extra || verse.length !== 4 || reading.length !== 4 || !verse.every(fiveKanji)) return false;
  return reading.every((line) => {
    const body = line.replace(/\s/g, "");
    return body.length >= 4 && body.length <= 42 && /[ぁ-ん]/.test(body);
  });
}

function normalizeZekku(text: string) {
  const { verse, reading } = zekkuParts(text);
  const kanji = verse.map((line) => line.replace(/[^\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/g, ""));
  const yomi = reading.map((line) => line.replace(/^[「『]|[」』。]$/g, "").trim());
  return `${kanji.join("\n")}\n\n${yomi.join("\n")}`;
}

function tightFlavor(text: string, form: FlavorForm) {
  const lines = flavorLines(text);
  const flat = text.replace(/\s+/g, "");
  if (lines.some((line) => /^(俳句|川柳|短歌|ソネット|五言絶句|絶句|マザーグース|童謡|ラップ|なぞなぞ|謎々|都々逸|詠唱|落書|落書き|キャッチ|題|解説|答え)/.test(line))) return false;
  if (form === "prose") {
    if (lines.length > 2 || flat.length < 12 || flat.length > 220) return false;
    const quotes = flat.match(/「[^」]{0,80}」/g) ?? [];
    if (quotes.length > 1) return false;
    const prose = flat.replace(/「[^」]*」/g, "");
    const sentences = prose.split(/[。！？]/).filter((part) => part.trim());
    if (sentences.length === 0) return quotes.length === 1;
    return sentences.length <= 2;
  }
  if (form === "hokku" || form === "senryu") return lines.length === 3 && lines.every((line) => line.length <= 18) && flat.length <= 42;
  if (form === "tanka") return lines.length === 5 && lines.every((line) => line.length <= 20) && flat.length <= 70;
  if (form === "zekku") return tightZekku(text);
  if (form === "goose") {
    return lines.length >= 2 && lines.length <= 4 && lines.every((line) => line.length <= 24) && flat.length >= 12 && flat.length <= 80;
  }
  if (form === "rap") {
    return lines.length === 4 && lines.every((line) => line.length <= 32) && flat.length >= 16 && flat.length <= 120;
  }
  if (form === "riddle") {
    const last = lines[lines.length - 1]?.replace(/。$/, "") ?? "";
    return (
      lines.length >= 1 &&
      lines.length <= 2 &&
      lines.every((line) => line.length <= 40) &&
      flat.length >= 8 &&
      flat.length <= 72 &&
      !/答え|ヒント/.test(flat) &&
      (/[？?]$/.test(last) || /(だ|だろ|かな|なんだ|だろう)$/.test(last))
    );
  }
  if (form === "dodoitsu") {
    return lines.length === 4 && lines.every((line) => line.length <= 22) && flat.length >= 12 && flat.length <= 72;
  }
  if (form === "chant") {
    return lines.length >= 1 && lines.length <= 2 && lines.every((line) => line.length <= 28) && flat.length >= 6 && flat.length <= 56;
  }
  if (form === "graffiti" || form === "catch") {
    return lines.length === 1 && flat.length >= 6 && flat.length <= (form === "catch" ? 28 : 36);
  }
  return lines.length === 14 && lines.every((line) => line.length <= 28) && flat.length >= 40 && flat.length <= 320;
}

function formMiss(text: string, form: FlavorForm) {
  const lines = flavorLines(text);
  const flat = text.replace(/\s+/g, "");
  const long = (max: number) => lines.some((line) => line.length > max);
  if (form === "hokku" || form === "senryu") {
    if (lines.length !== 3) return "三行だけに直せ。多い行は捨て、足りなければ一行を足せ。";
    if (long(18) || flat.length > 42) return "各行は十八字まで、全体は四十二字までに削れ。説明は足すな。";
  } else if (form === "tanka") {
    if (lines.length !== 5) return "五行だけに直せ。";
    if (long(20) || flat.length > 70) return "各行は二十字までに削れ。解説は足すな。";
  } else if (form === "zekku") {
    const parts = zekkuParts(text);
    if (parts.verse.length !== 4 || !parts.verse.every(fiveKanji)) return "先の四行は、各行を漢字五字だけに直せ。かな、句読点、記号は入れるな。";
    if (parts.reading.length !== 4 || parts.extra) return "空行のあとに書き下しを四行だけ置け。見出しは付けるな。";
  } else if (form === "goose") {
    if (lines.length < 2 || lines.length > 4) return "二行から四行に直せ。";
    if (long(24) || flat.length > 80 || flat.length < 12) return "各行は二十四字まで。節の繰り返しは残し、説明は削れ。";
  } else if (form === "rap") {
    if (lines.length !== 4) return "四行だけに直せ。";
    if (long(32) || flat.length > 120 || flat.length < 16) return "各行は三十二字まで。韻は残し、説明は削れ。";
  } else if (form === "riddle") {
    return "問いを一行か二行にし、最後は疑問の形にしろ。答えも見出しも書くな。";
  } else if (form === "dodoitsu") {
    if (lines.length !== 4) return "四行だけに直せ。七・七・七・五。";
    if (long(22) || flat.length > 72) return "各行は二十二字までに削れ。";
  } else if (form === "chant") {
    if (lines.length < 1 || lines.length > 2 || long(28) || flat.length > 56) return "唱えを一行か二行、各行二十八字までに直せ。効果の説明は削れ。";
  } else if (form === "graffiti" || form === "catch") {
    return "一行だけに削れ。署名も説明も付けるな。";
  } else if (lines.length !== 14) {
    return "十四行ちょうどに直せ。行番号や題は付けるな。";
  } else if (long(28) || flat.length > 320 || flat.length < 40) {
    return "各行は二十八字まで。説明の行は削り、十四行は保て。";
  }
  return "指定の行数と長さだけに直せ。散文にも解説にもするな。";
}

async function characterBrief(
  apiKey: string,
  cards: CardIn[],
  redo: "" | "same" | "shift" = "",
  heldForm: FlavorForm | "" = "",
  heldPattern: ProsePattern | "" = "",
  note?: JobNote,
  shape: "prose" | "formal" = "prose",
) {
  const lines = cardLines(cards);
  const sense = writerLine(cards);
  const outside = Math.random() < 0.5;
  let active: FlavorForm =
    redo === "same" && heldForm
      ? heldForm
      : shape === "formal"
        ? rollFormalForm(redo === "shift" ? heldForm || undefined : undefined)
        : "prose";
  let prose = active === "prose" ? assignProse(cards, redo === "same" && heldPattern ? heldPattern : undefined) : null;
  const hintFor = (form: FlavorForm) =>
    shortForm(form)
      ? `この型に使ってよい属性。一つ、または両方。ほかは絵で、その人の属性として扱え。人に描きにくければ持ち物か背景で代用してよい: ${[...cards]
          .sort(() => Math.random() - 0.5)
          .slice(0, 2)
          .map((card) => `${card.name}（${card.cat}）`)
          .join("、")}`
      : lines;
  let formHint = hintFor(active);
  let closest = "";
  let missed = false;
  let repair = "";
  const deadline = Date.now() + 80_000;
  const temperatures = [0.7, 0.45, 0.5, 0.3];
  for (let step = 0; step < temperatures.length; step++) {
    const temperature = temperatures[step];
    if (Date.now() >= deadline) break;
    note?.(missed ? "同じ形で書き直しています" : "言葉を集めています", 0.16 + step * 0.16);
    try {
      const ask = repair
        ? `${briefRequest(formHint, sense, outside, active, prose)}\n${repair}`
        : briefRequest(formHint, sense, outside, active, prose);
      const raw = await askBrief(apiKey, ask, temperature);
      const next = keepFlavor(stripPictureNotes(raw));
      if (!next) {
        missed = true;
        repair = active === "prose" ? "" : `直前は形が違う。同じ形式のまま直せ。散文に変えるな。${formMiss("", active)}`;
        continue;
      }
      const shaped = active === "zekku" ? next : normalizeFlavor(next, active);
      if (!shaped) {
        missed = true;
        repair = active === "prose" ? "" : `直前は形が違う。同じ形式のまま直せ。散文に変えるな。${formMiss(next, active)}`;
        continue;
      }
      if (!closest || shaped.length < closest.length) closest = shaped;
      if (tightFlavor(shaped, active)) {
        const pattern = active === "prose" ? (prose?.pattern ?? "") : "";
        return {
          text: active === "zekku" ? normalizeZekku(shaped) : shaped,
          form: active,
          pattern,
          choice: briefChoice(active, pattern, "", redo, false).trim(),
          error: "",
        };
      }
      missed = true;
      repair = active === "prose" ? "" : `直前は形が違う。同じ形式のまま直せ。散文に変えるな。${formMiss(shaped, active)}`;
    } catch {
      missed = true;
      repair = active === "prose" ? "" : `直前は形が違う。同じ形式のまま直せ。散文に変えるな。${formMiss("", active)}`;
    }
  }
  const pattern = active === "prose" ? (prose?.pattern ?? heldPattern) : "";
  if (active !== "prose") {
    return {
      text: "",
      form: active,
      pattern: "" as const,
      choice: "",
      error: `「${formLabel(active)}」の形に収まりませんでした。もう一度どうぞ。`,
    };
  }
  if (!closest) {
    return {
      text: fallbackBrief(),
      form: redo === "same" && heldForm ? heldForm : "prose",
      pattern: "" as const,
      choice: "文が形にならなかったので、余韻の一文にしました。",
      error: "",
    };
  }
  return {
    text: closest,
    form: redo === "same" && heldForm ? heldForm : active,
    pattern,
    choice: briefChoice(redo === "same" && heldForm ? heldForm : active, pattern, "", redo, missed).trim(),
    error: "",
  };
}

function sceneRequest(lines: string, brief: string, sense: string, previous = "", redo: "" | "same" | "shift" = "") {
  return [
    "イラストの背景と、その場の状況を書け。フレーバーが捨てた姿、服、持ち物、場所、種族は、ここで落とすな。",
    READING_RULE,
    "フレーバーがすでに掘った心情は、繰り返すな。言い換えもするな。残った属性を、場と物として見せろ。",
    "フレーバーの文を繰り返すな。同じ比喩の言い換えもするな。フレーバーが触れなかった側面を書け。",
    "3文。キャラのすぐ周りにある場所、光、手の届く物を書け。心情の説明は足すな。",
    sceneLightCue(`${lines}\n${brief}`),
    "6つの属性のうち、フレーバーが使わなかった見た目、場所、小物は、単語を並べずに情景へ残せ。",
    "性格は場の空気に滲ませてよい。口調、方言、一人称で本文を書くな。母親や子どもや職業や年齢には変えるな。",
    PLAIN_PROSE,
    "属性はまずその人のもの。食べ物、武器、小物、花、香は、身につける、手にする、そばに置く、のどれでもよい。手で扱わせる必要はない。場所だけ、人に描きにくいときの背景の代用にしてよい。風景、建物、群衆、空を主役にするな。引きの絵や展望にはするな。",
    "新しい職業、新しい種類の服、新しい顔、新しい種族、新しい運命は足すな。",
    "全身のポーズは書くな。立っている、座っている、寝ている、とは書かない。",
    "前置きと見出しは書くな。注釈や括弧の補足は本文に書くな。",
    redo === "same" && previous
      ? `前回と同じ場、同じ時間帯、同じ空気を保て。物の置き方と文だけを変えろ。場所は移すな。前回: ${previous}`
      : redo === "shift" && previous
        ? `前回とは別の場にしろ。時間帯か光か、すぐ周りの物を変えろ。引きの風景や展望にはするな。前回の文は繰り返すな。前回: ${previous}`
        : "",
    sense,
    `フレーバー。繰り返すな。暗喩は解説するな。文章に無い見た目、物、場所だけを補え: ${brief}`,
    lines,
    "本文だけを返す。",
  ]
    .filter(Boolean)
    .join("\n");
}

function fallbackScene(cards: CardIn[]) {
  const hint = cards.map((card) => card.name).join(" ");
  const place = pickFitted(PLACES, hint);
  return {
    scene: `場所は${place}。光は${roll([...NATURAL_LIGHTS, ...PRACTICAL_LIGHTS])}。各属性の見える要素はキャラの周りに残す。背景は控えめで、引きの風景にはしない。`,
    place,
  };
}

async function sceneNote(
  apiKey: string,
  cards: CardIn[],
  brief: string,
  previous = "",
  redo: "" | "same" | "shift" = "",
  note?: JobNote,
) {
  const lines = cardLines(cards);
  const deadline = Date.now() + 40_000;
  let missed = false;
  const temperatures = [0.5, 0.2];
  for (let step = 0; step < temperatures.length; step++) {
    const temperature = temperatures[step];
    if (Date.now() >= deadline) break;
    note?.(missed ? "状況を作り直しています" : "場を見ています", 0.22 + step * 0.18);
    try {
      const raw = await askBrief(apiKey, sceneRequest(lines, brief, writerLine(cards, "picture"), previous, redo), temperature);
      const next = keepBrief(stripPictureNotes(raw), cards);
      if (next) {
        note?.("状況を読み返しています", 0.74);
        return {
          scene: await reviewScene(apiKey, cards, brief, next, redo),
          choice: missed ? "一度目の状況が通らなかったので、作り直しました。" : "",
        };
      }
    } catch {
      /* 次の温度で作り直す */
    }
    missed = true;
  }
  note?.("場を決めています", 0.9);
  const made = fallbackScene(cards);
  return { scene: made.scene, choice: `状況が作れなかったので、場所は${made.place}にしました。` };
}

function sceneReviewRequest(lines: string, brief: string, scene: string, sense: string, redo: "" | "same" | "shift" = "") {
  return [
    "状況の下書きを読み返せ。",
    READING_RULE,
    "6つの属性のうち、この状況に意味が現れていないものだけを拾え。拾うときも補足の意味で拾え。",
    "物、服、体、場所は、身につける、そばに置く、すぐ後ろの背景に出す、のどれでもよい。手で扱わせる必要はない。",
    "気質や口調は小物に変えるな。空気に滲ませるか、拾わずに残せ。地の文の語尾や一人称にはするな。",
    PLAIN_PROSE,
    "すでに扱われている属性は、言い換えて増やすな。フレーバーの心情を繰り返すな。",
    redo === "same"
      ? "下書きの場と時間帯は保て。別の場所へ移すな。"
      : redo === "shift"
        ? "下書きの新しい場を保て。前の場へ戻すな。"
        : "",
    "手と足の形は崩すな。靴は脱げていてよい。全身のポーズは書くな。立っている、座っている、寝ている、とは書かない。",
    "窓明かり、昼光、曇り、木漏れ日、月光でもよい。光源を足す必要はない。顔が読めない暗さなら、その場にある光を少し足せ。発光体を窓に取り替えるな。",
    "3文のまま。漏れがなければ下書きをそのまま返せ。前置きと注釈は書くな。",
    sense,
    `フレーバー。繰り返すな: ${brief}`,
    `状況の下書き: ${scene}`,
    lines,
    "本文だけを返す。",
  ]
    .filter(Boolean)
    .join("\n");
}

async function reviewScene(apiKey: string, cards: CardIn[], brief: string, scene: string, redo: "" | "same" | "shift" = "") {
  try {
    const raw = await askBrief(apiKey, sceneReviewRequest(cardLines(cards), brief, scene, writerLine(cards, "picture"), redo), 0.2);
    return keepBrief(stripPictureNotes(raw), cards) || scene;
  } catch {
    return scene;
  }
}

const textRecent = new Map<string, number[]>();

function allowText(userId: string) {
  const now = Date.now();
  const mine = (textRecent.get(userId) ?? []).filter((t) => now - t < 60_000);
  if (mine.length >= 20) return false;
  mine.push(now);
  textRecent.set(userId, mine);
  return true;
}

function sixCards(input: { cards?: CardIn[] }) {
  const cards = Array.isArray(input?.cards) ? input.cards : [];
  if (cards.length !== 6) throw new Error("手札が揃っていません");
  return cards.map((card) => {
    const name = clean(String(card?.name ?? ""), 20);
    const cat = clean(String(card?.cat ?? ""), 16);
    const side = SIDES.includes(card?.side) ? card.side : null;
    const note = clean(String(card?.note ?? ""), 80);
    if (!name || !cat || !side) throw new Error("手札が揃っていません");
    return { name, cat, side, note, noted: card?.noted === true };
  });
}

function blockedName(cards: CardIn[]) {
  return cards.map((card) => rejectPortraitText("name", card.name)).find(Boolean) ?? null;
}

const FLAVOR_FORMS = [
  "prose",
  "hokku",
  "senryu",
  "tanka",
  "sonnet",
  "zekku",
  "goose",
  "rap",
  "riddle",
  "dodoitsu",
  "chant",
  "graffiti",
  "catch",
] as const;
const PROSE_PATTERNS = ["question", "break", "rhetoric", "omit", "order", "line"] as const;

function flavorRedo(input: { redo?: string; form?: string; pattern?: string; shape?: string }) {
  const redo: "" | "same" | "shift" = input?.redo === "same" || input?.redo === "shift" ? input.redo : "";
  const form = (FLAVOR_FORMS as readonly string[]).includes(input?.form ?? "") ? (input.form as FlavorForm) : "";
  const pattern = (PROSE_PATTERNS as readonly string[]).includes(input?.pattern ?? "") ? (input.pattern as ProsePattern) : "";
  const shape = input?.shape === "formal" ? "formal" : "prose";
  return { redo, form: redo ? form : "", pattern: redo === "same" ? pattern : "", shape } as const;
}

export async function runCharacterText(
  userId: string,
  data: { cards: CardIn[]; redo: "" | "same" | "shift"; form: FlavorForm | ""; pattern: ProsePattern | ""; shape: "prose" | "formal" },
  note?: JobNote,
) {
  const blocked = blockedName(data.cards);
  if (blocked) return { ok: false as const, error: blocked };
  if (!allowText(userId)) return { ok: false as const, error: "文章が多すぎます。少し待ってください。" };
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return { ok: false as const, error: "この環境では文章を作れません。" };
  const made = await characterBrief(apiKey, data.cards, data.redo, data.form, data.pattern, note, data.shape);
  if (made.error || !made.text) {
    return { ok: false as const, error: made.error || "文章を作れませんでした。もう一度どうぞ。" };
  }
  note?.("文になりました", 0.96);
  return { ok: true as const, brief: made.text, form: made.form, pattern: made.pattern, choice: made.choice };
}

export const writeCharacterText = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { cards?: CardIn[]; redo?: string; form?: string; pattern?: string }) => ({
    cards: sixCards(input),
    ...flavorRedo(input),
  }))
  .handler(async ({ data, context }) => runCharacterText(context.userId, data));

export async function runSceneNote(
  userId: string,
  data: { cards: CardIn[]; brief: string; previous: string; redo: "" | "same" | "shift" },
  note?: JobNote,
) {
  const blocked = blockedName(data.cards) || rejectPortraitText("style", data.brief);
  if (blocked) return { ok: false as const, error: blocked };
  if (!allowText(userId)) return { ok: false as const, error: "文章が多すぎます。少し待ってください。" };
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return { ok: false as const, error: "この環境では文章を作れません。" };
  const scene = await sceneNote(apiKey, data.cards, data.brief, data.previous, data.redo, note);
  note?.("状況ができました", 0.96);
  return { ok: true as const, scene: scene.scene, choice: scene.choice };
}

export const writeSceneNote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { cards?: CardIn[]; brief?: string; previous?: string; redo?: string }) => {
    const brief = clean(String(input?.brief ?? ""), 900);
    if (!brief) throw new Error("先に文章を作ってください");
    const redo: "" | "same" | "shift" = input?.redo === "same" || input?.redo === "shift" ? input.redo : "";
    const previous = redo ? clean(String(input?.previous ?? ""), 700) : "";
    return { cards: sixCards(input), brief, previous, redo };
  })
  .handler(async ({ data, context }) => runSceneNote(context.userId, data));

function poseRequest(
  lines: string,
  brief: string,
  scene: string,
  previous: string,
  sense: string,
  redo: "" | "same" | "shift",
) {
  return [
    "キャラの全身のポーズを一文で書け。",
    READING_RULE,
    "フレーバーの暗喩に合わせすぎて、服、体、持ち物、種族の特徴を隠すな。見える属性は、このポーズでも残る体勢にしろ。",
    "見た目の語があるなら、その身体や持ち物に合う姿勢を選べ。持ち物は、身につける、手にする、そばに置く、のどれでもよい。手で持たせる必要はない。持つなら、その手が届き、指が握れる体勢にしろ。手と足は破綻させるな。靴は脱げていてよい。腕や足を増やすな。静止の直立や腰かけを既定にするな。運動の瞬間、ヨガ、片手のサイン、アイドルのステップ、ヒーローの動作も、立ちや腰かけと同じ候補だ。",
    "性格、感情、関係、口調など、見た目に出ない語だけのときは、無関係な殴りや全力疾走を足すな。気持ちは重心で見せ、体はその瞬間の形にしてよい。口調や方言でこの文を書くな。",
    PLAIN_PROSE,
    previous && redo ? poseRedo(previous, redo) : poseNudge(`${brief}\n${scene}\n${lines}`, previous),
    "内面は文字や吹き出しにしない。服は着ている。性的な体勢にしない。年齢を下げるな。新しい服、新しい職業、新しい場所、新しい事件は足すな。注釈や括弧の補足は本文に書くな。",
    "フレーバーの暗喩と状況に合う、一つのポーズだけ。体の位置と動きだけを書け。状況やフレーバーに既にある服、場所、心情は繰り返すな。足りない属性を拾うときも、その名詞は一つだけ。",
    sense,
    `フレーバー。情感だけで、見た目の指示ではない: ${brief}`,
    scene ? `状況: ${scene}` : "",
    lines,
    "ポーズの文だけを返す。",
  ]
    .filter(Boolean)
    .join("\n");
}

async function poseLine(
  apiKey: string,
  cards: CardIn[],
  brief: string,
  scene: string,
  previous: string,
  redo: "" | "same" | "shift",
  note?: JobNote,
) {
  const lines = cardLines(cards);
  const hint = `${brief}\n${scene}\n${lines}`;
  const deadline = Date.now() + 40_000;
  let missed = false;
  const temperatures = [0.7, 0.4];
  for (let step = 0; step < temperatures.length; step++) {
    const temperature = temperatures[step];
    if (Date.now() >= deadline) break;
    note?.(missed ? "ポーズを作り直しています" : "体勢を探しています", 0.24 + step * 0.2);
    try {
      const raw = await askBrief(apiKey, poseRequest(lines, brief, scene, previous, writerLine(cards, "picture"), redo), temperature);
      const next = keepBrief(stripPictureNotes(raw), cards);
      if (next) {
        note?.("ポーズを読み返しています", 0.74);
        return {
          pose: await reviewPose(apiKey, cards, brief, scene, next, redo),
          choice: missed ? "一度目のポーズが通らなかったので、作り直しました。" : "",
        };
      }
    } catch {
      /* 次の温度で作り直す */
    }
    missed = true;
  }
  note?.("体勢を決めています", 0.9);
  const pose = fallbackPose(hint, previous, redo);
  return { pose, choice: `ポーズが作れなかったので、「${pose.replace(/。$/, "")}」にしました。` };
}

function poseReviewRequest(
  lines: string,
  brief: string,
  scene: string,
  pose: string,
  sense: string,
  redo: "" | "same" | "shift",
) {
  return [
    "ポーズの下書きを読み返せ。",
    READING_RULE,
    "6つの属性のうち、フレーバーにも状況にも意味が現れていないものだけを、このポーズで拾え。拾うときも補足の意味で拾え。",
    "両方に既にある属性のために、ポーズを作り直すな。",
    redo === "same"
      ? "下書きの動きの系統は保て。瞬間を直立や別の系統に戻すな。"
      : redo === "shift"
        ? "下書きの新しい系統を保て。前の系統へ戻すな。"
        : "気質や関係は、体の向き、重心、視線、力の入れ方で見せろ。動きの瞬間、サイン、ストレッチ、アクションを、直立に戻すな。口調、方言、一人称でこの文を書くな。",
    "物は、身につける、手にする、そばに置く、のどれでもよい。手で持たせる必要はない。",
    PLAIN_PROSE,
    "手と足は破綻させるな。靴は脱げていてよい。腕や足を増やすな。",
    "一文のまま。漏れがなければ下書きをそのまま返せ。注釈は書くな。",
    sense,
    `フレーバー: ${brief}`,
    scene ? `状況: ${scene}` : "",
    `ポーズの下書き: ${pose}`,
    lines,
    "ポーズの文だけを返す。",
  ]
    .filter(Boolean)
    .join("\n");
}

async function reviewPose(
  apiKey: string,
  cards: CardIn[],
  brief: string,
  scene: string,
  pose: string,
  redo: "" | "same" | "shift",
) {
  try {
    const raw = await askBrief(
      apiKey,
      poseReviewRequest(cardLines(cards), brief, scene, pose, writerLine(cards, "picture"), redo),
      0.2,
    );
    return keepBrief(stripPictureNotes(raw), cards) || pose;
  } catch {
    return pose;
  }
}

export async function runPose(
  userId: string,
  data: { cards: CardIn[]; brief: string; scene: string; previous: string; redo: "" | "same" | "shift" },
  note?: JobNote,
) {
  const blocked = blockedName(data.cards) || rejectPortraitText("style", data.brief) || rejectPortraitText("style", data.scene);
  if (blocked) return { ok: false as const, error: blocked };
  if (poseSpecified(data.brief)) return { ok: true as const, pose: "", skipped: true as const };
  if (!allowText(userId)) return { ok: false as const, error: "文章が多すぎます。少し待ってください。" };
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return { ok: false as const, error: "この環境では文章を作れません。" };
  const made = await poseLine(apiKey, data.cards, data.brief, data.scene, data.previous, data.redo, note);
  note?.("ポーズができました", 0.96);
  return { ok: true as const, pose: made.pose, skipped: false as const, choice: made.choice };
}

export const writePose = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { cards?: CardIn[]; brief?: string; scene?: string; previous?: string; redo?: string }) => {
    const brief = clean(String(input?.brief ?? ""), 900);
    if (!brief) throw new Error("先に文章を作ってください");
    const redo: "" | "same" | "shift" = input?.redo === "same" || input?.redo === "shift" ? input.redo : "";
    return {
      cards: sixCards(input),
      brief,
      scene: clean(String(input?.scene ?? ""), 700),
      previous: clean(String(input?.previous ?? ""), 300),
      redo,
    };
  })
  .handler(async ({ data, context }) => runPose(context.userId, data));

type ExtraKind = "coord" | "accessory" | "gear";

const COORD_REACH = [
  "今回の振れ幅は大人しい。着られる範囲。奇抜なシルエットにはしない。",
  "今回の振れ幅は普段着。着られる範囲で、丈か素材の片方だけを少し外す。",
  "今回の振れ幅は挑戦。変な丈、重なるレイヤー、見慣れない柄の組み合わせまで行ってよい。左右を崩す必要はない。",
  "今回の振れ幅は実験。着られるファッションのまま、シルエットか素材を一つ大きく外す。鎧や制服や舞台衣装には、属性が求めていない限り逃げるな。",
];

const COORD_MATCH = [
  "今回の揃え方は統一。色も柄も装飾も全身で揃えてよい。靴と靴下もその揃いに含めてよい。それでもパーツごとに色、生地、柄、装飾を書け。",
  "今回の揃え方は近い。同じ色の範囲で、一つのパーツだけ明度か柄を少し外す。",
  "今回の揃え方は分け。上下で色か柄を変える。靴はどちらかに寄せても、別色でもよい。",
  "今回の揃え方はバラバラ。パーツごとに色、生地、柄、装飾を別物にする。無理に調和させるな。",
];

const COORD_COLOR = [
  "今回の色の心理は信頼。使う色は紺と白だけ。彩度は上げない。",
  "今回の色の心理は沈黙。黒を基調にし、白か銀は一点だけ。金は使うな。",
  "今回の色の心理は清潔。使う色は白と生成りだけ。",
  "今回の色の心理は中立。使う色はグレーとチャコールだけ。差し色は置くな。",
  "今回の色の心理は安定。使う色は茶、キャメル、生成りだけ。彩度は低く。",
  "今回の色の心理は冷静。青の同系だけで明度を変える。暖色は足すな。",
  "今回の色の心理は柔らかさ。淡い桃と白だけ。原色の赤にはするな。",
  "今回の色の心理は休息。くすんだ緑の同系だけ。蛍光にはするな。",
  "今回の色の心理は興奮。赤を主にし、残りは白か黒かグレー。赤は広げてよい。",
  "今回の色の心理は注意。黄は小さく、残りは紺か黒。",
  "今回の色の心理は非日常。紫を主にし、残りはグレー。金は一点まで。",
  "今回の色の心理は親しみ。橙と生成りだけ。黄と黒の縞にはするな。",
  "今回の色の心理は対比。青と橙だけ。統一なら橙は縁か紐に留め、崩すならパーツで分けろ。",
  "今回の色の心理は衝突。赤と緑だけ。片方を小さくしてよい。",
  "今回の色の心理は非日常の対。黄と紫だけ。両方の彩度は高く。",
  "今回の色の心理は遊び。赤と青と黄を別のパーツに置け。混ぜて濁すな。",
  "今回の色の心理は明快。白と黒だけ。他の色相は足すな。",
  "今回の色の心理は危険。黄と黒だけ。着られる服の形に留める。",
  "今回の色の心理は沈みと熱。黒を広く、赤は一点。",
  "今回の色の心理は人工。蛍光色を一つ、狭い面積に。残りは黒か白。全身は蛍光にするな。",
  "今回の色の心理は記憶。彩度を落とした色だけ。新品の原色にはするな。",
  "今回の色の心理は軽さ。白に近い淡色だけ。暗い色は靴まで。",
  "今回の色の心理は重さ。暗い同系色だけ。白は一点まで。",
];

const THING_REACH = [
  "今回のデザインは正統。種類は崩さない。輪郭、部品の数、留具か接合、表面の仕上げ、色の置き場を書け。寸法は身につく範囲。",
  "今回のデザインは正統。種類は崩さない。部品がいくつ、どこでつながるかを書け。寸法は身につく範囲。",
  "今回のデザインは見慣れない。種類は残し、数か角度を一つ外す。巨大にはしない。",
  "今回のデザインは奇抜。種類は残し、輪郭を日常の形から外す。何の形かは書け。巨大にはしない。",
  "今回のデザインは奇抜。種類は残し、二つの素材のつなぎ目を日常から外す。つなぎ目の形を書け。巨大にはしない。",
  "今回のデザインは巨大。身の丈を超えてよい。巨大にしただけでは足すな。輪郭と部品の数は書け。",
];

const ACCESSORY_FALLBACK = [
  "銀のヘアピン。軸は平たい二本で、先は丸い。根元に横一文字の溝。左の髪に差す。",
  "布のカチューシャ。幅は指一本。縁に三角の切り欠きが八つ。色は生成り。",
  "耳のフープ。円の下三分の一だけ平たく、表面に横の筋。金属はくすんだ銀。",
  "黒のかんざし。軸は細い六角。頭は短い板が五枚、放射状。",
];

const GEAR_FALLBACK = [
  "掌の箱。蓋の縁が三段。側面に丸い窓が一つ。窓の中は暗い。脇に持つ。",
  "腰の円筒が二つ。間を細い管でつなぐ。管に節が三つ。身の丈は超えない。",
  "肩から下がる四角い枠が二つ。斜めの棒一本でつなぐ。人より小さい。",
  "身の丈を超える梯子状の枠。棒の間隔は拳ひとつ。下の横棒を持つ。",
];

const COORD_FALLBACK = [
  "上着は紺のウールサージ、無地、金の縁取り。ボトムも同じ紺のウールサージ、無地、同じ金の縁取り。靴も紺のレザー、無地、同じ金の縁。靴下は紺。全身を一つの揃いにした。",
  "シャツは淡い青のブロード、細い白のストライプ、胸のボタンだけ。スカートは同じ青の無地ギャバジン。靴は濃い青のスムース、無地。近い色で、柄はシャツだけ。",
  "ジャケットはオリーブのコットン、無地、袖口だけ別布。インナーは生成りの天竺、無地。パンツはカーキのチノ、無地。靴は白のキャンバス、無地。上下で色を分けた。",
  "トップスは赤いニット、細かいリブ、装飾なし。ボトムは黄色のチェックの綿。靴は緑のスエード、無地、紫の紐。靴下は白いドット。パーツごとに別物。",
];

const STOCK_ACCESSORIES = [
  "細いリボンの髪留め",
  "小さなヘアピン",
  "布のカチューシャ",
  "丸い耳飾り",
  "短いフープ",
  "紐の短いネックレス",
  "布のチョーカー",
  "小さなブローチ",
  "細いバングル",
  "革の腕輪",
  "布のシュシュ",
  "ヘアクリップ",
  "一本のかんざし",
  "パールを一粒",
  "布のリストバンド",
  "帽子のピン",
  "細いアンクレット",
  "リボンタイ",
  "ボタン型のカフス",
  "小さな櫛",
];

function namedAccessory(cards: CardIn[]) {
  return cards.filter(
    (card) =>
      card.cat === "小物・装備" ||
      /ピアス|リボン|カチューシャ|ヘアピン|チョーカー|ネックレス|ブローチ|バングル|ブレスレット|イヤリング|シュシュ|ヘアバンド|ヘアクリップ|ティアラ|王冠|簪|かんざし|手袋|帽子|ベレー|鈴|真珠|アンクレット|眼鏡|伊達|扇子|ミサンガ|腕輪|ヘアゴム/.test(
        card.name,
      ),
  );
}

function namedGear(cards: CardIn[]) {
  return cards.filter((card) => card.cat === "武器" || card.cat === "メカ" || /装置|鎧/.test(card.name));
}

function extraRequest(
  kind: ExtraKind,
  cards: CardIn[],
  brief: string,
  scene: string,
  previous: string,
  redo: "" | "same" | "shift",
) {
  const accessories = namedAccessory(cards);
  const gear = namedGear(cards);
  const stock = accessories.length || redo === "same" ? "" : roll(STOCK_ACCESSORIES);
  const colorMind = kind === "coord" && redo !== "same" && Math.random() < 0.5 ? roll(COORD_COLOR) : "";
  const thingReach = kind !== "coord" && redo !== "same" ? roll(THING_REACH) : "";
  const concrete = "抽象語で終えるな。シンプル、オシャレ、未来的、神秘的、装飾的、小さめ、は書くな。見える形に置き換えろ。";
  const task =
    kind === "coord"
      ? [
          "着ている服を、パーツごとに一文で書け。",
          "最低でも、上着かトップス、ボトムスかスカート、靴。見えていればインナーと靴下も分ける。",
          "各パーツに、色、生地、柄、装飾を一つずつ書け。無地なら無地と書け。",
          colorMind ? "色は、指定された色の心理から外れない。心理の語は本文に書くな。" : "",
          "統一からバラバラまで、指定された揃え方に従え。いつも崩すな。いつも一色にもするな。",
          "属性が衣装を指名しているなら、その衣装の種類は替えず、パーツごとの色、生地、柄、装飾、着こなしだけを振れ。",
          "指名が無いなら、指定された振れ幅で作れ。鎧、制服、舞台衣装は、属性が求めていない限り使うな。",
          "左右の非対称は、属性か状況が求めていない限り書くな。",
          redo === "same" ? "" : roll(COORD_REACH),
          redo === "same" ? "" : roll(COORD_MATCH),
          colorMind,
        ]
      : kind === "accessory"
        ? [
            "アクセサリーを1文で書け。",
            "輪郭、部品の数、材質の表面、色、模様か無地、どこにつけるかを書け。",
            concrete,
            thingReach,
            "その人の属性、服、顔、関係、心情は書くな。属性名は並べるな。",
            accessories.length
              ? `指名された品だけを扱え。種類は替えるな。無地の定番で終えるな: ${accessories.map((card) => card.name).join("、")}`
              : redo === "same"
                ? "属性はアクセサリーを指名していない。前回の品の種類を保て。表面の形は具体的に替えろ。"
                : `属性はアクセサリーを指名していない。種類は「${stock}」だけ。無地の定番で終えるな。`,
            "薔薇、鎖、十字架、金の縁、硝子の小瓶は、属性が求めていない限り使うな。",
            "主役はアクセサリーにしない。",
          ]
        : [
            "装備か装置を1文で書け。",
            "輪郭、部品の数、材質、色、つなぎ目、持ち方を書け。巨大にするのは、その指定があるときだけ。",
            concrete,
            thingReach,
            "その人の属性、服、顔、関係、心情は書くな。属性名は並べるな。",
            gear.length
              ? `次と矛盾させない。本文でその名を解説するな: ${gear.map((card) => card.name).join("、")}`
              : "武器の属性は無い。武器にはしない。",
            "もう一人のキャラや乗り物の主役にはしない。",
          ];
  const steer =
    kind === "accessory"
      ? redo === "same"
        ? "前回と同じ品の種類と、奇抜か巨大かの度合いを保て。表面と接合の形だけ替えろ。抽象語で終えるな。文は写すな。"
        : redo === "shift"
          ? accessories.length
            ? "指名された品は残し、輪郭を別物にしろ。大きさだけを差分にするな。前回の文は写すな。"
            : "前回とは別の種類にしろ。見た目も別の具体にしろ。大きさだけを差分にするな。前回の品名は使うな。"
          : ""
      : kind === "gear"
        ? redo === "same"
          ? "前回と同じ装備の種類と、寸法の度合いを保て。接合と表面だけ替えろ。抽象語で終えるな。その人の説明は足すな。"
          : redo === "shift"
            ? "前回とは別の形にしろ。巨大にしただけを差分にするな。前回の名詞は使うな。その人の説明は足すな。"
            : ""
        : kind === "coord"
          ? redo === "same"
            ? "前回と同じ衣装の種類と、統一かバラバラかの揃え方を保て。色の置き方も保て。各パーツの組み合わせだけを替えろ。文は写すな。"
            : redo === "shift"
              ? colorMind
                ? "前回とは別の揃え方にしろ。色は指定した心理に移せ。前回の文は写すな。"
                : "前回とは別の揃え方にしろ。色の心理は指定しない。前回の文は写すな。"
              : ""
          : redo === "same"
          ? "前回と同じ方向を保て。種類は残し、組み合わせだけを替えろ。文は写すな。"
          : redo === "shift"
            ? "前回とは別の方向にしろ。色、柄、物を替えろ。前回の名詞は使うな。"
            : "";
  return [
    ...task,
    READING_RULE,
    PLAIN_PROSE,
    "ポーズは書くな。心情は書くな。場所は書くな。前置きと注釈は書くな。",
    "本文だけを返す。",
    steer,
    previous ? `前回: ${previous}` : "",
    kind === "coord" ? writerLine(cards, "picture") : "",
    kind === "coord" ? cardLines(cards) : "",
    kind === "coord" ? `フレーバー。繰り返すな: ${brief}` : "",
    kind === "coord" && scene ? `状況。繰り返すな: ${scene}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function runExtra(
  userId: string,
  data: {
    cards: CardIn[];
    brief: string;
    scene: string;
    previous: string;
    redo: "" | "same" | "shift";
    slot: ExtraKind;
  },
  note?: JobNote,
) {
  const blocked =
    blockedName(data.cards) || rejectPortraitText("style", data.brief) || rejectPortraitText("style", data.scene);
  if (blocked) return { ok: false as const, error: blocked };
  if (!allowText(userId)) return { ok: false as const, error: "文章が多すぎます。少し待ってください。" };
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return { ok: false as const, error: "この環境では文章を作れません。" };
  note?.("足すものを考えています", 0.4);
  let text = "";
  try {
    const raw = await askBrief(apiKey, extraRequest(data.slot, data.cards, data.brief, data.scene, data.previous, data.redo), 0.7);
    text = keepBrief(stripPictureNotes(raw), data.cards) ?? "";
  } catch {
    text = "";
  }
  note?.("足すものができました", 0.96);
  if (!text) {
    if (data.slot === "coord") {
      return { ok: true as const, text: roll(COORD_FALLBACK), choice: "指定が作れなかったので、こちらで一着にしました。" };
    }
    if (data.slot === "accessory") {
      const named = namedAccessory(data.cards);
      const text = named.length
        ? `${named.map((card) => card.name).join("と")}を一つ。平たい金具で、縁に小さな穴が三つ。`
        : roll(ACCESSORY_FALLBACK);
      return { ok: true as const, text, choice: "指定が作れなかったので、形を一つ決めました。" };
    }
    return { ok: true as const, text: roll(GEAR_FALLBACK), choice: "指定が作れなかったので、形を一つ決めました。" };
  }
  return { ok: true as const, text, choice: "" };
}

export async function runReference(
  userId: string,
  data: { cards: CardIn[]; coord: string; accessory: string; gear: string; clientId: string },
  note?: JobNote,
) {
  const blocked = [
    rejectPortraitText("style", data.coord),
    rejectPortraitText("style", data.accessory),
    rejectPortraitText("style", data.gear),
    blockedName(data.cards),
  ].find(Boolean);
  if (blocked) return { ok: false as const, error: blocked };
  if (!data.coord && !data.accessory && !data.gear) {
    return { ok: false as const, error: "先にコーデ、アクセサリー、装備のどれかを作ってください。" };
  }
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return { ok: false as const, error: "この環境では絵を生成できません。" };
  const slot = await takeSlot(userId);
  if (!slot || slot.ok !== true) return { ok: false as const, error: slot?.error ?? "いまは描けません。もう一度どうぞ。" };
  let done = false;
  try {
    note?.("参照を描いています", 0.45);
    const prompt = [
      "A design reference sheet on a plain light background.",
      "No person, no face, no hands, no pose, no scene, no letters, no labels.",
      "Show only these designs, separated, one view each:",
      data.coord ? `Follow the written clothes part by part. Match them only where that text matches them: ${data.coord}` : "",
      data.accessory ? `One accessory: ${data.accessory}` : "",
      data.gear ? `One device or piece of equipment. It may be oversized: ${data.gear}` : "",
      "Flat clear views. Not a character illustration.",
    ]
      .filter(Boolean)
      .join("\n");
    const res = await fetch("https://api.x.ai/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(70_000),
      body: JSON.stringify({
        model: "grok-imagine-image-2.0",
        prompt,
        n: 1,
        resolution: "2k",
        quality: "auto",
        response_format: "url",
      }),
    });
    if (!res.ok) return { ok: false as const, error: await failureReason(res) };
    const body = (await res.json()) as { data?: { url?: string }[] } | null;
    const url = body?.data?.[0]?.url;
    if (!url || !url.startsWith("https://")) return { ok: false as const, error: "参照画像のURLが返りませんでした。" };
    await addPortraitUse(data.clientId);
    done = true;
    note?.("参照ができました", 0.96);
    return { ok: true as const, url };
  } catch {
    return { ok: false as const, error: "参照画像を作れませんでした。もう一度どうぞ。" };
  } finally {
    if (!done) await releaseSlot(slot.id);
  }
}

function widerThanWaist(cards: CardIn[]) {
  return cards.some(
    (card) =>
      /足元|体格|フェチ|人外/.test(card.cat) ||
      /足元|脚|靴|ブーツ|裸足|スカート|全身|尻尾|水着|正座|寝転|添い寝/.test(card.name),
  );
}

function aboutCostume(cards: CardIn[]) {
  return cards.some(
    (card) => /衣装|服|制服|装い|ゴシック|軍装|界隈|パンク|モード|メイク|足元|宗教衣|仮面|サイバー|スチーム/.test(card.cat) || /ドレス|制服|鎧|着物|浴衣/.test(card.name),
  );
}

function faceCards(cards: CardIn[]) {
  return cards.filter(
    (card) =>
      card.cat === "目" ||
      card.cat === "顔・表情" ||
      card.cat === "メイク・飾り" ||
      /メカクレ|片目隠れ|眼帯|涙袋|まつげ|瞳色|カラコン|つけま|ウインク|上目遣い|流し目/.test(card.name),
  );
}

function faceLine(cards: CardIn[]) {
  const names = faceCards(cards).map((card) => card.name);
  if (!names.length) return "";
  return `The face is mandatory. Draw these so they stay readable: ${names.join(", ")}. Do not replace them with a default anime eye, a clean idol face, or a different eye shape. Makeup stays on the skin.`;
}

function pupilLine(cards: CardIn[]) {
  const eyes = cards.filter((card) => card.cat === "目");
  if (!eyes.length) return "";
  const bits = eyes.map((card) => {
    const note = noteFor(card);
    return note ? `${card.name}は${note}` : card.name;
  });
  return `瞳の形は絵柄より優先する。丸いアニメ瞳に描き直すな。瞳孔の形をその語の通りにしろ。${bits.join("。")}。`;
}

function roll<T>(list: T[]) {
  return list[Math.floor(Math.random() * list.length)];
}

type Fitted = { line: string; keys: string[] };

function pickFitted(list: Fitted[], brief: string) {
  let best = 0;
  const scores = list.map((item) => {
    let score = 0;
    for (const key of item.keys) if (brief.includes(key)) score += 1;
    if (score > best) best = score;
    return { item, score };
  });
  const pool = best > 0 ? scores.filter((row) => row.score === best) : scores;
  return roll(pool).item.line;
}

const PLACES: Fitted[] = [
  { line: "コンビニの通路", keys: ["コンビニ", "買いもの"] },
  { line: "学校の屋上", keys: ["屋上", "校舎"] },
  { line: "川沿いの道", keys: ["川辺", "川沿い", "河原"] },
  { line: "ワンルームの自室", keys: ["自室", "部屋", "ワンルーム"] },
  { line: "空いた電車の中", keys: ["電車", "車内"] },
  { line: "神社の参道", keys: ["神社", "参道", "鳥居"] },
  { line: "閉館後の体育館", keys: ["体育館", "ジム"] },
  { line: "屋台の前", keys: ["屋台"] },
  { line: "駅のホーム", keys: ["駅", "ホーム"] },
  { line: "台所", keys: ["台所", "キッチン", "料理"] },
  { line: "図書館の棚の間", keys: ["図書館", "本棚"] },
  { line: "バス停", keys: ["バス停"] },
  { line: "ベランダ", keys: ["ベランダ", "バルコニー"] },
  { line: "路地", keys: ["路地"] },
  { line: "野原", keys: ["野原", "草原"] },
  { line: "放課後の教室", keys: ["教室", "授業"] },
  { line: "階段の踊り場", keys: ["階段", "踊り場"] },
  { line: "公園のベンチ", keys: ["ベンチ", "公園"] },
  { line: "コインランドリー", keys: ["洗濯", "コインランドリー"] },
  { line: "ゲーセンの隅", keys: ["ゲーセン", "アーケード"] },
  { line: "フェリーの甲板", keys: ["フェリー", "甲板"] },
  { line: "高架の下", keys: ["高架"] },
  { line: "銭湯の入口。服は着たまま", keys: ["銭湯"] },
  { line: "駐輪場", keys: ["駐輪", "自転車"] },
  { line: "保健室", keys: ["保健室"] },
  { line: "音楽室", keys: ["音楽室", "練習室"] },
  { line: "水族館のトンネル", keys: ["水族館"] },
  { line: "古本屋", keys: ["書店", "古本"] },
  { line: "ラーメン屋のカウンター", keys: ["ラーメン"] },
  { line: "非常階段", keys: ["非常階段"] },
  { line: "温室", keys: ["温室"] },
  { line: "給湯室", keys: ["給湯室"] },
  { line: "タクシーの後部座席", keys: ["タクシー"] },
  { line: "港の桟橋", keys: ["埠頭", "桟橋", "港"] },
  { line: "自販機の前", keys: ["自販機"] },
  { line: "診察の待合", keys: ["待合", "診察"] },
  { line: "モニターに向かった机", keys: ["画面", "モニター", "キーボード", "端末"] },
  { line: "船の甲板", keys: ["海賊", "甲板", "舵"] },
  { line: "小さな舞台", keys: ["舞台", "ネタ"] },
  { line: "オフィスの隅", keys: ["職場", "オフィス", "会社"] },
  { line: "実験室の机", keys: ["実験", "研究室"] },
  { line: "コックピット", keys: ["操縦", "搭乗", "コックピット"] },
  { line: "道場", keys: ["道場", "稽古"] },
  { line: "喫茶店のカウンター", keys: ["カフェ", "喫茶"] },
  { line: "舞台裏", keys: ["楽屋", "舞台裏"] },
  { line: "砂浜", keys: ["砂浜", "海岸"] },
  { line: "サーバ室", keys: ["サーバ", "配線"] },
];

const OPEN_CLOTHES = [
  "a T-shirt and trousers",
  "a knit sweater with a skirt or slacks",
  "a tracksuit",
  "a shirt with the sleeves rolled",
  "a plain coat over plain clothes",
  "a hoodie",
  "a simple dress or a simple shirt",
  "workwear with no logo",
  "summer street clothes",
  "layered casual clothes",
  "a cardigan and a shirt",
  "a jacket and jeans",
  "a raincoat over ordinary clothes",
  "overalls",
  "a polo shirt and chinos",
  "a turtleneck and straight trousers",
  "a windbreaker and shorts",
  "a down vest over a long-sleeve shirt",
  "a linen shirt and cropped pants",
  "a smock over a tee",
  "a peacoat and dark trousers",
  "a denim shirt and work pants",
  "a wrap skirt and a tee",
  "a fleece and cargo pants",
];
const PRACTICAL_LIGHTS = [
  "手元のデスクライト",
  "天井のペンダント",
  "スタンドランプ",
  "モニターの光",
  "テレビの光",
  "ステージのスポット",
  "足元のフットライト",
  "ネオンの看板",
  "自販機の明かり",
  "スマホの画面",
  "計器のランプ",
  "LEDの線",
  "ランタン",
  "キャンドル",
  "鏡台の電球",
  "水槽の照明",
  "蛍光灯",
  "たき火",
];

function sceneLightCue(text: string) {
  const keyed: [RegExp, string][] = [
    [/モニター|画面|キーボード|端末|パソコン|配信/, "モニターの光"],
    [/舞台|ライブ|アイドル|ネタ|歌い手|演劇/, "ステージのスポット"],
    [/自販機/, "自販機の明かり"],
    [/楽屋|メイク/, "鏡台の電球"],
    [/キッチン|台所|夜食/, "冷蔵庫の明かり"],
    [/コックピット|操縦|車内|電車/, "計器のランプ"],
    [/キャンプ|焚き|焚火/, "たき火"],
    [/水槽|水族館/, "水槽の照明"],
    [/神社|ろうそく|占い|儀式/, "キャンドル"],
  ];
  const hit = keyed.find(([pattern]) => pattern.test(text));
  if (hit) return `この場なら${hit[1]}が合う。窓明かりや自然光に替えてもよい。光源は必須ではない。顔が読める明るさにしろ。光は一句で書け。`;
  return "光源は必須ではない。窓の光、昼光、曇り空、木漏れ日、日陰、月光でもよい。ランプや画面や火は、場がそれを求めるときだけでよい。暗い穴にはしない。光は一句で書け。";
}

const NATURAL_LIGHTS = [
  "窓からの昼光",
  "曇りの日の外光",
  "夕方の窓",
  "木漏れ日",
  "日陰のやわらかい光",
  "月光",
];

const OPEN_LIGHTS = [
  "one desk lamp close to the face",
  "a pendant lamp overhead",
  "a floor lamp beside them",
  "monitor glow as the key light, face still readable",
  "a television lighting the room",
  "a stage spotlight, one source",
  "footlights from a low stage",
  "a neon sign as the key light",
  "a vending machine lighting them",
  "a phone screen held near the face",
  "instrument lamps in a cockpit or dashboard",
  "a thin LED strip along a shelf",
  "a lantern at hand height",
  "one candle, with enough fill to read the face",
  "vanity bulbs around a mirror",
  "aquarium light from one side",
  "daylight through a nearby window",
  "soft overcast daylight",
  "shade, with the face still readable",
  "moonlight, cool and dim but the face readable",
  "late afternoon sun from one side",
  "a fluorescent sign",
  "a small fire or stove flame",
  "fluorescent ceiling tubes",
  "orange sodium street light",
  "sparse street light",
];

const BRIGHT_LIGHTS = [
  "a bright desk lamp, the face fully lit",
  "a pendant lamp, even and bright",
  "a ring light or vanity bulbs, clean and bright",
  "a lit monitor plus a warm lamp, both bright enough to read the face",
  "stage wash, bright and even, not a dark club",
  "a bright sign or vending machine lighting the person",
  "overhead light or open daylight, even and bright",
  "a lantern or work light close by, colors clear",
  "hard noon sun, only if they are outdoors",
  "clear morning sunlight outdoors",
  "bright overcast outdoors, shadows open",
];
const POSES: Fitted[] = [
  { line: "standing with weight on one leg and the other foot lifted", keys: ["片足", "立ち方"] },
  { line: "standing square, arms relaxed, head upright", keys: ["直立", "気をつけ"] },
  { line: "arms crossed, weight on one hip", keys: ["腕を組", "腕組"] },
  { line: "hands on hips", keys: ["腰に手", "腰手"] },
  { line: "hands in pockets", keys: ["ポケット"] },
  { line: "pointing, the other arm down", keys: ["指さ", "指差"] },
  { line: "seated and facing a screen, hands over a keyboard", keys: ["画面", "キーボード", "端末"] },
  { line: "sitting in a chair, torso upright", keys: ["椅子", "腰掛"] },
  { line: "sitting on the floor with the legs folded", keys: ["床に座", "あぐら", "正座"] },
  { line: "sitting on a step, torso upright", keys: ["段差", "階段"] },
  { line: "walking toward the viewer", keys: ["歩い", "歩行", "歩いて"] },
  { line: "stopped mid-stride", keys: ["立ち止", "足を止"] },
  { line: "turning to look back, body still in motion", keys: ["振り返"] },
  { line: "leaning forward over a surface", keys: ["前のめ", "身を乗"] },
  { line: "leaning back against a wall", keys: ["もたれ", "壁にも"] },
  { line: "crouching, heels down, head up", keys: ["しゃが"] },
  { line: "one knee on the ground, torso upright", keys: ["片膝"] },
  { line: "reaching upward", keys: ["手を伸", "伸び上"] },
  { line: "holding something at chest height", keys: ["抱え", "胸の前"] },
  { line: "adjusting a sleeve or a collar", keys: ["襟", "袖を"] },
  { line: "one hand raised in a wave", keys: ["手を振"] },
  { line: "stretching both arms overhead", keys: ["伸びを"] },
  { line: "looking at their own hands, head only slightly lowered", keys: ["手元"] },
  { line: "a wide stance, one foot forward", keys: ["大股", "踏ん張"] },
  { line: "perched on the edge of a desk", keys: ["机の端", "机に"] },
  { line: "one hand covering a laugh, eyes still visible", keys: ["笑い", "笑う", "口元"] },
  { line: "stepping up onto a low edge", keys: ["踏み出", "片足を"] },
  { line: "a ready stance with a weapon held down, not attacking", keys: ["構える", "刀", "剣"] },
  { line: "reading, the book or paper held up", keys: ["読ん", "本を"] },
  { line: "drinking from a cup held at the mouth", keys: ["飲ん", "カップ"] },
  { line: "calling out, one hand cupped at the mouth", keys: ["叫", "呼びかけ"] },
  { line: "kneeling beside an object on the floor, back straight", keys: ["跪", "膝をつ"] },
  { line: "spinning on one foot", keys: ["回転", "くるり"] },
  { line: "tying a shoe, one foot raised", keys: ["靴ひも", "履き"] },
  { line: "arms spread for balance", keys: ["バランス", "両腕"] },
  { line: "sitting sideways, one arm over the chair back", keys: ["横座", "背もたれ"] },
  { line: "mid-bow from the waist, face still visible", keys: ["お辞儀", "一礼"] },
  { line: "running a hand through the hair", keys: ["髪をかき", "髪に手"] },
  { line: "lying on their back, awake and clothed", keys: ["寝転", "仰向", "昼寝"] },
  { line: "lying on their side, face visible, clothed", keys: ["横向き", "寝そべ"] },
  { line: "tripping, one hand reaching for the ground", keys: ["転ん", "こけ", "よろけ"] },
  { line: "just slipped, one knee down, torso up", keys: ["滑", "転倒"] },
  { line: "mid-jump, both feet off the ground", keys: ["跳", "ジャンプ"] },
  { line: "sprinting, body leaned forward", keys: ["走", "疾走"] },
  { line: "the instant a kick leaves the ground, only one leg extended", keys: ["蹴", "ヒーロー", "空手"] },
  { line: "a punch just thrown, the other arm chambered", keys: ["パンチ", "拳", "格闘"] },
  { line: "landing, one knee soft, face still forward", keys: ["着地", "ヒーロー", "忍者"] },
  { line: "a dance step with one foot still in the air", keys: ["アイドル", "ダンス", "踊", "チア"] },
  { line: "one hand making a peace sign, the other arm down", keys: ["配信", "ピース", "アイドル"] },
  { line: "a tree pose, one foot at the inner thigh, hands overhead", keys: ["ヨガ", "軟体", "柔軟"] },
  { line: "a warrior pose, front knee bent, arms reaching opposite ways", keys: ["ヨガ", "ストレッチ"] },
  { line: "mid-swing with a bat or racket, face still visible", keys: ["野球", "テニス"] },
  { line: "the moment before entering the water, body long", keys: ["水泳", "競泳"] },
  { line: "playing a wind instrument, cheeks not distorted", keys: ["吹部", "笛"] },
  { line: "reclining, legs stretched, clothed", keys: ["寝そべ", "足を投げ"] },
  { line: "ducking, torso low, face still visible", keys: ["かが", "身をかが"] },
  { line: "full body, weight on one leg, facing out", keys: [] },
  { line: "caught mid-gesture, head upright", keys: [] },
  { line: "a low angle, chin slightly raised", keys: [] },
  { line: "over the shoulder, looking back at the viewer", keys: [] },
];

const OPEN_GAZES = [
  "eyes meeting the viewer",
  "looking just past the camera, chin level",
  "looking up",
  "looking to the left at eye level",
  "looking to the right at eye level",
  "a sidelong glance that still shows both eyes",
  "looking back over the shoulder toward the viewer",
  "chin raised, gaze forward",
  "eyes closed, head upright",
  "looking at a distant point at eye height, not the floor",
  "a direct calm stare",
  "looking toward a nearby lamp or screen at eye level",
];

function faceNotes(cards: CardIn[]) {
  return faceCards(cards)
    .map((card) => {
      const note = noteFor(card);
      return note ? `${card.name}は${note}` : "";
    })
    .filter(Boolean)
    .join("。");
}

function faceCast(cards: CardIn[], hint: string, previous = "") {
  const text = `${hint}\n${cards.map((card) => card.name).join("\n")}`;
  const named = faceCards(cards).map((card) => card.name);
  const blank = /無表情|無感情|無愛想|クーデレ|塩顔|ダウナー/.test(text);
  const pretty = /美形|美人|イケメン|美女|アイドル|王子|王女|ヒロイン|主人公/.test(text);
  const maro = named.some((name) => name === "麻呂眉" || name === "磨呂眉");
  const brow = maro
    ? "short thick rounded maromayu brows painted just above the brow line, natural brows absent"
    : roll(["high brows", "low straight brows", "uneven brows", "thin arched brows", "thick brows"]);
  const eye = roll(["narrow eyes", "wide-set eyes", "heavy-lidded eyes", "small sharp eyes", "large calm eyes", "almond eyes"]);
  const nose = roll(["a short nose", "a straight nose", "a broad nose", "a long nose"]);
  const mouth = roll(["a small mouth", "a thin mouth", "a wide mouth", "a closed mouth"]);
  const jaw = roll(["a round jaw", "a long jaw", "a square jaw", "a soft jaw"]);
  const skin = roll(["matte skin", "freckled skin", "even pale skin", "warm skin"]);
  const air = blank
    ? "a blank expression"
    : pretty
      ? roll(["a beautiful face", "a handsome face", "a composed beautiful face"])
      : roll(["a blank expression", "a slight smile", "a tired look", "a beautiful face", "an ordinary face", "a sharp face"]);
  const keep = named.length ? ` Keep these readable: ${named.join(", ")}.` : "";
  const differ = previous ? " Not the same arrangement as before." : "";
  return `${brow}, ${eye}, ${nose}, ${mouth}, ${jaw}, ${skin}, ${air}.${keep}${differ}`;
}

function faceRole(cards: CardIn[]) {
  const named = faceCards(cards).map((card) => card.name);
  if (named.length) {
    return `属性が顔を指名している。それは残せ: ${named.join("、")}。指名のない部品だけを、毎回違う組み合わせにしろ。無表情でも美形でもよい。`;
  }
  return "顔の指名は無い。無表情、美形、地味、癖のある顔のどれでもよい。眉、目、鼻、口、輪郭が毎回同じにならない具体的な一文にしろ。";
}

function faceDraftOk(text: string) {
  if (!text || /no role is named|do not assume a masterpiece/i.test(text)) return false;
  const parts = text.match(/brow|eye|nose|mouth|jaw|skin|expression|smile|blank|beautiful|handsome|眉|目|鼻|口|輪郭|肌|無表情|美形/gi);
  return (parts?.length ?? 0) >= 2;
}

function faceAsk(cards: CardIn[], brief: string, scene: string, previous: string, redo: "" | "same" | "shift" = "") {
  const named = faceCards(cards).map((card) => card.name).join("、");
  const notes = faceNotes(cards);
  const steer =
    redo === "same"
      ? "前回と同じ顔立ちの方向を保て。眉や目の種類は残し、大きさか高さだけを替えろ。左右のずれは、前回に無ければ足すな。"
      : redo === "shift"
        ? "前回とは別の顔立ちにしろ。眉、目、鼻、口、輪郭を替えろ。前回の形容は使うな。"
        : "";
  return [
    "この人の顔を、絵へ渡す英文の一文で組み立てろ。",
    "眉の高さ、目の大きさ、鼻、口、輪郭、肌の仕上げ、をその一文に入れろ。",
    "左右のずれは、属性や状況が非対称を求めていない限り書くな。揃った顔でよい。",
    faceRole(cards),
    named ? `指名された目、表情、メイクは残し、その周りの部品を替えろ: ${named}` : "目の形を、毎回同じアニメ目に戻すな。",
    notes ? `顔の指名は次の意味で描け。別の読みや別の眉にするな: ${notes}` : "",
    "無表情も美形も、結果としてあってよい。禁止の説明は書くな。",
    "服、ポーズ、場所、心情、役の解説は書くな。",
    steer,
    previous ? `前回: ${previous}` : "",
    writerLine(cards, "picture"),
    "英文の一文だけを返せ。",
    `フレーバー。顔の部品以外は写すな: ${brief}`,
    scene ? `状況。顔の部品以外は写すな: ${scene}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function faceReviewAsk(draft: string, cards: CardIn[]) {
  const named = faceCards(cards).map((card) => card.name).join("、");
  const notes = faceNotes(cards);
  return [
    "次の顔の文を読め。",
    "役の説明や、禁止の文だけなら捨てて、眉、目、鼻、口、輪郭、肌が分かる一文に書き直せ。",
    "無表情や美形はそのまま残してよい。美形だから捨てるな。",
    named ? `指名された目、表情、メイクは残す: ${named}` : "",
    notes ? `指名の意味は保て: ${notes}` : "",
    "すでに部品が二つ以上あれば、文をそのまま返せ。",
    "英文の一文だけを返せ。",
    `文: ${draft}`,
  ]
    .filter(Boolean)
    .join("\n");
}

async function buildFace(
  apiKey: string,
  cards: CardIn[],
  brief: string,
  scene: string,
  previous: string,
  note?: JobNote,
  redo: "" | "same" | "shift" = "",
) {
  note?.("顔を決めています", 0.5);
  const take = async (prompt: string) => {
    try {
      const raw = await askBrief(apiKey, prompt, 0.7);
      return clean(stripUnsafeBrief(stripBriefChrome(raw)).replace(/\s+/g, " "), 320);
    } catch {
      return "";
    }
  };
  let draft = await take(faceAsk(cards, brief, scene, previous, redo));
  if (!faceDraftOk(draft)) {
    note?.("顔を読み返しています", 0.55);
    const reviewed = await take(faceReviewAsk(draft || "empty", cards));
    draft = faceDraftOk(reviewed) ? reviewed : "";
  }
  return draft || faceCast(cards, `${brief}\n${scene}`, previous);
}

export async function runFace(
  userId: string,
  data: { cards: CardIn[]; brief: string; scene: string; previous: string; redo: "" | "same" | "shift" },
  note?: JobNote,
) {
  const blocked =
    blockedName(data.cards) || rejectPortraitText("style", data.brief) || rejectPortraitText("style", data.scene);
  if (blocked) return { ok: false as const, error: blocked };
  if (!allowText(userId)) return { ok: false as const, error: "文章が多すぎます。少し待ってください。" };
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return { ok: false as const, error: "この環境では文章を作れません。" };
  const text = await buildFace(apiKey, data.cards, data.brief, data.scene, data.previous, note, data.redo);
  note?.("顔ができました", 0.96);
  return { ok: true as const, text, choice: "" };
}
const OPEN_RENDERS = [
  "1990s cel, flat color, hard shadow",
  "current TV anime with restrained highlights",
  "a color manga page with visible ink",
  "a shoujo magazine page, soft and not glossy",
  "matte thicker paint",
  "watercolor on paper",
  "risograph with two or three inks",
  "pencil line and flat digital color",
  "gouache, opaque and matte",
  "screen-tone with one spot color",
  "colored pencil on paper",
  "ink wash with a few flat colors",
  "a flat cartoon with thick outlines, not anime",
  "super-deformed, big head and short limbs",
  "gekiga, heavy ink and harsh shadow, adult manga",
  "a 3D anime character, toon-shaded game model, not a photo",
  "a chibi cartoon with simple shapes",
];

const BRIGHT_RENDERS = [
  "current TV anime, saturated color and clear highlights",
  "glossy cel, bright and flat",
  "a light-novel cover, bright and readable",
  "a Sunday-morning cartoon, simple and high-key",
  "digital anime on a pale background",
  "marker color, clean and bright",
  "a bright cartoon, graphic and flat",
  "super-deformed, bright and simple",
  "a colorful 3D character, game render, not a photograph",
  "gekiga ink in a well-lit scene, not cute",
];

function colorLock(names: string) {
  if (/白軍服|白コート|白シャツ|白装束|白ロリ/.test(names)) return " Keep the named white.";
  if (/黒礼服|黒コート|黒ワンピ|黒ドレス|黒ロリ|全身黒/.test(names)) return " Keep the named black.";
  if (/赤ドレス/.test(names)) return " Keep the named red.";
  return "";
}

function stylingLine(cards: CardIn[]) {
  const names = cards.map((card) => card.name).join("\n");
  if (!/袖カバー|片袖出し|裾出し|前結び|腰巻き|インナー見せ|肩掛け|着崩し|腕まくり/.test(names)) return "";
  return roll([
    "Show the named way of wearing the clothes. Do not replace the outfit, and do not add bare skin.",
    "The named styling is the only change. Keep the rest of the clothes simple.",
    "Apply that styling to one place, such as a sleeve, a hem, or a shoulder. Do not restyle everything.",
  ]);
}

function costumeVariant(cards: CardIn[]) {
  const names = cards.map((card) => card.name).join("\n");
  const fields: { hit: boolean; lines: string[] }[] = [
    {
      hit: /ゴスロリ|ロリータ|クラロリ|姫ロリ|和ロリ|黒ロリ|白ロリ|パンクロリ|カジュアルロリ|ミリロリ|甘ロリ|和ゴス/.test(names),
      lines: [
        "Stay in the named lolita or gothic subtype. Use quieter trim than the famous version. Do not turn it into a school uniform or a real military uniform.",
        "Stay in the named subtype. Change the cloth to stripes, checks, or a small geometry. Do not switch subtype.",
        "Stay in the named subtype. Redesign one part, such as the sleeve or the headpiece, and keep the skirt shape of that subtype.",
      ],
    },
    {
      hit: /魔法少女衣装|変身ヒロイン|戦隊スーツ|ヒーローコスチューム|仮面ヒーロー|プラグスーツ|パワードスーツ|パイロットスーツ|アイドル衣装|魔女ローブ|バニー|キャットスーツ|レオタード/.test(names),
      lines: [
        "The named costume keeps its silhouette, but not the single most famous color scheme.",
        "The named costume keeps its silhouette and uses a custom color block.",
        "The named costume keeps its silhouette and looks field-used, not newly unwrapped.",
        "The named costume keeps its silhouette, with one redesigned piece such as the collar, belt, or boots.",
      ],
    },
    {
      hit: /軍服|白軍服|戦闘服|将校コート|制帽|軍医/.test(names),
      lines: [
        "Military clothing as a field uniform, not the parade dress. Keep the same garment family.",
        "Military clothing cut like a game costume: panels and belts, not a real-world regulation uniform. Keep the same garment family.",
        "The named military piece worn out of regulation: collar open, one insignia absent, one civilian layer underneath.",
        "Military clothing in a non-default color blocking that still reads as a uniform. Keep the same garment family.",
      ],
    },
    {
      hit: /女騎士|聖騎士|暗黒騎士|重騎士|魔法騎士|修道騎士|騎士|鎧/.test(names),
      lines: [
        "The named armor, plain and functional, not ceremonial.",
        "The named armor as a game design: one extra strap or panel. Keep the named alignment and weight.",
        "The named armor, field-repaired, with cloth visible under one plate.",
        "The named armor, ceremonial for that alignment only. Do not swap holy, dark, and heavy.",
      ],
    },
    {
      hit: /制服|セーラー服|学ラン|ブレザー|(?:^|\n)JK(?:\n|$)/.test(names),
      lines: [
        "The named school uniform, regulation, but not the single most drawn sailor or gakuran.",
        "The named school uniform, worn a little loose. Do not turn it into casual clothes.",
        "The named school uniform as a fictional academy design. Same garment family, not a real school.",
        "The named school uniform with one customized piece, such as the collar, ribbon, or hem.",
      ],
    },
    {
      hit: /体操着|ジャージ|スク水|競泳|ブルマ|チア|水着|ビキニ|ラッシュガード/.test(names),
      lines: [
        "The named sports garment, standard cut, in a non-default color. Do not make the cut more revealing.",
        "The named sports garment as a club version. Same garment.",
        "The named sports garment as a game costume of that same garment. Do not change the garment type.",
        "The named sports garment with a different trim only. Do not make the cut more revealing.",
      ],
    },
    {
      hit: /修道服|神父服|巫女装束|袈裟|司祭衣|白装束/.test(names),
      lines: [
        "The named religious garment, orthodox and simple.",
        "The named religious garment, travel-worn.",
        "The named religious garment in another order's color. Same garment.",
        "The named religious garment with almost no metal ornament.",
      ],
    },
    {
      hit: /漢服|韓服|アオザイ|サリー|レヘンガ|クルタ|キルト|ディアンドル|ポンチョ|サラファン|カフタン|ダシキ|ケバヤ|デール|琉装|甚平|作務衣|唐装|和服|着物|浴衣|袴|道着|着物コート|袴スカート|浴衣ドレス|チャイナドレス|紋付|羽織|舞妓|花魁/.test(names),
      lines: [
        "The named traditional garment, in its formal cut. Do not replace it with a kimono, a qipao, or a Western dress unless that is the named garment.",
        "The named traditional garment, everyday cloth of that same culture. Do not switch cultures.",
        "The named traditional garment, one historical or regional cut of that same garment. Do not mix in another culture's costume.",
        "The named traditional garment, one contemporary change such as the sleeve or the length. The garment and the culture stay.",
      ],
    },
    {
      hit: /白衣|ナース|エプロン|戦闘メイド|メイド|ウェイトレス/.test(names),
      lines: [
        "The named work clothes, practical, not a costume poster.",
        "The named work clothes styled as that job's costume, still that job.",
        "The named work clothes after a shift, slightly worn.",
        "The named work clothes in one non-default color. Same job.",
      ],
    },
    {
      hit: /応援団服|ハチマキ|法被|タスキ|男役|娘役|特攻服|長ラン|白線|サラシ|着流し|ピンストライプ|中折れ帽|暴力団|マフィア|極道|侠客|ヤンキー|スケバン|番長/.test(names),
      lines: [
        "One person in the clothes that the named word implies. No crowd, no crime, and no weapon in use.",
        "The same named clothes, a little worn. Still one person. Do not add a gang, a stage full of people, or a vehicle.",
        "The same named clothes with one change of trim. Do not switch them to a nurse coat or a military parade uniform.",
        "The named clothes as a story costume of that same type. Keep the silhouette that makes the word recognizable.",
      ],
    },
    {
      hit: /(?:^|\n)(?:教授|博士|研究者|講師|アーティスト|画家)(?:\n|$)/.test(names),
      lines: [
        "The named profession, one adult. A plain jacket or a work shirt. Not a nurse, not a school uniform, and not a mad scientist.",
        "The named profession in a simple smock or a lab coat that is not a hospital nurse. One notebook or one brush, not a pile.",
        "The named profession in clothes marked by work, still ordinary. No horror laboratory.",
        "The named profession dressed for a lecture or a studio. Quiet cloth, no armor.",
      ],
    },
    {
      hit: /ドレス|ウェディング|スーツ|礼服|喪服|舞台衣装/.test(names),
      lines: [
        "The named formal garment, classic cut, little ornament.",
        "The named formal garment in a current fashion cut. Same garment.",
        "The named formal garment with one unusual tailoring choice, such as the lapel or the hem.",
        "The named formal garment in a non-default color blocking. Same garment.",
      ],
    },
    {
      hit: /サイバー|テックウェア|ネオンライン|LEDマスク|飛行帽|真鍮ゴーグル/.test(names),
      lines: [
        "The named tech or steam clothing, a clean product design.",
        "The named tech or steam clothing, worn and scavenged.",
        "The named tech or steam clothing with one handmade modification. Keep the same materials.",
      ],
    },
  ];
  const field = fields.find((item) => item.hit);
  if (!field) return "";
  const locked = colorLock(names);
  const pool = locked ? field.lines.filter((line) => !/color block|another order's color|non-default color/.test(line)) : field.lines;
  return roll(pool) + locked;
}

function gapFill(
  cards: CardIn[],
  style: string,
  bright: boolean,
  hint: string,
  brief: string,
  pose: string,
  holdDirection = false,
  detail = "usual",
  safeCloth = false,
  faceBuilt = false,
  coordGiven = false,
) {
  const lines = [];
  if (!holdDirection) lines.push(`Light. A lamp is not required. Window light, daylight, overcast, shade, and moonlight are allowed. If the situation names a source, use that. Keep the face readable. If it names none: ${roll(bright ? BRIGHT_LIGHTS : [...OPEN_LIGHTS, "daylight through a window", "overcast daylight", "moonlight with a readable face"])}.`);
  if (pose) lines.push(`Pose. Draw this body pose. Do not replace it with standing or sitting: ${pose}`);
  const namedFace = faceCards(cards);
  if (namedFace.length) {
    lines.push(`Do not override these eyes or makeup: ${namedFace.map((card) => card.name).join(", ")}.`);
  } else if (!holdDirection) {
    lines.push(`Gaze, unless a pose already sets it: ${roll(OPEN_GAZES)}. Not a bowed head or eyes on the floor.`);
  }
  let clothExtra = "";
  const variant = holdDirection || coordGiven ? "" : costumeVariant(cards);
  if (coordGiven) {
    /* コーデの文が衣装を決める。別の服の指示は足さない。 */
  } else if (!aboutCostume(cards) && !variant) {
    if (!holdDirection) {
      const cloth = clothLine(cards, detail, safeCloth);
      lines.push(cloth.text);
      clothExtra = cloth.extra;
    }
  } else if (!holdDirection && detail !== "plain" && oddFashion(cards)) lines.push(oddClothLine());
  else if (!holdDirection && detail !== "plain" && eccentricNamed(cards)) {
    lines.push("The keyword already names a street or scene fashion. Keep that exact scene, and change the cut or the layering. Do not collapse it into a school uniform, a military uniform, or a plain T-shirt.");
  } else if (variant) lines.push(variant);
  const styling = holdDirection ? "" : stylingLine(cards);
  if (styling) lines.push(styling);
  if (!style && !holdDirection) lines.push(`Medium: ${roll(bright ? BRIGHT_RENDERS : OPEN_RENDERS)}.`);
  return { text: lines.join("\n"), extra: clothExtra };
}

function moodFor(mode: Mode, bright: boolean) {
  if (bright) {
    return mode === "ura"
      ? "The moment can be bright. Do not force a dim room or one nightclub look."
      : mode === "chaotic" || mode === "mix"
        ? "A strange but readable moment. Bright color is allowed. Not a default dark-fantasy costume."
        : "A bright character drawing. A clear ordinary picture is fine. Not a masterpiece poster.";
  }
  return mode === "ura"
    ? "A private moment. Not a poster and not one nightclub look."
    : mode === "chaotic" || mode === "mix"
      ? "A strange but readable moment. Not a poster and not a default dark-fantasy costume."
      : "A character drawing. Not a promotional key visual. Not a default masterpiece face.";
}

function askedForDark(cards: CardIn[]) {
  return cards.some((card) => /夜|闇/.test(`${card.name}${card.cat}`));
}

function styleLock(style: string) {
  if (style === "90年代セル") return "Rendering lock: two flat colors, one hard shadow, one eye highlight. No gradient and no gloss.";
  if (style === "現代アニメ") return "Rendering lock: thin line, hair gradient, several eye highlights, a slight sheen.";
  return "";
}

function detailLine(detail: string) {
  if (detail === "dense") return "More surface detail than a normal illustration.";
  if (detail === "calm") return "Less detail than a normal illustration. Broad shapes.";
  if (detail === "plain") return "Minimal detail. Flat shapes, little texture.";
  return "";
}

function styleHint(style: string) {
  const known: Record<string, string> = {
    現代アニメ: "Current TV anime. A thin tapered line. Hair is a soft gradient with several small highlights. Eyes are large, with layered catches. Skin has a slight sheen. Shadow is one clean shape plus a thin rim light. Not a 1990s two-tone cel, and not thick ink.",
    "90年代セル": "1990s television cel. Two flat tones only: a base color and one hard-edged shadow. One thick even ink line. Each eye has a single hard white highlight, not stacked catches. No gradient, no rim light, no glossy skin, no airbrush. Few colors. Not a modern digital anime face.",
    少年誌のインク: "Weekly shonen ink. Strong contour, hard shadow or tone, an angular face. Not soft shoujo, and not painterly.",
    少女漫画: "Shoujo manga. Fine decorative line, large patterned eyes, open space, delicate hair. Not shonen ink, and not a thick cartoon outline.",
    厚塗り: "Thick digital paint. Soft edges, layered color, light modeled by paint. Not flat cel bands.",
    水彩: "Watercolor on paper. Translucent washes, paper grain, bleeding edges. Not cel shading, and not a heavy ink contour.",
    アーティスティック: "An artwork, not a character model sheet. Visible brush or uneven line, color chosen for the picture. The face stays readable, but it is not an idol face and not cel-shaded anime. Not a photo, and not a 3D render.",
    カートゥーン: "A Western cartoon. Thick even outline, flat color, graphic shapes, simplified hands. The face is a cartoon design, not an anime beauty.",
    デフォルメ: "Super-deformed. The head is about half the height, the body and limbs are short, the hands are simple. Not normal anime proportions, and not a stick figure.",
    極デフォルメ: "Simpler than super-deformed. A few large geometric shapes: a huge round or oval head, a tiny torso, limbs as tubes or sticks. Eyes are flat graphic shapes, not anime irises with stacked highlights. One thick contour, flat color, almost no shading. Not chibi anime.",
    劇画: "Gekiga. Heavy realistic manga ink, harsh shadow, adult proportions, a lined face. Not cute, and not large anime eyes.",
    "3Dキャラ": "A 3D toon-shaded game model. Solid volume, simple materials, game lighting. Not a photograph, and not a flat drawing.",
  };
  return known[style] ?? `Draw in this manner, not as a default anime face: ${style}`;
}

const LIMB_DELTA = new Set(["多腕", "触手", "四足", "隻腕", "不定形", "融合", "群体", "マニピュレーター", "機械腕", "義手"]);

function limbDelta(cards: CardIn[]) {
  return cards.some((card) => LIMB_DELTA.has(card.name));
}

const ODD_FEET = new Set(["獣脚", "鳥脚", "四足", "蹄", "水かき"]);

function bodyLine(cards: CardIn[]) {
  if (limbDelta(cards)) return "Draw the arm and leg count the keywords name. Do not add an extra limb to hold an item.";
  if (cards.some((card) => ODD_FEET.has(card.name))) return "Two arms and two hands. Feet are the kind the keywords name. No extra foot.";
  if (cards.some((card) => card.name === "裸足")) return "Two arms, two hands, five fingers, two bare feet. No shoes.";
  return "Two arms, two hands, five fingers, two feet. Shoes may be off. An item may be worn, held, or set beside the body. Do not add a hand to hold it.";
}

const FILLER_DIRECTIONS = [
  "plain stitching, pockets, and ordinary buttons",
  "paper, a ticket, or a simple sticker",
  "stripes, checks, or a small geometric print",
  "a cloth badge or a plain pin",
  "tape, a sewn patch, or a cloth label",
  "a pen, a strap, or a plain key ring",
  "a cuff, a scarf edge, or an umbrella handle",
  "a wooden toggle or a cord stopper",
  "a folded handkerchief or a knit rib",
  "a canvas patch or a snap button",
  "a zipper pull or a belt keeper",
  "a ceramic bead or a matte button",
  "a drawstring or a fabric bow",
  "a pencil, a notebook corner, or a cloth loop",
  "a velcro tab or a rubber fastener",
  "a single colored thread or a darned patch",
  "one small flower, not a bouquet",
  "one thin chain",
  "a narrow stitched gold edge or a small embroidered mark",
  "a small glass bottle kept in a pocket",
];

const CLOTH_PATTERNS = [
  "a solid color",
  "narrow stripes",
  "a small check",
  "gingham",
  "a quiet dot",
  "herringbone",
  "a color block of two colors",
  "ribbed knit",
  "denim texture",
  "windowpane check",
  "a small floral print on one garment only",
  "a panel of a second plain color",
];

const CLOTH_WEAR = [
  "nothing extra",
  "nothing extra",
  "nothing extra",
  "nothing extra",
  "nothing extra",
  "nothing extra",
  "a knit cap",
  "a soft scarf",
  "a narrow belt",
  "short gloves",
  "a necktie",
  "a beret",
  "a baseball cap",
  "patterned socks",
  "one thin bracelet",
  "a pocket square",
  "a single small flower, not a bouquet",
  "one thin chain",
  "a narrow stitched edge or a small embroidered mark",
  "a small glass bottle kept in a pocket",
];

const ODD_CLOTHES = [
  "an asymmetric hem, one side long and one side short, over simple clothes",
  "a sculptural collar larger than the shoulders, with a plain body",
  "a deconstructed jacket, seams visible, over a simple dress or trousers",
  "extreme sleeves only, the rest of the outfit quiet",
  "a stiff geometric dress, more architecture than print",
  "a tailored jacket with a sport skirt or shorts, mismatched on purpose",
  "a long coat with one architectural fold, not a cape and not armor",
  "stacked collars and an otherwise quiet outfit, no jewelry pile",
  "unusual color-block panels, no character print and no logo",
  "a very high waist or a very low waist, still fully clothed, not lingerie",
  "wrapped cloth that is not a kimono and not a costume",
  "one exaggerated proportion, such as a cropped jacket over very wide trousers",
];

function oddFashion(cards: CardIn[]) {
  const names = cards.map((card) => card.name).join("\n");
  if (/コンサバ|ノームコア|清楚|塩顔|地味|質素|ボーイッシュ|クーデレ/.test(names)) return false;
  return /モード系/.test(names);
}

function eccentricNamed(cards: CardIn[]) {
  return cards.some((card) => /原宿系|デコラ|ゆめかわ|Y2K|サブカル系|パンク|地雷|量産型|ギャル|V系/.test(card.name));
}

function oddClothLine() {
  return `One eccentric but wearable fashion outfit, still one clothed person: ${roll(ODD_CLOTHES)}. Do not turn it into armor, a uniform, a school outfit, or a plain T-shirt.`;
}

function clothTone(cards: CardIn[]) {
  if (oddFashion(cards)) return "odd";
  const text = cards.map((card) => `${card.name}\n${card.cat}`).join("\n");
  const plain = /塩顔|地味|質素|清貧|無地|シンプル|ナチュラル|ボーイッシュ|無機質|無感情|無表情|ダウナー|陰キャ|根暗|寡黙|無口|無愛想|帰宅部|真面目|すっぴん|禁欲|ストイック|ミニマル|清楚|クーデレ/.test(text);
  const ornate = /ゴシック|ロリータ|ゴスロリ|アイドル|お嬢|ギャル|量産型|地雷|派手|チャラ|ホスト|ビジュアル|魔法少女|フリル|キラキラ|ティアラ|王女|セレブ|港区/.test(text);
  if (plain && !ornate) return "plain";
  if (ornate && !plain) return "ornate";
  return "open";
}

const BARE_CLOTH = "Solid cloth. No added wearable.";

function clothLine(cards: CardIn[], detail: string, safeCloth = false) {
  const tone = detail === "plain" ? "plain" : clothTone(cards);
  if (tone === "odd") return { text: oddClothLine(), extra: "" };
  const bare = tone === "plain" || (tone === "open" && Math.random() < 0.34);
  if (bare) return { text: `No keyword names clothes. Coordinate: ${roll(OPEN_CLOTHES)}. ${BARE_CLOTH}`, extra: "" };
  if (tone === "open" && Math.random() < 0.18) return { text: oddClothLine(), extra: "" };
  const patterns = tone === "ornate" ? CLOTH_PATTERNS.filter((item) => item !== "a solid color") : CLOTH_PATTERNS;
  const wear = (tone === "ornate" ? CLOTH_WEAR.filter((item) => item !== "nothing extra") : CLOTH_WEAR).filter(
    (item) => !safeCloth || !/flower|floral|\bchain\b|gold|embroider|glass bottle|vial/.test(item),
  );
  const extra = roll(wear);
  return {
    text: `No keyword names clothes. Coordinate: ${roll(OPEN_CLOTHES)}. Cloth design, on the clothes and not as a separate object: ${roll(patterns)}. At most one added wearable: ${extra}.`,
    extra,
  };
}

function fillerPlan(steer: boolean, cards: CardIn[], detail: string, safeOnly = false) {
  if (!steer) return { line: "", chosen: "" };
  const tone = detail === "plain" ? "plain" : clothTone(cards);
  if (tone === "odd" || (detail !== "plain" && eccentricNamed(cards))) {
    return { line: "Keep the eccentric fashion the keyword names. Do not add a second ornament family.", chosen: "" };
  }
  if (tone === "plain" || (tone === "open" && Math.random() < 0.4)) {
    return {
      line: "The clothes are already named. Do not add a second ornament family.",
      chosen: "",
    };
  }
  const pool = safeOnly
    ? FILLER_DIRECTIONS.filter((item) => !/flower|floral|\bchain\b|gold|embroider|glass bottle|vial/.test(item))
    : FILLER_DIRECTIONS;
  const chosen = roll(pool);
  return {
    line: `The clothes are already named. If you add an ornament that no keyword names, use only this family and no second family: ${chosen}.`,
    chosen,
  };
}

function asksFlower(cards: CardIn[]) {
  return cards.some(
    (card) => card.cat !== "関係" && /薔薇|百合|桜|椿|花束|ブーケ|彼岸花|曼珠沙華|鈴蘭|トリカブト|花柄|押し花|造花|生花|花びら|コサージュ|夜咲き|黒い花/.test(card.name),
  );
}

function asksChain(cards: CardIn[]) {
  return cards.some((card) => /チェーン|鎖(?!骨)/.test(card.name));
}

function asksGold(cards: CardIn[]) {
  return cards.some((card) => /金縁|金刺繍|ゴールド|金箔|刺繍|縁取り/.test(card.name));
}

function asksVial(cards: CardIn[]) {
  return cards.some((card) => /小瓶|薬瓶|香水|ポーション|試験管|硝子瓶|ガラス瓶/.test(card.name));
}

function unbanAsked(cards: CardIn[], negative: string) {
  const drop = new Set<string>();
  if (asksFlower(cards)) ["rose", "flower", "floral print", "petals", "bouquet"].forEach((item) => drop.add(item));
  if (asksChain(cards)) ["chain", "chain necklace", "aiguillette", "chained accessory"].forEach((item) => drop.add(item));
  if (asksGold(cards)) ["gold trim", "gold embroidery", "gold braid"].forEach((item) => drop.add(item));
  if (asksVial(cards)) ["glass vial", "potion bottle", "small glass bottle"].forEach((item) => drop.add(item));
  if (!drop.size) return negative;
  return negative
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && !drop.has(part.toLowerCase()))
    .join(", ");
}

function ornamentBan(cards: CardIn[], chosen: string) {
  const bits: string[] = [];
  if (!asksFlower(cards) && !/flower|floral/.test(chosen)) bits.push("rose, flower, floral print, petals, bouquet");
  if (!asksChain(cards) && !/\bchain\b/.test(chosen)) bits.push("chain, chain necklace, aiguillette, chained accessory");
  if (!asksGold(cards) && !/gold|embroider/.test(chosen)) bits.push("gold trim, gold embroidery, gold braid");
  if (!asksVial(cards) && !/glass bottle|vial/.test(chosen)) bits.push("glass vial, potion bottle, small glass bottle");
  return bits.join(", ");
}

function limbNegative(cards: CardIn[], negative: string) {
  if (!limbDelta(cards)) return negative;
  return negative
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && !/extra (arms|legs|fingers|limbs)|missing (arms|legs|limbs)/i.test(part))
    .join(", ");
}

function keepLine(face: string, coord: string, accessory: string, gear: string, pose: string) {
  const bits = [
    face ? `顔: ${face}` : "",
    pose ? `ポーズ: ${pose}` : "",
    coord ? `服: ${coord}` : "",
    accessory ? `アクセサリー: ${accessory}` : "",
    gear ? `装備: ${gear}` : "",
  ].filter(Boolean);
  if (!bits.length) return "";
  return `Do not drop these. Draw each one as written, including shoes and small parts:\n${bits.join("\n")}`;
}

function sheetLine(extras: { coord: string; accessory: string; gear: string; withPrevious: boolean }) {
  const take = [
    extras.coord ? "colors, cloth, and patterns" : "",
    extras.accessory ? "the accessory" : "",
    extras.gear ? "the device" : "",
  ].filter(Boolean);
  const leave = [
    extras.coord ? "" : "clothing",
    extras.accessory ? "" : "accessories",
    extras.gear ? "" : "devices and weapons",
  ].filter(Boolean);
  const head = extras.withPrevious
    ? "Two images are attached. The first is the previous picture of this person. The second is a design sheet. Keep the person from the first."
    : "The attached image is a design sheet, not the picture to copy. Move only the chosen parts onto this one person.";
  const takeLine = take.length
    ? `Take only these from the sheet: ${take.join(", ")}.`
    : "Do not take clothing, accessories, or devices from the sheet.";
  const leaveLine = leave.length ? `Ignore ${leave.join(", ")} on the sheet.` : "";
  return `${head} ${takeLine} ${leaveLine} Do not draw the sheet, swatches, labels, or a second figure.`;
}

function promptFor(
  cards: CardIn[],
  mode: Mode,
  negative: string,
  style: string,
  shift: boolean,
  brief: string,
  scene: string,
  pose: string,
  detail: string,
  redrawNote: string,
  holdDirection: boolean,
  steerOrnament: boolean,
  safeOrnament = false,
  dropStray = false,
  face = "",
  extras: { coord: string; accessory: string; gear: string; reference: boolean; withPrevious: boolean } = {
    coord: "",
    accessory: "",
    gear: "",
    reference: false,
    withPrevious: false,
  },
) {
  const bright = Math.random() < 0.5 && !askedForDark(cards);
  const frame = widerThanWaist(cards)
    ? "Do not crop at the waist. Include the legs, feet, seat, or tail the text needs."
    : "";
  const taste = style ? `How to draw. Keep every named trait, but construct the picture this way: ${styleHint(style)} A named pupil shape stays as named.` : "";
  const gaps = gapFill(cards, style, bright, `${brief}\n${scene}\n${cards.map((card) => card.name).join("\n")}`, brief, pose, holdDirection, detail, safeOrnament, Boolean(face), Boolean(extras.coord));
  const filler = fillerPlan(steerOrnament && aboutCostume(cards), cards, detail, safeOrnament);
  const ban = dropStray ? ornamentBan(cards, `${gaps.extra}\n${filler.chosen}`) : "";
  const banLine = ban ? `Avoid: ${ban}.` : "";
  const fillerLine = filler.line.startsWith("The clothes are already named. Do not add") && ban ? "" : filler.line;
  const redirect =
    redrawNote ||
    (shift ? "New silhouette, palette, cloth, and light. Keep the person, the text, and the pose idea." : "");
  return [
    banLine,
    "One clothed adult, large in the frame, the only subject. The background is only the place behind them.",
    face ? `Face. Draw this face. A blank expression or a beautiful face is fine when the text says so: ${face}` : "",
    taste,
    pupilLine(cards),
    "Every keyword is a trait of this person. Follow the Japanese notes. Do not split a word into an object, or turn a temperament into another person, a monster, or a machine.",
    `意味: ${drawBrief(cards)}`,
    faceLine(cards),
    `情感。心情だけ。文字にしない: ${brief}`,
    `状況。場所と空気。文字にしない。背景は脇役: ${scene}`,
    extras.coord ? `服はパーツごとに描け。書いた色、生地、柄、装飾に従え。揃えると書いてあれば揃えてよい。分けると書いてあれば、そのパーツの外へ広げるな。指名された衣装の種類は替えるな: ${extras.coord}` : "",
    extras.accessory ? `オリジナルのアクセサリー。書いた輪郭、部品、模様の通りに描け。無地の金具に戻すな。書いていない限り巨大にするな: ${extras.accessory}` : "",
    extras.gear ? `オリジナルの装備か装置。書いた形と寸法の通りに描け。書いていない限り巨大にするな。巨大でも形は省略するな。もう一人や乗り物の主役にするな: ${extras.gear}` : "",
    extras.reference ? sheetLine(extras) : "",
    frame,
    "Where those texts are silent, add only this:",
    gaps.text,
    moodFor(mode, bright),
    detailLine(detail),
    redirect,
    bodyLine(cards),
    styleLock(style),
    fillerLine,
    keepLine(face, extras.coord, extras.accessory, extras.gear, pose),
    "Negative prompt:",
    mergeNegative(mergeNegative(LOCKED_NEGATIVE, limbNegative(cards, negative)), ban),
  ]
    .filter(Boolean)
    .join("\n");
}

const STRAY_FALLBACK = "glossy identical key-visual face";

function mergeNegative(base: string, extra: string) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of `${base}, ${extra}`.split(",")) {
    const item = part.trim();
    const key = item.toLowerCase();
    if (!item || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.join(", ").slice(0, 800);
}

function sanitizeMotifs(raw: string) {
  const parts = raw
    .replace(/[\r\n]+/g, " ")
    .split(",")
    .map((part) => part.replace(/[^a-zA-Z0-9\s.'-]/g, "").trim())
    .filter((part) => part.length >= 3 && part.length <= 48)
    .slice(0, 12);
  return parts.join(", ");
}

async function strayMotifs(apiKey: string, imageUrl: string, cards: CardIn[], swap: boolean) {
  const keywords = cards.map((card) => `${card.cat}: ${card.name}`).join(", ");
  const meaning = drawBrief(cards);
  const ask = swap
    ? [
        "Look at this character illustration.",
        `These keywords must stay visible: ${keywords}.`,
        `Read each keyword by this meaning, not by a literal object in the spelling: ${meaning}.`,
        "List objects the picture added that those keywords do not require.",
        "Do not list a correct reading of a keyword, and do not list an object made by splitting a keyword into a literal thing.",
        "Include accessories, patterns, ornaments, small props, and weapons.",
        "Do not list a weapon, prop, costume, or body part that a keyword names.",
        "Do not list hair, face, species, or expression.",
        "Reply with at most 8 short English noun phrases, comma-separated, and nothing else.",
      ]
    : [
        "Look at this character illustration.",
        `It was supposed to express only these keywords: ${keywords}.`,
        `Read each keyword by this meaning, not by a literal object in the spelling: ${meaning}.`,
        "List visual features that are in the picture but are not required by those keywords.",
        "Do not list a correct reading of a keyword, and do not list an object made by splitting a keyword into a literal thing.",
        "Do not list hair, species, job, expression, or props that the keywords ask for.",
        "Reply with at most 12 short English noun phrases, comma-separated, and nothing else.",
      ];
  try {
    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        model: "grok-4.5",
        temperature: 0,
        max_tokens: 180,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: ask.join("\n") },
              { type: "image_url", image_url: { url: imageUrl } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) return "";
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return sanitizeMotifs(body.choices?.[0]?.message?.content ?? "");
  } catch {
    return "";
  }
}

export const drawPortrait = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { cards?: CardIn[]; mode?: string; negative?: string; style?: string; detail?: string; shift?: boolean; redraw?: string; previousUrl?: string; clientId?: string; brief?: string; scene?: string; pose?: string; face?: string; faceStep?: boolean; coord?: string; accessory?: string; gear?: string; referenceUrl?: string }) => {
    const mode = MODES.includes(input?.mode as Mode) ? (input.mode as Mode) : null;
    const cards = sixCards(input);
    if (!mode) throw new Error("手札が揃っていません");
    const negative = clean(String(input?.negative ?? ""), 800) || DEFAULT_NEGATIVE;
    const style = clean(String(input?.style ?? ""), 120);
    const detail = ["dense", "usual", "calm", "plain"].includes(String(input?.detail)) ? String(input?.detail) : "usual";
    const redraw = asRedraw(input);
    const previousUrl = clean(String(input?.previousUrl ?? ""), 800);
    const clientId = clean(String(input?.clientId ?? ""), 64);
    const brief = clean(String(input?.brief ?? ""), 900);
    const scene = clean(String(input?.scene ?? ""), 700);
    const pose = clean(String(input?.pose ?? ""), 300);
    const face = clean(String(input?.face ?? ""), 320);
    const faceStep = input?.faceStep !== false;
    const coord = clean(String(input?.coord ?? ""), 720);
    const accessory = clean(String(input?.accessory ?? ""), 320);
    const gear = clean(String(input?.gear ?? ""), 320);
    const referenceUrl = clean(String(input?.referenceUrl ?? ""), 800);
    return { cards, mode, negative, style, detail, redraw, previousUrl, clientId, brief, scene, pose, face, faceStep, coord, accessory, gear, referenceUrl };
  })
  .handler(async ({ data, context }) => runDraw(context.userId, data));

export async function runDraw(
  userId: string,
  data: {
    cards: CardIn[];
    mode: Mode;
    negative: string;
    style: string;
    detail: string;
    redraw: "" | "same" | "motifs" | "shift";
    previousUrl: string;
    clientId: string;
    brief: string;
    scene: string;
    pose: string;
    face: string;
    faceStep: boolean;
    coord: string;
    accessory: string;
    gear: string;
    referenceUrl: string;
  },
  note?: JobNote,
) {
    let slotId = 0;
    let done = false;
    let prompt = "";
    let brief = "";
    let scene = "";
    try {
      const blocked = [
        rejectPortraitText("style", data.style),
        rejectPortraitText("negative", data.negative),
        rejectPortraitText("style", data.brief),
        rejectPortraitText("style", data.scene),
        rejectPortraitText("style", data.pose),
        rejectPortraitText("style", data.face),
        rejectPortraitText("style", data.coord),
        rejectPortraitText("style", data.accessory),
        rejectPortraitText("style", data.gear),
        blockedName(data.cards),
      ].find(Boolean);
      if (blocked) return { ok: false as const, error: blocked };

      const slot = await takeSlot(userId);
      if (!slot || slot.ok !== true) {
        return { ok: false as const, error: slot?.error ?? "いまは描けません。もう一度どうぞ。" };
      }
      slotId = slot.id;

      note?.("枠を確認しています", 0.08);
      const apiKey = process.env.XAI_API_KEY;
      if (!apiKey) return { ok: false as const, error: "この環境では絵を生成できません。" };

      let negative = data.negative;
      let redrawNote = "";
      let editUrl = "";
      const redrawing = data.redraw === "shift" || data.redraw === "motifs";
      if (redrawing) {
        note?.("前の絵を見ています", 0.16);
        const stored = stashed.get(userId)?.url;
        const imageUrl = allowedImageHost(data.previousUrl) ? data.previousUrl : stored;
        const seen = imageUrl ? await strayMotifs(apiKey, imageUrl, data.cards, data.redraw === "motifs") : "";
        if (data.redraw === "motifs") {
          const motifs = seen || "extra prop, extra weapon, extra pattern";
          negative = mergeNegative(negative, motifs);
          redrawNote = data.pose
            ? `Keep the person, the pose idea, and every keyword. Replace only these unrequested objects: ${motifs}.`
            : `Keep the person and every keyword. Do not add a pose. Replace only these unrequested objects: ${motifs}.`;
          if (imageUrl) editUrl = imageUrl;
        } else {
          negative = mergeNegative(negative, seen || STRAY_FALLBACK);
          if (imageUrl) editUrl = imageUrl;
        }
      } else if (data.redraw === "same") {
        redrawNote = data.pose
          ? "Same direction. Keep the person, palette, costume, light, and pose idea."
          : "Same direction. Keep the person, palette, costume, and light. Do not add a pose.";
      }

      let freshDraw = false;
      if (data.brief) {
        brief = stripUnsafeBrief(stripBriefChrome(data.brief));
        note?.("文章は手元にあります", 0.28);
      } else {
        brief = (await characterBrief(apiKey, data.cards, "", "", "", band(note, 0.12, 0.34))).text;
      }
      if (data.scene) {
        scene = stripUnsafeBrief(stripBriefChrome(data.scene));
        note?.("状況は手元にあります", 0.46);
      } else {
        scene = (await sceneNote(apiKey, data.cards, brief, "", "", band(note, 0.34, 0.52))).scene;
      }
      if (!brief || !scene) return { ok: false as const, error: "文章が空でした。もう一度作ってください。" };
      const pose = data.pose ? stripUnsafeBrief(stripBriefChrome(data.pose)) : "";
      const face = !data.faceStep
        ? ""
        : data.face || (await buildFace(apiKey, data.cards, brief, scene, "", note));
      const referenceUrl = data.redraw === "same" || !allowedImageHost(data.referenceUrl) ? "" : data.referenceUrl;
      negative = unbanAsked(data.cards, negative);
      prompt = promptFor(
        data.cards,
        data.mode,
        negative,
        data.style,
        data.redraw === "shift",
        brief,
        scene,
        pose,
        data.detail,
        redrawNote,
        data.redraw === "same" || data.redraw === "motifs",
        data.redraw !== "same",
        redrawing,
        Boolean(data.redraw),
        face,
        {
          coord: data.coord,
          accessory: data.accessory,
          gear: data.gear,
          reference: Boolean(referenceUrl),
          withPrevious: Boolean(editUrl && referenceUrl),
        },
      );
      note?.("線を結んでいます", 0.6);
      const imageBody: Record<string, unknown> = {
        model: "grok-imagine-image-2.0",
        prompt,
        n: 1,
        resolution: "2k",
        quality: "auto",
        response_format: "url",
      };
      const sources = [editUrl, referenceUrl].filter((item, index, all) => item && all.indexOf(item) === index);
      if (sources.length === 1) imageBody.image = { url: sources[0], type: "image_url" };
      const postImage = (path: string, body: Record<string, unknown>) =>
        fetch(`https://api.x.ai/v1/images/${path}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(70_000),
          body: JSON.stringify(body),
        });
      let res: Response | undefined;
      note?.("描いています", 0.72);
      try {
        if (sources.length > 1) {
          note?.("参照を重ねています", 0.68);
          const edited = await postImage("edits", {
            model: imageBody.model,
            prompt: imageBody.prompt,
            n: 1,
            response_format: "url",
            images: sources.map((url) => ({ url, type: "image_url" })),
          });
          if (edited.ok) res = edited;
          else {
            imageBody.image = { url: sources[0], type: "image_url" };
            res = await postImage("generations", imageBody);
          }
        } else {
          res = await postImage("generations", imageBody);
        }
        if (sources.length && res && res.status === 400) {
          note?.("描き直しています", 0.84);
          delete imageBody.image;
          freshDraw = true;
          res = await postImage("generations", imageBody);
        }
      } catch {
        return { ok: false as const, error: "絵のサーバーに届きませんでした。通信を確認してもう一度どうぞ。", prompt, brief, scene };
      }

      if (!res || typeof res.ok !== "boolean" || !res.ok) {
        const error = res && typeof res.ok === "boolean"
          ? await failureReason(res)
          : "絵のサーバーから応答がありませんでした。";
        return { ok: false as const, error, prompt, brief, scene };
      }

      const body = (await res.json()) as { data?: { url?: string }[] } | null;
      const url = body?.data?.[0]?.url;
      if (!url || !url.startsWith("https://")) {
        const detail = failureDetail(JSON.stringify(body ?? ""));
        return {
          ok: false as const,
          error: detail ? `画像が返りませんでした。${detail}` : "画像のURLが返りませんでした。",
          prompt,
          brief,
          scene,
        };
      }
      const shareable = await stashImage(userId, url);
      note?.("画像を受け取っています", 0.94);
      await addPortraitUse(data.clientId);
      done = true;
      return {
        ok: true as const,
        url,
        shareable,
        prompt,
        brief,
        scene,
        face,
        choice: freshDraw
          ? editUrl
            ? "元の絵を参考にできなかったので、新しく描きました。"
            : "参照画像を重ねられなかったので、文章の指示だけで描きました。"
          : "",
        negative: data.redraw === "shift" || data.redraw === "motifs" ? negative : undefined,
      };
    } catch (e) {
      const message = e instanceof Error && e.message ? e.message : "絵を出せませんでした。もう一度どうぞ。";
      return { ok: false as const, error: message, ...(prompt ? { prompt, brief, scene } : {}) };
    } finally {
      if (!done && slotId) await releaseSlot(slotId);
    }
}

export function parseJob(kind: unknown, input: {
  cards?: CardIn[];
  redo?: string;
  form?: string;
  pattern?: string;
  shape?: string;
  brief?: string;
  previous?: string;
  scene?: string;
  pose?: string;
  face?: string;
  faceStep?: boolean;
  mode?: string;
  negative?: string;
  style?: string;
  detail?: string;
  shift?: boolean;
  redraw?: string;
  previousUrl?: string;
  clientId?: string;
  slot?: string;
  coord?: string;
  accessory?: string;
  gear?: string;
  referenceUrl?: string;
}) {
  if (kind === "brief") {
    return { kind: "brief" as const, data: { cards: sixCards(input), ...flavorRedo(input) } };
  }
  if (kind === "scene") {
    const brief = clean(String(input?.brief ?? ""), 900);
    if (!brief) throw new Error("先に文章を作ってください");
    const redo: "" | "same" | "shift" = input?.redo === "same" || input?.redo === "shift" ? input.redo : "";
    return {
      kind: "scene" as const,
      data: { cards: sixCards(input), brief, previous: redo ? clean(String(input?.previous ?? ""), 700) : "", redo },
    };
  }
  if (kind === "pose") {
    const brief = clean(String(input?.brief ?? ""), 900);
    if (!brief) throw new Error("先に文章を作ってください");
    const redo: "" | "same" | "shift" = input?.redo === "same" || input?.redo === "shift" ? input.redo : "";
    return {
      kind: "pose" as const,
      data: {
        cards: sixCards(input),
        brief,
        scene: clean(String(input?.scene ?? ""), 700),
        previous: clean(String(input?.previous ?? ""), 300),
        redo,
      },
    };
  }
  if (kind === "face") {
    const brief = clean(String(input?.brief ?? ""), 900);
    if (!brief) throw new Error("先に文章を作ってください");
    const redo: "" | "same" | "shift" = input?.redo === "same" || input?.redo === "shift" ? input.redo : "";
    return {
      kind: "face" as const,
      data: {
        cards: sixCards(input),
        brief,
        scene: clean(String(input?.scene ?? ""), 700),
        previous: redo ? clean(String(input?.previous ?? ""), 320) : "",
        redo,
      },
    };
  }
  if (kind === "extra") {
    const rawSlot = input?.slot;
    const slot: ExtraKind | "" =
      rawSlot === "coord" || rawSlot === "accessory" || rawSlot === "gear" ? rawSlot : "";
    if (!slot) throw new Error("不明な作業です");
    const brief = clean(String(input?.brief ?? ""), 900);
    if (!brief) throw new Error("先に文章を作ってください");
    const redo: "" | "same" | "shift" = input?.redo === "same" || input?.redo === "shift" ? input.redo : "";
    return {
      kind: "extra" as const,
      data: {
        cards: sixCards(input),
        brief,
        scene: clean(String(input?.scene ?? ""), 700),
        previous: redo ? clean(String(input?.previous ?? ""), 320) : "",
        redo,
        slot,
      },
    };
  }
  if (kind === "reference") {
    const coord = clean(String(input?.coord ?? ""), 720);
    const accessory = clean(String(input?.accessory ?? ""), 320);
    const gear = clean(String(input?.gear ?? ""), 320);
    if (!coord && !accessory && !gear) throw new Error("先にコーデ、アクセサリー、装備のどれかを作ってください");
    return {
      kind: "reference" as const,
      data: {
        cards: sixCards(input),
        coord,
        accessory,
        gear,
        clientId: clean(String(input?.clientId ?? ""), 64),
      },
    };
  }
  if (kind === "draw") {
    const mode = MODES.includes(input?.mode as Mode) ? (input.mode as Mode) : null;
    const cards = sixCards(input);
    if (!mode) throw new Error("手札が揃っていません");
    const redraw = asRedraw(input);
    return {
      kind: "draw" as const,
      data: {
        cards,
        mode,
        negative: clean(String(input?.negative ?? ""), 800) || DEFAULT_NEGATIVE,
        style: clean(String(input?.style ?? ""), 120),
        detail: ["dense", "usual", "calm", "plain"].includes(String(input?.detail)) ? String(input.detail) : "usual",
        redraw,
        previousUrl: clean(String(input?.previousUrl ?? ""), 800),
        clientId: clean(String(input?.clientId ?? ""), 64),
        brief: clean(String(input?.brief ?? ""), 900),
        scene: clean(String(input?.scene ?? ""), 700),
        pose: clean(String(input?.pose ?? ""), 300),
        face: clean(String(input?.face ?? ""), 320),
        faceStep: input?.faceStep !== false,
        coord: clean(String(input?.coord ?? ""), 720),
        accessory: clean(String(input?.accessory ?? ""), 320),
        gear: clean(String(input?.gear ?? ""), 320),
        referenceUrl: clean(String(input?.referenceUrl ?? ""), 800),
      },
    };
  }
  throw new Error("不明な作業です");
}

function allowedImageHost(url: string) {
  try {
    const host = new URL(url).hostname;
    return new URL(url).protocol === "https:" && (host === "x.ai" || host.endsWith(".x.ai"));
  } catch {
    return false;
  }
}

export async function ensurePortrait(userId: string, url?: string) {
  const saved = stashed.get(userId);
  if (saved) return saved;
  if (!url || !allowedImageHost(url)) return null;
  const ok = await stashImage(userId, url);
  return ok ? (stashed.get(userId) ?? null) : null;
}
