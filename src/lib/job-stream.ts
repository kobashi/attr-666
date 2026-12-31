import { getBearerToken } from "@/lib/auth/client";

export type JobPulse = { level: number; label: string };

export async function streamJob<T extends { ok?: boolean; error?: string }>(
  kind: string,
  data: Record<string, unknown>,
  onPulse: (pulse: JobPulse) => void,
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };
  const token = getBearerToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch("/api/progress", {
    method: "POST",
    headers,
    credentials: "same-origin",
    body: JSON.stringify({ kind, ...data }),
  });
  if (!res.ok || !res.body) {
    let message = "進行を受け取れませんでした";
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      /* 本文がJSONでない */
    }
    throw new Error(message);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let result: unknown = null;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    pending += decoder.decode(chunk.value, { stream: true });
    const blocks = pending.split("\n\n");
    pending = blocks.pop() ?? "";
    for (const block of blocks) {
      if (!block.trim() || block.startsWith(":")) continue;
      let event = "message";
      const dataLines: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) continue;
      const payload = JSON.parse(dataLines.join("\n")) as JobPulse & { ok?: boolean };
      if (event === "progress" && typeof payload.level === "number") onPulse(payload);
      if (event === "done") result = payload;
    }
  }
  if (!result || typeof result !== "object") throw new Error("結果が返りませんでした");
  return result as T;
}
