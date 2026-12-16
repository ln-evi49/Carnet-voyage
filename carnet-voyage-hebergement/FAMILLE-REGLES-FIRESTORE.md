# Règles Firestore – publication des guides familiaux

Document de préparation uniquement. **Ne pas remplacer les règles Firestore existantes avec ce fichier entier.**
Les deux blocs ci-dessous sont à ajouter à l'intérieur du bloc `match /databases/{database}/documents {`, en conservant intégralement la règle actuelle `trips/{tripId}` et les éventuelles autres règles.

## Identité du propriétaire

UID du compte Firebase propriétaire déjà créé :

`Q2yA8u7HVUZpF0TI9KOlpeHYDjB2`

## Règles à ajouter

```javascript
match /familyGuidesDavid/{shareId} {
  allow get: if true;
  allow list: if false;

  allow create, update: if request.auth != null
    && request.auth.uid == "Q2yA8u7HVUZpF0TI9KOlpeHYDjB2"
    && request.resource.data.keys().hasAll(['payload', 'publishedAt', 'version'])
    && request.resource.data.keys().hasOnly(['payload', 'publishedAt', 'version'])
    && request.resource.data.payload is string
    && request.resource.data.payload.size() < 700000
    && request.resource.data.publishedAt is timestamp
    && request.resource.data.version is int;

  allow delete: if request.auth != null
    && request.auth.uid == "Q2yA8u7HVUZpF0TI9KOlpeHYDjB2";
}

match /familyGuidesSoline/{shareId} {
  allow get: if true;
  allow list: if false;

  allow create, update: if request.auth != null
    && request.auth.uid == "Q2yA8u7HVUZpF0TI9KOlpeHYDjB2"
    && request.resource.data.keys().hasAll(['payload', 'publishedAt', 'version'])
    && request.resource.data.keys().hasOnly(['payload', 'publishedAt', 'version'])
    && request.resource.data.payload is string
    && request.resource.data.payload.size() < 700000
    && request.resource.data.publishedAt is timestamp
    && request.resource.data.version is int;

  allow delete: if request.auth != null
    && request.auth.uid == "Q2yA8u7HVUZpF0TI9KOlpeHYDjB2";
}
```

## Pourquoi ces règles

- David et Soline peuvent lire un document précis si leur lien contient son identifiant aléatoire.
- Aucun des deux ne peut lister la collection.
- Les visiteurs ne peuvent ni créer, ni modifier, ni supprimer les documents.
- Seul le compte propriétaire peut publier, remplacer ou retirer les guides.
- Les données David et Soline sont stockées dans deux collections distinctes. Les champs tarifaires ne doivent jamais être copiés dans le document Soline.
- Ces règles ne concernent pas `trips/{tripId}` et ne modifient pas la synchronisation du carnet.

## Avant activation

1. Lire les règles actuellement déployées dans Firebase et vérifier leur structure exacte.
2. Ajouter uniquement ces deux blocs dans le bon bloc parent.
3. Vérifier que les règles actuelles de `trips/{tripId}` sont inchangées.
4. Publier les règles, puis tester : lecture du lien David, lecture du lien Soline, refus d'écriture anonyme, refus d'écriture par un autre compte, autorisation du propriétaire.
5. Le front-end de publication ne doit être activé qu'après ces tests.

**État :** préparation écrite ; ces règles ne sont pas encore déployées dans Firebase. Aucun changement de données ou de synchronisation n'a été effectué.
