"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Plus, Menu, Trash2, Sparkles, ImagePlus, X, SlidersHorizontal, ArrowUp, Download, Pencil, Maximize2, LogOut, Loader2,
} from "lucide-react";
import { DEFAULT_SETTINGS, type Message, type Session, type Settings } from "@/lib/types";
import { compressToBudget, downloadDataUrl } from "@/lib/image-utils";
import { deleteSession, loadSessions, saveSession } from "@/lib/storage";

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const newSession = (): Session => ({ id: uid(), title: "محادثة جديدة", updatedAt: Date.now(), messages: [] });
const MAX_IMAGES = 10;

export default function Studio() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [sidebar, setSidebar] = useState(false);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const active = sessions.find((s) => s.id === activeId);

  useEffect(() => {
    loadSessions().then((list) => {
      if (list.length) { setSessions(list); setActiveId(list[0].id); }
      else { const s = newSession(); setSessions([s]); setActiveId(s.id); }
    });
    try {
      const st = localStorage.getItem("studio_settings");
      if (st) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(st) });
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem("studio_settings", JSON.stringify(settings)); } catch {}
  }, [settings]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [active?.messages.length]);

  useEffect(() => {
    const t = taRef.current;
    if (t) { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 200) + "px"; }
  }, [input]);

  const update = useCallback((id: string, fn: (s: Session) => Session, persist = true) => {
    setSessions((prev) => prev.map((s) => {
      if (s.id !== id) return s;
      const n = fn(s);
      if (persist) saveSession(n);
      return n;
    }));
  }, []);

  function flash(msg: string) { setNotice(msg); setTimeout(() => setNotice(""), 3500); }

  async function addFiles(files: FileList | File[]) {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    const room = MAX_IMAGES - attachments.length;
    if (list.length > room) flash(`الحد الأقصى ${MAX_IMAGES} صور`);
    const take = list.slice(0, Math.max(0, room));
    if (!take.length) return;
    try {
      const out = await compressToBudget(take, 1.2 * 1024 * 1024 * take.length);
      setAttachments((a) => [...a, ...out].slice(0, MAX_IMAGES));
    } catch (e) { flash((e as Error).message); }
  }

  async function send() {
    if (busy || !active || (!input.trim() && !attachments.length)) return;
    const sid = active.id;
    const text = input.trim();
    const refs = attachments;
    const userMsg: Message = { id: uid(), role: "user", text, images: refs };
    const pendingMsg: Message = { id: uid(), role: "assistant", images: [], pending: true };
    setInput(""); setAttachments([]); setBusy(true); setShowSettings(false);
    update(sid, (s) => ({
      ...s,
      title: s.messages.length === 0 ? (text.slice(0, 40) || "تعديل صورة") : s.title,
      updatedAt: Date.now(),
      messages: [...s.messages, userMsg, pendingMsg],
    }), false);

    try {
      const body = await compressToBudget(refs); // final budget guard (<~3.4MB)
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: text, images: body, settings }),
      });
      if (res.status === 401 && (await res.clone().json().catch(() => ({}))).error === "غير مصرح") { location.reload(); return; }
      const raw = await res.text();
      let data: { images?: string[]; error?: string } = {};
      try { data = JSON.parse(raw); } catch { data = { error: res.status === 413 ? "حجم الطلب كبير جدًا (413). قلّل عدد الصور." : `خطأ من الخادم (${res.status})` }; }
      update(sid, (s) => ({
        ...s,
        updatedAt: Date.now(),
        messages: s.messages.map((m) => m.id === pendingMsg.id
          ? { ...m, pending: false, images: res.ok ? data.images ?? [] : [], error: res.ok ? undefined : data.error ?? "فشل غير معروف" }
          : m),
      }));
    } catch (e) {
      update(sid, (s) => ({
        ...s,
        messages: s.messages.map((m) => m.id === pendingMsg.id ? { ...m, pending: false, error: (e as Error).message || "تعذّر الاتصال بالخادم" } : m),
      }));
    } finally { setBusy(false); }
  }

  function newChat() {
    if (active && active.messages.length === 0) { setSidebar(false); return; }
    const s = newSession();
    setSessions((p) => [s, ...p]); setActiveId(s.id); setSidebar(false); setAttachments([]); setInput("");
  }

  async function removeSession(id: string) {
    await deleteSession(id);
    setSessions((p) => {
      const rest = p.filter((s) => s.id !== id);
      if (!rest.length) { const s = newSession(); setActiveId(s.id); return [s]; }
      if (id === activeId) setActiveId(rest[0].id);
      return rest;
    });
  }

  async function editThis(img: string) {
    if (attachments.length >= MAX_IMAGES) return flash(`الحد الأقصى ${MAX_IMAGES} صور`);
    try {
      const [c] = await compressToBudget([img], 1.5 * 1024 * 1024);
      setAttachments((a) => [...a, c]);
      taRef.current?.focus();
    } catch (e) { flash((e as Error).message); }
  }

  async function logout() { await fetch("/api/auth", { method: "DELETE" }); location.reload(); }

  const opt = (active: boolean) =>
    `rounded-full px-4 py-1.5 text-sm border transition ${active ? "bg-[#d3e3fd] text-[#041e49] border-transparent" : "border-[#3c3f43] hover:bg-[#2d2f31]"}`;

  return (
    <div className="flex h-dvh overflow-hidden">
      {sidebar && <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setSidebar(false)} />}
      <aside className={`fixed md:static z-40 inset-y-0 right-0 w-72 bg-[#1e1f20] p-3 flex flex-col transition-transform ${sidebar ? "translate-x-0" : "translate-x-full md:translate-x-0"}`}>
        <div className="flex items-center justify-between mb-4 px-1">
          <button onClick={() => setSidebar(false)} className="md:hidden p-2 rounded-full hover:bg-[#2d2f31]"><X className="size-5" /></button>
          <span className="font-medium gradient-text text-lg">Seedream Studio</span>
        </div>
        <button onClick={newChat} className="flex items-center gap-2 rounded-full bg-[#2d2f31] hover:bg-[#37393b] px-4 py-3 text-sm mb-4">
          <Plus className="size-4" /> محادثة جديدة
        </button>
        <div className="text-xs text-[#9aa0a6] px-3 mb-2">الأخيرة</div>
        <nav className="flex-1 overflow-y-auto space-y-0.5">
          {sessions.map((s) => (
            <div key={s.id} className={`group flex items-center rounded-full pr-4 pl-2 ${s.id === activeId ? "bg-[#0842a0]/40" : "hover:bg-[#2d2f31]"}`}>
              <button className="flex-1 text-right truncate py-2.5 text-sm" onClick={() => { setActiveId(s.id); setSidebar(false); }}>{s.title}</button>
              <button onClick={() => removeSession(s.id)} aria-label="حذف" className="p-2 rounded-full opacity-0 group-hover:opacity-100 hover:bg-[#3c3f43]"><Trash2 className="size-4" /></button>
            </div>
          ))}
        </nav>
        <button onClick={logout} className="flex items-center gap-2 text-xs text-[#9aa0a6] hover:text-white px-3 py-2"><LogOut className="size-3.5" /> تسجيل الخروج</button>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 relative"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
        <header className="flex items-center gap-2 px-3 py-3 md:hidden">
          <button onClick={() => setSidebar(true)} className="p-2 rounded-full hover:bg-[#2d2f31]"><Menu className="size-5" /></button>
          <span className="gradient-text font-medium">Seedream Studio</span>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-3xl px-4 py-6 space-y-8">
            {active && active.messages.length === 0 && (
              <div className="pt-[14vh] text-right fade-up">
                <h1 className="text-4xl md:text-5xl font-medium leading-tight"><span className="gradient-text">مرحبًا،</span></h1>
                <h2 className="text-3xl md:text-4xl font-medium text-[#5f6368] mt-1">ماذا تريد أن نصمّم اليوم؟</h2>
                <div className="mt-8 flex flex-wrap gap-2">
                  {["بورتريه سينمائي لرائد فضاء في صحراء ذهبية", "شعار بسيط لمقهى باللون البني", "مدينة مستقبلية عند الغروب بأسلوب سايبربانك"].map((p) => (
                    <button key={p} onClick={() => setInput(p)} className="rounded-2xl bg-[#1e1f20] hover:bg-[#2d2f31] px-4 py-3 text-sm text-right max-w-[16rem]">{p}</button>
                  ))}
                </div>
              </div>
            )}

            {active?.messages.map((m) => m.role === "user" ? (
              <div key={m.id} className="flex flex-col items-start gap-2 fade-up">
                {m.images.length > 0 && (
                  <div className="flex flex-wrap gap-2 justify-start max-w-[85%]">
                    {m.images.map((src, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={i} src={src} alt="" onClick={() => setLightbox(src)} className="size-24 rounded-2xl object-cover cursor-zoom-in" />
                    ))}
                  </div>
                )}
                {m.text && <div className="bg-[#282a2c] rounded-3xl px-5 py-3 max-w-[85%] whitespace-pre-wrap leading-7">{m.text}</div>}
              </div>
            ) : (
              <div key={m.id} className="flex gap-3 fade-up">
                <div className="mt-1 shrink-0"><Sparkles className={`size-6 text-[#a8c7fa] ${m.pending ? "animate-pulse" : ""}`} /></div>
                <div className="flex-1 min-w-0">
                  {m.pending && (
                    <div>
                      <div className="shimmer rounded-3xl w-full max-w-md" style={{ aspectRatio: settings.aspect.replace(":", "/") }} />
                      <p className="text-sm text-[#9aa0a6] mt-3 flex items-center gap-2"><Loader2 className="size-4 animate-spin" /> جارٍ إنشاء الصورة…</p>
                    </div>
                  )}
                  {m.error && <div className="rounded-2xl bg-red-950/40 border border-red-900/60 text-red-200 px-4 py-3 text-sm leading-6">{m.error}</div>}
                  {m.images.map((src, i) => (
                    <div key={i} className="mb-4">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="صورة مولّدة" onClick={() => setLightbox(src)} className="rounded-3xl max-h-[70vh] w-auto max-w-full cursor-zoom-in bg-[#1e1f20]" />
                      <div className="flex flex-wrap gap-2 mt-3">
                        <button onClick={() => editThis(src)} className="flex items-center gap-1.5 rounded-full border border-[#3c3f43] hover:bg-[#2d2f31] px-4 py-2 text-sm"><Pencil className="size-4" /> تعديل على هذه الصورة</button>
                        <button onClick={() => downloadDataUrl(src, `seedream-${Date.now()}.${src.startsWith("data:image/jpeg") ? "jpg" : src.startsWith("data:image/webp") ? "webp" : "png"}`)} className="flex items-center gap-1.5 rounded-full border border-[#3c3f43] hover:bg-[#2d2f31] px-4 py-2 text-sm"><Download className="size-4" /> تحميل بالجودة الأصلية</button>
                        <button onClick={() => setLightbox(src)} className="flex items-center gap-1.5 rounded-full border border-[#3c3f43] hover:bg-[#2d2f31] px-4 py-2 text-sm"><Maximize2 className="size-4" /> عرض بالحجم الكامل</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
        </div>

        <div className="px-3 pb-4 pt-2">
          <div className="mx-auto max-w-3xl relative">
            {notice && <div className="absolute -top-12 right-0 rounded-full bg-[#37393b] px-4 py-2 text-sm fade-up">{notice}</div>}
            {showSettings && (
              <div className="absolute bottom-full mb-3 right-0 w-full max-w-sm rounded-3xl bg-[#1e1f20] border border-[#3c3f43] p-5 shadow-2xl fade-up z-20 space-y-4">
                <div>
                  <div className="text-xs text-[#9aa0a6] mb-2">الدقة</div>
                  <div className="flex gap-2">{(["1K", "2K"] as const).map((r) => <button key={r} className={opt(settings.resolution === r)} onClick={() => setSettings({ ...settings, resolution: r })}>{r}</button>)}</div>
                </div>
                <div>
                  <div className="text-xs text-[#9aa0a6] mb-2">أبعاد الصورة</div>
                  <div className="flex flex-wrap gap-2">{(["1:1", "16:9", "9:16", "4:3"] as const).map((a) => <button key={a} dir="ltr" className={opt(settings.aspect === a)} onClick={() => setSettings({ ...settings, aspect: a })}>{a}</button>)}</div>
                </div>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-sm">خلفية شفافة (RGBA)</span>
                  <input type="checkbox" className="size-5 accent-[#a8c7fa]" checked={settings.transparent} onChange={(e) => setSettings({ ...settings, transparent: e.target.checked })} />
                </label>
                {settings.transparent && <p className="text-xs text-[#9aa0a6] leading-5">النموذج يُنتج خلفية بيضاء نقية قابلة للإزالة؛ لا يدعم قناة ألفا أصلية.</p>}
              </div>
            )}

            <div className="rounded-[2rem] bg-[#1e1f20] focus-within:bg-[#222426] p-3 transition">
              {attachments.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-3 px-1">
                  {attachments.map((src, i) => (
                    <div key={i} className="relative shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="" className="size-16 rounded-xl object-cover" />
                      <button onClick={() => setAttachments((a) => a.filter((_, j) => j !== i))} aria-label="إزالة" className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-[#37393b] hover:bg-[#4a4d50]"><X className="size-3" /></button>
                    </div>
                  ))}
                </div>
              )}
              <textarea
                ref={taRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
                onPaste={(e) => { const f = Array.from(e.clipboardData.files); if (f.length) { e.preventDefault(); addFiles(f); } }}
                placeholder={attachments.length ? "صف التعديل المطلوب…" : "اكتب وصف الصورة أو ارفع صورًا مرجعية"}
                className="w-full resize-none bg-transparent outline-none px-3 py-2 leading-7 placeholder:text-[#9aa0a6]"
              />
              <div className="flex items-center justify-between mt-1">
                <div className="flex items-center gap-1">
                  <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
                  <button onClick={() => fileRef.current?.click()} aria-label="رفع صور" className="p-2.5 rounded-full hover:bg-[#37393b]"><ImagePlus className="size-5" /></button>
                  <button onClick={() => setShowSettings((v) => !v)} className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-sm hover:bg-[#37393b] ${showSettings ? "bg-[#37393b]" : ""}`}>
                    <SlidersHorizontal className="size-4" /> <span dir="ltr">{settings.resolution} · {settings.aspect}</span>{settings.transparent && " · شفاف"}
                  </button>
                </div>
                <button onClick={send} disabled={busy || (!input.trim() && !attachments.length)} aria-label="إرسال" className="grid size-10 place-items-center rounded-full bg-[#a8c7fa] text-[#062e6f] disabled:bg-[#37393b] disabled:text-[#6b6e72] transition">
                  {busy ? <Loader2 className="size-5 animate-spin" /> : <ArrowUp className="size-5" />}
                </button>
              </div>
            </div>
            <p className="text-center text-[11px] text-[#6b6e72] mt-2">Seedream 5.5 عبر Vercel AI Gateway — قد تُخطئ النماذج، راجع النتائج.</p>
          </div>
        </div>
      </main>

      {lightbox && (
        <div className="fixed inset-0 z-50 bg-black/90 grid place-items-center p-4 fade-up" onClick={() => setLightbox(null)}>
          <button className="absolute top-4 left-4 p-2 rounded-full bg-white/10 hover:bg-white/20" aria-label="إغلاق"><X className="size-6" /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox} alt="" className="max-h-full max-w-full object-contain rounded-xl" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
