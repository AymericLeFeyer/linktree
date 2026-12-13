# Linktree AyLabs — instructions projet

> Dernière mise à jour : 2026-12-13

Page de liens façon linktree pour AyLabs. **React 19 + Vite 8 + TypeScript strict +
Tailwind 4**, pas de backend ni de backoffice : les liens sont dans `links.json`,
lu **au build uniquement**. Seule exception : l'encart « Dernière vidéo », lu à
l'exécution depuis `https://aylabs.fr/videos-feed.json` via un relais
same-origin. Image Docker nginx publiée sur GHCR à chaque push `main`.

## Structure

```
links.json                 # LE CONTENU (profil, réseaux, liens)
links.schema.json          # JSON Schema pour l'autocomplétion éditeur (pas la source de vérité)
public/links/              # images locales des liens → "/links/x.webp"
vite/linktreePlugin.ts     # plugin Vite : lit/valide links.json → module virtual:linktree
src/
├── domain/video/
│   ├── entities/Video.ts             # Video
│   ├── repositories/VideoRepository.ts
│   └── services/
│       ├── parseVideoFeed.ts         # parseVideoFeed, parseIsoDuration
│       └── latestVideo.ts            # latestVideo, isShort, SHORT_MAX_SECONDS
├── domain/link/
│   ├── entities/Linktree.ts          # Linktree, Profile, Social, Link, SOCIAL_PLATFORMS
│   ├── repositories/LinktreeRepository.ts
│   └── services/
│       ├── expiry.ts                 # parseExpiry, isExpired, nextExpiry (Europe/Paris)
│       └── parseLinktree.ts          # validation stricte du JSON brut
├── application/link/usecases/GetVisibleLinktree.ts
├── application/video/usecases/GetLatestVideo.ts
├── infrastructure/link/repositories/BuildTimeLinktreeRepository.ts  # importe virtual:linktree
├── infrastructure/video/
│   ├── api/videosFeedClient.ts       # VideosFeedClient (fetch)
│   └── repositories/HttpVideoRepository.ts
├── shared/analytics/                 # aynalytics.ts (chargement SDK, track), trackEvents.ts (catalogue)
├── vite-env.d.ts                     # virtual:linktree, VITE_VIDEOS_FEED_URL, VITE_AYNALYTICS_*
└── presentation/
    ├── dependencies.ts               # racine de composition (seul lien présentation → infra)
    ├── hooks/useVisibleLinktree.ts, useLatestVideo.ts
    ├── components/                   # ProfileHeader, SocialLinks, SocialIcon, platformLabels, LinkCard,
    │                                 # LatestVideoCard (LatestVideoSection), videoFormat
    └── pages/HomePage.tsx
```

Pas de routeur : une seule page (ordre : `ProfileHeader`, `SocialLinks`,
`LatestVideoSection`, liste des `LinkCard`). Un seul appel HTTP à l'exécution :
`GET /videos-feed.json`.

## Interface d'admin (`admin/`)

Second déploiement du même dépôt : édite `links.json` **sur GitHub** (le dépôt
reste l'unique source de vérité, le site ne lit toujours que ce fichier au build).
Image `ghcr.io/<owner>/linktree-admin` (`Dockerfile.admin`), stack Dockhand
**séparée** `linktree-admin` (`docker-compose.admin.yml`, port 8083) : elle
redéploie la stack `linktree` et ne doit pas se recréer elle-même.

```
admin/server/   # Node 24 SANS dépendance npm, TypeScript exécuté tel quel (type stripping)
├── main.ts / config.ts   # variables d'environnement
├── auth.ts               # connexion GitHub (Web Flow, repli Device Flow), cookie de session chiffré
├── app.ts                # routes + fichiers statiques
├── github.ts             # API Contents (lire/commiter), commits de links.json, runs du workflow
├── publisher.ts          # suit commit → pipeline GitHub → déploiement Dockhand
└── dockhand.ts           # POST /api/stacks/<stack>/deploy
admin/ui/       # React + Vibe Design (vite.admin.config.ts → dist-admin/)
├── main.tsx / App.tsx    # QueryClient, routeur, écran de connexion ou admin
├── Layout.tsx            # AppShell : Contrôle, Liens, Profil, Réseaux ; section « Publication »
├── store.tsx / hooks.ts  # brouillon partagé par les pages, enregistrement, suivi de publication
├── SaveBar.tsx           # barre « Enregistrer et publier », bandeau de publication
├── Editors.tsx, fields.tsx, ImageField.tsx, platforms.ts
├── pages/                # Control (centre de contrôle), Links, Profile, Socials
└── control/              # analysis.ts (états, indices, testé), TreeScan.tsx (scan), format.ts
```

Flux d'un enregistrement : l'UI valide avec `parseLinktree` (même parseur que le
build) → `PUT /api/links { data, sha }` → le serveur **revalide** (et vérifie via
l'API GitHub que les images locales `/x` existent dans `public/`) → commit direct
sur `main` (`content: links (admin, <login>)`) → `Publisher` interroge le run de
`release.yml` pour ce commit. Si `DOCKHAND_URL` est défini et la pipeline verte,
il redéploie la stack `DOCKHAND_STACK` ; sinon il s'arrête à « image publiée »
(cas actuel : le site tourne sur le Dockhand du VPS, qu'on ne touche pas, donc
redéploiement manuel là-bas). `sha` = sha du blob lu : modification concurrente
(édition à la main sur GitHub) → 409, l'utilisateur recharge.

**Authentification** (`auth.ts`) : deux modes, choisis au démarrage.
_Web Application Flow_ si `GITHUB_CLIENT_SECRET` **et** `APP_URL` sont
définis (comme AyLabs Content Studio) : `GET /api/auth/login` pose un `state`
aléatoire dans un cookie éphémère (`linktree_admin_oauth_state`, 10 min) et
redirige vers GitHub ; `GET /api/auth/callback` compare le `state` en temps
constant, échange le code avec le secret, puis redirige vers `/` (ou
`/?erreur=refus|state|droits|connexion`, message affiché par `Login.tsx`).
Sinon, repli _Device Flow_ (`POST /api/auth/device` + `/api/auth/poll`) : le
code à saisir sur github.com/login/device. Dans les deux cas, une session
n'est ouverte que si le compte a `permissions.push` sur le dépôt. La session
n'est pas en mémoire : elle est **chiffrée en AES-256-GCM dans le cookie**
`linktree_admin` (HttpOnly, SameSite=Lax, `Secure` si Web Flow en https, 8 h).
Clé : `SESSION_SECRET` (SHA-256), sinon HKDF du secret OAuth (les sessions
survivent au redémarrage), sinon aléatoire (Device Flow sans secret :
redémarrage = reconnexion). Déconnexion = cookie effacé + cookie mis en liste
noire en mémoire. **Toutes les lectures/écritures GitHub se font avec le jeton
OAuth de l'utilisateur** (scope `repo`) : pas de PAT dans la configuration,
commits attribués à la personne, et GitHub reste juge des droits. Le jeton
n'est jamais renvoyé au navigateur. `GET /api/info` indique le mode (`auth`).
OAuth App : Authorization callback URL = `<APP_URL>/api/auth/callback`
(prod : `https://linktree-admin.lefeyer.fr/api/auth/callback`).

`GET /api/activity` (lecture seule, session requise) : 100 derniers commits
de `links.json` et 10 derniers runs de `release.yml` sur la branche, pour le
centre de contrôle (fraîcheur, régularité, état de la publication).

Variables : `GITHUB_CLIENT_ID` (obligatoire), `GITHUB_CLIENT_SECRET`,
`APP_URL`, `SESSION_SECRET` (facultatives, voir ci-dessus), `GITHUB_REPO`, `GITHUB_BRANCH`,
`GITHUB_WORKFLOW`, `PORT`, et facultatives `DOCKHAND_URL` / `DOCKHAND_STACK`
(`linktree`) / `DOCKHAND_ENV` (`1`). Dev : `npm run dev:admin-api` (lit `.env`) +
`npm run dev:admin` (Vite sur 5174, proxy `/api`).

Points d'attention :

- Le fichier est réécrit par `JSON.stringify(…, null, 2)` : la mise en forme
  manuelle (objets sur une ligne) est perdue au premier enregistrement ; les
  champs vides sont retirés. `$schema` et `siteUrl` sont conservés.
- Le serveur n'importe que `src/domain/link/**` (DOM-free) : ne pas y mettre
  d'API navigateur, l'image admin ne copie que `src/domain`.
- **Upload d'image** (`POST /api/upload`, champs image et avatar) : le navigateur
  réduit à 1280 px et convertit en WebP (`admin/ui/image.ts`; GIF et SVG envoyés
  tels quels), le serveur commite dans `public/links/` sous un nom nettoyé, sans
  jamais écraser (`-2`, `-3`…) et renvoie `/links/x.webp`. C'est un commit
  **séparé** de celui de `links.json` (un run de pipeline de plus, annulé par le
  suivant grâce à la concurrence du workflow). Une image téléversée mais jamais
  référencée reste dans le dépôt.
- **Design** : Vibe Design (`vibe-design`, tarball de release GitHub en
  devDependency ; `vibeDesign({ app: "linktree-admin", themeKey:
"linktree-admin-theme" })` dans `vite.admin.config.ts`, la clé du thème est
  celle d'avant). Couleurs de données seulement dans `admin/ui/index.css`
  (`--c-link`, `--c-temp`, `--c-social`, `--c-featured`) ; les états passent
  par `--good`/`--warn`/`--bad`. Ne pas réintroduire l'ancienne charte
  (Figtree, `ink*`) dans l'admin : elle reste celle du **site public** (`src/`).
- **Centre de contrôle** : il montre `links.json` **tel qu'il est sur GitHub**
  (pas le brouillon). Indices (`control/analysis.ts`) : fraîcheur = 100 ×
  0,5^(jours depuis le dernier commit ÷ 30) ; santé = moyenne par lien (1,
  expiré/date illisible 0, sans image −0,5, fin < 7 j −0,25) ; régularité = part
  des 12 dernières semaines avec un commit de `links.json`.
- **Favicon** : `admin/ui/public/linktree.svg` (servi à `/linktree.svg`, utilisé
  par le tableau de bord Glance) et `apple-touch-icon.png` (180 px, rendu depuis
  le SVG). Le site public garde `/logo-blue.png`.
- Le suivi de déploiement est en mémoire : un redémarrage de l'admin pendant la
  pipeline perd le suivi (le site, lui, sera simplement à redéployer à la main).

## Domaine `link`

### Entités

- `Linktree { siteUrl?, profile, socials: Social[], links: Link[] }`
- `Profile { name, tagline?, description?, avatar }`
- `Social { platform: SocialPlatform, url, label? }`
- `Link { id, title, description?, url, image?, featured: boolean, expiresAt: number | null }`
  - `id` = `link-<index dans le JSON>` (clé React).
  - `expiresAt` est **déjà converti** en epoch ms ; la chaîne du JSON ne sort pas
    du domaine.

### Repository

`LinktreeRepository.get(): Linktree` — synchrone. Seule implémentation :
`BuildTimeLinktreeRepository`.

### Services

- `parseExpiry(value: string): number | null` — formats `YYYY-MM-DD` (visible
  toute la journée → expire le lendemain 00:00), `YYYY-MM-DDTHH:mm` (ou espace),
  ISO avec `Z`/`±HH:MM`. Sans fuseau explicite : **Europe/Paris**, changements
  d'heure gérés (`wallTimeToInstant` via `Intl.DateTimeFormat`). Date inexistante
  (`2026-02-30`) → `null`.
- `isExpired(link, now)` — vrai dès `now >= expiresAt`.
- `nextExpiry(links, now)` — prochaine échéance future ou `null`.
- `parseLinktree(raw, { assetExists? }): { ok: true, value } | { ok: false, errors: string[] }`
  — collecte **toutes** les erreurs, messages en français avec chemin
  (`links[2].expiresAt : …`).

### Use case

`new GetVisibleLinktree(repo).execute(now: Date): { linktree, refreshAt: number | null }`
— filtre les liens expirés, `refreshAt` = prochaine expiration parmi les visibles.

### Hook

| Hook                             | Rôle                                                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `useVisibleLinktree(): Linktree` | exécute le use case, reprogramme un `setTimeout` sur `refreshAt` (plafonné à 2³¹−1 ms) pour masquer un lien expiré sans rechargement |

## Domaine `video`

Encart « Dernière vidéo » entre les réseaux et les liens.

### Entité

- `Video { id, title, url, thumbnail: string | null, publishedAt: number, durationSeconds: number | null }`
  - `url` = `https://www.youtube.com/watch?v=<id>` ; `thumbnail` = meilleure
    taille dispo (`maxres` > `standard` > `high` > `medium` > `default`).

### Repository

`VideoRepository.listRecent(): Promise<Video[]>` — ordre quelconque. Seule
implémentation : `HttpVideoRepository(client: VideosFeedClient)`.

### Services

- `parseVideoFeed(raw): Video[]` — lit `raw.videos`, entrées plates
  (`videos-feed.json`) ou enveloppées n8n `{ json, pairedItem }` (`youtube-stats.json`), **tolérant** : une entrée
  sans `id`/`title`/`publishedAt` valide est ignorée, jamais d'exception.
- `parseIsoDuration("PT18M54S") → 1134` (`P1DT2H` géré, `PT`/`P` → `null`).
- `latestVideo(videos, now): Video | null` — plus récente, **Shorts exclus**
  (`durationSeconds <= 180`, `SHORT_MAX_SECONDS`), date future ignorée, durée
  inconnue conservée.

### Use case

`new GetLatestVideo(repo).execute(now: Date): Promise<Video | null>` — l'erreur
du repository remonte telle quelle.

### Hook

| Hook                                 | Rôle                                                                                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `useLatestVideo(): LatestVideoState` | `{ status: "loading" }` → `{ status: "ready", video, now }` ou `{ status: "none" }` (erreur réseau/flux vide, `console.warn`, encart masqué) |

### Endpoint

| Méthode | URL                 | Servi par                                                                                                                                                                                                                                             |
| ------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/videos-feed.json` | relais vers `https://aylabs.fr/videos-feed.json` : `server.proxy`/`preview.proxy` (Vite) ; `location =` (nginx) vers `${YOUTUBE_STATS_UPSTREAM}` — `https://aylabs.fr` par défaut, `http://aylabs-site` en prod (conteneur voisin, réseau `pangolin`) |

URL surchargeable par `VITE_VIDEOS_FEED_URL` (au build). Format :
`{ videos: [{ id, slug, title, publishedAt (ISO UTC), duration (PT29M11S), thumbnails: { maxres, high: { url } } }] }`,
généré **au build d'aylabs** depuis ses fiches `src/content/videos` (`vite/videosFeedPlugin.ts`).
Pourquoi pas `youtube-stats.json` (API YouTube via n8n, utilisé jusqu'au 2026-10-22) :
il ne voit pas les vidéos non répertoriées, et la « dernière vidéo » affichée était
fausse (la vidéo longue manquait, seul son Short de 57 s y figurait). Les fiches
programmées ont une date future : `latestVideo` les ignore jusqu'à leur sortie.

## Plugin Vite (`vite/linktreePlugin.ts`)

- `load("virtual:linktree")` : lit `links.json`, `parseLinktree` avec
  `assetExists` (chemin `/…` résolu dans `public/`), **lève une erreur → build en
  échec** si invalide, retire les liens déjà expirés, exporte le JSON.
- `transformIndexHtml` : remplace `<!-- linktree:head -->` dans `index.html` par
  `<title>`, description, Open Graph et Twitter tirés de `profile`. `og:image`,
  `og:url` et `canonical` seulement si `siteUrl` est renseigné (non défini
  aujourd'hui, domaine pas encore choisi).
- `configureServer` : en dev, modifier `links.json` invalide le module et
  recharge la page.

## Analytics (Aynalytics)

Auto-hébergé (dépôt `../aynalytics`), même intégration qu'aylabs.fr.
`initAynalytics()` (`src/shared/analytics/aynalytics.ts`, appelé dans `main.tsx`)
injecte `/_ay/sdk.js` puis `init({ persistence: "local", autoClicks: false,
outboundLinks: false })` : un `screen` au chargement, visites, visiteurs uniques
(13 mois), source, géoloc IP, contexte navigateur. **Clics suivis explicitement**
par un `onClick` qui appelle `src/shared/analytics/trackEvents.ts` (jamais de
`track("...")` en dur dans un composant) ; chaque `track` vide la file
aussitôt (keepalive).

| Fonction                | Événement       | Où                | Propriétés                                                                       |
| ----------------------- | --------------- | ----------------- | -------------------------------------------------------------------------------- |
| `trackLinkClick`        | `link_click`    | `LinkCard`        | `title`, `url`, `host`, `position` (1 = premier affiché), `featured`             |
| `trackSocialClick`      | `social_click`  | `SocialLinks`     | `network` (= `platform`), `url` (sans query), `placement: "socials"`             |
| `trackLatestVideoClick` | `youtube_click` | `LatestVideoCard` | `target: "video"`, `url`, `video_id`, `video_title`, `placement: "latest-video"` |

**Proxy** `location ^~ /_ay/` (`docker/nginx.conf.template`) →
`http://aynalytics-collector:8080` sur le réseau `pangolin`, résolu à la requête
(`${NGINX_LOCAL_RESOLVERS}`) : collector arrêté = 502 sur `/_ay/` seulement.
`X-Forwarded-For` complété pour la géoloc.

Variables GitHub (`vars.*`, pas secrets) passées en build-args :
`VITE_AYNALYTICS_SITE_KEY` (`ay_pk_...`, absente = inactif, cas du dev) et
`VITE_AYNALYTICS_URL` (facultative, `/_ay`).

## Design

Charte reprise de `../aylabs` (voir son `CLAUDE.md`, section Design) — jetons
déclarés dans `@theme` de `src/index.css` :

| Jeton          | Valeur    | Usage                           |
| -------------- | --------- | ------------------------------- |
| `brand`        | `#398FBA` | bordures au survol, monogrammes |
| `brand-bright` | `#5FB6DE` | accroche, « À la une », survols |
| `brand-deep`   | `#2a6d94` | réservé (boutons pleins)        |
| `ink`          | `#0C1319` | fond de page                    |
| `ink-soft`     | `#141F27` | fond des cartes                 |
| `ink-line`     | `#22323D` | bordures                        |

Polices : Figtree (texte) et Bricolage Grotesque (`font-display`, titres), Google
Fonts dans `index.html`. Utilitaires maison : `bg-grid` (trame du hero aylabs),
`animate-rise` (entrée décalée via la variable `--delay`). Pas de bibliothèque de
composants : Tailwind + `lucide-react`.

**Nouvel onglet** : cartes et icônes réseaux passent par `newTabProps(url)`
(`src/shared/newTabProps.ts`) → `target="_blank" rel="noopener noreferrer"`,
sauf `mailto:`/`tel:` qui restent dans l'onglet (sinon onglet vide laissé
derrière). Tout nouveau lien sortant doit l'utiliser.

**Avatar** : photo ronde (`rounded-full object-cover`, donc une photo carrée plein
cadre, pas un logo détouré) avec le badge `/logo-blue.png` en bas à droite, codé
en dur dans `ProfileHeader` (`BADGE_SRC`, pas dans `links.json`). Le logo a le
« AY » transparent → fond `bg-white` obligatoire ; `ring-4 ring-ink` fait la
découpe sur la photo.

Colonne unique `max-w-xl`. Deux variantes de carte dans `LinkCard` : compacte
(vignette 64/72 px) et `featured` (image 16:9 pleine largeur). Image absente ou
cassée (`onError`) → monogramme de l'initiale.

## Déploiement

| Fichier                         | Rôle                                                                                                                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/release.yml` | job `check` (lint, format, tests, build) sur push/PR ; job `docker-image` (matrice site + admin) sur push `main` et manuel → `ghcr.io/<owner>/linktree` et `…/linktree-admin` (`latest`, `sha-…`, date) |
| `Dockerfile`                    | `node:24-alpine` build → `nginx:stable-alpine` port 80, `HEALTHCHECK` wget                                                                                                                              |
| `docker/nginx.conf.template`    | fallback `index.html`, cache 1 an sur `/assets/`, `index.html` jamais en cache, en-têtes de sécurité, relais `/videos-feed.json` → `YOUTUBE_STATS_UPSTREAM`                                             |
| `docker-compose.yml`            | service `linktree`, port `${LINKTREE_PORT:-8082}:80` (8080/8081 = stack aylabs)                                                                                                                         |

## Commandes

`npm run dev` · `npm run build` (`tsc -b && vite build`) · `npm test` (vitest,
98 tests) · `npm run lint` · `npm run format` / `format:check` · `npm run check`
(tout, comme la CI) · `npm run dev:admin` / `build:admin` / `start:admin` (admin).

## Points d'attention

- **Clés inconnues refusées** dans `links.json` : volontaire. Une faute de frappe
  (`expireAt`) rendrait sinon un lien temporaire permanent, en silence. Ajouter un
  champ = le déclarer dans `checkKeys` de `parseLinktree.ts` **et** dans
  `links.schema.json`.
- **Double filtrage des expirations** : au build (le lien n'est pas dans le
  bundle) et à l'affichage (le site peut rester des semaines sans rebuild). Ne pas
  supprimer l'un des deux. Un lien qui expire entre deux builds reste présent dans
  le JS servi, simplement masqué.
- **Fuseau fixe Europe/Paris** : ne jamais parser les dates avec `new Date("…")`
  sans fuseau — le runner CI est en UTC, le visiteur dans son fuseau.
- **Extensions `.ts` obligatoires** dans les imports de `vite.config.ts`,
  `vite/` et `src/domain/link/services/` : ces fichiers sont chargés avec la
  config Vite, et Vite 8 avertit (futur `configLoader: 'native'`) sinon. Le
  domaine doit aussi rester **sans API DOM** (il tourne dans Node au build).
- **lucide-react ≥ 1 n'a plus d'icônes de marques** (YouTube, Instagram,
  GitHub…) : tracés SVG en dur dans `SocialIcon.tsx`. Nouvelle plateforme =
  `SOCIAL_PLATFORMS` (entité) + `ICONS` (`SocialIcon.tsx`) + `PLATFORM_LABELS`
  (`platformLabels.ts`) + `enum` de `links.schema.json`.
- **Animations et survol** : `animate-rise` anime `transform`, le survol utilise
  `translate` (propriété distincte en Tailwind 4) — sinon le `fill-mode: both`
  de l'animation écraserait le décalage au survol.
- **Captures headless** : Edge/Chrome headless impose ~500 px de largeur minimale ;
  pour vérifier le mobile, charger la page dans une `<iframe>` de 320/375 px
  servie depuis la même origine.
- **`links.json` est exclu de Prettier** (`.prettierignore`) : il est édité à la
  main, souvent depuis l'éditeur web de GitHub, et une indentation décalée faisait
  échouer `format:check` en CI (2026-09-18) alors que le JSON était valide. Sa
  validité est contrôlée par le build, pas par Prettier. Ne pas le réintégrer.
- **aylabs.fr n'envoie pas d'en-tête CORS** : ne jamais `fetch`
  `https://aylabs.fr/videos-feed.json` depuis le navigateur, passer par
  `/videos-feed.json` (relais). Le fichier distant n'est mis à jour qu'à la
  reconstruction de l'image aylabs (ajout d'une fiche vidéo).
- **`YOUTUBE_STATS_UPSTREAM` garde son ancien nom** alors qu'il sert
  `videos-feed.json` : le compose Dockhand du serveur le définit
  (`http://aylabs-site`). Le renommer casserait le relais en prod.
- **nginx est un gabarit** (`/etc/nginx/templates/`, `envsubst` au démarrage) :
  `NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1` (Dockerfile) fournit
  `${NGINX_LOCAL_RESOLVERS}` depuis `/etc/resolv.conf`. `proxy_pass` passe par
  une variable pour résoudre `aylabs.fr` à la requête : un nom en dur est résolu
  au démarrage et nginx refuse de démarrer si le DNS n'est pas prêt. Seules les
  variables d'environnement **définies** sont substituées (`$uri` reste intact) —
  ne pas créer de variable d'env portant le nom d'une variable nginx.
- **Relais en prod = conteneur voisin** : le compose du serveur (stack aylabs,
  réseau externe `pangolin`) définit `YOUTUBE_STATS_UPSTREAM=http://aylabs-site`
  — HTTP interne, ni Internet ni TLS, nom résolu par le DNS Docker
  (`127.0.0.11`, repris de `/etc/resolv.conf`). La variable doit rester définie
  (défaut `https://aylabs.fr` dans le Dockerfile) : non définie, `envsubst`
  laisserait `${YOUTUBE_STATS_UPSTREAM}` en clair et nginx ne démarrerait pas.
- **`proxy_ssl_verify_depth 4`** pour l'upstream HTTPS : le défaut nginx (1)
  est trop court pour la chaîne Let's Encrypt d'aylabs.fr (aylabs.fr → YR1 →
  Root YR → ISRG Root X1). Sinon : `upstream SSL certificate verify error:
(20:unable to get local issuer certificate)` et 502 (2026-09-18). Ne pas
  désactiver `proxy_ssl_verify` pour « réparer ».
- **Pureté du rendu** (`react-hooks/purity`) : pas de `Date.now()` dans un
  composant ; l'instant de référence de « Publiée hier » vient du hook (`now`).
- `.gitattributes` force LF : Prettier (`endOfLine: lf`) échouerait sinon en
  `format:check` sur un checkout Windows en CRLF.
- Paquet GHCR créé **privé** au premier push : le rendre public ou
  `docker login ghcr.io` sur le serveur.
