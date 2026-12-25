import { formatDate, type Release } from "./catalog";
import { getPlatformLinks, type PlatformLink } from "./platforms";
import { paletteFromCover } from "./palette";
import { clipFor, upcomingConcerts, type Clip } from "./extras";
import { site } from "@/site.config";

/** Une sortie, prête à être affichée en plein écran (accueil et page du morceau). */
export type Episode = {
  id: number;
  slug: string;
  name: string;
  number: string;
  kind: string;
  feat: string | null;
  date: string;
  cover: string;
  coverSmall: string;
  hue: number;
  sat: number;
  clip: string | null; // identifiant YouTube
  links: PlatformLink[];
};

export type Older = { slug: string; name: string; year: string };

export async function toEpisode(r: Release, clips: Clip[], platforms: string[]): Promise<Episode> {
  const [links, palette] = await Promise.all([getPlatformLinks(r), paletteFromCover(r.coverSmall)]);
  const ls = r.detail?.match(/LIVE SESSION\s*0?(\d+)/i);
  // Clip : le lien YouTube forcé dans site.config.ts (linkOverrides), sinon celui trouvé d'après le titre.
  // Pas de recherche pour un album ou un EP : « KŒUR » trouverait le clip du « KŒUR DES MIENS ».
  const forced = (site.linkOverrides as Record<string, { youtube?: string }>)[r.slug]?.youtube?.match(/(?:v=|youtu\.be\/)([\w-]{11})/)?.[1];
  const found = r.type === "single" ? clipFor(r.name, site.youtubeVideos) ?? clipFor(r.name, clips) : null;
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    number: ls ? ls[1].padStart(2, "0") : r.slug === "stark" ? "III" : r.date.slice(2, 4),
    kind: ls ? `Live Session ${ls[1].padStart(2, "0")}` : r.type === "album" ? "Album" : r.type === "ep" ? "EP" : "Single",
    feat: r.detail?.match(/feat\.?\s*([^·\]]+)/i)?.[1]?.trim() ?? null,
    date: formatDate(r.date),
    cover: r.cover,
    coverSmall: r.coverSmall,
    hue: palette.hue,
    sat: palette.sat,
    clip: forced ?? found?.id ?? null,
    links: links.filter((l) => platforms.includes(l.key)),
  };
}

export const toOlder = (r: Release): Older => ({ slug: r.slug, name: r.name, year: r.date.slice(0, 4) });

export const concertScreens = () =>
  upcomingConcerts().map((c) => ({
    ...c,
    short: `${c.date.slice(8, 10)}.${c.date.slice(5, 7)}`,
    long: formatDate(c.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
  }));

/** Ce que toutes les pages affichent à la fin. */
export const footer = {
  socials: Object.entries(site.socials).map(([key, url]) => ({ key, url: url as string })),
  booking: site.bookingEmail,
  shopUrl: site.shopUrl,
};
