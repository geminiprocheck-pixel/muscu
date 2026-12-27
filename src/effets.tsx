import { type ReactNode, useEffect, useState } from 'react'
import { Icone } from './composants'

const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Un nombre qui roule vers le haut quand il monte, vers le bas quand il baisse. */
export function Roule({ valeur, children }: { valeur: number; children: ReactNode }) {
  const [vu, setVu] = useState({ valeur, sens: '' })
  if (vu.valeur !== valeur) setVu({ valeur, sens: valeur > vu.valeur ? 'monte' : 'baisse' })
  return (
    <span key={valeur} className={`roule ${vu.sens}`}>
      {children}
    </span>
  )
}

/** Un total qui se compte sous les yeux. Affiche tout de suite la valeur si le téléphone réduit les animations. */
export function Compte({ valeur, dire }: { valeur: number; dire: (n: number) => string }) {
  const [n, setN] = useState(calme() ? valeur : 0)
  useEffect(() => {
    if (calme()) return setN(valeur)
    const debut = performance.now()
    let id = requestAnimationFrame(function pas(t) {
      const x = Math.min(1, Math.max(0, (t - debut) / 1100))
      setN(valeur * (1 - (1 - x) ** 4))
      if (x < 1) id = requestAnimationFrame(pas)
    })
    return () => cancelAnimationFrame(id)
  }, [valeur])
  return <>{dire(n)}</>
}

/** Gerbe d'éclats qui part du centre. Purement décorative : jamais seule à porter l'information. */
export function Eclats() {
  return (
    <span className="eclats" aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => (
        <i key={i} style={{ rotate: `${i * 20 + (i % 3) * 5}deg`, ['--loin' as string]: `${90 + (i % 4) * 26}px` }} />
      ))}
    </span>
  )
}

/** Record battu : fêté par-dessus l'écran, sans bloquer le moindre appui. */
export function Exploit({ titre, detail, fermer }: { titre: string; detail: string; fermer: () => void }) {
  return (
    <div className="exploit" role="status" onAnimationEnd={(e) => e.target === e.currentTarget && fermer()}>
      <Eclats />
      <Icone nom="trophee" />
      <p>
        <b>{titre}</b>
        {detail}
      </p>
    </div>
  )
}

/** Anneau de progression, de 0 à 1. */
export function Anneau({ part, children }: { part: number; children: ReactNode }) {
  return (
    <span className={part >= 1 ? 'anneau plein' : 'anneau'}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="27" />
        <circle className="part" cx="32" cy="32" r="27" pathLength="1" style={{ strokeDashoffset: 1 - Math.min(1, part) }} />
      </svg>
      {children}
    </span>
  )
}
