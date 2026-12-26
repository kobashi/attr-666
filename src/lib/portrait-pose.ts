const SPECIFIED =
  /座って|腰掛け|腰かけて|正座して|あぐらを|床に座|椅子に座|立って|立ち尽|直立して|寝転|寝そべ|横たわ|うつぶせ|うつ伏せ|仰向|歩いて|歩き出|走って|しゃがん|跪いて|膝をつ|転んで|転んだ|転びかけ|こけて|こけた|倒れて|もたれて|寄りかか|跳んで|飛び乗|踊って|泳いで|四つん這|片足で立|踏ん張って|振り返って|振り向いて/;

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
  { line: "走り抜けようとして体が前に傾いている。", keys: ["俊足", "熱血", "戦闘"] },
  { line: "その場で跳んで、両足が浮いている。", keys: ["元気", "脳天気", "チア"] },
  { line: "壁にもたれて、片足を軽く浮かせている。", keys: ["ダウナー", "無愛想", "クール"] },
  { line: "かがんで何かを拾いかけている。頭は上げている。", keys: ["収集", "落ち"] },
  { line: "振り向きざまに、体はまだ前を向いている。", keys: ["振り返", "見返"] },
  { line: "大股に踏ん張り、重心が低い。", keys: ["刀", "剣", "騎士", "戦"] },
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
];

const QUIET = [
  "腕を組んで、視線は前に残している。",
  "半歩後ろに引き、肩が少し内側に入っている。",
  "壁にもたれて、力を抜いている。顔は見える。",
  "手を前で重ねて、立ち止まっている。",
  "首を傾げて、相手を見ている。",
];

function roll<T>(list: T[]) {
  return list[Math.floor(Math.random() * list.length)];
}

export function fallbackPose(text: string, previous = "") {
  let best = 0;
  const scored = FALLBACK.map((item) => {
    const score = item.keys.reduce((sum, key) => sum + (text.includes(key) ? 1 : 0), 0);
    if (score > best) best = score;
    return { item, score };
  });
  let pool = (best > 0 ? scored.filter((row) => row.score === best) : scored).map((row) => row.item.line);
  if (best === 0) pool = QUIET;
  const other = pool.filter((line) => line !== previous);
  if (other.length) pool = other;
  return roll(pool);
}
