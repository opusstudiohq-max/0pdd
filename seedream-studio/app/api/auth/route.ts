import { NextResponse } from "next/server";
import { COOKIE, expectedToken, pinRequired, safeEqual } from "@/lib/auth";

export async function POST(req: Request) {
  if (!pinRequired()) return NextResponse.json({ ok: true });
  const { pin } = (await req.json().catch(() => ({}))) as { pin?: string };
  if (typeof pin !== "string" || !safeEqual(pin, process.env.APP_ACCESS_PIN!)) {
    await new Promise((r) => setTimeout(r, 600)); // slow brute force
    return NextResponse.json({ error: "رمز الدخول غير صحيح" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, expectedToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE);
  return res;
}
