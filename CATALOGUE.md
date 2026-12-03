# UI Regression Detector : catalogue complet (v2.0)

Détecter les changements d’interface que les tests fonctionnels ne voient pas : un bouton qui change de couleur, un prix qui se décale, un pied de page cassé.

Le projet a deux parties qui fonctionnent ensemble ou séparément :

| Partie | Rôle | Obligatoire ? |
|--------|------|---------------|
| **Extension Chrome** | Capture des snapshots (écran, HTML, CSS) et analyse des différences dans un dashboard. Tout reste dans le navigateur. | Oui |
| **Hub** (`server/`) | API et dashboard web qui reçoivent les captures de l’extension, de Playwright ou d’un script de CI, les comparent et gardent l’historique. | Non, optionnel |

---

## 1. Extension Chrome

### 1.1 Capture

| Fonctionnalité | Détail |
|----------------|--------|
| Capture de l’écran visible | Image PNG de la zone visible de l’onglet. |
| Capture de la page entière | La page est parcourue de haut en bas et assemblée en une seule image. Les éléments fixes (en-têtes collants) sont masqués entre les morceaux pour ne pas être répétés. Limite de sécurité de la taille du canvas, et indicateurs `fullPageFailed` / `fullPageTruncated` si la capture est incomplète. |
| Cadence sûre | Au moins 600 ms entre deux captures (limite de l’API Chrome). |
| Stabilité | Animations gelées, attente du chargement des polices et des images avant la capture. |
| Structure | HTML complet nettoyé, doctype, nombre d’éléments (boutons, liens, scripts, champs, images). |
| Style | Règles CSS intégrées et externes, styles calculés des éléments clés (`body`, `header`, `nav`, `main`, `footer`, `h1`, `button`...) et des éléments `[data-testid]`. |
| Contexte | URL, domaine, titre, taille de la fenêtre, ratio de pixels, position de défilement. |
| Redaction | Valeurs des mots de passe et des champs cachés, jetons CSRF retirés du HTML stocké. |
| Rétention | Les 30 derniers snapshots de chaque page sont conservés. Compteur affiché sur l’icône. |
| Permissions minimales | `activeTab`, `scripting`, `storage`, `unlimitedStorage`. Le script de page n’est injecté qu’au moment de la capture. Aucune permission d’hôte. |

### 1.2 Popup (icône de la barre d’outils)

| Fonctionnalité | Détail |
|----------------|--------|
| Prise de snapshot | Étiquette libre, case « Capture Full Page », bouton **Take Snapshot Now**. |
| Contrôle rapide | Pourcentage de différence approximatif entre les deux derniers snapshots, avec miniatures. |
| Historique de la page | Liste des snapshots de la page courante (y compris ceux des autres environnements du groupe). |
| Accès direct | Ouvre le dashboard complet sur la page courante. |
| **Hub sync** | Section repliable : URL du hub, clé API, règle d’étiquette, bouton **Local demo**, **Test connection**, **Save**. |

### 1.3 Dashboard d’analyse

| Fonctionnalité | Détail |
|----------------|--------|
| Navigation | Filtre par domaine, recherche par titre ou étiquette, timeline des snapshots de chaque page. |
| Choix de la comparaison | Baseline (A) = référence, Current (B) = version testée. |
| Portée | **Viewport** (zone visible) ou **Full Page** (page entière). Tout est recalculé selon la portée. |
| Verdict | Pourcentage de pixels modifiés et verdict PASS / MINOR_DIFF / REGRESSION. |
| 4 vues visuelles | **Side-by-Side**, **Slider Wipe** (rideau glissant), **Diff Mask** (pixels modifiés en rose avec cadre englobant), **Onion Skin** (fondu réglable entre A et B). |
| Diff du HTML | Algorithme de Myers, un tag par ligne, scripts et nonces retirés, longues zones inchangées repliées. Vues **Unified** et **Split**. |
| Diff du CSS | Changements de propriétés clés (typographie, couleurs, marges, `display`, `position`) par élément. |
| Métadonnées | Comparaison des compteurs d’éléments, de la fenêtre et de la page. |
| Rapport HTML | **Export HTML Report** : un fichier autonome (captures incluses) à joindre à un ticket. |
| Sauvegarde | **Export JSON** de tous les snapshots et **Import** (validé et nettoyé). **Clear Data** pour tout effacer. |

### 1.4 Réduction des faux positifs et décision

| Fonctionnalité | Détail |
|----------------|--------|
| Tolérance | Curseur de tolérance de couleur par pixel. |
| Zones ignorées | **Maj + glisser** sur le Diff Mask pour exclure publicités, horloges, carrousels. Mémorisées par page, effaçables avec **Clear ignored regions**. |
| Baseline « Golden » | Épingler n’importe quel snapshot comme référence de la page (**☆ Golden**). |
| **Approve as new baseline** | Un clic dans la bannière de résumé : le snapshot B devient la référence par défaut. |
| Avertissements de taille | Alerte si les deux images n’ont pas la même largeur ou si la portée est Viewport. |
| Images volumineuses | Comparaison à taille réduite (marquée « approximative ») pour rester fluide. |

### 1.5 Environnements (même application, plusieurs systèmes)

| Fonctionnalité | Détail |
|----------------|--------|
| Groupes d’environnements | **🌐 Environments…** : des domaines qui ne diffèrent que par un nom d’environnement sont proposés automatiquement, ou créés à la main. Rien n’est paramétré en dur. |
| Fusion à la lecture | Une même page (chemin + paramètres) sur plusieurs domaines devient une seule entrée, avec des badges d’environnement. Les anciens snapshots sont fusionnés sans être réécrits. |
| Comparaison par défaut | *Other environment* (système contre système) ou *Previous snapshot* (avant/après sur le même système). |
| Masquage des hôtes | Dans le diff HTML, les noms d’hôte sont remplacés par `{env-host}` pour ne pas noyer les vraies différences. |

---

## 2. Hub

### 2.1 Fonctionnalités

| Fonctionnalité | Détail |
|----------------|--------|
| API HTTP | Réception d’une capture, comparaison immédiate, timeline, comparaison de deux snapshots, approbation de baseline, notes. |
| Comparaison | Chaque capture est comparée à la précédente **et** à la baseline approuvée (bibliothèque `pixelmatch`). Le verdict suit la baseline quand elle existe. |
| Première capture | Elle devient automatiquement la baseline de la page (verdict `NEW`). |
| Identité d’une page | `pageKey` indépendant de l’hôte (fourni, ou déduit du chemin et des paramètres de l’URL). |
| Étiquette (`label`) | Texte libre : environnement, branche, numéro de build... Rien n’est imposé. |
| Historique | Les snapshots ne sont jamais modifiés ni supprimés : la timeline est le journal des changements. Seules la baseline et les notes changent. |
| Date de capture | `capturedAt` facultatif, ignoré s’il est invalide, futur ou plus vieux que 5 ans. |
| Authentification | Clé API par projet, portées `read` / `write`, stockée hachée (SHA-256) et affichée une seule fois. |
| Dashboard web | Pages et dernier verdict, timeline avec marqueur « baseline », comparaison A/B (côte à côte, image de différence, fondu), approbation, notes, **rafraîchissement automatique** avec surlignage des nouveaux snapshots. |
| Mode démo | `npm run demo` : clé fixe, historique d’exemple (12 snapshots sur 4 pages), page de démo servie en http. |
| Simulation de test | `npm run demo:push` envoie une capture comme le ferait un test automatisé. |
| Client Playwright / CI | `server/clients/urd-client.js` : `snapshotPage(page, 'étape')` fait échouer le test sur REGRESSION. |
| Synchronisation de l’extension | Envoi après chaque capture, file d’attente avec nouvelle tentative si le hub est injoignable. L’extension fonctionne toujours seule. |

### 2.2 Stockage interchangeable

| Couche | Options | Variable |
|--------|---------|----------|
| Base de données | Fichier JSON local (par défaut), PostgreSQL, mémoire (tests) | `URD_DB`, `DATABASE_URL` |
| Images | Disque local (par défaut), Supabase Storage | `URD_STORAGE` |
| Hébergement | Node local, Docker, serveur interne | n/a |

Passer d’une option à l’autre ne demande que des variables d’environnement.

### 2.3 Référence de l’API

Toutes les routes, sauf `/v1/health`, demandent `Authorization: Bearer <clé>` (ou `X-API-Key`).

| Méthode | Route | Rôle |
|---------|-------|------|
| GET | `/v1/health` | État du serveur, type de base et de stockage |
| GET | `/v1/whoami` | Projet et portées de la clé |
| POST | `/v1/snapshots` | Envoyer une capture (PNG) et obtenir le verdict |
| GET | `/v1/snapshots/:id` | Un snapshot avec ses résultats |
| GET | `/v1/snapshots/:id/image` | L’image PNG |
| PATCH | `/v1/snapshots/:id` | Ajouter une note |
| GET | `/v1/timeline?pageKey=&label=&limit=` | Historique d’une page, du plus récent au plus ancien |
| GET | `/v1/pages` | Toutes les pages et étiquettes avec le dernier verdict |
| GET | `/v1/compare?a=&b=[&format=png]` | Comparer deux snapshots (JSON ou image de différence) |
| POST | `/v1/baselines` | Approuver un snapshot comme baseline |

### 2.4 Commandes (dans `server/`)

| Commande | Effet |
|----------|-------|
| `npm run demo` | Démarre le hub avec la clé `urd_demo_key` et l’historique d’exemple |
| `npm run demo:push` | Simule un test : `-- base` (PASS), `-- minor` (MINOR_DIFF), `-- broken` (REGRESSION), page par défaut `/login` |
| `npm run demo:reset` | Supprime les données locales |
| `npm start` | Démarre le hub sans données de démo |
| `npm run create-key -- <projet> <nom>` | Crée une clé API |
| `npm run migrate` | Crée les tables PostgreSQL |
| `npm test` | Lance les tests du hub |

### 2.5 Configuration

| Variable | Défaut | Rôle |
|----------|--------|------|
| `PORT` | `8787` | Port HTTP |
| `URD_DATA_DIR` | `./data` | Dossier de la base fichier et des images |
| `URD_DB` | `file` | `file`, `postgres` ou `memory` |
| `URD_STORAGE` | `local` | `local` ou `supabase` |
| `URD_MAX_BODY_BYTES` | 25 Mo | Taille maximale d’une requête |
| `URD_CORS_ORIGIN` | `*` | Origines autorisées |
| `URD_DIFF_THRESHOLD` | `0.1` | Tolérance de couleur par pixel |
| `URD_REGRESSION_PERCENT` | `0.2` | Seuil de régression en % de pixels |

---

## 3. Verdicts

| Verdict | Signification |
|---------|---------------|
| `NEW` | Première capture de la page et de l’étiquette : elle devient la baseline. |
| `PASS` | Aucun pixel modifié. |
| `MINOR_DIFF` | Moins de 0,2 % de pixels modifiés. |
| `REGRESSION` | 0,2 % ou plus de pixels modifiés. |

Si les deux images n’ont pas la même taille, la zone en trop compte comme modifiée.

---

## 4. Sécurité et vie privée

- **Local par défaut** : sans synchronisation, l’extension ne contacte aucun serveur.
- **Synchronisation facultative** : uniquement si elle est activée, la capture pleine page, l’URL, le titre et la taille de fenêtre sont envoyés au hub choisi. Le HTML et le CSS ne sont pas envoyés.
- **Données affichées** : les captures montrent ce qui est visible à l’écran. À traiter comme sensibles.
- **Pas d’injection** : les valeurs stockées ne sont jamais interprétées comme du HTML (dans l’extension comme dans le dashboard du hub), seules les images raster et les liens http(s) sont acceptés, l’import est validé.
- **Clés** : hachées côté hub, une clé = un projet. Pas de limitation de débit ni de gestion d’utilisateurs pour l’instant.
- **Clé de démo** : `urd_demo_key` est publique et réservée au local. Ne jamais exposer un hub lancé avec `npm run demo` sur un réseau.

---

## 5. Qualité

| Élément | État |
|---------|------|
| Tests de l’extension | 33 (diff de texte, groupes d’environnements, helpers, synchronisation) |
| Tests du hub | 13 (API, baseline, verdicts, base fichier, historique de démo) |
| Linter | Aucun avertissement |
| Intégration continue | Lint, tests de l’extension et du hub, et création du paquet de l’extension à chaque envoi |
| Vérifié en conditions réelles | Hub démarré pour de vrai : historique de démo, redémarrage avec persistance, envoi depuis le code de l’extension (verdicts NEW, PASS, REGRESSION, file d’attente, mauvaise clé) |

---

## 6. Limites connues

- Seul le format PNG est accepté par le hub.
- Pas de gestion d’utilisateurs, de clés dans le dashboard ni de limitation de débit.
- L’extension n’affiche pas encore la timeline partagée du hub (elle l’envoie seulement).
- Le diff du HTML et du CSS n’existe que dans l’extension, pas dans le hub.
- Le client Playwright est fourni et testé par un script de simulation, pas avec une vraie installation de Playwright. La commande Cypress n’existe pas encore.
- Les polices et l’anti-crénelage varient d’une machine à l’autre : comparer des captures prises sur la même configuration.
- Une capture pleine page très longue peut être tronquée (limite de taille du canvas).

## 7. Feuille de route

1. Commande Cypress et exemple de pipeline CI qui échoue sur régression.
2. Envoi direct des images vers le stockage (plus de limite de taille de requête).
3. Gestion des clés, des projets et des utilisateurs depuis le dashboard.
4. Timeline du hub affichée dans l’extension.
5. Diff HTML et CSS côté hub.
6. Limitation de débit, quotas et rétention configurable.

---

## 8. Structure du dépôt

```
manifest.json            Configuration de l’extension (Manifest V3)
background/              Service worker : capture, rétention, envoi au hub
content/                 Script injecté : extraction du DOM, du CSS, de la fenêtre
popup/                   Fenêtre de l’icône : capture, contrôle rapide, Hub sync
dashboard/               Dashboard d’analyse de l’extension
utils/                   Base IndexedDB, diffs, environnements, synchronisation (hub.js)
tests/                   Tests de l’extension
demo/sample-app.html     Page de démonstration avec boutons de simulation
server/                  Le hub
  src/core/              API, authentification, comparaison PNG
  src/adapters/          Bases (fichier, PostgreSQL, mémoire) et stockages (disque, Supabase)
  src/seed.js            Historique de démonstration
  public/                Dashboard web du hub
  clients/               Client pour Playwright et la CI
  scripts/               demo, demo:push, demo:reset, create-key, migrate
  tests/                 Tests du hub
DEMO.md                  Guide de démonstration pas à pas
```
