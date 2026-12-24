import { unRM } from './calculs'
import { db, jourLocal } from './db'
import type { Seance } from './types'

const TABLES = ['exercices', 'modeles', 'seances', 'enCours', 'poids', 'reglages'] as const
const CLES = { exercices: 'id', modeles: 'id', seances: 'id', enCours: 'id', poids: 'date', reglages: 'cle' } as const
type Donnees = Record<(typeof TABLES)[number], Record<string, unknown>[]>

export interface Sauvegarde {
  app: 'muscu'
  format: 1
  le: string
  donnees: Donnees
}

export async function exporter(maintenant: number): Promise<string> {
  const listes = await db.transaction('r', TABLES, () => Promise.all(TABLES.map((t) => db.table(t).toArray())))
  const donnees = Object.fromEntries(TABLES.map((t, i) => [t, listes[i]])) as Donnees
  return JSON.stringify({ app: 'muscu', format: 1, le: new Date(maintenant).toISOString(), donnees } satisfies Sauvegarde)
}

const estObjet = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null

/** Vérifie un fichier avant toute écriture. Lève une erreur lisible s'il ne convient pas. */
export function lireSauvegarde(texte: string): Sauvegarde {
  let s: unknown
  try {
    s = JSON.parse(texte)
  } catch {
    throw new Error('Ce fichier n’est pas une sauvegarde Muscu.')
  }
  if (!estObjet(s) || s.app !== 'muscu' || !estObjet(s.donnees)) {
    throw new Error('Ce fichier n’est pas une sauvegarde Muscu.')
  }
  if (s.format !== 1) throw new Error('Cette sauvegarde vient d’une version plus récente de Muscu. Mets l’app à jour.')
  for (const t of TABLES) {
    const lignes = s.donnees[t]
    const valide =
      Array.isArray(lignes) &&
      lignes.every((l) => estObjet(l) && typeof l[CLES[t]] === 'string' && l[CLES[t]] !== '') &&
      (!['modeles', 'seances', 'enCours'].includes(t) || lignes.every((l) => Array.isArray(l.blocs)))
    if (!valide) throw new Error('Cette sauvegarde est abîmée : rien n’a été changé.')
  }
  return s as unknown as Sauvegarde
}

/** Remplace tout, ou rien : la transaction s'annule entièrement à la moindre erreur. */
export const importer = (s: Sauvegarde) =>
  db.transaction('rw', TABLES, async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      await db.table(t).bulkAdd(s.donnees[t])
    }
  })

const decimale = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')
const cellule = (v: string | number) => {
  const t = typeof v === 'number' ? decimale(v) : v
  return /[;"\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t
}

const COLONNES = [
  'Date',
  'Séance',
  'Exercice',
  'Muscle',
  'Série',
  'Charge (kg)',
  'Type de charge',
  'Reps',
  '1RM estimé (kg)',
  'Poids de corps (kg)',
  'Note de série',
  'Douleur',
  'Semaine légère',
  'Note de séance',
]
const TYPES = { machine: 'charge totale', haltere: 'par haltère', corps: 'poids du corps', lest: 'lest ajouté' }

/** Une ligne par série validée. Point-virgule, virgule décimale et BOM : s'ouvre tel quel dans un tableur français. */
export function historiqueCsv(seances: Seance[]): string {
  const lignes = seances.flatMap((s) =>
    s.blocs.flatMap((b) =>
      b.exercices.flatMap((e) =>
        e.series.flatMap((x, i) => {
          if (!x.faite) return []
          const { nom, muscle, type } = s.catalogue[x.exercice]
          const kg = x.charge ?? 0
          return [
            [
              jourLocal(new Date(s.debut)),
              s.nom,
              nom,
              muscle,
              i + 1,
              kg,
              TYPES[type],
              x.reps,
              type === 'corps' ? '' : unRM(kg, x.reps, type, s.poids),
              s.poids,
              x.note ?? '',
              s.douleurs?.includes(x.exercice) ? 'oui' : '',
              s.legere ? 'oui' : '',
              s.note ?? '',
            ],
          ]
        }),
      ),
    ),
  )
  return `\ufeff${[COLONNES, ...lignes].map((l) => l.map(cellule).join(';')).join('\r\n')}`
}
