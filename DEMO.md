# Guide de démo DevDays (6 à 7 minutes)

Tout se passe **en local** : rien à déployer, aucun compte nécessaire.

## Avant la présentation (15 minutes, la veille)

1. **Récupérer la bonne branche et installer**
   ```bash
   cd /d/rhenus-devdays-project
   git checkout v2.0.0-devdays && git pull
   npm install
   cd server && npm install
   ```
2. **Tester que tout passe** : `npm test` à la racine (attendu : 33 tests OK) puis `npm test` dans `server/` (attendu : 13 OK).
3. **Charger l'extension** : `chrome://extensions` > *Mode développeur* > *Charger l'extension non empaquetée* > dossier racine (celui qui contient `manifest.json`). Si elle est déjà chargée, clique sur *recharger*. Épingle l'icône.
4. **Répéter la démo une fois en entier** (voir plus bas), puis remettre à zéro :
   - extension : dashboard > *Clear Data* (supprime les snapshots locaux),
   - hub : `npm run demo:reset` dans `server/`.
5. **Plan B** : fais une courte vidéo de la démo qui marche. Si le réseau ou Chrome fait des siennes, tu la montres.

> Rien n'a besoin d'Internet : le hub, le dashboard et la page de démo tournent sur `localhost`.

## Lancer la démo (le jour J)

Terminal 1 (laisse-le ouvert) :
```bash
cd /d/rhenus-devdays-project/server
npm run demo
```
Il affiche `http://localhost:8787` et la clé `urd_demo_key`. Au premier lancement, il crée un historique d'exemple (12 snapshots sur 4 pages).

Ouvre dans Chrome :
- le dashboard du hub : `http://localhost:8787` (clé `urd_demo_key`), sur un 2e écran ou un autre onglet,
- la page de démo : `http://localhost:8787/demo/sample-app.html`.

Dans le popup de l'extension, ouvre **Hub sync**, clique **Local demo**, **Test connection** (doit afficher « Connected »), puis **Save**.

## Déroulé

### 1. Le problème (30 s)
« Quand on modifie du CSS ou du code, une page peut changer sans que personne ne le voie : un bouton qui change de couleur, un prix qui se décale. Les tests classiques ne le détectent pas. »

### 2. L'extension seule (2 min)
1. Sur la page de démo, clique sur l'icône, nom `Baseline`, **Take Snapshot Now**.
2. Clique sur **🎨 Change Button Color**, puis un 2e snapshot nommé `Après modif`.
3. **Open Full Regression Dashboard** : montre le pourcentage et le verdict, puis les 4 vues (*Slider Wipe* est la plus parlante, puis *Diff Mask*).
4. Montre le diff HTML et les changements CSS : « on voit **quelle ligne de code** a provoqué le changement visuel ».
5. Passe en **Full Page** et utilise **📜 Modify Footer** pour montrer qu'une régression sous la ligne de flottaison est aussi détectée.

### 3. Accepter un changement voulu (30 s)
« Si le changement est voulu, un clic : **✓ Approve as new baseline**. Les prochains snapshots seront comparés à cette nouvelle référence. »

### 4. Le hub : l'historique partagé (2 min)
1. Montre que le popup a affiché `Hub: ...` après chaque capture.
2. Va sur le dashboard du hub : tes snapshots sont arrivés (avec la mise à jour automatique).
3. Ouvre la page **/checkout** (label `staging`) : montre la **timeline** : *NEW* > *PASS* > *MINOR_DIFF* > *REGRESSION* > baseline approuvée > *PASS*.
4. Compare deux snapshots avec **A** et **B** : *Side by side*, *Difference*, *Blend*.
5. Montre **/checkout** avec le label `qa` : « on compare le même écran sur deux systèmes ».

### 5. L'automatisation (1 min)
Dans le dashboard du hub, ouvre la page **/login** (label `staging`) : 3 snapshots, tous PASS. Garde-la visible et ouvre un 2e terminal :
```bash
cd /d/rhenus-devdays-project/server
npm run demo:push -- broken
```
Le terminal affiche `REGRESSION` (environ 2 % des pixels) et **la ligne apparaît toute seule** dans le dashboard de `/login`, surlignée quelques secondes. Puis :
```bash
npm run demo:push -- base      # PASS
npm run demo:push -- minor     # MINOR_DIFF (0,06 %)
```
(Par défaut la page est `/login`. Sur `/checkout` c'est volontairement l'inverse : sa baseline approuvée est le redesign.)
« Avec Playwright, c'est `urd.snapshotPage(page, 'checkout')` : si la page a régressé, **le test échoue**. »

### 6. Architecture et suite (30 s)
- Extension et hub : **local d'abord**, la synchronisation est optionnelle.
- Le hub est portable : un fichier en local aujourd'hui, PostgreSQL et un serveur interne ensuite, **seules les variables d'environnement changent**.
- Suite prévue : commande Cypress, envoi direct des images, gestion des clés et des équipes.

## Si quelque chose ne marche pas

| Problème | Solution |
|----------|----------|
| `Cannot reach hub` dans le popup | `npm run demo` n'est pas lancé, ou un autre port est utilisé (`PORT=...`). |
| `Port 8787 is already in use` | Un ancien hub tourne : ferme son terminal, ou lance avec `PORT=8790 npm run demo` (puis change l'URL dans le popup). |
| Dashboard vide | `npm run demo:reset` puis `npm run demo` pour recréer l'historique. |
| Le snapshot échoue sur une page | Pages système (`chrome://...`) et Chrome Web Store ne sont pas capturables. Utilise la page de démo. |
| Capture pleine page trop lente | Décoche *Capture Full Page* pour la démo. |
| « Image too large » | Ne devrait pas arriver en local (limite 25 Mo). Décoche *Capture Full Page*. |
| Tout est bloqué | Plan B : la vidéo. |

## À ne pas oublier
- Ne projette pas ton écran avec des données sensibles : les snapshots contiennent ce qui est visible à l'écran.
- La clé `urd_demo_key` est publique, c'est une clé de démo : n'expose jamais ce hub sur un réseau.
