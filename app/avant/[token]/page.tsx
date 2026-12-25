import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { coverPath, isBefore, longDay, readAvant, releaseTime } from "@/lib/avant";
import { getRelease, slugify } from "@/lib/catalog";
import { paletteFromCover } from "@/lib/palette";
import { site } from "@/site.config";
import Lecteur from "./Lecteur";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Avant-première", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Écoute privée : le lien envoyé à la meute la veille de la sortie. */
export default async function AvantPage({ params }: { params: Promise<{ token: string }> }) {
  const a = await readAvant();
  if (!a || a.token !== (await params).token) notFound();
  if (!isBefore(a)) {
    // sorti : le lien privé devient le lien d'écoute normal
    const slug = slugify(a.title);
    redirect((await getRelease(slug)) ? `/${slug}` : "/");
  }
  if (!a.audio) notFound();
  const cover = coverPath(a);
  const { hue, sat } = await paletteFromCover(cover ? `${site.url}${cover}` : "");
  return (
    <Lecteur
      title={a.title}
      day={longDay(a.date)}
      release={new Date(releaseTime(a.date)).toISOString()}
      src={`/api/avant/son/${a.token}`}
      cover={cover}
      presaveUrl={a.presaveUrl}
      hue={hue}
      sat={sat}
    />
  );
}
