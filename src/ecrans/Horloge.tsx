import { useState } from 'react'
import { Feuille, Icone, useReglage } from '../composants'

/**
 * Aucune app web ne peut afficher un décompte hors d'elle-même sur iPhone. Mais elle peut ouvrir un raccourci, et un
 * raccourci peut lancer le vrai minuteur du téléphone : c'est lui qu'on voit sur l'écran verrouillé.
 */
const NOM = 'Repos Muscu'
const lien = (secondes: number) =>
  `shortcuts://run-shortcut?name=${encodeURIComponent(NOM)}&input=text&text=${Math.max(1, Math.round(secondes))}`

/** Lance le minuteur de l'iPhone sur le repos restant. La première fois, montre comment le préparer. */
export function BoutonHorloge({ secondes }: { secondes: number }) {
  const [pret, setPret] = useReglage('horloge', false)
  const [guide, setGuide] = useState(false)
  const contenu = (
    <>
      <Icone nom="chrono" />
      Horloge
    </>
  )
  return (
    <>
      {pret ? (
        <a className="secondaire" href={lien(secondes)}>
          {contenu}
        </a>
      ) : (
        <button className="secondaire" onClick={() => setGuide(true)}>
          {contenu}
        </button>
      )}
      {guide && <GuideHorloge secondes={secondes} fermer={() => setGuide(false)} pret={() => setPret(true)} />}
    </>
  )
}

export function GuideHorloge(props: { secondes: number; fermer: () => void; pret: () => void }) {
  return (
    <Feuille titre="Le minuteur de l’iPhone" fermer={props.fermer}>
      <div className="texte">
        <p>
          Muscu peut lancer le vrai minuteur de l’app Horloge : tu le verras hors de l’app et sur l’écran verrouillé, et il
          sonnera. À préparer une seule fois, dans l’app Raccourcis.
        </p>
        <ol className="etapes">
          <li>
            <a href="shortcuts://create-shortcut">Crée un raccourci</a>, ou ouvre Raccourcis et touche +.
          </li>
          <li>Cherche « minuteur » et ajoute l’action qui démarre un minuteur.</li>
          <li>
            Touche sa durée, puis choisis la variable <b>Entrée du raccourci</b>. Mets l’unité sur <b>secondes</b>.
          </li>
          <li>
            Nomme-le exactement <b>{NOM}</b>, puis reviens ici.
          </li>
        </ol>
      </div>
      <div className="feuille-actions">
        <a
          className="principal"
          href={lien(props.secondes)}
          onClick={() => {
            props.pret()
            props.fermer()
          }}
        >
          C’est prêt, lancer
        </a>
      </div>
    </Feuille>
  )
}
