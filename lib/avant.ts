import { getStore } from "@netlify/blobs";
import { formatDate } from "./catalog";

/**
 * Avant-première : le son d'une sortie à venir, réservé aux inscrits jusqu'à la sortie.
 * Tout est rangé dans Netlify Blobs (privé), jamais dans le dépôt GitHub, qui est public.
 */
export type Avant = {
  token: string; // fin de l'adresse privée : /avant/<token>
  title: string;
  date: string; // AAAA-MM-JJ, sortie à minuit (heure de Paris)
  presaveUrl: string | null;
  onHome: boolean; // compte à rebours sur l'accueil
  cover: { key: string; type: string } | null;
  audio: { key: string; type: string; size: number; parts: number } | null;
};

/** Taille d'un morceau de fichier : les fonctions Netlify refusent les gros envois d'un seul bloc. */
export const PART = 2 * 1024 * 1024;
export const store = () => getStore("avant");

export async function readAvant(): Promise<Avant | null> {
  try {
    return ((await store().get("current", { type: "json" })) as Avant | null) ?? null;
  } catch {
    return null; // stockage indisponible (développement local) : pas d'avant-première
  }
}

export const parisDay = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
export const parisHour = (d = new Date()) => Number(d.toLocaleString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }));
export const dayBefore = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);

/** Heure d'envoi à Paris : la tâche tourne à 17 h UTC, soit 18 h l'hiver et 19 h l'été. */
export const sendHour = (day: string) => parisHour(new Date(`${day}T17:00:00Z`));

/** Minuit à Paris ce jour-là, été comme hiver. */
export function releaseTime(date: string): number {
  const utc = Date.parse(`${date}T00:00:00Z`);
  return utc - parisHour(new Date(utc)) * 3600000;
}

export const isBefore = (a: Avant) => Date.now() < releaseTime(a.date);
export const longDay = (date: string) => formatDate(date, { weekday: "long", day: "numeric", month: "long" });
export const coverPath = (a: Avant) => (a.cover ? `/api/avant/cover/${a.cover.key}` : null);

export async function dropAudio(a: Avant) {
  if (!a.audio) return;
  await Promise.all(Array.from({ length: a.audio.parts }, (_, i) => store().delete(`${a.audio!.key}/${i}`)));
}
