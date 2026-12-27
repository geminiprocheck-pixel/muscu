import type { Repos } from './types'

/** Le temps restant se calcule toujours depuis l'heure de fin : changer d'app ou recharger la page ne le fausse pas. */
export const resteMs = (r: Repos, maintenant: number) => r.pause ?? r.fin - maintenant

export const lancer = (secondes: number, maintenant: number): Repos => ({
  fin: maintenant + secondes * 1000,
  duree: secondes * 1000,
  pause: null,
})

/** +15 s ou -15 s. Une fois le repos fini, ajouter du temps repart de maintenant. */
export function ajouter(r: Repos, secondes: number, maintenant: number): Repos {
  const reste = Math.max(0, Math.max(0, resteMs(r, maintenant)) + secondes * 1000)
  return { fin: maintenant + reste, duree: Math.max(r.duree ?? 0, reste), pause: r.pause === null ? null : reste }
}

export const basculerPause = (r: Repos, maintenant: number): Repos =>
  r.pause === null
    ? { ...r, pause: Math.max(0, r.fin - maintenant) }
    : { ...r, fin: maintenant + r.pause, pause: null }
