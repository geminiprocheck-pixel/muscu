import { describe, expect, test } from 'vitest'
import { modifier } from './edition'
import { CONSTANTS as MODELES } from './essais'
import { CATALOGUE } from './programme'
import { basculerDouleur, blocAffiche, demarrer, etape, regler, repondreProgression, terminer, toutFini, valider } from './seance'
import type { Modele, Seance } from './types'

const [LUNDI, , VENDREDI] = MODELES
const T = 1_700_000_000_000
const SEMAINE = 7 * 86_400_000

/** Fait toute la séance avec ces reps (et ces charges) pour un emplacement donné. */
function faire(m: Modele, id: string, reps: number[], charges?: number[], quand = T, historique: Seance[] = []): Seance {
  let s = demarrer(m, CATALOGUE, historique, 82, quand)
  reps.forEach((r, serie) => {
    s = regler(s, { id, serie, chauffe: false }, { reps: r, ...(charges && { charge: charges[serie] }) })
    s = valider(s, { id, serie, chauffe: false }, quand + serie + 1)
  })
  return terminer(s, quand + 99)
}
const apres = (historique: Seance[], id: string, m = LUNDI) =>
  demarrer(m, CATALOGUE, historique, 82, T + SEMAINE).blocs.flatMap((b) => b.exercices).find((e) => e.prevu.id === id)!

describe('progression', () => {
  test('toutes les séries en haut de la fourchette : charge supérieure proposée, jamais appliquée toute seule', () => {
    const e = apres([faire(LUNDI, 'lundi-2', [8, 8, 8])], 'lundi-2')
    expect(e.proposition).toBe(24)
    expect(e.series.map((x) => x.charge)).toEqual([22, 22, 22])
  })

  test('une seule série en dessous, ou une série non faite : rien', () => {
    expect(apres([faire(LUNDI, 'lundi-2', [8, 8, 7])], 'lundi-2').proposition).toBeUndefined()
    expect(apres([faire(LUNDI, 'lundi-2', [8, 8])], 'lundi-2').proposition).toBeUndefined()
  })

  test('charges différentes : propose de tout mettre à la plus lourde', () => {
    expect(apres([faire(LUNDI, 'lundi-2', [8, 8, 8], [22, 24, 24])], 'lundi-2').proposition).toBe(24)
  })

  test('chaque palier est celui du matériel', () => {
    expect(apres([faire(LUNDI, 'lundi-1', [5, 5, 5, 5])], 'lundi-1').proposition).toBe(22.5)
    expect(apres([faire(LUNDI, 'lundi-3', [10, 10, 10])], 'lundi-3').proposition).toBe(170)
  })

  test('douleur signalée : aucune proposition', () => {
    const s = basculerDouleur(
      { ...faire(LUNDI, 'lundi-2', [8, 8, 8]), bloc: 'lundi-2', repos: null },
      'developpe-couche',
    )
    expect(apres([s], 'lundi-2')).toMatchObject({ rappels: { 'developpe-couche': T } })
    expect(apres([s], 'lundi-2').proposition).toBeUndefined()
  })

  test('au poids du corps sans lest : pas de charge à augmenter', () => {
    const h = [faire(VENDREDI, 'vendredi-3', [20, 20, 20])]
    expect(apres(h, 'vendredi-3', VENDREDI).proposition).toBeUndefined()
  })

  test("un autre jour ou une charge déjà changée dans le programme : pas de proposition", () => {
    const h = [faire(LUNDI, 'lundi-1', [8, 8, 8, 8])]
    expect(apres(h, 'vendredi-1', VENDREDI).proposition).toBeUndefined()
    const change = modifier(LUNDI, 'lundi-1', () => ({ charge: 25, chargeLe: T + 1000 }))
    expect(apres(h, 'lundi-1', change).proposition).toBeUndefined()
  })

  test('accepter : nouvelle charge, bas de la fourchette, échauffement recalculé', () => {
    const s = demarrer(LUNDI, CATALOGUE, [faire(LUNDI, 'lundi-1', [5, 5, 5, 5], [25, 25, 25, 25])], 82, T + SEMAINE)
    const oui = repondreProgression(s, 'lundi-1', true).blocs[0].exercices[0]
    expect(oui.series.map((x) => [x.charge, x.reps])).toEqual(Array(4).fill([27.5, 4]))
    expect(oui.chauffe[1].charge).toBe(15)
    expect(oui).not.toHaveProperty('proposition')
    const non = repondreProgression(s, 'lundi-1', false).blocs[0].exercices[0]
    expect(non.series.map((x) => [x.charge, x.reps])).toEqual(Array(4).fill([25, 5]))
    expect(non).not.toHaveProperty('proposition')
  })
})

describe('semaine légère', () => {
  const total = (s: Seance) => s.blocs.flatMap((b) => b.exercices).reduce((n, e) => n + e.series.length, 0)

  test('moitié moins de séries, au moins une par exercice', () => {
    expect(MODELES.map((m) => total(demarrer(m, CATALOGUE, [], 82, T, true)))).toEqual([11, 12, 11])
    const s = demarrer(LUNDI, CATALOGUE, [], 82, T, true)
    expect(s.blocs.flatMap((b) => b.exercices).every((e) => e.series.length >= 1)).toBe(true)
  })

  test('ne sert pas de référence : la séance normale suivante reprend la dernière séance normale', () => {
    const normale = faire(LUNDI, 'lundi-2', [8, 8, 8])
    let legere = demarrer(LUNDI, CATALOGUE, [normale], 82, T + SEMAINE, true)
    expect(legere.blocs[1].exercices[0].proposition).toBeUndefined()
    while (!toutFini(legere)) {
      const c = etape(blocAffiche(legere))!
      if (!c.chauffe) legere = regler(legere, c, { charge: 10, reps: 3 })
      legere = valider(legere, c, T + SEMAINE + 1)
    }
    const e = demarrer(LUNDI, CATALOGUE, [terminer(legere, T), normale], 82, T + 2 * SEMAINE).blocs[1].exercices[0]
    expect(e.series.map((x) => x.charge)).toEqual([22, 22, 22])
    expect(e.proposition).toBe(24)
  })
})
