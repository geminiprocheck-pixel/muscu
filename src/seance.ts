import { degressifHabituel, degressive, echauffement, protocoleAlternative, repsEnPlus, suivre } from './calculs'
import { lancer } from './repos'
import { meilleurDe } from './suivi'
import type { Bloc, Derniere, Exercice, ExerciceSeance, Meilleur, Modele, Prevu, Seance, SeanceEnCours, Serie, TypeCharge } from './types'

/** Désigne une série : `id` est l'emplacement du programme (« lundi-6a »). */
export interface Cible {
  id: string
  serie: number
  chauffe: boolean
}

type BlocSeance = Bloc<ExerciceSeance>

// --- Départ ---

/** Nombre de jours avant la prochaine séance de ce modèle : 0 aujourd'hui, 7 si celle du jour est déjà faite. */
export function joursAvant(m: Modele, passees: Seance[], maintenant: number): number {
  if (!m.jour) return 8 // sans jour fixe : après toutes les autres
  const date = (ms: number) => new Date(ms).toDateString()
  const jours = (m.jour - (new Date(maintenant).getDay() || 7) + 7) % 7
  const faite = passees.some((s) => s.modele === m.id && date(s.debut) === date(maintenant))
  return jours === 0 && faite ? 7 : jours
}

/** `historique` va de la séance la plus récente à la plus ancienne. */
export function derniereFois(historique: Seance[], emplacement: string, exercice: string): Derniere | null {
  let ailleurs: Derniere | null = null
  for (const s of historique) {
    if (s.legere) continue
    for (const e of s.blocs.flatMap((b) => b.exercices)) {
      const series = e.series.filter((x) => x.faite && x.exercice === exercice)
      if (!series.length) continue
      const derniere: Derniere = {
        le: s.debut,
        seance: s.nom,
        memeEmplacement: e.prevu.id === emplacement,
        complete: series.length === e.series.length,
        series: series.map(({ charge, reps }) => ({ charge: charge ?? 0, reps })),
      }
      if (derniere.memeEmplacement) return derniere
      ailleurs ??= derniere
    }
  }
  return ailleurs
}

/** Date de la douleur signalée la dernière fois que cet exercice a été tenté, sinon null. */
export function douleurRecente(historique: Seance[], exercice: string): number | null {
  const derniere = historique.find(
    (s) =>
      s.douleurs?.includes(exercice) ||
      s.blocs.some((b) => b.exercices.some((e) => e.series.some((x) => x.faite && x.exercice === exercice))),
  )
  return derniere?.douleurs?.includes(exercice) ? derniere.debut : null
}

export function demarrer(
  modele: Modele,
  exercices: Exercice[],
  historique: Seance[],
  poids: number,
  maintenant: number,
  legere = false,
): SeanceEnCours {
  if (legere) modele = alleger(modele)
  const utiles = new Set(
    modele.blocs.flatMap((b) => b.exercices.flatMap((p) => [p.exercice, ...p.alternatives.map((a) => a.exercice)])),
  )
  const catalogue = Object.fromEntries(exercices.filter((e) => utiles.has(e.id)).map((e) => [e.id, e]))
  return {
    id: crypto.randomUUID(),
    modele: modele.id,
    nom: modele.nom,
    debut: maintenant,
    fin: 0,
    poids,
    catalogue,
    legere,
    blocs: modele.blocs.map((b) => ({
      ...b,
      exercices: b.exercices.map((prevu) => {
        const dernieres: Record<string, Derniere> = {}
        const rappels: Record<string, number> = {}
        const meilleurs: Record<string, Meilleur> = {}
        for (const id of [prevu.exercice, ...prevu.alternatives.map((a) => a.exercice)]) {
          const d = derniereFois(historique, prevu.id, id)
          if (d) dernieres[id] = d
          const douleur = douleurRecente(historique, id)
          if (douleur) rappels[id] = douleur
          const m = meilleurDe(historique, id)
          if (m) meilleurs[id] = m
        }
        const vide: ExerciceSeance = {
          prevu,
          exercice: prevu.exercice,
          dernieres,
          chauffe: [],
          chauffeMasquee: false,
          series: [],
          retire: false,
          rappels,
          meilleurs,
        }
        return choisir(vide, prevu.exercice, { catalogue, legere, poids })
      }),
    })),
    bloc: modele.blocs[0].id,
    repos: null,
  }
}

/** Moitié moins de séries au total, au moins une par exercice : 4, 3, 3, 3 devient 2, 2, 1, 2. */
function alleger(m: Modele): Modele {
  let prevues = 0
  let gardees = 0
  const moitie = (p: Prevu): Prevu => {
    prevues += p.series
    const series = Math.max(1, Math.round(prevues / 2) - gardees)
    gardees += series
    return { ...p, series }
  }
  return { ...m, blocs: m.blocs.map((b) => ({ ...b, exercices: b.exercices.map(moitie) })) }
}

/** Ce que chaque série perd sur la première, en %. */
export const perte = (p: Prevu, type: TypeCharge) => p.degressif ?? degressifHabituel(type)

/**
 * Charge supérieure à proposer, sans douleur, quand le haut de la fourchette est atteint : sur la série lourde
 * en dégressif, sur toutes les séries à charge constante.
 */
function progression(e: ExerciceSeance, exercice: Exercice): number | undefined {
  const derniere = e.dernieres[exercice.id]
  if (!derniere?.memeEmplacement || !derniere.complete || e.rappels?.[exercice.id]) return
  const jugees = perte(e.prevu, exercice.type) ? derniere.series.slice(0, 1) : derniere.series
  if (jugees.some((s) => s.reps < e.prevu.reps[1])) return
  const charges = derniere.series.map((s) => s.charge)
  const max = Math.max(...charges)
  // Aux exercices au poids du corps sans lest, il n'y a pas de charge à augmenter.
  if (exercice.type === 'corps' && !max) return
  return perte(e.prevu, exercice.type) || charges.every((c) => c === max) ? max + exercice.palier : max
}

/** Pré-remplit les séries restantes pour cet exercice. Les séries déjà faites restent à l'exercice d'origine. */
function choisir(
  e: ExerciceSeance,
  id: string,
  { catalogue, legere, poids }: Pick<Seance, 'catalogue' | 'legere' | 'poids'>,
): ExerciceSeance {
  const { prevu } = e
  const derniere = e.dernieres[id]
  const plan = id === prevu.exercice ? prevu : prevu.alternatives.find((a) => a.exercice === id)
  // Une charge changée dans le programme depuis la dernière séance passe devant.
  const reprendre = derniere?.memeEmplacement && (plan?.chargeLe ?? 0) <= (derniere.le ?? Infinity)
  const faites = e.series.filter((s) => s.faite).length
  let rang = 0
  const series = Array.from({ length: prevu.series }, (_, i): Serie => {
    if (e.series[i]?.faite) return e.series[i]
    const avant = reprendre ? derniere.series[Math.min(rang++, derniere.series.length - 1)] : null
    return {
      exercice: id,
      charge: avant?.charge ?? plan?.charge ?? derniere?.series[0].charge ?? null,
      // Première fois : le bas de la fourchette, pour ne pas inventer une progression.
      reps: avant?.reps ?? prevu.reps[0],
      faite: 0,
    }
  })
  // Charges identiques : on part lourd puis on décharge, avec plus de reps. Des charges déjà variées
  // la dernière fois sont les tiennes, elles restent telles quelles.
  const restantes = series.filter((x) => !x.faite)
  const [premiere] = restantes
  const pourcent = perte(prevu, catalogue[id].type)
  if (pourcent && premiere?.charge && restantes.every((x) => x.charge === premiere.charge)) {
    const { charge, reps } = premiere
    restantes.forEach((x, i) => {
      x.charge = degressive(charge, i, pourcent, catalogue[id], poids)
      if (x.charge !== charge) x.reps = reps + repsEnPlus(i, pourcent)
    })
  }
  const proposition = reprendre && !faites && !legere ? progression(e, catalogue[id]) : undefined
  const suite = { ...e, exercice: id, series, chauffe: [], proposition }
  return faites ? suite : avecChauffe(suite, catalogue)
}

/** Recalcule l'échauffement sur la première vraie série, sans toucher à ce qui est déjà coché. */
function avecChauffe(e: ExerciceSeance, catalogue: Seance['catalogue']): ExerciceSeance {
  const p = e.prevu.echauffement
  const protocole = e.exercice === e.prevu.exercice ? p : protocoleAlternative(p)
  const chauffe = echauffement(protocole, e.series[0].charge, catalogue[e.exercice].palier)
  return { ...e, chauffe: chauffe.map((s, i) => (e.chauffe[i]?.faite ? e.chauffe[i] : { ...s, faite: false })) }
}

// --- Où j'en suis ---

const aFaire = (e: ExerciceSeance) => !e.retire && e.series.some((s) => !s.faite)
export const commence = (e: ExerciceSeance) => e.series.some((s) => s.faite)
export const blocFini = (b: BlocSeance) => !b.exercices.some(aFaire)
export const blocAffiche = (s: SeanceEnCours) => s.blocs.find((b) => b.id === s.bloc)!

/** La prochaine série d'un seul exercice, pour commencer un superset par celui qu'on veut. */
export const etapeDe = (b: BlocSeance, id: string) =>
  etape({ ...b, exercices: b.exercices.filter((e) => e.prevu.id === id) })

/** La prochaine série du bloc : l'échauffement d'abord, puis A1, B1, A2, B2… */
export function etape(b: BlocSeance): Cible | null {
  const actifs = b.exercices.filter(aFaire)
  for (const e of actifs) {
    if (e.chauffeMasquee || commence(e)) continue
    const i = e.chauffe.findIndex((s) => !s.faite)
    if (i >= 0) return { id: e.prevu.id, serie: i, chauffe: true }
  }
  const tours = Math.max(0, ...actifs.map((e) => e.series.length))
  for (let t = 0; t < tours; t++) {
    for (const e of actifs) {
      if (e.series[t] && !e.series[t].faite) return { id: e.prevu.id, serie: t, chauffe: false }
    }
  }
  return null
}

/** Le premier bloc à faire en partant de celui-ci (inclus), puis en revenant au début. Null si tout est fait. */
export function prochainBloc(s: SeanceEnCours, depuis: string): string | null {
  const i = s.blocs.findIndex((b) => b.id === depuis)
  return [...s.blocs.slice(i), ...s.blocs.slice(0, i)].find((b) => !blocFini(b))?.id ?? null
}

export const toutFini = (s: Seance) => s.blocs.every(blocFini)
export const presse = (s: Seance) => s.blocs.some((b) => b.exercices.some((e) => e.retire))

// --- Actions ---

function majExercice(s: SeanceEnCours, id: string, f: (e: ExerciceSeance) => ExerciceSeance): SeanceEnCours {
  return {
    ...s,
    blocs: s.blocs.map((b) =>
      b.exercices.some((e) => e.prevu.id === id)
        ? { ...b, exercices: b.exercices.map((e) => (e.prevu.id === id ? f(e) : e)) }
        : b,
    ),
  }
}

export const blocDe = (s: SeanceEnCours, id: string) => s.blocs.find((b) => b.exercices.some((e) => e.prevu.id === id))!

const marquer = (s: SeanceEnCours, c: Cible, heure: number) =>
  majExercice(s, c.id, (e) =>
    c.chauffe
      ? { ...e, chauffe: e.chauffe.map((x, i) => (i === c.serie ? { ...x, faite: heure > 0 } : x)) }
      : { ...e, series: e.series.map((x, i) => (i === c.serie ? { ...x, faite: heure } : x)) },
  )

/** Valide une série. Le repos part à la fin du tour, et le bloc suivant s'affiche quand celui-ci est fini. */
export function valider(s: SeanceEnCours, c: Cible, maintenant: number): SeanceEnCours {
  const n = marquer(s, c, maintenant)
  if (c.chauffe) return n
  const bloc = blocDe(n, c.id)
  const tourFini = bloc.exercices.every((e) => e.retire || !e.series[c.serie] || e.series[c.serie].faite)
  const suite = prochainBloc(n, bloc.id)
  return {
    ...n,
    bloc: suite ?? bloc.id,
    repos: tourFini && suite && bloc.repos ? lancer(bloc.repos, maintenant) : null,
  }
}

/** La dernière série validée, pour la corriger même quand l'écran est passé à l'exercice suivant. */
export function derniereValidee(s: Seance): (Cible & { faite: number }) | null {
  const faites = s.blocs.flatMap((b) =>
    b.exercices.flatMap((e) => e.series.map((x, i) => ({ id: e.prevu.id, serie: i, chauffe: false, faite: x.faite }))),
  )
  const derniere = faites.reduce((a, b) => (b.faite > a.faite ? b : a))
  return derniere.faite ? derniere : null
}

/** Annule une validation. Si c'était la dernière série faite, le repos qu'elle avait lancé s'arrête aussi. */
export function devalider(s: SeanceEnCours, c: Cible): SeanceEnCours {
  const n = marquer(s, c, 0)
  if (c.chauffe) return n
  const derniere = derniereValidee(s)
  const etaitLaDerniere = derniere?.id === c.id && derniere.serie === c.serie
  return { ...n, bloc: blocDe(s, c.id).id, repos: etaitLaDerniere ? null : s.repos }
}

/**
 * Change une série. En dégressif, les séries restantes suivent avec le même écart. À charge constante, seules
 * suivent celles qui avaient la même charge.
 * Les reps ne suivent que la première fois : ensuite, chaque série montre les siennes de la dernière séance.
 */
export function regler(s: SeanceEnCours, c: Cible, valeurs: { charge?: number; reps?: number }): SeanceEnCours {
  return majExercice(s, c.id, (e) => {
    const avant = e.series[c.serie]
    const premiereFois = !e.dernieres[avant.exercice]?.memeEmplacement
    const exercice = s.catalogue[avant.exercice]
    const suivante = (x: Serie, rang: number) => {
      if (valeurs.charge === undefined) return x.charge
      const pourcent = perte(e.prevu, exercice.type)
      // La charge n'était pas encore connue : on la décline sur toutes les séries.
      if (!avant.charge || x.charge === null) return degressive(valeurs.charge, rang, pourcent, exercice, s.poids)
      if (x.charge === degressive(avant.charge, rang, pourcent, exercice, s.poids))
        return degressive(valeurs.charge, rang, pourcent, exercice, s.poids)
      return !pourcent || x.charge > avant.charge ? x.charge : suivre(x.charge, avant.charge, valeurs.charge, exercice, s.poids)
    }
    const series = e.series.map((x, i) => {
      if (i === c.serie) return { ...x, ...valeurs }
      if (i < c.serie || x.faite || x.exercice !== avant.exercice) return x
      return {
        ...x,
        charge: suivante(x, i - c.serie),
        reps:
          premiereFois && valeurs.reps
            ? Math.max(1, x.reps + valeurs.reps - avant.reps)
            : x.charge === null && valeurs.charge
              ? x.reps + repsEnPlus(i - c.serie, perte(e.prevu, exercice.type))
              : x.reps,
      }
    })
    const n = { ...e, series }
    return commence(e) || series[0].charge === e.series[0].charge ? n : avecChauffe(n, s.catalogue)
  })
}

/** Machine prise : passe à une alternative, ou revient à l'exercice prévu. */
export const remplacer = (s: SeanceEnCours, id: string, exercice: string) =>
  majExercice(s, id, (e) => choisir(e, exercice, s))

/** Machine prise : n'importe quel exercice du catalogue, même absent des alternatives prévues. */
export function remplacerPar(s: SeanceEnCours, id: string, exercice: Exercice, historique: Seance[]): SeanceEnCours {
  const derniere = derniereFois(historique, id, exercice.id)
  const douleur = douleurRecente(historique, exercice.id)
  const m = meilleurDe(historique, exercice.id)
  const n = majExercice({ ...s, catalogue: { ...s.catalogue, [exercice.id]: exercice } }, id, (e) => ({
    ...e,
    dernieres: derniere ? { ...e.dernieres, [exercice.id]: derniere } : e.dernieres,
    rappels: douleur ? { ...e.rappels, [exercice.id]: douleur } : e.rappels,
    meilleurs: m ? { ...e.meilleurs, [exercice.id]: m } : e.meilleurs,
  }))
  return remplacer(n, id, exercice.id)
}

/** Machine prise dans un superset : cet exercice passe après, l'autre continue seul avec son repos. */
export function separer(s: SeanceEnCours, id: string, maintenant: number): SeanceEnCours {
  const bloc = blocDe(s, id)
  const seul: BlocSeance = {
    id: `${bloc.id}+${id}`,
    repos: bloc.repos,
    exercices: bloc.exercices.filter((e) => e.prevu.id === id),
    separeDe: { bloc: bloc.id, rang: bloc.exercices.findIndex((e) => e.prevu.id === id) },
  }
  const reste = { ...bloc, exercices: bloc.exercices.filter((e) => e.prevu.id !== id) }
  const blocs = s.blocs.toSpliced(s.blocs.indexOf(bloc), 1, reste, seul)
  // L'autre exercice vient peut-être de finir sa série en attendant celui-ci : son repos court depuis ce moment.
  const derniere = derniereValidee(s)
  const fin = (derniere?.faite ?? 0) + bloc.repos * 1000
  const attendu = reste.exercices.some((e) => e.prevu.id === derniere?.id) && !blocFini(reste) && fin > maintenant
  const n = { ...s, blocs, repos: s.repos ?? (attendu ? { fin, duree: bloc.repos * 1000, pause: null } : null) }
  return { ...n, bloc: prochainBloc(n, bloc.id) ?? bloc.id }
}

/** Le superset d'origine, s'il reste des séries à y faire. */
export const supersetOrigine = (s: SeanceEnCours, id: string) =>
  s.blocs.find((b) => b.id === blocDe(s, id).separeDe?.bloc && !blocFini(b))

/** La machine s'est libérée : l'exercice retrouve son superset. */
export function reunir(s: SeanceEnCours, id: string): SeanceEnCours {
  const seul = blocDe(s, id)
  const origine = supersetOrigine(s, id)
  if (!origine) return s
  const exercices = origine.exercices.toSpliced(seul.separeDe!.rang, 0, ...seul.exercices)
  return {
    ...s,
    blocs: s.blocs.filter((b) => b !== seul).map((b) => (b === origine ? { ...b, exercices } : b)),
    bloc: origine.id,
  }
}

/** Répond à la proposition. Accepter part de la nouvelle charge et repart du bas de la fourchette. */
export const repondreProgression = (s: SeanceEnCours, id: string, oui: boolean) =>
  majExercice(s, id, (e) => {
    const { proposition, ...reste } = e
    if (!oui || proposition === undefined) return reste
    const exercice = s.catalogue[e.exercice]
    const pourcent = perte(e.prevu, exercice.type)
    const series = e.series.map((x, i) => {
      if (x.faite) return x
      const charge = degressive(proposition, i, pourcent, exercice, s.poids)
      return { ...x, charge, reps: e.prevu.reps[0] + (charge === proposition ? 0 : repsEnPlus(i, pourcent)) }
    })
    return avecChauffe({ ...reste, series }, s.catalogue)
  })

/** Machine prise : fait d'abord le bloc suivant. Sans effet s'il ne reste que celui-ci. */
export function reporter(s: SeanceEnCours): SeanceEnCours {
  const i = s.blocs.findIndex((b) => b.id === s.bloc)
  const apres = s.blocs.findIndex((b, j) => j > i && !blocFini(b))
  if (apres < 0) return { ...s, bloc: s.blocs.find((b, j) => j < i && !blocFini(b))?.id ?? s.bloc }
  const blocs = s.blocs.toSpliced(i, 1).toSpliced(apres, 0, s.blocs[i])
  return { ...s, blocs, bloc: s.blocs[apres].id }
}

/** Je suis pressé : retire les exercices facultatifs, ou les remet. Ce qui est déjà fait reste compté. */
export function presser(s: SeanceEnCours, oui: boolean): SeanceEnCours {
  const n = {
    ...s,
    blocs: s.blocs.map((b) => ({
      ...b,
      exercices: b.exercices.map((e) =>
        e.prevu.facultatif ? { ...e, retire: oui && e.series.some((x) => !x.faite) } : e,
      ),
    })),
  }
  return { ...n, bloc: prochainBloc(n, s.bloc) ?? s.bloc }
}

export const noterSerie = (s: SeanceEnCours, c: Cible, note: string) =>
  majExercice(s, c.id, (e) => ({ ...e, series: e.series.map((x, i) => (i === c.serie ? { ...x, note } : x)) }))

/** Signale une douleur sur un exercice, ou l'annule. */
export function basculerDouleur(s: SeanceEnCours, exercice: string): SeanceEnCours {
  const avant = s.douleurs ?? []
  return {
    ...s,
    douleurs: avant.includes(exercice) ? avant.filter((x) => x !== exercice) : [...avant, exercice],
  }
}

export const masquerChauffe = (s: SeanceEnCours, id: string, oui: boolean) =>
  majExercice(s, id, (e) => ({ ...e, chauffeMasquee: oui }))

/** La fin est l'heure de la dernière série : oublier de clôturer ne fausse pas la durée. */
export function terminer(s: SeanceEnCours, maintenant: number): Seance {
  const { bloc: _bloc, repos: _repos, ...seance } = s
  return { ...seance, fin: derniereValidee(s)?.faite ?? maintenant }
}

// --- Durée ---

/** Durée visée et durée maximale d'une séance, en ms. */
export const OBJECTIF = 70 * 60_000
export const MAXIMUM = 80 * 60_000

// shortcut: rythme moyen fixe, à caler sur les vraies séances quand il y en aura assez
const REP = 3
const MISE_EN_PLACE = 10
const CHAUFFE = 50
const CHANGEMENT = 75

/** Estimation en secondes, sans compter le repos qui tourne déjà. */
export function dureeRestante(s: Seance): number {
  let total = 0
  let dernierRepos = 0
  for (const b of s.blocs) {
    const actifs = b.exercices.filter(aFaire)
    if (!actifs.length) continue
    if (!b.exercices.some(commence)) total += CHANGEMENT
    for (const e of actifs) {
      if (!e.chauffeMasquee && !commence(e)) total += e.chauffe.filter((x) => !x.faite).length * CHAUFFE
      for (const x of e.series) if (!x.faite) total += x.reps * REP + MISE_EN_PLACE
    }
    total += Math.max(...actifs.map((e) => e.series.filter((x) => !x.faite).length)) * b.repos
    dernierRepos = b.repos
  }
  return total - dernierRepos
}
