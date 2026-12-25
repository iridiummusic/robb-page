import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getRelease, getCatalog } from "@/lib/catalog";
import { getClips, getProducts } from "@/lib/extras";
import { toEpisode, toOlder, concertScreens, footer } from "@/lib/episodes";
import { site } from "@/site.config";
import Experience from "../apercu/Experience";

export const revalidate = 86400;
export const dynamicParams = true;
export async function generateStaticParams() {
  return []; // pages créées à la première visite, puis gardées en cache
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await getRelease((await params).slug);
  if (!r) return {};
  const title = `${r.name} — ${site.artist}`;
  return {
    title: { absolute: title },
    description: `Écoute « ${r.title} » de ${site.artist} sur ta plateforme.`,
    openGraph: { title, images: [{ url: r.cover, width: 1000, height: 1000 }], type: "music.album" },
    twitter: { card: "summary_large_image", title, images: [r.cover] },
  };
}

/** Smartlink : une page par sortie, permanente. Le lien à partager pour un morceau. */
export default async function ReleasePage({ params }: Props) {
  const slug = (await params).slug;
  const r = await getRelease(slug);
  if (!r) notFound();
  const [catalog, clips, products] = await Promise.all([
    getCatalog(),
    getClips(),
    slug === "stark" ? getProducts() : [], // le merch actuel est celui de STARK
  ]);

  return (
    <Experience
      solo
      source={`smartlink/${r.slug}`}
      upcoming={null}
      episodes={[await toEpisode(r, clips, ["spotify", "appleMusic", "deezer", "youtubeMusic"])]}
      older={catalog.filter((x) => x.slug !== r.slug).map(toOlder)}
      concerts={concertScreens()}
      products={products}
      {...footer}
    />
  );
}
