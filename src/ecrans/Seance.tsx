import { type ReactNode, useEffect, useRef, useState } from 'react'
import { chauffeInadaptee } from '../calculs'
import { Confirmer, Feuille, Icone, Saisie, SaisieNote, Segments, useBase } from '../composants'
import { db } from '../db'
import { Compte, Eclats, Exploit, Roule } from '../effets'
import {
  charge,
  chargeCourte,
  dateCourte,
  dureeRepos,
  dureeSeance,
  fourchette,
  mmss,
  nombre,
  resume,
} from '../format'
import { ajouter, basculerPause, lancer, resteMs } from '../repos'
import {
  basculerDouleur,
  blocAffiche,
  blocDe,
  blocFini,
  type Cible,
  commence,
  derniereValidee,
  devalider,
  dureeRestante,
  etape,
  etapeDe,
  masquerChauffe,
  MAXIMUM,
  noterSerie,
  perte,
  OBJECTIF,
  presse,
  presser,
  prochainBloc,
  regler,
  remplacer,
  remplacerPar,
  repondreProgression,
  reporter,
  reunir,
  separer,
  supersetOrigine,
  terminer,
  toutFini,
  valider,
} from '../seance'
import { paliersFranchis, type RecordBattu, recordEnDirect, recordsDuJour, tonnage } from '../suivi'
import { estIPhone, toucher } from '../telephone'
import type { Bloc, Exercice, ExerciceSeance, Seance, SeanceEnCours, TypeCharge } from '../types'
import { ChoixExercice } from './ChoixExercice'
import { BoutonHorloge } from './Horloge'

interface Props {
  seance: SeanceEnCours
  agir: (f: (s: SeanceEnCours) => SeanceEnCours) => void
  maintenant: number
  /** Messages à afficher sous l'en-tête (écran qui peut s'éteindre, enregistrement impossible). */
  avis: ReactNode
  /** Vrai quand un EMOM, un Tabata ou un AMRAP donne déjà le rythme. */
  sansRepos: boolean
  noter: (exercice: string, note: string) => void
  cloturer: () => void
  supprimer: () => void
}

const visible = (e: ExerciceSeance) => !e.retire || commence(e)
const memeCible = (a: Cible | null, b: Cible | null) =>
  a?.id === b?.id && a?.serie === b?.serie && a?.chauffe === b?.chauffe

/** « 3 », ou « 6A » dans un superset. */
function numero(s: SeanceEnCours, b: Bloc<ExerciceSeance>, e: ExerciceSeance) {
  const n = s.blocs.indexOf(b) + 1
  const presents = b.exercices.filter(visible)
  return presents.length > 1 ? `${n}${'ABCDEF'[presents.indexOf(e)]}` : `${n}`
}

const compter = (s: SeanceEnCours) => {
  const exercices = s.blocs.flatMap((b) => b.exercices).filter(visible)
  const series = exercices.flatMap((e) => e.series.filter((x) => x.faite || !e.retire))
  return { faites: series.filter((x) => x.faite).length, total: series.length }
}

/** « +22,5 kg », « 1RM estimé +58 kg » ou « 21 reps ». */
function direRecord(r: RecordBattu, type: TypeCharge): string {
  if (r.quoi === 'charge') return charge(r.valeur, type)
  if (type === 'corps') return `${r.valeur} reps`
  const kg = Math.round(r.valeur * 10) / 10
  return `1RM estimé ${type === 'lest' && kg > 0 ? '+' : ''}${nombre(kg)} kg${type === 'haltere' ? '/main' : ''}`
}

/** La case vient d'être validée : elle claque, une seule fois. */
const vientDetreFaite = (faite: number) => faite > 0 && Date.now() - faite < 900

export function EcranSeance({ seance: s, agir, maintenant, avis, sansRepos, noter, cloturer, supprimer }: Props) {
  // Série choisie à la main pour la corriger ou la préparer. Sinon, c'est la prochaine.
  const [choix, setChoix] = useState<Cible | null>(null)
  const [ouvert, setOuvert] = useState<'plan' | 'machine' | 'charge' | 'reps' | 'noteSerie' | 'noteSeance' | null>(null)
  const [noteDe, setNoteDe] = useState<Exercice | null>(null)
  // Une séance oubliée depuis des heures se rouvre sur « Terminer » : la durée s'arrête à la dernière série.
  const [fin, setFin] = useState(
    () => toutFini(s) || Date.now() - (derniereValidee(s)?.faite ?? s.debut) > 3 * 3_600_000,
  )
  const dernierAppui = useRef(-Infinity)
  const [exploit, setExploit] = useState<{ id: number; titre: string; detail: string } | null>(null)
  const [aChanger, setAChanger] = useState<string | null>(null)
  /** Compte les validations : chacune relance l'onde de la barre du bas. */
  const [coups, setCoups] = useState(0)

  const noterSeance = (note: string) => agir((x) => ({ ...x, note }))
  if (fin)
    return (
      <Fin
        s={s}
        maintenant={maintenant}
        cloturer={cloturer}
        supprimer={supprimer}
        noter={noterSeance}
        revenir={() => setFin(false)}
      />
    )

  const bloc = blocAffiche(s)
  const prochaine = etape(bloc)
  const cible = choix ?? prochaine
  const e = cible && bloc.exercices.find((x) => x.prevu.id === cible.id)!
  const enRepos = s.repos !== null && resteMs(s.repos, maintenant) > 0
  const superset = bloc.exercices.filter(visible).length > 1
  const precedente = enRepos ? derniereValidee(s) : null
  const aCorriger = precedente && !bloc.exercices.some((x) => x.prevu.id === precedente.id) ? precedente : null
  const fermer = () => setOuvert(null)

  /** Un double appui involontaire ne doit ni valider deux séries, ni couper le repos qui vient de partir. */
  const principal = (action: () => void) => () => {
    const t = performance.now()
    if (t - dernierAppui.current < 500) return
    dernierAppui.current = t
    action()
  }
  const allerA = (id: string) => {
    setChoix(null)
    fermer()
    agir((x) => ({ ...x, bloc: id }))
  }
  const validerCible = (c: Cible) => {
    setChoix(null)
    setCoups(coups + 1)
    toucher()
    const { exercice, charge: kg, reps } = s.blocs.flatMap((b) => b.exercices).find((x) => x.prevu.id === c.id)!.series[c.serie] ?? {}
    const r = !c.chauffe && exercice ? recordEnDirect(s, exercice, { charge: kg ?? 0, reps }) : null
    if (r) {
      const { nom, type } = s.catalogue[r.exercice]
      setExploit({ id: Date.now(), titre: 'Nouveau record', detail: `${nom}, ${direRecord(r, type)}` })
    }
    agir((x) => {
      const n = valider(x, c, Date.now())
      return sansRepos ? { ...n, repos: null } : n
    })
    if (toutFini(valider(s, c, Date.now()))) setFin(true)
  }

  return (
    <div className="ecran seance">
      <Entete s={s} maintenant={maintenant} ouvrirPlan={() => setOuvert('plan')} agir={agir} />
      <Avancement s={s} />
      {exploit && <Exploit key={exploit.id} {...exploit} fermer={() => setExploit(null)} />}
      {avis}

      <main className="corps" key={bloc.id}>
        {aCorriger && (
          <Precedente
            s={s}
            cible={aCorriger}
            corriger={() => {
              agir((x) => ({ ...x, bloc: x.blocs.find((b) => b.exercices.some((y) => y.prevu.id === aCorriger.id))!.id }))
              setChoix(aCorriger)
            }}
          />
        )}
        {bloc.exercices.filter(visible).map((x) => (
          <Fiche
            key={x.prevu.id}
            s={s}
            e={x}
            numero={superset ? numero(s, bloc, x) : null}
            repos={bloc.repos}
            prochaine={prochaine}
            cible={cible}
            choisir={(c) => setChoix(memeCible(c, prochaine) ? null : c)}
            changer={() => {
              setAChanger(x.prevu.id)
              setOuvert('machine')
            }}
            suivante={etapeDe(bloc, x.prevu.id)}
            noter={() => setNoteDe(s.catalogue[x.exercice])}
            douleur={() => agir((y) => basculerDouleur(y, x.exercice))}
            afficherChauffe={() => agir((y) => masquerChauffe(y, x.prevu.id, false))}
            progresser={(oui) => agir((y) => repondreProgression(y, x.prevu.id, oui))}
          />
        ))}
      </main>

      <ZoneRepos s={s} bloc={bloc} maintenant={maintenant} agir={agir} />

      <footer className="dock">
        {coups > 0 && <span key={coups} className="onde" aria-hidden="true" onAnimationEnd={() => setCoups(0)} />}
        {!cible || !e ? (
          <button
            className="principal"
            onClick={() => {
              const suite = prochainBloc(s, bloc.id)
              if (suite) allerA(suite)
              else setFin(true)
            }}
          >
            {toutFini(s) ? 'Terminer la séance' : 'Exercice suivant'}
          </button>
        ) : (
          <>
            <div className="dock-titre">
              <p>
                {superset && <b className="numero actif">{numero(s, bloc, e)}</b>}{' '}
                {cible.chauffe
                  ? `Échauffement ${cible.serie + 1} sur ${e.chauffe.length}`
                  : `${enRepos && !choix ? 'Ensuite : série' : 'Série'} ${cible.serie + 1} sur ${e.series.length}`}
              </p>
              {!cible.chauffe && e.series[cible.serie].faite > 0 ? (
                <button className="discret" onClick={() => setOuvert('noteSerie')}>
                  <Icone nom="crayon" />
                  Note de la série
                </button>
              ) : (
                <button className="discret" onClick={() => {
                    setAChanger(e.prevu.id)
                    setOuvert('machine')
                  }}>
                  <Icone nom="echange" />
                  Changer
                </button>
              )}
            </div>
            {cible.chauffe ? (
              <Chauffe e={e} cible={cible} type={s.catalogue[e.exercice].type} />
            ) : (
              <Reglages s={s} e={e} cible={cible} agir={agir} saisir={setOuvert} />
            )}
            <Actions
              s={s}
              e={e}
              cible={cible}
              choisie={choix !== null}
              enRepos={enRepos}
              reste={s.repos ? resteMs(s.repos, maintenant) / 1000 : 0}
              principal={principal}
              valider={() => validerCible(cible)}
              devalider={() => {
                setChoix(null)
                agir((x) => devalider(x, cible))
              }}
              revenir={() => {
                setChoix(null)
                // Après une correction dans un exercice fini, retour à celui qui était en cours.
                agir((x) => ({ ...x, bloc: prochainBloc(x, x.bloc) ?? x.bloc }))
              }}
              passerRepos={() => agir((x) => ({ ...x, repos: null }))}
              passerChauffe={() => {
                setChoix(null)
                agir((x) => masquerChauffe(x, cible.id, true))
              }}
              definirCharge={() => setOuvert('charge')}
            />
          </>
        )}
      </footer>

      {ouvert === 'plan' && (
        <Plan
          s={s}
          agir={agir}
          fermer={fermer}
          allerA={allerA}
          noter={() => setOuvert('noteSeance')}
          terminer={() => {
            fermer()
            setFin(true)
          }}
        />
      )}
      {ouvert === 'machine' && aChanger && (
        <Changer
          s={s}
          depart={aChanger}
          fermer={fermer}
          faire={(f) => {
            setChoix(null)
            fermer()
            agir(f)
          }}
        />
      )}
      {(ouvert === 'charge' || ouvert === 'reps') && cible && e && (
        <SaisieSerie s={s} e={e} cible={cible} quoi={ouvert} agir={agir} fermer={fermer} />
      )}
      {ouvert === 'noteSerie' && cible && e && (
        <SaisieNote
          titre={`Note, série ${cible.serie + 1}`}
          aide="Ce qui s’est passé sur cette série"
          exemple="Dernière rep forcée, prise qui glisse…"
          valeur={e.series[cible.serie].note ?? ''}
          enregistrer={(note) => agir((x) => noterSerie(x, cible, note))}
          fermer={fermer}
        />
      )}
      {ouvert === 'noteSeance' && (
        <SaisieNote
          titre="Note de séance"
          aide="Forme, sommeil, contexte"
          valeur={s.note ?? ''}
          enregistrer={noterSeance}
          fermer={fermer}
        />
      )}
      {noteDe && (
        <SaisieNote
          titre={noteDe.nom}
          aide="Note permanente, affichée à chaque séance"
          exemple="Siège cran 4, prise large…"
          valeur={noteDe.note}
          enregistrer={(n) => noter(noteDe.id, n)}
          fermer={() => setNoteDe(null)}
        />
      )}
    </div>
  )
}

function Entete({ s, maintenant, ouvrirPlan, agir }: Pick<Props, 'agir' | 'maintenant'> & { s: SeanceEnCours; ouvrirPlan: () => void }) {
  const ecoule = maintenant - s.debut
  const reste = dureeRestante(s) * 1000 + Math.max(0, s.repos ? resteMs(s.repos, maintenant) : 0)
  const total = ecoule + reste
  const gain = Math.round((dureeRestante(s) - dureeRestante(presser(s, true))) / 60)
  const bloc = blocAffiche(s)
  return (
    <>
      <header className="entete">
        <a className="carre" href="#/" aria-label="Accueil">
          <Icone nom="retour" />
        </a>
        <p className="temps">
          <span>
            <b>{dureeSeance(ecoule)}</b>écoulé
          </span>
          <span>
            <b>~{dureeSeance(reste)}</b>restant
          </span>
        </p>
        <button className="bouton-plan" onClick={ouvrirPlan} aria-label="Plan de la séance">
          {s.blocs.indexOf(bloc) + 1}/{s.blocs.length}
          <Icone nom="liste" />
        </button>
      </header>
      {total > OBJECTIF && (
        <div className={total > MAXIMUM ? 'avis fort' : 'avis'}>
          <Icone nom="alerte" />
          <p>
            {dureeSeance(total)} prévue, {total > MAXIMUM ? 'maximum 1h20' : 'objectif 1h10'}
          </p>
          {gain > 0 && (
            <button onClick={() => agir((x) => presser(x, true))}>Je suis pressé (−{gain} min)</button>
          )}
        </div>
      )}
    </>
  )
}

/** Une portion par bloc, qui se remplit série après série. */
function Avancement({ s }: { s: SeanceEnCours }) {
  return (
    <div className="avancement" aria-hidden="true">
      {s.blocs.map((b) => {
        const series = b.exercices.filter(visible).flatMap((e) => e.series)
        if (!series.length) return null
        const part = series.filter((x) => x.faite).length / series.length
        return (
          <span key={b.id} className={part >= 1 ? 'plein' : b.id === s.bloc ? 'ici' : ''} style={{ flexGrow: series.length }}>
            <i style={{ transform: `scaleX(${part})` }} />
          </span>
        )
      })}
    </div>
  )
}

function Precedente({ s, cible, corriger }: { s: SeanceEnCours; cible: Cible; corriger: () => void }) {
  const serie = s.blocs.flatMap((b) => b.exercices).find((e) => e.prevu.id === cible.id)!.series[cible.serie]
  const { nom, type } = s.catalogue[serie.exercice]
  return (
    <div className="precedente">
      <p>
        {nom} : {charge(serie.charge, type)} × {serie.reps}
      </p>
      <button className="discret" onClick={corriger}>
        Corriger
      </button>
    </div>
  )
}

function Fiche(props: {
  s: SeanceEnCours
  e: ExerciceSeance
  numero: string | null
  repos: number
  prochaine: Cible | null
  cible: Cible | null
  choisir: (c: Cible) => void
  /** Prochaine série de cet exercice, pour le commencer avant l'autre dans un superset. */
  suivante: Cible | null
  noter: () => void
  /** Prendre un autre exercice à la place. */
  changer: () => void
  douleur: () => void
  afficherChauffe: () => void
  progresser: (oui: boolean) => void
}) {
  const { s, e } = props
  const ex = s.catalogue[e.exercice]
  const derniere = e.dernieres[e.exercice]
  const actif = props.prochaine?.id === e.prevu.id
  // Dans un superset, seul l'exercice en cours est détaillé : les deux tiennent à l'écran.
  const detail = !props.numero || !props.cible || props.cible.id === e.prevu.id
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (actif) ref.current!.scrollIntoView({ block: 'nearest' })
  }, [actif])
  const douleur = s.douleurs?.includes(e.exercice) ?? false
  const rappel = e.rappels?.[e.exercice]
  const chauffe = commence(e) ? [] : e.chauffe
  const inadaptee =
    chauffe.length > 0 && !e.chauffeMasquee && e.exercice === e.prevu.exercice
      ? chauffeInadaptee(e.prevu.echauffement, e.series[0].charge, ex.type, s.poids)
      : null

  const etat = (c: Cible, faite: boolean) =>
    [
      'case',
      c.chauffe && 'chauffe',
      faite && 'faite',
      memeCible(c, props.prochaine) && 'actuelle',
      memeCible(c, props.cible) && !memeCible(c, props.prochaine) && 'choisie',
    ]
      .filter(Boolean)
      .join(' ')

  return (
    <section className={detail ? 'fiche' : 'fiche repliee'} ref={ref}>
      <div className="fiche-titre">
        <h1>
          {props.numero && <b className={actif ? 'numero actif' : 'numero'}>{props.numero}</b>}{' '}
          {ex.nom}
        </h1>
        {detail && (
          <span className="fiche-actions">
            {props.suivante && (
              <button className="carre" onClick={props.changer} aria-label={`Changer ${ex.nom}`}>
                <Icone nom="echange" />
              </button>
            )}
            <button
              className="carre"
              onClick={props.noter}
              aria-label={ex.note ? 'Modifier la note' : 'Ajouter une note'}
            >
              <Icone nom="crayon" />
            </button>
          </span>
        )}
        {!detail && props.suivante && (
          <button className="discret" onClick={() => props.choisir(props.suivante!)}>
            Faire celui-ci
          </button>
        )}
      </div>
      {detail && (
        <div className="contexte">
          <p className="objectif">
            <b>
              {e.prevu.series} × {fourchette(e.prevu.reps)}
            </b>
            {props.repos > 0 && <> · repos {dureeRepos(props.repos)}</>}
            {perte(e.prevu, ex.type) > 0 && !!e.series[0].charge && e.series.length > 1 && <> · −{perte(e.prevu, ex.type)} % par série</>}
            {e.prevu.consigne && <> · {e.prevu.consigne}</>}
          </p>
          <p className="derniere">
            {derniere ? (
              <>
                Dernière fois{!derniere.memeEmplacement && ` (${derniere.seance})`} :{' '}
                <b>{resume(derniere.series, ex.type)}</b>
              </>
            ) : (
              'Première fois'
            )}
          </p>
          <button className="douleur" aria-pressed={douleur} onClick={props.douleur}>
            <Icone nom="douleur" />
            Douleur
          </button>
        </div>
      )}
      {detail && ex.note && <p className="note">{ex.note}</p>}
      {detail && rappel && (
        <p className="signal">
          <Icone nom="douleur" />
          Douleur signalée la dernière fois ({dateCourte(rappel)}).
        </p>
      )}
      {detail && e.proposition !== undefined && !commence(e) && (
        <div className="proposition">
          <p>
            {perte(e.prevu, ex.type) ? 'Ta série lourde a' : 'Toutes tes séries ont'} atteint {e.prevu.reps[1]} reps la dernière fois.
          </p>
          <button onClick={() => props.progresser(true)}>Passer à {charge(e.proposition, ex.type)}</button>
          <button onClick={() => props.progresser(false)}>Garder {charge(e.series[0].charge, ex.type)}</button>
        </div>
      )}

      <div className="cases">
        {!e.chauffeMasquee &&
          chauffe.map((x, i) => {
            const c = { id: e.prevu.id, serie: i, chauffe: true }
            return (
              <button
                key={`c${i}`}
                className={etat(c, x.faite)}
                onClick={() => props.choisir(c)}
                aria-label={`Échauffement ${i + 1} : ${charge(x.charge, ex.type)} × ${x.reps}${x.faite ? ', fait' : ''}`}
              >
                <b>{chargeCourte(x.charge, ex.type)}</b>
                <span>× {x.reps}</span>
              </button>
            )
          })}
        {e.series.map((x, i) => {
          const c = { id: e.prevu.id, serie: i, chauffe: false }
          const type = s.catalogue[x.exercice].type
          return (
            <button
              key={i}
              className={`${etat(c, x.faite > 0)}${x.note ? ' notee' : ''}${vientDetreFaite(x.faite) ? ' claque' : ''}`}
              onClick={() => props.choisir(c)}
              aria-label={`Série ${i + 1} : ${charge(x.charge, type)} × ${x.reps}${x.faite ? ', faite' : ''}`}
            >
              <b>{chargeCourte(x.charge, type)}</b>
              <span>
                {x.faite > 0 ? <Icone nom="coche" /> : '×'} {x.reps}
              </span>
            </button>
          )
        })}
      </div>
      {e.series.map(
        (x, i) =>
          x.note && (
            <p key={i} className="note">
              Série {i + 1} : {x.note}
            </p>
          ),
      )}
      {e.chauffeMasquee && chauffe.length > 0 && (
        <button className="discret" onClick={props.afficherChauffe}>
          Afficher l’échauffement
        </button>
      )}
      {inadaptee && (
        <p className="signal">
          <Icone nom="alerte" />
          Échauffement {inadaptee} pour {charge(e.series[0].charge, ex.type)}
        </p>
      )}
    </section>
  )
}

function ZoneRepos({ s, bloc, maintenant, agir }: Pick<Props, 'agir' | 'maintenant'> & { s: SeanceEnCours; bloc: Bloc<ExerciceSeance> }) {
  const r = s.repos
  if (!r)
    return (
      <div className="repos vide">
        <button className="discret" onClick={() => agir((x) => ({ ...x, repos: lancer(bloc.repos, Date.now()) }))}>
          <Icone nom="lecture" />
          Repos {dureeRepos(bloc.repos)}
        </button>
        <a className="discret" href="#/minuteurs">
          <Icone nom="chrono" />
          Minuteurs
        </a>
      </div>
    )
  const reste = Math.ceil(resteMs(r, maintenant) / 1000)
  const fini = reste <= 0
  const changer = (secondes: number) => () =>
    agir((x) => (x.repos ? { ...x, repos: ajouter(x.repos, secondes, Date.now()) } : x))
  return (
    <div className={fini ? 'repos fini' : r.pause !== null ? 'repos pause' : reste <= 10 ? 'repos bientot' : 'repos'}>
      {(fini || r.pause !== null) && <p>{fini ? 'Repos terminé depuis' : 'Repos en pause'}</p>}
      <div className="chiffres" role="timer">
        <span key={!fini && reste <= 3 ? reste : 0}>{mmss(Math.abs(reste))}</span>
      </div>
      {!fini && r.duree && (
        <div className="avancee" aria-hidden="true">
          <i style={{ transform: `scaleX(${Math.min(1, (reste * 1000) / r.duree)})` }} />
        </div>
      )}
      <div className="trois">
        <button onClick={changer(-15)} disabled={fini}>
          −15 s
        </button>
        <button
          disabled={fini}
          onClick={() => agir((x) => (x.repos ? { ...x, repos: basculerPause(x.repos, Date.now()) } : x))}
        >
          <Icone nom={r.pause === null ? 'pause' : 'lecture'} />
          {r.pause === null ? 'Pause' : 'Reprendre'}
        </button>
        <button onClick={changer(15)}>+15 s</button>
      </div>
    </div>
  )
}

function ValeurCharge({ kg, type }: { kg: number | null; type: TypeCharge }) {
  if (kg === null) return <strong className="mots">Charge à définir</strong>
  if (!kg && (type === 'lest' || type === 'corps')) return <strong className="mots">Poids du corps</strong>
  return (
    <>
      <strong>
        <Roule valeur={kg}>{chargeCourte(kg, type)}</Roule>
      </strong>{' '}
      {type === 'haltere' ? 'kg/main' : 'kg'}
    </>
  )
}

function Chauffe({ e, cible, type }: { e: ExerciceSeance; cible: Cible; type: TypeCharge }) {
  const { charge: kg, reps } = e.chauffe[cible.serie]
  return (
    <div className="reglages">
      <p className="valeur">
        <ValeurCharge kg={kg} type={type} />
      </p>
      <p className="valeur">
        <strong>{reps}</strong> reps
      </p>
    </div>
  )
}

function Reglages(props: {
  s: SeanceEnCours
  e: ExerciceSeance
  cible: Cible
  agir: Props['agir']
  saisir: (quoi: 'charge' | 'reps') => void
}) {
  const { cible, agir } = props
  const serie = props.e.series[cible.serie]
  const { type, palier } = props.s.catalogue[serie.exercice]
  const kg = (sens: number) => () => {
    toucher()
    agir((x) => regler(x, cible, { charge: Math.max(0, (serie.charge ?? 0) + sens * palier) }))
  }
  const reps = (sens: number) => () => {
    toucher()
    agir((x) => regler(x, cible, { reps: Math.max(1, serie.reps + sens) }))
  }
  return (
    <div className="reglages">
      <button className="valeur" onClick={() => props.saisir('charge')} aria-label={`Charge : ${charge(serie.charge, type)}. Saisir au clavier`}>
        <ValeurCharge kg={serie.charge} type={type} />
      </button>
      <button className="valeur" onClick={() => props.saisir('reps')} aria-label={`${serie.reps} reps. Saisir au clavier`}>
        <strong>
          <Roule valeur={serie.reps}>{serie.reps}</Roule>
        </strong>{' '}
        reps
      </button>
      <div className="pas">
        <button onClick={kg(-1)} aria-label={`Enlever ${nombre(palier)} kg`} disabled={!serie.charge}>
          <Icone nom="moins" />
        </button>
        <button onClick={kg(1)} aria-label={`Ajouter ${nombre(palier)} kg`}>
          <Icone nom="plus" />
        </button>
      </div>
      <div className="pas">
        <button onClick={reps(-1)} aria-label="Une rep de moins" disabled={serie.reps <= 1}>
          <Icone nom="moins" />
        </button>
        <button onClick={reps(1)} aria-label="Une rep de plus">
          <Icone nom="plus" />
        </button>
      </div>
    </div>
  )
}

function Actions(props: {
  s: SeanceEnCours
  e: ExerciceSeance
  cible: Cible
  choisie: boolean
  enRepos: boolean
  /** Secondes de repos restantes. */
  reste: number
  principal: (action: () => void) => () => void
  valider: () => void
  devalider: () => void
  revenir: () => void
  passerRepos: () => void
  passerChauffe: () => void
  definirCharge: () => void
}) {
  const { e, cible, principal } = props
  const faite = cible.chauffe ? e.chauffe[cible.serie].faite : e.series[cible.serie].faite > 0
  if (faite)
    return (
      <div className="deux">
        <button className="secondaire" onClick={props.devalider}>
          Dévalider
        </button>
        <button className="secondaire" onClick={props.revenir}>
          C’est bon
        </button>
      </div>
    )
  // On s'échauffe pendant le repos de l'exercice précédent : cocher l'échauffement ne le coupe pas.
  if (props.enRepos && !props.choisie && !cible.chauffe)
    return estIPhone() ? (
      <div className="deux">
        <BoutonHorloge secondes={props.reste} />
        <button className="secondaire" onClick={principal(props.passerRepos)}>
          Passer le repos
        </button>
      </div>
    ) : (
      <button className="secondaire grand" onClick={principal(props.passerRepos)}>
        Passer le repos
      </button>
    )
  if (cible.chauffe)
    return (
      <div className="deux inegal">
        <button className="secondaire" onClick={props.passerChauffe}>
          Masquer
        </button>
        <button className="principal" onClick={principal(props.valider)}>
          Échauffement fait
        </button>
      </div>
    )
  if (e.series[cible.serie].charge === null)
    return (
      <button className="principal" onClick={props.definirCharge}>
        Indiquer la charge
      </button>
    )
  return (
    <button className="principal" onClick={principal(props.valider)}>
      Valider la série {cible.serie + 1}
    </button>
  )
}

function SaisieSerie(props: {
  s: SeanceEnCours
  e: ExerciceSeance
  cible: Cible
  quoi: 'charge' | 'reps'
  agir: Props['agir']
  fermer: () => void
}) {
  const { cible, quoi, agir } = props
  const serie = props.e.series[cible.serie]
  const { type, nom } = props.s.catalogue[serie.exercice]
  if (quoi === 'reps')
    return (
      <Saisie
        titre={`Reps, série ${cible.serie + 1}`}
        unite="reps"
        valeur={serie.reps}
        entier
        min={1}
        valider={(reps) => agir((x) => regler(x, cible, { reps }))}
        fermer={props.fermer}
      />
    )
  const lest = type === 'lest' || type === 'corps'
  return (
    <Saisie
      titre={serie.charge === null ? `Quelle charge pour ${nom} ?` : nom}
      unite={lest ? 'kg de lest' : type === 'haltere' ? 'kg par haltère' : 'kg'}
      valeur={serie.charge}
      min={0}
      valider={(kg) => agir((x) => regler(x, cible, { charge: kg }))}
      fermer={props.fermer}
    />
  )
}

/** Faire autre chose à la place d'un exercice : une envie, une gêne ou une machine prise. */
function Changer(props: {
  s: SeanceEnCours
  /** L'exercice choisi d'avance. */
  depart: string
  fermer: () => void
  faire: (f: (s: SeanceEnCours) => SeanceEnCours) => void
}) {
  const { s, faire } = props
  const [prise, setPrise] = useState(props.depart)
  const [catalogue, setCatalogue] = useState(false)
  const base = useBase(async () => ({
    exercices: await db.exercices.toArray(),
    historique: await db.seances.orderBy('debut').reverse().toArray(),
  }))
  const nom = (x: ExerciceSeance) => s.catalogue[x.exercice].nom
  const bloc = blocDe(s, prise)
  const aFaire = bloc.exercices.filter((x) => !x.retire && x.series.some((y) => !y.faite))
  const e = bloc.exercices.find((x) => x.prevu.id === prise)!
  const autres = aFaire.filter((x) => x !== e)
  const restantes = e.series.filter((x) => !x.faite).length
  const origine = supersetOrigine(s, prise)
  const options = [{ exercice: e.prevu.exercice, charge: e.prevu.charge }, ...e.prevu.alternatives].filter(
    (a) => a.exercice !== e.exercice,
  )
  const reporte = reporter(s)
  const apres = reporte.bloc !== s.bloc && reporte.blocs.find((b) => b.id === reporte.bloc)

  if (catalogue && base)
    return (
      <ChoixExercice
        titre={`À la place de ${nom(e)}`}
        exercices={base.exercices}
        exclure={[e.exercice]}
        fermer={props.fermer}
        choisir={(x) => faire((y) => remplacerPar(y, prise, x, base.historique as Seance[]))}
      />
    )

  return (
    <Feuille titre={aFaire.length > 1 ? 'Quel exercice changer ?' : `Changer ${nom(e)}`} fermer={props.fermer}>
      {aFaire.length > 1 && (
        <Segments
          nom="Exercice à changer"
          valeur={prise}
          options={aFaire.map((x): [string, string] => [x.prevu.id, nom(x)])}
          choisir={setPrise}
        />
      )}
      <p className="apercu">
        {commence(e)
          ? `Tes séries déjà faites sont gardées, ${restantes > 1 ? `les ${restantes} restantes changent` : 'la dernière change'}.`
          : 'Pour aujourd’hui seulement : le programme ne change pas.'}
      </p>
      <ul className="choix">
        {origine && (
          <li>
            <button onClick={() => faire((x) => reunir(x, prise))}>
              <b>La machine est libre</b>
              <span>Reprendre en superset avec {origine.exercices.filter(visible).map(nom).join(' + ')}</span>
            </button>
          </li>
        )}
        {autres.length > 0 && (
          <li>
            <button onClick={() => faire((x) => separer(x, prise, Date.now()))}>
              <b>Faire {nom(e)} après</b>
              <span>{autres.map(nom).join(' + ')} continue seul, avec {dureeRepos(bloc.repos)} de repos</span>
            </button>
          </li>
        )}
        {options.map((a) => {
          const ex = s.catalogue[a.exercice]
          const derniere = e.dernieres[a.exercice]
          return (
            <li key={a.exercice}>
              <button onClick={() => faire((x) => remplacer(x, prise, a.exercice))}>
                <b>Remplacer par {ex.nom}</b>
                <span>
                  {derniere
                    ? `Dernière fois : ${resume(derniere.series, ex.type)}`
                    : a.charge === null
                      ? 'Charge à définir'
                      : `Prévu : ${charge(a.charge, ex.type)}`}
                </span>
              </button>
            </li>
          )
        })}
        <li>
          <button onClick={() => setCatalogue(true)} disabled={!base}>
            <b>Choisir un autre exercice</b>
            <span>Tout le catalogue, ou un nouveau</span>
          </button>
        </li>
        {apres && (
          <li>
            <button onClick={() => faire(reporter)}>
              <b>{autres.length ? 'Reporter les deux' : 'Reporter à plus tard'}</b>
              <span>Faire d’abord : {apres.exercices.filter(visible).map(nom).join(' + ')}</span>
            </button>
          </li>
        )}
      </ul>
    </Feuille>
  )
}

function Plan(props: {
  s: SeanceEnCours
  agir: Props['agir']
  fermer: () => void
  allerA: (bloc: string) => void
  noter: () => void
  terminer: () => void
}) {
  const { s } = props
  const enVite = presse(s)
  const facultatifs = s.blocs.some((b) => b.exercices.some((e) => e.prevu.facultatif && e.series.some((x) => !x.faite)))
  return (
    <Feuille titre={s.legere ? `${s.nom}, semaine légère` : s.nom} fermer={props.fermer}>
      <ol className="plan">
        {s.blocs.map((b) => {
          const presents = b.exercices.filter(visible)
          return (
            <li key={b.id}>
              <button
                onClick={() => props.allerA(b.id)}
                className={b.id === s.bloc ? 'actuel' : blocFini(b) ? 'fait' : ''}
                disabled={!presents.length}
              >
                {(presents.length ? presents : b.exercices).map((e) => (
                  <span key={e.prevu.id} className="ligne">
                    <span>
                      {s.catalogue[e.exercice].nom}
                      {e.prevu.facultatif && <small> facultatif</small>}
                    </span>
                    <span className="compte">
                      {e.retire && !commence(e) ? 'retiré' : `${e.series.filter((x) => x.faite).length}/${e.series.length}`}
                    </span>
                  </span>
                ))}
              </button>
            </li>
          )
        })}
      </ol>
      <div className="feuille-actions">
        {(facultatifs || enVite) && (
          <button className="secondaire" onClick={() => props.agir((x) => presser(x, !enVite))}>
            {enVite ? 'Remettre les facultatifs' : 'Je suis pressé'}
          </button>
        )}
        <button className="secondaire" onClick={props.noter}>
          {s.note ? 'Modifier la note de séance' : 'Noter la séance'}
        </button>
        <button className="secondaire" onClick={props.terminer}>
          Terminer la séance
        </button>
      </div>
    </Feuille>
  )
}

function Fin(props: {
  s: SeanceEnCours
  maintenant: number
  cloturer: () => void
  supprimer: () => void
  noter: (note: string) => void
  revenir: () => void
}) {
  const { s } = props
  const [confirmer, setConfirmer] = useState(false)
  const { faites, total } = compter(s)
  const derniere = derniereValidee(s)?.faite ?? props.maintenant
  const complete = faites === total
  const passees = useBase(() => db.seances.orderBy('debut').toArray())
  const records = recordsDuJour(s)
  const kilos = Math.round(tonnage(s))
  // Comparée à la dernière séance normale du même jour : une semaine légère fausserait l'écart.
  const reference = !s.legere && passees?.findLast((x) => x.modele === s.modele && !x.legere)
  const ecart = reference && complete ? kilos - Math.round(tonnage(reference)) : 0
  const franchis = passees && faites ? paliersFranchis(passees, terminer(s, props.maintenant), props.maintenant) : []
  return (
    <div className="ecran">
      <main className="corps fin">
        {complete && <Eclats />}
        <h1>{complete ? 'Séance terminée' : 'Terminer la séance ?'}</h1>
        <p>
          {s.nom}, {dateCourte(s.debut)}
        </p>
        <dl>
          <div>
            <dt>Durée</dt>
            <dd>{dureeSeance(derniere - s.debut)}</dd>
          </div>
          <div>
            <dt>Séries faites</dt>
            <dd>
              <Compte valeur={faites} dire={(n) => `${Math.round(n)}`} /> sur {total}
            </dd>
          </div>
          {kilos > 0 && (
            <div>
              <dt>
                Poids soulevé
                {ecart > 0 && <small>{nombre(ecart)} kg de plus que la dernière fois</small>}
              </dt>
              <dd>
                <Compte valeur={kilos} dire={(n) => nombre(Math.round(n))} /> kg
              </dd>
            </div>
          )}
        </dl>
        {(records.length > 0 || franchis.length > 0) && (
          <ul className="gains">
            {records.map((r) => (
              <li key={r.exercice}>
                <Icone nom="trophee" />
                <p>
                  <b>{s.catalogue[r.exercice].nom}</b>
                  Record : {direRecord(r, s.catalogue[r.exercice].type)}
                </p>
              </li>
            ))}
            {franchis.map((p) => (
              <li key={p.nom}>
                <Icone nom="palier" />
                <p>
                  <b>Palier franchi</b>
                  {p.nom} : {nombre(p.atteint)} {p.unite}
                </p>
              </li>
            ))}
          </ul>
        )}
        {faites < total && faites > 0 && <p>Les séries non faites ne seront pas comptées.</p>}
        {!faites && <p>Aucune série n’est validée : il n’y a rien à enregistrer.</p>}
        <label className="zone-note">
          Note de séance
          <textarea
            rows={3}
            defaultValue={s.note}
            placeholder="Facultative : forme, sommeil, contexte"
            onChange={(e) => props.noter(e.target.value)}
          />
        </label>
      </main>
      <footer className="dock">
        <div className="deux">
          <button className="discret" onClick={() => setConfirmer(true)}>
            Supprimer
          </button>
          <button className="discret" onClick={props.revenir}>
            Revenir à la séance
          </button>
        </div>
        <button className="principal" onClick={props.cloturer} disabled={!faites}>
          Enregistrer la séance
        </button>
      </footer>
      {confirmer && (
        <Confirmer
          titre="Supprimer cette séance ?"
          texte={`${faites ? `Les ${faites} séries validées seront perdues.` : 'Aucune série n’est validée.'} Les séances précédentes ne changent pas.`}
          action="Supprimer la séance"
          confirmer={props.supprimer}
          fermer={() => setConfirmer(false)}
        />
      )}
    </div>
  )
}
