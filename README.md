# Linktree AyLabs

[![Vibe Design](https://img.shields.io/badge/Vibe%20Design-1.5.2-0ea5e9)](https://github.com/AymericLeFeyer/vibe-design)

Page de liens aux couleurs d'[aylabs.fr](https://aylabs.fr). Tout le contenu est
dans **`links.json`** : on le modifie, on pousse sur `main`, une nouvelle image
Docker est publiée sur GHCR.

## Modifier les liens

```jsonc
{
  "title": "Code promo -20 % chez Domadoo", // obligatoire
  "description": "Valable sur toute la boutique.", // facultatif
  "url": "https://domadoo.fr/?domid=79", // obligatoire (https, mailto, tel)
  "image": "/links/domadoo.webp", // facultatif : fichier de public/ ou URL https
  "featured": true, // facultatif : grande carte avec image 16:9
  "expiresAt": "2026-10-31", // facultatif : date de fin, jamais affichée
}
```

- Les liens s'affichent **dans l'ordre du fichier**.
- Les images locales vont dans `public/links/` et s'écrivent `/links/nom.webp`.
  Vignette carrée pour un lien normal, 16:9 pour un lien `featured`. Sans image,
  la carte affiche l'initiale du titre.
- Les icônes sous le profil (`socials`) acceptent : `youtube`, `instagram`,
  `tiktok`, `discord`, `x`, `twitch`, `github`, `linkedin`, `email`, `website`.

### Dates de fin (`expiresAt`)

Toujours en **heure de Paris** :

| Valeur                        | Le lien disparaît le…            |
| ----------------------------- | -------------------------------- |
| `"2026-10-31"`                | 1er novembre à 00:00 (31 inclus) |
| `"2026-10-31T18:00"`          | 31 octobre à 18:00               |
| `"2026-10-31T18:00:00+02:00"` | à l'instant exact indiqué        |
| absent ou `null`              | jamais                           |

Le lien disparaît **à l'heure dite, même sans nouveau build** : la page refiltre
à l'affichage (et même si elle reste ouverte). Les liens déjà expirés au moment
du build ne sont pas du tout embarqués dans le site.

### Garde-fous

Le build **échoue** si `links.json` est invalide, avec la liste de toutes les
erreurs : champ inconnu (une faute de frappe sur `expiresAt` rendrait le lien
permanent), date illisible, URL incomplète, image absente de `public/`… Aucune
image n'est publiée tant que ce n'est pas corrigé.

Dans VS Code, `links.schema.json` fournit l'autocomplétion et signale les
erreurs pendant la saisie.

## Interface d'admin

Plutôt que d'éditer `links.json` à la main : une interface web (`admin/`), au
design [Vibe Design](https://github.com/AymericLeFeyer/vibe-design) (thème
« salle de contrôle », sombre et clair). Elle commit sur `main`, attend la
pipeline puis redéploie la stack Dockhand (si configurée).

- **Contrôle** (accueil) : le _scan de l'arbre_ (profil au centre, réseaux en
  orbite, liens au bout de branches dans l'ordre du site, colorés selon qu'ils
  sont permanents, temporaires, à la une, sans image ou expirés ; l'anneau
  extérieur prend la couleur de la dernière pipeline), « En bref »
  (publication, échéances, nettoyage, images, profil et réseaux) et trois
  indices : fraîcheur, santé des liens, régularité.
- **Liens**, **Profil**, **Réseaux** : l'édition (ajout, ordre, date de fin, à
  la une, téléversement d'image…), avec une barre « Enregistrer et publier ».

Déploiement : `docker-compose.admin.yml` (stack `linktree-admin`). Détails
dans `CLAUDE.md`.

### Connexion GitHub

Réservée aux comptes ayant le **droit d'écriture** sur le dépôt ; toutes les
écritures se font avec leur propre jeton, qui ne quitte jamais le serveur
(cookie de session `HttpOnly` chiffré en AES-256-GCM, valable 8 h).

| Variable               | Obligatoire | Rôle                                                                                                                   |
| ---------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| `GITHUB_CLIENT_ID`     | oui         | Client ID de l'OAuth App GitHub                                                                                        |
| `GITHUB_CLIENT_SECRET` | non         | Secret de l'OAuth App : avec `APP_URL`, connexion par bouton (Web Application Flow). Absent : repli sur le Device Flow |
| `APP_URL`              | non         | URL publique, sans slash final (prod : `https://linktree-admin.lefeyer.fr`, valeur par défaut du compose)              |
| `SESSION_SECRET`       | non         | Clé du cookie de session (`openssl rand -base64 48`). Absente : dérivée du secret OAuth (HKDF)                         |

- **Avec** `GITHUB_CLIENT_SECRET` et `APP_URL` : bouton « Se connecter avec
  GitHub », redirection vers GitHub, retour sur `/api/auth/callback`, aucun code
  à recopier (`state` anti-CSRF dans un cookie éphémère, comparé en temps
  constant).
- **Sans** : Device Flow, on recopie un code sur github.com/login/device
  (l'OAuth App doit avoir « Enable Device Flow » coché).

Réglage de l'OAuth App (_GitHub › Settings › Developer settings › OAuth
Apps_) pour le Web Flow : **Authorization callback URL** =
`https://linktree-admin.lefeyer.fr/api/auth/callback`, puis « Generate a new
client secret » et le mettre dans `GITHUB_CLIENT_SECRET` de la stack. Une OAuth
App n'accepte qu'une URL de retour : en local, utiliser une seconde OAuth App
(`http://localhost:5174/api/auth/callback`) ou rester en Device Flow.

## Développement

```bash
npm install
npm run dev      # http://localhost:5173 — recharge à chaque modification de links.json
npm run check    # lint + format + tests + build, comme la CI
```

## Déploiement

`.github/workflows/release.yml`, à chaque push sur `main` : vérifications puis
image `ghcr.io/aymericlefeyer/linktree` (tags `latest`, `sha-…`, date). Les pull
requests passent les vérifications sans publier d'image.

Sur le serveur :

```bash
docker compose pull && docker compose up -d   # port 8082 par défaut (LINKTREE_PORT)
```

Le premier push crée le paquet GHCR en **privé** : le rendre public dans
_GitHub › Packages › linktree › Package settings_, ou faire un
`docker login ghcr.io` sur le serveur.
