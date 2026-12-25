// Deux fois par jour, à 9 h et 17 h UTC (10 h et 18 h à Paris l'hiver, une heure plus tard l'été) :
// le matin, l'annonce d'une sortie du jour ; le soir, l'avant-première d'une sortie du lendemain.
export default async () => {
  const base = process.env.URL; // adresse principale du site, fournie par Netlify
  const res = await fetch(`${base}/api/cron/release`, {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` },
  });
  console.log("[release-cron]", res.status, await res.text());
  return new Response("ok");
};

export const config = { schedule: "0 9,17 * * *" };
