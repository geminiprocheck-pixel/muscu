import { useState } from 'react'
import { Feuille, Liste } from '../composants'
import { db } from '../db'
import { type Exercice, type Muscle, MUSCLES, type TypeCharge } from '../types'

export const TYPES: [TypeCharge, string][] = [
  ['machine', 'Charge totale'],
  ['haltere', 'Par haltère'],
  ['corps', 'Poids du corps'],
  ['lest', 'Tractions ou dips lestés'],
]
const PALIERS: Record<TypeCharge, number> = { machine: 5, haltere: 2, corps: 2.5, lest: 2.5 }

const sansAccent = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Choisir un exercice existant, ou en créer un. */
export function ChoixExercice(props: {
  titre: string
  exercices: Exercice[]
  exclure: string[]
  choisir: (e: Exercice) => void
  fermer: () => void
}) {
  const [recherche, setRecherche] = useState('')
  const [nouveau, setNouveau] = useState<Exercice | null>(null)
  const trouves = props.exercices.filter(
    (e) => !props.exclure.includes(e.id) && sansAccent(e.nom).includes(sansAccent(recherche.trim())),
  )

  if (nouveau)
    return (
      <Feuille key="nouveau" titre="Nouvel exercice" fermer={props.fermer} haute>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const exercice = { ...nouveau, nom: nouveau.nom.trim(), palier: PALIERS[nouveau.type] }
            if (!exercice.nom) return
            db.exercices.add(exercice).then(() => props.choisir(exercice), console.error)
          }}
        >
          <label className="champ">
            <span>Nom</span>
            <input
              value={nouveau.nom}
              autoComplete="off"
              onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })}
            />
          </label>
          <Liste
            nom="Muscle"
            valeur={nouveau.muscle}
            options={MUSCLES.map((m): [Muscle, string] => [m, m])}
            changer={(muscle) => setNouveau({ ...nouveau, muscle })}
          />
          <Liste nom="Charge" valeur={nouveau.type} options={TYPES} changer={(type) => setNouveau({ ...nouveau, type })} />
          <button className="principal" disabled={!nouveau.nom.trim()}>
            Créer l’exercice
          </button>
        </form>
      </Feuille>
    )

  return (
    <Feuille key="liste" titre={props.titre} fermer={props.fermer} haute>
      <input
        className="recherche"
        type="search"
        placeholder="Chercher un exercice"
        aria-label="Chercher un exercice"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
      />
      <div className="resultats">
        {MUSCLES.map((muscle) => {
          const liste = trouves.filter((e) => e.muscle === muscle)
          return (
            liste.length > 0 && (
              <section key={muscle}>
                <h3>{muscle}</h3>
                {liste
                  .toSorted((a, b) => a.nom.localeCompare(b.nom, 'fr'))
                  .map((e) => (
                    <button key={e.id} onClick={() => props.choisir(e)}>
                      {e.nom}
                    </button>
                  ))}
              </section>
            )
          )
        })}
        <button
          className="secondaire"
          onClick={() =>
            setNouveau({
              id: crypto.randomUUID(),
              nom: recherche.trim(),
              muscle: 'Dos',
              type: 'machine',
              palier: 5,
              note: '',
            })
          }
        >
          {recherche.trim() ? `Créer « ${recherche.trim()} »` : 'Créer un exercice'}
        </button>
      </div>
    </Feuille>
  )
}
