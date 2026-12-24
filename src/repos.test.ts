import { expect, test } from 'vitest'
import { ajouter, basculerPause, lancer, resteMs } from './repos'

const T = 1_700_000_000_000
const s = 1000

test('repos de 2 min : après 90 s dans une autre app, il reste 30 s', () => {
  const r = lancer(120, T)
  expect(resteMs(r, T)).toBe(120 * s)
  expect(resteMs(r, T + 90 * s)).toBe(30 * s)
  // Même résultat après un rechargement : seule l'heure de fin compte.
  expect(resteMs(JSON.parse(JSON.stringify(r)), T + 90 * s)).toBe(30 * s)
})

test('fini depuis 45 s : le reste est négatif', () => {
  expect(resteMs(lancer(120, T), T + 165 * s)).toBe(-45 * s)
})

test('+15 s et -15 s', () => {
  const r = lancer(60, T)
  expect(resteMs(ajouter(r, 15, T + 10 * s), T + 10 * s)).toBe(65 * s)
  expect(resteMs(ajouter(r, -15, T + 10 * s), T + 10 * s)).toBe(35 * s)
  // Jamais sous zéro, et une fois fini on repart de maintenant.
  expect(resteMs(ajouter(r, -15, T + 50 * s), T + 50 * s)).toBe(0)
  expect(resteMs(ajouter(r, 15, T + 90 * s), T + 90 * s)).toBe(15 * s)
})

test('pause et reprise', () => {
  const enPause = basculerPause(lancer(120, T), T + 30 * s)
  expect(resteMs(enPause, T + 500 * s)).toBe(90 * s)
  expect(resteMs(ajouter(enPause, 15, T + 500 * s), T + 900 * s)).toBe(105 * s)
  const reprise = basculerPause(enPause, T + 1000 * s)
  expect(resteMs(reprise, T + 1010 * s)).toBe(80 * s)
})
