# Movie Quest

Jeu de soirée sur téléphone, dans l'esprit de Hitster : une bande-annonce se lance sans son titre, et on devine si le film est sorti avant ou après ses repères.

- De 2 à 8 joueurs ou équipes sur un seul téléphone.
- Chaque joueur commence avec une année au hasard et 2 jetons.
- 2 176 films, de 1931 à 2025. Les bandes-annonces viennent de YouTube : il faut une connexion internet.

## Mettre en ligne

Site statique, rien à compiler. Le jeu doit être ouvert depuis une adresse en ligne : YouTube refuse la lecture depuis un fichier ouvert directement.

- **Render** : New > Static Site, choisir ce dépôt, Build Command vide, Publish Directory `.`

## Fichiers

- `index.html`, `style.css`, `jeu.js` : le jeu
- `films.js` : la liste des films
- `bungee.woff2`, `instrument-sans.woff2` : polices (licence OFL)
- `manifest.webmanifest`, `icon-*.png` : installation sur l'écran d'accueil

## Ajouter un film

Dans `films.js`, une ligne par film dans la liste `F` (français) ou `I` (étrangers) :

    titre|titre original|année|1 si grand film|affiche TMDB|bandes-annonces VF|bandes-annonces VO

Une bande-annonce s'écrit `identifiantYouTube:durée en secondes`. Plusieurs sont séparées par des virgules : si l'une a disparu, le jeu passe à la suivante.

Données : [TrailerDB](https://github.com/mhadifilms/trailerdb) (MIT) et TMDB. Ce jeu utilise TMDB mais n'est ni approuvé ni certifié par TMDB.
