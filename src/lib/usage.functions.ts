import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";

type Counts = { draws: number; portraits: number };
/** words はユーザーが追加して共用している語の数。数えられなければ null。 */
type Stats = { mine: Counts; all: Counts; words: number | null };

const recent = new Map<string, number[]>();

function cleanClient(value: string) {
  return value.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 64);
}

function allow(clientId: string) {
  const now = Date.now();
  const mine = (recent.get(clientId) ?? []).filter((t) => now - t < 60_000);
  if (mine.length >= 120) return false;
  mine.push(now);
  recent.set(clientId, mine);
  return true;
}

async function countWords() {
  try {
    const sql = await getSql();
    const rows = await sql<{ n: number }>`select count(*) as n from shared_keywords`;
    return Number(rows[0]?.n ?? 0);
  } catch {
    return null;
  }
}

async function readStats(clientId: string): Promise<Stats> {
  const sql = await getSql();
  const [rows, words] = await Promise.all([
    sql<{ scope: string; draws: number; portraits: number }>`
      select scope, draws, portraits from usage_counters
      where scope = ${clientId} or scope = 'all'
    `,
    countWords(),
  ]);
  const empty = { draws: 0, portraits: 0 };
  const stats: Stats = { mine: { ...empty }, all: { ...empty }, words };
  for (const row of rows) {
    const counts = { draws: Number(row.draws), portraits: Number(row.portraits) };
    if (row.scope === "all") stats.all = counts;
    else stats.mine = counts;
  }
  return stats;
}

async function bump(scope: string, field: "draws" | "portraits") {
  const sql = await getSql();
  if (field === "draws") {
    await sql`
      insert into usage_counters (scope, draws)
      values (${scope}, 1)
      on conflict (scope) do update
      set draws = usage_counters.draws + 1,
          updated_at = now()
    `;
    return;
  }
  await sql`
    insert into usage_counters (scope, portraits)
    values (${scope}, 1)
    on conflict (scope) do update
    set portraits = usage_counters.portraits + 1,
        updated_at = now()
  `;
}

export async function addPortraitUse(clientId: string) {
  const id = cleanClient(clientId);
  if (id.length >= 8) await bump(id, "portraits");
  await bump("all", "portraits");
}

export const usageStats = createServerFn({ method: "POST" })
  .validator((input: { clientId?: string }) => cleanClient(String(input?.clientId ?? "")))
  .handler(async ({ data }) => readStats(data.length >= 8 ? data : "anon"));

export const recordDraw = createServerFn({ method: "POST" })
  .validator((input: { clientId?: string }) => {
    const clientId = cleanClient(String(input?.clientId ?? ""));
    if (clientId.length < 8) throw new Error("端末が分かりません");
    return { clientId };
  })
  .handler(async ({ data }) => {
    if (allow(data.clientId)) {
      await bump(data.clientId, "draws");
      await bump("all", "draws");
    }
    return readStats(data.clientId);
  });
