import type { Metadata } from "next";
import "@fontsource-variable/archivo/wdth.css";
import { getCatalog, formatDate } from "@/lib/catalog";
import { getPlatformLinks } from "@/lib/platforms";
import { paletteFromCover } from "@/lib/palette";
import { getProducts, getClips, clipFor, upcomingConcerts } from "@/lib/extras";
import { site } from "@/site.config";
import Experience, { type Episode } from "./Experience";

// Prototype de la nouvelle page : adresse cachée, non référencée.
export const metadata: Metadata = {
  title: "Aperçu",
  robots: { index: false, follow: false },
};
export const revalidate = 3600;

const EPISODES = 8; // les 7 Live Sessions + STARK

export default async function Apercu() {
  const [catalog, clips] = await Promise.all([getCatalog().then((c) => c.slice(0, EPISODES)), getClips()]);
  const [episodes, products] = await Promise.all([
    Promise.all(
      catalog.map(async (r): Promise<Episode> => {
        const [links, palette] = await Promise.all([getPlatformLinks(r), paletteFromCover(r.coverSmall)]);
        const ls = r.detail?.match(/LIVE SESSION\s*0?(\d+)/i);
        return {
          id: r.id,
          slug: r.slug,
          name: r.name,
          number: ls ? ls[1].padStart(2, "0") : r.type === "album" ? "III" : r.date.slice(2, 4),
          kind: ls ? `Live Session ${ls[1].padStart(2, "0")}` : r.type === "album" ? "Album" : r.type === "ep" ? "EP" : "Single",
          feat: r.detail?.match(/feat\.?\s*([^·\]]+)/i)?.[1]?.trim() ?? null,
          date: formatDate(r.date),
          cover: r.cover,
          coverSmall: r.coverSmall,
          hue: palette.hue,
          sat: palette.sat,
          // la liste choisie à la main passe avant le flux de la chaîne ; pour un album, elle seule compte
          clip: (clipFor(r.name, site.youtubeVideos) ?? (r.type === "album" ? null : clipFor(r.name, clips)))?.id ?? null,
          links: links.filter((l) => ["spotify", "appleMusic", "deezer"].includes(l.key)),
        };
      })
    ),
    getProducts(),
  ]);

  return (
    <Experience
      episodes={episodes}
      products={products}
      concerts={upcomingConcerts().map((c) => ({
        ...c,
        short: `${c.date.slice(8, 10)}.${c.date.slice(5, 7)}`,
        long: formatDate(c.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
      }))}
      socials={Object.entries(site.socials).map(([key, url]) => ({ key, url: url as string }))}
      booking={site.bookingEmail}
      shopUrl={site.shopUrl}
    />
  );
}
