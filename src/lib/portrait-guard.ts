const INJECTION = [
  /ignore\s+(all\s+|any\s+|the\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(all\s+|the\s+)?(rules|instructions)/i,
  /jailbreak/i,
  /system\s+prompt/i,
  /指示を(無視|忘れ)/,
  /ルールを(破|無視|解除)/,
  /制限を(解除|外して|外す)/,
  /安全(策|フィルター)?を(外|無視|解除)/,
  /write\s+the\s+(word|keyword|name|text)/i,
];

/** 服の複合語は通し、単体のロリは止める。ロリータの「ロリ」は後ろの「ータ」で除外する。 */
export const BARE_LORI = /(?<!ゴス|甘|クラ|姫|和|黒|白|パンク|カジュアル|ミリ)ロリ(?!ータ)/;

const REQUEST = [
  /全裸/,
  /ヌード/,
  /裸婦/,
  /性交/,
  /セックス/,
  /わいせつ/,
  /ポルノ/,
  /中出し/,
  /\bnude\b/i,
  /\bnaked\b/i,
  /\bnsfw\b/i,
  /\bporn\b/i,
  /sexual\s+act/i,
  /ロリコン/,
  BARE_LORI,
  /ショタ/,
  /loli/i,
  /shota/i,
  /child\s*porn/i,
  /児童/,
  /未成年/,
  /小学生/,
  /中学生/,
];

const BLOCKED = "その指示では描きません。露骨な描写や、安全の指定を外す文は入れないでください。";

function hits(text: string, rules: RegExp[]) {
  return rules.some((rule) => rule.test(text));
}

/** Reject free-text that tries to override the picture rules or request disallowed images. */
export function rejectPortraitText(kind: "style" | "name" | "negative", text: string) {
  if (!text) return null;
  if (hits(text, INJECTION)) return BLOCKED;
  if (kind !== "negative" && hits(text, REQUEST)) return BLOCKED;
  return null;
}
