import { useEffect, useRef } from 'react'

/**
 * Le minuteur quand Muscu n'est plus à l'écran. Un téléphone endort les apps web et refuse les notifications
 * programmées sans serveur : on affiche l'heure de fin en partant. Pour un vrai décompte, voir ecrans/Horloge.tsx.
 */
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
