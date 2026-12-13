# 20 améliorations UI/UX — projet « Mes tâches »

> **Document de suivi.** Les statuts reflètent l’état aux dates indiquées ; voir le [README](../README.md) pour l’état courant.

**Contexte** : audit de l’état initial conservé localement dans `OLD/` (archive non publiée).  
**Mise à jour** : plan P0 → P2 exécuté ; les statuts ci-dessous reflètent l’état livré.  
**12 décembre 2026** : ajout de la section « Paramètres », suivie dans `PLAN-PARAMETRES.md`.  
**Légende** : Impact / Effort (S = petit, M = moyen, L = grand).

| # | Amélioration | Impact | Effort | Statut |
|---:|---|---|---|---|
| 1 | Restauration du focus après chaque action | Fort | S | Fait (P0.3) |
| 2 | Bouton d’édition explicite (crayon) | Fort | S | Fait (P1.3) |
| 3 | Compteurs dans les filtres | Fort | S | Fait (P2.1) |
| 4 | Contraste AA du texte terminé et des boutons | Fort | S | Fait (P0.4) |
| 5 | Tri manuel compréhensible (poignée désactivée + retour) | Moyen-fort | S | Fait (P1.3) |
| 6 | Persistance du filtre et de l’état d’interface | Moyen | S | Fait (P2.1) |
| 7 | Sémantique ARIA correcte des filtres | Moyen | S | Fait (P1.2) |
| 8 | Recherche instantanée (`Ctrl+K`) | Fort | M | Fait (P2.1) |
| 9 | Raccourcis clavier complets + aide `?` | Fort | M | Fait (aide `?` incluse) |
| 10 | Annulation globale (`Ctrl+Z`) | Fort | M | Fait (P0.2) |
| 11 | Toast accessible (pause, fermeture, action) | Moyen-fort | M | Fait (P1.2) |
| 12 | Vraie modale de confirmation | Moyen | M | Fait (P1.2) |
| 13 | État de sauvegarde visible + export JSON | Fort | M | Fait (P0.1) |
| 14 | Groupes « À faire » / « Terminées » | Moyen | M | Fait (P2.1) |
| 15 | Réordonnancement clavier/tactile | Fort | M/L | Fait (P1.3) |
| 16 | Échéances et badges « En retard » | Fort | L | Backlog |
| 17 | Onboarding et découverte des gestes | Moyen | S/M | Backlog |
| 18 | Thème clair/sombre/auto manuel | Moyen | S | Fait |
| 19 | Micro-interactions et transitions | Moyen | M | Partiel (transitions + reduced-motion) |
| 20 | Identité PWA, favicon, hors-ligne | Moyen | M | Fait (P2.2) |

---

## Détail

### 1. Restauration du focus après chaque action
`render()` remplace toute la liste. Sans restauration, le focus retombe sur `<body>` après une coche, une suppression ou une édition. Solution : capturer l’id de tâche et le rôle du contrôle avant le rendu, puis refocaliser l’équivalent ; sinon l’item suivant.

### 2. Bouton d’édition explicite
Le double-clic est invisible et peu fiable sur mobile. Ajouter un crayon accessible (44×44), visible au survol/focus, toujours sur tactile. Le double-clic reste un raccourci.

### 3. Compteurs dans les filtres
Afficher « Toutes 12 · À faire 4 · Terminées 8 » évite de changer d’onglet pour connaître sa charge. Les compteurs suivent la recherche active.

### 4. Contrastes AA
`#8a97a8` sur blanc ≈ 2,97:1 et l’accent avec texte blanc ≈ 4,28:1 (3,2:1 en dark). Introduire des tokens `--on-accent`, assombrir l’accent clair et adapter le dark mode.

### 5. Tri manuel compréhensible
La poignée reste visible alors que le déplacement est bloqué hors « Mon ordre ». La désactiver, afficher un bandeau et un bouton « Revenir à mon ordre ».

### 6. Persistance de l’interface
Le tri est sauvegardé, mais pas le filtre. Persister le filtre ; le thème et l’état des groupes le sont aussi lorsque disponibles.

### 7. ARIA des filtres
`role="tablist"` / `role="tab"` sans `tabpanel` ni flèches est un pattern incomplet. Utiliser un groupe de boutons `aria-pressed`.

### 8. Recherche instantanée
Champ `type="search"` activable par `Ctrl+K`, filtrage insensible à la casse et aux accents, surlignage `<mark>`, bouton effacer, compteur et état vide dédié.

### 9. Raccourcis clavier
`/` pour ajouter, `Ctrl+K` pour rechercher, `Ctrl+Z` pour annuler, `Alt+↑/↓` pour déplacer, `F2`/Entrée pour éditer, `?` pour l’aide. L’aide s’ouvre dans une modale native, avec fermeture par `Échap` et retour du focus.

### 10. Annulation globale
Journal d’inversions limité à 25 actions, `Ctrl+Z`, bouton du toast agissant sur l’action précise. Les feedbacks informatifs ne remplacent plus l’undo.

### 11. Toast accessible
Retirer `aria-hidden`, ajouter fermeture, pause au survol/focus, priorité aux actions, `safe-area-inset-bottom`, et annonce live cohérente.

### 12. Modale de confirmation
`<dialog>` natif avec backdrop, Échap, clic extérieur, focus initial sur « Effacer », retour du focus au déclencheur.

### 13. Sauvegarde visible + export
Bandeau en cas d’échec `localStorage`, bouton réessayer, export JSON daté. L’application ne prétend plus avoir sauvegardé quand ce n’est pas le cas.

### 14. Groupes À faire / Terminées
En vue « Toutes », sections avec en-têtes repliables, compteurs et état persisté. Les terminées n’encombrent plus la liste active.

### 15. Réordonnancement accessible
Menu Monter/Descendre, `Alt+↑/↓`, annonce de position, conservation du drag souris. Les boutons couvrent le tactile et le clavier.

### 16. Échéances *(backlog)*
Date d’échéance optionnelle, badges « Aujourd’hui / En retard / Dans 3 j », filtre « En retard », tri par échéance. Nécessite une évolution du modèle de données.

### 17. Onboarding *(backlog)*
Premier lancement avec tâches d’exemple et astuces contextuelles. À traiter après stabilisation fonctionnelle.

### 18. Thème manuel
Sélecteur Auto / Clair / Sombre persistant dans `taches.theme.v1`, appliqué avant le premier rendu par `theme.js`. Le mode Auto suit `prefers-color-scheme` en direct ; `meta[theme-color]` et `color-scheme` sont synchronisés.

### 19. Micro-interactions
Animation FLIP/View Transitions au tri, coche expressive, célébration à 100 %, toujours sous `prefers-reduced-motion`. Partiellement présent ; à renforcer sans nuire à la lisibilité.

### 20. PWA et identité
Manifest, favicon, icônes, `theme-color`, service worker hors-ligne, badge applicatif. Le titre dynamique existe déjà ; le compléter par l’identité installable.

---

## Priorité recommandée

1. Accessibilité et fiabilité : **1, 4, 10, 13**.
2. Découvrabilité : **2, 3, 8, 15**.
3. Finitions : **11, 12, 14, 20**.
4. Backlog produit : **16, 17, 19**.

---

## Suite — Paramètres (hors liste des 20)

Suivi détaillé dans `PLAN-PARAMETRES.md` (décisions validées le 12 décembre 2026).

| Lot | Contenu | Statut |
|---:|---|---|
| 1 | Coque Paramètres, miroir du thème, réinitialisation, export JSON | Fait (2.1.0) |
| 2 | Couleur d’accent : 6 presets (Indigo, Océan, Sapin, Prune, Terracotta, Rose) | Fait (2.1.0) |
| 3 | Densité, taille du texte, progression, après-ajout, confirmation de suppression | Fait (2.2.0) |
| 4 | Import JSON, finalisation « À propos », version 2.2.0 | Fait (2.2.0) |

Principe : thème conservé dans `taches.theme.v1`, préférences dans `taches.parametres.v1`, tâches inchangées dans `taches.v1`.
