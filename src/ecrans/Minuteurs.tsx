import type { ReactNode } from 'react'
import { Compteur, Icone, Segments, useBase, useReglage } from '../composants'
import { db } from '../db'
import { dureeRepos, mmss } from '../format'
import { ajusterRepos, basculerMinuteur, demarrerMinuteur, dureeTotale, type Etat, etat } from '../minuteurs'
import type { Minuteur, Reglage } from '../types'

type Type = Reglage['type']
type De<T extends Type> = Extract<Reglage, { type: T }>

const NOMS: Record<Type, string> = {
  repos: 'Repos',
  chrono: 'Chronomètre',
  emom: 'EMOM',
  intervalles: 'Intervalles',
  amrap: 'AMRAP',
}

interface Config {
  choix: Type
  emom: De<'emom'>
  intervalles: De<'intervalles'>
  amrap: De<'amrap'>
}
const DEFAUT: Config = {
  choix: 'repos',
  emom: { type: 'emom', intervalle: 60, tours: 10, reps: 5, exercice: '' },
  intervalles: { type: 'intervalles', travail: 20, repos: 10, tours: 8 },
  amrap: { type: 'amrap', duree: 600 },
}

/** « 5 Tractions pronation », ou « 5 reps » sans exercice. */
const consigne = (r: De<'emom'>) => `${r.reps} ${r.exercice || 'reps'}`

/** Ce que dit un minuteur en une ligne, pour la barre visible partout. */
export function resumeMinuteur(m: Minuteur, e: Etat): string {
  const { type } = m.reglage
  if (e.phase === 'preparation') return `${NOMS[type]}, départ dans`
  if (type === 'intervalles') return `${e.phase === 'repos' ? 'Repos' : 'Travail'}, tour ${e.tour} sur ${e.tours}`
  if (type === 'emom') return `EMOM, tour ${e.tour} sur ${e.tours}`
  if (type === 'amrap') return `AMRAP, ${m.tours} tour${m.tours > 1 ? 's' : ''}`
  return NOMS[type]
}

/** Titre et détail du signal plein écran. */
export function annonce(m: Minuteur, e: Etat): [titre: string, detail: string] {
  const r = m.reglage
  if (e.phase === 'fini') {
    if (r.type === 'repos') return ['Repos terminé', '']
    return [`${NOMS[r.type]} terminé`, r.type === 'amrap' ? `${m.tours} tour${m.tours > 1 ? 's' : ''}` : '']
  }
  const tour = e.tours > 1 ? `Tour ${e.tour} sur ${e.tours}` : ''
  if (r.type === 'emom') return [tour || 'C’est parti', consigne(r)]
  if (r.type === 'intervalles') return [e.phase === 'repos' ? 'Repos' : 'Travail', tour]
  return ['C’est parti', '']
}

export const secondesAffichees = (m: Minuteur, e: Etat) =>
  m.reglage.type === 'chrono' ? Math.floor(e.ms / 1000) : Math.ceil(e.ms / 1000)

interface Props {
  minuteur: Minuteur | null
  changer: (m: Minuteur | null) => void
  maintenant: number
  avis: ReactNode
  onglets: ReactNode
}

export function Minuteurs(props: Props) {
  return props.minuteur ? <EnCours {...props} minuteur={props.minuteur} /> : <Choix {...props} />
}

function Choix({ changer, avis, onglets }: Props) {
  const [config, setConfig] = useReglage('minuteurs', DEFAUT)
  const exercices = useBase(() => db.exercices.orderBy('id').toArray())
  if (!config) return null
  const { choix, emom, intervalles, amrap } = config
  const demarrer = (r: Reglage) => changer(demarrerMinuteur(r, Date.now()))
  const prevu = choix === 'emom' ? emom : choix === 'intervalles' ? intervalles : amrap

  /** Boutons - et + d'un nombre, bornés. */
  const pas = <C extends 'emom' | 'intervalles' | 'amrap'>(cle: C, champ: keyof Config[C], de: number, min: number, max: number) => {
    const n = config[cle][champ] as number
    const mettre = (v: number) => () => setConfig({ ...config, [cle]: { ...config[cle], [champ]: v } })
    return { moins: n > min && mettre(Math.max(min, n - de)), plus: n < max && mettre(Math.min(max, n + de)) }
  }

  return (
    <div className="ecran">
      {avis}
      <main className="corps">
        <h1 className="titre-page">Minuteurs</h1>
        <Segments
          nom="Type de minuteur"
          options={[
            ['repos', 'Repos'],
            ['chrono', 'Chrono'],
            ['emom', 'EMOM'],
            ['intervalles', 'Tabata'],
            ['amrap', 'AMRAP'],
          ]}
          valeur={choix}
          choisir={(v) => setConfig({ ...config, choix: v })}
        />
        <div className="compteurs">
          {choix === 'repos' && <p>Un compte à rebours, réglable de 15 s en 15 s une fois lancé.</p>}
          {choix === 'chrono' && <p>Compte le temps qui passe, avec pause et reprise.</p>}
          {choix === 'emom' && (
            <>
              <p>À chaque intervalle, fais tes reps puis repose-toi jusqu’au suivant.</p>
              <Compteur nom="Intervalle" valeur={dureeRepos(emom.intervalle)} {...pas('emom', 'intervalle', 15, 15, 600)} />
              <Compteur nom="Tours" valeur={`${emom.tours}`} {...pas('emom', 'tours', 1, 1, 60)} />
              <Compteur nom="Reps par tour" valeur={`${emom.reps}`} {...pas('emom', 'reps', 1, 1, 100)} />
              <label className="champ">
                <span>Exercice</span>
                <input
                  list="exercices"
                  value={emom.exercice}
                  placeholder="Facultatif"
                  autoComplete="off"
                  enterKeyHint="done"
                  onChange={(e) => setConfig({ ...config, emom: { ...emom, exercice: e.target.value } })}
                />
                <datalist id="exercices">
                  {exercices?.map((e) => (
                    <option key={e.id} value={e.nom} />
                  ))}
                </datalist>
              </label>
            </>
          )}
          {choix === 'intervalles' && (
            <>
              <p>Travail et repos alternés, comme le Tabata.</p>
              <Compteur nom="Travail" valeur={dureeRepos(intervalles.travail)} {...pas('intervalles', 'travail', 5, 5, 600)} />
              <Compteur nom="Repos" valeur={dureeRepos(intervalles.repos)} {...pas('intervalles', 'repos', 5, 5, 600)} />
              <Compteur nom="Tours" valeur={`${intervalles.tours}`} {...pas('intervalles', 'tours', 1, 1, 60)} />
            </>
          )}
          {choix === 'amrap' && (
            <>
              <p>Autant de tours que possible dans le temps donné. Un appui par tour.</p>
              <Compteur nom="Durée" valeur={dureeRepos(amrap.duree)} {...pas('amrap', 'duree', 60, 60, 3600)} />
            </>
          )}
        </div>
      </main>
      <footer className="dock">
        {choix === 'repos' ? (
          <div className="raccourcis">
            {[60, 90, 120, 180].map((duree) => (
              <button key={duree} className="principal" onClick={() => demarrer({ type: 'repos', duree })}>
                {dureeRepos(duree)}
              </button>
            ))}
          </div>
        ) : (
          <button className="principal" onClick={() => demarrer(choix === 'chrono' ? { type: 'chrono' } : prevu)}>
            {choix === 'chrono' ? 'Démarrer' : `Démarrer (${dureeRepos(dureeTotale(prevu))})`}
          </button>
        )}
      </footer>
      {onglets}
    </div>
  )
}

function EnCours({ minuteur: m, changer, maintenant, avis, onglets }: Props & { minuteur: Minuteur }) {
  const r = m.reglage
  const e = etat(m, maintenant)
  const fini = e.phase === 'fini'
  const secondes = secondesAffichees(m, e)
  const enPause = m.pause !== null
  const etiquette = fini
    ? r.type === 'repos'
      ? 'Repos terminé depuis'
      : 'Terminé'
    : e.phase === 'preparation'
      ? 'Départ dans'
      : r.type === 'emom'
        ? consigne(r)
        : r.type === 'intervalles'
          ? e.phase === 'repos'
            ? 'Repos'
            : 'Travail'
          : ''
  const bascule = () => changer(basculerMinuteur(m, Date.now()))

  return (
    <div className="ecran">
      {avis}
      <main className={`corps cadran ${r.type === 'intervalles' && e.phase === 'travail' ? 'travail' : ''}`}>
        <p className="cadran-type">{NOMS[r.type]}{enPause && !fini && ', en pause'}</p>
        <div className={enPause && !fini ? 'repos pause' : fini ? 'repos fini' : 'repos'}>
          {etiquette && <p>{etiquette}</p>}
          <div className="chiffres" role="timer">
            <span>{mmss(fini && r.type !== 'repos' ? 0 : Math.abs(secondes))}</span>
          </div>
        </div>
        {r.type === 'amrap' ? (
          <p className="cadran-tours">
            <b>{m.tours}</b> tour{m.tours > 1 ? 's' : ''}
          </p>
        ) : (
          e.tours > 1 && (
            <p className="cadran-tours">
              Tour <b>{e.tour}</b> sur {e.tours}
            </p>
          )
        )}
      </main>
      <footer className="dock">
        {r.type === 'amrap' && e.phase !== 'preparation' && (
          <div className="deux inegal">
            <button className="secondaire" onClick={() => changer({ ...m, tours: m.tours - 1 })} disabled={!m.tours}>
              −1
            </button>
            <button className={fini ? 'secondaire' : 'principal'} onClick={() => changer({ ...m, tours: m.tours + 1 })}>
              +1 tour
            </button>
          </div>
        )}
        {fini ? (
          <div className="deux">
            <button className="secondaire" onClick={() => changer(null)}>
              Fermer
            </button>
            <button className="principal" onClick={() => changer(demarrerMinuteur(r, Date.now()))}>
              Recommencer
            </button>
          </div>
        ) : enPause ? (
          <div className="deux">
            <button className="secondaire" onClick={() => changer(null)}>
              Arrêter
            </button>
            <button className="principal" onClick={bascule}>
              Reprendre
            </button>
          </div>
        ) : r.type === 'repos' ? (
          <div className="trois grand-trois">
            <button onClick={() => changer(ajusterRepos(m, -15, Date.now()))}>−15 s</button>
            <button onClick={bascule}>
              <Icone nom="pause" />
              Pause
            </button>
            <button onClick={() => changer(ajusterRepos(m, 15, Date.now()))}>+15 s</button>
          </div>
        ) : (
          <button className="secondaire grand" onClick={bascule}>
            <Icone nom="pause" />
            Pause
          </button>
        )}
      </footer>
      {onglets}
    </div>
  )
}
