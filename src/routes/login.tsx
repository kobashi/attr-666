import { createFileRoute } from "@tanstack/react-router";
import { GROK_PROVIDERS, authEnabled, signIn } from "@/lib/auth/client";
import "../game/attr-game.css";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  return (
    <main className="login">
      <h1>サインイン</h1>
      <p>入ると、引いた6枚からキャラの絵を1枚描けます。</p>
      {authEnabled ? (
        GROK_PROVIDERS.map((p) => (
          <button
            key={p.providerId}
            type="button"
            className="draw"
            onClick={() => signIn(p.providerId, { callbackURL: "/" })}
          >
            {p.label}で入る
          </button>
        ))
      ) : (
        <p>サインインはまだ使えません。</p>
      )}
    </main>
  );
}
