import { type ReactNode, useState } from 'react'
import { chauffeInadaptee, degressive, echauffement } from '../calculs'
import { Champ, Compteur, Confirmer, Icone, Liste, Saisie } from '../composants'
import {
  blocContenant,
  chargeInitiale,
  degrouper,
  dupliquerExercice,
  grouper,
  modifier,
  modifierBloc,
  supprimerExercice,
  trouver,
} from '../edition'
import { charge, dureeRepos, nombre } from '../format'
import { perte } from '../seance'
import { type ChargeReps, type Exercice, type Modele, type Muscle, MUSCLES, type Prevu, type Protocole } from '../types'
import { ChoixExercice, TYPES } from './ChoixExercice'
import { Retour } from './Programme'

const PROTOCOLES: [Protocole['type'], string][] = [
  ['aucun', 'Aucun'],
  ['leger', 'Léger : 50 % × 8'],
  ['modere', 'Modéré : 50 % × 8, 75 % × 4'],
  ['lourd', 'Lourd : 50 % × 8, 75 % × 4, 90 % × 2'],
  ['lest', 'Tractions lestées : corps × 5, ½ lest × 3'],
  ['perso', 'Personnalisé'],
]

/** Ce qui est en train d'être saisi au clavier. */
type Ouvert =
  | { quoi: 'exercice' | 'alternative' | 'charge' | 'palier' | 'supprimer' }
  | { quoi: 'chargeAlternative' | 'chauffe'; rang: number }

/** Tous les réglages d'un exercice dans une séance du programme. */
export function Emplacement(props: {
  modele: Modele
  id: string
  exercices: Exercice[]
  catalogue: Record<string, Exercice>
  poids: number
  editer: (f: (m: Modele) => Modele) => void
  editerExercice: (id: string, champs: Partial<Exercice>) => void
  avis: ReactNode
  onglets: ReactNode
}) {
  const { modele: m, id, catalogue } = props
  const [ouvert, setOuvert] = useState<Ouvert | null>(null)
  const p = trouver(m, id)
  if (!p) return null
  const bloc = blocContenant(m, id)!
  const rang = m.blocs.indexOf(bloc)
  const e = catalogue[p.exercice]
  const fermer = () => setOuvert(null)

  const regler = (f: (p: Prevu) => Partial<Prevu>) => props.editer((x) => modifier(x, id, f))
  const reglerCharge = (f: (kg: number | null) => number | null) =>
    regler((x) => ({ charge: f(x.charge), chargeLe: Date.now() }))
  const reglerExercice = (champs: Partial<Exercice>) => props.editerExercice(e.id, champs)
  const reglerAlternative = (i: number, kg: number | null) =>
    regler((x) => ({ alternatives: x.alternatives.with(i, { ...x.alternatives[i], charge: kg, chargeLe: Date.now() }) }))

  const series = echauffement(p.echauffement, p.charge, e.palier)
  const reglerChauffe = (f: (s: ChargeReps[]) => ChargeReps[]) =>
    regler((x) => (x.echauffement.type === 'perso' ? { echauffement: { type: 'perso', series: f(x.echauffement.series) } } : {}))
  const changerChauffe = (i: number, champs: Partial<ChargeReps>) => reglerChauffe((s) => s.with(i, { ...s[i], ...champs }))
  const inadaptee = chauffeInadaptee(p.echauffement, p.charge, e.type, props.poids)
  const precedent = m.blocs[rang - 1]
  const noms = (liste: Prevu[]) => liste.map((x) => catalogue[x.exercice].nom).join(' + ')

  return (
    <div className="ecran">
      <Retour vers={`#/programme/${m.id}`} titre={m.nom} />
      {props.avis}
      <main className="corps">
        <div className="fiche-titre">
          <h1>{e.nom}</h1>
          <button className="discret" onClick={() => setOuvert({ quoi: 'exercice' })}>
            Changer
          </button>
        </div>

        <Compteur
          nom="Séries"
          valeur={`${p.series}`}
          moins={p.series > 1 && (() => regler((x) => ({ series: Math.max(1, x.series - 1) })))}
          plus={p.series < 20 && (() => regler((x) => ({ series: x.series + 1 })))}
        />
        <Compteur
          nom="Reps, minimum"
          valeur={`${p.reps[0]}`}
          moins={p.reps[0] > 1 && (() => regler((x) => ({ reps: [Math.max(1, x.reps[0] - 1), x.reps[1]] })))}
          plus={() => regler((x) => ({ reps: [x.reps[0] + 1, Math.max(x.reps[1], x.reps[0] + 1)] }))}
        />
        <Compteur
          nom="Reps, maximum"
          valeur={`${p.reps[1]}`}
          moins={
            p.reps[1] > 1 &&
            (() => regler((x) => ({ reps: [Math.min(x.reps[0], Math.max(1, x.reps[1] - 1)), Math.max(1, x.reps[1] - 1)] })))
          }
          plus={() => regler((x) => ({ reps: [x.reps[0], x.reps[1] + 1] }))}
        />
        <Compteur
          nom="Charge"
          valeur={charge(p.charge, e.type)}
          moins={!!p.charge && (() => reglerCharge((kg) => Math.max(0, (kg ?? 0) - e.palier)))}
          plus={() => reglerCharge((kg) => (kg ?? 0) + e.palier)}
          saisir={() => setOuvert({ quoi: 'charge' })}
        />
        <Compteur
          nom="Décharge par série"
          valeur={perte(p, e.type) ? `−${perte(p, e.type)} %` : 'Aucune'}
          moins={perte(p, e.type) > 0 && (() => regler((x) => ({ degressif: Math.max(0, perte(x, e.type) - 5) })))}
          plus={perte(p, e.type) < 40 && (() => regler((x) => ({ degressif: Math.min(40, perte(x, e.type) + 5) })))}
        />
        {!!p.charge && p.series > 1 && perte(p, e.type) > 0 && (
          <p className="apercu">
            {Array.from({ length: p.series }, (_, i) => charge(degressive(p.charge, i, perte(p, e.type), e, props.poids), e.type)).join(', ')}
          </p>
        )}
        <Compteur
          nom={bloc.exercices.length > 1 ? 'Repos après le tour' : 'Repos'}
          valeur={dureeRepos(bloc.repos)}
          moins={
            bloc.repos > 0 &&
            (() => props.editer((x) => modifierBloc(x, id, (b) => ({ repos: Math.max(0, b.repos - 15) }))))
          }
          plus={() => props.editer((x) => modifierBloc(x, id, (b) => ({ repos: b.repos + 15 })))}
        />
        <label className="champ">
          <span>Facultatif</span>
          <input
            type="checkbox"
            role="switch"
            checked={p.facultatif}
            onChange={(ev) => regler(() => ({ facultatif: ev.target.checked }))}
          />
        </label>
        <Champ
          nom="Consigne"
          valeur={p.consigne}
          aide="Garder 2 reps en réserve"
          changer={(consigne) => regler(() => ({ consigne }))}
        />

        <h2>Échauffement</h2>
        <Liste
          nom="Protocole"
          valeur={p.echauffement.type}
          options={PROTOCOLES}
          changer={(type) =>
            // En personnalisé, on part des séries calculées plutôt que d'une page blanche.
            regler(() => ({ echauffement: type === 'perso' ? { type, series } : { type } }))
          }
        />
        {p.echauffement.type === 'perso' ? (
          <>
            {p.echauffement.series.map((s, i) => (
              <div key={i} className="chauffe-perso">
                <Compteur
                  nom={`Série ${i + 1}`}
                  valeur={charge(s.charge, e.type)}
                  moins={s.charge > 0 && (() => changerChauffe(i, { charge: Math.max(0, s.charge - e.palier) }))}
                  plus={() => changerChauffe(i, { charge: s.charge + e.palier })}
                  saisir={() => setOuvert({ quoi: 'chauffe', rang: i })}
                />
                <Compteur
                  nom="Reps"
                  valeur={`× ${s.reps}`}
                  moins={s.reps > 1 && (() => changerChauffe(i, { reps: s.reps - 1 }))}
                  plus={() => changerChauffe(i, { reps: s.reps + 1 })}
                />
                <button className="discret" onClick={() => reglerChauffe((x) => x.toSpliced(i, 1))}>
                  Retirer la série {i + 1}
                </button>
              </div>
            ))}
            <button
              className="secondaire"
              onClick={() => reglerChauffe((x) => [...x, x.at(-1) ?? { charge: 0, reps: 5 }])}
            >
              Ajouter une série d’échauffement
            </button>
            {inadaptee && (
              <p className="signal">
                <Icone nom="alerte" />
                Échauffement {inadaptee} pour {charge(p.charge, e.type)}
              </p>
            )}
          </>
        ) : (
          p.echauffement.type !== 'aucun' && (
            <p className="apercu">
              {series.length
                ? series.map((s) => `${charge(s.charge, e.type)} × ${s.reps}`).join(', ')
                : 'Se calculera dès que la charge sera définie.'}
            </p>
          )
        )}

        <h2>Si la machine est prise</h2>
        {p.alternatives.map((a, i) => {
          const ex = catalogue[a.exercice]
          return (
            <div key={a.exercice} className="chauffe-perso">
              <Compteur
                nom={ex.nom}
                valeur={charge(a.charge, ex.type)}
                moins={!!a.charge && (() => reglerAlternative(i, Math.max(0, a.charge! - ex.palier)))}
                plus={() => reglerAlternative(i, (a.charge ?? 0) + ex.palier)}
                saisir={() => setOuvert({ quoi: 'chargeAlternative', rang: i })}
              />
              <button
                className="discret"
                onClick={() => regler((x) => ({ alternatives: x.alternatives.filter((y) => y.exercice !== a.exercice) }))}
              >
                Retirer {ex.nom}
              </button>
            </div>
          )
        })}
        <button className="secondaire" onClick={() => setOuvert({ quoi: 'alternative' })}>
          Ajouter une alternative
        </button>

        <h2>Superset</h2>
        <div className="actions-page">
          {bloc.exercices.length > 1 && (
            <>
              <p>
                Enchaîné avec {noms(bloc.exercices.filter((x) => x.id !== id))}. Le repos vient à la fin du tour.
              </p>
              <button className="secondaire" onClick={() => props.editer((x) => degrouper(x, id))}>
                Sortir du superset
              </button>
            </>
          )}
          {precedent && bloc.exercices[0].id === id && (
            <button className="secondaire" onClick={() => props.editer((x) => grouper(x, id))}>
              Enchaîner avec {noms(precedent.exercices)}
            </button>
          )}
          {!precedent && bloc.exercices.length < 2 && (
            <p>C’est le premier exercice. Pour un superset, ouvre celui qui doit s’enchaîner après lui.</p>
          )}
        </div>

        <h2>L’exercice lui-même</h2>
        <p className="apercu">Ces réglages valent pour toutes les séances où il apparaît.</p>
        <Champ nom="Nom" valeur={e.nom} changer={(nom) => nom && reglerExercice({ nom })} />
        <Liste
          nom="Muscle"
          valeur={e.muscle}
          options={MUSCLES.map((x): [Muscle, string] => [x, x])}
          changer={(muscle) => reglerExercice({ muscle })}
        />
        <Liste nom="Charge" valeur={e.type} options={TYPES} changer={(type) => reglerExercice({ type })} />
        <Compteur
          nom="Palier de charge"
          valeur={`${nombre(e.palier)} kg`}
          moins={e.palier > 0.5 && (() => reglerExercice({ palier: e.palier - 0.5 }))}
          plus={() => reglerExercice({ palier: e.palier + 0.5 })}
          saisir={() => setOuvert({ quoi: 'palier' })}
        />
        <Champ nom="Note" valeur={e.note} aide="Siège cran 4" changer={(note) => reglerExercice({ note })} />

        <div className="actions-page separe">
          <button
            className="secondaire"
            onClick={() => {
              props.editer((x) => dupliquerExercice(x, id))
              location.hash = `/programme/${m.id}`
            }}
          >
            Dupliquer dans la séance
          </button>
          <button className="secondaire danger" onClick={() => setOuvert({ quoi: 'supprimer' })}>
            Retirer de la séance
          </button>
        </div>
      </main>
      {props.onglets}

      {ouvert?.quoi === 'exercice' && (
        <ChoixExercice
          titre="Changer d’exercice"
          exercices={props.exercices}
          exclure={[p.exercice]}
          fermer={fermer}
          choisir={(x) => {
            fermer()
            regler((y) => ({
              exercice: x.id,
              charge: chargeInitiale(x),
              chargeLe: undefined,
              alternatives: y.alternatives.filter((a) => a.exercice !== x.id),
              echauffement: y.echauffement.type === 'perso' ? { type: 'aucun' } : y.echauffement,
            }))
          }}
        />
      )}
      {ouvert?.quoi === 'alternative' && (
        <ChoixExercice
          titre="Ajouter une alternative"
          exercices={props.exercices}
          exclure={[p.exercice, ...p.alternatives.map((a) => a.exercice)]}
          fermer={fermer}
          choisir={(x) => {
            fermer()
            regler((y) => ({ alternatives: [...y.alternatives, { exercice: x.id, charge: chargeInitiale(x) }] }))
          }}
        />
      )}
      {ouvert?.quoi === 'charge' && (
        <Saisie titre={e.nom} unite="kg" valeur={p.charge} min={0} fermer={fermer} valider={(kg) => reglerCharge(() => kg)} />
      )}
      {ouvert?.quoi === 'chargeAlternative' && (
        <Saisie
          titre={catalogue[p.alternatives[ouvert.rang].exercice].nom}
          unite="kg"
          valeur={p.alternatives[ouvert.rang].charge}
          min={0}
          fermer={fermer}
          valider={(kg) => reglerAlternative(ouvert.rang, kg)}
        />
      )}
      {ouvert?.quoi === 'chauffe' && p.echauffement.type === 'perso' && (
        <Saisie
          titre={`Échauffement, série ${ouvert.rang + 1}`}
          unite="kg"
          valeur={p.echauffement.series[ouvert.rang].charge}
          min={0}
          fermer={fermer}
          valider={(kg) => changerChauffe(ouvert.rang, { charge: kg })}
        />
      )}
      {ouvert?.quoi === 'palier' && (
        <Saisie
          titre="Palier de charge"
          unite="kg"
          valeur={e.palier}
          min={0.25}
          fermer={fermer}
          valider={(palier) => reglerExercice({ palier })}
        />
      )}
      {ouvert?.quoi === 'supprimer' && (
        <Confirmer
          titre={`Retirer ${e.nom} ?`}
          texte={`L’exercice disparaît de « ${m.nom} ». Ce que tu as déjà fait reste dans l’historique.`}
          action="Retirer de la séance"
          fermer={fermer}
          confirmer={() => {
            props.editer((x) => supprimerExercice(x, id))
            location.hash = `/programme/${m.id}`
          }}
        />
      )}
    </div>
  )
}
