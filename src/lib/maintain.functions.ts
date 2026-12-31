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

function num(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.floor(n), 1_000_000);
}

type KeywordRow = { name: string; cat: string; side: string; user_id: string; created_at: string };
type KeepRow = { name: string; count: number; minus: number; updated_at: string };
type UsageRow = { scope: string; draws: number; portraits: number; updated_at: string };
type Snapshot = {
  at: string;
  note: string;
  shared_keywords: KeywordRow[];
  keyword_keeps: KeepRow[];
  keyword_keep_once: Record<string, string | number | null>[];
  keyword_minus_once: Record<string, string | number | null>[];
  usage_counters: UsageRow[];
  portrait_uses: Record<string, string | number | null>[];
};

async function takeSnapshot(sql: Awaited<ReturnType<typeof getSql>>): Promise<Snapshot> {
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
    note: "戻せるのは共用の言葉、確定回数、利用回数です。セッションは含みません。",
    shared_keywords: plain(keywords as Record<string, unknown>[]).map((row) => ({
      name: String(row.name ?? ""),
      cat: String(row.cat ?? ""),
      side: String(row.side ?? ""),
      user_id: String(row.user_id ?? ""),
      created_at: String(row.created_at ?? ""),
    })),
    keyword_keeps: plain(keeps as Record<string, unknown>[]).map((row) => ({
      name: String(row.name ?? ""),
      count: num(row.count),
      minus: num(row.minus),
      updated_at: String(row.updated_at ?? ""),
    })),
    keyword_keep_once: plain(keepOnce as Record<string, unknown>[]),
    keyword_minus_once: plain(minusOnce as Record<string, unknown>[]),
    usage_counters: plain(usage as Record<string, unknown>[]).map((row) => ({
      scope: String(row.scope ?? ""),
      draws: num(row.draws),
      portraits: num(row.portraits),
      updated_at: String(row.updated_at ?? ""),
    })),
    portrait_uses: plain(portraits as Record<string, unknown>[]),
  };
}

async function storeRevision(sql: Awaited<ReturnType<typeof getSql>>, userId: string, label: string, snap: Snapshot) {
  await sql`
    insert into db_backups (user_id, label, payload)
    values (${userId}, ${label.slice(0, 40)}, ${JSON.stringify(snap)}::jsonb)
  `;
  await sql`
    delete from db_backups
    where id in (select id from db_backups order by id desc offset 20)
  `;
}

function keywordRows(rows: unknown): KeywordRow[] {
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  const out: KeywordRow[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const name = cleanName(String(rec.name ?? ""));
    const cat = cleanCat(String(rec.cat ?? ""));
    const side = String(rec.side ?? "");
    const userId = String(rec.user_id ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80);
    if (!name || !cat || !SIDES.has(side) || !userId || seen.has(name)) continue;
    if (rejectPortraitText("name", name)) continue;
    seen.add(name);
    out.push({ name, cat, side, user_id: userId, created_at: stamp(rec.created_at) || new Date().toISOString() });
  }
  return out;
}

function keepRows(rows: unknown): KeepRow[] {
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  const out: KeepRow[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const name = cleanName(String(rec.name ?? ""));
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({
      name,
      count: num(rec.count),
      minus: num(rec.minus),
      updated_at: stamp(rec.updated_at) || new Date().toISOString(),
    });
  }
  return out;
}

function usageRows(rows: unknown): UsageRow[] {
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  const out: UsageRow[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const scope = String(rec.scope ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);
    if (!scope || seen.has(scope)) continue;
    seen.add(scope);
    out.push({
      scope,
      draws: num(rec.draws),
      portraits: num(rec.portraits),
      updated_at: stamp(rec.updated_at) || new Date().toISOString(),
    });
  }
  return out;
}

export const backupDb = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    await requireOwner(context.userId);
    const sql = await getSql();
    const snap = await takeSnapshot(sql);
    await storeRevision(sql, context.userId, "手動", snap);
    return snap;
  });

export const listRevisions = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    await requireOwner(context.userId);
    const sql = await getSql();
    const rows = await sql<{ id: number; created_at: string; label: string; keywords: number }>`
      select id, created_at, label, jsonb_array_length(payload->'shared_keywords') as keywords
      from db_backups
      order by id desc
      limit 20
    `;
    return rows.map((row) => ({
      id: Number(row.id),
      created_at: stamp(row.created_at),
      label: row.label || "手動",
      keywords: Number(row.keywords ?? 0),
    }));
  });

export const restoreRevision = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id?: number }) => {
    const id = Number(input?.id);
    if (!Number.isInteger(id) || id < 1) throw new Error("世代がありません");
    return { id };
  })
  .handler(async ({ data, context }) => {
    await requireOwner(context.userId);
    const sql = await getSql();
    const found = await sql<{ payload: Snapshot | string }>`
      select payload from db_backups where id = ${data.id}
    `;
    const raw = found[0]?.payload;
    const payload = typeof raw === "string" ? (JSON.parse(raw) as Snapshot) : raw;
    if (!payload || typeof payload !== "object") return { ok: false as const, error: "その世代はありません" };
    const keywords = keywordRows(payload.shared_keywords);
    const keeps = keepRows(payload.keyword_keeps);
    const usage = usageRows(payload.usage_counters);
    await storeRevision(sql, context.userId, "戻す前", await takeSnapshot(sql));
    await sql`
      with
      del_kw as (delete from shared_keywords),
      ins_kw as (
        insert into shared_keywords (name, cat, side, user_id, created_at)
        select name, cat, side, user_id, created_at
        from jsonb_to_recordset(${JSON.stringify(keywords)}::jsonb)
          as x(name text, cat text, side text, user_id text, created_at timestamptz)
      ),
      del_keep as (delete from keyword_keeps),
      ins_keep as (
        insert into keyword_keeps (name, count, minus, updated_at)
        select name, count, minus, updated_at
        from jsonb_to_recordset(${JSON.stringify(keeps)}::jsonb)
          as x(name text, count integer, minus integer, updated_at timestamptz)
      ),
      del_usage as (delete from usage_counters),
      ins_usage as (
        insert into usage_counters (scope, draws, portraits, updated_at)
        select scope, draws, portraits, updated_at
        from jsonb_to_recordset(${JSON.stringify(usage)}::jsonb)
          as x(scope text, draws integer, portraits integer, updated_at timestamptz)
      )
      select 1 as ok
    `;
    return { ok: true as const };
  });

