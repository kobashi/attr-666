import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import "../game/attr-game.css";

export const Route = createFileRoute("/post")({ component: Post });

function Post() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("画像を受け取っています…");

  useEffect(() => {
    let got = false;
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { source?: string; bytes?: ArrayBuffer; text?: string } | null;
      if (!data || data.source !== "attr-post" || !(data.bytes instanceof ArrayBuffer)) return;
      got = true;
      window.clearInterval(ping);
      const next = new File([data.bytes], "attr-character.jpg", { type: "image/jpeg" });
      setFile(next);
      setText(typeof data.text === "string" ? data.text : "");
      setPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(next);
      });
      setNote("");
    }
    window.addEventListener("message", onMessage);
    const ping = window.setInterval(() => {
      if (got) return;
      window.opener?.postMessage({ source: "attr-post-ready" }, window.location.origin);
    }, 200);
    const wait = window.setTimeout(() => {
      if (!got) setNote("画像が届きませんでした。元の画面からもう一度開いてください。");
    }, 6000);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(ping);
      window.clearTimeout(wait);
    };
  }, []);

  async function onShare() {
    if (!file || typeof navigator.share !== "function") {
      setNote("このブラウザでは画像を添付できません。");
      return;
    }
    const payload = { files: [file], text };
    try {
      await navigator.share(payload);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      try {
        await navigator.share({ files: [file] });
      } catch (e2) {
        if (e2 instanceof DOMException && e2.name === "AbortError") return;
        setNote("共有シートを開けませんでした。");
      }
    }
  }

  return (
    <main>
      <h1>Xに添付</h1>
      {preview ? <img src={preview} alt="投稿するJPEG" /> : null}
      {text ? <p className="portraitNote">{text}</p> : null}
      <button className="draw" type="button" disabled={!file} onClick={() => void onShare()}>
        JPEGをXに添付
      </button>
      <p className="portraitNote">{note || "共有シートでXを選ぶと、このJPEGが添付されます。"}</p>
    </main>
  );
}
