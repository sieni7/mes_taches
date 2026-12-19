# MES TÂCHES — Critères d'acceptation du Sprint 1

## Référence

- Branche de départ : `main`
- Commit audité de référence : `2f9ded83197d6267094bd88d7878865afd559737`
- Branche candidate : `dev_sprint_1`
- Organisation : séquentielle
- Architecture : corrections minimales
- Audit : indépendant à chaque sprint

## Objectif

Protéger les données persistées et rendre les opérations d'export/import explicites et non destructives.

## Périmètre

- F01 — lecture destructive et normalisation du stockage.
- F02 — export trompeur en cas de stockage illisible et statut de succès inconditionnel.
- F03 — rejet et conversion silencieux des entrées importées.

Les anomalies F04 à F18 restent hors périmètre du Sprint 1.

## Critères d'acceptation

### F01 — Intégrité du stockage

- [x] Le contenu persisté est validé avant d'être publié en mémoire.
- [x] Une entrée invalide bloque la lecture fonctionnelle complète au lieu d'être éliminée.
- [x] Une mutation ordinaire est refusée si le stockage ne peut pas être validé.
- [x] La valeur brute lue est préservée et n'est pas réécrite par une lecture ou une mutation refusée.
- [x] Les événements de synchronisation inter-onglets appliquent la même validation stricte.
- [x] Une copie brute peut être exportée si le navigateur permet de relire la valeur.
- [x] Le remplacement de récupération exige l'export préalable de la copie brute, une confirmation explicite et la vérification que la valeur stockée n'a pas changé.

### F02 — Export

- [x] L'export normal relit le stockage au moment de l'action.
- [x] L'export normal est refusé si le stockage est illisible ou invalide.
- [x] Aucun tableau vide de secours n'est présenté comme une sauvegarde valide.
- [x] Les erreurs de génération sont remontées.
- [x] Le statut de succès n'est affiché qu'après génération et déclenchement du téléchargement.
- [x] La copie brute de récupération est distincte, étiquetée et avertie comme non directement réimportable.

### F03 — Import

- [x] Chaque entrée est validée avant d'être proposée.
- [x] Les valeurs booléennes doivent être de type booléen ; la chaîne `"false"` est rejetée.
- [x] Les dates doivent être numériques, finies et positives.
- [x] Les champs non reconnus sont rejetés plutôt que supprimés silencieusement.
- [x] Les normalisations de texte et générations/régénérations d'identifiants sont comptabilisées.
- [x] L'aperçu affiche le nombre d'entrées source, acceptées, rejetées et converties avant confirmation.
- [x] L'annulation de l'aperçu ne modifie pas le stockage.
- [x] Le remplacement de récupération suit les garde-fous F01.

### Non-régression

- [x] `npm run check` réussit sur le commit de validation.
- [x] `npm test` réussit : 100 tests, 0 échec.
- [x] Aucun test existant n'a été supprimé ou désactivé.
- [x] Les tests nouveaux couvrent F01, F02 et F03.

## Preuves automatisées

- Workflow : `Sprint 1 validation`
- Run : [50432529912](https://github.com/sieni7/mes_taches/actions/runs/50432529912)
- Commit testé : `81c61b664852b38aa6b885995360ee19d445d82e`
- Résultat : `npm run check` PASS ; `npm test` PASS (100/100).

## Limites et réserves

- La validation porte sur les tests automatisés et le harness DOM du dépôt.
- Aucun essai manuel multi-navigateur, lecteur d'écran ou PWA native n'est revendiqué par ce sprint.
- Si l'accès à `localStorage` lui-même est refusé, l'application ne peut pas garantir l'export de la valeur brute.
- L'export brut est une enveloppe de récupération et n'est pas directement réimportable comme une sauvegarde normale.
- L'audit indépendant du Sprint 1 reste à réaliser.

## Décision

Critères techniques du périmètre : implémentés et couverts par les tests automatisés.
Décision de fusion : en attente de l'audit indépendant et de son verdict.
