import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Accès au Studio, sans mot de passe : un lien envoyé à l'adresse du propriétaire (site.studioEmail)
 * pose un cookie signé. La signature utilise CRON_SECRET, déjà présent chez Netlify.
 */
export const COOKIE = "robb-studio";
export const SESSION_DAYS = 30;

function mac(purpose: string, exp: string) {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new Error("CRON_SECRET manquant");
  return createHmac("sha256", secret).update(`${purpose}|${exp}`).digest("base64url");
}

export function sign(purpose: "lien" | "session", ms: number) {
  const exp = String(Date.now() + ms);
  return `${exp}.${mac(purpose, exp)}`;
}

export function verify(purpose: "lien" | "session", value: string | undefined | null) {
  const [exp, sig] = (value ?? "").split(".");
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now() || !process.env.CRON_SECRET) return false;
  const good = Buffer.from(mac(purpose, exp));
  const got = Buffer.from(sig);
  return good.length === got.length && timingSafeEqual(good, got);
}

/** Les actions ne sont acceptées que depuis le site lui-même. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return !!origin && new URL(origin).host === host;
  } catch {
    return false;
  }
}
