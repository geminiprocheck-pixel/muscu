import type { Bloc, ChargeReps, Exercice, Modele, Muscle, Prevu, Protocole, TypeCharge } from './types'

const ex = (id: string, nom: string, muscle: Muscle, type: TypeCharge, palier: number): Exercice => ({
  id,
  nom,
  muscle,
  type,
  palier,
  note: '',
})

export const CATALOGUE: Exercice[] = [
  ex('tractions-pronation', 'Tractions pronation', 'Dos', 'lest', 2.5),
  ex('tractions-supination', 'Tractions supination', 'Dos', 'lest', 2.5),
  ex('tirage-vertical', 'Tirage vertical', 'Dos', 'machine', 5),
  ex('tirage-vertical-serre', 'Tirage vertical prise serrée', 'Dos', 'machine', 5),
  ex('tirage-horizontal', 'Tirage horizontal poulie', 'Dos', 'machine', 5),
  ex('rowing-machine', 'Rowing machine', 'Dos', 'machine', 5),
  ex('developpe-couche', 'Développé couché haltères', 'Pectoraux', 'haltere', 2),
  ex('developpe-incline', 'Développé incliné haltères', 'Pectoraux', 'haltere', 2),
  ex('supine-press', 'Supine press', 'Pectoraux', 'machine', 5),
  ex('pompes-pieds-sureleves', 'Pompes pieds surélevés', 'Pectoraux', 'corps', 2.5),
  ex('pompes-larges', 'Pompes larges', 'Pectoraux', 'corps', 2.5),
  ex('developpe-militaire', 'Développé militaire machine', 'Épaules', 'machine', 5),
  ex('developpe-militaire-disques', 'Développé militaire machine à disques', 'Épaules', 'machine', 5),
  ex('elevations-halteres', 'Élévations latérales haltères', 'Épaules', 'haltere', 2),
  ex('elevations-poulie', 'Élévations latérales poulie', 'Épaules', 'machine', 5),
  ex('elevations-machine', 'Élévations latérales machine', 'Épaules', 'machine', 5),
  ex('face-pull', 'Face pull', 'Épaules', 'machine', 5),
  ex('oiseau-halteres', 'Oiseau haltères', 'Épaules', 'haltere', 2),
  ex('curl-halteres', 'Curl haltères', 'Biceps', 'haltere', 2),
  ex('curl-poulie-corde', 'Curl poulie corde', 'Biceps', 'machine', 5),
  ex('triceps-barre-v', 'Extension triceps poulie barre en V', 'Triceps', 'machine', 5),
  ex('triceps-corde', 'Triceps corde', 'Triceps', 'machine', 5),
  ex('presse', 'Presse à cuisses', 'Quadriceps', 'machine', 10),
  ex('hack-squat', 'Hack squat', 'Quadriceps', 'machine', 10),
  ex('leg-extension', 'Leg extension', 'Quadriceps', 'machine', 5),
  ex('fentes-halteres', 'Fentes haltères', 'Quadriceps', 'haltere', 2),
  ex('leg-curl', 'Leg curl', 'Ischios', 'machine', 5),
  ex('extension-45', 'Extension au banc à 45°', 'Ischios', 'corps', 2.5),
  ex('hip-thrust', 'Hip thrust', 'Fessiers', 'machine', 5),
  ex('mollets-debout', 'Mollets debout', 'Mollets', 'machine', 5),
  ex('mollets-presse', 'Mollets à la presse', 'Mollets', 'machine', 10),
  ex('jambes-tendues', 'Jambes tendues à la barre', 'Abdos', 'corps', 2.5),
  ex('roulette-abdos', 'Roulette abdos à genoux', 'Abdos', 'corps', 2.5),
]

const LEGER: Protocole = { type: 'leger' }
const AUCUN: Protocole = { type: 'aucun' }
const perso = (...series: [charge: number, reps: number][]): Protocole => ({
  type: 'perso',
  series: series.map(([charge, reps]): ChargeReps => ({ charge, reps })),
})

type Ligne = [
  exercice: string,
  series: number,
  reps: [number, number],
  charge: number | null,
  echauffement: Protocole,
  alternatives: Record<string, number | null>,
  options?: { facultatif?: boolean; consigne?: string },
]

/** Les ids sont stables (« lundi-3 », « lundi-6b ») : l'historique s'y rattache. */
const seance = (jour: number, cle: string, nom: string, lignes: [repos: number, ...Ligne[]][]): Modele => ({
  id: cle,
  nom,
  jour,
  ordre: jour,
  blocs: lignes.map(([repos, ...exercices], i): Bloc<Prevu> => ({
    id: `${cle}-${i + 1}`,
    repos,
    exercices: exercices.map(([exercice, series, reps, charge, echauffement, alternatives, options], j) => ({
      id: `${cle}-${i + 1}${exercices.length > 1 ? 'abc'[j] : ''}`,
      exercice,
      series,
      reps,
      charge,
      echauffement,
      facultatif: options?.facultatif ?? false,
      consigne: options?.consigne ?? '',
      alternatives: Object.entries(alternatives).map(([id, kg]) => ({ exercice: id, charge: kg })),
    })),
  })),
})

const F = { facultatif: true }

export const MODELES: Modele[] = [
  seance(1, 'lundi', 'Force', [
    [180, ['tractions-pronation', 4, [4, 5], 20, { type: 'lest' }, { 'tirage-vertical': 60 }]],
    [120, ['developpe-couche', 3, [6, 8], 22, perso([12, 10], [16, 5]), { 'supine-press': null }]],
    [120, ['presse', 3, [8, 10], 160, perso([80, 10], [120, 5], [140, 2]), { 'hack-squat': 90 }]],
    [90, ['developpe-militaire', 3, [8, 8], 27, LEGER, { 'developpe-militaire-disques': null }]],
    [90, ['leg-curl', 3, [10, 12], 72, LEGER, { 'extension-45': 0 }]],
    [
      90,
      ['jambes-tendues', 3, [6, 10], 0, AUCUN, { 'roulette-abdos': 0 }],
      ['mollets-debout', 3, [12, 15], null, AUCUN, { 'mollets-presse': null }, F],
    ],
  ]),
  seance(3, 'mercredi', 'Volume haut du corps', [
    [120, ['tractions-supination', 3, [8, 10], 10, perso([0, 5]), { 'tirage-vertical-serre': null }]],
    [120, ['developpe-incline', 3, [8, 10], 22, perso([12, 10], [16, 5]), { 'supine-press': null }]],
    [90, ['tirage-horizontal', 3, [10, 10], 59, LEGER, { 'rowing-machine': null }]],
    [120, ['hack-squat', 3, [10, 12], 90, perso([40, 8], [70, 4]), { presse: 160 }]],
    [
      90,
      ['curl-halteres', 3, [10, 12], 12, AUCUN, { 'curl-poulie-corde': 41 }, F],
      ['triceps-barre-v', 3, [10, 12], 64, AUCUN, { 'triceps-corde': 45 }, F],
    ],
    [
      60,
      ['elevations-halteres', 3, [12, 15], 10, AUCUN, { 'elevations-poulie': 12, 'elevations-machine': 59 }],
      ['face-pull', 3, [12, 15], null, AUCUN, { 'oiseau-halteres': null }, { consigne: 'Léger' }],
    ],
  ]),
  seance(5, 'vendredi', 'Jambes et dos', [
    [
      120,
      [
        'tractions-pronation',
        3,
        [8, 8],
        10,
        perso([0, 5]),
        { 'tirage-vertical': 60 },
        { consigne: 'Garder 2 reps en réserve' },
      ],
    ],
    [120, ['hack-squat', 3, [8, 8], 100, perso([40, 8], [70, 4], [90, 2]), { presse: 160 }]],
    [90, ['pompes-pieds-sureleves', 3, [17, 20], 0, AUCUN, { 'pompes-larges': 0 }]],
    [90, ['rowing-machine', 3, [10, 10], null, LEGER, { 'tirage-horizontal': 59 }]],
    [90, ['extension-45', 3, [10, 12], 0, AUCUN, { 'hip-thrust': null }]],
    [
      90,
      ['leg-extension', 2, [8, 10], 79, AUCUN, { 'fentes-halteres': 10 }, F],
      ['leg-curl', 2, [8, 10], 72, AUCUN, { 'extension-45': 0 }, F],
    ],
    [90, ['roulette-abdos', 3, [8, 12], 0, AUCUN, { 'jambes-tendues': 0 }]],
  ]),
]

export const POIDS_INITIAL = 82
