import { useEffect, useRef, useState } from 'react'

// --- Son et vibration ---

let audio: AudioContext | undefined

/** Referme le son, pour être sûr de ne jamais gêner la musique d'une autre app. */
export function couperSon() {
  audio?.close().catch(() => {})
  audio = undefined
}

/** Les téléphones bloquent le son avant le premier appui, et parfois de nouveau au retour dans l'app. */
export function debloquerSon() {
  if (!audio) {
    // Ne pas couper la musique : l'app se mélange aux autres sons (Safari uniquement).
    const session = (navigator as { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'ambient'
    audio = new AudioContext()
  }
  if (audio.state !== 'running') audio.resume().catch(() => {})
}

function note(frequence: number, duree: number, dans = 0) {
  // Sans ce test, un bip resté bloqué partirait au prochain appui, bien après le repos.
  if (audio?.state !== 'running') return
  const debut = audio.currentTime + dans
  const oscillateur = audio.createOscillator()
  const volume = audio.createGain()
  oscillateur.type = 'square'
  oscillateur.frequency.value = frequence
  volume.gain.setValueAtTime(0, debut)
  volume.gain.linearRampToValueAtTime(0.5, debut + 0.01)
  volume.gain.setValueAtTime(0.5, debut + duree - 0.03)
  volume.gain.linearRampToValueAtTime(0, debut + duree)
  oscillateur.connect(volume).connect(audio.destination)
  oscillateur.start(debut)
  oscillateur.stop(debut + duree)
}

export const bip = () => note(880, 0.12)

/** Changement de phase d'un minuteur : aigu pour travailler, grave pour se reposer. */
export const sonnerPhase = (travail: boolean) => note(travail ? 1320 : 590, 0.45)

export function sonnerFin() {
  note(1175, 0.18)
  note(1568, 0.6, 0.22)
  navigator.vibrate?.([400, 150, 400, 150, 800])
}

let interrupteur: HTMLLabelElement | undefined

/**
 * Petite secousse sous le doigt. Safari n'a pas de vibration, mais certains iPhone en font une quand un
 * interrupteur natif bascule : on en bascule un, invisible. Sans effet ailleurs.
 */
export function toucher() {
  if (navigator.vibrate) return void navigator.vibrate(12)
  if (!interrupteur) {
    interrupteur = document.createElement('label')
    interrupteur.style.display = 'none'
    interrupteur.innerHTML = '<input type="checkbox" switch>'
    document.body.append(interrupteur)
  }
  interrupteur.click()
}

// --- Écran allumé ---

/** Garde l'écran allumé tant que `actif`. Rend vrai si le téléphone refuse. */
export function useEcranAllume(actif: boolean): boolean {
  const [refus, setRefus] = useState(false)
  useEffect(() => {
    if (!actif) return
    let verrou: WakeLockSentinel | undefined
    let attente = false
    let fini = false
    // Certains navigateurs n'acceptent la demande que pendant un appui : seul ce refus-là compte.
    const demander = async (pendantAppui: boolean) => {
      // Une demande à la fois : un second verrou ne serait jamais rendu.
      if (attente || document.visibilityState !== 'visible' || (verrou && !verrou.released)) return
      attente = true
      try {
        verrou = await navigator.wakeLock.request('screen')
        if (fini) await verrou.release()
        setRefus(false)
      } catch {
        if (pendantAppui && !fini) setRefus(true)
      } finally {
        attente = false
      }
    }
    const auRetour = () => demander(false)
    const auClic = () => demander(true)
    auRetour()
    document.addEventListener('visibilitychange', auRetour)
    document.addEventListener('click', auClic)
    return () => {
      fini = true
      document.removeEventListener('visibilitychange', auRetour)
      document.removeEventListener('click', auClic)
      verrou?.release().catch(() => {})
    }
  }, [actif])
  return actif && refus
}

// --- Installation ---

export const estInstallee = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export const estIPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent)

export const estFirefox = () => /Firefox/.test(navigator.userAgent)

type Invite = Event & { prompt: () => Promise<{ outcome: string }> }
let invite: Invite | null = null
// Chrome peut l'envoyer avant que React soit prêt : on l'attrape dès le chargement.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  invite = e as Invite
})

/** Le bouton d'installation de Chrome, null quand le navigateur n'en propose pas. */
export function useInvite() {
  const [presente, setPresente] = useState(invite !== null)
  const [faite, setFaite] = useState(false)
  useEffect(() => {
    const arrivee = () => setPresente(true)
    const installee = () => setFaite(true)
    window.addEventListener('beforeinstallprompt', arrivee)
    window.addEventListener('appinstalled', installee)
    return () => {
      window.removeEventListener('beforeinstallprompt', arrivee)
      window.removeEventListener('appinstalled', installee)
    }
  }, [])
  return { installer: presente ? () => invite?.prompt() : null, faite }
}

// --- Hors connexion et mises à jour ---

/** Installe l'app pour le hors-ligne. Rend vrai quand une nouvelle version est prête à servir. */
export function useNouvelleVersion(): boolean {
  const [prete, setPrete] = useState(false)
  useEffect(() => {
    const sw = navigator.serviceWorker
    if (!import.meta.env.PROD || !sw) return
    // À la toute première installation aussi le contrôleur change : ce n'est pas une mise à jour.
    const dejaInstallee = sw.controller !== null
    let app: ServiceWorkerRegistration | undefined
    sw.register('./sw.js').then(
      (r) => (app = r),
      () => {},
    )
    // Sur l'écran d'accueil, l'app reste ouverte des jours : on regarde à chaque retour.
    const verifier = () => {
      if (document.visibilityState === 'visible') app?.update().catch(() => {})
    }
    const changer = () => dejaInstallee && setPrete(true)
    document.addEventListener('visibilitychange', verifier)
    sw.addEventListener('controllerchange', changer)
    return () => {
      document.removeEventListener('visibilitychange', verifier)
      sw.removeEventListener('controllerchange', changer)
    }
  }, [])
  return prete
}

// --- Fichiers ---

/**
 * Propose un fichier : feuille de partage du téléphone (« Enregistrer dans Fichiers »), sinon téléchargement.
 * Rend faux si l'utilisateur a refermé le partage : rien n'a alors été enregistré.
 */
export async function donnerFichier(nom: string, contenu: string, type: string): Promise<boolean> {
  const fichier = new File([contenu], nom, { type })
  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier] })
      return true
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return false
    }
  }
  const lien = document.createElement('a')
  lien.href = URL.createObjectURL(fichier)
  lien.download = nom
  lien.click()
  setTimeout(() => URL.revokeObjectURL(lien.href), 60_000)
  return true
}

// --- Horloge ---

/** L'heure, rafraîchie chaque seconde. `cale` aligne les changements sur les secondes d'un compte à rebours. */
export function useMaintenant(cale: number): number {
  const [vu, setVu] = useState(() => ({ cale, heure: Date.now() }))
  const id = useRef(0)
  useEffect(() => {
    const tic = () => {
      clearTimeout(id.current)
      const t = Date.now()
      setVu({ cale, heure: t })
      id.current = window.setTimeout(tic, 1000 - ((((t - cale) % 1000) + 1000) % 1000))
    }
    tic()
    // Au retour dans l'app, l'heure juste s'affiche tout de suite.
    document.addEventListener('visibilitychange', tic)
    window.addEventListener('pageshow', tic)
    return () => {
      clearTimeout(id.current)
      document.removeEventListener('visibilitychange', tic)
      window.removeEventListener('pageshow', tic)
    }
  }, [cale])
  // Un minuteur vient de changer : l'heure du dernier tic afficherait une seconde de trop.
  return vu.cale === cale ? vu.heure : Date.now()
}
