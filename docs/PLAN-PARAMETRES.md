# Plan — Section « Paramètres »

**Statut** : décisions validées le 12 décembre 2026. Lots 1 à 4 livrés (version 2.2.0).
Ce plan **n’inclut pas** l’export PDF / aperçu WYSIWYG A4. Aucune dépendance runtime.

## Décisions validées

| Sujet | Décision |
|---|---|
| Emplacement du thème | Switch segmenté conservé dans l’en-tête **et** miroir dans Paramètres (même état, `syncThemeButtons`) |
| Stockage | `taches.theme.v1` conservé ; nouveau `taches.parametres.v1` pour le reste |
| Accents | 6 teintes distinctes : Indigo, Océan, Sapin, Prune, Terracotta, Rose |
| Réinitialisation | Confirmation inline dans le dialogue + annulation inline (pas de modale imbriquée) |
| Livraison | 4 lots : (1) coque/thème/reset/export, (2) accents, (3) confort, (4) import/à propos |
| Après ajout | Défaut `show-all` = comportement actuel (`addTask` bascule déjà vers « Toutes ») |

## Modèle de réglages

```json
{
  "version": 1,
  "accent": "indigo",
  "density": "comfortable",
  "fontScale": 100,
  "showProgress": true,
  "afterAdd": "show-all",
  "confirmDelete": false
}
```

Notes :
- Clé : `taches.parametres.v1` (objet JSON). Le thème reste dans `taches.theme.v1`.
- Champs absents ou invalides = valeur par défaut (`Core.normalizeSettings`).
- Les tâches restent dans `taches.v1` (inchangé). Le tri, le filtre et l’état des groupes restent des préférences d’interface séparées.

## Principes techniques

- **Entrée UI** : bouton engrenage dans l’en-tête (`aria-label="Paramètres"`, `aria-haspopup="dialog"`), cible tactile 44 px.
- **Conteneur** : `<dialog>` natif, pattern existant (`confirm-dialog`, `shortcuts-dialog`), titre « Paramètres ».
- **Accessibilité** : Échap, bouton Fermer, clic extérieur, focus rendu au déclencheur, libellés explicites (jamais la couleur seule).
- **Application immédiate** : pas de bouton Enregistrer.
- **Sans flash** : `core.js` chargé en `<head>` avant `theme.js`, lui-même avant `styles.css`. `theme.js` applique thème + accent + densité + taille avant le premier rendu.
- **CSP** : aucun script inline ; tout reste dans les fichiers externes.
- **Tests** : logique pure dans `core.js`, contrôles statiques et contraste AA dans `tests/`.

## Lots de livraison

### Lot 1 — Coque, thème, réinitialisation, export

- Bouton engrenage + `<dialog id="settings-dialog">` avec sections `Apparence`, `Données`, `À propos` numérotées 1–2–3.
- En-tête collant « Paramètres » avec effet verre, ombre et bouton Fermer à droite ; barre de défilement stylée et alignée.
- Thème : trois radios Auto / Clair / Sombre synchronisées avec le switch d’en-tête.
- Réinitialisation : bouton secondaire → confirmation inline → annulation inline « Réglages réinitialisés / Annuler ».
- Export JSON : réutilise `exportTasks()`.
- À propos : version (`APP_VERSION`), nombre de tâches, état du stockage, accès aux raccourcis.
- `settingsDialog.open` ajouté au garde clavier global ; `openShortcuts(trigger)` rend le focus au bon déclencheur.
- `Core.SETTINGS_DEFAULTS` + `Core.normalizeSettings()`, testés.
- Critères : clavier/souris/mobile, focus restauré, aucune modification des tâches, tâches intactes après reset.

### Lot 2 — Couleurs d’accent — livré (2.1.0)

- 6 presets : Indigo (défaut), Océan, Sapin, Prune, Terracotta, Rose.
- Tokens par preset, en clair et en sombre : `--accent`, `--accent-dark`, `--accent-ink`, `--accent-soft`, `--on-accent`, `--bg-glow`.
- `--accent` pour les fonds, `--accent-ink` pour le texte/liens (remplacer les `color: var(--accent)`).
- `data-accent` appliqué par `theme.js` avant le CSS ; lecture du même objet de réglages.
- Les actions principales (`--primary`) suivent l’accent pour que le changement soit visible ; le texte accent utilise `--accent-ink`.
- Pastilles avec nom visible + aperçu, groupe de radios natif.
- Test de contraste AA calculé sur les 12 combinaisons (`--on-accent` / `--accent`, `--accent-ink` / carte).
- Critères : AA vérifié, sélection clavier annoncée, préférence persistée, pas de flash.

### Lot 3 — Confort — livré (2.2.0)

- **Densité** : `comfortable` / `compact` via `data-density` ; cibles tactiles ≥ 44 px conservées.
- **Taille du texte** : 100 / 112 / 125 % via `font-size` racine ; vérifier 320 px.
- **Progression** : masquer la barre sans laisser d’espace (`progress.hidden = total === 0 || !showProgress`).
- **Après ajout** : `show-all` (défaut) / `stay`.
- **Confirmation de suppression** : `false` (défaut) / `true`, sans doubler la confirmation d’« Effacer les terminées ».
- Critères : réglages persistés, aucune régression de focus ni de lisibilité.

### Lot 4 — Import et finalisation — livré (2.2.0)

- **Import JSON** : `input type="file"`, accepte l’export `{ tasks: [...] }` ou un tableau brut.
- Validation via `Core.normalizeTasks`, limite de taille et de nombre, erreur non destructive.
- **Fusion** (défaut) : dédoublonnage par texte normalisé (les ids dupliqués sont régénérés), ajout en fin de liste, résumé `X ajoutées, Y ignorées`.
- **Remplacer** : confirmation explicite + snapshot pour l’undo.
- **À propos** : version finale, mention des données locales.
- Bump `package.json` et `APP_VERSION` (2.2.0), cache PWA.
- Critères : aucune perte silencieuse, fichier invalide inoffensif, remplacement confirmé.

## Points d’attention

- **Contraste** : chaque preset doit passer AA en clair et en sombre, y compris le texte accent sur carte et le focus.
- **Nommage** : noms explicites, pas de dépendance à la pastille seule ; éviter les marques déposées.
- **Flash visuel** : toute apparence (thème, accent, densité, taille) est appliquée avant le CSS.
- **Compatibilité stockage** : ne pas casser `taches.v1`, `taches.theme.v1`, `taches.tri.v1`, `taches.filtre.v1`, `taches.groupes.v1`.
- **Pas de régression** : raccourcis, undo, focus, tri personnalisé, PWA et tests existants.
- **Pas de dialog imbriqué** : le reset est inline ; les raccourcis peuvent s’empiler au-dessus des paramètres avec retour de focus correct.

## Hors périmètre

Export PDF / A4, synchronisation cloud, comptes, notifications, échéances.
