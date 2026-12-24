import { useMemo, useState } from 'react'
import { Icone, useBase } from '../composants'
import { db } from '../db'
import { dateCourte, dateLongue, dureeSeance, fourchette, JOURS, mmss } from '../format'
import { resteMs } from '../repos'
import { demarrer, dureeRestante, joursAvant } from '../seance'
import type { Modele, SeanceEnCours } from '../types'

const lire = async () => {
  const [modeles, exercices, passees] = await Promise.all([
    db.modeles.orderBy('ordre').toArray(),
    db.exercices.toArray(),
    db.seances.orderBy('debut').reverse().limit(30).toArray(),
  ])
  return {
    passees,
    noms: Object.fromEntries(exercices.map((e) => [e.id, e.nom])),
    modeles: modeles.map((m) => ({ ...m, duree: dureeRestante(demarrer(m, exercices, [], 0, 0)) * 1000 })),
  }
}

export function Accueil(props: {
  enCours: SeanceEnCours | null
  maintenant: number
  commencer: (m: Modele) => void
}) {
  const donnees = useBase(lire)
  const [choix, setChoix] = useState<string | null>(null)
  const jour = new Date(props.maintenant).toDateString()
  const attentes = useMemo(
    () => new Map(donnees?.modeles.map((m) => [m.id, joursAvant(m, donnees.passees, new Date(jour).getTime())])),
    [donnees, jour],
  )
  if (!donnees) return null

  const proposee = donnees.modeles.toSorted((a, b) => attentes.get(a.id)! - attentes.get(b.id)!)[0]
  const choisie = donnees.modeles.find((m) => m.id === choix) ?? proposee
  const attente = attentes.get(proposee.id)
  const { enCours } = props
  const repos = enCours?.repos ? Math.ceil(resteMs(enCours.repos, props.maintenant) / 1000) : 0

  return (
    <div className="ecran accueil">
      <header className="entete">
        <p className="date">{dateLongue(props.maintenant)}</p>
        <a className="carre" href="#/aide" aria-label="Aide et réglages">
          <Icone nom="reglages" />
        </a>
      </header>

      {enCours ? (
        <>
          <main className="corps en-cours">
            <h1>{enCours.nom}</h1>
            <p>
              Séance en cours depuis {dureeSeance(props.maintenant - enCours.debut)}. Termine-la avant d’en lancer une
              autre.
            </p>
            {repos > 0 && <p className="chiffres">{mmss(repos)}</p>}
          </main>
          <footer className="dock">
            <a className="principal" href="#/seance">
              Reprendre la séance
            </a>
          </footer>
        </>
      ) : (
        <>
          <main className="corps">
            <h1>
              {attente === 0
                ? 'Séance du jour'
                : attente === 1
                  ? 'Prochaine séance : demain'
                  : `Prochaine séance : ${JOURS[proposee.jour]}`}
            </h1>
            <div className="seances" role="radiogroup" aria-label="Choisir une séance">
              {donnees.modeles.map((m) => {
                const derniere = donnees.passees.find((s) => s.modele === m.id)
                const active = m.id === choisie.id
                return (
                  <label key={m.id} className={active ? 'active' : ''}>
                    <input type="radio" name="seance" checked={active} onChange={() => setChoix(m.id)} />
                    <span className="seance-titre">
                      <b>{m.nom}</b>
                      <span>{JOURS[m.jour]}</span>
                    </span>
                    <span className="seance-info">
                      ~{dureeSeance(m.duree)}
                      {derniere && ` · faite ${dateCourte(derniere.debut)} en ${dureeSeance(derniere.fin - derniere.debut)}`}
                    </span>
                    {active && (
                      <ol>
                        {m.blocs.flatMap((b) =>
                          b.exercices.map((p) => (
                            <li key={p.id}>
                              <span>
                                {donnees.noms[p.exercice]}
                                {p.facultatif && <small> facultatif</small>}
                              </span>
                              <span>
                                {p.series} × {fourchette(p.reps)}
                              </span>
                            </li>
                          )),
                        )}
                      </ol>
                    )}
                  </label>
                )
              })}
            </div>
          </main>
          <footer className="dock">
            <button className="principal" onClick={() => props.commencer(choisie)}>
              Démarrer : {choisie.nom}
            </button>
          </footer>
        </>
      )}
    </div>
  )
}
