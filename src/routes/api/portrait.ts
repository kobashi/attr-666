import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth/server";
import { ensurePortrait } from "@/lib/portrait.functions";

export const Route = createFileRoute("/api/portrait")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const session = await auth.api.getSession({ headers: request.headers });
        const userId = session?.user?.id;
        if (!userId) return new Response(null, { status: 401 });
        const url = new URL(request.url).searchParams.get("src") ?? undefined;
        const saved = await ensurePortrait(userId, url);
        if (!saved) return new Response(null, { status: 404 });
        return new Response(Buffer.from(saved.bytes), {
          headers: {
            "Content-Type": saved.mime,
            "Cache-Control": "private, no-store",
          },
        });
      },
    },
  },
});
