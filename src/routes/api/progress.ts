import { createFileRoute } from "@tanstack/react-router";
import { parseJob, runCharacterText, runDraw, runExtra, runFace, runPose, runReference, runSceneNote, type JobNote } from "@/lib/portrait.functions";

function stream(work: (note: JobNote) => Promise<unknown>) {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      controller.enqueue(encoder.encode(`: ${" ".repeat(2048)}\n\n`));
      try {
        const result = await work((label, weight) => {
          send("progress", { label, level: Math.min(0.96, Math.max(0.06, weight)) });
        });
        send("done", result);
      } catch (error) {
        const message = error instanceof Error && error.message ? error.message : "作業が失敗しました";
        send("done", { ok: false, error: message });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

export const Route = createFileRoute("/api/progress")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
          const { requireUserId } = await import("@/lib/auth/verify.server");
          assertSameSiteRequest();
          const header = request.headers.get("authorization") ?? "";
          const bearer = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : undefined;
          const userId = await requireUserId(bearer);
          const input = (await request.json()) as Record<string, unknown>;
          const job = parseJob(input.kind, input);
          return stream((note) => {
            if (job.kind === "brief") return runCharacterText(userId, job.data, note);
            if (job.kind === "scene") return runSceneNote(userId, job.data, note);
            if (job.kind === "pose") return runPose(userId, job.data, note);
            if (job.kind === "face") return runFace(userId, job.data, note);
            if (job.kind === "extra") return runExtra(userId, job.data, note);
            if (job.kind === "reference") return runReference(userId, job.data, note);
            return runDraw(userId, job.data, note);
          });
        } catch (error) {
          const { CrossSiteRequestError } = await import("@/lib/auth/isolation.server");
          const { UnauthorizedError } = await import("@/lib/auth/verify.server");
          const status = error instanceof UnauthorizedError ? 401 : error instanceof CrossSiteRequestError ? 403 : 400;
          const message = error instanceof Error && error.message ? error.message : "受け付けられませんでした";
          return Response.json({ ok: false, error: message }, { status });
        }
      },
    },
  },
});
