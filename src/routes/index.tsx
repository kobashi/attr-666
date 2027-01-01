import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { GROK_PROVIDERS, getBearerToken, signIn } from "@/lib/auth/client";
import { SignInGate, SignedIn, UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { cancelKeep, cancelMinus, confirmKeeps, listKeeps, recordMinus, setTermsOff } from "@/lib/keeps.functions";
import { addSharedKeyword, listSharedKeywords, removeSharedKeyword } from "@/lib/shared-keywords.functions";
import { portraitQuota } from "@/lib/portrait.functions";
import { streamJob, type JobPulse } from "@/lib/job-stream";
import { recordDraw, usageStats } from "@/lib/usage.functions";
import { DEFAULT_NEGATIVE } from "@/lib/portrait-negative";
import { poseSpecified } from "@/lib/portrait-pose";
import { bootAttrGame } from "../game/attr-game.js";
import { mountManaPool } from "../game/mana-pool";
import { mountManaStir } from "../game/mana-stir";
import "../game/attr-game.css";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  useLayoutEffect(() => {
    bootAttrGame();
  }, []);

  useEffect(() => {
    let live = true;
    const host = window as Window & {
      __attrApplyShared?: (rows: { name: string; cat: string; side: string; mine: boolean }[]) => void;
      __attrUnsharedCustoms?: () => { name: string; cat: string; side: string }[];
      __attrToast?: (message: string) => void;
    };
    async function applyRows() {
      const rows = await listSharedKeywords();
      if (!live) return rows;
      host.__attrApplyShared?.(rows);
      return rows;
    }
    function onCustom(event: Event) {
      const detail = (event as CustomEvent<{ op?: string; name?: string; cat?: string; side?: string }>).detail;
      const name = detail?.name;
      if (!name) return;
      void (async () => {
        try {
          const res =
            detail.op === "remove"
              ? await removeSharedKeyword({ data: { name } })
              : await addSharedKeyword({ data: { name, cat: detail.cat, side: detail.side } });
          if (!live) return;
          host.__attrApplyShared?.(res.rows);
          if (detail.op === "remove") {
            host.__attrToast?.(res.ok ? `「${name}」を共用から外しました` : res.error);
          } else if (res.ok) {
            host.__attrToast?.("ほかの人のデッキにも出ます");
          } else {
            host.__attrToast?.(res.error);
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : "";
          host.__attrToast?.(
            msg === "Unauthorized"
              ? detail.op === "remove"
                ? "共用から外すにはサインインしてください"
                : "このブラウザにだけ追加しました。共用するにはサインインしてください"
              : "共用できませんでした",
          );
        }
      })();
    }
    window.addEventListener("attr-custom", onCustom);
    void (async () => {
      try {
        await applyRows();
        const pending = host.__attrUnsharedCustoms?.() ?? [];
        for (const card of pending.slice(0, 40)) {
          try {
            const res = await addSharedKeyword({ data: card });
            if (!live) return;
            host.__attrApplyShared?.(res.rows);
          } catch {
            break;
          }
        }
      } catch {
        /* 共用一覧が取れなくても、このブラウザの語はそのまま使える */
      }
    })();
    return () => {
      live = false;
      window.removeEventListener("attr-custom", onCustom);
    };
  }, []);

  return (
    <>
      <main>
        <Who />
        <div className="lead">
          <h1>属性666</h1>
          <p className="counts">
            全 <b id="totalCount">1913</b> 種
            <b id="catCount">117</b> カテゴリ
          </p>
        </div>

        <section className="hand" id="hand" aria-label="引いた6枚の属性カード">
          <button type="button" id="cutPrompt" className="cutPrompt">
            束を切る
          </button>
        </section>
        <button type="button" id="echo" className="echo" hidden />

        <Portrait />

        <details id="deckDetails">
          <summary id="deckSummary">デッキ一覧</summary>
          <ul className="deckBreak" id="deckBreak" />
          <DeckFilter />
          <div className="deck" id="deck" />
        </details>

        <KeepBoard />

        <UsageBoard />
      </main>
      <div className="toast" id="toast" role="status" />
    </>
  );
}

type ChargeKind = "text" | "image" | "full-text" | "full-image" | "burst-text" | "burst-image";

function InkText({ text, scene }: { text: string; scene?: boolean }) {
  const reduce = useReducedMotion();
  const glyphs = Array.from(text);
  const count = glyphs.filter((ch) => ch.trim()).length || 1;
  const step = Math.min(0.11, Math.max(0.014, 1.8 / count));
  useEffect(() => {
    if (reduce) return;
    const glyphs = Array.from(text);
    const count = glyphs.filter((ch) => ch.trim()).length || 1;
    const step = Math.min(0.11, Math.max(0.014, 1.8 / count));
    let seen = 0;
    const timers = glyphs.flatMap((ch) => {
      if (!ch.trim()) return [];
      const index = seen;
      seen += 1;
      return [
        window.setTimeout(() => {
          window.dispatchEvent(new CustomEvent("attr-glyph", { detail: { i: index, count } }));
        }, index * step * 1000),
      ];
    });
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [text, reduce]);
  let seen = 0;
  return (
    <p className={"stageText reveal" + (scene ? " scene" : "")}>
      {glyphs.map((ch, index) => {
        if (ch === "\n") return <br key={index} />;
        if (!ch.trim()) return <span key={index}>{ch}</span>;
        const delay = seen * step;
        seen += 1;
        return (
          <span
            key={index}
            className="inkGlyph"
            style={reduce ? undefined : { animationDelay: `${delay}s` }}
          >
            {ch}
          </span>
        );
      })}
    </p>
  );
}

function RevealedImage({ url }: { url: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      className="develop reveal"
      initial={reduce ? false : { opacity: 0, scale: 0.92, filter: "brightness(2.8) saturate(0.35)" }}
      animate={{ opacity: 1, scale: 1, filter: "brightness(1) saturate(1)" }}
      transition={{ duration: 1.25, ease: [0.12, 0.8, 0.2, 1] }}
    >
      <img src={url} alt="引いた属性から描いたキャラ" />
    </motion.span>
  );
}

function GachaVeil({ kind, pulse }: { kind: ChargeKind; pulse: JobPulse | null }) {
  const burst = kind.startsWith("burst");
  const full = kind.startsWith("full");
  const reduce = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fullRef = useRef(full);
  const levelRef = useRef(pulse?.level ?? 0.06);
  fullRef.current = full;
  const level = full ? 1 : pulse?.level ?? levelRef.current;
  levelRef.current = level;
  const phrase = full ? "完了" : pulse?.label || "マナを集めています";
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reduce || burst) return;
    const pool = {
      isFull: () => fullRef.current,
      levelOf: () => levelRef.current,
    };
    return mountManaStir(canvas, pool) ?? mountManaPool(canvas, pool) ?? undefined;
  }, [burst, reduce]);
  return (
    <div
      className={"gachaVeil" + (kind.endsWith("image") ? " image" : "") + (burst ? " burst" : "") + (full ? " full" : "")}
      role="status"
    >
      {burst ? null : (
        <span className="gachaCore">
          <span className="seal" aria-hidden="true">
            <i className="sealRing a" />
            <i className="sealRing b" />
            <i className="sealRing c" />
            <span className="sparks">
              <i style={{ ["--a" as string]: "0deg" }} />
              <i style={{ ["--a" as string]: "45deg" }} />
              <i style={{ ["--a" as string]: "90deg" }} />
              <i style={{ ["--a" as string]: "135deg" }} />
              <i style={{ ["--a" as string]: "180deg" }} />
              <i style={{ ["--a" as string]: "225deg" }} />
              <i style={{ ["--a" as string]: "270deg" }} />
              <i style={{ ["--a" as string]: "315deg" }} />
            </span>
            <span className="manaWell" style={{ ["--pour" as string]: String(level) }}>
              {reduce ? <span className="manaFill" /> : <canvas ref={canvasRef} className="manaGl" />}
            </span>
          </span>
          <p>{phrase}</p>
        </span>
      )}
    </div>
  );
}

function Who() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <div className="who whoSkel" aria-hidden="true" />;
  if (!user) return null;
  return (
    <div className="who">
      <SignedIn>
        <UserButton />
        <Link to="/maintain" className="maintainLink">
          メンテ
        </Link>
      </SignedIn>
    </div>
  );
}

function readHand() {
  const mode = document.body.dataset.mode || "omote";
  const cards = [...document.querySelectorAll("#hand .slot")].map((slot) => {
    const card = slot.querySelector(".card");
    const side = (
      card?.classList.contains("is-ura") ? "ura" : card?.classList.contains("is-chaotic") ? "chaotic" : "omote"
    ) as "omote" | "ura" | "chaotic";
    return {
      name: slot.querySelector(".attr")?.textContent?.trim() ?? "",
      cat: slot.querySelector(".cat")?.textContent?.trim() ?? "",
      side,
      note: card?.getAttribute("data-note") ?? "",
      noted: card?.getAttribute("data-noted") === "1",
    };
  });
  return { mode, cards };
}

function publishCounts(rows: { name: string; count: number; minus: number }[]) {
  const keeps = Object.fromEntries(rows.map((row) => [row.name, row.count]));
  const minuses = Object.fromEntries(rows.filter((row) => row.minus > 0).map((row) => [row.name, row.minus]));
  (
    window as Window & {
      __attrSetCounts?: (keeps: Record<string, number>, minuses: Record<string, number>) => void;
    }
  ).__attrSetCounts?.(keeps, minuses);
}

function DeckFilter() {
  const [sides, setSides] = useState({ omote: true, ura: true, chaotic: true });
  const [query, setQuery] = useState("");
  const [gender, setGender] = useState({ f: true, m: true, x: true });
  const [body, setBody] = useState({ human: true, inhuman: true });
  const [kind, setKind] = useState({ look: true, mind: true, bond: true, job: true, power: true });
  const [sort, setSort] = useState<"cat" | "keep">("cat");
  const [customOnly, setCustomOnly] = useState(false);

  function sidesNow() {
    return (
      window as Window & { __attrSides?: () => { omote: boolean; ura: boolean; chaotic: boolean } }
    ).__attrSides?.();
  }

  function toggleSide(side: "omote" | "ura" | "chaotic") {
    const next = (
      window as Window & {
        __attrToggleSide?: (side: string) => { omote: boolean; ura: boolean; chaotic: boolean } | null;
      }
    ).__attrToggleSide?.(side);
    if (next) setSides(next);
  }

  function pushFilter(nextQuery: string) {
    (
      window as Window & {
        __attrSetListFilter?: (query: string) => void;
      }
    ).__attrSetListFilter?.(nextQuery);
  }

  function pushFacets(
    nextGender: { f: boolean; m: boolean; x: boolean },
    nextBody: { human: boolean; inhuman: boolean },
    nextKind: { look: boolean; mind: boolean; bond: boolean; job: boolean; power: boolean },
  ) {
    (
      window as Window & {
        __attrSetFacets?: (
          gender: { f: boolean; m: boolean; x: boolean },
          body: { human: boolean; inhuman: boolean },
          kind: { look: boolean; mind: boolean; bond: boolean; job: boolean; power: boolean },
        ) => void;
      }
    ).__attrSetFacets?.(nextGender, nextBody, nextKind);
  }

  async function applySort(next: "cat" | "keep") {
    setSort(next);
    const setSortOnDeck = (
      window as Window & {
        __attrSetDeckSort?: (
          mode: string,
          counts?: Record<string, number>,
          minuses?: Record<string, number>,
        ) => void;
      }
    ).__attrSetDeckSort;
    if (next === "cat") {
      setSortOnDeck?.("cat");
      return;
    }
    try {
      const rows = await listKeeps();
      const counts = Object.fromEntries(rows.map((row) => [row.name, row.count]));
      const minuses = Object.fromEntries(rows.filter((row) => row.minus > 0).map((row) => [row.name, row.minus]));
      setSortOnDeck?.("keep", counts, minuses);
    } catch {
      setSortOnDeck?.("keep", {});
    }
  }

  useEffect(() => {
    const current = sidesNow();
    if (current) setSides(current);
    async function onBulk(event: Event) {
      const detail = (event as CustomEvent<{ names?: string[]; off?: boolean }>).detail;
      const names = detail?.names ?? [];
      if (!names.length) return;
      try {
        const res = await setTermsOff({ data: { names, clientId: keepClientId(), off: detail.off !== false } });
        publishCounts(res.rows);
        if (!res.ok) {
          (window as Window & { __attrToast?: (message: string) => void }).__attrToast?.(
            "一度に変えすぎです。少し待ってください",
          );
        }
      } catch {
        (window as Window & { __attrToast?: (message: string) => void }).__attrToast?.("切り替えられませんでした");
      }
    }
    window.addEventListener("attr-bulk", onBulk);
    return () => window.removeEventListener("attr-bulk", onBulk);
  }, []);

  useEffect(() => {
    function onKeep() {
      if (sort === "keep") void applySort("keep");
    }
    window.addEventListener("attr-keep", onKeep);
    return () => window.removeEventListener("attr-keep", onKeep);
  }, [sort]);

  return (
    <div className="deckFilter">
      <input
        className="deckQuery"
        type="search"
        value={query}
        placeholder="用語やカテゴリで絞る"
        aria-label="用語を検索"
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          pushFilter(next);
        }}
      />
      <div className="filterRow" role="group" aria-label="デッキ">
        <span>デッキ</span>
        {(
          [
            ["omote", "表"],
            ["ura", "裏"],
            ["chaotic", "カオティック"],
          ] as const
        ).map(([side, label]) => (
          <button
            key={side}
            type="button"
            className="ghost"
            aria-pressed={sides[side]}
            onClick={() => toggleSide(side)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="filterRow" role="group" aria-label="追加した用語">
        <span>追加</span>
        <button
          type="button"
          className="ghost"
          aria-pressed={customOnly}
          onClick={() => {
            const next = !customOnly;
            setCustomOnly(next);
            (
              window as Window & { __attrSetCustomOnly?: (on: boolean) => void }
            ).__attrSetCustomOnly?.(next);
          }}
        >
          登録分だけ
        </button>
      </div>
      <div className="filterRow" aria-label="用語の件数">
        <span>状態</span>
        <span className="termStat">有効 <b id="termOnCount">0</b></span>
        <span className="termStat">無効 <b id="termOffCount">0</b></span>
      </div>
      <div className="filterRow" role="group" aria-label="並び">
        <span>並び</span>
        <button type="button" className="ghost" aria-pressed={sort === "cat"} onClick={() => void applySort("cat")}>
          カテゴリ順
        </button>
        <button type="button" className="ghost" aria-pressed={sort === "keep"} onClick={() => void applySort("keep")}>
          キープ回数順
        </button>
      </div>
      <FacetRow
        label="性別"
        value={gender}
        options={[
          ["f", "女"],
          ["m", "男"],
          ["x", "中性"],
        ]}
        onToggle={(id) => {
          const next = { ...gender, [id]: !gender[id] };
          setGender(next);
          pushFacets(next, body, kind);
        }}
      />
      <FacetRow
        label="人"
        value={body}
        options={[
          ["human", "人間"],
          ["inhuman", "人外"],
        ]}
        onToggle={(id) => {
          const next = { ...body, [id]: !body[id] };
          setBody(next);
          pushFacets(gender, next, kind);
        }}
      />
      <FacetRow
        label="種類"
        value={kind}
        options={[
          ["look", "見た目"],
          ["mind", "性格"],
          ["bond", "関係"],
          ["job", "職"],
          ["power", "能力"],
        ]}
        onToggle={(id) => {
          const next = { ...kind, [id]: !kind[id] };
          setKind(next);
          pushFacets(gender, body, next);
        }}
      />
    </div>
  );
}

function FacetRow<T extends string>({
  label,
  value,
  options,
  onToggle,
}: {
  label: string;
  value: Record<T, boolean>;
  options: Array<[T, string]>;
  onToggle: (id: T) => void;
}) {
  return (
    <div className="filterRow" role="group" aria-label={label}>
      <span>{label}</span>
      {options.map(([id, text]) => (
        <button key={id} type="button" className="ghost" aria-pressed={value[id]} onClick={() => onToggle(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function keepClientId() {
  const key = "attr-keep-client";
  try {
    const saved = localStorage.getItem(key);
    if (saved && saved.length >= 8) return saved;
    const next = crypto.randomUUID();
    localStorage.setItem(key, next);
    return next;
  } catch {
    return "anon-browser";
  }
}

function UsageBoard() {
  const emptyQuota = {
    signedIn: false,
    mineHour: null as number | null,
    mineDay: null as number | null,
    allHour: 0,
    allDay: 0,
    limits: { mineHour: 5, mineDay: 12, allHour: 8, allDay: 20 },
  };
  const [stats, setStats] = useState({
    mine: { draws: 0, portraits: 0 },
    all: { draws: 0, portraits: 0 },
  });
  const [quota, setQuota] = useState(emptyQuota);

  useEffect(() => {
    let live = true;
    const host = window as Window & {
      __attrOnDraw?: () => void;
      __attrDrawsPending?: number;
    };
    const pending = host.__attrDrawsPending ?? 0;
    host.__attrDrawsPending = 0;
    let chain = Promise.resolve();

    function applyDraws(count: number) {
      chain = chain
        .then(async () => {
          let next = await usageStats({ data: { clientId: keepClientId() } });
          for (let i = 0; i < count; i++) next = await recordDraw({ data: { clientId: keepClientId() } });
          const slots = await portraitQuota();
          if (!live) return;
          setStats(next);
          setQuota(slots);
        })
        .catch(() => {});
    }

    host.__attrOnDraw = () => applyDraws(1);
    applyDraws(pending);
    function onRefresh() {
      applyDraws(0);
    }
    window.addEventListener("attr-usage", onRefresh);
    return () => {
      live = false;
      host.__attrOnDraw = undefined;
      window.removeEventListener("attr-usage", onRefresh);
    };
  }, []);

  const mineDay = quota.mineDay == null ? "—" : String(quota.mineDay);
  const mineHour = quota.mineHour == null ? "—" : String(quota.mineHour);

  return (
    <section className="usage" aria-label="利用状況">
      <div className="label">利用状況</div>
      <p className="usageDraws">
        引き直し
        <span>
          この画面 <b id="drawCount">0</b>
        </span>
        <span>自分 {stats.mine.draws.toLocaleString("ja-JP")}</span>
        <span>全体 {stats.all.draws.toLocaleString("ja-JP")}</span>
      </p>
      <div className="usageGrid">
        <div>
          <b>自分</b>
          <span>
            画像 今日 {mineDay}/{quota.limits.mineDay}
          </span>
          <span>
            画像 1時間 {mineHour}/{quota.limits.mineHour}
          </span>
          {!quota.signedIn ? <span>サインインすると自分の枚数が出ます</span> : null}
        </div>
        <div>
          <b>全体</b>
          <span>
            画像 今日 {quota.allDay}/{quota.limits.allDay}
          </span>
          <span>
            画像 1時間 {quota.allHour}/{quota.limits.allHour}
          </span>
        </div>
      </div>
    </section>
  );
}

function KeepBoard() {
  const [rows, setRows] = useState<{ name: string; count: number; minus: number }[]>([]);

  useEffect(() => {
    let live = true;
    listKeeps()
      .then((next) => {
        if (!live) return;
        setRows(next);
        publishCounts(next);
      })
      .catch(() => {});
    const keepQueue = new Map<string, Promise<void>>();
    function onKeep(event: Event) {
      const detail = (event as CustomEvent<{ name?: string; on?: boolean }>).detail;
      const name = detail?.name;
      if (!name) return;
      const on = detail.on !== false;
      if (on) return;
      const prev = keepQueue.get(name) ?? Promise.resolve();
      const next = prev.then(async () => {
        const res = await cancelKeep({ data: { name, clientId: keepClientId() } });
        if (!live) return;
        setRows(res.rows);
        publishCounts(res.rows);
      });
      keepQueue.set(name, next.catch(() => {}));
    }
    const minusQueue = new Map<string, Promise<void>>();
    function onMinus(event: Event) {
      const detail = (event as CustomEvent<{ name?: string; off?: boolean }>).detail;
      const name = detail?.name;
      if (!name) return;
      const off = detail.off !== false;
      const prev = minusQueue.get(name) ?? Promise.resolve();
      const next = prev.then(async () => {
        const res = off
          ? await recordMinus({ data: { name, clientId: keepClientId() } })
          : await cancelMinus({ data: { name, clientId: keepClientId() } });
        if (!live) return;
        setRows(res.rows);
        publishCounts(res.rows);
      });
      minusQueue.set(name, next.catch(() => {}));
    }
    window.addEventListener("attr-keep", onKeep);
    window.addEventListener("attr-minus", onMinus);
    function onConfirm(event: Event) {
      const names = (event as CustomEvent<{ names?: string[] }>).detail?.names ?? [];
      if (!names.length) return;
      const prev = keepQueue.get("*") ?? Promise.resolve();
      const next = prev.then(async () => {
        const res = await confirmKeeps({ data: { names, clientId: keepClientId() } });
        if (!live) return;
        setRows(res.rows);
        publishCounts(res.rows);
      });
      keepQueue.set("*", next.catch(() => {}));
    }
    window.addEventListener("attr-confirm", onConfirm);
    return () => {
      live = false;
      window.removeEventListener("attr-keep", onKeep);
      window.removeEventListener("attr-minus", onMinus);
      window.removeEventListener("attr-confirm", onConfirm);
    };
  }, []);

  return (
    <section className="keeps" aria-label="キープされたキーワード">
      <div className="label">キープ回数</div>
      {rows.length === 0 ? (
        <p className="keepsEmpty">まだキープされていません。</p>
      ) : (
        <ol>
          {rows.map((row, index) => (
            <li key={row.name}>
              <span className="rank">{index + 1}</span>
              <span className="word">{row.name}</span>
              <span className="count">{row.count}</span>
              {row.minus > 0 ? <span className="minus">−{row.minus}</span> : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function postUrl() {
  if (typeof window === "undefined") return "";
  try {
    const url = new URL(window.location.href);
    if (url.protocol !== "https:") return "";
    url.hash = "";
    url.search = "";
    return url.origin + (url.pathname === "/" ? "" : url.pathname.replace(/\/$/, ""));
  } catch {
    return "";
  }
}

function postText(names: string[], flavor: string) {
  const line = names.filter(Boolean).join(" × ");
  const body = flavor
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const usable = body.startsWith("一人のキャラ。") ? "" : body;
  const url = postUrl();
  const tail = url ? `\n\n${url}\n#属性カード` : "\n\n#属性カード";
  const text = usable ? `${line}\n\n${usable}${tail}` : `${line}${tail}`;
  const limit = 2000;
  if (text.length <= limit) return text;
  const room = limit - line.length - tail.length - 2;
  if (!usable || room < 24) return `${line}${tail}`;
  return `${line}\n\n${usable.slice(0, room - 1)}…${tail}`;
}

const X_BYTES = 3_500_000;
const X_EDGES = [1200, 1024, 800];
const X_QUALITIES = [0.82, 0.68, 0.55];

function evenPixels(value: number) {
  const next = Math.max(2, Math.round(value));
  return next % 2 === 0 ? next : next - 1;
}

async function imageSize(blob: Blob) {
  const buf = new Uint8Array(await blob.slice(0, Math.min(blob.size, 524288)).arrayBuffer());
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[12] === 0x49 &&
    buf[13] === 0x48 &&
    buf[14] === 0x44 &&
    buf[15] === 0x52
  ) {
    const width = view.getUint32(16);
    const height = view.getUint32(20);
    return saneSize(width, height);
  }
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = buf[i + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return saneSize(view.getUint16(i + 7), view.getUint16(i + 5));
    }
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = view.getUint16(i + 2);
    if (len < 2) break;
    i += 2 + len;
  }
  return null;
}

function saneSize(width: number, height: number) {
  if (width < 1 || height < 1 || width > 20000 || height > 20000) return null;
  return { width, height };
}

function fitEdge(width: number, height: number, edge: number) {
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: evenPixels(width * scale), height: evenPixels(height * scale) };
}

function loadImageElement(blob: Blob) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode"));
    };
    img.src = url;
  });
}

async function openBitmap(blob: Blob, edge: number) {
  const size = await imageSize(blob);
  if (size && Math.max(size.width, size.height) > edge) {
    const box = fitEdge(size.width, size.height, edge);
    try {
      return await createImageBitmap(blob, {
        resizeWidth: box.width,
        resizeHeight: box.height,
        resizeQuality: "medium",
      });
    } catch {
      if (Math.max(size.width, size.height) > 4096) throw new Error("decode");
    }
  }
  return createImageBitmap(blob);
}

async function canvasJpeg(canvas: HTMLCanvasElement, quality: number) {
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((next) => resolve(next), "image/jpeg", quality);
    } catch {
      resolve(null);
    }
  });
  if (blob && blob.size > 0 && blob.size <= X_BYTES) return blob;
  if (blob && blob.size > X_BYTES) return null;
  try {
    const data = canvas.toDataURL("image/jpeg", quality);
    const next = await (await fetch(data)).blob();
    return next.size > 0 && next.size <= X_BYTES ? next : null;
  } catch {
    return null;
  }
}

async function shareFile(blob: Blob) {
  let bitmap: ImageBitmap | null = null;
  try {
    for (const edge of X_EDGES) {
      let source: CanvasImageSource | null = null;
      let width = 0;
      let height = 0;
      try {
        const next = await openBitmap(blob, edge);
        bitmap?.close();
        bitmap = next;
        const box = fitEdge(bitmap.width, bitmap.height, edge);
        source = bitmap;
        width = box.width;
        height = box.height;
      } catch {
        bitmap?.close();
        bitmap = null;
        try {
          const img = await loadImageElement(blob);
          const box = fitEdge(img.naturalWidth || img.width, img.naturalHeight || img.height, edge);
          source = img;
          width = box.width;
          height = box.height;
        } catch {
          continue;
        }
      }
      if (!source || width < 2 || height < 2 || width > edge || height > edge) continue;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) continue;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(source, 0, 0, width, height);
      for (const quality of X_QUALITIES) {
        const jpeg = await canvasJpeg(canvas, quality);
        if (!jpeg) continue;
        return new File([jpeg], "attr-character.jpg", { type: "image/jpeg" });
      }
    }
  } finally {
    bitmap?.close();
  }
  throw new Error("jpeg");
}

function framed() {
  try {
    return window.parent !== window;
  } catch {
    return true;
  }
}

async function loadJpeg(src: string) {
  const headers = new Headers();
  const token = getBearerToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const img = await fetch(`/api/portrait?src=${encodeURIComponent(src)}`, {
    credentials: "include",
    headers,
  });
  if (!img.ok) throw new Error(img.status === 404 ? "missing" : "fetch");
  return shareFile(await img.blob());
}

async function shareNow(file: File, text: string) {
  if (typeof navigator.share !== "function") return false;
  try {
    await navigator.share({ files: [file], text });
    return true;
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return true;
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e2) {
      if (e2 instanceof DOMException && e2.name === "AbortError") return true;
      return false;
    }
  }
}

function openPostWindow(file: File, text: string) {
  const popup = window.open("/post", "attr-post", "popup,width=420,height=720");
  if (!popup) return false;
  let sent = false;
  const send = () => {
    if (sent) return;
    sent = true;
    void file.arrayBuffer().then((bytes) => {
      popup.postMessage({ source: "attr-post", bytes, text }, window.location.origin);
    });
  };
  function onReady(event: MessageEvent) {
    if (event.origin !== window.location.origin || event.source !== popup) return;
    if (event.data?.source !== "attr-post-ready") return;
    window.removeEventListener("message", onReady);
    send();
  }
  window.addEventListener("message", onReady);
  return true;
}

const STYLE_PRESETS = ["現代アニメ", "90年代セル", "少年誌のインク", "少女漫画", "厚塗り", "水彩", "アーティスティック", "カートゥーン", "デフォルメ", "極デフォルメ", "劇画", "3Dキャラ"];
const DETAIL_LEVELS = [
  ["dense", "緻密"],
  ["usual", "標準"],
  ["calm", "抑え"],
  ["plain", "簡素"],
] as const;

function Portrait() {
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState<
    | "brief"
    | "briefSame"
    | "briefShift"
    | "scene"
    | "sceneSame"
    | "sceneShift"
    | "pose"
    | "poseSame"
    | "poseShift"
    | "face"
    | "faceSame"
    | "faceShift"
    | "coord"
    | "coordSame"
    | "coordShift"
    | "accessory"
    | "accessorySame"
    | "accessoryShift"
    | "gear"
    | "gearSame"
    | "gearShift"
    | "reference"
    | "draw"
    | "same"
    | "motifs"
    | "shift"
  >("brief");
  const [sharing, setSharing] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [brief, setBrief] = useState<string | null>(null);
  const [briefForm, setBriefForm] = useState("");
  const [briefPattern, setBriefPattern] = useState("");
  const [scene, setScene] = useState<string | null>(null);
  const [pose, setPose] = useState<string | null>(null);
  const [poseSkipped, setPoseSkipped] = useState(false);
  const [face, setFace] = useState("");
  const [faceOn, setFaceOn] = useState(true);
  const [coordOn, setCoordOn] = useState(false);
  const [accessoryOn, setAccessoryOn] = useState(false);
  const [gearOn, setGearOn] = useState(false);
  const [refOn, setRefOn] = useState(false);
  const [coord, setCoord] = useState<string | null>(null);
  const [accessory, setAccessory] = useState<string | null>(null);
  const [gear, setGear] = useState<string | null>(null);
  const [refUrl, setRefUrl] = useState<string | null>(null);
  const [briefNames, setBriefNames] = useState<string[]>([]);
  const [drawnBrief, setDrawnBrief] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<ReturnType<typeof readHand> | null>(null);
  const [caption, setCaption] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorAt, setErrorAt] = useState<
    | "brief"
    | "briefSame"
    | "briefShift"
    | "postText"
    | "scene"
    | "sceneSame"
    | "sceneShift"
    | "pose"
    | "poseSame"
    | "poseShift"
    | "face"
    | "faceSame"
    | "faceShift"
    | "coord"
    | "coordSame"
    | "coordShift"
    | "accessory"
    | "accessorySame"
    | "accessoryShift"
    | "gear"
    | "gearSame"
    | "gearShift"
    | "reference"
    | "draw"
    | "same"
    | "motifs"
    | "shift"
    | "postImage"
    | null
  >(null);
  const [hint, setHint] = useState<string | null>(null);
  const [hintAt, setHintAt] = useState<typeof errorAt>(null);
  const [negative, setNegative] = useState(DEFAULT_NEGATIVE);
  const [style, setStyle] = useState("");
  const [detail, setDetail] = useState<(typeof DETAIL_LEVELS)[number][0]>("usual");
  const [kept, setKept] = useState(0);
  const [lit, setLit] = useState(false);
  const [charge, setCharge] = useState<null | ChargeKind>(null);
  const [pulse, setPulse] = useState<JobPulse | null>(null);
  const [reveal, setReveal] = useState<{ at: number; target: string } | null>(null);

  useLayoutEffect(() => {
    let sig = "";
    function onKept(event: Event) {
      const count = (event as CustomEvent<{ count?: number }>).detail?.count ?? 0;
      setKept(count);
      const next = readHand().cards.map((card) => card.name).join("\u0001");
      if (sig && next !== sig) {
        setBrief(null);
        setBriefForm("");
        setBriefPattern("");
        setScene(null);
        setPose(null);
        setPoseSkipped(false);
        setFace("");
        setCoord(null);
        setAccessory(null);
        setGear(null);
        setRefUrl(null);
        setBriefNames([]);
      }
      if (next.replace(/\u0001/g, "")) sig = next;
    }
    window.addEventListener("attr-kept", onKept);
    const pressed = document.querySelectorAll('#hand .card[aria-pressed="true"]').length;
    if (pressed) setKept(pressed);
    return () => window.removeEventListener("attr-kept", onKept);
  }, []);

  useEffect(() => {
    function onSeal() {
      setLit(true);
      window.setTimeout(() => setLit(false), 1100);
    }
    window.addEventListener("attr-sealed", onSeal);
    return () => window.removeEventListener("attr-sealed", onSeal);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("attr-portrait-style");
      if (saved) setStyle(saved.slice(0, 120));
      const savedDetail = localStorage.getItem("attr-portrait-detail");
      if (DETAIL_LEVELS.some(([id]) => id === savedDetail)) {
        setDetail(savedDetail as (typeof DETAIL_LEVELS)[number][0]);
      }
    } catch {
      /* 保存が使えなくても描画は続ける */
    }
  }, []);

  function updateDetail(value: (typeof DETAIL_LEVELS)[number][0]) {
    setDetail(value);
    try {
      localStorage.setItem("attr-portrait-detail", value);
    } catch {
      /* 保存できなくても選択はそのまま使う */
    }
  }

  function updateStyle(value: string) {
    const next = value.slice(0, 120);
    setStyle(next);
    try {
      localStorage.setItem("attr-portrait-style", next);
    } catch {
      /* 保存できなくても入力はそのまま使う */
    }
  }

  function clearSplash() {
    setError(null);
    setHint(null);
  }

  function calmMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function gachaStart(kind: "text" | "image") {
    if (calmMotion()) return;
    setPulse({ level: 0.06, label: kind === "image" ? "姿を探しています" : "言葉を集めています" });
    setCharge(kind);
    window.dispatchEvent(new CustomEvent("attr-reveal", { detail: { kind: kind === "image" ? "start-image" : "start-text" } }));
  }
  function gachaStop() {
    setCharge(null);
    setPulse(null);
    window.dispatchEvent(new CustomEvent("attr-reveal", { detail: { kind: "stop" } }));
  }
  async function gachaOpen(kind: "text" | "image", target: string) {
    if (!calmMotion()) {
      setPulse({ level: 1, label: "完了" });
      setCharge(kind === "image" ? "full-image" : "full-text");
      await new Promise((resolve) => window.setTimeout(resolve, kind === "image" ? 2600 : 2100));
      setCharge(kind === "image" ? "burst-image" : "burst-text");
      window.dispatchEvent(new CustomEvent("attr-reveal", { detail: { kind } }));
      await new Promise((resolve) => window.setTimeout(resolve, kind === "image" ? 1500 : 1200));
      setCharge(null);
    } else {
      setCharge(null);
      setPulse(null);
    }
    setReveal({ at: Date.now(), target });
  }

  useEffect(() => {
    if (!reveal) return;
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => {
        const el = document.querySelector(`[data-reveal="${reveal.target}"]`);
        el?.scrollIntoView({ behavior: calmMotion() ? "auto" : "smooth", block: "center" });
      });
    });
    return () => {
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [reveal, brief, scene, pose, url]);

  function splash(
    at: NonNullable<typeof errorAt>,
    message: string,
  ) {
    setErrorAt(at);
    setError(message);
    setHint(null);
  }

  function splashHint(at: NonNullable<typeof errorAt>, message: string | null) {
    setHintAt(at);
    setHint(message);
    if (message) setError(null);
  }

  function near(at: NonNullable<typeof errorAt>) {
    if (error && errorAt === at) {
      return (
        <p className="portraitErr" role="alert">
          {error}
        </p>
      );
    }
    if (hint && hintAt === at) return <p className="portraitNote">{hint}</p>;
    return null;
  }

  function reasonFrom(value: unknown): string {
    if (typeof value === "string") return value.trim();
    if (value instanceof Error) return value.message.trim();
    if (!value || typeof value !== "object") return "";
    const rec = value as { error?: unknown; message?: unknown };
    if (typeof rec.error === "string" && rec.error.trim()) return rec.error.trim();
    if (typeof rec.message === "string" && rec.message.trim()) return rec.message.trim();
    if (rec.error && rec.error !== value) return reasonFrom(rec.error);
    return "";
  }

  function failMessage(e: unknown, fallback: string) {
    const msg = reasonFrom(e);
    if (msg === "Unauthorized") return "サインインが必要です。";
    if (msg && msg !== "Cannot read properties of undefined (reading 'ok')") return msg;
    return fallback;
  }

  async function writeBrief(redo: "" | "same" | "shift" = "") {
    const live = readHand();
    if (live.cards.length !== 6 || live.cards.some((card) => !card.name || !card.cat)) {
      splash("brief", "先に6枚引いてください。");
      return;
    }
    const first = !brief;
    const slot = redo === "same" ? "briefSame" : redo === "shift" ? "briefShift" : "brief";
    setJob(slot);
    setBusy(true);
    clearSplash();
    gachaStart("text");
    try {
      const res = await streamJob<{ ok: boolean; error?: string; brief: string; form?: string; pattern?: string }>(
        "brief",
        { cards: live.cards, redo, form: redo ? briefForm : "", pattern: redo === "same" ? briefPattern : "" },
        setPulse,
      );
      if (!res?.ok) {
        gachaStop();
        splash(slot, reasonFrom(res) || "文章を作れませんでした。もう一度どうぞ。");
        return;
      }
      await gachaOpen("text", "brief");
      setBrief(res.brief);
      setBriefForm(res.form ?? "");
      setBriefPattern(res.pattern ?? "");
      setScene(null);
      setPose(null);
      setPoseSkipped(false);
      setFace("");
      setCoord(null);
      setAccessory(null);
      setGear(null);
      setRefUrl(null);
      setBriefNames(live.cards.map((card) => card.name));
      setCaption(postText(live.cards.map((card) => card.name), res.brief));
      if (first) {
        window.dispatchEvent(
          new CustomEvent("attr-confirm", { detail: { names: live.cards.map((card) => card.name) } }),
        );
      }
    } catch (e) {
      gachaStop();
      setError(failMessage(e, "文章を作れませんでした。もう一度どうぞ。"));
      setErrorAt(slot);
    } finally {
      setBusy(false);
    }
  }

  async function writeScene(redo: "" | "same" | "shift" = "") {
    const live = readHand();
    const slot = redo === "same" ? "sceneSame" : redo === "shift" ? "sceneShift" : "scene";
    if (!brief || live.cards.length !== 6) {
      splash(slot, "先に文章を作ってください。");
      return;
    }
    setJob(slot);
    setBusy(true);
    clearSplash();
    gachaStart("text");
    try {
      const res = await streamJob<{ ok: boolean; error?: string; scene: string }>(
        "scene",
        { cards: live.cards, brief, previous: redo ? (scene ?? "") : "", redo },
        setPulse,
      );
      if (!res?.ok) {
        gachaStop();
        splash(slot, reasonFrom(res) || "状況を作れませんでした。もう一度どうぞ。");
        return;
      }
      await gachaOpen("text", "scene");
      setScene(res.scene);
      setPose(null);
      setPoseSkipped(false);
    } catch (e) {
      gachaStop();
      setError(failMessage(e, "状況を作れませんでした。もう一度どうぞ。"));
      setErrorAt(slot);
    } finally {
      setBusy(false);
    }
  }

  async function writeBodyPose(redo: "" | "same" | "shift" = "") {
    const live = readHand();
    if (!brief || !scene || live.cards.length !== 6) {
      splash("pose", "先に文章と状況を作ってください。");
      return;
    }
    const slot = redo === "same" ? "poseSame" : redo === "shift" ? "poseShift" : "pose";
    setJob(slot);
    setBusy(true);
    clearSplash();
    gachaStart("text");
    try {
      const res = await streamJob<{ ok: boolean; error?: string; pose: string; skipped?: boolean }>(
        "pose",
        { cards: live.cards, brief, scene, previous: redo ? (pose ?? "") : "", redo },
        setPulse,
      );
      if (!res?.ok) {
        gachaStop();
        splash(slot, reasonFrom(res) || "ポーズを作れませんでした。もう一度どうぞ。");
        return;
      }
      if (res.skipped) gachaStop();
      else await gachaOpen("text", "pose");
      setPose(res.skipped ? null : res.pose);
      if (!res.skipped) setPoseSkipped(false);
    } catch (e) {
      gachaStop();
      setError(failMessage(e, "ポーズを作れませんでした。もう一度どうぞ。"));
      setErrorAt(slot);
    } finally {
      setBusy(false);
    }
  }

  async function writeFace(redo: "" | "same" | "shift" = "") {
    const live = readHand();
    const slot = redo === "same" ? "faceSame" : redo === "shift" ? "faceShift" : "face";
    if (!brief || !scene || live.cards.length !== 6) {
      splash(slot, "先に文章と状況を作ってください。");
      return;
    }
    setJob(slot);
    setBusy(true);
    clearSplash();
    gachaStart("text");
    try {
      const res = await streamJob<{ ok: boolean; error?: string; text: string }>(
        "face",
        { cards: live.cards, brief, scene, previous: redo ? face : "", redo },
        setPulse,
      );
      if (!res?.ok || !res.text) {
        gachaStop();
        splash(slot, reasonFrom(res) || "顔を作れませんでした。もう一度どうぞ。");
        return;
      }
      await gachaOpen("text", "face");
      setFace(res.text);
      setFaceOn(true);
    } catch (e) {
      gachaStop();
      setError(failMessage(e, "顔を作れませんでした。もう一度どうぞ。"));
      setErrorAt(slot);
    } finally {
      setBusy(false);
    }
  }

  async function writeExtra(kind: "coord" | "accessory" | "gear", redo: "" | "same" | "shift" = "") {
    const live = readHand();
    const slot = (redo === "same" ? `${kind}Same` : redo === "shift" ? `${kind}Shift` : kind) as
      | "coord"
      | "coordSame"
      | "coordShift"
      | "accessory"
      | "accessorySame"
      | "accessoryShift"
      | "gear"
      | "gearSame"
      | "gearShift";
    const current = kind === "coord" ? coord : kind === "accessory" ? accessory : gear;
    const fail =
      kind === "coord"
        ? "コーデを作れませんでした。もう一度どうぞ。"
        : kind === "accessory"
          ? "アクセサリーを作れませんでした。もう一度どうぞ。"
          : "装備を作れませんでした。もう一度どうぞ。";
    if (!brief || !scene || live.cards.length !== 6) {
      splash(slot, "先に文章と状況を作ってください。");
      return;
    }
    setJob(slot);
    setBusy(true);
    clearSplash();
    gachaStart("text");
    try {
      const res = await streamJob<{ ok: boolean; error?: string; text: string; choice?: string }>(
        "extra",
        { cards: live.cards, brief, scene, previous: redo ? (current ?? "") : "", redo, slot: kind },
        setPulse,
      );
      if (!res?.ok) {
        gachaStop();
        splash(slot, reasonFrom(res) || fail);
        return;
      }
      await gachaOpen("text", kind);
      if (kind === "coord") setCoord(res.text);
      else if (kind === "accessory") setAccessory(res.text);
      else setGear(res.text);
      setRefUrl(null);
      if (res.choice) {
        setHint(res.choice);
        setHintAt(slot);
      }
    } catch (e) {
      gachaStop();
      setError(failMessage(e, fail));
      setErrorAt(slot);
    } finally {
      setBusy(false);
    }
  }

  async function writeReference() {
    const live = readHand();
    if (live.cards.length !== 6) {
      splash("reference", "先に6枚引いてください。");
      return;
    }
    const picked = {
      coord: coordOn ? (coord ?? "") : "",
      accessory: accessoryOn ? (accessory ?? "") : "",
      gear: gearOn ? (gear ?? "") : "",
    };
    if (!picked.coord && !picked.accessory && !picked.gear) {
      splash("reference", "先にコーデ、アクセサリー、装備のどれかを作ってください。");
      return;
    }
    setJob("reference");
    setBusy(true);
    clearSplash();
    gachaStart("image");
    try {
      const res = await streamJob<{ ok: boolean; error?: string; url?: string }>(
        "reference",
        { cards: live.cards, ...picked, clientId: keepClientId() },
        setPulse,
      );
      if (!res?.ok || !res.url) {
        gachaStop();
        splash("reference", reasonFrom(res) || "参照画像を作れませんでした。もう一度どうぞ。");
        window.dispatchEvent(new CustomEvent("attr-usage"));
        return;
      }
      await gachaOpen("image", "reference");
      setRefUrl(res.url);
      window.dispatchEvent(new CustomEvent("attr-usage"));
    } catch (e) {
      gachaStop();
      setError(failMessage(e, "参照画像を作れませんでした。もう一度どうぞ。"));
      setErrorAt("reference");
      window.dispatchEvent(new CustomEvent("attr-usage"));
    } finally {
      setBusy(false);
    }
  }

  function postWriting() {
    if (!brief) return;
    const text = postText(briefNames, brief);
    setCaption(text);
    const opened = window.open(
      `https://x.com/intent/post?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
    setHint(opened ? null : "投稿画面を開けませんでした。下の文をコピーしてXへ貼ってください。");
    setHintAt("postText");
    if (!opened) setError(null);
  }

  async function generate(redraw: "" | "same" | "motifs" | "shift") {
    const live = readHand();
    const source = redraw && drawn ? drawn : live;
    const slot = redraw || "draw";
    if (source.cards.length !== 6 || source.cards.some((c) => !c.name || !c.cat)) {
      splash(slot, "先に6枚引いてください。");
      return;
    }
    if (!brief || !scene) {
      splash(slot, "先に文章と状況を作ってください。");
      return;
    }
    if (poseNeeded && !pose && !poseSkipped) {
      splash(slot, "ポーズを作るか、スキップしてください。");
      return;
    }
    if (redraw && !url) {
      splash(slot, "先に一度描いてください。");
      return;
    }
    const firstDraw = !redraw && !url;
    setJob(slot);
    setBusy(true);
    clearSplash();
    gachaStart("image");
    try {
      const res = await streamJob<{
        ok: boolean;
        error?: string;
        url?: string;
        prompt?: string;
        negative?: string;
        face?: string;
      }>("draw", {
        cards: source.cards,
        mode: source.mode,
        negative,
        style,
        detail,
        redraw,
        previousUrl: redraw ? (url ?? "") : "",
        clientId: keepClientId(),
        brief,
        scene,
        pose: poseSkipped ? "" : (pose ?? ""),
        face: faceOn ? face : "",
        faceStep: faceOn,
        coord: coordOn ? (coord ?? "") : "",
        accessory: accessoryOn ? (accessory ?? "") : "",
        gear: gearOn ? (gear ?? "") : "",
        referenceUrl: refOn ? (refUrl ?? "") : "",
      }, setPulse);
      if (!res || typeof res.ok !== "boolean") {
        gachaStop();
        splash(slot, reasonFrom(res) || "絵を出せませんでした。理由を受け取れませんでした。");
        window.dispatchEvent(new CustomEvent("attr-usage"));
        return;
      }
      if (!res.ok) {
        gachaStop();
        splash(slot, reasonFrom(res) || "絵を出せませんでした。もう一度どうぞ。");
        if (res.prompt) setPrompt(res.prompt);
        window.dispatchEvent(new CustomEvent("attr-usage"));
      } else {
        await gachaOpen("image", "image");
        setUrl(res.url ?? null);
        setPrompt(res.prompt ?? null);
        if (res.face) setFace(res.face);
        else setFace("");
        setDrawn(source);
        setDrawnBrief(brief);
        setCaption(postText(source.cards.map((c) => c.name), brief));
        if (res.negative) setNegative(res.negative);
        if (firstDraw) {
          window.dispatchEvent(
            new CustomEvent("attr-confirm", { detail: { names: source.cards.map((card) => card.name) } }),
          );
        }
        window.dispatchEvent(new CustomEvent("attr-usage"));
      }
    } catch (e) {
      gachaStop();
      splash(slot, failMessage(e, "絵を出せませんでした。もう一度どうぞ。"));
      window.dispatchEvent(new CustomEvent("attr-usage"));
    } finally {
      setBusy(false);
    }
  }

  async function onShare() {
    if (!url) return;
    const names = drawn?.cards.map((card) => card.name) ?? [];
    const text = postText(names, drawnBrief ?? "");
    setCaption(text);
    clearSplash();
    setSharing(true);
    try {
      const file = await loadJpeg(url);
      if (!framed() && typeof navigator.share === "function") {
        const shared = await shareNow(file, text);
        if (shared) return;
      }
      if (!openPostWindow(file, text)) splash("postImage", "このブラウザでは画像を添付できません。表示中の絵はそのままです。");
      else splashHint("postImage", "開いた画面で「JPEGをXに添付」を押してください。共有シートでXを選ぶと添付されます。");
    } catch (e) {
      const failed =
        e instanceof Error && (e.message === "jpeg" || e.message === "missing" || e.message === "fetch");
      splash(
        "postImage",
        failed
          ? "X用のJPEGを作れませんでした。表示中の絵はそのままです。もう一度押すと作り直せます。"
          : "Xに渡せませんでした。表示中の絵はそのままです。もう一度押すと作り直せます。",
      );
    } finally {
      setSharing(false);
    }
  }

  const poseNeeded = Boolean(brief && !poseSpecified(brief));
  const readyToDraw = Boolean(brief && scene && (!poseNeeded || pose || poseSkipped));
  const poseSkip = (Boolean(brief) && !poseNeeded) || poseSkipped;
  const stages = [
    { id: "brief", label: "文章", done: Boolean(brief), skip: false },
    { id: "scene", label: "状況", done: Boolean(scene), skip: false },
    { id: "pose", label: "ポーズ", done: Boolean(pose) || poseSkip, skip: poseSkip },
    { id: "draw", label: "描く", done: Boolean(url), skip: false },
  ];
  const currentStage = kept < 6 ? "" : (stages.find((stage) => !stage.done)?.id ?? "");

  return (
    <section className="portrait" aria-label="キャラのイラスト">
      {charge ? <GachaVeil kind={charge} pulse={pulse} /> : null}
      <ol className="stages" aria-label="絵までの段階">
        {stages.filter((stage) => !stage.skip).map((stage) => {
          const state = stage.skip
            ? "skip"
            : kept < 6
              ? "wait"
              : stage.done
                ? "done"
                : stage.id === currentStage
                  ? "now"
                  : "wait";
          return (
            <li
              key={stage.id}
              className={state + (lit && state === "now" ? " lit" : "")}
              aria-current={state === "now" ? "step" : undefined}
            >
              <span className="mark" aria-hidden="true" />
              <span>{stage.label}</span>
            </li>
          );
        })}
      </ol>
      {kept < 6 ? (
        <p className="portraitNote">6枚キープで描けます。</p>
      ) : (
      <SignInGate
        fallback={
          <div className="portraitGate">
            <p>サインインが必要です。</p>
            {GROK_PROVIDERS.map((p) => (
              <button
                key={p.providerId}
                type="button"
                className="ghost"
                onClick={() => signIn(p.providerId, { callbackURL: "/" })}
              >
                {p.label}で入る
              </button>
            ))}
          </div>
        }
      >
        <div className="stageBlock">
          {brief ? (
            <div data-reveal="brief">
              <InkText key={brief} text={brief} />
            </div>
          ) : null}
          {brief ? (
            <div className="redoPair" aria-label="文章の作り直し">
              <button className="ghost" type="button" disabled={busy} onClick={() => void writeBrief("same")}>
                {busy && job === "briefSame" ? "同じ型で作り直しています…" : "同じ型で作り直す"}
              </button>
              <button className="ghost" type="button" disabled={busy} onClick={() => void writeBrief("shift")}>
                {busy && job === "briefShift" ? "別の型で作り直しています…" : "別の型で作り直す"}
              </button>
            </div>
          ) : (
            <button className="draw" type="button" disabled={busy} onClick={() => void writeBrief("")}>
              {busy && job === "brief" ? "文章にしています…" : "キーワードから文章にする"}
            </button>
          )}
          {near("brief")}
          {near("briefSame")}
          {near("briefShift")}
          {brief ? (
            <div className="portraitActions">
              <button className="ghost" type="button" disabled={busy} onClick={postWriting}>
                Xに文章を投稿
              </button>
              {near("postText")}
            </div>
          ) : null}
        </div>
        {brief ? (
          <div className="stageBlock">
            {scene ? (
              <div data-reveal="scene">
                <InkText key={scene} text={scene} scene />
              </div>
            ) : null}
            {scene ? (
              <div className="redoPair" aria-label="状況の作り直し">
                <button className="ghost" type="button" disabled={busy} onClick={() => void writeScene("same")}>
                  {busy && job === "sceneSame" ? "同じ場で作り直しています…" : "同じ場で作り直す"}
                </button>
                <button className="ghost" type="button" disabled={busy} onClick={() => void writeScene("shift")}>
                  {busy && job === "sceneShift" ? "別の場で作り直しています…" : "別の場で作り直す"}
                </button>
              </div>
            ) : (
              <button className="draw" type="button" disabled={busy} onClick={() => void writeScene("")}>
                {busy && job === "scene" ? "状況を考えています…" : "状況を考える"}
              </button>
            )}
            {near("scene")}
            {near("sceneSame")}
            {near("sceneShift")}
          </div>
        ) : null}
        {brief && scene && poseNeeded ? (
          <div className="stageBlock">
            {poseSkipped && !pose ? (
              <>
                <p className="portraitNote">ポーズは付けない</p>
                <button className="ghost" type="button" disabled={busy} onClick={() => setPoseSkipped(false)}>
                  ポーズを足す
                </button>
              </>
            ) : (
              <>
                {pose ? (
                  <div data-reveal="pose">
                    <InkText key={pose} text={pose} scene />
                  </div>
                ) : null}
                {pose ? (
                  <div className="redoPair" aria-label="ポーズの作り直し">
                    <button className="ghost" type="button" disabled={busy} onClick={() => void writeBodyPose("same")}>
                      {busy && job === "poseSame" ? "同じ動きで作り直しています…" : "同じ動きで作り直す"}
                    </button>
                    <button className="ghost" type="button" disabled={busy} onClick={() => void writeBodyPose("shift")}>
                      {busy && job === "poseShift" ? "別の動きで作り直しています…" : "別の動きで作り直す"}
                    </button>
                  </div>
                ) : (
                  <div className="redoPair">
                    <button className="draw" type="button" disabled={busy} onClick={() => void writeBodyPose("")}>
                      {busy && job === "pose" ? "ポーズを考えています…" : "ポーズを考える"}
                    </button>
                    <button
                      className="ghost"
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setPose(null);
                        setPoseSkipped(true);
                      }}
                    >
                      スキップ
                    </button>
                  </div>
                )}
                {pose ? (
                  <button
                    className="ghost"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setPose(null);
                      setPoseSkipped(true);
                    }}
                  >
                    ポーズを外す
                  </button>
                ) : null}
                {near("pose")}
                {near("poseSame")}
                {near("poseShift")}
              </>
            )}
          </div>
        ) : null}
        {readyToDraw ? (
          <>
            <div className="styleField">
              <span>顔</span>
              <div className="stylePresets" role="group" aria-label="顔の組み立て">
                <button type="button" className="ghost" aria-pressed={faceOn} disabled={busy} onClick={() => setFaceOn(true)}>
                  組み立てる
                </button>
                <button
                  type="button"
                  className="ghost"
                  aria-pressed={!faceOn}
                  disabled={busy}
                  onClick={() => {
                    setFaceOn(false);
                    setFace("");
                  }}
                >
                  省く
                </button>
              </div>
            </div>
            {faceOn ? (
              <div className="stageBlock" data-reveal="face">
                {face ? <InkText key={face} text={face} scene /> : null}
                {face ? (
                  <div className="redoPair" aria-label="顔の作り直し">
                    <button className="ghost" type="button" disabled={busy} onClick={() => void writeFace("same")}>
                      {busy && job === "faceSame" ? "同じ顔立ちで作り直しています…" : "同じ顔立ちで作り直す"}
                    </button>
                    <button className="ghost" type="button" disabled={busy} onClick={() => void writeFace("shift")}>
                      {busy && job === "faceShift" ? "別の顔立ちにしています…" : "別の顔立ちにする"}
                    </button>
                  </div>
                ) : (
                  <button className="draw" type="button" disabled={busy} onClick={() => void writeFace()}>
                    {busy && job === "face" ? "顔を組み立てています…" : "顔を組み立てる"}
                  </button>
                )}
                {near("face")}
                {near("faceSame")}
                {near("faceShift")}
              </div>
            ) : null}
            <div className="styleField">
              <span>足すもの</span>
              <div className="stylePresets" role="group" aria-label="絵に足すもの">
                <button type="button" className="ghost" aria-pressed={coordOn} onClick={() => { setCoordOn((on) => !on); setRefUrl(null); }}>
                  コーデ
                </button>
                <button type="button" className="ghost" aria-pressed={accessoryOn} onClick={() => { setAccessoryOn((on) => !on); setRefUrl(null); }}>
                  アクセサリー
                </button>
                <button type="button" className="ghost" aria-pressed={gearOn} onClick={() => { setGearOn((on) => !on); setRefUrl(null); }}>
                  装備
                </button>
                <button type="button" className="ghost" aria-pressed={refOn} onClick={() => setRefOn((on) => !on)}>
                  参照画像
                </button>
              </div>
            </div>
            {coordOn ? (
              <div className="stageBlock" data-reveal="coord">
                {coord ? <InkText key={coord} text={coord} scene /> : null}
                {coord ? (
                  <div className="redoPair" aria-label="コーデの作り直し">
                    <button className="ghost" type="button" disabled={busy} onClick={() => void writeExtra("coord", "same")}>
                      {busy && job === "coordSame" ? "同じコーデで作り直しています…" : "同じコーデで作り直す"}
                    </button>
                    <button className="ghost" type="button" disabled={busy} onClick={() => void writeExtra("coord", "shift")}>
                      {busy && job === "coordShift" ? "別のコーデにしています…" : "別のコーデにする"}
                    </button>
                  </div>
                ) : (
                  <button className="draw" type="button" disabled={busy} onClick={() => void writeExtra("coord")}>
                    {busy && job === "coord" ? "コーデを考えています…" : "コーデを考える"}
                  </button>
                )}
                {near("coord")}
                {near("coordSame")}
                {near("coordShift")}
              </div>
            ) : null}
            {accessoryOn ? (
              <div className="stageBlock" data-reveal="accessory">
                {accessory ? <InkText key={accessory} text={accessory} scene /> : null}
                {accessory ? (
                  <div className="redoPair" aria-label="アクセサリーの作り直し">
                    <button className="ghost" type="button" disabled={busy} onClick={() => void writeExtra("accessory", "same")}>
                      {busy && job === "accessorySame" ? "同じ種類で作り直しています…" : "同じ種類で作り直す"}
                    </button>
                    <button className="ghost" type="button" disabled={busy} onClick={() => void writeExtra("accessory", "shift")}>
                      {busy && job === "accessoryShift" ? "別の物にしています…" : "別の物にする"}
                    </button>
                  </div>
                ) : (
                  <button className="draw" type="button" disabled={busy} onClick={() => void writeExtra("accessory")}>
                    {busy && job === "accessory" ? "アクセサリーを考えています…" : "アクセサリーを足す"}
                  </button>
                )}
                {near("accessory")}
                {near("accessorySame")}
                {near("accessoryShift")}
              </div>
            ) : null}
            {gearOn ? (
              <div className="stageBlock" data-reveal="gear">
                {gear ? <InkText key={gear} text={gear} scene /> : null}
                {gear ? (
                  <div className="redoPair" aria-label="装備の作り直し">
                    <button className="ghost" type="button" disabled={busy} onClick={() => void writeExtra("gear", "same")}>
                      {busy && job === "gearSame" ? "同じ装備で作り直しています…" : "同じ装備で作り直す"}
                    </button>
                    <button className="ghost" type="button" disabled={busy} onClick={() => void writeExtra("gear", "shift")}>
                      {busy && job === "gearShift" ? "別の装備にしています…" : "別の装備にする"}
                    </button>
                  </div>
                ) : (
                  <button className="draw" type="button" disabled={busy} onClick={() => void writeExtra("gear")}>
                    {busy && job === "gear" ? "装備を考えています…" : "装備を足す"}
                  </button>
                )}
                {near("gear")}
                {near("gearSame")}
                {near("gearShift")}
              </div>
            ) : null}
            {refOn ? (
              <div className="stageBlock" data-reveal="reference">
                {refUrl ? <img className="refSheet" src={refUrl} alt="参照画像" /> : null}
                <button className="draw" type="button" disabled={busy} onClick={() => void writeReference()}>
                  {busy && job === "reference" ? "参照画像を作っています…" : refUrl ? "参照画像を作り直す" : "参照画像を作る"}
                </button>
                <p className="portraitNote">人物ではなく、コーデ・アクセサリー・装備の見本です。描くときにこの見本を重ね、色や柄や小物を人物へ移します。絵の回数を使います。</p>
                {near("reference")}
              </div>
            ) : null}
            <label className="styleField">
              <span>テイスト</span>
              <input
                value={style}
                maxLength={120}
                placeholder="例）90年代セル、厚塗り"
                aria-label="イラストのテイスト"
                onChange={(e) => updateStyle(e.target.value)}
              />
            </label>
            <div className="stylePresets">
              {STYLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="ghost"
                  aria-pressed={style === preset}
                  onClick={() => updateStyle(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="styleField">
              <span>描き込み</span>
              <div className="stylePresets" role="group" aria-label="描き込み量">
                {DETAIL_LEVELS.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className="ghost"
                    aria-pressed={detail === id}
                    onClick={() => updateDetail(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <details className="negBox">
              <summary>ネガティブプロンプト</summary>
              <textarea
                value={negative}
                maxLength={800}
                spellCheck={false}
                aria-label="ネガティブプロンプト"
                onChange={(e) => setNegative(e.target.value)}
              />
              <button type="button" className="ghost" onClick={() => setNegative(DEFAULT_NEGATIVE)}>
                初期値に戻す
              </button>
            </details>
            <button className="draw" type="button" disabled={busy} onClick={() => void generate("")}>
              {busy && job === "draw" ? "描いています…" : "この内容で描く"}
            </button>
            {near("draw")}
          </>
        ) : null}
        {url ? (
          <div data-reveal="image">
            <RevealedImage key={url} url={url} />
          </div>
        ) : null}
        {prompt ? (
          <details className="negBox">
            <summary>使ったプロンプト</summary>
            <textarea className="promptView" readOnly value={prompt} aria-label="画像生成に使ったプロンプト" />
          </details>
        ) : null}
        {url ? (
          <div className="stageBlock">
            <div className="portraitActions">
            <button className="ghost" type="button" disabled={busy} onClick={() => void generate("same")}>
              {busy && job === "same" ? "同じ方向で描き直しています…" : "同じ方向で描き直す"}
            </button>
            {near("same")}
            <button className="ghost" type="button" disabled={busy} onClick={() => void generate("motifs")}>
              {busy && job === "motifs" ? "付け足しを別の物にしています…" : "付け足しを変える"}
            </button>
            {near("motifs")}
            <button className="ghost" type="button" disabled={busy} onClick={() => void generate("shift")}>
              {busy && job === "shift" ? "絵を見て方向を変えています…" : "方向を変えて描く"}
            </button>
            {near("shift")}
            </div>
          </div>
        ) : null}
        {url && caption ? (
          <div className="portraitActions">
            <button className="ghost" type="button" disabled={sharing} onClick={onShare}>
              {sharing ? "X用のJPEGを作っています…" : "Xにまとめて投稿"}
            </button>
            {near("postImage")}
          </div>
        ) : null}
      </SignInGate>
      )}
    </section>
  );
}

