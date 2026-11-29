import { generateImage } from "ai";
import { cookies } from "next/headers";
import { COOKIE, isAuthorized } from "@/lib/auth";

export const runtime = "nodejs";
export const maxDuration = 300;

const MODEL = "bytedance/seedream-5.5";
const RATIOS: Record<string, [number, number]> = { "1:1": [1, 1], "16:9": [16, 9], "9:16": [9, 16], "4:3": [4, 3] };
const AREA = { "1K": 1024 * 1024, "2K": 2048 * 2048 } as const;

function sizeFor(aspect: string, res: "1K" | "2K"): `${number}x${number}` {
  const [rw, rh] = RATIOS[aspect] ?? [1, 1];
  const k = Math.sqrt(AREA[res] / (rw * rh));
  const r16 = (n: number) => Math.round(n / 16) * 16;
  return `${r16(rw * k)}x${r16(rh * k)}`;
}

function dataUrlToBytes(d: string): Uint8Array {
  const m = /^data:([^;]+);base64,(.+)$/.exec(d);
  if (!m) throw new Error("صيغة صورة غير صالحة");
  return new Uint8Array(Buffer.from(m[2], "base64"));
}

function arabicError(e: unknown): { message: string; status: number } {
  const msg = e instanceof Error ? e.message : String(e);
  const status = (e as { statusCode?: number })?.statusCode;
  if (/api key|unauthenticated|401|AI_GATEWAY_API_KEY/i.test(msg) || status === 401)
    return { message: "مفتاح AI Gateway غير مضبوط أو غير صالح. تحقق من AI_GATEWAY_API_KEY.", status: 401 };
  if (status === 429 || /rate limit/i.test(msg)) return { message: "تم تجاوز حد الطلبات، حاول بعد قليل.", status: 429 };
  if (/credit|balance|payment|402/i.test(msg) || status === 402)
    return { message: "رصيد AI Gateway غير كافٍ. أضف رصيدًا من لوحة Vercel.", status: 402 };
  if (/safety|policy|moderation|sensitive|blocked/i.test(msg))
    return { message: "تم رفض الطلب بواسطة فلاتر المحتوى. جرّب وصفًا مختلفًا.", status: 422 };
  return { message: `فشل التوليد: ${msg}`, status: 500 };
}

export async function POST(req: Request) {
  const jar = await cookies();
  if (!isAuthorized(jar.get(COOKIE)?.value)) return Response.json({ error: "غير مصرح" }, { status: 401 });

  let body: { prompt?: string; images?: string[]; settings?: { resolution?: "1K" | "2K"; aspect?: string; transparent?: boolean } };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const prompt = (body.prompt ?? "").trim();
  const images = (body.images ?? []).slice(0, 10);
  if (!prompt && images.length === 0) return Response.json({ error: "اكتب وصفًا أو أرفق صورة." }, { status: 400 });

  const s = body.settings ?? {};
  let text = prompt || "حسّن هذه الصورة";
  if (s.transparent)
    text += ". Isolated subject on a plain, uniform, pure white background with no shadows or gradients, clean edges suitable for background removal (transparent PNG cutout style).";

  try {
    const result = await generateImage({
      model: MODEL,
      prompt: images.length ? { text, images: images.map(dataUrlToBytes) } : text,
      size: sizeFor(s.aspect ?? "1:1", s.resolution === "2K" ? "2K" : "1K"),
      maxRetries: 1,
    });
    return Response.json({
      images: result.images.map((i) => `data:${i.mediaType || "image/png"};base64,${i.base64}`),
    });
  } catch (e) {
    console.error("generate error", e);
    const { message, status } = arabicError(e);
    return Response.json({ error: message }, { status });
  }
}
