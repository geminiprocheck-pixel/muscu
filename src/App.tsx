import { useEffect, useRef, useState } from 'react'
import { Flash, Icone } from './composants'
import { cloturer, db, nouvelleSeance, seanceEnCours } from './db'
import { Accueil } from './ecrans/Accueil'
import { Aide } from './ecrans/Aide'
import { Installation } from './ecrans/Installation'
import { EcranSeance } from './ecrans/Seance'
import { charge } from './format'
import { resteMs } from './repos'
import { blocAffiche, etape } from './seance'
import { bip, debloquerSon, estInstallee, sonnerFin, useEcranAllume, useMaintenant } from './telephone'
import type { Modele, SeanceEnCours } from './types'

function useRoute() {
  const [route, setRoute] = useState(location.hash)
  useEffect(() => {
    const lire = () => setRoute(location.hash)
    window.addEventListener('hashchange', lire)
    return () => window.removeEventListener('hashchange', lire)
  }, [])
  return route
}

/** Ce qui s'affiche en grand à la fin du repos. */
function aFaireMaintenant(s: SeanceEnCours | null | undefined) {
  const c = s && etape(blocAffiche(s))
  if (!c) return null
  const e = blocAffiche(s).exercices.find((x) => x.prevu.id === c.id)!
  const serie = c.chauffe ? e.chauffe[c.serie] : e.series[c.serie]
  const { nom, type } = s.catalogue[e.exercice]
  return { nom, serie: `${charge(serie.charge, type)} × ${serie.reps}` }
}

export function App() {
  const route = useRoute()
  /** undefined pendant la lecture, null s'il n'y a pas de séance en cours. */
  const [seance, setSeance] = useState<SeanceEnCours | null>()
  const [panne, setPanne] = useState<'lecture' | 'ecriture' | null>(null)
  const [flash, setFlash] = useState(false)
  const [avisEcranVu, setAvisEcranVu] = useState(false)
  const [inviter, setInviter] = useState(() => !estInstallee() && !localStorage.getItem('sans-installer'))
  const repos = seance?.repos ?? null
  const maintenant = useMaintenant(repos?.fin ?? 0)
  const refusEcran = useEcranAllume(!!seance)

  useEffect(() => {
    document.addEventListener('click', debloquerSon)
    return () => document.removeEventListener('click', debloquerSon)
  }, [])

  // À l'ouverture : une séance en cours se rouvre directement.
  useEffect(() => {
    seanceEnCours().then(
      (s) => {
        setSeance(s ?? null)
        if (s && !location.hash) location.hash = '/seance'
      },
      () => setPanne('lecture'),
    )
  }, [])

  // Chaque action est écrite aussitôt : l'app peut être tuée à tout moment.
  const ecrire = (s: SeanceEnCours) =>
    db.enCours.put(s).then(
      () => setPanne(null),
      () => setPanne('ecriture'),
    )
  useEffect(() => {
    if (seance) ecrire(seance)
  }, [seance])

  const signaler = () => {
    sonnerFin()
    setFlash(true)
  }

  // Secondes restantes du repos, null s'il n'y en a pas ou s'il est en pause.
  const reste = repos && repos.pause === null ? Math.ceil(resteMs(repos, maintenant) / 1000) : null
  const avant = useRef<number | null>(null)
  useEffect(() => {
    const precedent = avant.current
    avant.current = reste
    // Rien à signaler à l'ouverture de l'app, ni quand un repos vient de partir ou d'être allongé.
    if (reste === null || precedent === null || reste >= precedent) return
    if (reste <= 0 && precedent > 0) signaler()
    else if (reste > 0 && reste <= 3) bip()
  }, [reste])

  if (panne === 'lecture')
    return (
      <div className="ecran">
        <main className="corps texte">
          <h1>Stockage inaccessible</h1>
          <p>
            Le navigateur refuse l’accès aux données de l’app. C’est souvent la navigation privée. Ouvre Muscu dans une
            fenêtre normale, puis recharge la page.
          </p>
        </main>
        <footer className="dock">
          <button className="principal" onClick={() => location.reload()}>
            Recharger
          </button>
        </footer>
      </div>
    )
  if (seance === undefined) return null

  if (inviter && !seance)
    return (
      <Installation
        continuer={() => {
          localStorage.setItem('sans-installer', 'oui')
          setInviter(false)
        }}
      />
    )

  const commencer = async (m: Modele) => {
    navigator.storage?.persist?.().catch(() => {})
    try {
      setSeance(await nouvelleSeance(m, Date.now()))
      location.hash = '/seance'
    } catch {
      setPanne('lecture')
    }
  }
  const quitter = (action: Promise<unknown>) =>
    action.then(
      () => {
        setSeance(null)
        location.hash = '/'
      },
      () => setPanne('ecriture'),
    )
  const agir = (f: (s: SeanceEnCours) => SeanceEnCours) => setSeance((s) => s && f(s))

  const avis = (
    <>
      {panne === 'ecriture' && (
        <div className="avis fort" role="alert">
          <Icone nom="alerte" />
          <p>Ta dernière action n’est pas enregistrée.</p>
          <button onClick={() => seance && ecrire(seance)}>Réessayer</button>
        </div>
      )}
      {refusEcran && !avisEcranVu && (
        <div className="avis">
          <Icone nom="alerte" />
          <p>
            L’écran peut s’éteindre. <a href="#/aide">Que faire ?</a>
          </p>
          <button className="carre" onClick={() => setAvisEcranVu(true)} aria-label="Masquer ce message">
            <Icone nom="croix" />
          </button>
        </div>
      )}
    </>
  )
  const suite = flash ? aFaireMaintenant(seance) : null

  return (
    <>
      {route === '#/aide' ? (
        <Aide signaler={signaler} />
      ) : route === '#/seance' && seance ? (
        <EcranSeance
          key={seance.id}
          seance={seance}
          agir={agir}
          maintenant={maintenant}
          avis={avis}
          noter={(id, note) => {
            db.exercices.update(id, { note }).catch(() => setPanne('ecriture'))
            agir((s) => ({ ...s, catalogue: { ...s.catalogue, [id]: { ...s.catalogue[id], note } } }))
          }}
          cloturer={() => quitter(cloturer(seance, Date.now()))}
          supprimer={() => quitter(db.enCours.clear())}
        />
      ) : (
        <Accueil enCours={seance} maintenant={maintenant} commencer={commencer} />
      )}
      {flash && (
        <Flash fermer={() => setFlash(false)}>
          <p>Repos terminé</p>
          {suite && (
            <p>
              <span>{suite.nom}</span>
              <b>{suite.serie}</b>
            </p>
          )}
        </Flash>
      )}
    </>
  )
}
