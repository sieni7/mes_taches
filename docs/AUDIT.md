# Rapport d’audit — projet « Mes tâches »

> **Document historique.** Il décrit l’état initial du projet ; certaines anomalies listées ont été corrigées depuis. Voir le [README](../README.md) pour l’état courant.

**Date** : 12 décembre 2026  
**Périmètre** : `index.html`, `styles.css`, `app.js`, `server.js`, métadonnées d’un outil local  
**Version auditée** : état initial, sauvegardé localement dans `OLD/` (archive non publiée) avant mise en œuvre du plan P0 → P2.  
**Méthode** : revue statique du code, vérification syntaxique Node, analyse accessibilité/contrastes, revue sécurité du serveur.

---

## 1. Synthèse

Application de gestion de tâches **vanilla HTML/CSS/JS**, en français, sans dépendance ni build : 4 fichiers, ~31 Ko, ~1 340 lignes, servie par un petit serveur Node local sur `127.0.0.1:3000`, avec persistance `localStorage`.

Le cœur fonctionnel est propre, lisible et déjà doté d’une bonne base d’accessibilité. Les risques principaux sont :

1. **Perte de données** : absence de synchronisation multi-onglets, échecs de stockage silencieux, undo unique écrasé par les actions suivantes.
2. **Accessibilité clavier/tactile** : focus perdu à chaque rendu, édition par double-clic, réordonnancement limité à la souris.
3. **Robustesse du serveur** : validation de chemin insuffisante, fuite de fichiers internes, crash possible sur URL malformée.
4. **Lisibilité** : contrastes sous le seuil AA et cibles tactiles inférieures à 44 px.

**Verdict** : bon prototype local, agréable et bien structuré, mais pas encore fiable pour un usage multi-onglets intensif ni pour une exposition réseau.

---

## 2. Cartographie

| Fichier | Rôle | Constat |
|---|---|---|
| `index.html` (93 l.) | Structure de l’app | Sémantique globale correcte ; patterns ARIA filtres/dialog incomplets |
| `app.js` (551 l.) | Logique complète | IIFE, état en mémoire, `localStorage`, rendu par remplacement total |
| `styles.css` (654 l.) | Design | Variables, dark mode auto, responsive, `prefers-reduced-motion` ; contrastes à revoir |
| `server.js` (42 l.) | Serveur statique | Bind `127.0.0.1` ; validation de chemin et gestion d’erreurs insuffisantes |
| Métadonnées d’outil | Fichier interne hors application | À exclure d’un futur commit |

Aucun `README`, `package.json`, test, lint ou dépôt Git n’est présent. `node --check app.js` et `node --check server.js` passent sans erreur (Node v26.13.1).

---

## 3. Points forts

- **Sécurité XSS** : tout le texte utilisateur passe par `textContent`, aucun `innerHTML` avec des données.
- **Base a11y** : `aria-label`, `aria-live`, `role="progressbar"`, focus visible, `prefers-reduced-motion`, libellé du champ.
- **UX soignée** : dark mode automatique, responsive, undo sur suppression, prévention des doublons, tri persistant, titre de page dynamique, états vides contextuels.
- **Code lisible** : nommage clair, fonctions courtes, commentaires utiles, zéro dépendance.
- **Réseau** : serveur limité à `127.0.0.1`, donc non exposé par défaut.

---

## 4. Anomalies et risques

### 4.1 Fiabilité des données

| Sévérité | Anomalie | Emplacement initial | Impact |
|---|---|---|---|
| Élevé | Aucune synchronisation entre onglets | `app.js:44-81` | Deux onglets écrasent mutuellement leurs tâches |
| Élevé | Échec de sauvegarde silencieux | `app.js:75-81` | Navigation privée / quota : l’UI ment, perte au rechargement |
| Élevé | Undo écrasé par l’action suivante | `app.js:106-118`, `161`, `181-186` | Une suppression devient irrécupérable après un ajout |
| Faible | IDs possibles en collision au chargement | `app.js:52-53` | Données corrompues, opérations ambiguës |

### 4.2 Bugs fonctionnels

| Sévérité | Anomalie | Emplacement initial | Impact |
|---|---|---|---|
| Moyen | « 2 à faires » | `app.js:120-122`, `322-325` | Faute visible en permanence |
| Moyen | Ajout invisible en filtre « Terminées » | `app.js:152-160`, `199-200` | L’utilisateur croit que l’ajout a échoué |
| Moyen | Focus perdu après chaque rendu | `app.js:304` | Parcours clavier et lecteur d’écran cassés |
| Moyen | Clic avalé pendant l’édition | `app.js:230`, `243` | Coche/suppression peut nécessiter deux clics |
| Faible | Progression arrondie à 100 % trop tôt | `app.js:328-330` | 199/200 tâches affiche 100 % |
| Faible | Date d’en-tête figée à minuit | `app.js:542-548` | Date obsolète après minuit |
| Faible | Date future affichée « aujourd’hui » | `app.js:130` | Cas de décalage d’horloge |

### 4.3 Accessibilité

- **Contraste** : `--done` `#8a97a8` sur blanc ≈ **2,97:1** (`styles.css:13`) ; texte terminé et bordure de case sous AA.
- **Contraste bouton** : `--accent` `#4f6ef7` avec texte blanc ≈ **4,28:1** ; en dark mode, `#6c87ff` avec blanc ≈ **3,2:1**.
- **Toast** : `aria-hidden="true"` permanent (`index.html:84`) rend « Annuler » invisible aux technologies d’assistance.
- **Confirmation** : `role="alertdialog"` inline sans `aria-modal`, sans piège de focus, sans retour de focus (`index.html:68-76`, `app.js:457-500`).
- **Filtres** : `role="tablist"` / `role="tab"` sans `tabpanel` ni navigation par flèches (`index.html:39-43`).
- **Texte de tâche** : `role="button"` avec Entrée/F2 mais pas la barre d’espace (`app.js:274-283`).
- **Cibles tactiles** : case 24 px / 28 px mobile (`styles.css:302-304`, `609-612`).
- **Édition/réordonnancement** : double-clic non fiable sur mobile, drag HTML5 inopérant au doigt et au clavier.
- **Lisibilité** : dates 12 px, hint ~12,5 px.

### 4.4 Serveur et sécurité

| Sévérité | Anomalie | Emplacement initial | Impact |
|---|---|---|---|
| Élevé si exposé | Traversée de répertoire par préfixe | `server.js:24` | `C:\projet_secret` passe `startsWith(ROOT)` |
| Moyen | Fuite de fichiers internes | `server.js:29-37` | `GET /server.js`, `GET /<fichier-interne>` |
| Moyen | Crash sur URL malformée | `server.js:20` | `decodeURIComponent` non protégé |
| Faible | Méthodes non filtrées, pas d’en-têtes | `server.js:19-38` | Surface inutile, pas de CSP/nosniff |
| Bon point | Bind `127.0.0.1` | `server.js:40` | Exposition réseau limitée |

### 4.5 Maintenabilité et performance

- Rendu complet O(n) et réécriture de tout le `localStorage` à chaque action ; correct à petite échelle, à surveiller.
- Animation `fade-in` rejouée sur tous les éléments à chaque rendu (`styles.css:267`).
- IIFE couplée au DOM : testabilité faible.
- Duplication des comptages, messages, pluriels et timers magiques.
- Clés `v1` sans stratégie de migration.
- Pas de `README`, `package.json`, licence, `.gitignore` racine, CI ni lint.

---

## 5. Priorisation recommandée

**P0 — fiabilité et accessibilité**

1. Synchronisation multi-onglets + sauvegarde visible/en échec.
2. Historique d’annulation réel.
3. Restauration du focus après chaque rendu.
4. Contrastes AA + cibles tactiles 44 px.
5. Durcissement du serveur.

**P1 — corrections visibles**

6. Pluriel, ajout invisible, arrondi de progression, IDs.
7. Toast accessible, vraie modale, ARIA des filtres.
8. Édition et réordonnancement clavier/tactile.

**P2 — produit et qualité**

9. Recherche, persistance du filtre, groupes « À faire / Terminées ».
10. PWA, documentation, tests, extraction du cœur.

Le détail d’exécution se trouve dans `PLAN-P0-P2.md`. Les 20 améliorations UI/UX sont listées dans `AMELIORATIONS-20.md`.
