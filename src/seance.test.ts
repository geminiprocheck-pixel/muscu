import { describe, expect, test } from 'vitest'
import { CONSTANTS as MODELES } from './essais'
import { CATALOGUE } from './programme'
import { resteMs } from './repos'
import {
  blocAffiche,
  demarrer,
  derniereFois,
  derniereValidee,
  devalider,
  dureeRestante,
  etape,
  joursAvant,
  masquerChauffe,
  presse,
  presser,
  regler,
  remplacer,
  reporter,
  terminer,
  toutFini,
  valider,
} from './seance'
import type { Seance, SeanceEnCours } from './types'

const T = 1_700_000_000_000
const MIN = 60_000
const [LUNDI, MERCREDI, VENDREDI] = MODELES

const depart = (modele = LUNDI, historique: Seance[] = []) => demarrer(modele, CATALOGUE, historique, 82, T)
const exo = (s: Seance, id: string) => s.blocs.flatMap((b) => b.exercices).find((e) => e.prevu.id === id)!
const charges = (s: Seance, id: string) => exo(s, id).series.map((x) => x.charge)
const nom = (s: SeanceEnCours) => {
  const c = etape(blocAffiche(s))
  return c && `${c.id} ${c.chauffe ? 'é' : 's'}${c.serie + 1}`
}

/** Valide la prochaine série, une par minute, jusqu'à la condition. */
function derouler(s: SeanceEnCours, stop: (s: SeanceEnCours) => boolean, chaque?: (s: SeanceEnCours) => SeanceEnCours) {
  let t = T
  for (let i = 0; i < 200 && !stop(s); i++) {
    if (chaque) s = chaque(s)
    let c = etape(blocAffiche(s))!
    if (!c.chauffe && exo(s, c.id).series[c.serie].charge === null) s = regler(s, c, { charge: 30 })
    s = valider(s, c, (t += MIN))
  }
  return s
}
const jusqua = (s: SeanceEnCours, etapeVoulue: string) => derouler(s, (x) => nom(x) === etapeVoulue)
const finie = (s: SeanceEnCours) => terminer(derouler(s, toutFini), T + 999 * MIN)

describe('départ', () => {
  test('première séance : charge du programme, bas de la fourchette, à définir sinon', () => {
    const s = depart()
    expect(exo(s, 'lundi-1').series).toHaveLength(4)
    expect(exo(s, 'lundi-1').series[0]).toMatchObject({ charge: 20, reps: 4, faite: 0 })
    expect(charges(s, 'lundi-6b')).toEqual([null, null, null])
    expect(exo(s, 'lundi-1').chauffe.map((x) => [x.charge, x.reps])).toEqual([[0, 5], [10, 3]])
  })

  test('ensuite : valeurs série par série de la dernière fois', () => {
    let s = depart()
    // La toute première fois, charge et reps suivent sur les séries restantes.
    s = regler(s, { id: 'lundi-2', serie: 0, chauffe: false }, { charge: 24, reps: 8 })
    s = regler(s, { id: 'lundi-2', serie: 2, chauffe: false }, { charge: 20, reps: 7 })
    const reglages = (x: Seance) => exo(x, 'lundi-2').series.map((y) => [y.charge, y.reps])
    expect(reglages(s)).toEqual([[24, 8], [24, 8], [20, 7]])
    const suivante = depart(LUNDI, [finie(s)])
    expect(reglages(suivante)).toEqual([[24, 8], [24, 8], [20, 7]])
    // Ensuite, chaque série garde ses reps à elle.
    const plus = regler(suivante, { id: 'lundi-2', serie: 0, chauffe: false }, { reps: 9 })
    expect(reglages(plus)).toEqual([[24, 9], [24, 8], [20, 7]])
    expect(charges(suivante, 'lundi-6b')).toEqual([30, 30, 30])
  })

  test('le même exercice garde sa charge propre à chaque jour, mais montre la dernière fois', () => {
    const mercredi = finie(depart(MERCREDI))
    const vendredi = depart(VENDREDI, [mercredi])
    expect(charges(vendredi, 'vendredi-2')).toEqual([100, 100, 100])
    expect(exo(vendredi, 'vendredi-2').dernieres['hack-squat']).toMatchObject({
      memeEmplacement: false,
      seance: 'Volume haut du corps',
    })
  })

  test('la séance la plus récente au même emplacement gagne', () => {
    const v1 = finie(depart(VENDREDI))
    const m2 = { ...finie(depart(MERCREDI)), debut: T + 1 }
    expect(derniereFois([m2, v1], 'vendredi-2', 'hack-squat')?.series[0].charge).toBe(100)
    expect(derniereFois([m2, v1], 'autre', 'hack-squat')?.series[0].charge).toBe(90)
    expect(derniereFois([], 'vendredi-2', 'hack-squat')).toBeNull()
  })
})

describe('dérouler', () => {
  test("l'échauffement vient d'abord, et ne lance pas de repos", () => {
    let s = depart()
    expect(nom(s)).toBe('lundi-1 é1')
    s = valider(s, etape(blocAffiche(s))!, T)
    expect(nom(s)).toBe('lundi-1 é2')
    expect(s.repos).toBeNull()
    expect(nom(masquerChauffe(s, 'lundi-1', true))).toBe('lundi-1 s1')
  })

  test('valider une série lance le repos du bloc, puis le bloc suivant arrive tout seul', () => {
    let s = jusqua(depart(), 'lundi-1 s1')
    s = valider(s, etape(blocAffiche(s))!, T)
    expect(resteMs(s.repos!, T)).toBe(3 * MIN)
    s = jusqua(s, 'lundi-1 s4')
    s = valider(s, etape(blocAffiche(s))!, T)
    expect(nom(s)).toBe('lundi-2 é1')
    expect(resteMs(s.repos!, T)).toBe(3 * MIN)
  })

  test('superset : A puis B, le repos seulement à la fin du tour', () => {
    let s = jusqua(depart(), 'lundi-6a s1')
    s = valider(s, etape(blocAffiche(s))!, T)
    expect(nom(s)).toBe('lundi-6b s1')
    expect(s.repos).toBeNull()
    s = regler(s, etape(blocAffiche(s))!, { charge: 40 })
    s = valider(s, etape(blocAffiche(s))!, T)
    expect(nom(s)).toBe('lundi-6a s2')
    expect(resteMs(s.repos!, T)).toBe(1.5 * MIN)
  })

  test('la dernière série de la séance ne lance pas de repos', () => {
    const s = derouler(depart(), toutFini)
    expect(toutFini(s)).toBe(true)
    expect(etape(blocAffiche(s))).toBeNull()
    expect(s.repos).toBeNull()
    expect(dureeRestante(s)).toBe(0)
  })

  test('annuler une validation revient à la série et arrête son repos', () => {
    let s = jusqua(depart(), 'lundi-1 s4')
    s = valider(s, etape(blocAffiche(s))!, T + 90 * MIN)
    expect(s.bloc).toBe('lundi-2')
    s = devalider(s, { id: 'lundi-1', serie: 3, chauffe: false })
    expect(nom(s)).toBe('lundi-1 s4')
    expect(s.repos).toBeNull()
    // Corriger une série plus ancienne ne touche pas au repos en cours.
    s = valider(s, etape(blocAffiche(s))!, T + 91 * MIN)
    expect(devalider(s, { id: 'lundi-1', serie: 0, chauffe: false }).repos).not.toBeNull()
  })
})

test('la séance proposée est celle du jour, sinon la prochaine', () => {
  const ordre = (iso: string, passees: Seance[] = []) =>
    MODELES.map((m) => joursAvant(m, passees, new Date(iso).getTime()))
  expect(ordre('2026-12-21T18:00')).toEqual([0, 2, 4]) // lundi
  expect(ordre('2026-12-24T18:00')).toEqual([4, 6, 1]) // jeudi
  expect(ordre('2026-12-27T18:00')).toEqual([1, 3, 5]) // dimanche
  const faite = { ...finie(depart()), debut: new Date('2026-12-21T07:00').getTime() }
  expect(ordre('2026-12-21T18:00', [faite])).toEqual([7, 2, 4])
  expect(ordre('2026-12-28T18:00', [faite])).toEqual([0, 2, 4])
})

test('la dernière série validée se retrouve, même dans le bloc précédent', () => {
  expect(derniereValidee(depart())).toBeNull()
  const s = jusqua(depart(), 'lundi-2 é1')
  expect(derniereValidee(s)).toMatchObject({ id: 'lundi-1', serie: 3 })
})

describe('changer la charge', () => {
  test("suit sur les séries restantes de même charge et recalcule l'échauffement", () => {
    let s = depart()
    s = regler(s, { id: 'lundi-1', serie: 0, chauffe: false }, { charge: 25 })
    expect(charges(s, 'lundi-1')).toEqual([25, 25, 25, 25])
    expect(exo(s, 'lundi-1').chauffe[1].charge).toBe(12.5)
    s = regler(s, { id: 'lundi-1', serie: 3, chauffe: false }, { charge: 20 })
    s = regler(s, { id: 'lundi-1', serie: 1, chauffe: false }, { charge: 22.5 })
    expect(charges(s, 'lundi-1')).toEqual([25, 22.5, 22.5, 20])
  })

  test("ne modifie pas un échauffement déjà coché ni une série déjà faite", () => {
    let s = valider(depart(), { id: 'lundi-3', serie: 0, chauffe: true }, T)
    s = regler(s, { id: 'lundi-3', serie: 0, chauffe: false }, { charge: 200 })
    // Protocole personnalisé : les valeurs restent.
    expect(exo(s, 'lundi-3').chauffe.map((x) => [x.charge, x.faite])).toEqual([[80, true], [120, false], [140, false]])
    s = valider(s, { id: 'lundi-3', serie: 1, chauffe: false }, T)
    s = regler(s, { id: 'lundi-3', serie: 0, chauffe: false }, { charge: 180 })
    expect(charges(s, 'lundi-3')).toEqual([180, 200, 180])
  })
})

describe('machine prise', () => {
  test("l'alternative reprend sa propre charge et les séries déjà faites restent à l'exercice d'origine", () => {
    let s = jusqua(depart(), 'lundi-3 s2')
    s = remplacer(s, 'lundi-3', 'hack-squat')
    expect(exo(s, 'lundi-3').series.map((x) => [x.exercice, x.charge])).toEqual([
      ['presse', 160],
      ['hack-squat', 90],
      ['hack-squat', 90],
    ])
    const h = [finie(s)]
    expect(derniereFois(h, 'lundi-3', 'presse')?.series).toHaveLength(1)
    expect(derniereFois(h, 'lundi-3', 'hack-squat')?.series).toHaveLength(2)
  })

  test("avant de commencer : l'échauffement suit l'alternative, et on peut revenir", () => {
    const s = remplacer(depart(), 'lundi-3', 'hack-squat')
    // Trois séries réglées à la main pour la presse : Lourd en pourcentages pour le hack squat.
    expect(exo(s, 'lundi-3').chauffe.map((x) => x.charge)).toEqual([50, 70, 80])
    const retour = remplacer(s, 'lundi-3', 'presse')
    expect(charges(retour, 'lundi-3')).toEqual([160, 160, 160])
    expect(exo(retour, 'lundi-3').chauffe.map((x) => x.charge)).toEqual([80, 120, 140])
  })

  test('une alternative sans charge connue reste à définir', () => {
    expect(charges(remplacer(depart(), 'lundi-2', 'supine-press'), 'lundi-2')).toEqual([null, null, null])
    expect(charges(remplacer(depart(), 'lundi-5', 'extension-45'), 'lundi-5')).toEqual([0, 0, 0])
  })

  test('reporter : le bloc passe après le suivant', () => {
    let s = reporter(depart())
    expect(s.blocs.map((b) => b.id).slice(0, 3)).toEqual(['lundi-2', 'lundi-1', 'lundi-3'])
    expect(s.bloc).toBe('lundi-2')
    s = jusqua(s, 'lundi-1 é1')
    expect(s.blocs.findIndex((b) => b.id === s.bloc)).toBe(1)
  })

  test('reporter le dernier bloc renvoie à un bloc sauté, ou ne change rien', () => {
    const s = { ...depart(), bloc: 'lundi-6' }
    expect(reporter(s).bloc).toBe('lundi-1')
    const dernier = derouler(depart(), (x) => x.bloc === 'lundi-6')
    expect(reporter(dernier)).toEqual(dernier)
  })
})

describe('je suis pressé', () => {
  test('retire les facultatifs, et le superset amputé garde son repos', () => {
    let s = presser(depart(), true)
    expect(presse(s)).toBe(true)
    s = jusqua(s, 'lundi-6a s1')
    s = valider(s, etape(blocAffiche(s))!, T)
    expect(nom(s)).toBe('lundi-6a s2')
    expect(resteMs(s.repos!, T)).toBe(1.5 * MIN)
    expect(nom(derouler(s, toutFini))).toBeNull()
  })

  test('saute un bloc entièrement facultatif, et se défait', () => {
    const s = derouler(depart(MERCREDI), (x) => x.bloc === 'mercredi-5')
    const vite = presser(s, true)
    expect(vite.bloc).toBe('mercredi-6')
    expect(dureeRestante(vite)).toBeLessThan(dureeRestante(s))
    expect(presse(presser(vite, false))).toBe(false)
  })

  test("garde dans l'historique ce qui était déjà fait", () => {
    const s = finie(presser(jusqua(depart(MERCREDI), 'mercredi-5a s2'), true))
    expect(derniereFois([s], 'mercredi-5a', 'curl-halteres')?.series).toHaveLength(1)
  })
})

describe('interruption et fin', () => {
  test('une séance relue depuis le stockage reprend au même endroit', () => {
    const s = jusqua(depart(), 'lundi-3 s2')
    const relue: SeanceEnCours = JSON.parse(JSON.stringify(s))
    expect(relue).toEqual(s)
    expect(nom(relue)).toBe('lundi-3 s2')
  })

  test("la fin est l'heure de la dernière série, même clôturée le lendemain", () => {
    const s = jusqua(depart(), 'lundi-1 s3')
    const t = terminer(s, T + 24 * 60 * MIN)
    expect(t.fin).toBe(T + 4 * MIN)
    expect(t).not.toHaveProperty('repos')
    expect(terminer(depart(), T + MIN).fin).toBe(T + MIN)
  })

  test('modifier le programme ne change ni la séance en cours ni une séance passée', () => {
    const modele = structuredClone(LUNDI)
    const s = demarrer(modele, CATALOGUE, [], 82, T)
    const avant = JSON.stringify(s)
    modele.blocs[0].exercices[0] = { ...modele.blocs[0].exercices[0], series: 1, charge: 99 }
    modele.blocs.reverse()
    expect(JSON.stringify(s)).toBe(avant)
  })

  test('chaque séance est estimée entre 55 min et 1h10', () => {
    for (const m of MODELES) {
      const min = dureeRestante(depart(m)) / 60
      expect(min).toBeGreaterThan(55)
      expect(min).toBeLessThanOrEqual(70)
    }
  })
})
