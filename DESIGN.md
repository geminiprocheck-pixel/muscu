---
name: Muscu
description: Suivi de séance lisible d'un coup d'œil, à une main
colors:
  fond: "#0d1b2e"
  plan: "#172a43"
  touche: "#294465"
  trait: "#5b779c"
  texte: "#f4f7fb"
  texte-2: "#b9c8dc"
  maintenant: "#ffd029"
  fait: "#3a5b84"
  donnee: "#5b98da"
  alerte: "#ffb673"
  danger: "#ff9a8c"
typography:
  chiffres:
    fontFamily: "Encode Sans, system-ui, sans-serif"
    fontWeight: 750
    fontVariation: "largeur 75 %, chiffres tabulaires"
  titre:
    fontFamily: "Encode Sans, system-ui, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 700
  texte:
    fontFamily: "Encode Sans, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 450
rounded:
  case: "10px"
  touche: "12px"
  principal: "14px"
  feuille: "20px"
components:
  principal:
    backgroundColor: "{colors.maintenant}"
    textColor: "{colors.fond}"
    rounded: "{rounded.principal}"
    height: "64px"
  secondaire:
    backgroundColor: "{colors.touche}"
    textColor: "{colors.texte}"
    rounded: "{rounded.touche}"
---

## Overview

Un écran montre une seule chose à faire. L'app sert entre deux séries, d'une main, téléphone posé à un mètre. Les valeurs du mode clair et la feuille de style complète sont dans `src/style.css`.

## Colors

- **Le jaune veut toujours dire « maintenant »** : série en cours, compte à rebours, bouton principal, option choisie, flash de fin. Jamais de jaune décoratif.
- Fait = bleu plein. À faire = contour. Échauffement = tirets. L'état ne dépend donc jamais de la couleur seule.
- En clair, le jaune reste un fond avec du texte encre. Les chiffres du repos passent en encre.

## Typography

Une seule police, embarquée (`src/polices`), pour un rendu identique sur tous les téléphones. Neuf tailles, pas une de plus : 0,875, 1, 1,0625 (texte), 1,1875, 1,3125, 1,625 (titre), 2,25, 2,75 et 4 rem. Seuls les chiffres des minuteurs suivent la place disponible. Largeur 85 % pour le texte, 75 % pour les chiffres. Ne pas utiliser le raccourci CSS `font` : le minificateur y glisse la largeur en %, ce qui annule la règle.

## Layout

- Colonne unique, 480 px au plus. En-tête, contenu qui défile, puis barre du bas avec les actions.
- Le repos prend toute la place libre entre le contenu et la barre du bas.
- Cibles d'au moins 48 px, bouton principal de 64 px (58 px sur petit écran), marges `env(safe-area-inset-*)`.

## Elevation & Depth

Aucune ombre, aucun dégradé. Deux fonds seulement : `fond` et `plan` (barre du bas, panneaux).

## Components

- **Case** : une série, charge au-dessus, reps dessous. Un appui la choisit pour la corriger.
- **Feuille** : `<dialog>` natif qui monte du bas. Celles qui contiennent un champ se placent en haut, hors du clavier.
- **Avis** : une ligne sous l'en-tête, seulement si quelque chose demande une réaction.
- **Compteur** : un réglage par ligne, nom à gauche, valeur entre deux boutons. Toucher la valeur ouvre le clavier.
- **Encart** : contour jaune, pour une question qui attend une réponse (progression, semaine légère). Les boutons disent ce qu'ils font.
- **Cadran** : un minuteur en plein écran. Travail sur fond jaune, repos sur fond bleu.
- **Courbe** : une seule mesure à la fois, jamais deux échelles. Le passé en bleu `donnee`, la dernière valeur en jaune. La valeur touchée s'affiche au-dessus, là où le doigt ne la cache pas, et la liste des séances reprend tous les chiffres.

## Do's and Don'ts

- Pas de cartes, pas de messages de motivation, pas d'icône sans nom accessible.
- Un seul bouton jaune par écran. Pendant le repos, « Passer le repos » reste secondaire.
- Les animations durent moins de 200 ms et signalent un changement. Seul le flash fait exception.
