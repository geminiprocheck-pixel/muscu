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

Lance les tests, construit le site et l'envoie sur la branche `gh-pages`, que GitHub Pages met en ligne en HTTPS. Les téléphones qui ont l'app voient « Une nouvelle version est prête » sur l'accueil.

Pour un autre hébergeur : `npm run build`, puis envoyer le dossier `dist`, toujours en **HTTPS**. Attention, les données du téléphone sont liées à l'adresse : avant d'en changer, faire une sauvegarde et la restaurer à la nouvelle.

## Sauvegarder mes données

Tout est enregistré sur le téléphone, dans l'app installée. Dans **Aide et réglages** (icône en haut à droite de l'accueil) :

- **Sauvegarder mes données** crée un fichier JSON complet, à garder hors du téléphone.
- **Restaurer une sauvegarde** remplace tout par le contenu d'un fichier, après confirmation.
- **Exporter l'historique en CSV** donne une ligne par série, pour un tableur.

L'app le rappelle après 30 jours sans sauvegarde. Supprimer l'app efface les données.

## Limites

- Écran verrouillé ou autre app au premier plan : le téléphone endort l'app. Sur iPhone, le bouton **Horloge** lance le vrai minuteur du téléphone par un raccourci « Repos Muscu », à créer une fois. Une notification avec l'heure de fin est aussi proposée, sans décompte ni sonnerie.
- Les bips sont éteints au départ : l'app n'ouvre alors aucun son et ne peut pas interrompre la musique. Le flash plein écran signale la fin. Pas de vibration sur iPhone.

## Repères dans le code

| Fichier | Contenu |
|---|---|
| `src/programme.ts` | Les exercices et les trois séances installés au départ |
| `src/seance.ts` | Déroulé d'une séance : pré-remplissage, supersets, repos, progression, semaine légère |
| `src/calculs.ts`, `src/repos.ts`, `src/minuteurs.ts` | Échauffements, 1RM, minuteurs |
| `src/edition.ts` | Modification du programme |
| `src/suivi.ts`, `src/sauvegarde.ts` | Records, semaines, export et import |
| `src/db.ts` | Base locale (Dexie) |
| `src/telephone.ts` | Son, vibration, écran allumé, installation, mises à jour, partage |
| `src/ecrans/` | Les écrans |

Chaque séance garde une copie du programme et des exercices du jour : modifier le programme ne change jamais l'historique.

Police : Geist, licence SIL OFL (`src/polices`).
