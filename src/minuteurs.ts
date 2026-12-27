import type { Minuteur, Reglage } from './types'

/** Le temps de poser le téléphone et de se placer, avant l'EMOM, les intervalles et l'AMRAP. */
export const PREPARATION = 10_000

export interface Etat {
  phase: 'preparation' | 'travail' | 'repos' | 'fini'
  tour: number
  tours: number
  /** Temps restant dans la phase. Pour le chronomètre : temps écoulé. Une fois fini : zéro puis négatif. */
  ms: number
}

/** Travail, repos entre deux tours, nombre de tours. */
function decoupage(r: Exclude<Reglage, { type: 'chrono' }>): [travail: number, repos: number, tours: number] {
  if (r.type === 'emom') return [r.intervalle, 0, r.tours]
  if (r.type === 'intervalles') return [r.travail, r.repos, r.tours]
  return [r.duree, 0, 1]
}

/** Durée totale en secondes, sans la préparation. Le dernier repos des intervalles ne sert à rien : il est retiré. */
export function dureeTotale(r: Exclude<Reglage, { type: 'chrono' }>): number {
  const [travail, repos, tours] = decoupage(r)
  return (travail + repos) * tours - repos
}

export const demarrerMinuteur = (reglage: Reglage, maintenant: number): Minuteur => ({
  reglage,
  debut: maintenant,
  pause: null,
  tours: 0,
  ajout: 0,
})

/** Tout se déduit de l'heure de départ : changer d'app ou recharger la page ne fausse rien. */
export function etat(m: Minuteur, maintenant: number): Etat {
  const r = m.reglage
  let t = (m.pause ?? maintenant) - m.debut
  if (r.type === 'chrono') return { phase: 'travail', tour: 1, tours: 1, ms: t }
  if (r.type === 'repos') {
    const ms = r.duree * 1000 + m.ajout - t
    return { phase: ms > 0 ? 'repos' : 'fini', tour: 1, tours: 1, ms }
  }
  const [travail, repos, tours] = decoupage(r).map((x, i) => (i < 2 ? x * 1000 : x))
  if (t < PREPARATION) return { phase: 'preparation', tour: 1, tours, ms: PREPARATION - t }
  t -= PREPARATION
  const total = dureeTotale(r) * 1000
  if (t >= total) return { phase: 'fini', tour: tours, tours, ms: total - t }
  const tour = Math.floor(t / (travail + repos)) + 1
  const dans = t % (travail + repos)
  return dans < travail
    ? { phase: 'travail', tour, tours, ms: travail - dans }
    : { phase: 'repos', tour, tours, ms: travail + repos - dans }
}

/** Instant sur lequel tombent les secondes affichées, pour rafraîchir pile au changement. */
export const calage = (m: Minuteur) => m.debut + m.ajout

export const basculerMinuteur = (m: Minuteur, maintenant: number): Minuteur =>
  m.pause === null ? { ...m, pause: maintenant } : { ...m, debut: m.debut + maintenant - m.pause, pause: null }

/** +15 s ou -15 s sur un repos. Une fois fini, ajouter du temps repart de maintenant. */
export function ajusterRepos(m: Minuteur, secondes: number, maintenant: number): Minuteur {
  const { ms } = etat(m, maintenant)
  return { ...m, ajout: m.ajout + Math.max(0, Math.max(0, ms) + secondes * 1000) - ms }
}
