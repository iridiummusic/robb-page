import type { Metadata } from "next";
import { getCatalog, formatDate } from "@/lib/catalog";
import { getProducts, getClips } from "@/lib/extras";
import { toEpisode, toOlder, concertScreens, footer } from "@/lib/episodes";
import { site } from "@/site.config";
import Experience from "./apercu/Experience";

export const revalidate = 3600; // la page se reconstruit toute seule chaque heure

export async function generateMetadata(): Promise<Metadata> {
  const [latest] = await getCatalog();
  return {
    title: { absolute: site.artist },
    description: latest ? `${site.artist} — nouveau son : ${latest.name}. Écoute, clips, concerts, boutique.` : undefined,
    openGraph: { title: site.artist, images: latest ? [latest.cover] : [], type: "profile" },
    twitter: { card: "summary_large_image" },
  };
}

// Sorties affichées en plein écran, de la plus récente à la plus ancienne. Les autres passent dans « Avant ».
const EPISODES = 8;

export default async function Home() {
  const [all, clips, products] = await Promise.all([getCatalog(), getClips(), getProducts()]);
  const episodes = await Promise.all(
    all.slice(0, EPISODES).map((r) => toEpisode(r, clips, ["spotify", "appleMusic", "deezer"]))
  );
  const next = site.upcoming && new Date(site.upcoming.date).getTime() > Date.now() ? site.upcoming : null;

  return (
    <Experience
      upcoming={next && { ...next, day: formatDate(next.date.slice(0, 10), { weekday: "long", day: "numeric", month: "long" }) }}
      episodes={episodes}
      older={all.slice(EPISODES).map(toOlder)}
      concerts={concertScreens()}
      products={products}
      {...footer}
    />
  );
}
