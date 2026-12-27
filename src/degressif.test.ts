import { describe, expect, test } from 'vitest'
import { degressifHabituel, degressive } from './calculs'
import { modifier } from './edition'
import { CATALOGUE, MODELES } from './programme'
import { demarrer, regler, remplacer, remplacerPar, repondreProgression, terminer, valider } from './seance'
import type { Modele, Seance, SeanceEnCours } from './types'

const [LUNDI, , VENDREDI] = MODELES
const T = 1_700_000_000_000
const COUCHE = 'lundi-2'
const EXT = 'vendredi-6a'
const depart = (m: Modele = LUNDI, h: Seance[] = []) => demarrer(m, CATALOGUE, h, 82, T)
const exo = (s: SeanceEnCours, id: string) => s.blocs.flatMap((b) => b.exercices).find((e) => e.prevu.id === id)!
const series = (s: SeanceEnCours, id: string) => exo(s, id).series.map((x) => [x.charge, x.reps])
const c = (id: string, serie: number) => ({ id, serie, chauffe: false })
const faire = (s: SeanceEnCours, id: string, valeurs: [charge: number, reps: number][]) =>
  valeurs.reduce((n, [charge, reps], i) => valider(regler(n, c(id, i), { charge, reps }), c(id, i), T + i), s)
const ex = (id: string) => CATALOGUE.find((e) => e.id === id)!

describe('charge dégressive', () => {
  test('lourd d’abord, puis 5 ou 10 % de moins par série, au cran du matériel', () => {
    const suite = (id: string, charge: number) =>
      [0, 1, 2].map((i) => degressive(charge, i, degressifHabituel(ex(id).type), ex(id), 82))
    expect(suite('developpe-couche', 22)).toEqual([22, 20, 18])
    expect(suite('presse', 160)).toEqual([160, 140, 130])
    expect(suite('leg-curl', 72)).toEqual([72, 67, 57])
    // Aux tractions, 5 %, corps compris, et le lest ne passe jamais sous zéro.
    expect(suite('tractions-pronation', 27.5)).toEqual([27.5, 22.5, 17.5])
    expect(suite('tractions-pronation', 5)).toEqual([5, 0, 0])
    // Un cran trop gros pour une petite charge : on attend que l'écart le justifie.
    expect(suite('elevations-poulie', 10)).toEqual([10, 10, 10])
    expect(suite('roulette-abdos', 0)).toEqual([0, 0, 0])
  })

  test('dès la première séance, avec plus de reps à chaque décharge', () => {
    expect(series(depart(), COUCHE)).toEqual([[22, 6], [20, 8], [18, 10]])
    expect(series(depart(), 'lundi-1')).toEqual([[20, 4], [15, 5], [10, 6], [5, 7]])
  })

  test('une dernière séance à charges égales devient dégressive, une séance déjà variée est reprise telle quelle', () => {
    const plate = terminer(faire(depart(), COUCHE, [[24, 8], [24, 7], [24, 6]]), T)
    expect(series(depart(LUNDI, [plate]), COUCHE)).toEqual([[24, 8], [22, 10], [20, 12]])
    const variee = terminer(faire(depart(), COUCHE, [[26, 6], [20, 10], [14, 14]]), T)
    expect(series(depart(LUNDI, [variee]), COUCHE)).toEqual([[26, 6], [20, 10], [14, 14]])
  })

  test('changer la série lourde entraîne les suivantes, sans dériver en revenant', () => {
    const plus = regler(depart(), c('lundi-3', 0), { charge: 200 })
    expect(series(plus, 'lundi-3').map(([kg]) => kg)).toEqual([200, 180, 160])
    expect(series(regler(plus, c('lundi-3', 0), { charge: 160 }), 'lundi-3').map(([kg]) => kg)).toEqual([160, 140, 130])
    // Un écart choisi à la main est gardé en proportion.
    const main = regler(depart(), c('lundi-3', 2), { charge: 80 })
    expect(series(regler(main, c('lundi-3', 0), { charge: 200 }), 'lundi-3').map(([kg]) => kg)).toEqual([200, 180, 100])
  })

  test('zéro garde la même charge partout', () => {
    const m = modifier(LUNDI, COUCHE, () => ({ degressif: 0 }))
    expect(series(depart(m), COUCHE)).toEqual([[22, 6], [22, 6], [22, 6]])
  })

  test('progression proposée dès que la série lourde atteint le haut, et tout suit', () => {
    const haut = terminer(faire(depart(), COUCHE, [[22, 8], [20, 8], [18, 7]]), T)
    const s = depart(LUNDI, [haut])
    expect(exo(s, COUCHE).proposition).toBe(24)
    expect(series(repondreProgression(s, COUCHE, true), COUCHE)).toEqual([[24, 6], [22, 8], [20, 10]])
    const bas = terminer(faire(depart(), COUCHE, [[22, 7], [20, 9], [18, 9]]), T)
    expect(exo(depart(LUNDI, [bas]), COUCHE).proposition).toBeUndefined()
  })
})

describe('changer d’exercice en pleine séance', () => {
  test('les séries faites restent à l’ancien, les restantes repartent lourd sur le nouveau', () => {
    let s = valider(depart(VENDREDI), c(EXT, 0), T)
    s = remplacer(s, EXT, 'fentes-halteres')
    expect(exo(s, EXT).series.map((x) => [x.exercice, x.charge])).toEqual([['leg-extension', 79], ['fentes-halteres', 10]])
  })

  test('charge inconnue : une seule saisie remplit la suite', () => {
    let s = remplacerPar(depart(), 'lundi-3', ex('hip-thrust'), [])
    s = regler(s, c('lundi-3', 0), { charge: 100 })
    expect(series(s, 'lundi-3')).toEqual([[100, 8], [90, 10], [80, 12]])
  })
})
