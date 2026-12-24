import Dexie, { type EntityTable } from 'dexie'
import { CATALOGUE, MODELES, POIDS_INITIAL } from './programme'
import { demarrer, terminer } from './seance'
import type { Exercice, Modele, Poids, Seance, SeanceEnCours } from './types'

export const db = new Dexie('muscu') as Dexie & {
  exercices: EntityTable<Exercice, 'id'>
  modeles: EntityTable<Modele, 'id'>
  seances: EntityTable<Seance, 'id'>
  /** Une ligne au plus : la séance en cours, réécrite à chaque action. */
  enCours: EntityTable<SeanceEnCours, 'id'>
  poids: EntityTable<Poids, 'date'>
  /** Réglages et petits états, rangés par nom. */
  reglages: EntityTable<{ cle: string; valeur: unknown }, 'cle'>
}

db.version(1).stores({
  exercices: 'id',
  modeles: 'id, ordre',
  seances: 'id, debut',
  enCours: 'id',
  poids: 'date',
})

db.version(2).stores({ reglages: 'cle' })

export const lireReglage = async <T>(cle: string, defaut: T): Promise<T> =>
  ((await db.reglages.get(cle))?.valeur as T | undefined) ?? defaut

/** Date locale AAAA-MM-JJ (le format suédois est justement celui-là). */
export const jourLocal = (d = new Date()) => d.toLocaleDateString('sv-SE')

db.on('populate', async (tx) => {
  await tx.table('exercices').bulkAdd(CATALOGUE)
  await tx.table('modeles').bulkAdd(MODELES)
  await tx.table('poids').add({ date: jourLocal(), kg: POIDS_INITIAL })
})

export const poidsActuel = async () => (await db.poids.orderBy('date').last())?.kg ?? POIDS_INITIAL

export async function nouvelleSeance(modele: Modele, maintenant: number, legere = false): Promise<SeanceEnCours> {
  const [exercices, historique, poids] = await Promise.all([
    db.exercices.toArray(),
    db.seances.orderBy('debut').reverse().toArray(),
    poidsActuel(),
  ])
  const s = demarrer(modele, exercices, historique, poids, maintenant, legere)
  await db.enCours.add(s)
  return s
}

export const seanceEnCours = () => db.enCours.toCollection().first()

export const cloturer = (s: SeanceEnCours, maintenant: number) =>
  db.transaction('rw', db.seances, db.enCours, async () => {
    await db.seances.put(terminer(s, maintenant))
    await db.enCours.clear()
  })
