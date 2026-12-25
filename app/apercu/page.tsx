import type { Metadata } from "next";
import "@fontsource-variable/archivo/wdth.css";
import { getCatalog, formatDate } from "@/lib/catalog";
import { getPlatformLinks } from "@/lib/platforms";
import { paletteFromCover } from "@/lib/palette";
import { getProducts } from "@/lib/extras";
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
  const catalog = (await getCatalog()).slice(0, EPISODES);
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
      socials={Object.entries(site.socials).map(([key, url]) => ({ key, url: url as string }))}
      booking={site.bookingEmail}
      shopUrl={site.shopUrl}
    />
  );
}
