import { type ChangeEvent, useEffect, useRef, useState } from 'react'
import { Confirmer, Icone, useBase, useReglage } from '../composants'
import { db, jourLocal } from '../db'
import { dateLongue } from '../format'
import { exporter, historiqueCsv, importer, lireSauvegarde, type Sauvegarde } from '../sauvegarde'
import { donnerFichier, estInstallee, estIPhone } from '../telephone'

function changerTheme(clair: boolean) {
  localStorage.setItem('theme', clair ? 'clair' : 'sombre')
  if (clair) document.documentElement.dataset.theme = 'clair'
  else delete document.documentElement.dataset.theme
}

function Sauvegardes() {
  const [dernier, setDernier] = useReglage('dernierExport', 0)
  const nombre = useBase(() => db.seances.count())
  const [message, setMessage] = useState('')
  const [fichier, setFichier] = useState<Sauvegarde | null>(null)
  const choisir = useRef<HTMLInputElement>(null)
  const pluriel = (n: number) => (n ? `${n} séance${n > 1 ? 's' : ''}` : 'aucune séance')

  const sauvegarder = async () => {
    try {
      const maintenant = Date.now()
      const fait = await donnerFichier(`muscu-${jourLocal()}.json`, await exporter(maintenant), 'application/json')
      if (fait) setDernier(maintenant)
      setMessage(fait ? 'Sauvegarde créée. Garde le fichier hors de ce téléphone, par exemple dans iCloud ou Drive.' : '')
    } catch {
      setMessage('La sauvegarde n’a pas pu être créée. Réessaie.')
    }
  }
  const lire = async (e: ChangeEvent<HTMLInputElement>) => {
    const choisi = e.target.files?.[0]
    // Permet de choisir deux fois de suite le même fichier.
    e.target.value = ''
    if (!choisi) return
    try {
      setFichier(lireSauvegarde(await choisi.text()))
      setMessage('')
    } catch (erreur) {
      setMessage((erreur as Error).message)
    }
  }

  return (
    <>
      <h2>Sauvegarde</h2>
      <p>
        {dernier
          ? `Dernière sauvegarde le ${dateLongue(dernier)}.`
          : 'Aucune sauvegarde pour l’instant. Un fichier contient tout : séances, programme, notes et poids.'}
      </p>
      <button className="secondaire" onClick={sauvegarder}>
        Sauvegarder mes données
      </button>
      <button className="secondaire" onClick={() => choisir.current!.click()}>
        Restaurer une sauvegarde
      </button>
      <button
        className="secondaire"
        onClick={async () => {
          const csv = historiqueCsv(await db.seances.orderBy('debut').toArray())
          donnerFichier(`muscu-historique-${jourLocal()}.csv`, csv, 'text/csv')
        }}
      >
        Exporter l’historique en CSV
      </button>
      <input ref={choisir} type="file" accept=".json,application/json" hidden onChange={lire} />
      {message && <p role="status">{message}</p>}
      {fichier && (
        <Confirmer
          titre="Remplacer toutes tes données ?"
          texte={`Sur ce téléphone : ${pluriel(nombre ?? 0)}. Dans le fichier du ${dateLongue(Date.parse(fichier.le))} : ${pluriel(fichier.donnees.seances.length)}. Tout ce qui est sur ce téléphone sera effacé et remplacé, programme compris.`}
          action="Remplacer mes données"
          fermer={() => setFichier(null)}
          confirmer={() =>
            importer(fichier).then(
              // Repart de zéro avec les nouvelles données, séance en cours comprise.
              () => {
                location.hash = ''
                location.reload()
              },
              () => {
                setFichier(null)
                setMessage('La restauration a échoué : tes données n’ont pas changé.')
              },
            )
          }
        />
      )}
    </>
  )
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

        <Sauvegardes />

        <h2>Fin du repos</h2>
        <p>
          L’app bipe les 3 dernières secondes, puis l’écran entier clignote en orange vif.{' '}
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
          Elles sont uniquement sur ce téléphone : aucun compte, aucun serveur. Supprimer l’app les efface, d’où
          l’intérêt d’une sauvegarde.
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
