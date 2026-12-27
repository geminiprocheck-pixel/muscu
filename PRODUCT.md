# Product

<!-- impeccable:product-schema 1 -->

Source : le cahier des charges de l'utilisateur. Rien n'a été déduit au-delà, sauf mention « (déduit) ».

## Platform

web

## Stack

Imposée par l'utilisateur : Vite, React, TypeScript, Dexie (IndexedDB), vite-plugin-pwa, Vitest. Peu de dépendances, code simple.

## Users

Une seule personne, qui s'entraîne trois fois par semaine en salle (lundi, mercredi, vendredi). Elle utilise l'app sur son téléphone, entre deux séries, d'une seule main, souvent avec le son coupé. Son besoin : savoir quoi faire maintenant, noter la série, être prévenue quand le repos est fini.

## Product Purpose

Suivre une séance de musculation sans y penser : valider une série en un appui, lancer le bon repos tout seul, retrouver les valeurs de la dernière fois. Réussi si la séance tient en 1h10 (1h20 maximum) et si aucune donnée n'est perdue.

## Positioning

Application personnelle : pas de compte, pas de serveur, pas de publicité, pas de tracking. Tout reste sur le téléphone et marche en mode avion.

## Operating Context

- Salle de sport, réseau parfois absent, téléphone posé sur un banc ou au sol.
- Séances interrompues : appel, changement d'app, téléphone verrouillé ou redémarré.
- PWA installée sur l'écran d'accueil, iPhone (Safari) et Android (Chrome).

## Capabilities and Constraints

- Interface entièrement en français, charges en kg.
- Les minuteurs se calculent à partir d'une heure de fin enregistrée, jamais en comptant des ticks.
- Une PWA sans serveur ne peut pas sonner de façon fiable écran verrouillé : l'aide le dit clairement, et propose de lancer le minuteur de l'iPhone à la place (`src/ecrans/Horloge.tsx`).
- L'utilisateur écoute sa musique en continu : l'app n'ouvre aucun son tant que les bips ne sont pas allumés, et ne prend jamais la main sur l'audio.
- La vibration n'existe pas sur Safari iOS.
- Sur iPhone, Safari et l'app installée peuvent avoir des données séparées : l'app invite à s'installer avant toute saisie.
- Modifier le programme n'altère jamais l'historique.
- Rien n'est automatique dans la progression : l'utilisateur confirme toujours.
- Charges dégressives par défaut : série lourde d'abord, puis 10 % de moins par série (5 % aux tractions, corps compris) et plus de reps. Réglable par exercice, zéro pour une charge constante.
- Termes : séance, série, série d'échauffement, reps, charge, lest, « /main » (par haltère), superset, tour, facultatif (F).

## Brand Commitments

- Sobre et fonctionnel. Pas de dégradés décoratifs, pas de cartes partout, pas de messages de motivation.
- Mode sombre par défaut, mode clair disponible.
- Gros chiffres, fort contraste, actions principales en bas de l'écran.

## Evidence on Hand

Le programme réel de l'utilisateur (trois séances), installé par défaut. Aucune donnée d'entraînement passée : ne pas en inventer dans l'app.

## Product Principles

1. Ce que je dois faire maintenant se lit en moins d'une seconde.
2. Le geste le plus fréquent (valider) coûte un seul appui.
3. Ne jamais faire semblant : si le son, l'écran ou le stockage ne sont pas garantis, l'app le dit.
4. Ne jamais perdre une série saisie.

## Accessibility & Inclusion

- Zones tactiles d'au moins 48 px, fort contraste, zones de sécurité respectées (encoche, barre du bas).
- La fin d'un minuteur est signalée par le son, un flash plein écran et la vibration quand elle existe.
