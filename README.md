# Muscu

Suivi de musculation sur téléphone. Sans compte, sans serveur, utilisable hors connexion.

L'app : https://geminiprocheck-pixel.github.io/muscu/

## Lancer

Il faut Node 22 ou plus récent.

```bash
npm install
npm run dev
```

## Tester

```bash
npm test
```

## Déployer

```bash
npm run publier
```

Lance les tests, construit le site et l'envoie sur la branche `gh-pages`, que GitHub Pages met en ligne en HTTPS.

Pour un autre hébergeur : `npm run build`, puis envoyer le dossier `dist`. Il marche à la racine ou dans un sous-dossier, mais toujours en **HTTPS** : sans lui, ni l'installation ni le hors-ligne ne fonctionnent.

Garde toujours la même adresse : les données du téléphone y sont liées. Une nouvelle version s'installe en arrière-plan et sert à l'ouverture suivante (la date de version est en bas de l'aide).

## Sauvegarder mes données

Tout est enregistré sur le téléphone, dans l'app installée. L'export n'existe pas encore : d'ici là, ne supprime pas l'app et ne vide pas les données du site.

## Repères dans le code

| Fichier | Contenu |
|---|---|
| `src/programme.ts` | Les exercices et les trois séances installés au départ |
| `src/seance.ts` | Déroulé d'une séance : pré-remplissage, supersets, repos, durée |
| `src/calculs.ts`, `src/repos.ts` | Échauffements, 1RM, minuteur de repos |
| `src/db.ts` | Base locale (Dexie) |
| `src/telephone.ts` | Son, vibration, écran allumé, installation |
| `src/ecrans/` | Accueil, séance, aide, installation |

Police : Encode Sans, licence SIL OFL (`src/polices`).
