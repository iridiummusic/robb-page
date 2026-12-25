"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Countdown from "@/components/Countdown";
import BrandIcon, { brandName } from "@/components/BrandIcon";
import type { Episode, Older } from "@/lib/episodes";
import type { Product } from "@/lib/extras";
import s from "./apercu.module.css";

export type Concert = {
  date: string;
  short: string; // 14.02
  long: string; // dimanche 14 février 2027
  city: string;
  venue: string;
  ticketUrl?: string;
  soldOut?: boolean;
};

export type Upcoming = { title: string; date: string; day: string; coverUrl?: string; presaveUrl?: string };

type Props = {
  solo?: boolean; // page d'un seul morceau : les plateformes sont nommées, l'écran suivant liste toute la musique
  source?: string; // d'où viennent les inscrits
  upcoming: Upcoming | null; // prochaine sortie annoncée : premier écran, compte à rebours et pré-save
  older: Older[]; // sorties plus anciennes : une ligne chacune, vers leur page d'écoute
  episodes: Episode[];
  products: Product[];
  concerts: Concert[];
  socials: { key: string; url: string }[];
  booking: string;
  shopUrl: string;
};

export default function Experience({ solo = false, source = "home", upcoming, episodes, older, products, concerts, socials, booking, shopUrl }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const currentId = useRef<number | null>(null);
  const request = useRef(0); // dernière demande de lecture : les précédentes s'annulent
  const soundRef = useRef(false);
  const clipRef = useRef<HTMLDialogElement>(null);
  const resumeAfterClip = useRef(false);

  const [sound, setSound] = useState(false); // le son ne part que si on le demande
  const [active, setActive] = useState(0); // index du panneau visible
  const [menu, setMenu] = useState(false);
  const [clip, setClip] = useState<Episode | null>(null);
  // Ordre des écrans : la musique d'abord. Un écran sans contenu n'existe pas.
  const screens: { key: string; name: string; number: string }[] = [
    ...(upcoming ? [{ key: "bientot", name: upcoming.title, number: "" }] : []),
    ...episodes.map((e) => ({ key: `ep-${e.id}`, name: e.name, number: e.number })),
    ...(older.length ? [{ key: "avant", name: solo ? "Toute la musique" : "Avant", number: "" }] : []),
    ...(concerts.length ? [{ key: "scene", name: "Sur scène", number: "" }] : []),
    { key: "meute", name: "Rejoindre la meute", number: "" },
    ...(products.length ? [{ key: "vestiaire", name: "Le vestiaire", number: "" }] : []),
    { key: "contact", name: "Contact", number: "" },
  ];
  const at = (key: string) => screens.findIndex((x) => x.key === key);
  const first = upcoming ? 1 : 0; // place de la première sortie dans le défilé

  /* ---------- son ---------- */
  const setLevel = useCallback((v: number) => {
    rootRef.current?.style.setProperty("--lv", v.toFixed(3));
  }, []);

  const meter = useCallback(() => {
    const an = analyserRef.current;
    if (an) {
      const d = new Uint8Array(an.frequencyBinCount);
      an.getByteFrequencyData(d);
      let sum = 0;
      for (let i = 0; i < 10; i++) sum += d[i];
      setLevel(Math.min(1, Math.max(0, (sum / 10 - 95) / 130)));
    }
    requestAnimationFrame(meter);
  }, [setLevel]);

  const unlockAudio = useCallback(() => {
    if (audioRef.current) return;
    try {
      // iPhone : joue même si l'interrupteur silencieux est activé (comme Spotify ou YouTube)
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = "playback";
    } catch {}
    const a = new Audio();
    a.crossOrigin = "anonymous";
    a.loop = true;
    a.preload = "auto";
    audioRef.current = a;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      const src = ctx.createMediaElementSource(a);
      const gain = ctx.createGain();
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      an.smoothingTimeConstant = 0.78;
      src.connect(gain);
      gain.connect(an);
      an.connect(ctx.destination);
      gain.gain.value = 0;
      ctxRef.current = ctx;
      gainRef.current = gain;
      analyserRef.current = an;
      requestAnimationFrame(meter);
    } catch {
      /* sans Web Audio : le son joue, la lumière ne réagit pas */
    }
  }, [meter]);

  const fadeTo = useCallback((v: number, sec: number) => {
    const g = gainRef.current;
    const ctx = ctxRef.current;
    if (g && ctx) {
      g.gain.cancelScheduledValues(ctx.currentTime);
      g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
      g.gain.linearRampToValueAtTime(v, ctx.currentTime + sec);
    } else if (audioRef.current) {
      audioRef.current.volume = v;
    }
  }, []);

  const playEpisode = useCallback(
    async (id: number) => {
      const a = audioRef.current;
      if (!a) return;
      const me = ++request.current;
      if (currentId.current === id && !a.paused) return fadeTo(1, 0.4);
      if (currentId.current !== null && !a.paused) {
        fadeTo(0, 0.35);
        await new Promise((r) => setTimeout(r, 360));
        if (me !== request.current || !soundRef.current) return;
      }
      if (currentId.current !== id) {
        currentId.current = id;
        a.src = `/api/preview/${id}`;
      }
      try {
        // rien d'asynchrone avant play() : le navigateur exige que la lecture parte dans le geste
        ctxRef.current?.resume();
        await a.play();
        fadeTo(1, 0.6);
      } catch {
        /* lecture refusée : le prochain toucher relance (voir plus bas) */
      }
    },
    [fadeTo]
  );

  // Si le navigateur a coupé ou refusé la lecture (retour sur l'onglet, appel…), le prochain toucher la relance.
  useEffect(() => {
    const kick = () => {
      if (!soundRef.current) return;
      const a = audioRef.current;
      const ctx = ctxRef.current;
      if (!a) return;
      if (a.paused || ctx?.state === "suspended") {
        ctx?.resume();
        a.play().then(() => fadeTo(1, 1.2)).catch(() => {});
      }
    };
    const evs = ["pointerup", "touchend", "click", "keyup"] as const;
    evs.forEach((e) => window.addEventListener(e, kick, { passive: true }));
    const onHide = () => {
      const a = audioRef.current;
      if (document.hidden) a?.pause();
      else kick();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, kick));
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [fadeTo]);

  /* ---------- quel panneau est à l'écran ---------- */
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
      },
      { root, threshold: 0.6 }
    );
    root.querySelectorAll("[data-i]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // la musique suit la sortie à l'écran
  useEffect(() => {
    if (!sound) return;
    const ep = episodes[active - first];
    if (ep) playEpisode(ep.id);
  }, [active, first, sound, episodes, playEpisode]);

  const toggleSound = () => {
    if (!sound) {
      soundRef.current = true;
      setSound(true);
      unlockAudio();
      playEpisode((episodes[active - first] ?? episodes[0]).id);
    } else {
      soundRef.current = false;
      setSound(false);
      fadeTo(0, 0.3);
      setTimeout(() => !soundRef.current && audioRef.current?.pause(), 320);
    }
  };

  // le clip s'ouvre par-dessus la page : l'extrait se tait, puis reprend à la fermeture
  const openClip = (ep: Episode) => {
    resumeAfterClip.current = soundRef.current;
    if (soundRef.current) {
      soundRef.current = false;
      fadeTo(0, 0.2);
      setTimeout(() => !soundRef.current && audioRef.current?.pause(), 220);
    }
    setClip(ep);
    clipRef.current?.showModal();
  };
  const onClipClosed = () => {
    const ep = clip;
    setClip(null);
    if (resumeAfterClip.current && ep) {
      resumeAfterClip.current = false;
      soundRef.current = true;
      playEpisode(ep.id);
    }
  };

  const goTo = (i: number, instant = false) => {
    const el = scrollerRef.current?.querySelector(`[data-i="${i}"]`);
    el?.scrollIntoView({ behavior: instant ? "instant" : "smooth" });
  };

  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [menu]);

  const tint = episodes[Math.max(0, Math.min(active - first, episodes.length - 1))];

  return (
    <div
      ref={rootRef}
      className={s.root}
      data-sound={sound}
      style={{ ["--h" as string]: tint.hue, ["--s" as string]: `${Math.max(tint.sat, 8)}%` }}
    >
      <h1 className="sr-only">{solo ? `${episodes[0].name}, ROBB` : "ROBB"}</h1>
      <div className={s.grain} aria-hidden="true" />

      {/* ----- barre fixe ----- */}
      <div className={s.chrome}>
        {solo ? (
          <a href="/" className={s.wordmarkBtn} aria-label="ROBB, accueil">ROBB</a>
        ) : (
          <button type="button" className={s.wordmarkBtn} onClick={() => { setMenu(false); goTo(0); }}>
            ROBB
          </button>
        )}
        <button type="button" className={s.indexBtn} onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="index">
          {menu ? "Fermer" : "Index"}
        </button>
        <button type="button" className={s.sound} onClick={toggleSound} aria-pressed={sound}>
          <span className={s.bars} data-on={sound} aria-hidden="true">
            <i /><i /><i /><i />
          </span>
          {sound ? "Couper le son" : "Activer le son"}
        </button>
      </div>

      <nav id="index" className={s.index} data-open={menu} inert={!menu} aria-label="Index">
        <ol style={{ ["--n" as string]: screens.length }}>
          {screens.map(({ key, name, number }, i) => (
            <li key={key}>
              <button type="button" data-on={i === active} onClick={() => { goTo(i, true); setMenu(false); }}>
                <span>{number}</span>
                {name}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <nav className={s.rail} aria-label="Sections">
        {screens.map(({ key, name }, i) => (
          <button
            key={key}
            type="button"
            data-on={i === active}
            onClick={() => goTo(i)}
            aria-label={name}
          />
        ))}
      </nav>

      {/* ----- le défilé ----- */}
      <div ref={scrollerRef} className={s.scroller}>
        {upcoming && (
          <section data-i={0} className={`${s.ep} ${s.soon}`} data-active={active === 0} aria-label={`Bientôt : ${upcoming.title}`}>
            {upcoming.coverUrl && <img className={s.backdrop} src={upcoming.coverUrl} alt="" />}
            {upcoming.coverUrl && (
              <div className={s.cover}>
                <img src={upcoming.coverUrl} alt={`Pochette de ${upcoming.title}`} fetchPriority="high" />
              </div>
            )}
            <div className={s.meta}>
              <h2 className={s.title}>{upcoming.title}</h2>
              <p className={s.sub}>Sortie le {upcoming.day}</p>
              <div className={s.count}>
                <Countdown date={upcoming.date} />
              </div>
              {upcoming.presaveUrl && (
                <a className={s.cta} href={upcoming.presaveUrl} target="_blank" rel="noopener">
                  Pré-enregistrer
                </a>
              )}
            </div>
          </section>
        )}

        {episodes.map((ep, k) => {
          const i = k + first;
          return (
          <section
            key={ep.id}
            data-i={i}
            className={solo ? `${s.ep} ${s.solo}` : s.ep}
            data-active={i === active}
            style={{ ["--eh" as string]: ep.hue, ["--es" as string]: `${Math.max(ep.sat, 8)}%` }}
            aria-label={`${ep.name}, ${ep.kind}`}
          >
            {Math.abs(i - active) <= 1 && <img className={s.backdrop} src={ep.coverSmall} alt="" />}
            <span className={s.num} aria-hidden="true">{ep.number}</span>
            <button
              type="button"
              className={s.cover}
              data-first={i === 0}
              onClick={toggleSound}
              aria-label={sound ? "Couper le son" : `Écouter un extrait de ${ep.name}`}
            >
              <img src={ep.cover} alt="" loading={k < 2 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} />
              <span className={s.play} aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  {sound ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 4.8v14.4L19.5 12z" />}
                </svg>
              </span>
            </button>
            <div className={s.meta}>
              <h2 className={s.title}>{ep.name}</h2>
              <p className={s.sub}>
                {ep.kind}
                {ep.feat ? `, avec ${ep.feat}` : ""}
                <span>{ep.date}</span>
              </p>
              {solo ? (
                <SoloLinks ep={ep} onClip={() => openClip(ep)} />
              ) : (
              <ul className={s.listen}>
                {ep.links.map((l) => (
                  <li key={l.key}>
                    <a href={l.url} target="_blank" rel="noopener" aria-label={`Écouter ${ep.name} sur ${brandName(l.key)}`}>
                      <BrandIcon name={l.key} size={20} />
                    </a>
                  </li>
                ))}
                {ep.clip && (
                  <li>
                    <button type="button" className={s.clipBtn} onClick={() => openClip(ep)}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.8v14.4L19.5 12z" /></svg>
                      Voir le clip
                    </button>
                  </li>
                )}
              </ul>
              )}
            </div>
            {i === 0 && <span className={s.next} aria-hidden="true">Fais défiler</span>}
          </section>
          );
        })}

        {older.length > 0 && (
          <section data-i={at("avant")} className={s.panel} aria-labelledby="avant-t">
            <h2 id="avant-t" className={s.panelTitle}>{solo ? "Toute la musique" : "Avant"}</h2>
            <ul className={s.older} data-solo={solo} style={{ ["--n" as string]: older.length }}>
              {older.map((r) => (
                <li key={r.slug}>
                  <a href={`/${r.slug}`}>
                    <span>{r.year}</span>
                    {r.name}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {concerts.length > 0 && (
          <section data-i={at("scene")} className={s.panel} aria-labelledby="live-t">
            <div className={s.live}>
              <h2 id="live-t" className={s.panelTitle}>Sur scène</h2>
              <p className={s.liveDate} aria-hidden="true">{concerts[0].short}</p>
              <p className={s.liveWhere}>
                {concerts[0].venue}, {concerts[0].city}
                <span>{concerts[0].long}</span>
              </p>
              {concerts[0].soldOut ? (
                <p className={s.liveFull}>Complet</p>
              ) : (
                concerts[0].ticketUrl && (
                  <a className={s.cta} href={concerts[0].ticketUrl} target="_blank" rel="noopener">
                    Prendre ma place
                  </a>
                )
              )}
              {concerts.length > 1 && (
                <ul className={s.liveMore}>
                  {concerts.slice(1, 4).map((c) => (
                    <li key={c.date + c.venue}>
                      <span>{c.short}</span>
                      <span>{c.venue}, {c.city}</span>
                      {c.soldOut ? <em>Complet</em> : c.ticketUrl && <a href={c.ticketUrl} target="_blank" rel="noopener">Billets</a>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        <section data-i={at("meute")} className={s.panel} aria-labelledby="meute-t">
          <Meute source={source} />
        </section>

        {products.length > 0 && (
          <section data-i={at("vestiaire")} className={s.panel} aria-labelledby="vestiaire-t">
            <div className={s.vestiaire}>
              <h2 id="vestiaire-t" className={s.panelTitle}>Le vestiaire</h2>
              <ul>
                {products.map((p) => (
                  <li key={p.url}>
                    <a href={p.url} target="_blank" rel="noopener">
                      {p.image && <img src={p.image} alt="" loading="lazy" />}
                      <span>{p.title.replace(/\s*(—\s*)?STARK$/i, "")}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <a className={s.textLink} href={shopUrl} target="_blank" rel="noopener">
                Toute la boutique
              </a>
            </div>
          </section>
        )}

        <section data-i={at("contact")} className={s.panel} aria-label="Contact">
          <div className={s.fin}>
            <p className={s.finBig}>ROBB</p>
            <ul className={s.socials}>
              {socials.map((x) => (
                <li key={x.key}>
                  <a href={x.url} target="_blank" rel="noopener" aria-label={brandName(x.key)}>
                    <BrandIcon name={x.key} size={22} />
                  </a>
                </li>
              ))}
            </ul>
            <div className={s.finMail}>
              <span>Booking et presse</span>
              <a href={`mailto:${booking}`}>{booking}</a>
            </div>
            <div className={s.finLegal}>
              <span>Iridium Music</span>
              <a href="/mentions-legales">Mentions légales</a>
            </div>
          </div>
        </section>
      </div>

      {/* ----- le clip ----- */}
      <dialog
        ref={clipRef}
        className={s.clip}
        aria-label={clip ? `Clip de ${clip.name}` : "Clip"}
        onClose={onClipClosed}
        onClick={(e) => e.target === e.currentTarget && clipRef.current?.close()}
      >
        {clip && (
          <>
            <div className={s.clipBar}>
              <span>{clip.name}</span>
              <button type="button" onClick={() => clipRef.current?.close()}>Fermer</button>
            </div>
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${clip.clip}?autoplay=1&playsinline=1&rel=0`}
              title={`Clip de ${clip.name}`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
            <a className={s.clipLink} href={`https://www.youtube.com/watch?v=${clip.clip}`} target="_blank" rel="noopener">
              Ouvrir dans YouTube
            </a>
          </>
        )}
      </dialog>
    </div>
  );
}

/** Page d'un morceau : choisir sa plateforme est l'action principale, elle est nommée et large. */
function SoloLinks({ ep, onClip }: { ep: Episode; onClip: () => void }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}/${ep.slug}`;
    try {
      if (navigator.share) return await navigator.share({ title: `${ep.name}, ROBB`, url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* partage annulé */
    }
  };
  return (
    <>
      <ul className={s.platforms}>
        {ep.links.map((l) => (
          <li key={l.key}>
            <a href={l.url} target="_blank" rel="noopener" aria-label={`Écouter ${ep.name} sur ${brandName(l.key)}`}>
              <BrandIcon name={l.key} size={20} />
              {l.label}
            </a>
          </li>
        ))}
      </ul>
      <div className={s.extras}>
        {ep.clip && (
          <button type="button" onClick={onClip}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.8v14.4L19.5 12z" /></svg>
            Voir le clip
          </button>
        )}
        <button type="button" onClick={share}>{copied ? "Lien copié" : "Partager"}</button>
      </div>
    </>
  );
}

function Meute({ source }: { source: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [channel, setChannel] = useState<"email" | "sms">("email");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("sending");
    const utm = new URLSearchParams(window.location.search).get("utm_source");
    const res = await fetch("/api/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contact: f.get("contact"),
        consent: f.get("consent") === "on",
        website: f.get("website"),
        source: utm ? `${source}/${utm}` : source,
      }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    if (res?.ok) {
      setChannel(json?.channel === "sms" ? "sms" : "email");
      setState("done");
    } else {
      setMsg(json?.error ?? "Pas de connexion. Réessaie dans un instant.");
      setState("error");
    }
  }

  return (
    <div className={s.meute}>
      <h2 id="meute-t" className={s.meuteTitle}>
        La meute
        <br />
        entend tout
        <br />
        en premier.
      </h2>
      {state === "done" ? (
        <p className={s.meuteDone} role="status">
          Bienvenue dans la meute. Le prochain son t'arrive d'abord ici, par {channel === "sms" ? "SMS" : "mail"}.
        </p>
      ) : (
        <form className={s.form} onSubmit={onSubmit}>
          <label htmlFor="contact">Ton email ou ton numéro</label>
          <div className={s.field}>
            <input id="contact" name="contact" type="text" inputMode="email" autoComplete="email" placeholder="toi@mail.fr ou 06…" required />
            <button type="submit" disabled={state === "sending"}>
              {state === "sending" ? "…" : "Rejoindre"}
            </button>
          </div>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className={s.trap} aria-hidden="true" />
          <label className={s.consent}>
            <input type="checkbox" name="consent" required />
            <span>J'accepte de recevoir les messages de ROBB pour chaque sortie : l'avant-première, puis le jour J. Désinscription en un clic (ou STOP par SMS). <a href="/mentions-legales">Données</a></span>
          </label>
          {state === "error" && (
            <p className={s.err} role="alert">
              {msg}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
