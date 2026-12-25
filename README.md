# Page artiste ROBB — mise en ligne

Ta page à toi, sans Listenify : chaque sortie a son lien permanent, la page se met à jour toute seule et prend les couleurs de la dernière pochette.

## Ce qui est automatique

| Quoi | D'où ça vient | Fréquence |
|---|---|---|
| Sorties, pochettes, dates | Catalogue Deezer de ROBB (public, sans compte) | toutes les heures |
| Liens Deezer et Apple Music (par le code-barres UPC), Spotify si une clé Spotify est ajoutée, sinon une recherche Spotify ciblée | Deezer + API publique iTunes | toutes les 24 h |
| Couleurs de la page | Teinte dominante de la dernière pochette | à chaque nouvelle sortie |
| Clips (et lien YouTube sur chaque page de sortie) | Flux de ta chaîne YouTube @robbkpr, sinon la liste `youtubeVideos` de `site.config.ts` | toutes les heures |
| Produits merch | Boutique Shopify (`/products.json`, public) | toutes les heures |
| Message aux fans (email + SMS) | Brevo, le jour de la sortie à 10 h | chaque jour, ne part que s'il y a une sortie |

Les liens à mettre partout :

- `robbmusic.fr` : la page complète (bio Insta, kits presse)
- `robbmusic.fr/nouveau` : renvoie toujours vers la dernière sortie (idéal en story ou en bio pendant une promo)
- `robbmusic.fr/la-meute`, `robbmusic.fr/wagyu`, `robbmusic.fr/stark`… : un smartlink par titre, qui ne s'éteint jamais

Pour savoir d'où viennent tes visiteurs, ajoute `?utm_source=insta` (ou `tiktok`, `presse`…) à la fin du lien.

## Studio : préparer une sortie, sans toucher au code

`robbmusic.fr/studio`, depuis le téléphone ou l'ordinateur.

1. « Recevoir le lien » : il arrive sur l'adresse `studioEmail` de `site.config.ts` (15 minutes pour l'ouvrir, puis 30 jours connecté).
2. Titre, date de sortie, son complet (MP3 ou M4A, 26 Mo maximum), pochette, lien de pré-save.
3. La veille de la sortie à 18 h (19 h l'été), la meute reçoit un lien privé pour écouter. À minuit, le lien s'arrête et mène à la page du morceau. Le son est effacé le lendemain matin.

Le son est rangé dans Netlify Blobs, jamais dans ce dépôt, qui est public. Rien à remettre en ligne : ça ne coûte pas de mise en ligne.
Les SMS : un seul par sortie, la veille s'il y a une avant-première, sinon le jour J.

## Ce que tu modifies : un seul fichier

`site.config.ts` contient :

- la prochaine sortie (titre, date, lien de pré-save HyperFollow DistroKid) : le compte à rebours s'affiche tout seul ;
- tes concerts (les dates passées disparaissent toutes seules) ;
- l'identifiant de ta chaîne YouTube, tes réseaux, ton mail de booking ;
- tes mentions légales (adresse et SIRET d'Iridium Music).

Sur GitHub, ouvre le fichier, clique sur le crayon, modifie et valide (« Commit changes ») : la page en ligne se met à jour en environ une minute.

---

## Comment c'est hébergé

- **Code** : GitHub, compte `iridiummusic`, dépôt `robb-page`.
- **Hébergement** : Netlify (offre gratuite, usage commercial autorisé). Chaque modification du dépôt remet la page en ligne en environ 1 minute.
- **Fans** : Brevo (compte iridiumusic@gmail.com), liste « Fans ROBB ».
- **Variables Netlify** (Project configuration → Environment variables) :
  - `BREVO_API_KEY` : clé API Brevo
  - `BREVO_LIST_ID` : `3`
  - `CRON_SECRET` : une longue phrase secrète
  - `AUTO_NOTIFY` : `true` (mets `false` pour couper les envois aux fans)
- **Envoi automatique** : la fonction `netlify/functions/release-cron.mts` tourne deux fois par jour, à 9 h et 17 h UTC (10 h et 18 h à Paris l'hiver, une heure plus tard l'été).

## Budget Netlify (gratuit : 300 crédits par mois)
- Chaque mise en ligne (chaque « Commit changes » sur GitHub) coûte environ **15 crédits**. Groupe tes modifications : modifie `site.config.ts` en une seule fois.
- Les nouvelles sorties, pochettes et liens n'ont **pas** besoin de mise en ligne : la page se met à jour toute seule.
- Le compteur de crédits est en haut à gauche dans Netlify. Si tu approches de 0, ne fais plus de modifications avant le mois suivant.

## Domaine robbmusic.fr
- Acheté chez OVH (compte iridiumusic@gmail.com), renouvellement à 7,79 € HT/an.
- Zone DNS OVH : `A @ → 75.2.60.5` (Netlify), `CNAME www → robbmusic.netlify.app`, `CNAME shop → shops.myshopify.com` (boutique).
- Netlify : robbmusic.fr est le domaine principal, HTTPS automatique.

## Vérifier
- Inscris-toi toi-même avec ton email, puis avec ton 06 : les deux contacts doivent apparaître dans la liste Brevo « Fans ROBB ».
- Ouvre la page de La Meute sur ton téléphone et teste chaque bouton d'écoute.
- Partage le lien dans un DM Instagram : l'aperçu doit afficher la pochette.

## Règles respectées
- Pas de SMS le dimanche (règle française du démarchage). L'envoi part à 10 h.
- Consentement explicite (case à cocher), désinscription en un clic, page mentions légales et confidentialité.
- Aucun cookie de suivi.
