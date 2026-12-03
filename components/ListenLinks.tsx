import type { PlatformLink } from "@/lib/platforms";
import BrandIcon from "./BrandIcon";

export default function ListenLinks({ links, source }: { links: PlatformLink[]; source: string }) {
  return (
    <ul className="listen">
      {links.map((l) => (
        <li key={l.key}>
          <a href={l.url} target="_blank" rel="noopener" className="listen-row" data-platform={l.key} data-source={source}>
            <span className="brand">
              <BrandIcon name={l.key} />
            </span>
            <span className="listen-name">{l.label}</span>
            <span className="listen-cta">{l.key === "youtube" ? "Regarder" : "Écouter"}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
