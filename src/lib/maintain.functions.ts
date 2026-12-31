import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { rejectPortraitText } from "@/lib/portrait-guard";

const SIDES = new Set(["omote", "ura", "chaotic"]);

function cleanName(value: string) {
  return value.replace(/[\u0000-\u001f、,]/g, "").trim().slice(0, 20);
}

function cleanCat(value: string) {
  return value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);
}

async function gate(userId: string) {
  const sql = await getSql();
  const rows = await sql<{ user_id: string }>`select user_id from maintainers`;
  return {
    owner: rows.some((row) => row.user_id === userId),
    empty: rows.length === 0,
  };
}

function stamp(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  return value == null ? "" : String(value);
}

function plain(rows: Record<string, unknown>[]) {
  return rows.map((row) => {
    const out: Record<string, string | number | null> = {};
    for (const [key, value] of Object.entries(row)) {
      if (typeof value === "number") out[key] = value;
      else if (value == null) out[key] = null;
      else out[key] = stamp(value);
    }
    return out;
  });
}

async function requireOwner(userId: string) {
  const status = await gate(userId);
  if (!status.owner) throw new Error("管理者だけが使えます");
  return status;
}

export const maintainStatus = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => gate(context.userId));

export const claimMaintainer = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const claimed = await sql<{ user_id: string }>`
      insert into maintainers (user_id)
      select ${context.userId}
      where not exists (select 1 from maintainers)
      returning user_id
    `;
    if (!claimed.length) return { ok: false as const, error: "管理者はすでに登録されています" };
    return { ok: true as const };
  });

export const listUgc = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    await requireOwner(context.userId);
    const sql = await getSql();
    const words = await sql<{ name: string; cat: string; side: string; user_id: string; created_at: string }>`
      select name, cat, side, user_id, created_at
      from shared_keywords
      order by created_at desc
      limit 500
    `;
    const counts = await sql<{ keywords: number; keeps: number; portraits: number }>`
      select
        (select count(*) from shared_keywords) as keywords,
        (select count(*) from keyword_keeps) as keeps,
        (select count(*) from portrait_uses) as portraits
    `;
    return {
      words: words.map((word) => ({
        name: word.name,
        cat: word.cat,
        side: word.side,
        user_id: word.user_id,
        created_at: stamp(word.created_at),
      })),
      counts: {
        keywords: Number(counts[0]?.keywords ?? 0),
        keeps: Number(counts[0]?.keeps ?? 0),
        portraits: Number(counts[0]?.portraits ?? 0),
      },
    };
  });

export const updateUgc = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { from?: string; name?: string; cat?: string; side?: string }) => {
    const from = cleanName(String(input?.from ?? ""));
    const name = cleanName(String(input?.name ?? ""));
    const cat = cleanCat(String(input?.cat ?? ""));
    const side = String(input?.side ?? "");
    if (!from || !name || !cat || !SIDES.has(side)) throw new Error("言葉の内容が足りません");
    return { from, name, cat, side };
  })
  .handler(async ({ data, context }) => {
    await requireOwner(context.userId);
    const blocked = rejectPortraitText("name", data.name);
    if (blocked) return { ok: false as const, error: blocked };
    const sql = await getSql();
    if (data.from !== data.name) {
      const clash = await sql<{ name: string }>`select name from shared_keywords where name = ${data.name}`;
      if (clash.length) return { ok: false as const, error: "同じ言葉がすでにあります" };
    }
    const updated = await sql<{ name: string }>`
      update shared_keywords
      set name = ${data.name}, cat = ${data.cat}, side = ${data.side}
      where name = ${data.from}
      returning name
    `;
    if (!updated.length) return { ok: false as const, error: "その言葉はもうありません" };
    return { ok: true as const };
  });

export const removeUgc = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { name?: string }) => {
    const name = cleanName(String(input?.name ?? ""));
    if (!name) throw new Error("言葉がありません");
    return { name };
  })
  .handler(async ({ data, context }) => {
    await requireOwner(context.userId);
    const sql = await getSql();
    const removed = await sql<{ name: string }>`
      delete from shared_keywords where name = ${data.name} returning name
    `;
    if (!removed.length) return { ok: false as const, error: "その言葉はもうありません" };
    return { ok: true as const };
  });

export const backupDb = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    await requireOwner(context.userId);
    const sql = await getSql();
    const [keywords, keeps, keepOnce, minusOnce, usage, portraits] = await Promise.all([
      sql`select name, cat, side, user_id, created_at from shared_keywords order by created_at asc`,
      sql`select name, count, minus, updated_at from keyword_keeps order by name asc`,
      sql`select client_id, name, created_at from keyword_keep_once order by created_at asc limit 10000`,
      sql`select client_id, name, created_at from keyword_minus_once order by created_at asc limit 10000`,
      sql`select scope, draws, portraits, updated_at from usage_counters`,
      sql`select id, user_id, created_at from portrait_uses order by created_at desc limit 5000`,
    ]);
    return {
      at: new Date().toISOString(),
      note: "セッションやログイン情報は含みません。一部の履歴は上限までです。",
      shared_keywords: plain(keywords as Record<string, unknown>[]),
      keyword_keeps: plain(keeps as Record<string, unknown>[]),
      keyword_keep_once: plain(keepOnce as Record<string, unknown>[]),
      keyword_minus_once: plain(minusOnce as Record<string, unknown>[]),
      usage_counters: plain(usage as Record<string, unknown>[]),
      portrait_uses: plain(portraits as Record<string, unknown>[]),
    };
  });
