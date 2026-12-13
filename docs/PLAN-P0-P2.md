# Plan détaillé P0 → P2 — projet « Mes tâches »

> **Document historique.** Ce plan décrit la trajectoire de mise à niveau du prototype et est conservé pour traçabilité. Voir le [README](../README.md) pour l’état courant.

**Objectif** : transformer le prototype audité en application fiable, accessible et maintenable, sans framework ni dépendance runtime.

**Référence** : `AUDIT.md` décrit l’état initial conservé localement dans `OLD/` (archive non publiée).

**État d’exécution** : l’ensemble des lots P0 → P2 est implémenté dans la version courante. Le détail des livrables figure dans `README.md` ; les tests `node:test` couvrent le cœur et le serveur. Les éléments volontairement repoussés (échéances, onboarding, thème manuel, aide `?`, drag tactile) restent listés comme backlog dans `AMELIORATIONS-20.md`.

---

## Principes

- Aucune dépendance runtime : HTML/CSS/JS natif + serveur Node.
- Pas de refonte visuelle : conservation de l’identité actuelle.
- Lots livrables et testables indépendamment.
- Persistance en lecture-modification-écriture sérialisée + événement `storage`.
- Undo par journal d’actions inverses.
- Filtres ARIA en groupe de boutons `aria-pressed`.
- Édition avec bouton crayon et contrôles ✓ / ✕.
- Réordonnancement par menu Monter/Descendre + `Alt+↑/↓`, drag souris conservé.
- Tests avec `node:test`, sans framework.
- Logique pure extraite en UMD dans `core.js` pour rester compatible `file://`.

## Vue d’ensemble

| Lot | Objectif | Effort | Dépend de |
|---|---|---:|---|
| **P0.1** | Persistance fiable multi-onglets + erreurs visibles | 0,5–1 j | — |
| **P0.2** | Historique d’annulation réel | 0,5–1 j | P0.1 |
| **P0.3** | Restauration du focus après rendu | 0,5 j | — |
| **P0.4** | Contrastes AA + cibles tactiles 44 px | 0,5 j | — |
| **P0.5** | Durcissement du serveur statique | 0,5 j | — |
| **P1.1** | Bugs visibles (pluriel, ajout masqué, arrondi, IDs) | 0,25 j | P0.1 |
| **P1.2** | Toast accessible, vraie modale, ARIA filtres | 1 j | P0.2 |
| **P1.3** | Édition et réordonnancement clavier/tactile | 1–1,5 j | P0.3 |
| **P2.1** | Recherche, persistance du filtre, groupes | 1,5–2 j | P1.1 |
| **P2.2** | PWA, docs, tests, extraction du cœur | 2–3 j | Tous |

**Total indicatif : 8,5 à 11,5 jours-homme.**

---

# P0 — Fiabilité et accessibilité

## P0.1 — Persistance sans perte

**Objectif** : aucune action utilisateur ne doit être silencieusement perdue, y compris avec plusieurs onglets ouverts.

**Étapes**

1. **Centraliser le stockage**
   - `readStore()` : lire, parser, normaliser, retourner `{ tasks, error }`.
   - `writeStore(tasks)` : sérialiser, écrire, retourner `true/false` au lieu d’avaler l’erreur.
   - Sonde de disponibilité au démarrage (écriture/suppression test).

2. **Introduire `commit(mutator)`**
   - Toutes les mutations passent par ce point : ajout, coche, édition, suppression, effacement, déplacement.
   - Sous verrou si disponible :
     ```js
     navigator.locks?.request("taches.store", async () => {
       const latest = readStore();
       const next = mutator(latest.tasks);
       writeStore(next);
       tasks = next;
     });
     ```
   - Repli synchrone sans `navigator.locks`.
   - Le mutator travaille sur la dernière version du stockage, jamais sur un état obsolète.

3. **Synchronisation multi-onglets**
   - Écouter `window.addEventListener("storage", ...)`.
   - Relire, mettre à jour `tasks`, re-render.
   - Différer le refresh pendant une édition pour ne pas détruire la saisie.
   - Ne pas re-render si les données sont identiques.

4. **Rendre les échecs visibles**
   - Bandeau persistant `role="status"` : « Sauvegarde impossible — vos changements risquent d’être perdus. »
   - Actions : « Réessayer » et « Exporter mes tâches ».
   - Conserver l’état en mémoire et prévenir que le rechargement effacera les changements.
   - Export JSON daté via `Blob` + `URL.createObjectURL`.

5. **Fiabiliser le chargement**
   - Rejeter les entrées sans texte utile, normaliser et dédupliquer les IDs.
   - Ne jamais laisser une exception de parsing bloquer l’application.

**Critères d’acceptation**
- Deux onglets : une tâche ajoutée dans A apparaît dans B en < 1 s.
- Une suppression dans A ne ressuscite pas dans B.
- Une action dans B ne réécrit pas un état obsolète.
- En navigation privée/quota, le bandeau apparaît et l’export fonctionne.
- Aucun message d’erreur non géré dans la console.

---

## P0.2 — Historique d’annulation réel

**Objectif** : annuler une action même après une autre action, sans toast écrasé.

**Étapes**

1. **Journal d’actions inverses**
   - Structure `{ id, label, inverse, undone }`, limite 25.
   - Inverses : ajout → suppression ; suppression → réinsertion ; édition → ancien texte ; coche → état précédent ; effacement → réinsertion du lot ; déplacement → ordre précédent.

2. **Application via `commit`**
   - `undoEntry(id)` applique l’inverse sur la dernière version du stockage.
   - Entrée déjà annulée → aucune action.

3. **Deux chemins**
   - `Ctrl+Z` : dernière entrée non annulée.
   - Bouton du toast : action précise affichée, même après d’autres actions.
   - Dans un champ de saisie/édition, laisser `Ctrl+Z` au comportement natif.

4. **Politique de toast**
   - Un toast actionnable n’est jamais remplacé par un toast informatif.
   - Les feedbacks non destructifs passent par `aria-live` et/ou une animation.
   - Toast destructif : 8 s, pause au survol/focus, bouton de fermeture.

5. **Annonces**
   - « Tâche supprimée : [texte]. Ctrl+Z pour annuler. »

**Critères d’acceptation**
- Supprimer A, ajouter B, cliquer « Annuler » → A revient, B reste.
- `Ctrl+Z` annule ensuite l’ajout de B.
- 5 actions puis 5 `Ctrl+Z` restaurent l’état initial.
- Le toast d’annulation survit aux actions informatives.

---

## P0.3 — Restauration du focus

**Objectif** : le clavier reste utilisable après chaque rendu.

**Étapes**

1. **Capturer avant remplacement**
   - Dans `render()`, avant `replaceChildren` : id de tâche, rôle du contrôle (`check`, `text`, `edit`, `menu`, etc.), sélection de l’input.

2. **Restaurer après rendu**
   - Retrouver `[data-id="…"]` et le contrôle équivalent.
   - Cas particuliers :
     - tâche disparue par filtre → item visible suivant, sinon précédent, sinon filtre actif ;
     - suppression → item suivant, sinon précédent, sinon champ d’ajout ;
     - « Effacer les terminées » → `clear-done` s’il est visible, sinon champ d’ajout ;
     - fin d’édition → texte de la tâche ;
     - ajout → champ d’ajout.

3. **Éviter les sauts de page**
   - Conserver `window.scrollY` si nécessaire.

**Critères d’acceptation**
- Tab jusqu’à une case, Espace plusieurs fois : focus conservé.
- Suppression au clavier : focus sur la tâche suivante.
- Édition + Entrée : focus sur le texte.
- Effacement des terminées : focus jamais sur `<body>`.

---

## P0.4 — Contrastes AA et cibles tactiles

**Objectif** : lisibilité et usage tactile conformes, sans changer l’esthétique.

**Étapes**

1. **Tokens de couleur**
   - Introduire `--on-accent`.
   - Clair : accent `#3b57d6` (blanc ≈ 5,9:1), hover `#2f47b8`, terminé `#5f6b7a` (≈ 5,4:1).
   - Sombre : accent `#6c87ff` avec `--on-accent: #0b1220` ; terminé `#9aa8ba`.
   - Remplacer les `color:#fff` posés sur l’accent par `var(--on-accent)`.

2. **Cibles 44 px**
   - Case : bouton 44×44 contenant un cercle visuel 24 px.
   - Corbeille/menu : 44×44 partout.
   - Poignée de drag : zone 44×44.
   - Actions du toast : hauteur minimale 44 px.

3. **Typographie**
   - Dates et hints ≥ 13 px.
   - Vérifier le contraste du placeholder et des textes secondaires.

4. **Vérification**
   - Ratios de contraste, Lighthouse accessibilité, navigation clavier, `prefers-contrast`.

**Critères d’acceptation**
- Texte normal ≥ 4,5:1 ; composants ≥ 3:1.
- Actions tactiles ≥ 44×44.
- Aucune régression clair/sombre.

---

## P0.5 — Durcissement du serveur

**Objectif** : éviter traversée de répertoire, fuite de fichiers et crashs simples.

**Étapes**

1. **Chemins sûrs**
   ```js
   const root = path.resolve(__dirname);
   const target = path.resolve(root, "." + urlPath);
   const rel = path.relative(root, target);
   if (rel.startsWith("..") || path.isAbsolute(rel)) return 403;
   ```
   - Refuser les segments commençant par `.`.
   - Refuser `server.js`, `package.json`, `README.md`, `tests/`, `OLD/`, `tools/`.

2. **Parsing d’URL**
   - `decodeURIComponent` dans un `try/catch` → `400`.

3. **Méthodes et réponses**
   - `GET` et `HEAD` uniquement ; `405` sinon.
   - `HEAD` sans corps.
   - 404 dédiée.

4. **En-têtes**
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: no-referrer`
   - CSP stricte : `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; manifest-src 'self'; worker-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'`.
   - `Cache-Control: no-cache` en développement.

5. **Structure testable**
   - `createServer()` exporté, écoute seulement si `require.main === module`.
   - `PORT=0` supporté, port réel affiché.
   - Types MIME `application/manifest+json`, SVG/PNG.

**Critères d’acceptation**
- Traversée → 403.
- `/server.js` et `/<fichier-interne>` → 404.
- URL malformée → 400, serveur toujours actif.
- `POST /` → 405.
- Assets normaux → 200 avec bon type.

---

# P1 — Corrections visibles et accessibilité

## P1.1 — Bugs ciblés

1. **Pluriel** : `plural(count, singular, plural)` ; « 2 à faire » invariable.
2. **Ajout invisible** : si `filter === "done"`, basculer sur « Toutes » et annoncer.
3. **Progression** : `Math.floor`, 100 % seulement si `done === total`.
4. **Identifiants** : `crypto.randomUUID()` avec repli, déduplication au chargement.
5. **Date d’en-tête** : refresh à minuit et sur `visibilitychange`.

**Critères** : plus de faute, ajout toujours visible, pourcentage cohérent, IDs uniques.

---

## P1.2 — Toast, modale et filtres accessibles

1. **Toast**
   - Retirer `aria-hidden` du conteneur.
   - Bouton de fermeture, pause survol/focus, priorité aux toasts actionnables.
   - `safe-area-inset-bottom`.

2. **Modale**
   - `<dialog>` natif, `showModal()`, `::backdrop`, clic extérieur, Échap.
   - Focus sur « Effacer », piège natif, retour au déclencheur.

3. **Filtres**
   - `role="group"` + `aria-pressed`.
   - Mise à jour dans `render()`.

**Critères** : lecteur d’écran annonce « bouton, enfoncé » ; modale accessible ; toast actionnable au clavier.

---

## P1.3 — Édition et réordonnancement accessibles

1. **Édition explicite**
   - Bouton crayon 44×44, visible hover/focus, toujours sur tactile.
   - Texte en simple `span`.
   - Input + ✓ / ✕ en édition ; Entrée/Échap ; gestion du blur sans clic avalé.
   - Doublon → message inline.

2. **Réordonnancement**
   - Menu Monter / Descendre (44×44), `Alt+↑/↓`, annonce de position.
   - Drag HTML5 souris conservé.
   - Tri non manuel : poignée désactivée + bandeau « Revenir à mon ordre ».
   - Drag tactile Pointer Events reporté ; les boutons couvrent l’usage.

**Critères** : édition et réordonnancement complets clavier/tactile, pas de drag fantôme.

---

# P2 — Produit et qualité

## P2.1 — Recherche, persistance, groupes

1. **Recherche**
   - `type="search"`, `Ctrl+K`, filtrage insensible casse/accents.
   - Surlignage `<mark>` construit sans `innerHTML` utilisateur.
   - Bouton effacer, Échap, compteur, état vide dédié, `aria-live`.

2. **Persistance du filtre**
   - Clé `taches.filtre.v1`, validée au chargement.

3. **Groupes**
   - Vue « Toutes » uniquement : sections « À faire » / « Terminées ».
   - En-têtes `<button aria-expanded>` avec compteurs, état replié persisté.
   - Drag conservé entre sections ; recherche → liste plate.

**Critères** : recherche + filtre + tri composés, filtre persistant, groupes accessibles.

---

## P2.2 — PWA, documentation, tests, extraction

1. **Cœur testable**
   - `core.js` UMD : `plural`, `formatDate`, `normalizeTasks`, `orderedTasks`, `visibleTasks`, `moveTask`, `moveByOffset`, `matchesQuery`.
   - `app.js` consomme `window.TodoCore` ; `file://` conservé.

2. **Tests**
   - `package.json` : `start`, `test` (`node --test tests/`), sans `"type": "module"`.
   - Unitaires : pluriels, dates, tris, filtres, recherche, déplacements, normalisation.
   - Serveur : `createServer().listen(0)` + `fetch` (traversée, dotfiles, URL malformée, 404, 405, HEAD).
   - Matrice manuelle : navigateurs, 320/375/768 px, clair/sombre, clavier, lecteur d’écran, mode privé.

3. **PWA**
   - `manifest.webmanifest` (standalone, couleurs, icônes 192/512 + maskable).
   - `favicon.svg`, `theme-color` clair/sombre.
   - `sw.js` : précache, cache versionné, nettoyage, mise à jour.
   - Enregistrement conditionnel ; `setAppBadge` si disponible.
   - PWA nécessite le serveur, pas `file://`.

4. **Documentation et hygiène**
   - `README.md`, `.gitignore` racine, licence si publication.
   - CI optionnelle : `node --check` + `npm test`.

**Critères** : tests verts, hors-ligne fonctionnel, Lighthouse PWA installable, README exploitable.

---

# Séquencement et jalons

| Jalon | Contenu | Sortie |
|---|---|---|
| **J1** | P0.1 + P0.2 | Version fiable : plus de perte silencieuse, undo réel |
| **J2** | P0.3 + P0.4 + P0.5 | Version accessible et sûre |
| **J3** | P1.1 + P1.2 + P1.3 | Version utilisable clavier/tactile |
| **J4–J5** | P2.1 + P2.2 | Version aboutie : recherche, PWA, tests |

Chaque jalon se termine par `node --check`, matrice de tests manuels, README à jour, commit atomique.

# Risques et parades

| Risque | Parade |
|---|---|
| Régression du focus | Matrice clavier dédiée avant/après chaque lot |
| Course multi-onglets résiduelle | Web Locks + commit sur dernière version + test 2 onglets |
| Redondance live region/toast | Un seul canal d’annonce, tests lecteur d’écran |
| Modale native mal stylée | `::backdrop`, test Safari/Firefox, retour du focus |
| Drag tactile complexe | Boutons Monter/Descendre en P1, Pointer Events en option |
| Cache PWA obsolète | Cache versionné, `skipWaiting`, message « Recharger » |
| Refactor UMD | Tests unitaires écrits autour des fonctions pures |
| CSP et styles inline | Remplacer la barre de progression custom par `<progress>` natif |

# Definition of Done

- [ ] Aucun `console.error` dans les parcours normaux.
- [ ] `node --check` sur les fichiers JS.
- [ ] `npm test` vert.
- [ ] Contrastes AA vérifiés.
- [ ] Parcours 100 % clavier : ajout, coche, édition, suppression, annulation, filtres, tri.
- [ ] Parcours tactile : ajout, coche, édition, réordonnancement, suppression.
- [ ] Deux onglets synchronisés.
- [ ] Mode privé : avertissement clair, aucune perte silencieuse.
- [ ] PWA installable et hors-ligne.
- [ ] README à jour.
