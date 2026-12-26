import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";

type Row = { name: string; count: number; minus: number };

const recent = new Map<string, number[]>();

function cleanName(value: string) {
  return value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 20);
}

function cleanClient(value: string) {
  return value.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 64);
}

const recentMinus = new Map<string, number[]>();
const recentBulk = new Map<string, number[]>();

function allowKind(bucket: Map<string, number[]>, clientId: string) {
  const now = Date.now();
  const mine = (bucket.get(clientId) ?? []).filter((t) => now - t < 60_000);
  if (mine.length >= 30) return false;
  mine.push(now);
  bucket.set(clientId, mine);
  return true;
}

function allow(clientId: string) {
  return allowKind(recent, clientId);
}

async function ranking(): Promise<Row[]> {
  const sql = await getSql();
  const rows = await sql<{ name: string; count: number; minus: number }>`
    select name, count, minus from keyword_keeps
    where count > 0 or minus > 0
    order by count desc, minus desc, name asc
    limit 300
  `;
  return rows.map((row) => ({
    name: row.name,
    count: Number(row.count),
    minus: Number(row.minus),
  }));
}

export const listKeeps = createServerFn({ method: "GET" }).handler(async () => ranking());

export const recordKeep = createServerFn({ method: "POST" })
  .validator((input: { name?: string; clientId?: string }) => {
    const name = cleanName(String(input?.name ?? ""));
    const clientId = cleanClient(String(input?.clientId ?? ""));
    if (!name || clientId.length < 8) throw new Error("キーワードがありません");
    return { name, clientId };
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    if (!allow(data.clientId)) return { ok: false as const, rows: await ranking() };
    await sql`
      with first_keep as (
        insert into keyword_keep_once (client_id, name)
        values (${data.clientId}, ${data.name})
        on conflict (client_id, name) do nothing
        returning name
      )
      insert into keyword_keeps (name, count)
      select name, 1 from first_keep
      on conflict (name) do update
      set count = keyword_keeps.count + 1,
          updated_at = now()
    `;
    return { ok: true as const, rows: await ranking() };
  });

export const confirmKeeps = createServerFn({ method: "POST" })
  .validator((input: { names?: string[]; clientId?: string }) => {
    const clientId = cleanClient(String(input?.clientId ?? ""));
    const names = [...new Set((input?.names ?? []).map((name) => cleanName(String(name))).filter(Boolean))].slice(0, 6);
    if (!names.length || clientId.length < 8) throw new Error("キーワードがありません");
    return { names, clientId };
  })
  .handler(async ({ data }) => {
    if (!allow(data.clientId)) return { ok: false as const, rows: await ranking() };
    const sql = await getSql();
    await sql.query(
      `with incoming as (select unnest($1::text[]) as name),
       first_keep as (
         insert into keyword_keep_once (client_id, name)
         select $2, name from incoming
         on conflict (client_id, name) do nothing
         returning name
       )
       insert into keyword_keeps (name, count)
       select name, 1 from first_keep
       on conflict (name) do update
       set count = keyword_keeps.count + 1,
           updated_at = now()`,
      [data.names, data.clientId],
    );
    return { ok: true as const, rows: await ranking() };
  });

export const cancelKeep = createServerFn({ method: "POST" })
  .validator((input: { name?: string; clientId?: string }) => {
    const name = cleanName(String(input?.name ?? ""));
    const clientId = cleanClient(String(input?.clientId ?? ""));
    if (!name || clientId.length < 8) throw new Error("キーワードがありません");
    return { name, clientId };
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    await sql`
      with removed as (
        delete from keyword_keep_once
        where client_id = ${data.clientId} and name = ${data.name}
        returning name
      )
      update keyword_keeps
      set count = greatest(keyword_keeps.count - 1, 0),
          updated_at = now()
      from removed
      where keyword_keeps.name = removed.name
    `;
    return { ok: true as const, rows: await ranking() };
  });

export const recordMinus = createServerFn({ method: "POST" })
  .validator((input: { name?: string; clientId?: string }) => {
    const name = cleanName(String(input?.name ?? ""));
    const clientId = cleanClient(String(input?.clientId ?? ""));
    if (!name || clientId.length < 8) throw new Error("キーワードがありません");
    return { name, clientId };
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    if (!allowKind(recentMinus, data.clientId)) return { ok: false as const, rows: await ranking() };
    await sql`
      with first_minus as (
        insert into keyword_minus_once (client_id, name)
        values (${data.clientId}, ${data.name})
        on conflict (client_id, name) do nothing
        returning name
      )
      insert into keyword_keeps (name, count, minus)
      select name, 0, 1 from first_minus
      on conflict (name) do update
      set minus = keyword_keeps.minus + 1,
          updated_at = now()
    `;
    return { ok: true as const, rows: await ranking() };
  });

export const cancelMinus = createServerFn({ method: "POST" })
  .validator((input: { name?: string; clientId?: string }) => {
    const name = cleanName(String(input?.name ?? ""));
    const clientId = cleanClient(String(input?.clientId ?? ""));
    if (!name || clientId.length < 8) throw new Error("キーワードがありません");
    return { name, clientId };
  })
  .handler(async ({ data }) => {
    const sql = await getSql();
    await sql`
      with removed as (
        delete from keyword_minus_once
        where client_id = ${data.clientId} and name = ${data.name}
        returning name
      )
      update keyword_keeps
      set minus = greatest(keyword_keeps.minus - 1, 0),
          updated_at = now()
      from removed
      where keyword_keeps.name = removed.name
    `;
    return { ok: true as const, rows: await ranking() };
  });

function allowBulk(clientId: string) {
  const now = Date.now();
  const mine = (recentBulk.get(clientId) ?? []).filter((t) => now - t < 60_000);
  if (mine.length >= 4) return false;
  mine.push(now);
  recentBulk.set(clientId, mine);
  return true;
}

export const setTermsOff = createServerFn({ method: "POST" })
  .validator((input: { names?: string[]; clientId?: string; off?: boolean }) => {
    const clientId = cleanClient(String(input?.clientId ?? ""));
    const names = [...new Set((input?.names ?? []).map((name) => cleanName(String(name))).filter(Boolean))].slice(0, 200);
    if (!names.length || clientId.length < 8) throw new Error("キーワードがありません");
    return { names, clientId, off: input?.off !== false };
  })
  .handler(async ({ data }) => {
    if (!allowBulk(data.clientId)) return { ok: false as const, rows: await ranking() };
    const sql = await getSql();
    if (data.off) {
      await sql.query(
        `with incoming as (select unnest($1::text[]) as name),
         first_minus as (
           insert into keyword_minus_once (client_id, name)
           select $2, name from incoming
           on conflict (client_id, name) do nothing
           returning name
         )
         insert into keyword_keeps (name, count, minus)
         select name, 0, 1 from first_minus
         on conflict (name) do update
         set minus = keyword_keeps.minus + 1,
             updated_at = now()`,
        [data.names, data.clientId],
      );
    } else {
      await sql.query(
        `with removed as (
           delete from keyword_minus_once
           where client_id = $2 and name = any($1::text[])
           returning name
         )
         update keyword_keeps
         set minus = greatest(keyword_keeps.minus - 1, 0),
             updated_at = now()
         from removed
         where keyword_keeps.name = removed.name`,
        [data.names, data.clientId],
      );
    }
    return { ok: true as const, rows: await ranking() };
  });
