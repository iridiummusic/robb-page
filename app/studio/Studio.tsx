"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import s from "./studio.module.css";

const PART = 2 * 1024 * 1024; // même découpe que le serveur (lib/avant.ts)
const MAX = 26 * 1024 * 1024;

type Current = {
  title: string;
  date: string;
  presaveUrl: string;
  onHome: boolean;
  hasAudio: boolean;
  cover: string | null;
  token: string;
  sendDay: string;
  late: boolean;
};

async function post(action: string, body?: BodyInit, query = "") {
  const res = await fetch(`/api/studio/${action}${query}`, { method: "POST", body }).catch(() => null);
  const json = await res?.json().catch(() => ({}));
  if (!res?.ok) throw new Error(json?.error ?? "Pas de connexion. Réessaie dans un instant.");
  return json;
}

/** Sans mot de passe : un lien part sur l'adresse du propriétaire. */
export function Entree({ email, expired }: { email: string; expired: boolean }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState(expired ? "Ce lien a expiré. Demandes-en un nouveau." : "");
  return (
    <main className={s.page}>
      <a href="/" className={s.mark}>ROBB</a>
      <h1 className={s.big}>Studio</h1>
      {state === "sent" ? (
        <p role="status">Le lien est parti sur {email}. Il marche pendant 15 minutes.</p>
      ) : (
        <>
          <p>Pas de mot de passe : le lien pour entrer arrive sur {email}.</p>
          <button
            type="button"
            className={s.main}
            disabled={state === "sending"}
            onClick={async () => {
              setState("sending");
              setError("");
              try {
                await post("lien");
                setState("sent");
              } catch (e) {
                setError((e as Error).message);
                setState("idle");
              }
            }}
          >
            {state === "sending" ? "Envoi…" : "Recevoir le lien"}
          </button>
        </>
      )}
      {error && <p className={s.err} role="alert">{error}</p>}
    </main>
  );
}

/** Pochette ramenée à 1000 × 1000, recadrée au centre. */
async function square(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = c.height = 1000;
    c.getContext("2d")!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 1000, 1000);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.88));
    if (!blob) throw new Error();
    return blob;
  } catch {
    throw new Error("Cette image ne s'ouvre pas. Essaie en JPG ou PNG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

const audioType = (f: File) => (/\.mp3$/i.test(f.name) ? "audio/mpeg" : /\.(m4a|mp4|aac)$/i.test(f.name) ? "audio/mp4" : null);
/** La veille, à l'heure où la tâche automatique tourne (17 h UTC : 18 h à Paris l'hiver, 19 h l'été). */
const eveOf = (date: string) => {
  const d = new Date(Date.parse(`${date}T17:00:00Z`) - 86400000);
  const day = d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" });
  return `${day} à ${Number(d.toLocaleString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }))} h`;
};

export default function Studio({ current, fans, today, siteUrl }: { current: Current | null; fans: number | null; today: string; siteUrl: string }) {
  const router = useRouter();
  const [date, setDate] = useState(current?.date ?? "");
  const [sound, setSound] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const willSend = !!sound || !!current?.hasAudio;
  const link = current ? `${siteUrl}/avant/${current.token}` : "";

  async function run(label: string, job: () => Promise<string>) {
    setBusy(label);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await job() });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setBusy("");
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run("Enregistrement…", async () => {
      const body: Record<string, unknown> = {
        title: f.get("title"),
        date: f.get("date"),
        presaveUrl: f.get("presaveUrl"),
        onHome: f.get("onHome") === "on",
      };
      if (sound) {
        const type = audioType(sound);
        if (!type) throw new Error("Exporte le son en MP3 ou M4A : le WAV est trop lourd pour un téléphone.");
        if (sound.size > MAX) throw new Error("Le son dépasse 26 Mo. Exporte-le en MP3 à 320 kbit/s.");
        const key = crypto.randomUUID();
        const parts = Math.ceil(sound.size / PART);
        for (let i = 0; i < parts; i++) {
          setBusy(`Envoi du son, ${Math.round((i / parts) * 100)} %`);
          await post("envoi", sound.slice(i * PART, (i + 1) * PART), `?key=${key}&part=${i}`);
        }
        body.audio = { key, type, size: sound.size };
      }
      const pic = f.get("cover");
      if (pic instanceof File && pic.size) {
        setBusy("Envoi de la pochette…");
        const key = crypto.randomUUID();
        await post("envoi", await square(pic), `?key=${key}&part=0`);
        body.cover = { key };
      }
      setBusy("Enregistrement…");
      await post("enregistrer", JSON.stringify(body));
      setSound(null);
      return "C'est enregistré.";
    });
  }

  return (
    <main className={s.page}>
      <a href="/" className={s.mark}>ROBB</a>
      <h1 className={s.big}>Studio</h1>
      <p className={s.count}>{fans === null ? "Nombre d'inscrits indisponible" : `${fans} ${fans > 1 ? "inscrits" : "inscrit"} dans la meute`}</p>

      {current && (
        <section className={s.card} aria-labelledby="prog-t">
          {current.cover && <img src={`/api/avant/cover/${current.cover}`} alt="" />}
          <div>
            <h2 id="prog-t">{current.title}</h2>
            <p>
              {!current.hasAudio
                ? "Pas encore de son : rien ne partira à la meute."
                : current.late
                  ? "L'heure d'envoi est passée. Tu peux encore partager le lien toi-même."
                  : `Envoi à la meute ${current.sendDay}.`}
            </p>
            {current.hasAudio && (
              <div className={s.acts}>
                <a href={link} target="_blank" rel="noopener">Écouter la page</a>
                <button type="button" disabled={!!busy} onClick={() => run("Copie…", async () => { await navigator.clipboard.writeText(link); return "Lien privé copié."; })}>Copier le lien</button>
                <button type="button" disabled={!!busy} onClick={() => run("Envoi de l'essai…", async () => { await post("essai"); return "L'essai est parti dans ta boîte mail."; })}>M'envoyer un essai</button>
              </div>
            )}
          </div>
        </section>
      )}

      <form className={s.form} onSubmit={onSubmit} key={current?.token ?? "neuf"}>
        <h2>{current ? "Modifier" : "Prochaine sortie"}</h2>
        <label>
          Titre
          <input name="title" required maxLength={80} defaultValue={current?.title} autoComplete="off" />
        </label>
        <label>
          Date de sortie
          <input name="date" type="date" required min={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Le son, en entier (MP3 ou M4A)
          <input name="sound" type="file" accept=".mp3,.m4a,audio/mpeg,audio/mp4" onChange={(e) => setSound(e.target.files?.[0] ?? null)} />
          {current?.hasAudio && <small>Un son est déjà en place. Choisis un fichier pour le remplacer.</small>}
        </label>
        <label>
          Pochette
          <input name="cover" type="file" accept="image/*" />
          {current?.cover && <small>Une pochette est déjà en place.</small>}
        </label>
        <label>
          Lien de pré-save (facultatif)
          <input name="presaveUrl" type="url" placeholder="https://distrokid.com/hyperfollow/…" defaultValue={current?.presaveUrl} />
        </label>
        <label className={s.check}>
          <input name="onHome" type="checkbox" defaultChecked={current?.onHome ?? true} />
          Afficher le compte à rebours sur l'accueil
        </label>
        <p className={s.when}>
          {!date
            ? "Choisis une date pour voir quand le message partira."
            : willSend
              ? `La meute recevra le lien ${eveOf(date)}. Il s'arrête à minuit.`
              : "Sans son, seul le compte à rebours s'affiche."}
        </p>
        <button type="submit" className={s.main} disabled={!!busy}>{busy || (current ? "Enregistrer" : "Programmer")}</button>
        {msg && <p className={msg.ok ? s.ok : s.err} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      </form>

      {current && (
        <button
          type="button"
          className={s.del}
          disabled={!!busy}
          onClick={() => {
            if (window.confirm(`Supprimer « ${current.title} » ? Le son est effacé et rien ne partira.`))
              run("Suppression…", async () => { await post("supprimer"); return "C'est supprimé."; });
          }}
        >
          Supprimer cette avant-première
        </button>
      )}
    </main>
  );
}
