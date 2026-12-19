# MES TÂCHES — Rapport Builder / Sprint 1

## 1. Synthèse

- Dépôt : `sieni7/mes_taches`
- Branche candidate : `dev_sprint_1`
- Commit de référence : `2f9ded83197d6267094bd88d7878865afd559737`
- Commit candidat à la rédaction : `fea826793439aeb169074d5a297069f8c0690626`
- Anomalies traitées : F01, F02, F03
- État : implémentation terminée ; audit indépendant en attente.
- Fusion, déploiement et publication : non effectués.

## 2. Résultat des validations automatisées

Workflow GitHub Actions : [Sprint 1 validation — run 50432529912](https://github.com/sieni7/mes_taches/actions/runs/50432529912)

Commit exécuté par ce run : `81c61b664852b38aa6b885995360ee19d445d82e`

| Vérification | Résultat |
|---|---|
| `npm run check` | PASS |
| `npm test` | PASS |
| Tests exécutés | 100 |
| Réussis | 100 |
| Échecs | 0 |

Les commits postérieurs au commit testé sont documentaires uniquement : README, critères d'acceptation et prompt d'audit. Aucun code applicatif ni test n'a été modifié après cette exécution réussie.

## 3. Travaux réalisés

### T1 — Caractérisation

- Ajout de tests de non-régression dans `tests/sprint-1-characterization.test.js`.
- Ajout d'un workflow `.github/workflows/sprint-1-validation.yml` pour exécuter les contrôles et la suite complète sur la branche candidate.
- Baseline du rapport initial : `npm run check` réussi et 93 tests réussis.

### T2 — F01 : protection du stockage

- Ajout d'une validation stricte des tâches persistées.
- Les entrées invalides ne sont plus éliminées par normalisation.
- Une lecture invalide bloque les mutations ordinaires.
- Le contenu brut est conservé et les événements inter-onglets appliquent la même validation.
- Tests : stockage Alpha + entrée invalide ; tentative d'ajout de Gamma ; absence d'écriture ; contenu brut inchangé.

### T3/T4 — F02 : export et statut

- L'export normal relit le stockage au moment de l'action.
- Il est refusé si le stockage est invalide ou illisible.
- Le tableau mémoire vide ne peut plus être présenté comme une sauvegarde valide.
- Le statut positif est conditionné au résultat effectif de la génération et du déclenchement du téléchargement.
- Une copie brute distincte peut être exportée lorsque la valeur brute est lisible.
- Le fichier de récupération contient la valeur brute originale, un format distinct et un avertissement de non-réimportabilité directe.

### T5 — F03 : import strict

- Validation entrée par entrée.
- Rejet des types incorrects, notamment `done: "false"`.
- Rejet des champs inconnus et dates invalides.
- Comptabilisation des transformations de texte et des identifiants générés/régénérés.
- Aperçu avant confirmation : source, acceptées, rejetées, converties.
- L'annulation de l'aperçu ne modifie pas le stockage.
- Le remplacement d'un stockage invalide nécessite une copie brute exportée, une confirmation et une vérification de non-changement du contenu sous verrou.

### T6 — Documentation et clôture technique

- README mis à jour sur le stockage strict, l'import et la récupération.
- Critères d'acceptation : `docs/sprint-1-acceptance-criteria.md`.
- Prompt d'audit : `docs/sprint-1-audit-prompt.md`.
- Rapport Builder : présent document.

## 4. Fichiers modifiés

- `.github/workflows/sprint-1-validation.yml`
- `app.js`
- `tests/sprint-1-characterization.test.js`
- `README.md`
- `docs/sprint-1-acceptance-criteria.md`
- `docs/sprint-1-audit-prompt.md`
- `docs/sprint-1-builder-report.md`

## 5. Historique des commits de la branche

La séquence ci-dessous retrace les 14 commits de préparation, de correction et de documentation (hors présent rapport, ajouté séparément) :

1. `60ccfc0e395bc8cfe39bae0612943ac668014eaf` — tests de caractérisation.
2. `71d75752eae350567552ed680396eafba2e41bf1` — workflow de validation.
3. `4a5cb740bec0a524dedf0d6cbc4ed6e49d14988f` — validation stricte du stockage.
4. `76b593621135f21b6459aa465de754feaff845dd` — test de préservation F01.
5. `10aee3763f0c3a8f6164063d8b380d9b248ee03f` — export normal protégé.
6. `d73d0b7d052fe51789f8bd8ac4657bd009b0562c` — tests d'export F02.
7. `6e730db051b57154b832ffe7377e26456dc4856a` — validation stricte de l'import.
8. `8b6cd20efa2e1ed7c4c763a14c987b366a35196e` — tests d'import F03.
9. `25feb181edcd60620e1574bb7027313f6931ffd3` — remplacement de récupération protégé.
10. `2b46203d74639ef990eaeafe02e23501da8a6be5` — tests de récupération.
11. `81c61b664852b38aa6b885995360ee19d445d82e` — correction d'une assertion de test.
12. `9befab3305bfafd439b95d21305c66fb3b028c3d` — README.
13. `276ca9f2b68fd17d132267a167c18063a329b4fa` — critères d'acceptation.
14. `fea826793439aeb169074d5a297069f8c0690626` — prompt d'audit.

Note de traçabilité : les modifications ont été enregistrées en commits séquentiels par fichier, soit 14 commits au lieu des six commits de tâche initialement prévus. Aucun historique n'a été réécrit. La séquence des tâches et les commits correspondants restent identifiables ci-dessus.

## 6. Réserves et limites

- L'audit indépendant n'a pas encore été réalisé.
- Les essais manuels multi-navigateurs, lecteurs d'écran et PWA native ne sont pas revendiqués.
- Si le navigateur refuse l'accès à `localStorage`, l'application ne peut pas garantir l'export de la valeur brute.
- La copie brute de récupération n'est pas directement réimportable comme une sauvegarde normale.
- La validation de récupération repose sur Web Locks ; l'absence de ce mécanisme bloque cette opération plutôt que de recourir à une écriture non protégée.

## 7. Décision Builder

Les critères automatisables F01, F02 et F03 sont satisfaits sur le commit testé. Le code et les documents sont présents sur `dev_sprint_1`.

**Verdict Builder : prêt pour audit indépendant — pas encore autorisé à fusionner.**

L'auditeur doit maintenant vérifier la branche candidate en lecture seule, reproduire les scénarios critiques et produire son propre verdict GO / GO WITH RESERVES / NO GO / INCONCLUSIVE.
