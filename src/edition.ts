import type { Bloc, Exercice, Modele, Prevu } from './types'

/** Toutes ces fonctions rendent une nouvelle séance du programme, sans toucher à l'ancienne. */

const nouvelId = () => crypto.randomUUID()
const indexBloc = (m: Modele, id: string) => m.blocs.findIndex((b) => b.exercices.some((p) => p.id === id))
export const trouver = (m: Modele, id: string) => m.blocs.flatMap((b) => b.exercices).find((p) => p.id === id)
export const blocContenant = (m: Modele, id: string): Bloc<Prevu> | undefined => m.blocs[indexBloc(m, id)]
export const nombreSeries = (m: Modele) => m.blocs.flatMap((b) => b.exercices).reduce((n, p) => n + p.series, 0)

function echanger<T>(liste: T[], i: number, j: number): T[] {
  if (i < 0 || j < 0 || i >= liste.length || j >= liste.length) return liste
  return liste.with(i, liste[j]).with(j, liste[i])
}

export const modifier = (m: Modele, id: string, f: (p: Prevu) => Partial<Prevu>): Modele => ({
  ...m,
  blocs: m.blocs.map((b) => ({ ...b, exercices: b.exercices.map((p) => (p.id === id ? { ...p, ...f(p) } : p)) })),
})

export const modifierBloc = (m: Modele, id: string, f: (b: Bloc<Prevu>) => Partial<Bloc<Prevu>>): Modele => ({
  ...m,
  blocs: m.blocs.map((b, i) => (i === indexBloc(m, id) ? { ...b, ...f(b) } : b)),
})

/** Monte (-1) ou descend (1) un exercice : d'abord dans son superset, puis le superset entier. */
export function deplacer(m: Modele, id: string, sens: -1 | 1): Modele {
  const i = indexBloc(m, id)
  const { exercices } = m.blocs[i]
  const j = exercices.findIndex((p) => p.id === id)
  if (exercices[j + sens]) return modifierBloc(m, id, () => ({ exercices: echanger(exercices, j, j + sens) }))
  return { ...m, blocs: echanger(m.blocs, i, i + sens) }
}

/** Met l'exercice (et son bloc) en superset avec le bloc précédent. */
export function grouper(m: Modele, id: string): Modele {
  const i = indexBloc(m, id)
  if (i < 1) return m
  const [avant, bloc] = [m.blocs[i - 1], m.blocs[i]]
  const reuni = {
    ...avant,
    repos: Math.max(avant.repos, bloc.repos),
    exercices: [...avant.exercices, ...bloc.exercices],
  }
  return { ...m, blocs: m.blocs.toSpliced(i - 1, 2, reuni) }
}

/** Sort l'exercice de son superset et le place juste après. */
export function degrouper(m: Modele, id: string): Modele {
  const i = indexBloc(m, id)
  const bloc = m.blocs[i]
  if (bloc.exercices.length < 2) return m
  const reste = { ...bloc, exercices: bloc.exercices.filter((p) => p.id !== id) }
  const seul = { id: nouvelId(), repos: bloc.repos, exercices: [trouver(m, id)!] }
  return { ...m, blocs: m.blocs.toSpliced(i, 1, reste, seul) }
}

export function supprimerExercice(m: Modele, id: string): Modele {
  const blocs = m.blocs.map((b) => ({ ...b, exercices: b.exercices.filter((p) => p.id !== id) }))
  return { ...m, blocs: blocs.filter((b) => b.exercices.length) }
}

/** La copie a son propre id : son historique commence à zéro à cet emplacement. */
export function dupliquerExercice(m: Modele, id: string): Modele {
  const i = indexBloc(m, id)
  const copie = { id: nouvelId(), repos: m.blocs[i].repos, exercices: [{ ...trouver(m, id)!, id: nouvelId() }] }
  return { ...m, blocs: m.blocs.toSpliced(i + 1, 0, copie) }
}

const auCorps = (e: Exercice) => e.type === 'lest' || e.type === 'corps'

export const chargeInitiale = (e: Exercice) => (auCorps(e) ? 0 : null)

export function ajouterExercice(m: Modele, e: Exercice): Modele {
  const prevu: Prevu = {
    id: nouvelId(),
    exercice: e.id,
    series: 3,
    reps: [8, 12],
    charge: chargeInitiale(e),
    echauffement: { type: 'aucun' },
    facultatif: false,
    consigne: '',
    alternatives: [],
  }
  return { ...m, blocs: [...m.blocs, { id: nouvelId(), repos: 90, exercices: [prevu] }] }
}

export const nouveauModele = (ordre: number): Modele => ({
  id: nouvelId(),
  nom: 'Nouvelle séance',
  jour: 0,
  ordre,
  blocs: [],
})

export const dupliquerModele = (m: Modele, ordre: number): Modele => ({
  ...m,
  id: nouvelId(),
  nom: `${m.nom} (copie)`,
  jour: 0,
  ordre,
  blocs: m.blocs.map((b) => ({
    ...b,
    id: nouvelId(),
    exercices: b.exercices.map((p) => ({ ...p, id: nouvelId() })),
  })),
})
