import {
  siSpotify,
  siApplemusic,
  siDeezer,
  siYoutubemusic,
  siYoutube,
  siInstagram,
  siTiktok,
  siTidal,
  siSoundcloud,
} from "simple-icons";

// Logos officiels des plateformes (bibliothèque Simple Icons), affichés en une couleur pour suivre la DA.
const ICONS: Record<string, { path: string; title: string }> = {
  spotify: siSpotify,
  appleMusic: siApplemusic,
  deezer: siDeezer,
  youtubeMusic: siYoutubemusic,
  youtube: siYoutube,
  instagram: siInstagram,
  tiktok: siTiktok,
  tidal: siTidal,
  soundcloud: siSoundcloud,
};

export const brandName = (k: string) => ICONS[k]?.title ?? k;

export default function BrandIcon({ name, size = 22 }: { name: string; size?: number }) {
  const icon = ICONS[name];
  if (!icon) return null;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="currentColor">
      <path d={icon.path} />
    </svg>
  );
}
