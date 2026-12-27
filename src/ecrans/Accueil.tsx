import { type ReactNode, useMemo, useState } from 'react'
import { Confirmer, Icone, useBase, useReglage } from '../composants'
import { db, lireReglage } from '../db'
import { nombreSeries } from '../edition'
import { Anneau } from '../effets'
import { dateCourte, dateLongue, dureeSeance, fourchette, JOURS } from '../format'
import { demarrer, dureeRestante, joursAvant } from '../seance'
import { dansSemaine, lundi, proposerLegere, regularite, semainesDaffilee } from '../suivi'
import type { Modele, SeanceEnCours } from '../types'

const lire = async () => {
  const [modeles, exercices, passees, premiere, dernierExport] = await Promise.all([
    db.modeles.orderBy('ordre').toArray(),
    db.exercices.toArray(),
    // Un an de séances, pour compter les semaines d'affilée.
    db.seances.orderBy('debut').reverse().limit(160).toArray(),
    db.seances.orderBy('debut').first(),
    lireReglage('dernierExport', 0),
  ])
  const duree = (m: Modele, legere: boolean) =>
    m.blocs.length ? dureeRestante(demarrer(m, exercices, [], 0, 0, legere)) * 1000 : 0
  return {
    passees,
    /** Depuis quand rien n'a été sauvegardé, null s'il n'y a rien à sauvegarder. */
    sansSauvegarde: premiere ? Math.max(dernierExport, premiere.debut) : null,
    noms: Object.fromEntries(exercices.map((e) => [e.id, e.nom])),
    modeles: modeles.map((m) => ({ ...m, duree: duree(m, false), dureeLegere: duree(m, true) })),
  }
}

const JOUR = 86_400_000

/** Réponse à la proposition de semaine légère, valable pour la semaine qui commence ce lundi. */
interface Legere {
  lundi: number
  oui: boolean
}

export function Accueil(props: {
  enCours: SeanceEnCours | null
  maintenant: number
  commencer: (m: Modele, legere: boolean) => void
  /** Supprime la séance en cours. */
  abandonner: () => void
  avis: ReactNode
  onglets: ReactNode
}) {
  const donnees = useBase(lire)
  const [choix, setChoix] = useState<string | null>(null)
  const [abandon, setAbandon] = useState(false)
  const [reponse, setReponse] = useReglage<Legere | null>('semaineLegere', null)
  const jour = new Date(props.maintenant).toDateString()
  const attentes = useMemo(
    () => new Map(donnees?.modeles.map((m) => [m.id, joursAvant(m, donnees.passees, new Date(jour).getTime())])),
    [donnees, jour],
  )
  if (!donnees) return null
  if (!donnees.modeles.length && !props.enCours)
    return (
      <div className="ecran accueil">
        <main className="corps">
          <h1 className="titre-page">Aucune séance au programme</h1>
          <p>Ajoute une séance et ses exercices pour commencer.</p>
        </main>
        <footer className="dock">
          <a className="principal" href="#/programme">
            Ouvrir le programme
          </a>
        </footer>
        {props.onglets}
      </div>
    )

  // La séance du jour en tête, puis les suivantes dans l'ordre où elles arrivent.
  const modeles = donnees.modeles.toSorted((a, b) => attentes.get(a.id)! - attentes.get(b.id)!)
  const proposee = modeles[0]
  const choisie = donnees.modeles.find((m) => m.id === choix) ?? proposee
  const attente = proposee && attentes.get(proposee.id)
  const { enCours } = props
  const cetteSemaine = lundi(props.maintenant)
  const repondue = reponse?.lundi === cetteSemaine
  const legere = repondue && reponse.oui
  const affilee = semainesDaffilee(donnees.passees, props.maintenant)
  const faites = dansSemaine(donnees.passees, cetteSemaine).length
  const prevues = Math.max(1, donnees.modeles.filter((m) => m.jour).length)
  const { actuelle } = regularite(donnees.passees, props.maintenant)
  const joursSansSauvegarde = donnees.sansSauvegarde ? Math.floor((props.maintenant - donnees.sansSauvegarde) / JOUR) : 0

  return (
    <div className="ecran accueil">
      <header className="entete">
        <p className="date">{dateLongue(props.maintenant)}</p>
        <a className="carre" href="#/aide" aria-label="Aide et réglages">
          <Icone nom="reglages" />
        </a>
      </header>
      {props.avis}

      {enCours ? (
        <>
          <main className="corps en-cours">
            <h1>{enCours.nom}</h1>
            <p>
              Séance en cours depuis {dureeSeance(props.maintenant - enCours.debut)}. Termine-la avant d’en lancer une
              autre.
            </p>
            <button className="discret" onClick={() => setAbandon(true)}>
              Abandonner cette séance
            </button>
          </main>
          <footer className="dock">
            <a className="principal" href="#/seance">
              Reprendre la séance
            </a>
          </footer>
          {abandon && (
            <Confirmer
              titre="Abandonner cette séance ?"
              texte="Les séries déjà validées aujourd’hui seront perdues. Pour les garder, reprends la séance et termine-la."
              action="Abandonner la séance"
              fermer={() => setAbandon(false)}
              confirmer={() => {
                setAbandon(false)
                props.abandonner()
              }}
            />
          )}
        </>
      ) : (
        <>
          <main className="corps">
            <a className="rythme" href="#/suivi/paliers">
              <Anneau part={faites / prevues}>
                <b>
                  {faites}/{prevues}
                </b>
              </Anneau>
              <p>
                <b>{faites >= prevues ? 'Semaine complète' : 'Cette semaine'}</b>
                {actuelle > 1 ? `${actuelle} semaines d’affilée` : 'Voir mes paliers'}
              </p>
              <Icone nom="suite" />
            </a>
            <h1>
              {!proposee.jour
                ? 'Choisis ta séance'
                : attente === 0
                ? 'Séance du jour'
                : attente === 1
                  ? 'Prochaine séance : demain'
                  : `Prochaine séance : ${JOURS[proposee.jour]}`}
            </h1>
            {legere ? (
              <div className="encart">
                <p>
                  <b>Semaine légère</b> : moitié moins de séries, mêmes charges.
                </p>
                <button onClick={() => setReponse({ lundi: cetteSemaine, oui: false })}>Revenir au programme normal</button>
              </div>
            ) : (
              !repondue &&
              proposerLegere(donnees.passees, props.maintenant) && (
                <div className="encart">
                  <p>
                    <b>{affilee} semaines d’affilée.</b> Faire une semaine légère, avec moitié moins de séries ?
                  </p>
                  <button onClick={() => setReponse({ lundi: cetteSemaine, oui: true })}>Semaine légère</button>
                  <button onClick={() => setReponse({ lundi: cetteSemaine, oui: false })}>Pas cette semaine</button>
                </div>
              )
            )}
            <div className="seances" role="radiogroup" aria-label="Choisir une séance">
              {modeles.map((m) => {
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
                      ~{dureeSeance(legere ? m.dureeLegere : m.duree)}
                      {!legere && ` · ${nombreSeries(m)} séries`}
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
            {joursSansSauvegarde > 30 && (
              <p className="rappel">
                Pas de sauvegarde depuis {joursSansSauvegarde} jours. <a href="#/aide">Sauvegarder</a>
              </p>
            )}
          </main>
          <footer className="dock">
            <button className="principal" onClick={() => props.commencer(choisie, legere)} disabled={!choisie.blocs.length}>
              Démarrer : {choisie.nom}
            </button>
          </footer>
        </>
      )}
      {props.onglets}
    </div>
  )
}
