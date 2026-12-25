"use client";
import { useEffect, useRef, useState } from "react";
import Countdown from "@/components/Countdown";
import s from "../../apercu/apercu.module.css";

type Props = {
  title: string;
  day: string;
  release: string;
  src: string;
  cover: string | null;
  presaveUrl: string | null;
  hue: number;
  sat: number;
};

const mmss = (t: number) => (Number.isFinite(t) ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}` : "–:––");

/** Le morceau entier. Lecteur natif, sans traitement du son : il continue écran verrouillé. */
export default function Lecteur({ title, day, release, src, cover, presaveUrl, hue, sat }: Props) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(NaN);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist: "ROBB",
      album: "Avant-première",
      artwork: cover ? [{ src: cover, sizes: "1000x1000", type: "image/jpeg" }] : [],
    });
  }, [title, cover]);

  // la durée peut être connue avant que la page ne soit prête
  useEffect(() => {
    const a = ref.current;
    if (a && a.readyState > 0) setLength(a.duration);
  }, []);

  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    setError(false);
    if (a.paused) a.play().catch(() => setError(true));
    else a.pause();
  };

  const icon = (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 4.8v14.4L19.5 12z" />}
    </svg>
  );

  return (
    <div className={s.root} data-sound={playing} style={{ ["--h" as string]: hue, ["--s" as string]: `${Math.max(sat, 8)}%`, ["--lv" as string]: playing ? 0.4 : 0 }}>
      <div className={s.grain} aria-hidden="true" />
      <div className={s.chrome}>
        <a href="/" className={s.wordmarkBtn} aria-label="ROBB, accueil">ROBB</a>
        <span className={s.badge}>Avant-première</span>
      </div>
      <main className={`${s.ep} ${s.solo} ${s.avant}`} data-active="true" style={{ ["--eh" as string]: hue, ["--es" as string]: `${Math.max(sat, 8)}%` }}>
        {cover && <img className={s.backdrop} src={cover} alt="" />}
        <button type="button" className={s.cover} data-first="true" onClick={toggle} aria-label={playing ? "Pause" : `Écouter ${title}`}>
          {cover ? <img src={cover} alt="" /> : <span className={s.noCover} aria-hidden="true">ROBB</span>}
          <span className={s.play} aria-hidden="true">{icon}</span>
        </button>
        <div className={s.meta}>
          <h1 className={s.title}>{title}</h1>
          <p className={s.sub}>Sort {day}. Tu l'entends avant tout le monde.</p>
          <div className={s.seek}>
            <input
              type="range"
              min={0}
              max={Number.isFinite(length) ? length : 1}
              step={0.1}
              value={time}
              disabled={!Number.isFinite(length)}
              aria-label="Position dans le morceau"
              aria-valuetext={`${mmss(time)} sur ${mmss(length)}`}
              style={{ ["--p" as string]: Number.isFinite(length) && length ? time / length : 0 }}
              onChange={(e) => {
                const t = Number(e.target.value);
                setTime(t);
                if (ref.current) ref.current.currentTime = t;
              }}
            />
            <div><span>{mmss(time)}</span><span>{mmss(length)}</span></div>
          </div>
          {error && <p className={s.err} role="alert">Le son ne se lance pas. Vérifie ta connexion et réessaie.</p>}
          <div className={s.avantFoot}>
            <div className={s.count}><Countdown date={release} /></div>
            {presaveUrl && (
              <a className={s.cta} href={presaveUrl} target="_blank" rel="noopener noreferrer">Pré-enregistrer</a>
            )}
          </div>
        </div>
      </main>
      <audio
        ref={ref}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setLength(e.currentTarget.duration)}
        onDurationChange={(e) => setLength(e.currentTarget.duration)}
        onError={() => setError(true)}
      />
    </div>
  );
}
