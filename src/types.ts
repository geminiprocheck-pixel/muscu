export type Muscle =
  | 'Dos'
  | 'Pectoraux'
  | 'Épaules'
  | 'Biceps'
  | 'Triceps'
  | 'Quadriceps'
  | 'Ischios'
  | 'Fessiers'
  | 'Mollets'
  | 'Abdos'

/** Ce que désigne le nombre de kilos affiché. */
export type TypeCharge =
  | 'lest' // tout le corps est soulevé, la charge est ce qu'on ajoute (tractions)
  | 'corps' // poids du corps, lest possible (pompes, abdos)
  | 'haltere' // par haltère, « /main »
  | 'machine' // charge totale

/** Un mouvement. Chaque alternative en est un aussi : elle garde donc son propre historique. */
export interface Exercice {
  id: string
  nom: string
  muscle: Muscle
  type: TypeCharge
  /** Plus petit écart de charge réel du matériel, en kg. */
  palier: number
  /** Note permanente : réglage de machine, prise… */
  note: string
}

export interface ChargeReps {
  charge: number
  reps: number
}

export type Protocole =
  | { type: 'lourd' | 'modere' | 'leger' | 'lest' | 'aucun' }
  | { type: 'perso'; series: ChargeReps[] }

/** Un emplacement du programme : tel exercice, tel jour. Son id relie les séances entre elles. */
export interface Prevu {
  id: string
  exercice: string
  series: number
  reps: [min: number, max: number]
  /** null = à définir à la première séance. */
  charge: number | null
  echauffement: Protocole
  facultatif: boolean
  consigne: string
  alternatives: { exercice: string; charge: number | null }[]
}

/** Un exercice seul, ou un superset s'il y en a plusieurs. Le repos vient à la fin du tour. */
export interface Bloc<E> {
  id: string
  /** En secondes. */
  repos: number
  exercices: E[]
}

/** Une séance du programme. */
export interface Modele {
  id: string
  nom: string
  /** 1 = lundi … 7 = dimanche. */
  jour: number
  ordre: number
  blocs: Bloc<Prevu>[]
}

export interface Serie {
  /** L'exercice réellement fait : il peut changer en cours de route si la machine est prise. */
  exercice: string
  charge: number | null
  reps: number
  /** Heure de validation, 0 si la série n'est pas faite. */
  faite: number
}

/** À part des vraies séries : l'échauffement ne peut entrer ni dans le volume, ni dans les records. */
export interface SerieChauffe extends ChargeReps {
  faite: boolean
}

export interface Derniere {
  seance: string
  /** Vrai si c'était au même emplacement du programme (même jour, même objectif). */
  memeEmplacement: boolean
  series: ChargeReps[]
}

export interface ExerciceSeance {
  /** Copie du programme au moment de la séance. */
  prevu: Prevu
  /** L'exercice choisi : celui prévu, ou une alternative. */
  exercice: string
  /** Dernière fois, pour l'exercice prévu et chacune de ses alternatives. */
  dernieres: Record<string, Derniere>
  chauffe: SerieChauffe[]
  chauffeMasquee: boolean
  series: Serie[]
  /** Retiré par « Je suis pressé ». */
  retire: boolean
}

/** Tout est copié au départ : modifier le programme ensuite n'altère jamais l'historique. */
export interface Seance {
  id: string
  modele: string
  nom: string
  debut: number
  /** Heure de la dernière série validée. 0 tant que la séance est en cours. */
  fin: number
  /** Poids de corps du moment, en kg. */
  poids: number
  catalogue: Record<string, Exercice>
  blocs: Bloc<ExerciceSeance>[]
}

export interface Repos {
  /** Heure de fin. Le temps restant se calcule toujours à partir d'elle. */
  fin: number
  /** Temps restant au moment de la pause, null si le repos tourne. */
  pause: number | null
}

export interface SeanceEnCours extends Seance {
  /** Id du bloc affiché. */
  bloc: string
  repos: Repos | null
}

/** Durées en secondes. */
export type Reglage =
  | { type: 'repos'; duree: number }
  | { type: 'chrono' }
  | { type: 'emom'; intervalle: number; tours: number; reps: number; exercice: string }
  | { type: 'intervalles'; travail: number; repos: number; tours: number }
  | { type: 'amrap'; duree: number }

/** Minuteur de l'onglet dédié, indépendant du repos de la séance. */
export interface Minuteur {
  reglage: Reglage
  /** Heure de départ. Une pause la décale d'autant : tout se calcule à partir d'elle. */
  debut: number
  /** Heure de la mise en pause, null si ça tourne. */
  pause: number | null
  /** Tours comptés à la main (AMRAP). */
  tours: number
  /** Temps ajouté ou retiré à la main, en ms (repos). */
  ajout: number
}

export interface Poids {
  /** AAAA-MM-JJ */
  date: string
  kg: number
}
