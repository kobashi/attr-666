const SPECIFIED =
  /座って|腰掛け|腰かけて|正座して|あぐらを|床に座|椅子に座|立って|立ち尽|直立して|寝転|寝そべ|横たわ|うつぶせ|うつ伏せ|仰向|歩いて|歩き出|走って|しゃがん|跪いて|膝をつ|転んで|転んだ|転びかけ|こけて|こけた|倒れて|もたれて|寄りかか|跳んで|飛び乗|踊って|泳いで|四つん這|片足で立|踏ん張って|振り返って|振り向いて|ピース|指ハート|キック|パンチ|ポーズで|ステップ|着地/;

export function poseSpecified(text: string) {
  return SPECIFIED.test(text);
}

const FALLBACK: { line: string; keys: string[] }[] = [
  { line: "仰向けに寝転がっている。服は着たまま。", keys: ["眠", "怠", "ぐうたら", "昼寝", "夜"] },
  { line: "横向きに寝そべっている。顔は見える。", keys: ["寝", "添い寝", "ベッド"] },
  { line: "うつ伏せから顔を上げている。", keys: ["倒れ", "失敗"] },
  { line: "転んで片手を地面についている。", keys: ["ドジ", "不器用", "運動音痴", "転"] },
  { line: "こけて片膝が落ち、体は起きている。", keys: ["へた", "ヘタレ", "猪突"] },
  { line: "よろけて両腕でバランスを取っている。", keys: ["酔", "方向音痴", "カナヅチ"] },
  { line: "走り抜けようとして体が前に傾いている。", keys: ["俊足", "熱血", "陸上部"] },
  { line: "その場で跳んで、両足が浮いている。", keys: ["元気", "脳天気", "チア"] },
  { line: "壁にもたれて、片足を軽く浮かせている。", keys: ["ダウナー", "無愛想", "クール"] },
  { line: "かがんで何かを拾いかけている。頭は上げている。", keys: ["収集", "落ち"] },
  { line: "振り向きざまに、体はまだ前を向いている。", keys: ["振り返", "見返"] },
  { line: "大股に踏ん張り、重心が低い。", keys: ["刀", "剣", "騎士", "武士"] },
  { line: "片足で立ち、もう片方は少し上げている。", keys: ["ダンス", "踊", "モデル"] },
  { line: "地面に足を投げ出すように座っている。背筋はある。", keys: ["ぐうたら", "床"] },
  { line: "椅子の端に浅く腰かけ、今にも立ちそう。", keys: ["椅子", "席"] },
  { line: "歩き出して、一歩がまだ宙にある。", keys: ["歩", "旅"] },
  { line: "腕を組んで、視線は前に残している。", keys: ["ツン", "無口", "無愛想", "クール", "不機嫌"] },
  { line: "半歩後ろに引き、肩が内側に入っている。", keys: ["人見知り", "奥手", "ヘタレ", "怖", "内気"] },
  { line: "膝を抱えるように体を丸めている。顔は見える。", keys: ["泣", "不安", "依存", "甘え", "孤独"] },
  { line: "片手を伸ばしかけて、自分で止めている。", keys: ["独占", "嫉妬", "執着", "片想", "未練"] },
  { line: "顎を上げて、少し見下ろしている。", keys: ["傲慢", "俺様", "女王", "ドS", "余裕"] },
  { line: "力を抜いて壁にもたれている。顔は見える。", keys: ["ダウナー", "怠惰", "無感情", "ぐうたら"] },
  { line: "少し前かがみで、手を差し出している。", keys: ["尽く", "優し", "世話", "献身"] },
  { line: "手を前で重ねて、立ち止まっている。", keys: ["従順", "服従", "遠慮", "敬語"] },
  { line: "首を傾げて、相手を見ている。", keys: ["天然", "不思議", "不思議ちゃん"] },
  { line: "ステップの途中で片足が浮き、片手は顔の横にある。", keys: ["アイドル", "センター", "地下アイドル", "チア"] },
  { line: "ターンの途中で体が回り、顔は前を向いている。", keys: ["アイドル", "ダンス", "踊", "歌い手"] },
  { line: "片手でピースを作り、もう片方の腕は下がっている。", keys: ["配信", "VTuber", "アイドル", "歌い手"] },
  { line: "片手で指ハートを顔の横に作り、体は少し傾いている。", keys: ["アイドル", "配信", "あざとい"] },
  { line: "敬礼の途中で、もう片方の腕は下がっている。", keys: ["軍事", "ヒーロー", "警官", "騎士"] },
  { line: "パンチを出す瞬間で、引いた腕と前の足が対になっている。", keys: ["ヒーロー", "拳法", "空手", "格闘", "戦闘狂"] },
  { line: "飛び蹴りの途中で、伸びる足は片方だけ。もう片方は体の下にある。", keys: ["ヒーロー", "戦隊", "空手", "拳法"] },
  { line: "着地の瞬間で片膝が軽く落ち、顔は前を向いている。", keys: ["ヒーロー", "忍者", "くノ一", "変身"] },
  { line: "構えから一歩踏み込んでいる。武器は体の線に沿う。", keys: ["魔法少女", "変身ヒロイン", "勇者", "騎士", "剣士"] },
  { line: "木のポーズで片足が内腿につき、両手は頭の上にある。", keys: ["軟体", "ヨガ", "柔軟"] },
  { line: "戦士のポーズで前膝が曲がり、両腕は前後に伸びている。", keys: ["ヨガ", "柔軟", "体操"] },
  { line: "立ったまま前に倒れ込み、顔は横から見える。", keys: ["ストレッチ", "軟体", "朝"] },
  { line: "片足立ちで両腕を横に伸ばし、バランスを取っている。", keys: ["軟体", "バランス", "モデル"] },
  { line: "ボールを蹴る瞬間で、軸足が残り、蹴る足が前にある。", keys: ["サッカー"] },
  { line: "バットやラケットを振る途中で、顔は前を向いている。", keys: ["野球", "テニス"] },
  { line: "踏み切って両足が地面を離れている。", keys: ["バスケ", "陸上", "チア", "俊足"] },
  { line: "水に入る直前で体が伸び、顔は横を向いている。", keys: ["水泳", "競泳"] },
  { line: "竹刀や木刀を振り下ろす途中で、足は前後に開いている。", keys: ["剣道", "木刀"] },
  { line: "楽器を口に当て、息を入れる途中。", keys: ["吹部", "吹奏"] },
  { line: "弦を弾く手が動き、体は少し前に傾いている。", keys: ["ギター", "ベース", "軽音", "琴"] },
  { line: "スティックを振り上げた途中で、もう片方の手は打面の上にある。", keys: ["ドラム", "軽音"] },
];

const OPEN = [
  "ストレッチで両腕を上げ、片足のかかとが上がっている。",
  "振り向きざまに、体はまだ前を向いている。",
  "ステップを踏み、後ろの足がまだ浮いている。",
  "片手を顔の横に添え、指は揃っている。",
  "壁にもたれて片足を軽く浮かせている。",
  "かがんで拾いかけ、頭は上げている。",
  "着地の直前で体が前に傾き、両足はまだ揃っていない。",
  "片手でピースを作り、もう片方の腕は下がっている。",
];

const FAMILIES: { test: RegExp; line: string }[] = [
  {
    test: /アイドル|センター|地下アイドル|歌い手|チア|ダンス|踊/,
    line: "系統はアイドルかダンス。決め、ステップの途中、ターンの途中、片手のサイン。会場は足すな。",
  },
  {
    test: /ヒーロー|戦隊|仮面ヒーロー|魔法少女|変身ヒロイン|勇者|拳法|空手|格闘|戦闘狂|忍者|くノ一/,
    line: "系統はアクションの瞬間。パンチ、片足の蹴り、着地、構えからの踏み込み。敵も爆発も描かない。",
  },
  {
    test: /ヨガ|軟体|柔軟|ストレッチ/,
    line: "系統はヨガかストレッチ。木のポーズ、戦士のポーズ、前屈、片足のバランス。マットは足すな。服は着たまま。",
  },
  {
    test: /野球|サッカー|バスケ|テニス|陸上|水泳|競泳|剣道|体操/,
    line: "系統は運動の瞬間。蹴る、振る、踏み切る、着地、水に入る直前。得点や会場は描かない。",
  },
  {
    test: /吹部|軽音|ギター|ベース|ドラム|鍵盤|ボーカル/,
    line: "系統は演奏の途中。楽器を口、手、スティックに合わせ、音の説明はするな。",
  },
  {
    test: /配信|VTuber|Vチューバー/,
    line: "系統はハンドサイン。片手のピース、指ハート、指差し。画面は主役にしない。",
  },
];

function roll<T>(list: T[]) {
  return list[Math.floor(Math.random() * list.length)];
}

export function poseNudge(text: string, previous = "") {
  const family = FAMILIES.find((item) => item.test.test(text));
  const lead = family
    ? family.line
    : "静止の直立を既定にするな。感情は重心で見せてよい。無関係な殴りや全力疾走は足すな。ストレッチ、片手のサイン、ステップの途中、振り向きざま、から選べ。";
  const matched = FALLBACK.filter((item) => item.keys.some((key) => text.includes(key))).map((item) => item.line);
  const pool = (matched.length ? matched : OPEN).filter((line) => line !== previous);
  const sample = roll(pool.length ? pool : OPEN);
  return `${lead} 候補の一つ: ${sample} 合うならこれを使え。合わなければ同じ系統の別の瞬間にしろ。指は五本を守り、サインは片手まで。足は二本。蹴りやジャンプでも足を増やすな。`;
}

const KINDS: { id: string; test: RegExp; label: string }[] = [
  { id: "sign", test: /ピース|指ハート|敬礼|サイン/, label: "ハンドサイン" },
  { id: "yoga", test: /木のポーズ|戦士のポーズ|前屈|ストレッチ|バランス|片足立ち|内腿/, label: "ヨガかストレッチ" },
  { id: "music", test: /楽器|息を入|弦を|スティック/, label: "演奏" },
  { id: "sport", test: /ボール|バット|ラケット|水に入|竹刀|踏み切/, label: "運動" },
  { id: "action", test: /パンチ|蹴|着地|構え|踏み込/, label: "アクション" },
  { id: "idol", test: /ステップ|ターン|踊/, label: "アイドルかダンス" },
  { id: "quiet", test: /腕を組|半歩|膝を抱え|壁にもた|首を傾|手を前で重ね|顎を上げ|寝転|寝そべ|うつ伏せ|よろけ|転ん|こけ|歩き出/, label: "感情の重心" },
];

function kindOf(text: string) {
  return KINDS.find((item) => item.test.test(text)) ?? { id: "other", label: "今の動き" };
}

function poseLines() {
  return [...FALLBACK.map((item) => item.line), ...OPEN];
}

export function poseRedo(previous: string, mode: "same" | "shift") {
  const kind = kindOf(previous);
  if (mode === "same") {
    const pool = poseLines().filter((line) => kindOf(line).id === kind.id && line !== previous);
    const sample = pool.length ? `候補: ${roll(pool)} ` : "";
    return `前回と同じ方向を保て。${kind.label}のまま、瞬間だけを別のものにしろ。文は写すな。系統をまたぐな。${sample}指は五本、足は二本。前回: ${previous}`;
  }
  const pool = poseLines().filter((line) => kindOf(line).id !== kind.id && line !== previous);
  const sample = roll(pool.length ? pool : poseLines());
  return `前回とは別の方向にしろ。${kind.label}は使うな。別の系統の瞬間を一つ選べ。候補: ${sample} 指は五本、足は二本。前回: ${previous}`;
}

export function fallbackPose(text: string, previous = "", mode: "" | "same" | "shift" = "") {
  if (previous && mode === "same") {
    const kind = kindOf(previous);
    const pool = poseLines().filter((line) => kindOf(line).id === kind.id && line !== previous);
    if (pool.length) return roll(pool);
  }
  if (previous && mode === "shift") {
    const kind = kindOf(previous);
    const pool = poseLines().filter((line) => kindOf(line).id !== kind.id && line !== previous);
    if (pool.length) return roll(pool);
  }
  let best = 0;
  const scored = FALLBACK.map((item) => {
    const score = item.keys.reduce((sum, key) => sum + (text.includes(key) ? 1 : 0), 0);
    if (score > best) best = score;
    return { item, score };
  });
  let pool = (best > 0 ? scored.filter((row) => row.score === best) : scored).map((row) => row.item.line);
  if (best === 0) pool = poseLines();
  const other = pool.filter((line) => line !== previous);
  if (other.length) pool = other;
  return roll(pool);
}