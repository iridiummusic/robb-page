"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import BrandIcon, { brandName } from "@/components/BrandIcon";
import type { PlatformLink } from "@/lib/platforms";
import type { Product } from "@/lib/extras";
import s from "./apercu.module.css";

export type Episode = {
  id: number;
  slug: string;
  name: string;
  number: string;
  kind: string;
  feat: string | null;
  date: string;
  cover: string;
  coverSmall: string;
  hue: number;
  sat: number;
  links: PlatformLink[];
};

type Props = {
  episodes: Episode[];
  products: Product[];
  socials: { key: string; url: string }[];
  booking: string;
  shopUrl: string;
};

const HOLD_MS = 900;

export default function Experience({ episodes, products, socials, booking, shopUrl }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const holdRaf = useRef(0);
  const holdStart = useRef(0);
  const currentId = useRef<number | null>(null);
  const entered = useRef(false);
  const mutedRef = useRef(false);

  const [phase, setPhase] = useState<"seuil" | "opening" | "inside">("seuil");
  const [muted, setMuted] = useState(false);
  const [active, setActive] = useState(0); // index du panneau visible
  const [menu, setMenu] = useState(false);
  const hasShop = products.length > 0;
  const iMeute = episodes.length;
  const iShop = hasShop ? iMeute + 1 : -1;
  const iFin = iMeute + (hasShop ? 2 : 1);
  const names = [...episodes.map((e) => e.name), "Rejoindre la meute", ...(hasShop ? ["Le vestiaire"] : []), "Contact"];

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
      if (currentId.current === id && !a.paused) return fadeTo(1, 0.4);
      if (currentId.current !== null && !a.paused) {
        fadeTo(0, 0.35);
        await new Promise((r) => setTimeout(r, 360));
      }
      currentId.current = id;
      a.src = `/api/preview/${id}`;
      try {
        await ctxRef.current?.resume();
        await a.play();
        fadeTo(1, 0.6);
      } catch {
        /* lecture refusée par le navigateur : l'utilisateur relancera avec le bouton son */
      }
    },
    [fadeTo]
  );

  /* ---------- seuil : maintenir pour entrer ---------- */
  const enter = useCallback(
    (withSound: boolean) => {
      entered.current = true;
      cancelAnimationFrame(holdRaf.current);
      rootRef.current?.style.setProperty("--hold", "1");
      if (withSound) {
        unlockAudio();
        if (audioRef.current && !audioRef.current.paused) fadeTo(1, 1.2);
        else playEpisode(episodes[0].id);
      } else {
        mutedRef.current = true;
        setMuted(true);
      }
      navigator.vibrate?.(12);
      setPhase("opening");
      setTimeout(() => setPhase("inside"), 1150);
    },
    [episodes, playEpisode, unlockAudio, fadeTo]
  );

  const holdTick = useCallback(() => {
    const p = Math.min(1, (performance.now() - holdStart.current) / HOLD_MS);
    rootRef.current?.style.setProperty("--hold", p.toFixed(3));
    if (p >= 1) enter(true);
    else holdRaf.current = requestAnimationFrame(holdTick);
  }, [enter]);

  const holdDown = useCallback(() => {
    if (phase !== "seuil" || entered.current) return;
    // iOS : le son doit démarrer pendant le geste. On lance l'extrait en silence, le volume monte à l'entrée.
    unlockAudio();
    ctxRef.current?.resume();
    const a = audioRef.current;
    if (a && currentId.current !== episodes[0].id) {
      currentId.current = episodes[0].id;
      a.src = `/api/preview/${episodes[0].id}`;
    }
    if (a?.paused) a.play().catch(() => {});
    holdStart.current = performance.now();
    cancelAnimationFrame(holdRaf.current);
    holdRaf.current = requestAnimationFrame(holdTick);
  }, [phase, holdTick, unlockAudio, episodes]);

  const holdUp = useCallback(() => {
    if (phase !== "seuil" || entered.current) return;
    cancelAnimationFrame(holdRaf.current);
    rootRef.current?.style.setProperty("--hold", "0");
    audioRef.current?.pause();
  }, [phase]);

  // Sur téléphone, le navigateur n'autorise le son qu'au relâchement du doigt :
  // dès que l'entrée est faite, le premier relâchement (celui du maintien) lance la musique.
  useEffect(() => {
    const kick = () => {
      if (!entered.current || mutedRef.current) return;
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
    if (phase !== "inside" || muted) return;
    const ep = episodes[active];
    if (ep) playEpisode(ep.id);
  }, [active, phase, muted, episodes, playEpisode]);

  const toggleSound = () => {
    if (muted) {
      mutedRef.current = false;
      setMuted(false);
      unlockAudio();
      const ep = episodes[active] ?? episodes[0];
      currentId.current = null;
      playEpisode(ep.id);
    } else {
      mutedRef.current = true;
      setMuted(true);
      fadeTo(0, 0.3);
      setTimeout(() => audioRef.current?.pause(), 320);
      setLevel(0);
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

  const tint = episodes[Math.min(active, episodes.length - 1)];

  return (
    <div
      ref={rootRef}
      className={s.root}
      data-phase={phase}
      style={{ ["--h" as string]: tint.hue, ["--s" as string]: `${Math.max(tint.sat, 8)}%` }}
    >
      <div className={s.grain} aria-hidden="true" />

      {/* ----- le seuil ----- */}
      <div className={s.seuil} aria-hidden={phase === "inside"}>
        <img className={s.seuilCover} src={episodes[0].cover} alt="" />
        <span className={s.wordmark}>ROBB</span>
        <div className={s.seuilCenter}>
          <button
            type="button"
            className={s.hold}
            onPointerDown={holdDown}
            onPointerUp={holdUp}
            onPointerLeave={holdUp}
            onPointerCancel={holdUp}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if ((e.key === " " || e.key === "Enter") && !e.repeat) {
                e.preventDefault();
                holdDown();
              }
            }}
            onKeyUp={(e) => (e.key === " " || e.key === "Enter") && holdUp()}
            aria-label="Maintenir pour entrer, avec le son"
          >
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="56" className={s.holdTrack} />
              <circle cx="60" cy="60" r="56" className={s.holdFill} pathLength={1} />
            </svg>
            <span>Entrer</span>
          </button>
          <p className={s.seuilHint}>Maintiens pour entrer</p>
        </div>
        <div className={s.seuilFoot}>
          <span>{episodes[0].name}, {episodes[0].kind}</span>
          <button type="button" className={s.quiet} onClick={() => enter(false)}>
            Entrer sans le son
          </button>
        </div>
      </div>

      {/* ----- barre fixe ----- */}
      <div className={s.chrome}>
        <button type="button" className={s.wordmarkBtn} onClick={() => { setMenu(false); goTo(0); }}>
          ROBB
        </button>
        <button type="button" className={s.indexBtn} onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="index">
          {menu ? "Fermer" : "Index"}
        </button>
        <button type="button" className={s.sound} onClick={toggleSound} aria-pressed={!muted} aria-label={muted ? "Activer le son" : "Couper le son"}>
          <span className={s.bars} data-on={!muted} aria-hidden="true">
            <i /><i /><i /><i />
          </span>
          {muted ? "Son coupé" : "Son"}
        </button>
      </div>

      <nav id="index" className={s.index} data-open={menu} inert={!menu} aria-label="Index">
        <ol>
          {names.map((name, i) => (
            <li key={i}>
              <button type="button" data-on={i === active} onClick={() => { goTo(i, true); setMenu(false); }}>
                <span>{episodes[i]?.number ?? ""}</span>
                {name}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <nav className={s.rail} aria-label="Sections">
        {names.map((name, i) => (
          <button
            key={i}
            type="button"
            data-on={i === active}
            onClick={() => goTo(i)}
            aria-label={name}
          />
        ))}
      </nav>

      {/* ----- le défilé ----- */}
      <div ref={scrollerRef} className={s.scroller}>
        {episodes.map((ep, i) => (
          <section
            key={ep.id}
            data-i={i}
            className={s.ep}
            data-active={i === active}
            style={{ ["--eh" as string]: ep.hue, ["--es" as string]: `${Math.max(ep.sat, 8)}%` }}
            aria-label={`${ep.name}, ${ep.kind}`}
          >
            {Math.abs(i - active) <= 1 && <img className={s.backdrop} src={ep.coverSmall} alt="" />}
            <span className={s.num} aria-hidden="true">{ep.number}</span>
            <figure className={s.cover}>
              <img src={ep.cover} alt={`Pochette de ${ep.name}`} loading={i < 2 ? "eager" : "lazy"} />
            </figure>
            <div className={s.meta}>
              <h2 className={s.title}>{ep.name}</h2>
              <p className={s.sub}>
                {ep.kind}
                {ep.feat ? `, avec ${ep.feat}` : ""}
                <span>{ep.date}</span>
              </p>
              <ul className={s.listen}>
                {ep.links.map((l) => (
                  <li key={l.key}>
                    <a href={l.url} target="_blank" rel="noopener" aria-label={`Écouter ${ep.name} sur ${brandName(l.key)}`}>
                      <BrandIcon name={l.key} size={20} />
                    </a>
                  </li>
                ))}
                <li className={s.listenLabel}>Écouter en entier</li>
              </ul>
            </div>
            {i === 0 && <span className={s.next} aria-hidden="true">Fais défiler</span>}
          </section>
        ))}

        <section data-i={iMeute} className={s.panel} aria-labelledby="meute-t">
          <Meute />
        </section>

        {hasShop && (
          <section data-i={iShop} className={s.panel} aria-labelledby="vestiaire-t">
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

        <section data-i={iFin} className={s.panel} aria-label="Contact">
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
    </div>
  );
}

function Meute() {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("sending");
    const res = await fetch("/api/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contact: f.get("contact"),
        consent: f.get("consent") === "on",
        website: f.get("website"),
        source: "apercu",
      }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    if (res?.ok) setState("done");
    else {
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
          Bienvenue. Le prochain épisode t'arrivera avant tout le monde.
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
            <span>J'accepte de recevoir un message de ROBB à chaque sortie. Désinscription en un clic.</span>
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
