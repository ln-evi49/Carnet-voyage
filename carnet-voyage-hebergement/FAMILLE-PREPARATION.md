# Préparation du guide familial – carnet de voyage

Cette branche isole le nouveau guide familial du carnet privé existant.

## État de la préparation

- [x] Branche de travail distincte : `family-guide-preparation`.
- [x] Première maquette responsive autonome : `famille/index.html`.
- [x] Aperçu des deux présentations : David (tarifs visibles, lecture seule) et Soline (sans tarifs, surprises masquées).
- [ ] Connecter la publication du carnet privé vers deux documents distincts.
- [ ] Définir et tester les règles Firestore avant toute donnée réelle.
- [ ] Ajouter les défis pédagogiques et leur correction consultable dans les journées précédentes.
- [ ] Ajouter le code commun facultatif pour les adultes, sans service payant.
- [ ] Définir le partage des photos locales (elles ne sont pas incluses automatiquement dans la synchronisation actuelle).
- [ ] Tester sur téléphone et ordinateur avant mise en production.

## Décisions de sécurité

1. Ne jamais réutiliser le document `trips/<code>` de la synchronisation actuelle pour la famille : ce mécanisme donne lecture **et écriture** à toute personne qui connaît le code.
2. Préparer deux publications explicitement filtrées, sans recopier l'objet complet du carnet :
   - David : itinéraire, informations pratiques, liens, GPS, tarifs et dépenses autorisées ; lecture seule.
   - Soline : itinéraire sans prix, dépenses, notes privées ni secrets ; journées révélées 24 h avant leur début.
3. Pour Soline, une surprise reste masquée jusqu'à l'heure prévue, puis un défi pédagogique apparaît.
4. Les questions peuvent porter sur la visite de la veille ou des jours précédents. Soline doit pouvoir rouvrir les explications du guide pour chercher, réviser et apprendre.
5. La propriétaire accepte explicitement que les réponses et le code adulte ne soient pas considérés comme des secrets inviolables : l'objectif est éducatif, pas d'empêcher Soline de fouiller le code du site.
6. Après une réponse correcte, la surprise se dévoile. Tentatives illimitées ; les questions peuvent être QCM, réponse libre, observation, logique ou calcul.
7. David peut répondre au défi ou utiliser le code adulte commun ; Soline n'a pas besoin de ce code pour jouer.
8. Les règles Firestore existantes ne seront pas modifiées sans validation explicite de la propriétaire.

## Contraintes techniques et coût

- Aucune facturation, aucun abonnement et aucune activation du forfait Blaze.
- Ne pas utiliser Firebase Cloud Functions ni aucun service nécessitant une carte bancaire ou un plan payant.
- Le défi est une mécanique pédagogique côté navigateur : les réponses peuvent être retrouvées en consultant les journées précédentes ou, si l'on inspecte le site, dans les données publiques. C'est volontaire et conforme à l'objectif de mémorisation.
- Le déblocage horaire sera calculé à partir de la date/heure du voyage et du fuseau local prévu. Il faudra prévoir un affichage clair si le téléphone n'a pas la bonne heure.
- Le code adulte commun sera un confort d'utilisation, pas une protection de sécurité. Il ne devra pas déclencher de facturation.
- Conserver deux publications filtrées et distinctes : David avec prix/dépenses ; Soline sans aucun prix/dépense.

## Données à publier : première liste blanche issue du carnet

Le modèle actuel contient notamment ces champs. La publication devra construire de nouveaux objets à partir d'une liste blanche (jamais `{...day}` ou `{...activity}`).

- Jour : `id`, `title`, `date`, `color`, `departure`, `weather`, `attention`, `morningAddress`, `nextDeparture`, `nextInfo`.
- Activité partageable : `id`, `category`, `icon`, `timeStart`, `timeEnd`, `duration`, `walk`, `walkTransport`, `title`, `address`, `hike`, `ticket`, `website`, `siteName`, `phone`, `bookingPlatform`, `cancellation`, `attention`, `info`, `image`, et les informations de stationnement utiles.
- David seulement : champs de prix et de paiement explicitement validés, plus le récapitulatif des dépenses nécessaire.
- À exclure des deux guides : `notes`, `surprisePassword`, paramètres internes, données de synchronisation, données de compte et toute autre note privée.
- À exclure impérativement du guide Soline : tous les prix, moyens/statuts de paiement, remboursements chiffrés, dépenses, et le contenu d'une surprise avant validation.

La liste est une première cartographie basée sur le modèle de départ du fichier actuel ; elle devra être complétée par l'inspection des champs réellement utilisés dans l'éditeur avant d'activer la publication.

## Défis et calendrier des surprises

Le carnet actuel possède déjà un indicateur `surprise` et un `surprisePassword`, mais son déverrouillage actuel repose sur un mot de passe local et un déverrouillage automatique proche de l'heure de l'activité. Cela ne répond pas au nouveau besoin. Le nouveau flux doit avoir ses propres champs privés : heure/date de révélation choisie, type de défi, énoncé et réponse. Ces éléments ne doivent pas être recopiés dans le document public de Soline. Avant l'heure de révélation, même le titre, la photo et l'adresse doivent être absents de ses données.

## Maquette

La page `famille/index.html` est une maquette visuelle autonome. Les exemples sont fictifs et clairement signalés comme tels. Elle ne lit aucune donnée Firebase et n'expose aucun vrai secret. Elle n'est pas encore publiée sur le site principal.
