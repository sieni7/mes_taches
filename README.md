# Mes tâches

[![Licence](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org/)
[![Dépendances runtime](https://img.shields.io/badge/d%C3%A9pendances%20runtime-0-success)](#)
[![Tests](https://img.shields.io/badge/tests-node%3Atest-informational)](tests/)

Liste de tâches locale, accessible et hors ligne. Application HTML/CSS/JS **sans
framework ni dépendance runtime**, installable comme PWA, avec synchronisation
entre les onglets du même navigateur.

## Deux modes d’utilisation

| | **Mode Fichier** (par défaut) | **Mode Application locale** |
|---|---|---|
| **Ouverture** | Double-clic sur `index.html` (`file:///...`) | `node server.js` puis <http://127.0.0.1:3000> |
| **Idéal pour** | Usage immédiat, sans installation | Usage complet, installation et hors ligne fiable |
| **Inclus** | Tâches, filtres, tri, recherche, annulation, thèmes, paramètres | Tout le mode Fichier |
| **En plus** | — | Service worker, cache hors ligne, installation PWA, en-têtes de sécurité locaux |
| **Limites** | Ni PWA ni service worker | Nécessite Node ; serveur local uniquement |
| **Données** | `localStorage` de l’origine `file://` | `localStorage` de `127.0.0.1` (stockage **séparé**) |

> Chaque origine a son propre stockage : les tâches saisies en `file://` ne sont
> pas visibles sur `127.0.0.1`, et inversement. L’export JSON sert de sauvegarde ;
> l’import permet de restaurer ou de fusionner un fichier dans la liste courante.

## Prérequis

- **Navigateur moderne** pour le mode Fichier.
- **Node.js >= 18** pour le serveur local et les tests (aucun `npm install` requis).

## Démarrage

```powershell
git clone https://github.com/sieni7/mes_taches.git
cd mes_taches
npm start
```

Puis ouvrir <http://127.0.0.1:3000>.

Variantes :

```powershell
node server.js
$env:PORT=0; node server.js   # port libre choisi par le système
```

Le serveur écoute uniquement sur `127.0.0.1`.

Pour le mode Fichier, ouvrez directement `index.html` : le service worker et
l’installation PWA sont désactivés, mais toutes les autres fonctionnalités
restent disponibles.

## Fonctionnalités

- Ajout, modification, suppression et cochage de tâches.
- Détection des doublons, insensible à la casse et aux accents.
- Filtres « Toutes », « À faire », « Terminées » avec compteurs.
- Tri manuel, plus récentes, plus anciennes, à faire d’abord.
- Recherche instantanée avec surlignage, insensible à la casse et aux accents.
- Groupes « À faire » et « Terminées » repliables.
- Annulation réelle (`Ctrl+Z`) sur les 25 dernières actions.
- Toast d’annulation persistant, avec pause au survol et fermeture explicite.
- Synchronisation entre les onglets et écritures sérialisées (`navigator.locks`).
- Bandeau visible en cas d’échec de `localStorage` ; si la valeur brute est lisible,
  export de récupération distinct, signalé comme non validé et non directement réimportable.
- Réordonnancement par glisser-déposer, menu Monter/Descendre ou `Alt+↑/↓`.
- Édition explicite par bouton crayon, double-clic, `Entrée` ou `F2`.
- Confirmation native `<dialog>` pour effacer les tâches terminées.
- Panneau **Paramètres** (icône engrenage) : thème Auto/Clair/Sombre, six
  couleurs d’accent, densité, taille de texte, comportement, import/export JSON,
  état du stockage, réinitialisation réversible, version, auteur et licence.
- Import JSON strict par **fusion** (doublons ignorés, ids régénérés) ou
  **remplacement** confirmé en deux étapes ; aperçu des entrées source, acceptées,
  rejetées et converties avant toute écriture.
- Thème clair / sombre / auto et accent persistant, responsive,
  `prefers-reduced-motion`.
- PWA installable, icônes, `theme-color` et fonctionnement hors ligne.

## Paramètres

Le bouton engrenage de l’en-tête ouvre un dialogue natif accessible :

- **Apparence** : thème (`Auto`, `Clair`, `Sombre`), couleur d’accent
  (`Indigo`, `Océan`, `Sapin`, `Prune`, `Terracotta`, `Rose`), densité
  (`Confortable`, `Compact`) et taille du texte (`100 %`, `112 %`, `125 %`).
- **Comportement** : afficher ou masquer la progression, rester sur le filtre
  après ajout ou tout afficher, demander confirmation avant suppression.
- **Données** : export JSON daté (`taches-AAAA-MM-JJ.json`) et import JSON
  strict (fusion ou remplacement, 2 Mo et 10 000 entrées maximum). Les entrées
  invalides sont signalées avant confirmation ; aucune conversion booléenne implicite.
- **À propos** : version, auteur, licence, nombre de tâches, état du stockage,
  rappel que les données restent dans le navigateur.
- **Réinitialiser les réglages** : remet thème et préférences par défaut, sans
  toucher aux tâches, avec possibilité d’annuler.

## Raccourcis

| Raccourci | Action |
|---|---|
| `/` | Revenir au champ d’ajout |
| `Ctrl+K` / `Cmd+K` | Rechercher |
| `Ctrl+Z` / `Cmd+Z` | Annuler la dernière action |
| `Alt+↑` / `Alt+↓` | Déplacer la tâche au clavier |
| `Entrée` ou `F2` sur le texte | Modifier la tâche |
| `Échap` | Fermer un menu, vider la recherche ou masquer le toast |
| `?` | Ouvrir l’aide des raccourcis |

## Accessibilité

- Navigation complète au clavier, focus restauré après chaque rendu.
- Cibles tactiles de 44 px minimum.
- Contrastes visés AA, y compris en mode sombre.
- Libellés ARIA sur les contrôles, `aria-pressed` sur les filtres et les cases.
- Régions live pour les annonces, dialogue natif avec piège de focus.
- Respect de `prefers-reduced-motion` et `prefers-contrast`.

## Données et confidentialité

Tout est stocké localement dans le navigateur :

| Clé | Contenu |
|---|---|
| `taches.v1` | Liste des tâches |
| `taches.tri.v1` | Tri choisi |
| `taches.filtre.v1` | Filtre choisi |
| `taches.groupes.v1` | État replié des groupes |
| `taches.theme.v1` | Préférence de thème (`auto`, `light`, `dark`) |
| `taches.parametres.v1` | Préférences du panneau Paramètres (objet JSON) |

Aucun serveur distant n’est contacté. L’import lit un fichier local choisi par
l’utilisateur ; son contenu n’est jamais envoyé ni interprété comme du HTML.

La clé `taches.v1` est validée avant lecture fonctionnelle et avant chaque
écriture. Si le JSON est invalide ou contient une tâche non conforme, l’application
bloque les mutations et préserve la valeur brute au lieu de supprimer les entrées
invalides. Si cette valeur brute reste lisible, le bandeau permet de télécharger
`taches-recuperation-AAAA-MM-JJ.json`. Ce fichier enveloppe la valeur brute et
porte un avertissement : il ne constitue pas une sauvegarde de tâches directement
réimportable.

Pour restaurer l’application, sélectionnez ensuite un fichier JSON valide et
choisissez **Remplacer**. Le remplacement d’un stockage invalide n’est autorisé
qu’après export de la copie brute, confirmation explicite et vérification que
la valeur stockée n’a pas changé depuis cet export. Si le navigateur refuse
l’accès au stockage, aucune copie brute ne peut être garantie.

## Structure

```
index.html              structure de l’application
styles.css              thème clair/sombre, accents et responsive
theme.js                application du thème, de l’accent et de l’apparence avant le premier rendu
core.js                 logique pure partagée (UMD, testable)
app.js                  état, rendu, stockage, paramètres, événements
server.js               serveur statique local durci (CommonJS)
manifest.webmanifest    métadonnées PWA
sw.js                   cache hors ligne
icons/                  icônes SVG et PNG
tools/generate-icons.js génération des PNG sans dépendance
tests/                  tests unitaires et serveur (node:test)
docs/                   audit, plans et feuille de route
LICENSE                 licence MIT
```

## Tests et vérifications

```powershell
npm run check   # vérification syntaxique de tous les fichiers JS
npm test        # tests du cœur, du serveur, de la PWA, de l’interface et des icônes
npm run icons   # régénère les icônes PNG
```

Les tests du serveur démarrent une instance sur un port libre et vérifient les
assets, les en-têtes de sécurité, les fichiers bloqués, la traversée de
répertoire, les URL malformées et les méthodes HTTP.

## Sécurité du serveur

- Résolution de chemin canonique et vérification du chemin réel (anti-traversée).
- Blocage des fichiers internes (`server.js`, `package.json`, `README.md`, etc.).
- Blocage des dossiers sensibles (`.git`, `.freebuff`, `OLD`, `tests`, `tools`).
- `GET` et `HEAD` uniquement.
- En-têtes `nosniff`, `no-referrer`, CSP stricte, `frame-ancestors 'none'`.
- URL malformée renvoyée en `400` sans arrêter le serveur.

Le serveur reste prévu pour un usage local sur `127.0.0.1`, pas pour une
exposition publique.

## Conventions de commit

Les contributions suivent [Conventional Commits](https://www.conventionalcommits.org/) :

```
<type>(<scope>): <description>
```

Types autorisés : `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`,
`build`, `ci`, `chore`, `revert`.

Un hook local vérifie le message (aucune dépendance) :

```powershell
git config core.hooksPath .githooks
```

Exemples : `feat(settings): add accent color presets`,
`fix(ui): restore focus after task deletion`, `docs: add two-mode setup table`.

## Feuille de route

- [Audit initial](docs/AUDIT.md)
- [20 améliorations UI/UX](docs/AMELIORATIONS-20.md)
- [Plan P0 → P2](docs/PLAN-P0-P2.md)
- [Plan Paramètres](docs/PLAN-PARAMETRES.md)
- [Évolutions du mode Application locale](docs/PLAN-MODE-LOCAL.md)

## Auteur et licence

- **Auteur** : Oulai Siéni
- **Licence** : MIT
- **Copyright** : © Déc 2026 Oulai Siéni

Voir le fichier [`LICENSE`](LICENSE) pour le texte complet.

## Limites connues

- Pas de synchronisation cloud ni de comptes : les données restent dans le navigateur.
- Pas de date d’échéance, de rappels ni de pièces jointes.
- L’import accepte uniquement du JSON (tableau de tâches ou objet `{ tasks }`).
- Le glisser-déposer tactile n’est pas implémenté ; les boutons Monter/Descendre
  couvrent ce besoin.
- La PWA nécessite le serveur HTTP, pas une ouverture directe en `file://`.
