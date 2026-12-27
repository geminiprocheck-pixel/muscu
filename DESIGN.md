---
name: Muscu
description: Suivi de séance lisible d'un coup d'œil, à une main
colors:
  fond: "#1f2024"
  plan: "#2a2c31"
  touche: "#3b3d44"
  trait: "#3b3d44"
  bord: "#8d9099"
  texte: "#f4f3f0"
  texte-2: "#b6b8c0"
  action: "#f4f3f0"
  temps: "#ff5b2e"
  fait: "#5c3022"
  donnee: "#b6b8c0"
  alerte: "#f0c04a"
  danger: "#ff8f87"
typography:
  chiffres:
    fontFamily: "Geist, system-ui, sans-serif"
    fontWeight: 600
  titre:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 600
  texte:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
rounded:
  case: "16px"
  touche: "14px"
  principal: "18px"
  feuille: "28px"
components:
  principal:
    backgroundColor: "{colors.action}"
    textColor: "{colors.fond}"
    rounded: "{rounded.principal}"
    height: "60px"
  secondaire:
    backgroundColor: "{colors.touche}"
    textColor: "{colors.texte}"
    rounded: "{rounded.touche}"
---

## Overview

Un écran montre une seule chose à faire. L'app sert entre deux séries, d'une main, téléphone posé à un mètre. Les valeurs du mode clair et la feuille de style complète sont dans `src/style.css`.

## Colors

- **Graphite et ivoire.** L'ivoire porte l'action : bouton principal, série en cours, choix fait. En clair, il devient noir.
- **Le vermillon porte le temps et la progression, rien d'autre** : barre du repos, travail d'un Tabata, série faite, dernière valeur d'une courbe, jauge, flash de fin.
- À faire = surface sombre. En cours = ivoire plein. Faite = teinte vermillon et coche. Échauffement = tirets. L'état ne dépend jamais de la couleur seule.

## Typography

Geist, embarquée (`src/polices`), pour un rendu identique sur tous les téléphones. Graisse 600 au plus : la hiérarchie vient de la taille et de l'interlettrage serré, pas du gras. Huit tailles : 0,875, 1 (texte), 1,1875, 1,3125, 1,625 (titre), 2,25, 2,75 et 4 rem. Les chiffres des minuteurs suivent la place disponible. Crénage coupé sur les charges, sinon la virgule disparaît.

## Layout

- Colonne unique, 480 px au plus. En-tête, contenu qui défile, puis barre du bas avec les actions.
- Le repos prend toute la place libre entre le contenu et la barre du bas.
- Cibles d'au moins 48 px, bouton principal de 60 px (56 px sur petit écran), marges `env(safe-area-inset-*)`.

## Elevation & Depth

Aucun dégradé ni ombre portée, juste un filet clair en haut des surfaces. La profondeur vient de trois gris : `fond`, `plan` (barre du bas, panneaux, séance choisie), `touche` (commandes).

## Components

- **Case** : une série, charge au-dessus, reps dessous. Un appui la choisit pour la corriger.
- **Feuille** : `<dialog>` natif qui monte du bas. Celles qui contiennent un champ se placent en haut, hors du clavier.
- **Avis** : une ligne sous l'en-tête, seulement si quelque chose demande une réaction.
- **Compteur** : un réglage par ligne, nom à gauche, valeur entre deux boutons. Toucher la valeur ouvre le clavier.
- **Encart** : surface `plan`, pour une question qui attend une réponse (progression, semaine légère). Les boutons disent ce qu'ils font.
- **Cadran** : un minuteur en plein écran. Travail sur fond vermillon, repos sur fond graphite.
- **Courbe** : une seule mesure à la fois, jamais deux échelles. Le passé en gris `donnee`, la dernière valeur en vermillon. La valeur touchée s'affiche au-dessus, là où le doigt ne la cache pas, et la liste des séances reprend tous les chiffres.

## Do's and Don'ts

- Pas de cartes, pas de messages de motivation, pas d'icône sans nom accessible.
- Un seul bouton ivoire par écran. Pendant le repos, « Passer le repos » reste secondaire.
- Une animation répond à un geste ou à un progrès réel : valider, régler, avancer, battre un record. Jamais en boucle, jamais bloquante, uniquement `transform` et `opacity` (`src/effets.tsx`). Tout s’éteint si le téléphone réduit les animations.
- Récompenser ce qui est fait, sans jamais reprocher un repos : pas de compteur qui menace, pas de notification pour faire revenir. La seule notification est celle du minuteur, si elle est demandée.
