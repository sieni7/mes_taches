# Plan — Évolutions du mode Application locale

## Contexte

L'application « Mes tâches » fonctionne dans deux modes :

| | Mode Fichier (par défaut) | Mode Application locale |
|---|---|---|
| **Comment l'ouvrir** | Double-clic sur `index.html` (`file:///...`) | `node server.js` puis `http://127.0.0.1:3000` |
| **Recommandé pour** | Usage simple, immédiat, sans Node | Usage complet, installation, hors ligne fiable |
| **Fonctionne** | Tâches, filtres, tri, recherche, undo, thèmes, sauvegarde locale | Tout le mode Fichier |
| **En plus** | — | PWA installable, service worker, cache hors ligne, en-têtes de sécurité locaux |
| **Limites** | Pas d'installation PWA ni de service worker | Nécessite Node (usage local) |
| **Données** | Stockées localement dans le navigateur pour ce contexte | Stockées localement, mais séparées du mode `file://` |

Le mode local (`http://127.0.0.1:3000`) peut aller au-delà du mode `file://` surtout sur 3 axes : **intégration PWA/OS**, **fiabilité des données locales**, et **confort d'usage**.

Ce document décrit des pistes de développement futur. **Aucune implémentation n'est démarrée.**

## Principes

- Garder l'app utilisable en `file://` : les fonctions du mode local sont des améliorations, pas une dépendance obligatoire pour les tâches de base.
- Conserver le périmètre local/privé : serveur sur `127.0.0.1`, pas d'exposition LAN/publique par défaut.
- Pas de sync cloud, pas de comptes, pas de multi-utilisateurs (changement de périmètre/sécurité).
- Pas de dépendance runtime ajoutée inutilement.
- Conserver les garanties existantes : accessibilité, undo, focus, tests, PWA, sécurité du serveur.

## Axe 1 — PWA / intégration OS

| Priorité | Facilité | Fonctionnalité | Apport | Remarque |
|---|---|---|---|---|
| P1 | Facile | **Bouton « Installer l'application »** (quand disponible) + état « Installée » | Rend l'installation visible (sinon cachée dans le navigateur) | `beforeinstallprompt` / `appinstalled` ; à placer dans Paramètres/Aide |
| P1 | Facile | **Raccourcis d'application** (manifest `shortcuts`) | Depuis l'icône OS : « Ajouter une tâche », « À faire », « Terminées » | Simple ajout au `manifest.webmanifest` |
| P1 | Facile | **Indicateur de mise à jour** | « Nouvelle version disponible → Recharger » quand le SW change | Évite de rester sur une ancienne version en cache |
| P2 | Facile-moyen | **Badge d'icône** (nombre de tâches à faire) | Voir le reste à faire sans ouvrir l'app | Badging API, surtout utile en PWA installée (support Chromium) |
| P2 | Moyen | **Partage sortant** | Partager une liste (texte) vers une autre app | Web Share API (si disponible) |
| P2 | Moyen | **Partage entrant (Share Target)** | « Partager » un texte/URL depuis une autre app → crée une tâche | Manifest + gestion dans le SW/app ; plus de paramétrage |
| P3 | Moyen | **Rappels par notification locale** | Rappel utile, mais surtout si des échéances existent | Permission Notification ; rappels persistants limités sans backend/push (à combiner avec une future fonction « échéance ») |

## Axe 2 — Données locales plus robustes

| Priorité | Facilité | Fonctionnalité | Apport | Remarque |
|---|---|---|---|---|
| P1 | Moyen | **Sauvegarde sur disque local** (fichier JSON dans un dossier `data/` à côté de l'app) | Données indépendantes du navigateur/profil/stockage web | Nécessite une petite évolution de `server.js` (endpoints locaux GET/POST très restreints, écriture dans `data/` uniquement). Rester en `127.0.0.1` |
| P2 | Moyen | **Historique/rotation de sauvegardes** | Restaurer après suppression/erreur | Ex. garder les 10 dernières sauvegardes horodatées |
| P2 | Moyen | **Restauration depuis sauvegarde disque** | Récupération simple | Confirmation avant remplacement |
| P2 | Facile | **Import JSON par glisser-déposer** | Confort (complète l'export déjà prévu) | UI uniquement |
| P3 | Moyen | **Emplacement de données visible** | Rassure (« mes tâches sont ici ») | Afficher le chemin `data/` dans Paramètres/Aide |

> C'est le meilleur différenciateur du mode local : le mode `file://` ne peut pas écrire un fichier de sauvegarde côté app de façon fiable ; un petit serveur local peut le faire (en restant privé).

## Axe 3 — Confort spécifique « app locale »

| Priorité | Facilité | Fonctionnalité | Apport | Remarque |
|---|---|---|---|---|
| P1 | Facile | **Ouvrir le navigateur automatiquement** au `npm start` | Moins de friction | Option CLI/env (`--open`), désactivable |
| P1 | Facile | **Indicateur de mode** (Fichier / Application locale / PWA installée) | Lève l'ambiguïté entre les modes | Simple détection `location.protocol` + display-mode |
| P2 | Facile | **Écran/section « État »** | Diagnostic rapide | Version, mode, SW actif, dernière sauvegarde, nb de tâches |
| P2 | Facile | **Commande de sauvegarde manuelle** « Sauvegarder maintenant » | Contrôle utilisateur | Surtout utile si sauvegarde disque ajoutée |
| P3 | Moyen | **Import initial depuis l'autre mode** | Réduit la séparation `file://` / `localhost` | Assistant guidé via export/import (pas d'accès cross-origin direct au stockage) |

## MVP recommandé (mode local)

1. **Bouton d'installation PWA + état**
2. **Raccourcis manifest** (Ajouter / À faire)
3. **Prompt de mise à jour du service worker**
4. **Indicateur de mode** (Fichier / Application locale / PWA installée)
5. Ensuite seulement : **sauvegarde JSON sur disque** via `server.js` (plus de valeur, mais petite évolution d'architecture à cadrer)

## À éviter (pour rester cohérent)

- **Sync cloud / comptes / multi-utilisateurs / exposition LAN** : changement de périmètre et de sécurité (le serveur est volontairement limité à `127.0.0.1`).
- **Backend complexe** : garder l'app utilisable en `file://` ; les fonctions mode local doivent être des améliorations, pas une dépendance obligatoire.
- **Rappels persistants trompeurs** : ne promettre des rappels fiables que si le mécanisme est réellement supporté dans le contexte choisi.

## Hors périmètre

- Export PDF / aperçu WYSIWYG A4 (traité séparément, jugé plus complexe).
- Section Paramètres détaillée (voir `PLAN-PARAMETRES.md`).
- Échéances, tags, projets, collaboration (évolutions produit plus larges).
