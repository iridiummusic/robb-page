import { NextResponse } from "next/server";
import { getCatalog, typeLabel } from "@/lib/catalog";
import { sendEmailCampaign, sendSmsCampaign } from "@/lib/brevo";
import { dayBefore, dropAudio, isBefore, parisDay, parisHour, readAvant, store } from "@/lib/avant";
import { avantMessages, mail, plain, UNSUB } from "@/lib/messages";
import { site } from "@/site.config";

export const dynamic = "force-dynamic";

/** Retient ce qui est déjà parti : deux déclenchements le même jour n'envoient qu'une fois. */
async function firstTime(key: string) {
  return (await store().set(`parti/${key}`, new Date().toISOString(), { onlyIfNew: true })).modified;
}

/** En France, pas de SMS commercial le dimanche. */
const isSunday = () => new Date().toLocaleDateString("en-US", { timeZone: "Europe/Paris", weekday: "short" }) === "Sun";

/** La veille d'une sortie, le soir : le lien privé part à la meute (préparé dans le Studio). */
async function sendAvant(dry: boolean) {
  const a = await readAvant();
  if (!a?.audio || !isBefore(a) || parisDay() !== dayBefore(a.date)) return { sent: false, reason: "pas d'avant-première ce soir" };
  const m = avantMessages(a);
  if (dry) return { dry: true, subject: m.subject, sms: m.sms };
  if (!(await firstTime(`avant-${a.date}`))) return { sent: false, reason: "déjà envoyé" };
  const result: Record<string, unknown> = { avant: a.title };
  try {
    result.email = await sendEmailCampaign({
      name: `Avant-première ${a.title}`,
      subject: m.subject,
      html: m.html,
      senderName: site.notify.senderName,
      senderEmail: site.notify.senderEmail,
    });
  } catch (e) {
    result.emailError = String(e);
  }
  if (isSunday()) return { ...result, sms: "annulé : dimanche" };
  try {
    result.sms = await sendSmsCampaign({ name: `Avant-première ${a.title}`, sender: site.notify.smsSender, content: m.sms });
    await store().set(`parti/sms-${a.date}`, "1"); // un seul SMS par sortie : rien le jour J
  } catch (e) {
    result.smsError = String(e);
  }
  return result;
}

/**
 * Lancé deux fois par jour par la fonction planifiée Netlify (netlify/functions/release-cron.mts).
 * - le matin : si une sortie est parue aujourd'hui sur Deezer, le message part à tous les fans ;
 * - le soir : si une sortie est prévue demain avec un son dans le Studio, l'avant-première part à la meute.
 * Test manuel : /api/cron/release?dry=1 (avec l'en-tête Authorization).
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "non autorisé" }, { status: 401 });
  }
  if (process.env.AUTO_NOTIFY !== "true") {
    return NextResponse.json({ skipped: "AUTO_NOTIFY désactivé" });
  }

  const dry = new URL(req.url).searchParams.get("dry") === "1";
  if (parisHour() >= 15) return NextResponse.json(await sendAvant(dry));

  const today = parisDay();
  // le son privé ne sert plus une fois sorti : on l'efface
  const past = await readAvant();
  if (past?.audio && !isBefore(past) && !dry) {
    await dropAudio(past);
    await store().setJSON("current", { ...past, audio: null });
  }
  const [latest] = await getCatalog();
  if (!latest || latest.date !== today) {
    return NextResponse.json({ sent: false, reason: "pas de sortie aujourd'hui", latest: latest?.title });
  }

  const link = `${site.url}/${latest.slug}?utm_source=fans&utm_medium=notification`;
  const subject = `${latest.name} est sorti`;
  const html = mail({
    cover: latest.cover,
    title: latest.name,
    text: `${typeLabel[latest.type]}${latest.detail ? `, ${latest.detail}` : ""}. C'est sorti, partout.`,
    button: "Écouter maintenant",
    link,
    foot: UNSUB,
  });
  // Pas de caractères spéciaux (« », emoji) : sinon chaque SMS compte double
  const sms = `${site.artist} : "${plain(latest.name)}" est sorti. Ecoute-le ici : ${site.url.replace("https://", "")}/${latest.slug}`;

  if (dry) return NextResponse.json({ dry: true, subject, sms, link });

  try {
    if (!(await firstTime(`sortie-${latest.id}`))) return NextResponse.json({ sent: false, reason: "déjà envoyé" });
  } catch (e) {
    console.error("[cron] stockage indisponible, envoi quand même", e);
  }

  const result: Record<string, unknown> = { release: latest.title };
  try {
    result.email = await sendEmailCampaign({
      name: `Sortie ${latest.title}`,
      subject,
      html,
      senderName: site.notify.senderName,
      senderEmail: site.notify.senderEmail,
    });
  } catch (e) {
    result.emailError = String(e);
  }
  const smsDone = await store().get(`parti/sms-${latest.date}`).catch(() => null);
  if (smsDone) result.sms = "déjà envoyé la veille";
  else if (isSunday()) result.sms = "annulé : dimanche";
  else {
    try {
      result.sms = await sendSmsCampaign({ name: `Sortie ${latest.title}`, sender: site.notify.smsSender, content: sms });
    } catch (e) {
      result.smsError = String(e);
    }
  }

  return NextResponse.json(result);
}
