import { describe, expect, test } from 'vitest'
import {
  ajouterExercice,
  degrouper,
  deplacer,
  dupliquerExercice,
  dupliquerModele,
  grouper,
  modifier,
  modifierBloc,
  nombreSeries,
  supprimerExercice,
  trouver,
} from './edition'
import { CONSTANTS as MODELES } from './essais'
import { CATALOGUE } from './programme'
import { blocAffiche, demarrer, douleurRecente, basculerDouleur, etape, regler, terminer, valider } from './seance'
import type { Modele, Seance } from './types'

const [LUNDI] = MODELES
const T = 1_700_000_000_000
const plan = (m: Modele) => m.blocs.map((b) => b.exercices.map((p) => p.exercice).join('+'))
const DEPART = plan(LUNDI)

describe('réordonner et regrouper', () => {
  test('monter et descendre un bloc', () => {
    expect(plan(deplacer(LUNDI, 'lundi-2', -1)).slice(0, 2)).toEqual(['developpe-couche', 'tractions-pronation'])
    expect(plan(deplacer(LUNDI, 'lundi-1', 1)).slice(0, 2)).toEqual(['developpe-couche', 'tractions-pronation'])
    expect(plan(deplacer(LUNDI, 'lundi-1', -1))).toEqual(DEPART)
    expect(plan(deplacer(LUNDI, 'lundi-6b', 1))).toEqual(DEPART)
  })

  test("dans un superset : d'abord échanger A et B, puis déplacer l'ensemble", () => {
    const inverse = deplacer(LUNDI, 'lundi-6b', -1)
    expect(plan(inverse).at(-1)).toBe('mollets-debout+jambes-tendues')
    expect(plan(deplacer(inverse, 'lundi-6b', -1)).slice(-2)).toEqual(['mollets-debout+jambes-tendues', 'leg-curl'])
  })

  test('grouper en superset garde le repos le plus long, dégrouper remet à la suite', () => {
    const g = grouper(LUNDI, 'lundi-2')
    expect(plan(g)[0]).toBe('tractions-pronation+developpe-couche')
    expect(g.blocs[0].repos).toBe(180)
    expect(plan(degrouper(g, 'lundi-2'))).toEqual(DEPART)
    expect(plan(grouper(LUNDI, 'lundi-1'))).toEqual(DEPART)
  })
})

describe('ajouter, dupliquer, supprimer', () => {
  test('supprimer un exercice, et le bloc avec lui quand il est vide', () => {
    expect(plan(supprimerExercice(LUNDI, 'lundi-6b')).at(-1)).toBe('jambes-tendues')
    expect(supprimerExercice(LUNDI, 'lundi-3').blocs).toHaveLength(5)
  })

  test('les copies ont leurs propres ids', () => {
    const d = dupliquerExercice(LUNDI, 'lundi-2')
    expect(plan(d).slice(1, 3)).toEqual(['developpe-couche', 'developpe-couche'])
    // Un bloc et son exercice peuvent porter le même id : ce sont deux listes distinctes.
    const ids = (m: Modele) => m.blocs.flatMap((b) => b.exercices.map((p) => p.id))
    expect(new Set(ids(d)).size).toBe(8)
    expect(new Set(d.blocs.map((b) => b.id)).size).toBe(7)
    const copie = dupliquerModele(LUNDI, 4)
    expect(plan(copie)).toEqual(DEPART)
    expect(ids(copie).some((id) => ids(LUNDI).includes(id))).toBe(false)
  })

  test('ajouter : à définir pour une machine, poids du corps sinon', () => {
    const ajoute = (id: string) => ajouterExercice(LUNDI, CATALOGUE.find((e) => e.id === id)!).blocs.at(-1)!
    expect(ajoute('presse').exercices[0]).toMatchObject({ exercice: 'presse', series: 3, charge: null })
    expect(ajoute('pompes-larges').exercices[0].charge).toBe(0)
    expect(nombreSeries(ajouterExercice(LUNDI, CATALOGUE[0]))).toBe(25)
  })
})

test("rien ne modifie la séance d'origine, ni une séance déjà faite", () => {
  const avant = JSON.stringify(LUNDI)
  const c = { id: 'lundi-1', serie: 0, chauffe: false }
  const faite = terminer(valider(demarrer(LUNDI, CATALOGUE, [], 82, T), c, T + 1), T + 2)
  const historique = JSON.stringify(faite)
  let m = modifier(LUNDI, 'lundi-1', () => ({ series: 1, reps: [1, 2], charge: 50 }))
  m = modifierBloc(m, 'lundi-1', () => ({ repos: 10 }))
  m = supprimerExercice(grouper(deplacer(m, 'lundi-3', -1), 'lundi-2'), 'lundi-1')
  expect(trouver(m, 'lundi-1')).toBeUndefined()
  expect(JSON.stringify(LUNDI)).toBe(avant)
  expect(JSON.stringify(faite)).toBe(historique)
})

describe('effet du programme sur la séance suivante', () => {
  const c = { id: 'lundi-2', serie: 0, chauffe: false }
  const faite = (): Seance => {
    let s = demarrer(LUNDI, CATALOGUE, [], 82, T)
    s = regler(s, c, { charge: 24, reps: 7 })
    for (let serie = 0; serie < 3; serie++) s = valider(s, { ...c, serie }, T + serie + 1)
    return terminer(s, T + 10)
  }
  const premiere = (m: Modele) =>
    demarrer(m, CATALOGUE, [faite()], 82, T + 7 * 86_400_000).blocs[1].exercices[0].series[0]

  test('sans changement, la dernière séance fait foi', () => {
    expect(premiere(LUNDI)).toMatchObject({ charge: 24, reps: 7 })
  })

  test('une charge changée depuis passe devant, avec le bas de la fourchette', () => {
    const change = (chargeLe: number) => modifier(LUNDI, 'lundi-2', () => ({ charge: 26, chargeLe }))
    expect(premiere(change(T + 86_400_000))).toMatchObject({ charge: 26, reps: 6 })
    expect(premiere(change(T - 86_400_000))).toMatchObject({ charge: 24, reps: 7 })
  })

  test('changer le nombre de séries complète avec la dernière', () => {
    const m = modifier(LUNDI, 'lundi-2', () => ({ series: 5 }))
    const s = demarrer(m, CATALOGUE, [faite()], 82, T + 7 * 86_400_000)
    expect(s.blocs[1].exercices[0].series.map((x) => x.charge)).toEqual([24, 24, 24, 24, 24])
  })
})

describe('douleur', () => {
  const seance = (debut: number, douleur: boolean) => {
    let s = demarrer(LUNDI, CATALOGUE, [], 82, debut)
    s = valider(s, { id: 'lundi-3', serie: 0, chauffe: false }, debut + 1)
    return terminer(douleur ? basculerDouleur(s, 'presse') : s, debut + 2)
  }

  test('rappelée à la séance suivante, puis oubliée si elle ne revient pas', () => {
    expect(douleurRecente([seance(T, true)], 'presse')).toBe(T)
    expect(douleurRecente([seance(T + 9, false), seance(T, true)], 'presse')).toBeNull()
    expect(douleurRecente([seance(T, true)], 'leg-curl')).toBeNull()
    const suivante = demarrer(LUNDI, CATALOGUE, [seance(T, true)], 82, T + 99)
    expect(suivante.blocs[2].exercices[0].rappels).toEqual({ presse: T })
  })

  test("signalée même sans série faite, et s'annule", () => {
    const s = basculerDouleur(demarrer(LUNDI, CATALOGUE, [], 82, T), 'presse')
    expect(etape(blocAffiche(s))).not.toBeNull()
    expect(douleurRecente([terminer(s, T + 1)], 'presse')).toBe(T)
    expect(basculerDouleur(s, 'presse').douleurs).toEqual([])
  })
})
