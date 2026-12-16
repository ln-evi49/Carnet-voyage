# Préparation du guide familial – carnet de voyage

Cette branche isole le nouveau guide familial du carnet privé existant.

## État de la préparation

- [x] Branche de travail distincte : `family-guide-preparation`.
- [x] Première maquette responsive autonome : `famille/index.html`.
- [x] Aperçu des deux présentations : David (tarifs visibles, lecture seule) et Soline (sans tarifs, surprises masquées).
- [ ] Connecter la publication du carnet privé vers deux documents distincts.
- [ ] Définir et tester les règles Firestore avant toute donnée réelle.
- [ ] Ajouter un quiz de révision quotidien pour ouvrir chaque nouvelle journée, basé sur les visites de la veille.
- [ ] Ajouter un quiz renforcé distinct pour révéler chaque activité surprise.
- [ ] Ajouter le code commun facultatif pour les adultes, sans service payant.
- [ ] Définir le partage des photos locales (elles ne sont pas incluses automatiquement dans la synchronisation actuelle).
- [ ] Tester sur téléphone et ordinateur avant mise en production.

## Décisions de sécurité

1. Ne jamais réutiliser le document `trips/<code>` de la synchronisation actuelle pour la famille : ce mécanisme donne lecture **et écriture** à toute personne qui connaît le code.
2. Préparer deux publications explicitement filtrées, sans recopier l'objet complet du carnet :
   - David : itinéraire, informations pratiques, liens, GPS, tarifs et dépenses autorisées ; lecture seule.
   - Soline : itinéraire sans prix, dépenses, notes privées ni secrets ; journées révélées 24 h avant leur début.
3. Chaque nouvelle journée de Soline est précédée d'un quiz de révision portant principalement sur les visites et découvertes de la veille. Une fois ce quiz réussi, la journée se déverrouille.
4. Le quiz quotidien sert à consolider les connaissances, pas à piéger : difficulté modérée, questions variées, tentatives illimitées et possibilité de retourner consulter les journées précédentes.
5. Chaque activité marquée comme surprise possède un second quiz, distinct et plus exigeant, qui ne s'ouvre qu'à l'heure choisie. Il porte sur des détails plus précis, des liens entre les découvertes ou une observation faite pendant le voyage. Une bonne réponse révèle la surprise.
6. Soline doit pouvoir rouvrir les explications des jours déjà visités pour chercher, réviser et apprendre. Les questions peuvent aussi faire des liens avec plusieurs jours précédents.
7. La propriétaire accepte explicitement que les réponses et le code adulte ne soient pas considérés comme des secrets inviolables : l'objectif est éducatif, pas d'empêcher Soline de fouiller le code du site.
8. Après réussite du quiz quotidien, la journée se déverrouille. Après réussite du quiz renforcé, la surprise se dévoile. Dans les deux cas, tentatives illimitées.
9. David peut passer les quiz ou utiliser le code adulte commun ; Soline joue les quiz pour ouvrir ses journées et ses surprises.
10. Les règles Firestore existantes ne seront pas modifiées sans validation explicite de la propriétaire.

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

## Quiz quotidiens, surprises et calendrier

Le guide Soline aura deux mécanismes pédagogiques complémentaires :

- **Quiz quotidien de révision :** à l'heure d'ouverture de la journée (24 h avant son début), questions sur les visites de la veille. Réussite = accès à la nouvelle journée. Les journées déjà vécues restent consultables pour réviser. Difficulté modérée, tentatives illimitées.
- **Quiz de surprise :** à l'heure choisie pour chaque activité surprise, questions plus précises et plus corsées, basées sur les détails culturels ou les observations précédentes. Réussite = révélation de l'activité. Tentatives illimitées.

Les questions pourront être sous forme de QCM, réponse libre, association, observation, logique ou calcul. Pour chaque question, la propriétaire pourra définir la bonne réponse et éventuellement une explication pédagogique affichée après la validation. Le code adulte commun permettra à David (et à la propriétaire) de passer ces étapes.

Le carnet actuel possède déjà un indicateur `surprise` et un `surprisePassword`, mais son mécanisme existant ne correspond pas à ces deux nouveaux quiz. Il faudra ajouter des réglages propres au guide familial : date/heure de disponibilité, source des questions (jour précédent ou jours précédents), niveau de difficulté, énoncés, réponses et explications. Le contenu d'une surprise reste absent du guide de Soline avant son heure de révélation.



### Quiz quotidien facultatif, réglé journée par journée

- Le quiz quotidien n'est pas obligatoire par défaut pour toutes les journées : l'administratrice décide, dans l'édition de chaque journée du carnet privé, si le quiz est nécessaire pour débloquer le lendemain.
- [x] Un champ de configuration par journée `dailyQuizRequired` (oui/non) est ajouté à l'éditeur de journée du carnet, sous forme de case à cocher.
- Si l'option est activée, la réussite du quiz de cette journée débloque la suivante.
- Si elle est désactivée, la journée suivante se débloque automatiquement selon le calendrier de publication, sans question intermédiaire.
- Les journées de transport, d'avion, d'arrivée tardive ou les journées volontairement légères pourront donc rester sans quiz.
- Ce réglage concerne uniquement le quiz quotidien de passage au lendemain. Le quiz spécial de révélation d'une surprise reste indépendant et peut être configuré même si le quiz quotidien est désactivé.
- Dans la maquette : le jour 1 est configuré sans quiz (trajet), le jour 2 avec quiz (journée de visite), pour illustrer les deux cas.

### Règles communes des défis pour David et Soline

- Les quiz quotidiens sont communs aux deux membres de la famille : David peut lui aussi répondre aux questions sur les visites de la veille.
- Chaque journée se débloque après réussite du quiz portant sur la journée précédente, avec tentatives illimitées et possibilité de revenir consulter les fiches déjà vues.
- Le quiz de surprise est distinct du quiz quotidien, plus exigeant, et ne révèle que l'activité surprise concernée.
- Le même code adulte pourra être utilisé par David ou l'utilisatrice pour passer les quiz et ouvrir directement le programme.
- Le code adulte reste une facilité d'accès, pas une protection forte contre quelqu'un qui inspecte le site.
- Les différences entre les deux liens restent limitées aux données affichées : David voit les tarifs et dépenses ; Soline ne les reçoit pas.
- La maquette interactive illustre maintenant les deux types de quiz, la progression par journée et le partage des défis entre profils. Elle reste une démonstration avec contenu fictif ; le code adulte n'y est volontairement pas configuré.

## Maquette

La page `famille/index.html` est une maquette visuelle autonome. Les exemples sont fictifs et clairement signalés comme tels. Elle ne lit aucune donnée Firebase et n'expose aucun vrai secret. Elle n'est pas encore publiée sur le site principal.


## Première lecture du modèle de données du carnet privé

Le fichier principal a été inspecté en lecture seule. La structure exploitable est :

- Voyage : `state.tripName`, `state.tripPlace`, `state.travelers`, `state.days`.
- Journée : `id`, `title`, `date`, `color`, `departure`, `weather`, `attention`, `morningAddress`, `steps`, `nextDeparture`, `nextInfo`, `region`, `activities`.
- Activité : horaires (`timeStart`, `timeEnd`, `duration`), déplacements (`walkLegs`, `walk`, `walkTransport`), contenu (`title`, `category`, `icon`, `address`, `openingHours`, `meetingAddress`, `info`, `attention`, `alert`, `alertText`), coordonnées pratiques (`phone`, `siteName`, `websiteLinks`, `ticketLinks`, `parking`), hébergement et randonnée.
- Champs sensibles à exclure de la version Soline : `price*`, `fee*`, `payment*`, `cashback*`, `countInTotals`, `notes`, ainsi que les champs de calcul et de suivi budgétaire.
- David reçoit les informations pratiques et les champs tarifaires/dépenses utiles, mais jamais de droits d'écriture.
- Les champs de surprise existants (`surprise`, `surprisePassword`) ne suffisent pas à eux seuls pour les deux quiz configurables. Il faudra ajouter une configuration de défis explicite, sans confondre le mot de passe historique d'une activité avec le code adulte commun.
- Les photos choisies dans la galerie peuvent être stockées en data URL locale ; elles ne sont pas automatiquement partageables par la synchronisation actuelle. Une stratégie de partage d'images devra être décidée avant publication.

Cette inspection n'a modifié aucun fichier du carnet principal ni aucune règle Firebase.

### État de la maquette interactive

- [x] Profils David / Soline avec affichage tarifaire différencié.
- [x] Même progression par quiz quotidien pour les deux profils.
- [x] Possibilité de relire la fiche de la journée avant de répondre.
- [x] Quiz de surprise séparé du quiz quotidien.
- [x] Tentatives illimitées dans la démonstration.
- [ ] Déverrouillage automatique 24 h avant l'heure de début réelle.
- [ ] Configuration des questions, réponses, explications et heures depuis le carnet privé.
- [ ] Code adulte réel à définir et relier à la publication.
- [ ] Publication sécurisée vers les deux documents distincts et règles Firestore en lecture seule.
- [ ] Synchronisation des photos et test mobile réel.



## Séparation du carnet privé et du guide familial

- [x] Retirer du carnet privé le bouton de bascule « Vue guide / Modifier » : les journées s'ouvrent désormais directement en mode modification.
- [x] Conserver les commandes de modification et de suppression des journées dans l'en-tête de chaque journée.
- [ ] Ajouter un bouton « Aperçu du guide familial » uniquement lorsque le vrai guide sera connecté aux données publiées ; ne pas pointer vers la maquette fictive.
- Le guide familial reste une application séparée, avec ses propres liens David et Soline. Le retrait du mode guide privé ne modifie ni les données du voyage ni les règles Firebase.


## Atelier de personnalisation du guide familial

- [x] Première maquette d'un atelier séparé : `famille/atelier.html`.
- [x] Choix des couleurs principales, secondaires, du fond et du texte.
- [x] Choix indépendant des polices de titres et de paragraphes (dont Fredoka et Playfair Display).
- [x] Réglage de l'arrondi des cartes.
- [x] Composition du guide : ajouter des rubriques (texte, photo, carte, quiz), les renommer, masquer/afficher, supprimer et déplacer vers le haut ou le bas.
- [x] Aperçu immédiat des changements dans l'atelier.
- [x] Enregistrement local des réglages dans le navigateur pour la maquette.
- [ ] Relier les réglages au carnet privé et les enregistrer dans les données du voyage.
- [ ] Prévoir une composition commune ou des variantes de présentation selon les destinataires, sans jamais mélanger leurs droits sur les données.
- [ ] Relier les rubriques à de vrais contenus du carnet (jours, activités, photos, cartes, quiz), avec ajout/suppression/déplacement sans effacer les données sources du carnet.
- [ ] Ajouter l'atelier à l'espace administrateur privé, protégé par l'accès propriétaire ; ne pas exposer les commandes de personnalisation aux visiteurs David/Soline.
- [ ] Tester le rendu mobile, ordinateur et le mode hors ligne.

**Principe retenu :** le carnet privé reste la source des informations de voyage. L'atelier permettra de choisir comment ces informations sont présentées dans le guide familial : couleurs, polices, ordre et visibilité des rubriques, et composition. Masquer ou retirer une rubrique du guide ne devra pas supprimer l'information correspondante du carnet privé. Les destinataires consulteront uniquement leur version publiée en lecture seule.
**État :** prototype d'atelier uniquement, non connecté aux données réelles, non publié et sans synchronisation multi-appareils. Les réglages de cette maquette sont enregistrés localement dans le navigateur.


## Essai des journées réelles sur l’appareil propriétaire

- [x] La maquette lit la clé locale `trip-data-v2` du carnet lorsque les deux pages sont ouvertes dans le même navigateur et sur le même domaine GitHub Pages.
- [x] Un sélecteur permet de charger n’importe quelle journée du carnet ; la journée 3 est présélectionnée pour le premier essai détaillé.
- [x] Le guide reprend le titre, la date, le départ, la météo, la région, les consignes, l’adresse de départ, les étapes, les activités, horaires, durées, informations, adresses, déplacements, liens et informations de stationnement.
- [x] Les photos de journée (`day.photos`) et les photos d’activité (`image` ou `hikePhoto`) sont affichées lorsqu’elles sont disponibles dans le navigateur.
- [x] Le profil David peut afficher les champs tarifaires d’activité présents ; le profil Soline masque les tarifs et frais dans l’affichage.
- [x] Le prénom saisi est mémorisé localement sur l’appareil et personnalise le message d’accueil.
- [x] Les photos stockées en data URL peuvent être visibles dans l’aperçu local, mais ne sont pas publiées ni partagées.
- [x] L’aperçu public `famille/preview.html` a été actualisé sur `main` ; la copie de travail `famille/index.html` a été actualisée sur `family-guide-preparation`.
- [ ] Tester visuellement la journée 3 sur le navigateur où le carnet réel est enregistré et confirmer que les informations attendues sont bien présentes.
- [ ] Après validation visuelle, construire le transfert des données filtrées vers les liens familiaux réels.

**Limite importante :** la lecture reste locale au navigateur propriétaire. Les proches, sur leurs propres appareils, ne voient pas encore ces données. Aucune donnée n’est envoyée à Firebase par cet aperçu et aucune règle Firestore n’a été modifiée.

## Préparation des données avant publication

- [x] Nouveau module isolé `famille/publication.js` sur la branche de préparation : il construit deux objets distincts à partir de l'état du carnet, sans modifier cet état et sans envoyer de données à Firebase.
- [x] Liste blanche de champs destinés au guide : les notes privées et les champs inconnus ne sont jamais copiés.
- [x] Version David : conserve les tarifs, frais, moyens/statuts de paiement, cashback et frais de stationnement.
- [x] Version Soline : ne contient pas les champs de prix, frais, paiement, cashback ou suivi des totaux ; les frais du parking sont également exclus.
- [x] Les images externes HTTP(S) sont conservées ; les images locales en data URL sont écartées et comptabilisées dans le rapport, car elles ne sont pas encore hébergées pour les proches.
- [x] Test de cloisonnement avec données fictives : contrôle de la conservation des tarifs David, de leur absence chez Soline, de l'exclusion des notes privées et de l'absence des photos locales.
- [ ] Intégrer ce module à un écran d'aperçu propriétaire, puis connecter l'authentification et la publication après validation des règles Firestore.

**Important :** ce module prépare uniquement les deux jeux de données. Il ne crée pas de lien familial, n'écrit pas dans Firebase et n'autorise aucun accès. La synchronisation actuelle `trips/<code>` reste totalement séparée.


## Aperçu propriétaire des versions destinataires

- [x] Ajout d'une entrée « Aperçu du guide familial » dans le menu du carnet sur la branche de préparation.
- [x] Sélecteur de destinataire David / Soline et sélecteur de journée.
- [x] Aperçu des activités, horaires, adresses, informations et visuels disponibles dans les données filtrées.
- [x] Les tarifs présents sont affichés dans l'aperçu David ; l'aperçu Soline est alimenté par l'objet filtré sans champs tarifaires.
- [x] Avertissement lorsque des photos locales ne peuvent pas encore être partagées.
- [x] Aucun envoi réseau, écriture Firebase ou changement des données du voyage depuis cet aperçu.
- [x] Scripts intégrés vérifiés syntaxiquement ; cache de la branche de préparation actualisé.
- [ ] Essai visuel par la propriétaire sur téléphone et PC ; vérifier quelques journées réelles, en particulier les informations et tarifs attendus.
- [ ] Après validation, prévoir le transfert sécurisé et la publication réelle, sans fusionner la branche dans `main` avant autorisation.

**Accès de test :** branche `family-guide-preparation` uniquement. Cette fonctionnalité n'est pas encore présente sur le carnet public principal.


### Éditeur et rendu des quiz souvenir quotidiens — première version flexible
- Ajouté au formulaire de création/modification d'une journée sur la branche de préparation.
- Le réglage reste facultatif et décoché par défaut.
- L'administratrice peut ajouter autant de questions que nécessaire, puis les modifier ou les supprimer.
- Chaque question accepte de 2 à 4 propositions, avec choix de la bonne réponse et explication facultative.
- Une journée ne peut pas être enregistrée avec le quiz activé sans au moins une question complète.
- Les questions sont enregistrées dans `day.dailyQuizQuestions`; le module de préparation les conserve dans les deux versions familiales, sans les mélanger aux défis surprise.
- Le rendu du guide familial affiche maintenant les vraies questions enregistrées. Chaque réponse correcte valide sa question; le jour suivant ne se débloque qu'une fois toutes les questions réussies. Les erreurs peuvent être retentées sans limite.
- Vérifications effectuées : syntaxe JavaScript du carnet, du guide familial et du module de préparation.
- Limite actuelle : le guide familial reste une maquette/aperçu local, pas encore relié à la lecture des documents Firestore publiés. Le quiz surprise est encore une démonstration fixe.
- Cette version est uniquement sur `family-guide-preparation` : pas encore dans le carnet principal ni dans les guides familiaux accessibles par lien. Aucun changement Firebase ou synchronisation du carnet privé.
