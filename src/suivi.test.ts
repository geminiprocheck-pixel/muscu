import { describe, expect, test } from 'vitest'
import { CATALOGUE, MODELES } from './programme'
import { demarrer, regler, remplacer, terminer, valider } from './seance'
import {
  dansSemaine,
  exercicesFaits,
  lundi,
  pointsDe,
  proposerLegere,
  record,
  semainesDaffilee,
  seriesParMuscle,
} from './suivi'
import type { Seance } from './types'

const [LUNDI, MERCREDI] = MODELES
const le = (iso: string) => new Date(iso).getTime()

/** Une séance où seules ces séries sont faites : [emplacement, charge, reps]. */
function faire(quand: number, series: [string, number, number][], m = LUNDI, poids = 82): Seance {
  let s = demarrer(m, CATALOGUE, [], poids, quand)
  const rang: Record<string, number> = {}
  for (const [id, charge, reps] of series) {
    const c = { id, serie: (rang[id] = (rang[id] ?? -1) + 1), chauffe: false }
    s = valider(regler(s, c, { charge, reps }), c, quand + 60_000)
  }
  return terminer(s, quand)
}

describe('points et records', () => {
  test('tractions lestées : 1RM au lest, volume avec le poids du corps du jour', () => {
    const [p] = pointsDe([faire(1, [['lundi-1', 15, 8], ['lundi-1', 20, 4]])], 'tractions-pronation')
    expect(p.rm).toBeCloseTo(40.87, 1)
    expect(p.charge).toBe(20)
    expect(p.volume).toBe((82 + 15) * 8 + (82 + 20) * 4)
  })

  test('haltères : la charge est par main, le volume compte les deux', () => {
    const [p] = pointsDe([faire(1, [['lundi-2', 22, 8]])], 'developpe-couche')
    expect(p).toMatchObject({ charge: 22, volume: 2 * 22 * 8 })
  })

  test('poids du corps : reps, sans 1RM', () => {
    const s = faire(1, [['lundi-6a', 0, 8], ['lundi-6a', 0, 6]])
    expect(pointsDe([s], 'jambes-tendues')[0]).toMatchObject({ rm: null, volume: 14, reps: 8 })
  })

  test("l'échauffement ne compte nulle part", () => {
    let s = demarrer(LUNDI, CATALOGUE, [], 82, 1)
    s = valider(s, { id: 'lundi-3', serie: 0, chauffe: true }, 2)
    expect(pointsDe([terminer(s, 3)], 'presse')).toEqual([])
    expect(seriesParMuscle([terminer(s, 3)]).size).toBe(0)
  })

  test("presse et hack squat ne se mélangent pas, même remplacés en cours d'exercice", () => {
    let s = demarrer(LUNDI, CATALOGUE, [], 82, 1)
    s = valider(s, { id: 'lundi-3', serie: 0, chauffe: false }, 2)
    s = remplacer(s, 'lundi-3', 'hack-squat')
    s = valider(s, { id: 'lundi-3', serie: 1, chauffe: false }, 3)
    const fini = terminer(s, 4)
    expect(pointsDe([fini], 'presse')[0].series).toEqual([{ charge: 160, reps: 8 }])
    expect(pointsDe([fini], 'hack-squat')[0].series).toEqual([{ charge: 90, reps: 8 }])
    expect(exercicesFaits([fini]).map((e) => e.id)).toEqual(['presse', 'hack-squat'])
  })

  test('le record reste à la première séance qui l’a atteint', () => {
    const points = pointsDe(
      [faire(1, [['lundi-2', 22, 8]]), faire(2, [['lundi-2', 24, 6]]), faire(3, [['lundi-2', 24, 6]])],
      'developpe-couche',
    )
    expect(record(points, 'charge')?.le).toBe(2)
    expect(record(points, 'volume')?.le).toBe(1)
    expect(record([], 'charge')).toBeNull()
  })
})

describe('semaines', () => {
  test('commencent le lundi, même au changement d’heure', () => {
    expect(new Date(lundi(le('2026-12-27T23:00'))).toDateString()).toBe('Mon Dec 21 2026')
    expect(new Date(lundi(le('2026-12-21T00:00'))).toDateString()).toBe('Mon Dec 21 2026')
    const mars = lundi(le('2027-03-29T12:00'), -1)
    expect([new Date(mars).toDateString(), new Date(mars).getHours()]).toEqual(['Mon Mar 22 2027', 0])
  })

  test('séries par groupe musculaire', () => {
    const l = faire(le('2026-12-21T18:00'), [['lundi-1', 20, 5], ['lundi-1', 20, 5], ['lundi-3', 160, 8]])
    const m = faire(le('2026-12-23T18:00'), [['mercredi-1', 10, 8]], MERCREDI)
    const avant = faire(le('2026-12-20T18:00'), [['lundi-1', 20, 5]])
    const semaine = dansSemaine([avant, l, m], lundi(le('2026-12-24T12:00')))
    expect(semaine).toEqual([l, m])
    expect([...seriesParMuscle(semaine)]).toEqual([['Dos', 3], ['Quadriceps', 1]])
  })

  test('semaine légère proposée après 6 semaines d’affilée, pas en cours de semaine', () => {
    const maintenant = le('2026-12-21T08:00')
    const semaines = (n: number, sauf = -1, legere = -1) =>
      Array.from({ length: n }, (_, i) => i + 1)
        .filter((i) => i !== sauf)
        .map((i) => ({ ...faire(lundi(maintenant, -i) + 3_600_000, [['lundi-1', 20, 5]]), legere: i === legere }))
    expect(semainesDaffilee(semaines(5), maintenant)).toBe(5)
    expect(proposerLegere(semaines(5), maintenant)).toBe(false)
    expect(proposerLegere(semaines(6), maintenant)).toBe(true)
    expect(semainesDaffilee(semaines(9, 4), maintenant)).toBe(3)
    expect(semainesDaffilee(semaines(9, -1, 5), maintenant)).toBe(4)
    const commencee = [...semaines(6), faire(maintenant, [['lundi-1', 20, 5]])]
    expect(proposerLegere(commencee, maintenant)).toBe(false)
  })
})
