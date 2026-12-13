<div align="center">

<img src="admin/ui/public/linktree.svg" alt="" width="72" />

# Linktree AyLabs

**La page de liens d’[aylabs.fr](https://aylabs.fr), et son admin.**<br/>
Tout le contenu tient dans `links.json` ; l’admin le modifie, commit sur `main`, attend la pipeline puis redéploie.

[![Check & publish image](https://github.com/AymericLeFeyer/linktree/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/AymericLeFeyer/linktree/actions/workflows/release.yml)
![Node ≥ 24](https://img.shields.io/badge/node-%E2%89%A5%2024-417e38?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-2b4593?logo=typescript&logoColor=white)
![Auto-hébergé](https://img.shields.io/badge/auto--h%C3%A9berg%C3%A9-Docker%20%2B%20GHCR-2f7a4d?logo=docker&logoColor=white)
[![Vibe Design](https://img.shields.io/badge/Vibe%20Design-1.6.0-0ea5e9)](https://github.com/AymericLeFeyer/vibe-design)

<br/>

<img src=".github/assets/controle.png" alt="Admin : centre de contrôle avec le scan de l’arbre de liens, « En bref » et les trois indices" width="900" />

</div>

Page de liens aux couleurs d'[aylabs.fr](https://aylabs.fr). Tout le contenu est
dans **`links.json`** : on le modifie (à la main ou depuis l’[admin](#interface-dadmin)),
on pousse sur `main`, une nouvelle image Docker est publiée sur GHCR.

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
« salle de contrôle », sombre, clair ou celui du système). Elle lit
`links.json` sur GitHub, commit les modifications sur `main` avec le compte de
la personne connectée, attend la pipeline puis redéploie la stack Dockhand du
site (si configurée).

- **Contrôle** (accueil) : le centre de contrôle, détaillé ci-dessous.
- **Liens** : ajout, ordre, titre, description, URL, image (URL, chemin de
  `public/` ou téléversement, réduite à 1280 px et convertie en WebP), à la
  une, date de fin avec sa traduction en clair (« Disparaît le… (Paris) »).
- **Profil** : nom, accroche, description, avatar.
- **Réseaux** : les icônes sous le profil, avec leur ordre et un libellé
  facultatif.

Les pages d’édition partagent une barre « Enregistrer et publier » : un commit
de `links.json` (une image téléversée a déjà son propre commit dans
`public/links/`), puis le suivi de la pipeline et du redéploiement, aussi
visible dans le menu (« Publication »).

### Le centre de contrôle

`links.json` tel qu’il est sur GitHub (pas les modifications en cours), lu
d’un coup d’œil.

**Le scan de l’arbre.** Le profil au centre, les réseaux en orbite autour, les
liens au bout de branches, numérotés dans l’ordre du site. Couleur d’un lien :
bleu = permanent, violet = temporaire (avec date de fin), anneau rose = à la
une, nœud en pointillés = sans image, arc autour du nœud = temps qui reste
avant la fin, rouge avec branche en pointillés = expiré mais encore dans le
fichier. L’anneau extérieur prend la couleur de la dernière pipeline (vert = publiée, rouge = échec). Autour, huit étiquettes :
en ligne, temporaires, expirés, sans image, profil, réseaux, à la une,
publication. Un clic sur une étiquette (ou sur un lien) ouvre une fenêtre HUD
avec le détail et un raccourci vers la page à modifier ; le survol éclaire les
éléments concernés du scan.

**En bref.** Une pastille par sujet, avec son état (Bien, À surveiller, Échec…) ;
un clic ouvre la zone correspondante du scan (une fenêtre sur téléphone) :

| Pastille         | Ce qu’elle dit                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| Publication      | Dernière pipeline sur `main` (verte, en cours, en échec), dernier commit de `links.json` et son auteur |
| Échéances        | Prochain lien à disparaître, quand, et combien d’autres liens temporaires suivent                      |
| Nettoyage        | Liens expirés encore dans le fichier (déjà masqués) ; dates illisibles, qui feraient échouer le build  |
| Images           | Liens affichés sans image (la carte montre alors l’initiale du titre)                                  |
| Profil & réseaux | Nombre de réseaux et de plateformes couvertes, champs du profil vides                                  |

**Les indices** (sur 100 ; un clic sur la jauge ouvre la carte qui détaille le
calcul avec les chiffres du moment) :

| Indice     | Calcul                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fraîcheur  | Demi-vie de 30 jours depuis le dernier commit de `links.json` : 100 × 0,5^(jours ÷ 30). 100 = modifié aujourd’hui, 50 = il y a 30 jours          |
| Santé      | Chaque lien vaut 1 : expiré (encore dans le fichier) ou date illisible = 0, sans image = −0,5, fin dans moins de 7 jours = −0,25 ; moyenne × 100 |
| Régularité | Part des 12 dernières semaines (du lundi au dimanche) avec au moins un commit de `links.json`                                                    |

En bas : les commits de `links.json` par semaine sur 12 semaines, la durée des
dernières pipelines (rouge = échec, gris = annulée), la prochaine échéance et
la dernière modification. Ces chiffres viennent de l’API GitHub
(`/api/activity` : historique de `links.json` et runs du workflow), en lecture
seule.

### En images

<table>
<tr>
<td width="50%"><img src=".github/assets/hud.png" alt="Scan de l’arbre avec la fenêtre HUD « Temporaires » ouverte : liens à date de fin et prochaine disparition" /></td>
<td width="50%"><img src=".github/assets/indice.png" alt="« En bref » et la carte de l’indice de santé des liens, avec son calcul" /></td>
</tr>
<tr>
<td colspan="2"><img src=".github/assets/liens.png" alt="Liens : édition de chaque lien (titre, URL, image, date de fin, à la une), avec son état" /></td>
</tr>
<tr>
<td><img src=".github/assets/profil.png" alt="Profil : nom, accroche, description et avatar" /></td>
<td><img src=".github/assets/reseaux.png" alt="Réseaux : plateforme, URL et libellé de chaque icône sous le profil" /></td>
</tr>
<tr>
<td><img src=".github/assets/controle-clair.png" alt="Centre de contrôle en thème clair" /></td>
<td align="center"><img src=".github/assets/connexion.png" alt="Écran de connexion : « Se connecter avec GitHub »" /></td>
</tr>
</table>

<p align="center"><img src=".github/assets/mobile-controle.png" alt="Centre de contrôle sur téléphone" width="300" /></p>

Sur téléphone, la navigation passe en bas de l’écran et les étiquettes du scan
se rangent sous le visuel.

Les captures sont faites sur un linktree de démonstration inventé (« Atelier
Brindille »), avec une API GitHub simulée.

### Connexion GitHub

Réservée aux comptes ayant le **droit d'écriture** sur le dépôt ; toutes les
écritures se font avec leur propre jeton, qui ne quitte jamais le serveur
(cookie de session `HttpOnly` chiffré en AES-256-GCM, valable 8 h).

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

### Variables d’environnement

| Variable               | Défaut                    | Rôle                                                                                                                   |
| ---------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `GITHUB_CLIENT_ID`     | — (obligatoire)           | Client ID de l'OAuth App GitHub                                                                                        |
| `GITHUB_CLIENT_SECRET` | —                         | Secret de l'OAuth App : avec `APP_URL`, connexion par bouton (Web Application Flow). Absent : repli sur le Device Flow |
| `APP_URL`              | —                         | URL publique, sans slash final (prod : `https://linktree-admin.lefeyer.fr`, valeur par défaut du compose)              |
| `SESSION_SECRET`       | dérivée du secret OAuth   | Clé du cookie de session (`openssl rand -base64 48`, dérivation HKDF sinon). La changer déconnecte tout le monde       |
| `GITHUB_REPO`          | `AymericLeFeyer/linktree` | Dépôt qui porte `links.json`                                                                                           |
| `GITHUB_BRANCH`        | `main`                    | Branche lue et modifiée                                                                                                |
| `GITHUB_WORKFLOW`      | `release.yml`             | Workflow dont on attend la fin avant de redéployer                                                                     |
| `DOCKHAND_URL`         | —                         | Dockhand à appeler pour redéployer le site ; absent = on s'arrête une fois l'image publiée                             |
| `DOCKHAND_STACK`       | `linktree`                | Stack Dockhand du site                                                                                                 |
| `DOCKHAND_ENV`         | `1`                       | Environnement Dockhand                                                                                                 |
| `PORT`                 | `8083`                    | Port du serveur de l'admin                                                                                             |

Déploiement : `docker-compose.admin.yml` (stack `linktree-admin`, image
`ghcr.io/aymericlefeyer/linktree-admin`, port `LINKTREE_ADMIN_PORT`, 8083 par
défaut). Détails dans `CLAUDE.md`.

## Développement

```bash
npm install
npm run dev            # site : http://localhost:5173 — recharge à chaque modification de links.json
npm run dev:admin-api  # admin, API sur :8083 (lit .env : GITHUB_CLIENT_ID…)
npm run dev:admin      # admin, interface : http://localhost:5174 (proxy /api/ → :8083)
npm run check          # lint + format + tests + build du site et de l'admin, comme la CI
```

## Déploiement

`.github/workflows/release.yml`, à chaque push sur `main` : vérifications puis
images `ghcr.io/aymericlefeyer/linktree` (le site) et
`ghcr.io/aymericlefeyer/linktree-admin` (l'admin), tags `latest`, `sha-…`, date. Les pull
requests passent les vérifications sans publier d'image.

Sur le serveur :

```bash
docker compose pull && docker compose up -d   # port 8082 par défaut (LINKTREE_PORT)
```

Le premier push crée le paquet GHCR en **privé** : le rendre public dans
_GitHub › Packages › linktree › Package settings_, ou faire un
`docker login ghcr.io` sur le serveur.
