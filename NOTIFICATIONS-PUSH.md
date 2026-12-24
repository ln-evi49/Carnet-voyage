# Notifications push du carnet de voyage

Le code prépare l'inscription des appareils, la programmation Firestore et l'envoi serveur. Les notifications ne seront réellement envoyées application fermée qu'après le déploiement des Cloud Functions.

## Pré-requis Firebase

- Projet Firebase : `carnet-voyage-ln-evi49`
- Activer Cloud Functions et Cloud Scheduler. Le plan Blaze (facturation) est requis pour les fonctions planifiées.
- Installer Firebase CLI et être connecté au compte qui administre ce projet. L'authentification anonyme Firebase doit être activée (elle est déjà utilisée par le classement DAY'FI).

## Générer les clés Web Push

Sur un ordinateur avec Node.js :

```bash
npx web-push generate-vapid-keys
```

Conserver la clé privée uniquement comme secret Firebase. La clé publique doit être renseignée dans `carnet-voyage-hebergement/push-notifications.js`, à la place de `REMPLACER_PAR_LA_CLE_PUBLIQUE_VAPID`. Lors du déploiement, Firebase demandera aussi la valeur de `VAPID_PUBLIC_KEY` : colle exactement la même clé publique, puis renseigne `VAPID_SUBJECT` avec une adresse de contact au format `mailto:...`.

Puis, depuis la racine du dépôt :

```bash
firebase functions:secrets:set VAPID_PRIVATE_KEY --project carnet-voyage-ln-evi49
```

Coller la clé privée lorsque Firebase la demande. Déployer ensuite :

```bash
firebase deploy --only functions,firestore:indexes --project carnet-voyage-ln-evi49
```

Au premier déploiement, Firebase peut demander d'activer les API Cloud Functions, Cloud Build et Cloud Scheduler.

## Utilisation

1. Ouvrir le carnet ou un guide en étant connecté à Internet.
2. Dans « Notifications », autoriser les notifications sur cet appareil. Chaque guide s'inscrit avec son propre rôle sur son téléphone.
3. Créer un message, choisir la date, l'heure et les destinataires.
4. Le serveur vérifie les notifications dues chaque minute et les envoie aux appareils inscrits pour le voyage et le rôle choisis.

Les rôles disponibles sont : Carnet, Hélène, David, Soline et Famille. Chaque téléphone doit autoriser les notifications depuis le carnet ou le guide correspondant. Le carnet et les quatre guides doivent avoir été publiés au moins une fois pour que leurs identifiants soient reliés. Les fonctions callable utilisent l'authentification anonyme Firebase ; elle doit rester activée.

## Données

- `pushSubscriptions` : abonnements Web Push par voyage et rôle.
- `pushSchedules` : messages, destinataires, date d'envoi et état d'exécution.

Les identifiants de publication des quatre guides relient les abonnements et les programmations au même voyage. Une même installation de guide peut s'inscrire à plusieurs rôles ; le serveur conserve ces rôles ensemble.
