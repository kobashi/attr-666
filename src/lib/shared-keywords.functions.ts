import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { rejectPortraitText } from "@/lib/portrait-guard";

const SIDES = new Set(["omote", "ura", "chaotic"]);
const recent = new Map<string, number[]>();

type SharedRow = { name: string; cat: string; side: string; mine: boolean };

function cleanName(value: string) {
  return value.replace(/[\u0000-\u001f、,]/g, "").trim().slice(0, 20);
}

function cleanCat(value: string) {
  return value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);
}

function isMine(value: unknown) {
  return value === true || value === "t" || value === "true" || value === 1;
}

function allow(userId: string) {
  const now = Date.now();
  const mine = (recent.get(userId) ?? []).filter((t) => now - t < 60_000);
  if (mine.length >= 30) return false;
  mine.push(now);
  recent.set(userId, mine);
  return true;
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

async function listFor(userId: string | null): Promise<SharedRow[]> {
  const sql = await getSql();
  const who = userId ?? "";
  const rows = await sql<{ name: string; cat: string; side: string; mine: unknown }>`
    select name, cat, side, (user_id = ${who}) as mine
    from shared_keywords
    order by created_at asc
    limit 500
  `;
  return rows
    .filter((row) => SIDES.has(row.side))
    .map((row) => ({
      name: row.name,
      cat: row.cat,
      side: row.side,
      mine: isMine(row.mine),
    }));
}

export const listSharedKeywords = createServerFn({ method: "GET" })
  .middleware([optionalUser])
  .handler(async ({ context }) => listFor(context.userId));

export const addSharedKeyword = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { name?: string; cat?: string; side?: string }) => {
    const name = cleanName(String(input?.name ?? ""));
    const cat = cleanCat(String(input?.cat ?? ""));
    const side = String(input?.side ?? "");
    if (!name || !cat || !SIDES.has(side)) throw new Error("キーワードがありません");
    return { name, cat, side };
  })
  .handler(async ({ data, context }) => {
    const blocked = rejectPortraitText("name", data.name);
    if (blocked) return { ok: false as const, error: blocked, rows: await listFor(context.userId) };
    if (!allow(context.userId)) {
      return { ok: false as const, error: "一度に追加しすぎです。少し待ってください。", rows: await listFor(context.userId) };
    }
    const sql = await getSql();
    const inserted = await sql<{ name: string }>`
      insert into shared_keywords (name, cat, side, user_id)
      values (${data.name}, ${data.cat}, ${data.side}, ${context.userId})
      on conflict (name) do nothing
      returning name
    `;
    const rows = await listFor(context.userId);
    if (!inserted.length) return { ok: false as const, error: "同じ語がすでに共用されています。", rows };
    return { ok: true as const, rows };
  });

export const removeSharedKeyword = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { name?: string }) => {
    const name = cleanName(String(input?.name ?? ""));
    if (!name) throw new Error("キーワードがありません");
    return { name };
  })
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const removed = await sql<{ name: string }>`
      delete from shared_keywords
      where name = ${data.name} and user_id = ${context.userId}
      returning name
    `;
    const rows = await listFor(context.userId);
    if (!removed.length) return { ok: false as const, error: "ほかの人が追加した語は消せません。", rows };
    return { ok: true as const, rows };
  });
