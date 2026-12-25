import { site } from "@/site.config";
import { longDay, type Avant } from "./avant";

export const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Sans caractères spéciaux : sinon chaque SMS compte double. */
export const plain = (t: string) =>
  t.replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/[’‘]/g, "'").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "");

/** Mail aux couleurs du site : fond noir, pochette, un seul bouton. */
export function mail(o: { cover?: string | null; title: string; text: string; button: string; link: string; foot: string }) {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#000;font-family:Helvetica,Arial,sans-serif;color:#ede8e1">
  <div style="max-width:480px;margin:0 auto;padding:36px 22px">
    <p style="margin:0 0 28px;font-size:12px;font-weight:bold;letter-spacing:5px">ROBB</p>
    ${o.cover ? `<img src="${o.cover}" alt="" width="436" style="width:100%;height:auto;display:block;margin:0 0 28px">` : ""}
    <h1 style="font-size:32px;line-height:1.05;font-weight:normal;margin:0 0 12px">${esc(o.title)}</h1>
    <p style="margin:0 0 28px;font-size:15px;line-height:1.5;color:#b9b2ab">${o.text}</p>
    <a href="${o.link}" style="display:inline-block;background:#ede8e1;color:#000;text-decoration:none;font-weight:bold;font-size:15px;padding:16px 26px;border-radius:26px">${o.button}</a>
    <p style="margin:40px 0 0;font-size:12px;line-height:1.5;color:#8a837c">${o.foot}</p>
  </div></body></html>`;
}

export const UNSUB = `Tu reçois ce message parce que tu fais partie de la meute de ${site.artist}. <a href="{{ unsubscribe }}" style="color:#b9b2ab">Se désabonner</a>`;

export function avantMessages(a: Avant, foot = UNSUB) {
  const link = `${site.url}/avant/${a.token}`;
  return {
    link,
    subject: `Écoute ${a.title} avant tout le monde`,
    html: mail({
      cover: a.cover ? `${site.url}/api/avant/cover/${a.cover.key}` : null,
      title: a.title,
      text: `Ça sort ${longDay(a.date)}. La meute l'écoute dès ce soir, en entier. Le lien s'arrête à minuit : garde-le pour toi.`,
      button: "Écouter en avant-première",
      link,
      foot,
    }),
    sms: `${site.artist} : ecoute "${plain(a.title)}" avant tout le monde, jusqu'a minuit : ${link.replace("https://", "")}`,
  };
}
