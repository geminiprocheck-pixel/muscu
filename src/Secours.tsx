import { Component, type ReactNode } from 'react'
import { jourLocal } from './db'
import { exporter } from './sauvegarde'
import { donnerFichier } from './telephone'

/** Si un écran plante, une sortie plutôt qu'une page blanche. Les données, elles, sont déjà enregistrées. */
export class Secours extends Component<{ children: ReactNode }, { plante: boolean }> {
  state = { plante: false }
  static getDerivedStateFromError = () => ({ plante: true })

  render() {
    if (!this.state.plante) return this.props.children
    return (
      <div className="ecran">
        <main className="corps texte">
          <h1>Muscu a eu un problème</h1>
          <p>Tes séries validées sont enregistrées. Repars de l’accueil, puis reprends ta séance.</p>
          <p>Si ça recommence, crée une sauvegarde avant toute autre chose.</p>
        </main>
        <footer className="dock">
          <button
            className="secondaire grand"
            onClick={async () => donnerFichier(`muscu-${jourLocal()}.json`, await exporter(Date.now()), 'application/json')}
          >
            Sauvegarder mes données
          </button>
          <button
            className="principal"
            onClick={() => {
              location.hash = '/'
              location.reload()
            }}
          >
            Revenir à l’accueil
          </button>
        </footer>
      </div>
    )
  }
}
