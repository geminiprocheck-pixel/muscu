import type { ChargeReps, Exercice, Protocole, TypeCharge } from './types'

/**
 * Arrondi au palier réel du matériel, compté depuis la charge de travail :
 * sur une machine réglée à 27 kg par crans de 5, les crans sont 12, 17, 22… et pas 10, 15, 20.
 */
const auPalier = (kg: number, charge: number, palier: number) =>
  charge + Math.round((kg - charge) / palier) * palier

const PARTS: Record<'lourd' | 'modere' | 'leger' | 'lest', [part: number, reps: number][]> = {
  lourd: [
    [0.5, 8],
    [0.75, 4],
    [0.9, 2],
  ],
  modere: [
    [0.5, 8],
    [0.75, 4],
  ],
  leger: [[0.5, 8]],
  lest: [[0.5, 3]],
}

/** Pourcentage retiré à chaque série quand rien n'est réglé. Moins aux tractions, où il se compte corps compris. */
export const degressifHabituel = (type: TypeCharge) => (type === 'lest' ? 5 : 10)

/** Une charge plus légère se fait plus longtemps : une rep de plus par tranche de 5 % retirée. */
export const repsEnPlus = (rang: number, pourcent: number) => Math.round((pourcent * rang) / 5)

/** Ce que les muscles déplacent : aux tractions, le corps en plus du lest. */
const totale = (kg: number, type: TypeCharge, poids: number) => (type === 'lest' ? poids + kg : kg)

/** Enlève une part de la charge, par crans entiers. Un cran au moins, sauf s'il pèse plus du quart de la charge. */
function baisser(charge: number, part: number, { type, palier }: Pick<Exercice, 'type' | 'palier'>, poids: number): number {
  if (part <= 0 || !charge) return charge
  const base = totale(charge, type, poids)
  const crans = Math.round((base * part) / palier) || (palier <= base / 4 ? 1 : 0)
  return Math.max(type === 'lest' || type === 'corps' ? 0 : Math.min(palier, charge), charge - crans * palier)
}

/** Charge de la série `rang`, à partir de la première : 80, 72, 64… */
export const degressive = (
  premiere: number | null,
  rang: number,
  pourcent: number,
  exercice: Pick<Exercice, 'type' | 'palier'>,
  poids: number,
) => (premiere === null ? null : baisser(premiere, (pourcent * rang) / 100, exercice, poids))

/** Une série plus légère que celle qu'on vient de changer garde le même écart, en proportion. */
export function suivre(
  charge: number,
  avant: number,
  apres: number,
  exercice: Pick<Exercice, 'type' | 'palier'>,
  poids: number,
): number {
  const ecart = 1 - totale(charge, exercice.type, poids) / totale(avant, exercice.type, poids)
  return baisser(apres, ecart, exercice, poids)
}

/** Séries d'échauffement, toujours croissantes et sous la charge de travail. */
export function echauffement(protocole: Protocole, charge: number | null, palier: number): ChargeReps[] {
  if (protocole.type === 'aucun') return []
  if (protocole.type === 'perso') return protocole.series
  const series: ChargeReps[] = protocole.type === 'lest' ? [{ charge: 0, reps: 5 }] : []
  if (!charge) return series
  for (const [part, reps] of PARTS[protocole.type]) {
    const kg = Math.min(auPalier(charge * part, charge, palier), charge - palier)
    if (kg > (series.at(-1)?.charge ?? 0)) series.push({ charge: kg, reps })
  }
  return series
}

/** Des charges fixées à la main ne valent que pour leur exercice : une alternative reçoit autant de séries, en pourcentages. */
export function protocoleAlternative(protocole: Protocole): Protocole {
  if (protocole.type === 'lest') return { type: 'modere' }
  if (protocole.type !== 'perso') return protocole
  return { type: (['aucun', 'leger', 'modere', 'lourd'] as const)[Math.min(protocole.series.length, 3)] }
}

/** Dit si un échauffement personnalisé ne colle plus à la charge de travail. */
export function chauffeInadaptee(
  protocole: Protocole,
  charge: number | null,
  type: TypeCharge,
  poids: number,
): 'trop lourd' | 'trop léger' | null {
  if (protocole.type !== 'perso' || !protocole.series.length || !charge) return null
  // Aux tractions, le corps fait déjà l'essentiel : on compare les charges totales, avec un seuil plus serré.
  const base = type === 'lest' ? poids : 0
  const part = (base + Math.max(...protocole.series.map((s) => s.charge))) / (base + charge)
  if (part >= 1) return 'trop lourd'
  return part < (type === 'lest' ? 0.8 : 0.65) ? 'trop léger' : null
}

/** 1RM estimé (Epley). Aux tractions, c'est le lest maximal : le poids de corps compte dans l'effort puis se retire. */
export function unRM(charge: number, reps: number, type: TypeCharge, poids: number): number {
  const corps = type === 'lest' ? poids : 0
  return (corps + charge) * (1 + reps / 30) - corps
}
