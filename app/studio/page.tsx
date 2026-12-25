import type { Metadata } from "next";
import { cookies } from "next/headers";
import { COOKIE, verify } from "@/lib/studio";
import { dayBefore, isBefore, longDay, parisDay, parisHour, readAvant, sendHour } from "@/lib/avant";
import { fanCount } from "@/lib/brevo";
import { site } from "@/site.config";
import Studio, { Entree } from "./Studio";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Studio", robots: { index: false, follow: false }, referrer: "same-origin" };

/** Le tableau de bord de ROBB : préparer l'avant-première de la prochaine sortie. */
export default async function StudioPage({ searchParams }: { searchParams: Promise<{ expire?: string }> }) {
  if (!verify("session", (await cookies()).get(COOKIE)?.value)) {
    const [name, domain] = site.studioEmail.split("@");
    return <Entree expired={(await searchParams).expire === "1"} email={`${name.slice(0, 3)}…@${domain}`} />;
  }
  const [saved, fans] = await Promise.all([readAvant(), fanCount()]);
  const a = saved && isBefore(saved) ? saved : null;
  const eve = a ? dayBefore(a.date) : null;
  const late = !!eve && (parisDay() > eve || (parisDay() === eve && parisHour() >= sendHour(eve)));
  return (
    <Studio
      fans={fans}
      today={parisDay()}
      siteUrl={site.url}
      current={a && { title: a.title, date: a.date, presaveUrl: a.presaveUrl ?? "", onHome: a.onHome, hasAudio: !!a.audio, cover: a.cover?.key ?? null, token: a.token, sendDay: `${longDay(eve!)} à ${sendHour(eve!)} h`, late }}
    />
  );
}
