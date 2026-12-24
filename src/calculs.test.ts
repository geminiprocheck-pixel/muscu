import { describe, expect, test } from 'vitest'
import { chauffeInadaptee, echauffement, protocoleAlternative, unRM } from './calculs'
import { CATALOGUE, MODELES } from './programme'
import type { Protocole } from './types'

const series = (p: Protocole, charge: number | null, palier: number) =>
  echauffement(p, charge, palier).map((s) => `${s.charge}x${s.reps}`)

describe('échauffement', () => {
  test('pourcentages de la charge de travail', () => {
    expect(series({ type: 'lourd' }, 160, 10)).toEqual(['80x8', '120x4', '140x2'])
    expect(series({ type: 'modere' }, 22, 2)).toEqual(['12x8', '16x4'])
    expect(series({ type: 'leger' }, 100, 5)).toEqual(['50x8'])
    expect(series({ type: 'aucun' }, 100, 5)).toEqual([])
  })

  test('arrondi aux crans réels, comptés depuis la charge de travail', () => {
    // Machine à 27 kg par crans de 5 : 12 et 17 existent, pas 15.
    expect(series({ type: 'leger' }, 27, 5)).toEqual(['12x8'])
    expect(series({ type: 'leger' }, 59, 5)).toEqual(['29x8'])
    expect(series({ type: 'leger' }, 72, 5)).toEqual(['37x8'])
  })

  test('tractions lestées : poids du corps, puis moitié du lest', () => {
    expect(series({ type: 'lest' }, 20, 2.5)).toEqual(['0x5', '10x3'])
    expect(series({ type: 'lest' }, 15, 2.5)).toEqual(['0x5', '7.5x3'])
    expect(series({ type: 'lest' }, 0, 2.5)).toEqual(['0x5'])
    expect(series({ type: 'lest' }, 2.5, 2.5)).toEqual(['0x5'])
  })

  test('reste croissant et sous la charge de travail, même léger', () => {
    // 10, 15, puis 90 % qui retombe sur 15 : le doublon disparaît.
    expect(series({ type: 'lourd' }, 20, 5)).toEqual(['10x8', '15x4'])
    expect(series({ type: 'lourd' }, 10, 10)).toEqual([])
    for (let charge = 5; charge <= 200; charge += 5) {
      const kg = echauffement({ type: 'lourd' }, charge, 5).map((s) => s.charge)
      expect(kg).toEqual([...new Set(kg)].sort((a, b) => a - b))
      expect(kg.every((k) => k > 0 && k < charge)).toBe(true)
    }
  })

  test('charge à définir : rien à calculer', () => {
    expect(series({ type: 'lourd' }, null, 5)).toEqual([])
    expect(series({ type: 'lest' }, null, 2.5)).toEqual(['0x5'])
  })

  test('une alternative reprend le même nombre de séries, en pourcentages', () => {
    const perso: Protocole = { type: 'perso', series: [{ charge: 12, reps: 10 }, { charge: 16, reps: 5 }] }
    expect(protocoleAlternative(perso)).toEqual({ type: 'modere' })
    expect(protocoleAlternative({ type: 'lest' })).toEqual({ type: 'modere' })
    expect(protocoleAlternative({ type: 'leger' })).toEqual({ type: 'leger' })
  })
})

describe('échauffement personnalisé', () => {
  const perso = (...kg: number[]): Protocole => ({ type: 'perso', series: kg.map((charge) => ({ charge, reps: 5 })) })

  test('garde ses valeurs quand la charge change', () => {
    expect(series(perso(12, 16), 22, 2)).toEqual(['12x5', '16x5'])
    expect(series(perso(12, 16), 40, 2)).toEqual(['12x5', '16x5'])
  })

  test('signale quand il ne colle plus', () => {
    expect(chauffeInadaptee(perso(12, 16), 22, 'haltere', 82)).toBeNull()
    expect(chauffeInadaptee(perso(12, 16), 26, 'haltere', 82)).toBe('trop léger')
    expect(chauffeInadaptee(perso(12, 16), 16, 'haltere', 82)).toBe('trop lourd')
    // Tractions : le poids de corps compte. Seul, il suffit jusqu'à +20 kg.
    expect(chauffeInadaptee(perso(0), 10, 'lest', 82)).toBeNull()
    expect(chauffeInadaptee(perso(0), 25, 'lest', 82)).toBe('trop léger')
  })

  test('ne signale rien sur le programme préinstallé', () => {
    for (const p of MODELES.flatMap((m) => m.blocs.flatMap((b) => b.exercices))) {
      const type = CATALOGUE.find((e) => e.id === p.exercice)!.type
      expect(chauffeInadaptee(p.echauffement, p.charge, type, 82)).toBeNull()
    }
  })
})

test('1RM estimé : 15 kg de lest x 8 reps à 82 kg donne environ +41 kg', () => {
  expect(unRM(15, 8, 'lest', 82)).toBeCloseTo(40.87, 2)
  expect(unRM(100, 0, 'machine', 82)).toBe(100)
  expect(unRM(100, 6, 'machine', 82)).toBeCloseTo(120)
})
