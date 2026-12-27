import { type ReactNode, useState } from 'react'
import { Confirmer, Icone, Liste, Saisie, Segments, useBase, useReglage } from '../composants'
import { db, jourLocal } from '../db'
import { charge, dateCourte, dateLongue, dureeSeance, nombre, resume } from '../format'
import { Anneau } from '../effets'
import {
  dansSemaine,
  exercicesFaits,
  lundi,
  type Mesure,
  paliers,
  type Point,
  pointsDe,
  record,
  regularite,
  seriesParMuscle,
} from '../suivi'
import type { Muscle, Seance, TypeCharge } from '../types'
import { Courbe } from './Courbe'
import { Retour } from './Programme'

interface Props {
  /** « #/suivi », « #/suivi/exercices », « #/suivi/exercices/presse », « #/suivi/poids » ou « #/suivi/seances/… ». */
  route: string
  maintenant: number
  ecrire: (p: PromiseLike<unknown>) => void
  avis: ReactNode
  onglets: ReactNode
}
type Onglet = 'semaine' | 'exercices' | 'poids' | 'paliers'

const lire = async () => {
  const [seances, modeles, exercices, poids] = await Promise.all([
    db.seances.orderBy('debut').toArray(),
    db.modeles.toArray(),
    db.exercices.toArray(),
    db.poids.orderBy('date').toArray(),
  ])
  const muscleDe = Object.fromEntries(exercices.map((e) => [e.id, e.muscle]))
  const auProgramme = new Set(modeles.flatMap((m) => m.blocs.flatMap((b) => b.exercices.map((p) => muscleDe[p.exercice]))))
  return { seances, poids, auProgramme }
}

export function Suivi(props: Props) {
  const donnees = useBase(lire)
  if (!donnees) return null
  const { seances } = donnees
  const [, , page, id] = props.route.split('/')

  if (page === 'exercices' && id) {
    const points = pointsDe(seances, id)
    if (points.length) return <DetailExercice {...props} points={points} nom={nomDe(seances, id)} key={id} />
  }
  if (page === 'seances' && id) {
    const seance = seances.find((s) => s.id === id)
    if (seance) return <DetailSeance {...props} s={seance} />
  }
  const onglet: Onglet = page === 'exercices' || page === 'poids' || page === 'paliers' ? page : 'semaine'
  const segments = (
    <>
      <h1 className="titre-page">Suivi</h1>
      <Segments
        nom="Vue du suivi"
        valeur={onglet}
        options={[
          ['semaine', 'Semaine'],
          ['exercices', 'Exercices'],
          ['poids', 'Poids'],
          ['paliers', 'Paliers'],
        ]}
        choisir={(v) => location.replace(v === 'semaine' ? '#/suivi' : `#/suivi/${v}`)}
      />
    </>
  )
  if (onglet === 'poids') return <Pesees {...props} poids={donnees.poids} segments={segments} />
  return (
    <div className="ecran">
      {props.avis}
      <main className="corps">
        {segments}
        {onglet === 'semaine' ? (
          <Semaine seances={seances} auProgramme={donnees.auProgramme} maintenant={props.maintenant} />
        ) : onglet === 'paliers' ? (
          <Paliers seances={seances} maintenant={props.maintenant} />
        ) : (
          <Exercices seances={seances} />
        )}
      </main>
      {props.onglets}
    </div>
  )
}

const nomDe = (seances: Seance[], id: string) => seances.findLast((s) => s.catalogue[id])!.catalogue[id].nom
const nombreFaites = (s: Seance) => s.blocs.flatMap((b) => b.exercices.flatMap((e) => e.series)).filter((x) => x.faite).length

// --- Semaine ---

function Semaine(props: { seances: Seance[]; auProgramme: Set<Muscle>; maintenant: number }) {
  const [recul, setRecul] = useState(0)
  const debut = lundi(props.maintenant, -recul)
  const faites = dansSemaine(props.seances, debut)
  const parMuscle = seriesParMuscle(faites)
  // Les muscles au programme restent affichés à zéro : c'est là que se voit un oubli.
  const muscles = [...new Set([...props.auProgramme, ...parMuscle.keys()])].sort(
    (a, b) => (parMuscle.get(b) ?? 0) - (parMuscle.get(a) ?? 0),
  )
  const max = Math.max(12, ...parMuscle.values())
  const total = [...parMuscle.values()].reduce((a, b) => a + b, 0)
  return (
    <>
      <div className="semaine-nav">
        <button className="carre" onClick={() => setRecul(recul + 1)} aria-label="Semaine précédente">
          <Icone nom="retour" />
        </button>
        <h2>{recul === 0 ? 'Cette semaine' : `Semaine du ${dateCourte(debut).replace('lun. ', '')}`}</h2>
        <button className="carre" onClick={() => setRecul(recul - 1)} disabled={!recul} aria-label="Semaine suivante">
          <Icone nom="suite" />
        </button>
      </div>
      {faites.length ? (
        <ul className="lignes">
          {faites.map((s) => (
            <li key={s.id}>
              <a href={`#/suivi/seances/${s.id}`}>
                <b>{s.nom}</b>
                <span>
                  {dateCourte(s.debut)} · {dureeSeance(s.fin - s.debut)} · {nombreFaites(s)} séries
                  {s.legere && ' · légère'}
                </span>
              </a>
              <Icone nom="suite" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="vide">Aucune séance {recul ? 'cette semaine-là' : 'cette semaine pour l’instant'}.</p>
      )}
      {total > 0 && (
        <>
          <h2 className="sous-titre">{total} séries par muscle</h2>
          <dl className="barres">
            {muscles.map((m) => {
              const n = parMuscle.get(m) ?? 0
              return (
                <div key={m}>
                  <dt>{m}</dt>
                  <dd>
                    <i style={{ width: `${(n / max) * 100}%` }} />
                    <b>{n}</b>
                  </dd>
                </div>
              )
            })}
          </dl>
        </>
      )}
    </>
  )
}

// --- Paliers ---

function Paliers({ seances, maintenant }: { seances: Seance[]; maintenant: number }) {
  const { actuelle, meilleure } = regularite(seances, maintenant)
  return (
    <>
      <p className="serie-semaines">
        <b>{actuelle}</b>
        <span>
          semaine{actuelle > 1 ? 's' : ''} d’affilée
          {meilleure > actuelle && `, ${meilleure} au mieux`}
        </span>
      </p>
      <ul className="paliers">
        {paliers(seances, maintenant).map((p) => (
          <li key={p.nom}>
            <Anneau part={p.prochain ? p.valeur / p.prochain : 1}>
              <b>{nombre(p.valeur)}</b>
            </Anneau>
            <p>
              <b>{p.nom}</b>
              {p.prochain
                ? `Encore ${nombre(p.prochain - p.valeur)} pour atteindre ${nombre(p.prochain)} ${p.unite}`
                : 'Tous les paliers sont franchis'}
              {p.atteint > 0 && <small>Dernier franchi : {nombre(p.atteint)}</small>}
            </p>
          </li>
        ))}
      </ul>
      <p className="vide">Une semaine légère compte dans la série. Se reposer fait partie de l’entraînement.</p>
    </>
  )
}

// --- Exercices ---

function Exercices({ seances }: { seances: Seance[] }) {
  const faits = exercicesFaits(seances)
  if (!faits.length)
    return <p className="vide">Tes exercices apparaîtront ici après ta première séance enregistrée.</p>
  const lestes = faits
    .filter((e) => e.dernier.type === 'lest')
    .map((e) => ({ ...e, meilleur: record(pointsDe(seances, e.id), 'rm')! }))
    .sort((a, b) => b.meilleur.rm! - a.meilleur.rm!)
  return (
    <>
      {lestes.length > 0 && <Objectif nom={lestes[0].nom} rm={lestes[0].meilleur.rm!} />}
      <ul className="lignes">
        {faits.map(({ id, nom, dernier }) => (
          <li key={id}>
            <a href={`#/suivi/exercices/${id}`}>
              <b>{nom}</b>
              <span>
                {resume(dernier.series, dernier.type)} · {dateCourte(dernier.le)}
              </span>
            </a>
            <Icone nom="suite" />
          </li>
        ))}
      </ul>
    </>
  )
}

/** Progression vers le lest visé aux tractions. */
function Objectif({ nom, rm }: { nom: string; rm: number }) {
  const [objectif, setObjectif] = useReglage('objectifLest', 100)
  const [ouvert, setOuvert] = useState(false)
  if (objectif === undefined) return null
  const actuel = Math.round(rm)
  return (
    <section className="objectif-lest">
      <h2>{nom}</h2>
      <p>
        1RM estimé <b>+{nombre(actuel)} kg</b> de lest, objectif +{nombre(objectif)} kg
      </p>
      <div
        className="jauge"
        role="meter"
        aria-label={`Progression vers +${nombre(objectif)} kg`}
        aria-valuemin={0}
        aria-valuemax={objectif}
        aria-valuenow={actuel}
      >
        <i style={{ width: `${Math.min(100, Math.max(0, (actuel / objectif) * 100))}%` }} />
      </div>
      <button className="discret" onClick={() => setOuvert(true)}>
        Changer l’objectif
      </button>
      {ouvert && (
        <Saisie
          titre="Objectif de lest"
          unite="kg"
          valeur={objectif}
          min={1}
          valider={setObjectif}
          fermer={() => setOuvert(false)}
        />
      )}
    </section>
  )
}

const kilos = (n: number) => `${nombre(Math.round(n * 10) / 10)}\u00a0kg`
const signe = (n: number, type: TypeCharge) => (type === 'lest' && n >= 0 ? `+${kilos(n)}` : kilos(n))

/** Ce que mesure chaque courbe, selon le type d'exercice. */
function mesures(type: TypeCharge): { cle: Mesure; nom: string; record: string; dire: (p: Point) => string }[] {
  if (type === 'corps')
    return [
      { cle: 'reps', nom: 'Reps max', record: 'Meilleure série', dire: (p) => `${p.reps} reps` },
      { cle: 'volume', nom: 'Total', record: 'Meilleur total', dire: (p) => `${p.volume} reps` },
      { cle: 'charge', nom: 'Lest', record: 'Lest le plus lourd', dire: (p) => charge(p.charge, type) },
    ]
  const main = type === 'haltere' ? '/main' : ''
  return [
    { cle: 'charge', nom: 'Charge', record: 'Charge la plus lourde', dire: (p) => charge(p.charge, type) },
    { cle: 'rm', nom: '1RM estimé', record: 'Meilleur 1RM estimé', dire: (p) => signe(p.rm!, type) + main },
    { cle: 'volume', nom: 'Volume', record: 'Plus gros volume', dire: (p) => kilos(Math.round(p.volume)) },
  ]
}

function DetailExercice(props: Props & { points: Point[]; nom: string }) {
  const { type } = props.points.at(-1)!
  const [mesure, setMesure] = useState<Mesure>(type === 'corps' ? 'reps' : 'charge')
  // Lourd le lundi et léger le vendredi donneraient une courbe en dents de scie : on peut les séparer.
  const seances = [...new Set(props.points.map((x) => x.seance))]
  const [filtre, setFiltre] = useState('')
  const points = props.points.filter((x) => !filtre || x.seance === filtre)
  const [choix, setChoix] = useState<number | null>(null)
  const choisi = choix ?? points.length - 1
  const toutes = mesures(type).filter((m) => m.cle !== 'charge' || type !== 'corps' || points.some((p) => p.charge))
  const m = toutes.find((x) => x.cle === mesure)!
  const p = points[choisi]
  return (
    <div className="ecran">
      <Retour vers="#/suivi/exercices" titre="Exercices" />
      {props.avis}
      <main className="corps">
        <h1 className="titre-page">{props.nom}</h1>
        {type === 'lest' && <Objectif nom="Objectif" rm={record(props.points, 'rm')!.rm!} />}
        {seances.length > 1 && (
          <Liste
            nom="Séances"
            valeur={filtre}
            options={[['', 'Toutes'], ...seances.map((x): [string, string] => [x, x])]}
            changer={(v) => {
              setFiltre(v)
              setChoix(null)
            }}
          />
        )}
        <Segments
          nom="Mesure"
          valeur={mesure}
          options={toutes.map((x): [Mesure, string] => [x.cle, x.nom])}
          choisir={setMesure}
        />
        <p className="lecture" aria-live="polite">
          <b>{m.dire(p)}</b>
          <span>
            {dateCourte(p.le)}, {p.seance}
          </span>
        </p>
        <Courbe
          key={mesure + filtre}
          points={points.map((x) => ({ x: x.le, y: x[mesure] ?? 0 }))}
          choisi={choisi}
          choisir={setChoix}
          format={nombre}
          description={`${m.nom}, ${points.length} séances. Dernière valeur : ${m.dire(points.at(-1)!)}. Le détail est dans la liste des séances.`}
        />
        {points.length === 1 && <p className="vide">La courbe se dessinera à partir de la deuxième séance.</p>}

        <h2 className="sous-titre">Records</h2>
        <dl className="records">
          {toutes.map((x) => {
            const r = record(points, x.cle)!
            return (
              <div key={x.cle}>
                <dt>
                  {x.record}
                  <small>{dateCourte(r.le)}</small>
                </dt>
                <dd>{x.dire(r)}</dd>
              </div>
            )
          })}
        </dl>

        <h2 className="sous-titre">{points.length > 1 ? `${points.length} séances` : 'Séance'}</h2>
        <ul className="lignes">
          {points.toReversed().map((x) => (
            <li key={x.id}>
              <a href={`#/suivi/seances/${x.id}`}>
                <b>{resume(x.series, type)}</b>
                <span>
                  {dateCourte(x.le)}
                  {x.rm !== null && ` · 1RM ${signe(x.rm, type)}`}
                  {type !== 'corps' && ` · volume ${kilos(Math.round(x.volume))}`}
                </span>
              </a>
              <Icone nom="suite" />
            </li>
          ))}
        </ul>
      </main>
      {props.onglets}
    </div>
  )
}

// --- Séance passée ---

function DetailSeance({ s, avis, onglets, ecrire }: Props & { s: Seance }) {
  const [supprimer, setSupprimer] = useState(false)
  const exercices = s.blocs
    .flatMap((b) => b.exercices)
    .flatMap((e) => {
      // Un exercice remplacé en route apparaît sous ses deux noms, chacun avec ses séries.
      const ids = [...new Set(e.series.filter((x) => x.faite).map((x) => x.exercice))]
      return ids.map((id) => ({ cle: e.prevu.id + id, ex: s.catalogue[id], series: e.series.filter((x) => x.faite && x.exercice === id) }))
    })
  return (
    <div className="ecran">
      <header className="entete">
        <button className="carre" onClick={() => history.back()} aria-label="Retour">
          <Icone nom="retour" />
        </button>
        <p className="date">{dateLongue(s.debut)}</p>
      </header>
      {avis}
      <main className="corps">
        <h1 className="titre-page">{s.nom}</h1>
        <p className="bilan-seance">
          {dureeSeance(s.fin - s.debut)}, {nombreFaites(s)} séries, {nombre(s.poids)} kg de poids de corps
          {s.legere && ', semaine légère'}
        </p>
        {s.note && <p className="note">{s.note}</p>}
        <ul className="lignes detail">
          {exercices.map(({ cle, ex, series }) => (
            <li key={cle}>
              <div>
                <b>{ex.nom}</b>
                <span>{resume(series.map((x) => ({ charge: x.charge ?? 0, reps: x.reps })), ex.type)}</span>
                {s.douleurs?.includes(ex.id) && <span className="signal">Douleur signalée</span>}
                {series.map((x, i) => x.note && <span key={i}>Série {i + 1} : {x.note}</span>)}
              </div>
            </li>
          ))}
        </ul>
        <div className="actions-page separe">
          <button className="secondaire danger" onClick={() => setSupprimer(true)}>
            Supprimer cette séance
          </button>
        </div>
      </main>
      {onglets}
      {supprimer && (
        <Confirmer
          titre="Supprimer cette séance ?"
          texte={`Les ${nombreFaites(s)} séries du ${dateLongue(s.debut)} disparaîtront du suivi et des records. C’est définitif.`}
          action="Supprimer la séance"
          fermer={() => setSupprimer(false)}
          confirmer={() => {
            ecrire(db.seances.delete(s.id))
            location.hash = '/suivi'
          }}
        />
      )}
    </div>
  )
}

// --- Poids de corps ---

function Pesees(props: Props & { poids: { date: string; kg: number }[]; segments: ReactNode }) {
  const { poids, ecrire } = props
  const [choix, setChoix] = useState<number | null>(null)
  const [ouvert, setOuvert] = useState(false)
  const [aSupprimer, setASupprimer] = useState<{ date: string; kg: number } | null>(null)
  const choisi = Math.min(choix ?? poids.length - 1, poids.length - 1)
  // Midi, pour rester dans la bonne journée quel que soit le fuseau.
  const heure = (date: string) => new Date(`${date}T12:00`).getTime()
  return (
    <div className="ecran">
      {props.avis}
      <main className="corps">
        {props.segments}
        {poids.length ? (
          <>
            <p className="lecture" aria-live="polite">
              <b>{nombre(poids[choisi].kg)} kg</b>
              <span>{dateCourte(heure(poids[choisi].date))}</span>
            </p>
            <Courbe
              points={poids.map((p) => ({ x: heure(p.date), y: p.kg }))}
              choisi={choisi}
              choisir={setChoix}
              format={nombre}
              description={`Poids de corps, ${poids.length} pesées. Le détail est dans la liste.`}
            />
            <ul className="lignes">
              {poids.toReversed().map((p) => (
                <li key={p.date} className="pesee">
                  <span>{dateCourte(heure(p.date))}</span>
                  <b>{nombre(p.kg)} kg</b>
                  <button
                    className="carre"
                    // La dernière pesée sert au 1RM des tractions : il en faut toujours une.
                    disabled={poids.length === 1}
                    onClick={() => setASupprimer(p)}
                    aria-label={`Supprimer la pesée du ${dateCourte(heure(p.date))}`}
                  >
                    <Icone nom="croix" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="vide">Aucune pesée enregistrée.</p>
        )}
      </main>
      <footer className="dock">
        <button className="principal" onClick={() => setOuvert(true)}>
          Ajouter une pesée
        </button>
      </footer>
      {props.onglets}
      {ouvert && (
        <Saisie
          titre="Poids d’aujourd’hui"
          unite="kg"
          valeur={poids.at(-1)?.kg ?? null}
          min={30}
          valider={(kg) => {
            setChoix(null)
            ecrire(db.poids.put({ date: jourLocal(), kg }))
          }}
          fermer={() => setOuvert(false)}
        />
      )}
      {aSupprimer && (
        <Confirmer
          titre="Supprimer cette pesée ?"
          texte={`${nombre(aSupprimer.kg)} kg, ${dateLongue(heure(aSupprimer.date))}.`}
          action="Supprimer la pesée"
          fermer={() => setASupprimer(null)}
          confirmer={() => {
            setASupprimer(null)
            ecrire(db.poids.delete(aSupprimer.date))
          }}
        />
      )}
    </div>
  )
}
