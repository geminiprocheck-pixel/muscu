import type { ChargeReps, TypeCharge } from './types'

export const nombre = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })

const surCorps = (type: TypeCharge) => type === 'lest' || type === 'corps'

/** « +20 kg », « 22 kg/main », « 160 kg », « poids du corps » ou « à définir ». */
export function charge(kg: number | null, type: TypeCharge): string {
  if (kg === null) return 'à définir'
  if (surCorps(type)) return kg ? `+${nombre(kg)}\u00a0kg` : 'poids du corps'
  return `${nombre(kg)}\u00a0kg${type === 'haltere' ? '/main' : ''}`
}

/** Pour les cases des séries : « +20 », « 160 », « PDC » (poids du corps). */
export function chargeCourte(kg: number | null, type: TypeCharge): string {
  if (kg === null) return '?'
  if (surCorps(type)) return kg ? `+${nombre(kg)}` : 'PDC'
  return nombre(kg)
}

/** « 22 kg/main × 8, 8, 7 ». Si la charge a changé en route : « 24 kg × 8 · 22 kg × 8, 7 ». */
export function resume(series: ChargeReps[], type: TypeCharge): string {
  const groupes: { kg: number; reps: number[] }[] = []
  for (const s of series) {
    const dernier = groupes.at(-1)
    if (dernier?.kg === s.charge) dernier.reps.push(s.reps)
    else groupes.push({ kg: s.charge, reps: [s.reps] })
  }
  return groupes.map((g) => `${charge(g.kg, type)} × ${g.reps.join(', ')}`).join(' · ')
}

export const fourchette = ([min, max]: [number, number]) => (min === max ? `${min}` : `${min} à ${max}`)

const deux = (n: number) => String(n).padStart(2, '0')

/** Compte à rebours : « 2:05 ». */
export const mmss = (secondes: number) => `${Math.floor(secondes / 60)}:${deux(secondes % 60)}`

/** Durée de repos : « 45 s », « 1m30 », « 2 min ». */
export function dureeRepos(secondes: number): string {
  if (secondes < 60) return `${secondes}\u00a0s`
  const reste = secondes % 60
  return reste ? `${Math.floor(secondes / 60)}m${deux(reste)}` : `${secondes / 60}\u00a0min`
}

/** Durée de séance : « 42 min », « 1h05 ». */
export function dureeSeance(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000))
  return min < 60 ? `${min}\u00a0min` : `${Math.floor(min / 60)}h${deux(min % 60)}`
}

export const JOURS = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']

/** « lun. 21 déc. », avec l'année si ce n'est pas celle en cours. */
const formatDate = (options: Intl.DateTimeFormatOptions) => (ms: number) => {
  const d = new Date(ms)
  const annee = d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  return d.toLocaleDateString('fr-FR', { ...options, year: annee })
}
export const dateLongue = formatDate({ weekday: 'long', day: 'numeric', month: 'long' })
export const dateCourte = formatDate({ weekday: 'short', day: 'numeric', month: 'short' })
