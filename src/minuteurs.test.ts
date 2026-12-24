import { describe, expect, test } from 'vitest'
import { ajusterRepos, basculerMinuteur, demarrerMinuteur, dureeTotale, etat } from './minuteurs'
import type { Reglage } from './types'

const T = 1_700_000_000_000
const s = 1000
const P = 10 * s // préparation

/** État lisible à t secondes du départ : « travail 3 0:42 ». */
const a = (r: Reglage, t: number) => {
  const e = etat(demarrerMinuteur(r, T), T + t * s)
  return `${e.phase} ${e.tour} ${e.ms / s}`
}

describe('chaque minuteur à différents moments', () => {
  test('repos : tout de suite, sans préparation', () => {
    const r: Reglage = { type: 'repos', duree: 90 }
    expect([a(r, 0), a(r, 60), a(r, 90), a(r, 100)]).toEqual(['repos 1 90', 'repos 1 30', 'fini 1 0', 'fini 1 -10'])
  })

  test('chronomètre : compte vers le haut', () => {
    expect([a({ type: 'chrono' }, 0), a({ type: 'chrono' }, 4000)]).toEqual(['travail 1 0', 'travail 1 4000'])
  })

  test('EMOM : un nouveau tour à chaque intervalle', () => {
    const r: Reglage = { type: 'emom', intervalle: 60, tours: 10, reps: 5, exercice: 'Tractions' }
    expect(dureeTotale(r)).toBe(600)
    expect([a(r, 0), a(r, 9), a(r, 10), a(r, 69), a(r, 70), a(r, 609), a(r, 610)]).toEqual([
      'preparation 1 10',
      'preparation 1 1',
      'travail 1 60',
      'travail 1 1',
      'travail 2 60',
      'travail 10 1',
      'fini 10 0',
    ])
  })

  test('Tabata : 20 s de travail, 10 s de repos, sans repos après le dernier tour', () => {
    const r: Reglage = { type: 'intervalles', travail: 20, repos: 10, tours: 8 }
    expect(dureeTotale(r)).toBe(230)
    expect([a(r, 10), a(r, 30), a(r, 39), a(r, 40), a(r, 239), a(r, 240)]).toEqual([
      'travail 1 20',
      'repos 1 10',
      'repos 1 1',
      'travail 2 20',
      'travail 8 1',
      'fini 8 0',
    ])
  })

  test('AMRAP : un seul compte à rebours', () => {
    const r: Reglage = { type: 'amrap', duree: 600 }
    expect([a(r, 10), a(r, 310), a(r, 610)]).toEqual(['travail 1 600', 'travail 1 300', 'fini 1 0'])
  })
})

test('app en arrière-plan : le bon tour et le bon temps au retour', () => {
  const m = demarrerMinuteur({ type: 'emom', intervalle: 60, tours: 10, reps: 5, exercice: '' }, T)
  const relu = JSON.parse(JSON.stringify(m))
  expect(etat(relu, T + P + 245 * s)).toMatchObject({ phase: 'travail', tour: 5, ms: 55 * s })
})

test('pause et reprise ne font perdre ni gagner de temps', () => {
  const m = demarrerMinuteur({ type: 'intervalles', travail: 20, repos: 10, tours: 8 }, T)
  const enPause = basculerMinuteur(m, T + P + 25 * s)
  expect(etat(enPause, T + 9999 * s)).toMatchObject({ phase: 'repos', tour: 1, ms: 5 * s })
  const reprise = basculerMinuteur(enPause, T + 9999 * s)
  expect(etat(reprise, T + 9999 * s + 5 * s)).toMatchObject({ phase: 'travail', tour: 2, ms: 20 * s })
})

test('repos : +15 s, -15 s, y compris en pause et après la fin', () => {
  const m = demarrerMinuteur({ type: 'repos', duree: 60 }, T)
  const reste = (x: typeof m, t: number) => etat(x, T + t * s).ms / s
  expect(reste(ajusterRepos(m, 15, T + 10 * s), 10)).toBe(65)
  expect(reste(ajusterRepos(m, -15, T + 50 * s), 50)).toBe(0)
  expect(reste(ajusterRepos(m, 15, T + 80 * s), 80)).toBe(15)
  const enPause = ajusterRepos(basculerMinuteur(m, T + 10 * s), 15, T + 30 * s)
  expect(reste(enPause, 500)).toBe(65)
  // La durée choisie au départ ne change pas : « Recommencer » repart d'elle.
  expect(enPause.reglage).toEqual({ type: 'repos', duree: 60 })
})
