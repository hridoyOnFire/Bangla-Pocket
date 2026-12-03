import { memo, useId, type CSSProperties } from 'react'
import clsx from 'clsx'
import { darken, lighten } from './games/colors'

type HairStyle = 'short' | 'side' | 'curly' | 'long' | 'bob' | 'pony'
type OutfitType = 'hoodie' | 'jacket' | 'tee'

interface Look {
  girl: boolean
  bg: [string, string]
  skin: string
  hair: string
  hairStyle: HairStyle
  outfit: string
  outfitType: OutfitType
  glasses?: boolean
  stubble?: boolean
  accent: string
}

/** Six illustrated characters: three boys and three girls. Pure SVG, so they load instantly and cost nothing to render. */
const LOOKS: Record<string, Look> = {
  arif: { girl: false, bg: ['#5eead4', '#0f766e'], skin: '#d8a074', hair: '#1c1917', hairStyle: 'short', outfit: '#0ea5a4', outfitType: 'hoodie', glasses: true, accent: '#99f6e4' },
  tanha: { girl: true, bg: ['#f9a8d4', '#be185d'], skin: '#e2b08a', hair: '#3b1f14', hairStyle: 'long', outfit: '#db2777', outfitType: 'tee', accent: '#fbcfe8' },
  rafi: { girl: false, bg: ['#93c5fd', '#1d4ed8'], skin: '#c58a5c', hair: '#171717', hairStyle: 'side', outfit: '#1e3a8a', outfitType: 'jacket', accent: '#bfdbfe' },
  nusrat: { girl: true, bg: ['#c4b5fd', '#6d28d9'], skin: '#d49a6a', hair: '#0f0f14', hairStyle: 'bob', outfit: '#8b5cf6', outfitType: 'hoodie', glasses: true, accent: '#ddd6fe' },
  sakib: { girl: false, bg: ['#fcd34d', '#b45309'], skin: '#b97a4b', hair: '#1a1210', hairStyle: 'curly', outfit: '#4d7c0f', outfitType: 'jacket', stubble: true, accent: '#fde68a' },
  mim: { girl: true, bg: ['#fda4af', '#e11d48'], skin: '#e0aa80', hair: '#2a1710', hairStyle: 'pony', outfit: '#f43f5e', outfitType: 'hoodie', accent: '#fecdd3' },
}
const KEYS = Object.keys(LOOKS)

/** Picks a stable character for a handle: the six defaults by name, anything else by a simple hash. */
export function avatarFor(handle: string): string {
  const clean = handle.toLowerCase()
  if (LOOKS[clean]) return clean
  let sum = 0
  for (const ch of clean) sum += ch.charCodeAt(0)
  return KEYS[sum % KEYS.length] ?? 'arif'
}

function HairBack({ style, fill }: { style: HairStyle; fill: string }) {
  if (style === 'long') return <path d="M27 40 C24 18 40 12 50 12 C60 12 76 18 73 40 L77 80 Q64 88 50 82 Q36 88 23 80 Z" fill={fill} />
  if (style === 'bob') return <path d="M27 42 C26 18 42 12 50 12 C60 12 74 18 73 42 L75 64 Q62 69 50 64 Q38 69 25 64 Z" fill={fill} />
  if (style === 'pony') return <path d="M68 26 C88 20 94 46 80 60 C86 46 80 38 68 38 Z" fill={fill} />
  return null
}

function HairFront({ style, fill, accent }: { style: HairStyle; fill: string; accent: string }) {
  switch (style) {
    case 'short':
      return <path d="M30 44 C28 22 44 16 52 17 C68 17 72 30 70 44 C68 36 62 31 52 30 C42 30 34 34 30 44 Z" fill={fill} />
    case 'side':
      return (
        <g>
          <path d="M30 45 C27 22 46 14 58 18 C70 22 72 34 70 45 C66 36 56 28 44 32 C36 35 33 40 30 45 Z" fill={fill} />
          <path d="M44 22 C50 20 58 21 62 25" stroke="#fff" strokeOpacity=".22" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        </g>
      )
    case 'curly':
      return (
        <g fill={fill}>
          {[[34, 30, 9], [44, 23, 9.5], [56, 23, 9.5], [66, 30, 9], [30, 41, 6], [70, 41, 6], [50, 28, 8]].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} />
          ))}
          <ellipse cx="46" cy="21" rx="6" ry="2.4" fill="#fff" opacity=".16" />
        </g>
      )
    case 'long':
      return <path d="M31 41 C32 26 44 21 50 21 C58 21 68 27 69 41 C62 31 54 28 50 30 C44 28 36 31 31 41 Z" fill={fill} />
    case 'bob':
      return <path d="M29 42 C30 26 42 21 50 21 C58 21 70 26 71 42 C68 32 60 29 50 29 C40 29 32 32 29 42 Z" fill={fill} />
    case 'pony':
      return (
        <g>
          <path d="M30 43 C28 22 44 15 52 16 C68 17 72 30 70 43 C66 33 58 28 50 28 C42 28 34 33 30 43 Z" fill={fill} />
          <circle cx="69" cy="31" r="2.4" fill={accent} />
        </g>
      )
  }
}

function Character({ look, uid }: { look: Look; uid: string }) {
  const skinDark = darken(look.skin, 0.28)
  const hairLight = lighten(look.hair, 0.22)
  const outLight = lighten(look.outfit, 0.3)
  const outDark = darken(look.outfit, 0.38)
  const rim: CSSProperties = { stroke: 'rgb(var(--sky) / 0.75)' }
  return (
    <svg viewBox="0 0 100 100" className="size-full" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${uid}bg`} cx="30%" cy="22%" r="95%">
          <stop offset="0" stopColor={look.bg[0]} />
          <stop offset="1" stopColor={look.bg[1]} />
        </radialGradient>
        <radialGradient id={`${uid}sk`} cx="36%" cy="30%" r="80%">
          <stop offset="0" stopColor={lighten(look.skin, 0.32)} />
          <stop offset="0.55" stopColor={look.skin} />
          <stop offset="1" stopColor={skinDark} />
        </radialGradient>
        <linearGradient id={`${uid}ou`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={outLight} />
          <stop offset="0.6" stopColor={look.outfit} />
          <stop offset="1" stopColor={outDark} />
        </linearGradient>
        <linearGradient id={`${uid}ha`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={hairLight} />
          <stop offset="0.6" stopColor={look.hair} />
          <stop offset="1" stopColor={darken(look.hair, 0.4)} />
        </linearGradient>
        <linearGradient id={`${uid}gl`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".6" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${uid}cp`}>
          <circle cx="50" cy="50" r="50" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${uid}cp)`}>
        <rect width="100" height="100" fill={`url(#${uid}bg)`} />
        <circle cx="24" cy="18" r="30" fill="#fff" opacity=".14" />
        <circle cx="86" cy="90" r="26" fill="#000" opacity=".12" />

        <HairBack style={look.hairStyle} fill={`url(#${uid}ha)`} />

        {/* shoulders and outfit */}
        <path d="M6 102 C8 74 28 67 50 67 C72 67 92 74 94 102 Z" fill={`url(#${uid}ou)`} />
        <path d="M62 68 C82 71 93 80 94 102 L68 102 Z" fill="#000" opacity=".14" />
        {look.outfitType === 'hoodie' && (
          <g>
            <path d="M33 70 Q50 86 67 70 Q61 62 50 62 Q39 62 33 70 Z" fill={outLight} />
            <path d="M42 76 L41 90 M58 76 L59 90" stroke="#fff" strokeOpacity=".7" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        )}
        {look.outfitType === 'jacket' && (
          <g>
            <path d="M40 68 L50 90 L60 68 Q50 74 40 68 Z" fill={look.girl ? '#fff' : '#f1f5f9'} />
            <path d="M33 69 L47 92 L41 70 Z M67 69 L53 92 L59 70 Z" fill={outLight} />
            <path d="M50 78 L50 102" stroke={outDark} strokeWidth="1.2" />
          </g>
        )}
        {look.outfitType === 'tee' && <path d="M38 68 Q50 80 62 68 Q56 64 50 64 Q44 64 38 68 Z" fill={darken(look.skin, 0.12)} />}

        {/* neck, ears, head */}
        <path d="M43 55 L43 68 Q50 75 57 68 L57 55 Z" fill={skinDark} />
        <ellipse cx="31" cy="46" rx="3.2" ry="5" fill={look.skin} />
        <ellipse cx="69" cy="46" rx="3.2" ry="5" fill={skinDark} />
        <ellipse cx="50" cy="44" rx="19" ry="21.5" fill={`url(#${uid}sk)`} />
        {look.stubble && <path d="M33 52 Q50 74 67 52 Q63 66 50 68 Q37 66 33 52 Z" fill="#000" opacity=".16" />}

        {/* face */}
        <g>
          <ellipse cx="42" cy="46" rx="3.5" ry="2.9" fill="#fff" />
          <ellipse cx="58" cy="46" rx="3.5" ry="2.9" fill="#fff" />
          <circle cx="42.4" cy="46.2" r="2.1" fill="#2b1a12" />
          <circle cx="58.4" cy="46.2" r="2.1" fill="#2b1a12" />
          <circle cx="43.1" cy="45.4" r=".7" fill="#fff" />
          <circle cx="59.1" cy="45.4" r=".7" fill="#fff" />
          <path d="M37.5 40.5 Q42 38 46.5 40" stroke={look.hair} strokeWidth="1.7" fill="none" strokeLinecap="round" />
          <path d="M53.5 40 Q58 38 62.5 40.5" stroke={look.hair} strokeWidth="1.7" fill="none" strokeLinecap="round" />
          {look.girl && <path d="M38.5 44 L36.5 42.8 M61.5 44 L63.5 42.8" stroke="#1c1917" strokeWidth="1" strokeLinecap="round" />}
          <path d="M49 49 Q50.6 52.4 52 51.6" stroke={skinDark} strokeWidth="1.2" fill="none" strokeLinecap="round" />
          <path d="M44 56 Q50 61 56 56" stroke="#8a3b3b" strokeWidth="1.7" fill="none" strokeLinecap="round" />
          {look.girl && (
            <g fill="#ff6b9a" opacity=".3">
              <circle cx="37" cy="52" r="3.2" />
              <circle cx="63" cy="52" r="3.2" />
            </g>
          )}
        </g>

        <HairFront style={look.hairStyle} fill={`url(#${uid}ha)`} accent={look.accent} />

        {look.glasses && (
          <g fill="#fff" fillOpacity=".1" stroke="#111827" strokeWidth="1.4">
            <circle cx="42" cy="46" r="6" />
            <circle cx="58" cy="46" r="6" />
            <path d="M48 45.5 Q50 44 52 45.5" fill="none" />
            <path d="M37 44 L34 43 M63 44 L66 43" fill="none" />
          </g>
        )}

        {/* soft light: highlight on the head, rim light on the right, glossy sheen on top */}
        <ellipse cx="42" cy="34" rx="9" ry="5" fill="#fff" opacity=".16" />
        <path d="M68 34 Q71 45 66 58" fill="none" strokeWidth="1.8" strokeLinecap="round" style={rim} />
        <path d="M88 82 Q91 90 90 98" fill="none" strokeWidth="2" strokeLinecap="round" style={rim} />
        <ellipse cx="34" cy="20" rx="30" ry="15" transform="rotate(-24 34 20)" fill={`url(#${uid}gl)`} />
      </g>
      <circle cx="50" cy="50" r="49" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="1.2" />
    </svg>
  )
}

/** A glossy circular 3D-style character portrait. The frame takes the active theme colours; selected adds a glow ring. */
export const Avatar3D = memo(function Avatar3D({ who, size = 64, selected = false, className }: { who: string; size?: number; selected?: boolean; className?: string }) {
  const uid = useId().replace(/:/g, '')
  const look = LOOKS[avatarFor(who)] ?? LOOKS.arif
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'relative inline-block shrink-0 rounded-full bg-gradient-to-br from-lime via-sky to-orchid p-[3px] transition-shadow duration-300',
        selected
          ? 'shadow-[0_0_0_3px_rgb(var(--lime)/0.45),0_0_26px_rgb(var(--lime)/0.75)]'
          : 'shadow-[0_10px_22px_-10px_rgb(var(--lime)/0.7)]',
        className,
      )}
      style={{ width: size, height: size }}
    >
      <span className="block size-full overflow-hidden rounded-full bg-black/40 shadow-[inset_0_-6px_10px_rgb(0_0_0/0.35)]">
        <Character look={look} uid={uid} />
      </span>
    </span>
  )
})
