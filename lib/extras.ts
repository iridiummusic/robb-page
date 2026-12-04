import { site } from "@/site.config";

export type Clip = { id: string; title: string };
export type Product = { title: string; url: string; image: string | null; price: string | null };

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** Derniers clips : flux public de la chaîne YouTube (15 dernières vidéos), sinon la liste manuelle. */
export async function getClips(limit = 15): Promise<Clip[]> {
  if (site.youtubeChannelId) {
    try {
      const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${site.youtubeChannelId}`, {
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(6000),
      });
      const xml = await res.text();
      // les Shorts sont écartés : seuls les vrais clips s'affichent
      const clips = xml
        .split("<entry>")
        .slice(1)
        .filter((e) => !e.includes("/shorts/"))
        .map((e) => ({ id: e.match(/<yt:videoId>(.*?)<\/yt:videoId>/)?.[1] ?? "", title: decode(e.match(/<title>(.*?)<\/title>/)?.[1] ?? "") }))
        .filter((c) => c.id);
      if (clips.length) return clips.slice(0, limit);
    } catch {}
  }
  return site.youtubeVideos.slice(0, limit);
}

/** Produits de la boutique Shopify (endpoint public products.json, aucun jeton requis). */
export async function getProducts(): Promise<Product[]> {
  if (!site.shopUrl) return [];
  try {
    const res = await fetch(`${site.shopUrl}/products.json?limit=250`, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(6000),
    });
    const json = await res.json();
    const all: any[] = json?.products ?? [];
    const picked = site.shopFeatured.length
      ? site.shopFeatured.map((h) => all.find((p) => p.handle === h)).filter(Boolean)
      : all.slice(0, site.shopProductsShown);
    return picked.map((p: any) => {
      const price = p.variants?.[0]?.price;
      // Vue de face seule si elle existe (évite les visuels « face + dos »).
      const imgs: any[] = p.images ?? [];
      const img = imgs.find((i) => /-front-(?!and)/.test(i.src) && !/right|left/.test(i.src)) ?? imgs[0];
      return {
        title: p.title,
        url: `${site.shopUrl}/products/${p.handle}`,
        image: img ? `${img.src}${img.src.includes("?") ? "&" : "?"}width=600` : null,
        price: price ? `${Number(price).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €` : null,
      };
    });
  } catch {
    return [];
  }
}

export function upcomingConcerts() {
  const today = new Date().toISOString().slice(0, 10);
  return site.concerts.filter((c) => c.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
}

const norm = (t: string) =>
  t.replace(/œ/gi, "oe").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Le clip YouTube d'une sortie : la vidéo la plus récente dont le titre contient le nom du titre. */
export function clipFor(name: string, clips: Clip[]): Clip | null {
  const n = norm(name);
  if (n.length < 3) return null;
  return clips.find((c) => ` ${norm(c.title)} `.includes(` ${n} `)) ?? null;
}
