import { unRM } from './calculs'
import { type ChargeReps, type Muscle, MUSCLES, type Seance, type TypeCharge } from './types'

/** Un exercice pendant une séance. Seules les vraies séries validées comptent : l'échauffement est rangé ailleurs. */
export interface Point {
  id: string
  le: number
  seance: string
  type: TypeCharge
  series: ChargeReps[]
  charge: number
  /** 1RM estimé, null au poids du corps : la part du corps soulevée n'est pas connue. */
  rm: number | null
  /** En kg soulevés. Au poids du corps : nombre total de reps. */
  volume: number
  reps: number
}

const series = (s: Seance) => s.blocs.flatMap((b) => b.exercices.flatMap((e) => e.series.filter((x) => x.faite)))

/** Kilos réellement soulevés par rep, pour le volume. */
function parRep(charge: number, type: TypeCharge, poids: number): number {
  if (type === 'lest') return poids + charge
  return type === 'haltere' ? 2 * charge : charge
}

/** Du plus ancien au plus récent, comme `seances`. */
export function pointsDe(seances: Seance[], exercice: string): Point[] {
  return seances.flatMap((s) => {
    const faites = series(s)
      .filter((x) => x.exercice === exercice)
      .map(({ charge, reps }) => ({ charge: charge ?? 0, reps }))
    if (!faites.length) return []
    const { type } = s.catalogue[exercice]
    const corps = type === 'corps'
    return {
      id: s.id,
      le: s.debut,
      seance: s.nom,
      type,
      series: faites,
      charge: Math.max(...faites.map((x) => x.charge)),
      rm: corps ? null : Math.max(...faites.map((x) => unRM(x.charge, x.reps, type, s.poids))),
      volume: faites.reduce((n, x) => n + (corps ? x.reps : parRep(x.charge, type, s.poids) * x.reps), 0),
      reps: Math.max(...faites.map((x) => x.reps)),
    }
  })
}

export type Mesure = 'charge' | 'rm' | 'volume' | 'reps'

/** Le meilleur point pour cette mesure, le plus ancien en cas d'égalité : c'est là que le record est tombé. */
export const record = (points: Point[], m: Mesure): Point | null =>
  points.reduce<Point | null>((a, b) => (a && (a[m] ?? 0) >= (b[m] ?? 0) ? a : b), null)

/** Exercices déjà faits, du plus récent au plus ancien, avec leur dernier point. */
export function exercicesFaits(seances: Seance[]): { id: string; nom: string; dernier: Point }[] {
  const vus = new Map<string, { id: string; nom: string; dernier: Point }>()
  for (const s of seances.toReversed()) {
    for (const { exercice } of series(s)) {
      if (vus.has(exercice)) continue
      vus.set(exercice, { id: exercice, nom: s.catalogue[exercice].nom, dernier: pointsDe([s], exercice)[0] })
    }
  }
  return [...vus.values()]
}

// --- Semaines ---

/** Le lundi à minuit, décalé de `semaines`. Passe par le calendrier : un changement d'heure ne le fausse pas. */
export function lundi(ms: number, semaines = 0): number {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + 7 * semaines).getTime()
}

export const dansSemaine = (seances: Seance[], debut: number) =>
  seances.filter((s) => s.debut >= debut && s.debut < lundi(debut, 1))

/** Nombre de séries validées par groupe musculaire. */
export function seriesParMuscle(seances: Seance[]): Map<Muscle, number> {
  const n = new Map<Muscle, number>()
  for (const s of seances) {
    for (const x of series(s)) {
      const { muscle } = s.catalogue[x.exercice]
      n.set(muscle, (n.get(muscle) ?? 0) + 1)
    }
  }
  return new Map(MUSCLES.filter((m) => n.has(m)).map((m) => [m, n.get(m)!]))
}

/** Semaines d'entraînement d'affilée avant celle-ci. Une semaine légère ou sans séance remet à zéro. */
export function semainesDaffilee(seances: Seance[], maintenant: number): number {
  let n = 0
  for (;;) {
    const faites = dansSemaine(seances, lundi(maintenant, -n - 1))
    if (!faites.length || faites.some((s) => s.legere)) return n
    n++
  }
}

/** Après 6 semaines, et tant qu'aucune séance de la semaine n'est commencée. */
export const proposerLegere = (seances: Seance[], maintenant: number) =>
  semainesDaffilee(seances, maintenant) >= 6 && !dansSemaine(seances, lundi(maintenant)).length
