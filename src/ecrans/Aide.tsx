import { useEffect, useState } from 'react'
import { Icone } from '../composants'
import { estInstallee, estIPhone } from '../telephone'

function changerTheme(clair: boolean) {
  localStorage.setItem('theme', clair ? 'clair' : 'sombre')
  if (clair) document.documentElement.dataset.theme = 'clair'
  else delete document.documentElement.dataset.theme
}

export function Aide({ signaler }: { signaler: () => void }) {
  const [clair, setClair] = useState(document.documentElement.dataset.theme === 'clair')
  const [protege, setProtege] = useState<boolean>()
  useEffect(() => {
    navigator.storage?.persisted?.().then(setProtege, () => {})
  }, [])
  const iPhone = estIPhone()

  return (
    <div className="ecran">
      <header className="entete">
        <a
          className="carre"
          href="#/"
          aria-label="Retour"
          onClick={(e) => {
            // Revient à la séance si on en vient, sinon à l'accueil.
            if (history.length > 1) {
              e.preventDefault()
              history.back()
            }
          }}
        >
          <Icone nom="retour" />
        </a>
        <p className="date">Aide et réglages</p>
      </header>
      <main className="corps texte">
        <fieldset className="theme">
          <legend>Affichage</legend>
          {[false, true].map((v) => (
            <label key={String(v)}>
              <input
                type="radio"
                name="theme"
                checked={clair === v}
                onChange={() => {
                  changerTheme(v)
                  setClair(v)
                }}
              />
              {v ? 'Clair' : 'Sombre'}
            </label>
          ))}
        </fieldset>

        <h2>Fin du repos</h2>
        <p>
          L’app bipe les 3 dernières secondes, puis l’écran entier clignote en jaune.{' '}
          {iPhone
            ? 'En mode silencieux, l’iPhone coupe les bips : fie-toi au flash. Il n’y a pas de vibration, Safari ne la permet pas.'
            : 'Le téléphone vibre aussi, s’il le permet. Les bips suivent le volume du son multimédia, pas celui de la sonnerie.'}
        </p>
        <button className="secondaire" onClick={signaler}>
          Tester le signal
        </button>

        <h2>Écran verrouillé ou autre app</h2>
        <p>
          <b>L’app ne peut pas te prévenir dans ce cas.</b> Le téléphone endort les apps web dès que l’écran est verrouillé
          ou que tu passes dans une autre app. Le temps affiché reste juste à ton retour, mais rien ne sonne avant. Garde
          Muscu à l’écran pendant tes repos.
        </p>

        <h2>Écran allumé</h2>
        <p>
          Pendant une séance, l’app demande au téléphone de garder l’écran allumé et te prévient s’il refuse.{' '}
          {iPhone
            ? 'Dans l’app installée, cela demande iOS 18.4 ou plus récent. Sinon, va dans Réglages, Luminosité et affichage, Verrouillage automatique.'
            : 'Le mode économie d’énergie peut l’en empêcher. Dans ce cas, allonge la mise en veille dans les réglages d’affichage.'}
        </p>

        <h2>Mes données</h2>
        <p>
          Elles sont uniquement sur ce téléphone. Supprimer l’app les efface, et cette version ne sait pas encore les
          exporter.
          {!estInstallee() &&
            (iPhone
              ? ' Tu utilises Muscu dans Safari : l’app installée aura des données séparées.'
              : ' Tu utilises Muscu sans l’avoir installée.')}
        </p>
        {protege !== undefined && (
          <p>
            {protege
              ? 'Stockage protégé : le téléphone ne les effacera pas pour gagner de la place.'
              : 'Stockage non protégé : le téléphone pourrait les effacer s’il manque de place. Installer l’app aide à l’éviter.'}
          </p>
        )}
        <p className="version">Version du {__VERSION__} (UTC)</p>
      </main>
    </div>
  )
}
