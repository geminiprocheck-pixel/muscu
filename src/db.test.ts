import 'fake-indexeddb/auto'
import { afterEach, expect, test } from 'vitest'
import { cloturer, db, nouvelleSeance, seanceEnCours } from './db'
import { blocAffiche, etape, regler, valider } from './seance'

afterEach(() => db.delete({ disableAutoOpen: false }))

const T = 1_700_000_000_000

test('le programme est installé à la première ouverture, une seule fois', async () => {
  expect(await db.modeles.orderBy('ordre').primaryKeys()).toEqual(['lundi', 'mercredi', 'vendredi'])
  expect(await db.exercices.count()).toBe(33)
  expect((await db.poids.toArray()).map((p) => p.kg)).toEqual([82])
  db.close()
  await db.open()
  expect(await db.modeles.count()).toBe(3)
})

test('fermée au milieu, la séance se relit à l’identique', async () => {
  let s = await nouvelleSeance((await db.modeles.get('lundi'))!, T)
  for (let i = 0; i < 9; i++) s = valider(s, etape(blocAffiche(s))!, T + i * 60_000)
  await db.enCours.put(s)
  db.close()
  await db.open()
  expect(await seanceEnCours()).toEqual(s)
})

test('clôturer range la séance dans l’historique, et la suivante s’en sert', async () => {
  const modele = (await db.modeles.get('lundi'))!
  let s = await nouvelleSeance(modele, T)
  const c = { id: 'lundi-1', serie: 0, chauffe: false }
  s = valider(regler(s, c, { charge: 22.5, reps: 5 }), c, T + 60_000)
  await cloturer(s, T + 120_000)
  expect(await seanceEnCours()).toBeUndefined()
  expect(await db.seances.toArray()).toMatchObject([{ nom: 'Force', fin: T + 60_000 }])

  const suivante = await nouvelleSeance(modele, T + 7 * 86_400_000)
  expect(suivante.blocs[0].exercices[0].series[0]).toMatchObject({ charge: 22.5, reps: 5, faite: 0 })
})
