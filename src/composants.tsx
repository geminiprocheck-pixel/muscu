import { liveQuery } from 'dexie'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { db, lireReglage } from './db'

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
  trophee: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4.5c0 3 1.5 4.5 3.7 4.8M16 6h3.5c0 3-1.5 4.5-3.7 4.8M12 14v4M8.5 20h7',
  palier: 'M4 20h4.5v-5H13v-5h4.5V5H21',
  haltere: 'M4 9.5v5M7.5 7v10M16.5 7v10M20 9.5v5M7.5 12h9',
  chrono: 'M12 9v4.5l3 1.8M9.5 3h5M12 5.5a8 8 0 1 0 .01 0z',
  calendrier: 'M5 6h14v14H5zM5 10.5h14M9 3.5V7M15 3.5V7',
  courbe: 'M4 5v14h16M7.5 14.5l4-4.5 3 2.5L20 7',
  monter: 'M12 19V5M6 11l6-6 6 6',
  descendre: 'M12 5v14M6 13l6 6 6-6',
  suite: 'M9 5l7 7-7 7',
  derouler: 'M7 10l5 5 5-5',
  douleur: 'M13 3L6 13.5h5L10 21l8-11h-5.5z',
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

/** Signal plein écran. En `popover`, il passe au-dessus d'un panneau ouvert sans prendre le focus du clavier. */
export function Flash({ genre, fermer, children }: { genre: string; fermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current!.showPopover?.(), [])
  return (
    <div ref={ref} popover="manual" className={`flash ${genre}`} role="alert" onClick={fermer} onAnimationEnd={fermer}>
      {children}
    </div>
  )
}

/** Un réglage sur une ligne : nom, valeur, et deux gros boutons. */
export function Compteur(props: {
  nom: string
  valeur: string
  moins: (() => void) | false
  plus: (() => void) | false
  saisir?: () => void
}) {
  return (
    <div className="compteur">
      <span>{props.nom}</span>
      <button onClick={props.moins || undefined} disabled={!props.moins} aria-label={`${props.nom} : moins`}>
        <Icone nom="moins" />
      </button>
      {props.saisir ? (
        <button className="compteur-valeur" onClick={props.saisir} aria-label={`${props.nom} : ${props.valeur}. Saisir`}>
          {props.valeur}
        </button>
      ) : (
        <output className="compteur-valeur">{props.valeur}</output>
      )}
      <button onClick={props.plus || undefined} disabled={!props.plus} aria-label={`${props.nom} : plus`}>
        <Icone nom="plus" />
      </button>
    </div>
  )
}

/** Un texte court, enregistré en quittant le champ. */
export function Champ(props: { nom: string; valeur: string; aide?: string; changer: (v: string) => void }) {
  return (
    <label className="champ">
      <span>{props.nom}</span>
      <input
        key={props.valeur}
        defaultValue={props.valeur}
        placeholder={props.aide}
        autoComplete="off"
        enterKeyHint="done"
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onBlur={(e) => {
          const v = e.target.value.trim()
          if (v !== props.valeur) props.changer(v)
        }}
      />
    </label>
  )
}

export function Liste<T extends string>(props: {
  nom: string
  valeur: T
  options: [valeur: T, etiquette: string][]
  changer: (v: T) => void
}) {
  return (
    <label className="champ">
      <span>{props.nom}</span>
      <select value={props.valeur} onChange={(e) => props.changer(e.target.value as T)}>
        {props.options.map(([v, etiquette]) => (
          <option key={v} value={v}>
            {etiquette}
          </option>
        ))}
      </select>
      <Icone nom="derouler" />
    </label>
  )
}

/** Demande avant de supprimer. Le bouton dit ce qui va se passer. */
export function Confirmer(props: {
  titre: string
  texte: string
  action: string
  confirmer: () => void
  fermer: () => void
}) {
  return (
    <Feuille titre={props.titre} fermer={props.fermer}>
      <p>{props.texte}</p>
      <div className="feuille-actions">
        <button className="secondaire danger" onClick={props.confirmer}>
          {props.action}
        </button>
        <button className="secondaire" onClick={props.fermer}>
          Annuler
        </button>
      </div>
    </Feuille>
  )
}

/** Note libre, sur plusieurs lignes. */
export function SaisieNote(props: {
  titre: string
  aide: string
  exemple?: string
  valeur: string
  enregistrer: (note: string) => void
  fermer: () => void
}) {
  const [texte, setTexte] = useState(props.valeur)
  return (
    <Feuille titre={props.titre} fermer={props.fermer} haute>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          props.enregistrer(texte.trim())
          props.fermer()
        }}
      >
        <label className="zone-note">
          {props.aide}
          <textarea rows={3} value={texte} placeholder={props.exemple} onChange={(e) => setTexte(e.target.value)} />
        </label>
        <button className="principal">Enregistrer la note</button>
      </form>
    </Feuille>
  )
}

/** Un choix parmi quelques-uns, visibles d'un coup. */
export function Segments<T extends string>(props: {
  nom: string
  options: [valeur: T, etiquette: string][]
  valeur: T
  choisir: (v: T) => void
}) {
  return (
    <div className="segments" role="radiogroup" aria-label={props.nom}>
      {props.options.map(([v, etiquette]) => (
        <label key={v}>
          <input type="radio" name={props.nom} checked={v === props.valeur} onChange={() => props.choisir(v)} />
          {etiquette}
        </label>
      ))}
    </div>
  )
}

/** Un réglage gardé dans la base. `undefined` pendant la lecture. */
export function useReglage<T>(cle: string, defaut: T): [valeur: T | undefined, changer: (v: T) => void] {
  const [valeur, setValeur] = useState<T>()
  useEffect(() => {
    lireReglage(cle, defaut).then(setValeur, () => setValeur(defaut))
  }, [cle])
  return [
    valeur,
    (v) => {
      setValeur(v)
      db.reglages.put({ cle, valeur: v }).catch(console.error)
    },
  ]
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
