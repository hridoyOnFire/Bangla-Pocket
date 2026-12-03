import { memo, type ReactNode } from 'react'
import type { Color, PieceType } from './chessEngine'

/** Gradients shared by every piece. Render once per page, next to the board. */
export function ChessDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="cz-light" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#fffdf6" />
          <stop offset="0.55" stopColor="#f0e5c6" />
          <stop offset="1" stopColor="#c9b583" />
        </linearGradient>
        <linearGradient id="cz-dark" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#566078" />
          <stop offset="0.5" stopColor="#1f2434" />
          <stop offset="1" stopColor="#06080e" />
        </linearGradient>
      </defs>
    </svg>
  )
}

const BASE = 'M10 40 h25 v-2.5 c0-1.6-1-2.5-2.5-2.5 h-20 c-1.5 0-2.5.9-2.5 2.5z'

/** Silhouettes in a 45 by 45 box. `main` shapes get the gradient; `detail` strokes sit on top. */
const SHAPES: Record<PieceType, { main: string[]; detail: string[] }> = {
  P: {
    main: [
      BASE,
      'M17 35 c0-7 2.5-11 5.5-12.5 c3 1.5 5.5 5.5 5.5 12.5z',
      'M16.5 20.5 c0-1.2 2.7-2 6-2 s6 .8 6 2 c0 1.2-2.7 2-6 2 s-6-.8-6-2z',
      'M17.3 12.5 a5.2 5.2 0 1 0 10.4 0 a5.2 5.2 0 1 0 -10.4 0z',
    ],
    detail: [],
  },
  R: {
    main: [BASE, 'M14.5 18.5 h16 l1.5 4.5 -1.2 12 h-16.6 l-1.2 -12z', 'M12 9.5 h5 v3 h3.5 v-3 h4 v3 h3.5 v-3 h5 v9 h-21z'],
    detail: ['M13 23 h19'],
  },
  N: {
    main: [
      BASE,
      'M12.5 35 c.5-8 2.5-12 5.5-15.5 c-2.2.4-4 1.6-5.6 3.6 l-2.4-2 c1.4-5.6 5.8-10.2 11.6-11.4 c5.6-1.2 11 2.4 12.4 8.6 c1.2 5.4-.4 11.6-1 16.7z',
    ],
    detail: ['M21.6 9.7 c1.8 3.4 2.2 8 .5 13', 'M23.4 14.6 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0', 'M11.4 21.6 l1.6.8'],
  },
  B: {
    main: [
      BASE,
      'M16.5 35 c.4-4 2-6.4 6-7.6 c4 1.2 5.6 3.6 6 7.6z',
      'M15 27.5 c0-1 3.4-1.8 7.5-1.8 s7.5.8 7.5 1.8 c0 1-3.4 1.8-7.5 1.8 s-7.5-.8-7.5-1.8z',
      'M22.5 10 c-4.2 3.2-7 6.4-7 10.2 c0 3.2 2.2 5 3.8 6 h6.4 c1.6-1 3.8-2.8 3.8-6 c0-3.8-2.8-7-7-10.2z',
      'M20.3 7.5 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0z',
    ],
    detail: ['M20.2 16.8 h4.6 M22.5 14.5 v4.6'],
  },
  Q: {
    main: [
      BASE,
      'M12 34 L9.5 15 L15.5 24 L16 12 L20.5 23 L22.5 10.5 L24.5 23 L29 12 L29.5 24 L35.5 15 L33 34 Z',
      'M7.6 13.5 a1.9 1.9 0 1 0 3.8 0 a1.9 1.9 0 1 0 -3.8 0z',
      'M14.1 10.5 a1.9 1.9 0 1 0 3.8 0 a1.9 1.9 0 1 0 -3.8 0z',
      'M20.6 9 a1.9 1.9 0 1 0 3.8 0 a1.9 1.9 0 1 0 -3.8 0z',
      'M27.1 10.5 a1.9 1.9 0 1 0 3.8 0 a1.9 1.9 0 1 0 -3.8 0z',
      'M33.6 13.5 a1.9 1.9 0 1 0 3.8 0 a1.9 1.9 0 1 0 -3.8 0z',
    ],
    detail: ['M13 30 h19'],
  },
  K: {
    main: [
      BASE,
      'M12.5 35 c.8-4.5 4.5-7 10-7 s9.2 2.5 10 7z',
      'M13.5 28 c0-8 4-13 9-13 s9 5 9 13z',
      'M21.2 2.5 h2.6 v3 h3 v2.6 h-3 v3 h-2.6 v-3 h-3 v-2.6 h3z',
    ],
    detail: ['M15.5 24 h14'],
  },
}

/** One crisp chess piece. Light pieces are warm ivory with a gold rim; dark pieces are obsidian with a theme-tinted sheen. */
export const ChessPiece = memo(function ChessPiece({ color, type, className }: { color: Color; type: PieceType; className?: string }) {
  const light = color === 'w'
  const shape = SHAPES[type]
  const rim = light ? 'rgb(var(--sun))' : 'rgb(var(--lime))'
  const ink = light ? 'rgba(60,40,10,0.75)' : 'rgba(255,255,255,0.7)'
  const body: ReactNode[] = shape.main.map((d, i) => <path key={i} d={d} />)
  return (
    <svg viewBox="0 0 45 45" className={className} aria-hidden="true" focusable="false">
      <ellipse cx="22.5" cy="39.5" rx="14.5" ry="2.6" fill="rgba(0,0,0,0.38)" />
      <g fill={light ? 'url(#cz-light)' : 'url(#cz-dark)'} stroke={rim} strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round">
        {body}
      </g>
      <g fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="0.7" strokeLinejoin="round" transform="translate(-0.5 -0.5)" opacity={light ? 0.9 : 0.55}>
        {shape.main.slice(1).map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      <g fill="none" stroke={ink} strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
        {shape.detail.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  )
})
