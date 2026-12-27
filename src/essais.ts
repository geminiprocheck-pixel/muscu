import { MODELES } from './programme'
import type { Modele } from './types'

/** Pour les tests : le programme à charge constante, sans le dégressif. */
export const CONSTANTS = MODELES.map((m): Modele => ({
  ...m,
  blocs: m.blocs.map((b) => ({ ...b, exercices: b.exercices.map((p) => ({ ...p, degressif: 0 })) })),
}))
