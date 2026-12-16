# Préparation du guide familial – carnet de voyage

Cette branche isole le nouveau guide familial du carnet privé existant.

## État de la préparation

- [x] Branche de travail distincte : `family-guide-preparation`.
- [x] Première maquette responsive autonome : `famille/index.html`.
- [x] Aperçu des deux présentations : David (tarifs visibles, lecture seule) et Soline (sans tarifs, surprises masquées).
- [ ] Connecter la publication du carnet privé vers deux documents distincts.
- [ ] Définir et tester les règles Firestore avant toute donnée réelle.
- [ ] Mettre en place la validation sécurisée des défis et du code adulte.
- [ ] Définir le partage des photos locales (elles ne sont pas incluses automatiquement dans la synchronisation actuelle).
- [ ] Tester sur téléphone et ordinateur avant mise en production.

## Décisions de sécurité

1. Ne jamais réutiliser le document `trips/<code>` de la synchronisation actuelle pour la famille : ce mécanisme donne lecture **et écriture** à toute personne qui connaît le code.
2. Préparer deux publications explicitement filtrées, sans recopier l'objet complet du carnet :
   - David : itinéraire, informations pratiques, liens, GPS, tarifs et dépenses autorisées ; lecture seule.
   - Soline : itinéraire sans prix, dépenses, notes privées ni secrets ; journées révélées 24 h avant leur début.
3. Ne jamais placer le titre, la photo, l'adresse, la réponse d'un défi ou le code adulte d'une surprise dans les données accessibles à Soline avant sa validation.
4. Le code adulte doit être vérifié dans un contexte inaccessible à Soline. Ne pas le mettre dans le JavaScript public de la page.
5. Les règles Firestore existantes ne seront pas modifiées sans validation explicite de la propriétaire.

## Point technique à arbitrer avant les vrais défis

Une vérification serveur des réponses (et du code adulte) est la bonne approche pour empêcher l'inspection du code ou des données côté navigateur. Firebase Cloud Functions nécessite actuellement le forfait Blaze, donc l'association d'un compte de facturation Google Cloud. Le niveau d'utilisation sans frais ne supprime pas cette exigence de facturation. Aucune activation ne doit être faite sans accord explicite.

Référence officielle : https://firebase.google.com/docs/functions/faq-and-troubleshooting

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
