import { describe, expect, test } from 'vitest'
import { CATALOGUE, MODELES } from './programme'
import { demarrer, regler, terminer, valider } from './seance'
import { lundi, paliers, paliersFranchis, recordEnDirect, recordsDuJour, regularite, tonnage } from './suivi'
import type { Seance, SeanceEnCours } from './types'

const [LUNDI, , VENDREDI] = MODELES
const T = new Date('2026-12-21T18:00').getTime()
const SEMAINE = 7 * 86_400_000
const faire = (s: SeanceEnCours, id: string, serie: number, charge: number, reps: number) => {
  const c = { id, serie, chauffe: false }
  return valider(regler(s, c, { charge, reps }), c, s.debut + serie + 1)
}
const seance = (quand: number, m = LUNDI, h: Seance[] = []) => demarrer(m, CATALOGUE, h, 82, quand)
const passee = (quand: number, charge = 22, reps = 6) => terminer(faire(seance(quand), 'lundi-2', 0, charge, reps), quand)

describe('records en direct', () => {
  const s = seance(T, LUNDI, [passee(T - SEMAINE)])
  const essai = (x: Seance, charge: number, reps: number) => recordEnDirect(x, 'developpe-couche', { charge, reps })?.quoi ?? null

  test('charge plus lourde, ou meilleur 1RM estimé à charge égale', () => {
    expect([essai(s, 24, 5), essai(s, 22, 7), essai(s, 22, 6), essai(s, 20, 6)]).toEqual(['charge', 'score', null, null])
  })
  test('jamais la première fois, ni deux fois pour la même performance', () => {
    expect(recordEnDirect(seance(T), 'developpe-couche', { charge: 90, reps: 5 })).toBeNull()
    const apres = faire(s, 'lundi-2', 0, 24, 6)
    expect([essai(apres, 24, 6), essai(apres, 24, 7)]).toEqual([null, 'score'])
    expect(recordsDuJour(apres)).toEqual([{ exercice: 'developpe-couche', quoi: 'charge', valeur: 24 }])
    expect(recordsDuJour(s)).toEqual([])
  })
  test('au poids du corps : les reps, à lest égal', () => {
    const h = terminer(faire(seance(T - SEMAINE, VENDREDI), 'vendredi-3', 0, 5, 15), T)
    const v = seance(T, VENDREDI, [h])
    const quoi = (charge: number, reps: number) => recordEnDirect(v, 'pompes-pieds-sureleves', { charge, reps })?.quoi ?? null
    expect([quoi(5, 16), quoi(0, 30), quoi(7.5, 3), quoi(5, 15)]).toEqual(['score', null, 'charge', null])
  })
})

test('tonnage : deux haltères, sans le poids du corps seul', () => {
  const s = faire(faire(seance(T), 'lundi-2', 0, 22, 6), 'lundi-6a', 0, 0, 10)
  expect(tonnage(s)).toBe(264)
})

describe('régularité', () => {
  const semaines = (...n: number[]) => n.map((i) => passee(lundi(T, -i) + 1000)).sort((a, b) => a.debut - b.debut)
  test('la semaine en cours ne casse la suite que lorsqu’elle est finie', () => {
    expect(regularite(semaines(1, 2, 3), T)).toEqual({ actuelle: 3, meilleure: 3 })
    expect(regularite(semaines(0, 1, 2, 3), T)).toEqual({ actuelle: 4, meilleure: 4 })
    expect(regularite(semaines(2, 3, 4), T)).toEqual({ actuelle: 0, meilleure: 3 })
    expect(regularite([], T)).toEqual({ actuelle: 0, meilleure: 0 })
  })
  test('une semaine légère compte', () => {
    expect(regularite(semaines(1, 2, 3).map((s, i) => ({ ...s, legere: i === 1 })), T).actuelle).toBe(3)
  })
})

test('paliers : franchis une seule fois, avec le prochain seuil', () => {
  const h = Array.from({ length: 9 }, (_, i) => passee(T - (9 - i) * SEMAINE))
  expect(paliers(h, T)[0]).toMatchObject({ valeur: 9, atteint: 1, prochain: 10 })
  expect(paliersFranchis(h, passee(T), T).map((p) => [p.nom, p.atteint])).toEqual([['Séances', 10]])
  expect(paliersFranchis([...h, passee(T)], passee(T + 1), T)).toEqual([])
  expect(paliers([], T).every((p) => p.atteint === 0)).toBe(true)
})
