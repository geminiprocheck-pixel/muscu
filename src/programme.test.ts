import { expect, test } from 'vitest'
import { CATALOGUE, MODELES } from './programme'

const prevus = MODELES.map((m) => m.blocs.flatMap((b) => b.exercices))

test('22 séries le lundi, 24 le mercredi, 22 le vendredi', () => {
  expect(MODELES.map((m) => m.jour)).toEqual([1, 3, 5])
  expect(prevus.map((p) => p.reduce((n, e) => n + e.series, 0))).toEqual([22, 24, 22])
})

test('chaque exercice et chaque alternative existent, sans doublon', () => {
  const ids = CATALOGUE.map((e) => e.id)
  expect(new Set(ids).size).toBe(ids.length)
  for (const p of prevus.flat()) {
    for (const id of [p.exercice, ...p.alternatives.map((a) => a.exercice)]) expect(ids).toContain(id)
  }
  const emplacements = prevus.flat().map((p) => p.id)
  expect(new Set(emplacements).size).toBe(emplacements.length)
})

test('les facultatifs et les charges à définir sont ceux du programme', () => {
  const noms = (garder: (p: (typeof prevus)[0][0]) => boolean) => prevus.map((l) => l.filter(garder).map((p) => p.exercice))
  expect(noms((p) => p.facultatif)).toEqual([
    ['mollets-debout'],
    ['curl-halteres', 'triceps-barre-v'],
    ['leg-extension', 'leg-curl'],
  ])
  expect(noms((p) => p.charge === null)).toEqual([['mollets-debout'], ['face-pull'], ['rowing-machine']])
})
