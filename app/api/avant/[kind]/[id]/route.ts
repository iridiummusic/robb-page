import { NextResponse } from "next/server";
import { isBefore, PART, readAvant, store } from "@/lib/avant";

export const dynamic = "force-dynamic";

const gone = () => NextResponse.json({ error: "introuvable" }, { status: 404, headers: { "cache-control": "no-store" } });

/**
 * /api/avant/cover/<clé> : la pochette (publique, clé impossible à deviner).
 * /api/avant/son/<token> : le son, seulement avec le lien privé et jusqu'à la sortie.
 */
export async function GET(req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const a = await readAvant();
  if (!a) return gone();

  if (kind === "cover") {
    if (a.cover?.key !== id) return gone();
    const img = await store().get(`${id}/0`, { type: "arrayBuffer" });
    if (!img) return gone();
    return new Response(img, { headers: { "content-type": a.cover.type, "cache-control": "public, max-age=86400" } });
  }

  if (kind !== "son" || a.token !== id || !a.audio || !isBefore(a)) return gone();
  const { key, type, size, parts } = a.audio;
  const head = {
    "content-type": type,
    "accept-ranges": "bytes",
    "cache-control": "private, no-store",
    "x-robots-tag": "noindex",
    "content-disposition": "inline",
  };

  // Les lecteurs (Safari surtout) demandent le son par tranches : on en rend une à la fois.
  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const wanted = range[1] && range[2] ? Number(range[2]) : size - 1;
    if (start >= size || wanted < start) return new Response(null, { status: 416, headers: { ...head, "content-range": `bytes */${size}` } });
    const n = Math.floor(start / PART);
    const buf = await store().get(`${key}/${n}`, { type: "arrayBuffer" });
    if (!buf) return gone();
    const from = start - n * PART;
    const chunk = buf.slice(from, Math.min(buf.byteLength, wanted - n * PART + 1));
    return new Response(chunk, {
      status: 206,
      headers: { ...head, "content-range": `bytes ${start}-${start + chunk.byteLength - 1}/${size}`, "content-length": String(chunk.byteLength) },
    });
  }

  let n = 0;
  const all = new ReadableStream<Uint8Array>({
    async pull(c) {
      if (n >= parts) return c.close();
      const buf = await store().get(`${key}/${n++}`, { type: "arrayBuffer" });
      if (!buf) return c.error(new Error("morceau manquant"));
      c.enqueue(new Uint8Array(buf));
    },
  });
  return new Response(all, { headers: { ...head, "content-length": String(size) } });
}
