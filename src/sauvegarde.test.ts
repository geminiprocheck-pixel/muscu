import 'fake-indexeddb/auto'
import { afterEach, describe, expect, test } from 'vitest'
import { cloturer, db, nouvelleSeance } from './db'
import { exporter, historiqueCsv, importer, lireSauvegarde } from './sauvegarde'
import { basculerDouleur, noterSerie, regler, valider } from './seance'

const T = new Date('2026-12-21T18:00').getTime()
afterEach(() => db.delete({ disableAutoOpen: false }))

const tout = async () => Object.fromEntries(await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()])))

/** Une séance finie avec notes, douleur et décimales, une séance en cours, un poids, un réglage. */
async function remplir() {
  const lundi = (await db.modeles.get('lundi'))!
  const c = { id: 'lundi-1', serie: 0, chauffe: false }
  let s = await nouvelleSeance(lundi, T)
  s = noterSerie(valider(regler(s, c, { charge: 22.5, reps: 5 }), c, T + 60_000), c, 'Prise « large » ; coude\nraide')
  await cloturer({ ...basculerDouleur(s, 'tractions-pronation'), note: 'Mal dormi' }, T + 90_000)
  await nouvelleSeance((await db.modeles.get('mercredi'))!, T + 2 * 86_400_000)
  await db.poids.put({ date: '2026-12-22', kg: 81.6 })
  await db.reglages.put({ cle: 'objectifLest', valeur: 100 })
}

describe('export puis import', () => {
  test('sans aucune perte, sur un téléphone vierge comme sur un téléphone déjà utilisé', async () => {
    await remplir()
    const avant = await tout()
    const fichier = await exporter(T)

    await db.delete({ disableAutoOpen: false })
    await importer(lireSauvegarde(fichier))
    expect(await tout()).toEqual(avant)

    await db.seances.clear()
    await db.exercices.update('presse', { nom: 'Autre chose' })
    await db.poids.put({ date: '2027-01-01', kg: 99 })
    await importer(lireSauvegarde(fichier))
    expect(await tout()).toEqual(avant)
    // Et un second export est identique au premier.
    expect(await exporter(T)).toBe(fichier)
  })

  test('un fichier qui ne convient pas est refusé, sans rien changer', async () => {
    await remplir()
    const avant = await tout()
    const bon = JSON.parse(await exporter(T))
    const mauvais = [
      'pas du json',
      '[]',
      '{"app":"autre","format":1,"donnees":{}}',
      JSON.stringify({ ...bon, format: 2 }),
      JSON.stringify({ ...bon, donnees: { ...bon.donnees, seances: undefined } }),
      JSON.stringify({ ...bon, donnees: { ...bon.donnees, modeles: [{ id: 'x' }] } }),
      JSON.stringify({ ...bon, donnees: { ...bon.donnees, poids: [{ kg: 80 }] } }),
    ]
    for (const texte of mauvais) expect(() => lireSauvegarde(texte)).toThrow(/sauvegarde/)
    expect(await tout()).toEqual(avant)
  })

  test('une erreur en cours d’import annule tout', async () => {
    await remplir()
    const avant = await tout()
    const s = lireSauvegarde(await exporter(T))
    s.donnees.poids.push(s.donnees.poids[0]) // doublon de clé : l'écriture échoue
    await expect(importer(s)).rejects.toThrow()
    expect(await tout()).toEqual(avant)
  })
})

test('CSV : une ligne par série faite, lisible dans un tableur français', async () => {
  await remplir()
  const csv = historiqueCsv(await db.seances.toArray())
  expect(csv.startsWith('\ufeffDate;Séance;Exercice')).toBe(true)
  const lignes = csv.split('\r\n')
  expect(lignes).toHaveLength(2)
  expect(lignes[1]).toBe(
    '2026-12-21;Force;Tractions pronation;Dos;1;22,5;lest ajouté;5;39,92;82;"Prise « large » ; coude\nraide";oui;;Mal dormi',
  )
})
