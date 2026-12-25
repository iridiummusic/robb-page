import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { COOKIE, SESSION_DAYS, sameOrigin, sign, verify } from "@/lib/studio";
import { dropAudio, isBefore, PART, readAvant, store, type Avant } from "@/lib/avant";
import { avantMessages, mail } from "@/lib/messages";
import { sendToOwner } from "@/lib/brevo";
import { site } from "@/site.config";

export const dynamic = "force-dynamic";

const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
const sender = { to: site.studioEmail, senderName: site.notify.senderName, senderEmail: site.notify.senderEmail };
const KEY = /^[a-f0-9-]{36}$/;
const AUDIO = ["audio/mpeg", "audio/mp3", "audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac"];
const MAX_PARTS = 13; // 26 Mo

type Ctx = { params: Promise<{ action: string }> };

/** Le lien reçu par mail : ouvre la session, puis mène au Studio. */
export async function GET(req: Request, { params }: Ctx) {
  if ((await params).action !== "entrer") return no("introuvable", 404);
  const url = new URL(req.url);
  const ok = verify("lien", url.searchParams.get("t"));
  const res = new NextResponse(null, { status: 303, headers: { location: ok ? "/studio" : "/studio?expire=1" } });
  if (ok) {
    res.cookies.set(COOKIE, sign("session", SESSION_DAYS * 86400000), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production" && !url.hostname.startsWith("localhost"),
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_DAYS * 86400,
    });
  }
  return res;
}

export async function POST(req: Request, { params }: Ctx) {
  const { action } = await params;
  if (!sameOrigin(req)) return no("non autorisé", 403);

  if (action === "lien") {
    try {
      // un seul lien par minute, quoi qu'il arrive
      const slot = await store().set(`lien/${Math.floor(Date.now() / 60000)}`, "1", { onlyIfNew: true });
      if (!slot.modified) return no("Un lien vient déjà de partir. Regarde tes mails, ou réessaie dans une minute.", 429);
      await sendToOwner({
        ...sender,
        subject: "Ton lien pour entrer dans le Studio",
        html: mail({
          title: "Entrer dans le Studio",
          text: "Ce lien marche pendant 15 minutes. Ouvre-le sur l'appareil où tu veux travailler.",
          button: "Entrer",
          link: `${site.url}/api/studio/entrer?t=${sign("lien", 15 * 60000)}`,
          foot: "Tu n'as rien demandé ? Ignore ce mail : sans lui, personne n'entre.",
        }),
      });
      return NextResponse.json({ ok: true });
    } catch (e) {
      console.error("[studio] lien", e);
      return no("Le mail n'est pas parti. Réessaie dans une minute.", 502);
    }
  }

  // tout le reste demande une session ouverte
  if (!verify("session", (await cookies()).get(COOKIE)?.value)) return no("Ta session a expiré. Redemande un lien.", 401);

  try {
    if (action === "envoi") {
      const q = new URL(req.url).searchParams;
      const key = q.get("key") ?? "";
      const part = Number(q.get("part"));
      if (!KEY.test(key) || !Number.isInteger(part) || part < 0 || part >= MAX_PARTS) return no("envoi invalide");
      const body = await req.arrayBuffer();
      if (!body.byteLength || body.byteLength > PART) return no("morceau de fichier invalide", 413);
      await store().set(`${key}/${part}`, body);
      return NextResponse.json({ ok: true });
    }

    if (action === "enregistrer") {
      const b = await req.json().catch(() => ({}));
      const old = await readAvant();
      const title = String(b.title ?? "").trim().slice(0, 80);
      const date = String(b.date ?? "");
      const presaveUrl = String(b.presaveUrl ?? "").trim();
      if (!title) return no("Il manque le titre.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return no("Il manque la date de sortie.");
      if (presaveUrl && !/^https:\/\/[^\s"<>]+$/.test(presaveUrl)) return no("Le lien de pré-save doit commencer par https://");

      let cover = old?.cover ?? null;
      if (b.cover) {
        if (!KEY.test(b.cover.key)) return no("pochette invalide");
        cover = { key: b.cover.key, type: "image/jpeg" };
      }
      let audio = old?.audio ?? null;
      if (b.audio) {
        const size = Number(b.audio.size);
        if (!KEY.test(b.audio.key) || !AUDIO.includes(b.audio.type) || !(size > 0) || size > PART * MAX_PARTS) return no("son invalide");
        audio = { key: b.audio.key, type: b.audio.type, size, parts: Math.ceil(size / PART) };
      }
      const next: Avant = {
        token: old?.token ?? randomBytes(8).toString("base64url").replace(/[-_]/g, "x"),
        title,
        date,
        presaveUrl: presaveUrl || null,
        onHome: b.onHome === true,
        cover,
        audio,
      };
      if (!isBefore(next)) return no("Choisis une date à venir.");
      await store().setJSON("current", next);
      if (old?.audio && old.audio.key !== audio?.key) await dropAudio(old);
      if (old?.cover && old.cover.key !== cover?.key) await store().delete(`${old.cover.key}/0`);
      revalidatePath("/");
      return NextResponse.json({ ok: true, avant: next });
    }

    if (action === "supprimer") {
      const old = await readAvant();
      await store().delete("current");
      if (old) {
        await dropAudio(old);
        if (old.cover) await store().delete(`${old.cover.key}/0`);
      }
      revalidatePath("/");
      return NextResponse.json({ ok: true });
    }

    if (action === "essai") {
      const a = await readAvant();
      if (!a?.audio) return no("Ajoute d'abord le son.");
      const m = avantMessages(a, "Essai envoyé à toi seul.");
      await sendToOwner({ ...sender, subject: `[Essai] ${m.subject}`, html: m.html });
      return NextResponse.json({ ok: true });
    }
  } catch (e) {
    console.error("[studio]", action, e);
    return no("Ça n'a pas marché. Réessaie dans un instant.", 502);
  }
  return no("introuvable", 404);
}
