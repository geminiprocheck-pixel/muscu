import { describe, expect, test } from 'vitest'
import { CATALOGUE, MODELES } from './programme'
import { resteMs } from './repos'
import { blocAffiche, demarrer, etape, etapeDe, regler, remplacerPar, reunir, separer, supersetOrigine, terminer, toutFini, valider } from './seance'
import type { SeanceEnCours } from './types'

const T = 1_700_000_000_000
const VENDREDI = MODELES[2]
const [EXT, CURL] = ['vendredi-6a', 'vendredi-6b']
const depart = (): SeanceEnCours => ({ ...demarrer(VENDREDI, CATALOGUE, [], 82, T), bloc: 'vendredi-6' })
const nom = (s: SeanceEnCours) => {
  const c = etape(blocAffiche(s))
  return c && `${c.id} ${c.serie + 1}`
}
const plan = (s: SeanceEnCours) => s.blocs.slice(5).map((b) => b.exercices.map((e) => e.prevu.id.slice(-2)).join('+'))
const suivante = (s: SeanceEnCours, t: number) => valider(s, etape(blocAffiche(s))!, t)

describe('superset, une machine prise', () => {
  test('Leg curl pris : Leg extension continue seul avec son repos, Leg curl vient après', () => {
    let s = separer(depart(), CURL, T)
    expect(plan(s)).toEqual(['6a', '6b', '-7'])
    expect(nom(s)).toBe(`${EXT} 1`)
    s = suivante(s, T)
    expect(nom(s)).toBe(`${EXT} 2`)
    expect(resteMs(s.repos!, T)).toBe(90_000)
    s = suivante(s, T + 1)
    expect(nom(s)).toBe(`${CURL} 1`)
  })

  test('Leg extension pris : on commence par Leg curl', () => {
    const s = separer(depart(), EXT, T)
    expect(plan(s)).toEqual(['6b', '6a', '-7'])
    expect(nom(s)).toBe(`${CURL} 1`)
  })

  test("prise en cours de tour : le repos de l'autre part de sa dernière série, et rien n'est perdu", () => {
    const s = separer(suivante(depart(), T), CURL, T + 20_000)
    expect(nom(s)).toBe(`${EXT} 2`)
    expect(resteMs(s.repos!, T + 20_000)).toBe(70_000)
    expect(separer(suivante(depart(), T), CURL, T + 200_000).repos).toBeNull()
  })

  test('machine libérée : le superset se reforme au bon tour', () => {
    let s = separer(depart(), CURL, T)
    expect(supersetOrigine(s, CURL)?.id).toBe('vendredi-6')
    s = reunir(suivante(s, T), CURL)
    expect(plan(s)).toEqual(['6a+6b', '-7'])
    expect(nom(s)).toBe(`${CURL} 1`)
    expect(plan(reunir(separer(depart(), EXT, T), EXT))).toEqual(['6a+6b', '-7'])
  })

  test('plus de superset à reformer une fois l’autre exercice fini', () => {
    let s = separer(depart(), CURL, T)
    s = suivante(suivante(s, T), T + 1)
    expect(supersetOrigine(s, CURL)).toBeUndefined()
    expect(reunir(s, CURL)).toBe(s)
  })

  test('commencer par B : le tour se termine avec A', () => {
    let s = depart()
    s = valider(s, etapeDe(blocAffiche(s), CURL)!, T)
    expect(s.repos).toBeNull()
    expect(nom(s)).toBe(`${EXT} 1`)
    s = suivante(s, T + 1)
    expect(s.repos).not.toBeNull()
  })

  test("n'importe quel exercice du catalogue peut remplacer, avec sa dernière charge", () => {
    const hip = CATALOGUE.find((e) => e.id === 'hip-thrust')!
    let s = remplacerPar(depart(), CURL, hip, [])
    const serie = { id: CURL, serie: 0, chauffe: false }
    expect(s.blocs[5].exercices[1].series[0]).toMatchObject({ exercice: 'hip-thrust', charge: null })
    s = valider(regler(s, serie, { charge: 80 }), serie, T)
    const suite = remplacerPar(depart(), CURL, hip, [terminer(s, T)])
    expect(suite.blocs[5].exercices[1].series[0].charge).toBe(80)
  })

  test('une séance séparée se termine en entier', () => {
    let s = { ...separer(depart(), CURL, T), bloc: 'vendredi-1' }
    for (let i = 0; i < 80 && !toutFini(s); i++) s = suivante(regler(s, etape(blocAffiche(s))!, {}), T + i)
    expect(toutFini(s)).toBe(true)
  })
})
