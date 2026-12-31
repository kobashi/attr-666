import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { GROK_PROVIDERS, signIn } from "@/lib/auth/client";
import { SignInGate } from "@/lib/auth/gates";
import { backupDb, claimMaintainer, listRevisions, listUgc, maintainStatus, removeUgc, restoreRevision, updateUgc } from "@/lib/maintain.functions";
import "../game/attr-game.css";

export const Route = createFileRoute("/maintain")({ component: Maintain });

type Word = { name: string; cat: string; side: string; user_id: string; created_at: string };
type Counts = { keywords: number; keeps: number; portraits: number };
type Revision = { id: number; created_at: string; label: string; keywords: number };

const SIDE_LABEL: Record<string, string> = { omote: "表", ura: "裏", chaotic: "カオティック" };

function Maintain() {
  const [status, setStatus] = useState<"load" | "out" | "claim" | "in">("load");
  const [words, setWords] = useState<Word[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [picked, setPicked] = useState<Word | null>(null);
  const [name, setName] = useState("");
  const [cat, setCat] = useState("");
  const [side, setSide] = useState("omote");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadList() {
    const res = await listUgc();
    setWords(res.words);
    setCounts(res.counts);
    setRevisions(await listRevisions());
    setStatus("in");
  }

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const res = await maintainStatus();
        if (!live) return;
        if (res.owner) await loadList();
        else setStatus(res.empty ? "claim" : "out");
      } catch {
        if (live) setStatus("out");
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  function pick(word: Word) {
    setPicked(word);
    setName(word.name);
    setCat(word.cat);
    setSide(word.side);
    setNote("");
  }

  async function claim() {
    setBusy(true);
    setNote("");
    try {
      const res = await claimMaintainer();
      if (!res.ok) {
        setNote(res.error);
        setStatus("out");
        return;
      }
      await loadList();
    } catch {
      setNote("登録できませんでした");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!picked) return;
    setBusy(true);
    setNote("");
    try {
      const res = await updateUgc({ data: { from: picked.name, name, cat, side } });
      if (!res.ok) {
        setNote(res.error);
        return;
      }
      setPicked(null);
      await loadList();
      setNote("保存しました");
    } catch {
      setNote("保存できませんでした");
    } finally {
      setBusy(false);
    }
  }

  async function recall() {
    if (!picked) return;
    setBusy(true);
    setNote("");
    try {
      const res = await removeUgc({ data: { name: picked.name } });
      if (!res.ok) {
        setNote(res.error);
        return;
      }
      setPicked(null);
      await loadList();
      setNote("共用から外しました");
    } catch {
      setNote("外せませんでした");
    } finally {
      setBusy(false);
    }
  }

  async function backup() {
    setBusy(true);
    setNote("");
    try {
      const data = await backupDb();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `attr-666-backup-${data.at.slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setRevisions(await listRevisions());
      setNote("バックアップを残しました");
    } catch {
      setNote("バックアップを作れませんでした");
    } finally {
      setBusy(false);
    }
  }

  async function restore(id: number) {
    setBusy(true);
    setNote("");
    try {
      const res = await restoreRevision({ data: { id } });
      if (!res.ok) {
        setNote(res.error);
        return;
      }
      setPicked(null);
      await loadList();
      setNote("その世代に戻しました");
    } catch {
      setNote("戻せませんでした");
    } finally {
      setBusy(false);
    }
  }

  function when(iso: string) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  return (
    <main className="maintain">
      <p className="maintainBack">
        <Link to="/">戻る</Link>
      </p>
      <h1>データベース</h1>
      <SignInGate
        fallback={
          <div className="portraitGate">
            <p>サインインが必要です。</p>
            {GROK_PROVIDERS.map((provider) => (
              <button key={provider.providerId} type="button" className="ghost" onClick={() => signIn(provider.providerId, { callbackURL: "/maintain" })}>
                {provider.label}で入る
              </button>
            ))}
          </div>
        }
      >
        {status === "load" ? <p className="portraitNote">確認しています…</p> : null}
        {status === "claim" ? (
          <section className="stageBlock">
            <p className="stageText">まだ管理者がいません。このアカウントを管理者にします。</p>
            <button className="draw" type="button" disabled={busy} onClick={() => void claim()}>
              管理者として登録する
            </button>
          </section>
        ) : null}
        {status === "out" ? <p className="portraitNote">管理者だけが使えます。</p> : null}
        {status === "in" ? (
          <>
            <p className="portraitNote">
              共用 {counts?.keywords ?? 0}語　確定 {counts?.keeps ?? 0}　絵 {counts?.portraits ?? 0}
            </p>
            <p className="portraitNote">世代は20件まで。戻せるのは共用の言葉、確定回数、利用回数です。</p>
            <button className="ghost" type="button" disabled={busy} onClick={() => void backup()}>
              世代を残して保存
            </button>
            <ul className="ugcList">
              {revisions.map((rev) => (
                <li key={rev.id}>
                  <button type="button" disabled={busy} onClick={() => void restore(rev.id)}>
                    <b>
                      {when(rev.created_at)}　{rev.label}
                    </b>
                    <span>共用 {rev.keywords}語。押すとこの時点に戻す</span>
                  </button>
                </li>
              ))}
            </ul>
            {picked ? (
              <section className="stageBlock">
                <label className="styleField">
                  <span>言葉</span>
                  <input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
                </label>
                <label className="styleField">
                  <span>カテゴリ</span>
                  <input value={cat} maxLength={40} onChange={(e) => setCat(e.target.value)} />
                </label>
                <div className="stylePresets" role="group" aria-label="デッキ">
                  {(["omote", "ura", "chaotic"] as const).map((id) => (
                    <button key={id} type="button" className="ghost" aria-pressed={side === id} onClick={() => setSide(id)}>
                      {SIDE_LABEL[id]}
                    </button>
                  ))}
                </div>
                <div className="portraitActions">
                  <button className="draw" type="button" disabled={busy} onClick={() => void save()}>
                    保存する
                  </button>
                  <button className="ghost" type="button" disabled={busy} onClick={() => void recall()}>
                    回収する
                  </button>
                </div>
              </section>
            ) : null}
            <ul className="ugcList">
              {words.map((word) => (
                <li key={word.name}>
                  <button type="button" className={picked?.name === word.name ? "on" : ""} onClick={() => pick(word)}>
                    <b>{word.name}</b>
                    <span>
                      {SIDE_LABEL[word.side] ?? word.side}　{word.cat}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {words.length === 0 ? <p className="portraitNote">共用の言葉はありません。</p> : null}
          </>
        ) : null}
        {note ? <p className="portraitNote">{note}</p> : null}
      </SignInGate>
    </main>
  );
}
