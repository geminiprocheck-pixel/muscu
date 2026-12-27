import type { PointerEvent } from 'react'
import { dateCourte } from '../format'

const L = 343
const H = 196
const GAUCHE = 46
const DROITE = L - 12
const HAUT = 12
const BAS = H - 28

/** Trois à cinq valeurs rondes qui encadrent les données. */
function graduations(min: number, max: number): number[] {
  const brut = (max - min || Math.max(max * 0.1, 1)) / 3
  const puissance = 10 ** Math.floor(Math.log10(brut))
  const pas = [1, 2, 2.5, 5, 10].map((x) => x * puissance).find((x) => x >= brut * 0.999)!
  const debut = Math.floor(min / pas)
  const fin = Math.max(Math.ceil(max / pas), debut + 1)
  return Array.from({ length: fin - debut + 1 }, (_, i) => (debut + i) * pas)
}

/**
 * Une mesure dans le temps. Toucher ou glisser choisit la séance la plus proche :
 * sa valeur s'affiche au-dessus, là où le doigt ne la cache pas.
 */
export function Courbe(props: {
  points: { x: number; y: number }[]
  choisi: number
  choisir: (i: number) => void
  format: (y: number) => string
  description: string
}) {
  const { points, choisi, choisir } = props
  const dernier = points.length - 1
  const lignes = graduations(Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y)))
  const [bas, haut] = [lignes[0], lignes.at(-1)!]
  const duree = points[dernier].x - points[0].x
  const px = (x: number) => (duree ? GAUCHE + 8 + ((x - points[0].x) / duree) * (DROITE - GAUCHE - 16) : (GAUCHE + DROITE) / 2)
  const py = (y: number) => BAS - ((y - bas) / (haut - bas)) * (BAS - HAUT)

  const viser = (e: PointerEvent<SVGSVGElement>) => {
    const cadre = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - cadre.left) / cadre.width) * L
    const ecarts = points.map((p) => Math.abs(px(p.x) - x))
    choisir(ecarts.indexOf(Math.min(...ecarts)))
  }
  const c = points[choisi]
  return (
    <svg
      className="courbe"
      viewBox={`0 0 ${L} ${H}`}
      role="img"
      aria-label={props.description}
      tabIndex={0}
      onPointerDown={viser}
      onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && viser(e)}
      onKeyDown={(e) => {
        const pas = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
        if (pas) choisir(Math.min(dernier, Math.max(0, choisi + pas)))
      }}
    >
      {lignes.map((y) => (
        <g key={y}>
          <line className="grille" x1={GAUCHE} x2={DROITE} y1={py(y)} y2={py(y)} />
          <text x={GAUCHE - 8} y={py(y)} dy="0.35em" textAnchor="end">
            {props.format(y)}
          </text>
        </g>
      ))}
      {duree > 0 ? (
        <>
          <text x={GAUCHE} y={H - 8}>
            {dateCourte(points[0].x)}
          </text>
          <text x={DROITE} y={H - 8} textAnchor="end">
            {dateCourte(points[dernier].x)}
          </text>
        </>
      ) : (
        <text x={px(points[0].x)} y={H - 8} textAnchor="middle">
          {dateCourte(points[0].x)}
        </text>
      )}
      <line className="viseur" x1={px(c.x)} x2={px(c.x)} y1={HAUT} y2={BAS} />
      <polyline className="trace" pathLength={1} points={points.map((p) => `${px(p.x)},${py(p.y)}`).join(' ')} />
      {/* Au-delà de 30 séances, les points se toucheraient : la ligne suffit. */}
      {points.map(
        (p, i) =>
          (points.length <= 30 || i === dernier) &&
          i !== choisi && <circle key={i} className={i === dernier ? 'point dernier' : 'point'} cx={px(p.x)} cy={py(p.y)} r={4} />,
      )}
      <circle className={choisi === dernier ? 'point dernier' : 'point'} cx={px(c.x)} cy={py(c.y)} r={6.5} />
    </svg>
  )
}
