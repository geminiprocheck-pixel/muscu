import { useEffect, useRef, useState } from 'react'
import { Flash, Icone, useReglage } from './composants'
import { cloturer, db, nouvelleSeance, seanceEnCours } from './db'
import { Accueil } from './ecrans/Accueil'
import { Aide } from './ecrans/Aide'
import { Installation } from './ecrans/Installation'
import { annonce, Minuteurs, resumeMinuteur, secondesAffichees } from './ecrans/Minuteurs'
import { Programme } from './ecrans/Programme'
import { EcranSeance } from './ecrans/Seance'
import { Suivi } from './ecrans/Suivi'
import { charge, mmss } from './format'
import { calage, etat } from './minuteurs'
import { resteMs } from './repos'
import { blocAffiche, etape } from './seance'
import {
  bip,
  debloquerSon,
  estInstallee,
  sonnerFin,
  sonnerPhase,
  useEcranAllume,
  useMaintenant,
  useNouvelleVersion,
} from './telephone'
import type { Minuteur, Modele, SeanceEnCours } from './types'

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

/** Bips des 3 dernières secondes, puis `changer` quand la phase change. Muet à l'ouverture de l'app et en pause. */
function useSignaux(phase: string | null, secondes: number, changer: (avant: string, apres: string) => void) {
  const vu = useRef<{ phase: string; secondes: number } | null>(null)
  useEffect(() => {
    const avant = vu.current
    vu.current = phase === null ? null : { phase, secondes }
    if (phase === null || !avant) return
    if (phase !== avant.phase) changer(avant.phase, phase)
    else if (secondes < avant.secondes && secondes > 0 && secondes <= 3) bip()
  }, [phase, secondes])
}

const ONGLETS = [
  ['#/', 'haltere', 'Séance'],
  ['#/minuteurs', 'chrono', 'Minuteurs'],
  ['#/programme', 'calendrier', 'Programme'],
  ['#/suivi', 'courbe', 'Suivi'],
] as const

interface Signal {
  id: number
  genre: '' | 'bref' | 'bref calme'
  titre: string
  detail?: { nom: string; serie: string }
}

export function App() {
  const route = useRoute()
  /** undefined pendant la lecture, null s'il n'y a pas de séance en cours. */
  const [seance, setSeance] = useState<SeanceEnCours | null>()
  const [panne, setPanne] = useState<'lecture' | 'ecriture' | 'changement' | null>(null)
  const [signal, setSignal] = useState<Signal | null>(null)
  const [avisEcranVu, setAvisEcranVu] = useState(false)
  const [inviter, setInviter] = useState(() => !estInstallee() && !localStorage.getItem('sans-installer'))
  const repos = seance?.repos ?? null
  const maintenant = useMaintenant(repos?.fin ?? 0)
  const [minuteur, setMinuteur] = useReglage<Minuteur | null>('minuteur', null)
  const maintenantMinuteur = useMaintenant(minuteur ? calage(minuteur) : 0)
  const libre = minuteur && etat(minuteur, maintenantMinuteur)
  const refusEcran = useEcranAllume(!!seance || (!!libre && libre.phase !== 'fini'))

  const nouvelleVersion = useNouvelleVersion()

  useEffect(() => {
    // Avant toute saisie. Dans un navigateur, on attend la première séance : certains posent la question.
    if (estInstallee()) navigator.storage?.persist?.().catch(() => {})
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

  const signaler = (genre: Signal['genre'], titre: string, detail?: Signal['detail']) =>
    setSignal({ id: Date.now(), genre, titre, detail })

  // Repos de la séance : seule sa fin se signale.
  const reste = repos ? Math.ceil(resteMs(repos, maintenant) / 1000) : 0
  useSignaux(repos && (reste > 0 ? 'repos' : 'fini'), reste, (_, apres) => {
    if (apres !== 'fini') return
    sonnerFin()
    signaler('', 'Repos terminé', aFaireMaintenant(seance) ?? undefined)
  })

  // Minuteur de l'onglet dédié : chaque changement de phase se signale, et la fin plus fort.
  useSignaux(
    libre ? `${libre.phase} ${libre.tour}` : null,
    minuteur && libre ? secondesAffichees(minuteur, libre) : 0,
    (avant) => {
      if (!minuteur || !libre || avant.startsWith('fini') || libre.phase === 'preparation') return
      const [titre, detail] = annonce(minuteur, libre)
      if (libre.phase === 'fini') sonnerFin()
      else sonnerPhase(libre.phase === 'travail')
      signaler(libre.phase === 'fini' ? '' : libre.phase === 'repos' ? 'bref calme' : 'bref', titre, {
        nom: '',
        serie: detail,
      })
    },
  )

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
  if (seance === undefined || minuteur === undefined) return null

  if (inviter && !seance)
    return (
      <Installation
        continuer={() => {
          localStorage.setItem('sans-installer', 'oui')
          setInviter(false)
        }}
      />
    )

  const commencer = async (m: Modele, legere: boolean) => {
    navigator.storage?.persist?.().catch(() => {})
    try {
      setSeance(await nouvelleSeance(m, Date.now(), legere))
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

  /** Pour tout ce qui n'est pas la séance en cours : prévenir si le changement n'a pas pu être gardé. */
  const garder = (p: PromiseLike<unknown>) => {
    p.then(undefined, () => setPanne('changement'))
  }

  const avis = (
    <>
      {panne === 'changement' && (
        <div className="avis fort" role="alert">
          <Icone nom="alerte" />
          <p>Ton dernier changement n’est pas enregistré. Recommence.</p>
          <button className="carre" onClick={() => setPanne(null)} aria-label="Masquer ce message">
            <Icone nom="croix" />
          </button>
        </div>
      )}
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
  const barreMinuteur = minuteur && libre && (
    <a className="mini" href="#/minuteurs">
      <Icone nom="chrono" />
      <span>{resumeMinuteur(minuteur, libre)}</span>
      <b>{mmss(Math.max(0, secondesAffichees(minuteur, libre)))}</b>
    </a>
  )
  const onglets = (actif: string) => (
    <footer className="onglets">
      {seance && repos && reste > 0 && (
        <a className="mini" href="#/seance">
          <Icone nom="haltere" />
          <span>{seance.nom}, repos</span>
          <b>{mmss(reste)}</b>
        </a>
      )}
      {actif !== '#/minuteurs' && barreMinuteur}
      <nav>
        {ONGLETS.map(([href, icone, nom]) => (
          <a
            key={href}
            href={href === '#/' && seance ? '#/seance' : href}
            aria-current={href === actif ? 'page' : undefined}
          >
            <Icone nom={icone} />
            {nom}
          </a>
        ))}
      </nav>
    </footer>
  )
  // Un EMOM, un Tabata ou un AMRAP donne déjà le rythme : pas de second décompte par-dessus.
  const rythme = !!minuteur && !!libre && !['repos', 'chrono'].includes(minuteur.reglage.type) && libre.phase !== 'fini'

  return (
    <>
      {route === '#/aide' ? (
        <Aide
          signaler={() => {
            sonnerFin()
            signaler('', 'Repos terminé')
          }}
        />
      ) : route === '#/minuteurs' ? (
        <Minuteurs
          minuteur={minuteur}
          changer={setMinuteur}
          maintenant={maintenantMinuteur}
          avis={minuteur && avis}
          onglets={onglets('#/minuteurs')}
        />
      ) : route.startsWith('#/programme') ? (
        <Programme
          route={route}
          ecrire={garder}
          avis={
            <>
              {avis}
              {seance && <p className="info">Séance en cours : tes changements compteront à la prochaine.</p>}
            </>
          }
          onglets={onglets('#/programme')}
        />
      ) : route.startsWith('#/suivi') ? (
        <Suivi route={route} maintenant={maintenant} ecrire={garder} avis={avis} onglets={onglets('#/suivi')} />
      ) : route === '#/seance' && seance ? (
        <EcranSeance
          key={seance.id}
          seance={seance}
          agir={agir}
          maintenant={maintenant}
          avis={
            <>
              {avis}
              {barreMinuteur}
            </>
          }
          sansRepos={rythme}
          noter={(id, note) => {
            garder(db.exercices.update(id, { note }))
            agir((s) => ({ ...s, catalogue: { ...s.catalogue, [id]: { ...s.catalogue[id], note } } }))
          }}
          cloturer={() => quitter(cloturer(seance, Date.now()))}
          supprimer={() => quitter(db.enCours.clear())}
        />
      ) : (
        <Accueil
          enCours={seance}
          maintenant={maintenant}
          commencer={commencer}
          abandonner={() => quitter(db.enCours.clear())}
          avis={
            <>
              {panne === 'changement' && avis}
              {nouvelleVersion && (
                <div className="avis calme">
                  <p>Une nouvelle version est prête.</p>
                  <button onClick={() => location.reload()}>Mettre à jour</button>
                </div>
              )}
            </>
          }
          onglets={onglets('#/')}
        />
      )}
      {signal && (
        <Flash key={signal.id} genre={signal.genre} fermer={() => setSignal(null)}>
          <p>{signal.titre}</p>
          {signal.detail && (
            <p>
              <span>{signal.detail.nom}</span>
              <b>{signal.detail.serie}</b>
            </p>
          )}
        </Flash>
      )}
    </>
  )
}
