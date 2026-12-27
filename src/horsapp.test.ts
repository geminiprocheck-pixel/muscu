import { expect, test } from 'vitest'
import { piste } from './horsapp'

test('le morceau dure le repos plus une seconde de sonnerie, muet jusqu’aux trois derniers bips', () => {
  const p = piste(90)
  const vue = new DataView(p.buffer)
  expect(String.fromCharCode(...p.slice(0, 4), ...p.slice(8, 12))).toBe('RIFFWAVE')
  expect(vue.getUint32(40, true)).toBe(91 * 8000)
  expect(p.length).toBe(44 + 91 * 8000)
  const muet = (de: number, a: number) => p.slice(44 + de * 8000, 44 + a * 8000).every((x) => x === 128)
  expect([muet(0, 87), muet(87, 87.1), muet(87.2, 88), muet(90, 90.1), muet(90.9, 91)]).toEqual([true, false, true, false, true])
})

test('un repos déjà presque fini garde ce qui reste à sonner', () => {
  expect(piste(1.5).length).toBe(44 + 2.5 * 8000)
})
