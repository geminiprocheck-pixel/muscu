import { expect, test } from 'vitest'
import { charge, chargeCourte, dureeRepos, dureeSeance, mmss, resume } from './format'

const net = (s: string) => s.replace(/\u00a0/g, ' ')

test('charges', () => {
  expect(net(charge(20, 'lest'))).toBe('+20 kg')
  expect(charge(0, 'corps')).toBe('poids du corps')
  expect(net(charge(22, 'haltere'))).toBe('22 kg/main')
  expect(net(charge(42.5, 'machine'))).toBe('42,5 kg')
  expect(charge(null, 'machine')).toBe('à définir')
  expect([chargeCourte(0, 'lest'), chargeCourte(7.5, 'lest'), chargeCourte(null, 'corps')]).toEqual(['PDC', '+7,5', '?'])
})

test('dernière fois : les séries de même charge se regroupent', () => {
  const s = (...x: [number, number][]) => x.map(([kg, reps]) => ({ charge: kg, reps }))
  expect(net(resume(s([22, 8], [22, 8], [22, 7]), 'haltere'))).toBe('22 kg/main × 8, 8, 7')
  expect(net(resume(s([24, 8], [22, 8], [22, 7]), 'machine'))).toBe('24 kg × 8 · 22 kg × 8, 7')
})

test('durées', () => {
  expect([mmss(180), mmss(65), mmss(9)]).toEqual(['3:00', '1:05', '0:09'])
  expect([45, 60, 90, 120, 180].map((s) => net(dureeRepos(s)))).toEqual(['45 s', '1 min', '1m30', '2 min', '3 min'])
  expect([42, 60, 65, 130].map((m) => net(dureeSeance(m * 60_000)))).toEqual(['42 min', '1h00', '1h05', '2h10'])
})
