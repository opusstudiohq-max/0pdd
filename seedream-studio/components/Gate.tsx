"use client";
import { useState } from "react";
import { Lock, Sparkles } from "lucide-react";

export default function Gate() {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    if (r.ok) location.reload();
    else {
      setErr((await r.json().catch(() => ({}))).error ?? "حدث خطأ");
      setBusy(false);
    }
  }

  return (
    <main className="min-h-dvh grid place-items-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-[#1e1f20] p-8 text-center fade-up">
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-[#2d2f31]">
          <Lock className="size-6 text-[#a8c7fa]" />
        </div>
        <h1 className="text-2xl font-medium mb-1"><span className="gradient-text">Seedream Studio</span></h1>
        <p className="text-sm text-[#9aa0a6] mb-6">أدخل رمز الدخول للمتابعة</p>
        <input
          type="password"
          inputMode="numeric"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          dir="ltr"
          className="w-full rounded-full bg-[#131314] border border-[#3c3f43] px-5 py-3 text-center tracking-[0.4em] outline-none focus:border-[#a8c7fa]"
          placeholder="••••"
        />
        {err && <p className="mt-3 text-sm text-red-400">{err}</p>}
        <button
          disabled={busy || !pin}
          className="mt-5 w-full rounded-full bg-[#a8c7fa] text-[#062e6f] py-3 font-medium disabled:opacity-40 flex items-center justify-center gap-2"
        >
          <Sparkles className="size-4" /> دخول
        </button>
      </form>
    </main>
  );
}
