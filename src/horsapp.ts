import { useEffect, useRef } from 'react'
import { resteMs } from './repos'
import type { Repos } from './types'

/**
 * Le minuteur quand Muscu n'est plus à l'écran. Un téléphone endort les apps web et refuse les notifications
 * programmées sans serveur : soit on affiche l'heure de fin en partant, soit on passe par le lecteur audio.
 */
export type HorsApp = 'rien' | 'notification' | 'lecteur'

export interface Contenu {
  titre: string
  detail: string
}

/** « 18:42:30 », l'heure de fin : elle reste juste même quand l'app dort. */
export const heure = (t: number) => new Date(t).toLocaleTimeString('fr-FR')

// --- Notification ---

export const notificationsPossibles = () => 'Notification' in window && 'serviceWorker' in navigator

/** À appeler pendant un appui : le téléphone pose la question. */
export const demanderNotifications = async () =>
  notificationsPossibles() && (await Notification.requestPermission()) === 'granted'

const TAG = 'minuteur'

export async function notifier(c: Contenu, sonore: boolean) {
  if (!notificationsPossibles() || Notification.permission !== 'granted') return
  const app = await navigator.serviceWorker.ready
  // Une seule notification à la fois : la nouvelle remplace la précédente.
  const options = { body: c.detail, tag: TAG, icon: 'icone-192.png', silent: !sonore, renotify: sonore }
  await app.showNotification(c.titre, options).catch(() => {})
}

async function effacer() {
  const app = await navigator.serviceWorker?.ready
  for (const n of (await app?.getNotifications({ tag: TAG })) ?? []) n.close()
}

/** Affiche `contenu` en quittant l'app, et le retire au retour. */
export function useNotification(actif: boolean, contenu: Contenu | null) {
  const courant = useRef(contenu)
  courant.current = contenu
  useEffect(() => {
    if (!actif || !notificationsPossibles()) return
    const changer = () => {
      if (document.visibilityState === 'visible') effacer()
      else if (courant.current) notifier(courant.current, false)
    }
    changer()
    document.addEventListener('visibilitychange', changer)
    return () => document.removeEventListener('visibilitychange', changer)
  }, [actif])
}

// --- Lecteur de l'écran verrouillé ---

const ECHANTILLONS = 8000

/** Un morceau de la longueur du repos : du silence, trois bips, puis la sonnerie. WAV mono 8 bits. */
export function piste(secondes: number): Uint8Array<ArrayBuffer> {
  const taille = Math.round((secondes + 1) * ECHANTILLONS)
  const octets = new Uint8Array(44 + taille)
  const vue = new DataView(octets.buffer)
  const texte = (a: number, t: string) => [...t].forEach((c, i) => vue.setUint8(a + i, c.charCodeAt(0)))
  texte(0, 'RIFF')
  vue.setUint32(4, 36 + taille, true)
  texte(8, 'WAVEfmt ')
  vue.setUint32(16, 16, true)
  vue.setUint16(20, 1, true)
  vue.setUint16(22, 1, true)
  vue.setUint32(24, ECHANTILLONS, true)
  vue.setUint32(28, ECHANTILLONS, true)
  vue.setUint16(32, 1, true)
  vue.setUint16(34, 8, true)
  texte(36, 'data')
  vue.setUint32(40, taille, true)
  octets.fill(128, 44)
  const note = (debut: number, duree: number, frequence: number) => {
    if (debut < 0) return
    for (let i = 0; i < duree * ECHANTILLONS; i++)
      octets[44 + Math.round(debut * ECHANTILLONS) + i] = 128 + 75 * Math.sin((2 * Math.PI * frequence * i) / ECHANTILLONS)
  }
  for (const avant of [3, 2, 1]) note(secondes - avant, 0.12, 880)
  note(secondes, 0.18, 1175)
  note(secondes + 0.22, 0.6, 1568)
  return octets
}

let lecteur: HTMLAudioElement | undefined
let adresse = ''

/** Vrai quand le morceau joue déjà les bips et la sonnerie : l'app ne les double pas. */
export const lecteurJoue = () => !!lecteur && !lecteur.paused

const session = (type: 'playback' | 'ambient') => {
  const s = (navigator as { audioSession?: { type: string } }).audioSession
  if (s) s.type = type
}

function arreter() {
  if (!lecteur?.src) return
  lecteur.pause()
  lecteur.removeAttribute('src')
  lecteur.load()
  URL.revokeObjectURL(adresse)
  if (navigator.mediaSession) navigator.mediaSession.metadata = null
  // Rend la main à la musique du téléphone.
  session('ambient')
}

/** Le repos comme un morceau : temps qui défile sur l'écran verrouillé, pause, et sonnerie à la fin. */
export function useLecteur(actif: boolean, repos: Repos | null, contenu: Contenu, pause: () => void) {
  const basculer = useRef(pause)
  basculer.current = pause
  const { fin, pause: enPause } = repos ?? {}
  useEffect(() => {
    const reste = actif && repos ? resteMs(repos, Date.now()) / 1000 : 0
    if (reste <= 0) return arreter()
    if (enPause !== null) return lecteur?.pause()
    lecteur ??= new Audio()
    lecteur.onended = arreter
    session('playback')
    URL.revokeObjectURL(adresse)
    adresse = URL.createObjectURL(new Blob([piste(reste)], { type: 'audio/wav' }))
    lecteur.src = adresse
    // Refusé sans appui préalable, par exemple juste après un rechargement : l'app sonne alors elle-même.
    lecteur.play().catch(() => {})
  }, [actif, fin, enPause])
  useEffect(() => {
    const media = navigator.mediaSession
    if (!actif || !fin || !media) return
    media.metadata = new MediaMetadata({
      title: contenu.titre,
      artist: contenu.detail,
      artwork: [{ src: 'icone-512.png', sizes: '512x512', type: 'image/png' }],
    })
    const commande = () => basculer.current()
    media.setActionHandler('play', commande)
    media.setActionHandler('pause', commande)
    return () => {
      media.setActionHandler('play', null)
      media.setActionHandler('pause', null)
    }
  }, [actif, fin, enPause, contenu.titre, contenu.detail])
}
