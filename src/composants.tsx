import { liveQuery } from 'dexie'
import { type ReactNode, useEffect, useRef, useState } from 'react'

const TRACES = {
  moins: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  coche: 'M5 12.5l4.5 4.5L19 7.5',
  retour: 'M15 5l-7 7 7 7',
  liste: 'M4 7h16M4 12h16M4 17h10',
  pause: 'M9 5v14M15 5v14',
  lecture: 'M8 5l11 7-11 7z',
  crayon: 'M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z',
  croix: 'M6 6l12 12M18 6L6 18',
  alerte: 'M12 4l9.5 16h-19zM12 10v4M12 17v.01',
  reglages: 'M4 8h8M18 8h2M4 16h2M12 16h8M15 5.5v5M9 13.5v5',
  partager: 'M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2',
  echange: 'M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7',
}

export function Icone({ nom }: { nom: keyof typeof TRACES }) {
  return (
    <svg className="icone" viewBox="0 0 24 24" aria-hidden="true">
      <path d={TRACES[nom]} />
    </svg>
  )
}

/** Panneau qui monte du bas. Le `<dialog>` natif gère le focus, Échap et le bouton retour d'Android. */
export function Feuille(props: { titre: string; fermer: () => void; children: ReactNode; haute?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current!.showModal()
    // Sinon le navigateur choisit « Fermer », et le clavier du téléphone ne s'ouvre pas.
    ref.current!.querySelector<HTMLElement>('input, textarea')?.focus()
  }, [])
  return (
    <dialog
      ref={ref}
      className={props.haute ? 'feuille haute' : 'feuille'}
      aria-label={props.titre}
      onClose={props.fermer}
      onClick={(e) => e.target === ref.current && props.fermer()}
    >
      <div className="feuille-corps">
        <header>
          <h2>{props.titre}</h2>
          <button className="carre" onClick={props.fermer} aria-label="Fermer">
            <Icone nom="croix" />
          </button>
        </header>
        {props.children}
      </div>
    </dialog>
  )
}

/** Saisie d'un nombre au clavier. Placée en haut : le clavier du téléphone ne la recouvre jamais. */
export function Saisie(props: {
  titre: string
  unite: string
  valeur: number | null
  entier?: boolean
  min: number
  valider: (n: number) => void
  fermer: () => void
}) {
  const [texte, setTexte] = useState(props.valeur === null ? '' : String(props.valeur).replace('.', ','))
  const n = Number(texte.trim().replace(',', '.'))
  const valide = texte.trim() !== '' && n >= props.min && n <= 999 && (!props.entier || Number.isInteger(n))
  return (
    <Feuille titre={props.titre} fermer={props.fermer} haute>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!valide) return
          props.valider(n)
          props.fermer()
        }}
      >
        <label className="saisie">
          <input
            inputMode={props.entier ? 'numeric' : 'decimal'}
            enterKeyHint="done"
            autoComplete="off"
            aria-label={props.titre}
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
          <span>{props.unite}</span>
        </label>
        <button className="principal" disabled={!valide}>
          Enregistrer
        </button>
      </form>
    </Feuille>
  )
}

/** Fin d'un minuteur. En `popover`, il passe au-dessus d'un panneau ouvert sans prendre le focus du clavier. */
export function Flash({ fermer, children }: { fermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current!.showPopover?.(), [])
  return (
    <div ref={ref} popover="manual" className="flash" role="alert" onClick={fermer} onAnimationEnd={fermer}>
      {children}
    </div>
  )
}

/** Lit la base et se met à jour quand elle change. `undefined` pendant le premier chargement. */
export function useBase<T>(lire: () => Promise<T>): T | undefined {
  const [valeur, setValeur] = useState<T>()
  const requete = useRef(lire)
  useEffect(() => {
    const abonnement = liveQuery(() => requete.current()).subscribe({ next: setValeur, error: console.error })
    return () => abonnement.unsubscribe()
  }, [])
  return valeur
}
