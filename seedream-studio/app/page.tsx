import { cookies } from "next/headers";
import { COOKIE, isAuthorized, pinRequired } from "@/lib/auth";
import Gate from "@/components/Gate";
import Studio from "@/components/Studio";

export const dynamic = "force-dynamic";

export default async function Page() {
  const jar = await cookies();
  if (pinRequired() && !isAuthorized(jar.get(COOKIE)?.value)) return <Gate />;
  return <Studio />;
}
