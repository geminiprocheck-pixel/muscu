import { type ReactNode, useRef, useState } from 'react'
import { Champ, Confirmer, Icone, Liste, useBase } from '../composants'
import { db, poidsActuel } from '../db'
import {
  ajouterExercice,
  deplacer,
  dupliquerModele,
  nombreSeries,
  nouveauModele,
} from '../edition'
import { charge, dureeRepos, dureeSeance, fourchette, JOURS } from '../format'
import { demarrer, dureeRestante } from '../seance'
import type { Exercice, Modele } from '../types'
import { ChoixExercice } from './ChoixExercice'
import { Emplacement } from './Emplacement'

const lire = async () => {
  const [modeles, exercices, poids] = await Promise.all([
    db.modeles.orderBy('ordre').toArray(),
    db.exercices.toArray(),
    poidsActuel(),
  ])
  return { modeles, exercices, poids, catalogue: Object.fromEntries(exercices.map((e) => [e.id, e])) }
}

interface Props {
  /** « #/programme », « #/programme/lundi » ou « #/programme/lundi/lundi-3 ». */
  route: string
  /** Enregistre, et prévient si l'écriture échoue. */
  ecrire: (p: PromiseLike<unknown>) => void
  avis: ReactNode
  onglets: ReactNode
}

export function Programme(props: Props) {
  const donnees = useBase(lire)
  // Ce qui vient d'être changé s'affiche tout de suite, sans attendre l'aller-retour dans la base.
  const [brouillon, setBrouillon] = useState<Modele | null>(null)
  const [retouches, setRetouches] = useState<Record<string, Exercice>>({})
  const courant = useRef<Modele | undefined>(undefined)
  if (!donnees) return null

  const [, , idModele, idPrevu] = props.route.split('/')
  const modele = brouillon?.id === idModele ? brouillon : donnees.modeles.find((m) => m.id === idModele)
  courant.current = modele
  const editer = (f: (m: Modele) => Modele) => {
    const n = f(courant.current!)
    courant.current = n
    setBrouillon(n)
    props.ecrire(db.modeles.put(n))
  }
  const catalogue = { ...donnees.catalogue, ...retouches }
  const editerExercice = (id: string, champs: Partial<Exercice>) => {
    setRetouches({ ...retouches, [id]: { ...catalogue[id], ...champs } })
    props.ecrire(db.exercices.update(id, champs))
  }

  const commun = { ...props, ...donnees, catalogue, editer, editerExercice }
  if (modele && idPrevu) return <Emplacement {...commun} modele={modele} id={idPrevu} key={idPrevu} />
  if (modele) return <EditeurSeance {...commun} modele={modele} key={modele.id} />
  return <ListeSeances {...props} modeles={donnees.modeles} exercices={donnees.exercices} />
}

function ListeSeances({ modeles, exercices, ecrire, avis, onglets }: Props & { modeles: Modele[]; exercices: Exercice[] }) {
  const [ranger, setRanger] = useState(false)
  const suivant = Math.max(0, ...modeles.map((m) => m.ordre)) + 1
  const echanger = (i: number, j: number) =>
    ecrire(
      db.modeles.bulkPut([
        { ...modeles[i], ordre: modeles[j].ordre },
        { ...modeles[j], ordre: modeles[i].ordre },
      ]),
    )
  return (
    <div className="ecran">
      {avis}
      <main className="corps">
        <h1 className="titre-page">Programme</h1>
        <ul className="lignes">
          {modeles.map((m, i) => (
            <li key={m.id}>
              <a href={`#/programme/${m.id}`}>
                <b>{m.nom}</b>
                <span>
                  {JOURS[m.jour] || 'sans jour fixe'} · {nombreSeries(m)} séries · ~{duree(m, exercices)}
                </span>
              </a>
              {ranger ? (
                <Fleches
                  nom={m.nom}
                  monter={i > 0 && (() => echanger(i, i - 1))}
                  descendre={i < modeles.length - 1 && (() => echanger(i, i + 1))}
                />
              ) : (
                <Icone nom="suite" />
              )}
            </li>
          ))}
        </ul>
        {!modeles.length && <p>Aucune séance au programme pour l’instant.</p>}
        {modeles.length > 1 && (
          <button className="discret" onClick={() => setRanger(!ranger)}>
            {ranger ? 'Terminer le rangement' : 'Changer l’ordre'}
          </button>
        )}
      </main>
      <footer className="dock">
        <button
          className="principal"
          onClick={() => {
            const m = nouveauModele(suivant)
            ecrire(db.modeles.add(m).then(() => (location.hash = `/programme/${m.id}`)))
          }}
        >
          Ajouter une séance
        </button>
      </footer>
      {onglets}
    </div>
  )
}

const duree = (m: Modele, exercices: Exercice[]) =>
  dureeSeance(m.blocs.length ? dureeRestante(demarrer(m, exercices, [], 0, 0)) * 1000 : 0)

function Fleches(props: { nom: string; monter: false | (() => void); descendre: false | (() => void) }) {
  return (
    <span className="fleches">
      <button onClick={props.monter || undefined} disabled={!props.monter} aria-label={`Monter ${props.nom}`}>
        <Icone nom="monter" />
      </button>
      <button onClick={props.descendre || undefined} disabled={!props.descendre} aria-label={`Descendre ${props.nom}`}>
        <Icone nom="descendre" />
      </button>
    </span>
  )
}

function EditeurSeance(
  props: Props & {
    modele: Modele
    modeles: Modele[]
    exercices: Exercice[]
    catalogue: Record<string, Exercice>
    editer: (f: (m: Modele) => Modele) => void
  },
) {
  const { modele: m, modeles, exercices, catalogue, editer, ecrire } = props
  const [ranger, setRanger] = useState(false)
  const [ouvert, setOuvert] = useState<'ajouter' | 'supprimer' | null>(null)
  const dernierBloc = m.blocs.length - 1
  return (
    <div className="ecran">
      <Retour vers="#/programme" titre="Programme" />
      {props.avis}
      <main className="corps">
        <h1 className="titre-page">{m.nom}</h1>
        <Champ nom="Nom" valeur={m.nom} changer={(nom) => nom && editer((x) => ({ ...x, nom }))} />
        <Liste
          nom="Jour"
          valeur={`${m.jour}`}
          options={JOURS.map((j, i) => [`${i}`, j || 'Aucun jour fixe'])}
          changer={(v) => editer((x) => ({ ...x, jour: Number(v) }))}
        />
        <p className="bilan">
          {nombreSeries(m)} séries, environ {duree(m, exercices)}
        </p>
        <ul className="lignes">
          {m.blocs.map((b, i) =>
            b.exercices.map((p, j) => {
              const e = catalogue[p.exercice]
              const superset = b.exercices.length > 1
              return (
                <li key={p.id} className={superset && j > 0 ? 'liee' : ''}>
                  <a href={`#/programme/${m.id}/${p.id}`}>
                    <b>
                      {superset && <i className="numero">{`${i + 1}${'ABCDEF'[j]}`}</i>}{' '}
                      {e.nom}
                    </b>
                    <span>
                      {p.series} × {fourchette(p.reps)} · {charge(p.charge, e.type)}
                      {j === b.exercices.length - 1 && ` · repos ${dureeRepos(b.repos)}`}
                      {p.facultatif && ' · facultatif'}
                    </span>
                  </a>
                  {ranger ? (
                    <Fleches
                      nom={e.nom}
                      monter={(i > 0 || j > 0) && (() => editer((x) => deplacer(x, p.id, -1)))}
                      descendre={
                        (i < dernierBloc || j < b.exercices.length - 1) && (() => editer((x) => deplacer(x, p.id, 1)))
                      }
                    />
                  ) : (
                    <Icone nom="suite" />
                  )}
                </li>
              )
            }),
          )}
        </ul>
        <div className="actions-page">
          {m.blocs.length > 1 && (
            <button className="secondaire" onClick={() => setRanger(!ranger)}>
              {ranger ? 'Terminer le rangement' : 'Changer l’ordre'}
            </button>
          )}
          <button
            className="secondaire"
            onClick={() => {
              const copie = dupliquerModele(m, Math.max(...modeles.map((x) => x.ordre)) + 1)
              ecrire(db.modeles.add(copie).then(() => (location.hash = `/programme/${copie.id}`)))
            }}
          >
            Dupliquer la séance
          </button>
          <button className="secondaire danger" onClick={() => setOuvert('supprimer')}>
            Supprimer la séance
          </button>
        </div>
      </main>
      <footer className="dock">
        <button className="principal" onClick={() => setOuvert('ajouter')}>
          Ajouter un exercice
        </button>
      </footer>
      {props.onglets}
      {ouvert === 'ajouter' && (
        <ChoixExercice
          titre="Ajouter un exercice"
          exercices={exercices}
          exclure={[]}
          fermer={() => setOuvert(null)}
          choisir={(e) => {
            setOuvert(null)
            editer((x) => ajouterExercice(x, e))
          }}
        />
      )}
      {ouvert === 'supprimer' && (
        <Confirmer
          titre={`Supprimer « ${m.nom} » ?`}
          texte="Elle disparaît du programme. Tes séances déjà faites restent dans l’historique."
          action="Supprimer la séance"
          fermer={() => setOuvert(null)}
          confirmer={() => {
            ecrire(db.modeles.delete(m.id))
            location.hash = '/programme'
          }}
        />
      )}
    </div>
  )
}

export function Retour({ vers, titre }: { vers: string; titre: string }) {
  return (
    <header className="entete">
      <a className="carre" href={vers} aria-label={`Retour : ${titre}`}>
        <Icone nom="retour" />
      </a>
      <p className="date">{titre}</p>
    </header>
  )
}
