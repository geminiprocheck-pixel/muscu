import { Icone } from '../composants'
import { estFirefox, estIPhone, useInvite } from '../telephone'

/** Premier écran dans un navigateur : installer avant de saisir quoi que ce soit. */
export function Installation({ continuer }: { continuer: () => void }) {
  const { installer, faite } = useInvite()
  if (faite)
    return (
      <div className="ecran">
        <main className="corps texte">
          <h1>Muscu est installée</h1>
          <p>Ferme cet onglet et ouvre l’app depuis ton écran d’accueil.</p>
        </main>
      </div>
    )
  return (
    <div className="ecran">
      <main className="corps texte">
        <h1>Installe Muscu avant de commencer</h1>
        <p>
          {estIPhone()
            ? 'Sur iPhone, Safari et l’app installée ne partagent pas leurs données. Ce que tu saisis ici n’apparaîtrait pas dans l’app.'
            : 'Installée, l’app s’ouvre en plein écran, marche sans réseau, et tes données sont mieux protégées.'}
        </p>
        {estIPhone() ? (
          <ol className="etapes">
            <li>
              Dans Safari, appuie sur <b>Partager</b> <Icone nom="partager" />. Si tu ne le vois pas, il est dans le menu{' '}
              <b>•••</b>.
            </li>
            <li>
              Fais défiler et choisis <b>Sur l’écran d’accueil</b>.
            </li>
            <li>
              Si on te propose de l’ouvrir comme une app web, laisse l’option activée. Appuie sur <b>Ajouter</b>.
            </li>
            <li>Ferme Safari et ouvre Muscu depuis son icône.</li>
          </ol>
        ) : (
          !installer && (
            <ol className="etapes">
              <li>
                Ouvre le menu <b>⋮</b> de {estFirefox() ? 'Firefox' : 'Chrome'}.
              </li>
              <li>
                {estFirefox() ? (
                  <>
                    Choisis <b>Installer</b>, puis <b>Ajouter à l’écran d’accueil</b>.
                  </>
                ) : (
                  <>
                    Choisis <b>Ajouter à l’écran d’accueil</b>, puis <b>Installer</b>.
                  </>
                )}
              </li>
              <li>Ouvre Muscu depuis son icône.</li>
            </ol>
          )
        )}
      </main>
      <footer className="dock">
        {installer && (
          <button className="principal" onClick={installer}>
            Installer Muscu
          </button>
        )}
        <button className={installer ? 'discret' : 'secondaire grand'} onClick={continuer}>
          Continuer sans installer
        </button>
      </footer>
    </div>
  )
}
