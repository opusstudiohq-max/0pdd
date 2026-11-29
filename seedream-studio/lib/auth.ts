import { createHash, timingSafeEqual } from "node:crypto";

export const COOKIE = "studio_auth";

export function pinRequired(): boolean {
  return !!process.env.APP_ACCESS_PIN;
}

/** Cookie value is a hash of the PIN, so changing the PIN invalidates sessions. */
export function expectedToken(): string {
  return createHash("sha256").update(`seedream-studio:${process.env.APP_ACCESS_PIN ?? ""}`).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function isAuthorized(cookieValue: string | undefined): boolean {
  if (!pinRequired()) return true;
  return !!cookieValue && safeEqual(cookieValue, expectedToken());
}
