# Prompt d'audit indépendant — MES TÂCHES / Sprint 1

## Rôle

Tu es l'auditeur indépendant du Sprint 1. Tu n'as pas participé à son implémentation.

Tu dois évaluer la branche candidate en lecture seule. Ne modifie aucun fichier, ne crée aucun commit, ne corrige aucune anomalie et ne fusionne aucune branche.

## Références

- Dépôt : `sieni7/mes_taches`
- Branche de référence : `main`
- Commit de référence audité : `2f9ded83197d6267094bd88d7878865afd559737`
- Branche candidate : `dev_sprint_1`
- Critères d'acceptation : `docs/sprint-1-acceptance-criteria.md`
- Rapport Builder : `docs/sprint-1-builder-report.md`
- Rapport initial : audit indépendant ayant classé F01, F02 et F03 en P1.

Commence par relever le SHA exact de `dev_sprint_1`. Vérifie que ta cible est bien la branche candidate et non `main`.

## Périmètre

Vérifier exclusivement la correction des anomalies suivantes :

- F01 — normalisation destructive des données persistées.
- F02 — export trompeur et annonce de succès inconditionnelle.
- F03 — import avec rejets et conversions silencieux.

Les anomalies F04 à F18 sont hors périmètre. Signale seulement si une régression du Sprint 1 les aggrave directement.

## Méthode

1. Comparer la branche candidate au commit de référence.
2. Lire le diff complet de `app.js`, des tests, du README et des documents Sprint 1.
3. Examiner les tests ajoutés et vérifier qu'ils ne sont ni affaiblis ni contournés.
4. Exécuter `npm run check`.
5. Exécuter `npm test`.
6. Vérifier les scénarios réels du harness et les résultats CI.
7. Rechercher les cas limites non couverts.
8. Vérifier les comportements de stockage inter-onglets et les conséquences d'une valeur brute modifiée entre export et remplacement.
9. Vérifier que l'export brut est clairement distinct d'une sauvegarde normale.
10. Vérifier que le statut de succès n'est jamais affiché après un échec.

## Scénarios F01 obligatoires

- Stockage contenant Alpha et une entrée invalide `text:42`.
- Démarrage de l'application : le stockage brut doit rester strictement identique.
- Tentative d'ajout de Gamma : aucune écriture destructive ne doit se produire.
- Événement `storage` inter-onglets contenant des données invalides : elles ne doivent pas être normalisées puis publiées.
- Export de récupération : la valeur brute exportée doit correspondre exactement à la valeur persistée.
- Remplacement de récupération sans export brut préalable : doit être refusé.
- Remplacement après export brut : doit exiger une confirmation explicite et vérifier que le stockage n'a pas changé depuis l'export.
- Si la valeur a changé entre export et remplacement, l'opération doit être refusée.

## Scénarios F02 obligatoires

- Stockage illisible : l'export normal doit être refusé.
- Aucun fichier vide ne doit être annoncé comme sauvegarde réussie.
- Stockage invalide mais relisible : l'export brut doit contenir la valeur originale exacte et un avertissement.
- Stockage valide : l'export normal doit contenir les tâches réellement relues depuis le stockage, pas une copie mémoire périmée.
- Échec de génération : le statut doit indiquer l'échec.
- Succès : le statut ne peut être positif qu'après génération et déclenchement du téléchargement.

## Scénarios F03 obligatoires

- `done: "false"` : l'entrée doit être rejetée, jamais convertie en `true`.
- `text: 42` : l'entrée doit être rejetée.
- Date manquante, chaîne ou invalide : entrée rejetée.
- Identifiant absent ou dupliqué : toute génération/régénération doit être comptabilisée comme conversion.
- Texte avec espaces périphériques : si normalisé, la conversion doit être comptabilisée.
- Champ non reconnu : ne doit pas être supprimé silencieusement.
- L'aperçu doit présenter source, acceptées, rejetées et converties avant confirmation.
- Annulation : aucune écriture.
- Remplacement : confirmation explicite.

## Vérifications complémentaires

- Vérifier que l'import d'une sauvegarde normale produite par l'application reste compatible.
- Vérifier que la fusion et le remplacement fonctionnent sur un stockage valide.
- Vérifier que l'historique/annulation n'expose pas une ancienne donnée après une récupération.
- Vérifier que le verrou de stockage protège le remplacement de récupération.
- Vérifier les messages accessibles et la clarté de la copie brute.
- Vérifier que le README ne promet pas un export brut lorsque l'accès à `localStorage` lui-même est refusé.

## Rapport attendu

Fournir un rapport structuré :

1. Identité exacte de la branche, SHA et date.
2. Méthodologie, environnement et limites.
3. Diff examiné.
4. Résultats de `npm run check` et `npm test`.
5. Vérification détaillée de F01, F02 et F03.
6. Tableau des critères : VALIDÉ / PARTIEL / NON VALIDÉ / NON VÉRIFIÉ.
7. Régressions éventuelles.
8. Nouveaux défauts classés P0 à P3.
9. Preuves reproductibles et références aux fichiers/lignes.
10. Réserves.
11. Verdict : GO / GO WITH RESERVES / NO GO / INCONCLUSIVE.

## Règle de décision

- Une anomalie P1 du périmètre encore ouverte entraîne NO GO.
- Une preuve manquante sur une protection de données critique interdit GO.
- Les tests verts ne suffisent pas à eux seuls : examiner le code et les scénarios.
- Ne recommande pas la fusion si la copie brute ou le remplacement de récupération peut écraser des données sans protection.
- Ne fusionne pas, ne déploie pas et ne publie pas.

L'audit doit rester indépendant : ne reprends pas le verdict du Builder sans le vérifier.
