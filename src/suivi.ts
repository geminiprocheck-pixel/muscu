import { unRM } from './calculs'
import { type ChargeReps, type Meilleur, type Muscle, MUSCLES, type Seance, type TypeCharge } from './types'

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

// --- Records en direct ---

function meilleur(series: ChargeReps[], type: TypeCharge, poids: number): Meilleur | null {
  if (!series.length) return null
  const charge = Math.max(...series.map((x) => x.charge))
  const scores = series.flatMap((x) =>
    type !== 'corps' ? unRM(x.charge, x.reps, type, poids) : x.charge === charge ? x.reps : [],
  )
  return { charge, score: Math.max(...scores) }
}

const plusHaut = (a: Meilleur, b: Meilleur, type: TypeCharge): Meilleur => ({
  charge: Math.max(a.charge, b.charge),
  // Au poids du corps, des reps ne se comparent qu'à charge égale.
  score: type === 'corps' && a.charge !== b.charge ? (a.charge > b.charge ? a : b).score : Math.max(a.score, b.score),
})

const seriesDe = (s: Seance, exercice: string) =>
  series(s)
    .filter((x) => x.exercice === exercice)
    .map((x) => ({ charge: x.charge ?? 0, reps: x.reps }))

/** Meilleures valeurs jamais faites sur cet exercice, null s'il est nouveau. */
export function meilleurDe(seances: Seance[], exercice: string): Meilleur | null {
  return seances.reduce<Meilleur | null>((a, s) => {
    if (!s.catalogue[exercice]) return a
    const { type } = s.catalogue[exercice]
    const b = meilleur(seriesDe(s, exercice), type, s.poids)
    return a && b ? plusHaut(a, b, type) : (a ?? b)
  }, null)
}

export interface RecordBattu {
  exercice: string
  quoi: 'charge' | 'score'
  valeur: number
}

function depasse(nouveau: Meilleur, ancien: Meilleur): RecordBattu['quoi'] | null {
  if (nouveau.charge > ancien.charge) return 'charge'
  return nouveau.score > ancien.score + 0.05 ? 'score' : null
}

const reference = (s: Seance, exercice: string) =>
  s.blocs.flatMap((b) => b.exercices).find((e) => e.meilleurs?.[exercice])?.meilleurs![exercice]

/** Cette série bat-elle tout l'historique, et ce qui a déjà été fait aujourd'hui ? Jamais la première fois. */
export function recordEnDirect(s: Seance, exercice: string, serie: ChargeReps): RecordBattu | null {
  const avant = reference(s, exercice)
  if (!avant) return null
  const { type } = s.catalogue[exercice]
  const jour = meilleur(seriesDe(s, exercice), type, s.poids)
  const m = meilleur([serie], type, s.poids)!
  // Au poids du corps, plus de reps avec moins de lest n'est pas un record.
  const base = jour ? plusHaut(avant, jour, type) : avant
  if (type === 'corps' && m.charge < base.charge) return null
  const quoi = depasse(m, base)
  return quoi && { exercice, quoi, valeur: m[quoi] }
}

/** Les records tombés pendant la séance, un par exercice. */
export function recordsDuJour(s: Seance): RecordBattu[] {
  return [...new Set(series(s).map((x) => x.exercice))].flatMap((exercice) => {
    const avant = reference(s, exercice)
    const { type } = s.catalogue[exercice]
    const m = meilleur(seriesDe(s, exercice), type, s.poids)!
    if (!avant || (type === 'corps' && m.charge < avant.charge)) return []
    const quoi = depasse(m, avant)
    return quoi ? [{ exercice, quoi, valeur: m[quoi] }] : []
  })
}

/** Kilos soulevés pendant la séance. Le poids du corps seul ne compte pas : sa part réelle n'est pas connue. */
export const tonnage = (s: Seance) =>
  series(s).reduce((n, x) => {
    const { type } = s.catalogue[x.exercice]
    return n + (type === 'corps' ? 0 : parRep(x.charge ?? 0, type, s.poids) * x.reps)
  }, 0)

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

/** Semaines avec au moins une séance, légères comprises. La semaine en cours ne casse rien tant qu'elle n'est pas finie. */
export function regularite(seances: Seance[], maintenant: number): { actuelle: number; meilleure: number } {
  const semaines = [...new Set(seances.map((s) => lundi(s.debut)))].sort((a, b) => a - b)
  let suite = 0
  let meilleure = 0
  semaines.forEach((d, i) => {
    suite = i && lundi(semaines[i - 1], 1) === d ? suite + 1 : 1
    meilleure = Math.max(meilleure, suite)
  })
  const encoreEnCours = semaines.length > 0 && semaines.at(-1)! >= lundi(maintenant, -1)
  return { actuelle: encoreEnCours ? suite : 0, meilleure }
}

// --- Paliers ---

export interface Palier {
  nom: string
  unite: string
  valeur: number
  /** Dernier seuil franchi, 0 si aucun. */
  atteint: number
  /** Prochain seuil, null quand tout est franchi. */
  prochain: number | null
}

/** Des repères calculés sur ce qui a vraiment été fait. `seances` va du plus ancien au plus récent. */
export function paliers(seances: Seance[], maintenant: number): Palier[] {
  const lestes = new Set(
    seances.flatMap((s) => series(s).map((x) => x.exercice).filter((id) => s.catalogue[id].type === 'lest')),
  )
  const lest = Math.max(0, ...[...lestes].map((id) => meilleurDe(seances, id)!.score))
  const palier = (nom: string, unite: string, valeur: number, seuils: number[]): Palier => ({
    nom,
    unite,
    valeur,
    atteint: seuils.findLast((x) => valeur >= x) ?? 0,
    prochain: seuils.find((x) => valeur < x) ?? null,
  })
  return [
    palier('Séances', 'séances', seances.length, [1, 10, 25, 50, 100, 150, 250, 500]),
    palier('Semaines d’affilée', 'semaines', regularite(seances, maintenant).meilleure, [2, 4, 8, 12, 26, 52, 104]),
    palier('Poids soulevé', 'tonnes', Math.floor(seances.reduce((n, s) => n + tonnage(s), 0) / 1000), [10, 50, 100, 250, 500, 1000, 2000]),
    ...(lestes.size ? [palier('1RM estimé aux tractions', 'kg de lest', Math.floor(lest), [20, 30, 40, 50, 60, 70, 80, 90, 100])] : []),
  ]
}

/** Paliers franchis grâce à cette séance. */
export function paliersFranchis(avant: Seance[], s: Seance, maintenant: number): Palier[] {
  const anciens = new Map(paliers(avant, maintenant).map((p) => [p.nom, p.atteint]))
  return paliers([...avant, s], maintenant).filter((p) => p.atteint > (anciens.get(p.nom) ?? 0))
}
