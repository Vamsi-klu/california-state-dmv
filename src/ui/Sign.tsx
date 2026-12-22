import type { ReactNode } from 'react'
import type { SignId } from '../data'

export const Y = '#ffc72c'
export const K = '#17201d'
export const R = '#c8321f'
export const W = '#ffffff'

export const Diamond = ({ fill = Y, children }: { fill?: string; children?: ReactNode }) => (
  <>
    <rect x="38" y="38" width="124" height="124" rx="10" transform="rotate(45 100 100)" fill={fill} />
    <rect x="44" y="44" width="112" height="112" rx="7" transform="rotate(45 100 100)" fill="none" stroke={K} strokeWidth="3.5" />
    {children}
  </>
)
export const NoCircle = ({ children }: { children: ReactNode }) => (
  <>
    <rect x="16" y="16" width="168" height="168" rx="12" fill={W} stroke={K} strokeWidth="3" />
    {children}
    <circle cx="100" cy="100" r="66" fill="none" stroke={R} strokeWidth="13" />
    <path d="M54 54 146 146" stroke={R} strokeWidth="13" />
  </>
)
export const head = (x: number, y: number, deg: number, s = 1) => (
  <path d="M0 -15 13 8 -13 8Z" fill={K} transform={`translate(${x} ${y}) rotate(${deg}) scale(${s})`} />
)
export const txt = { fontFamily: 'inherit', fontWeight: 800, textAnchor: 'middle' as const }
const oct = Array.from({ length: 8 }, (_, i) => {
  const a = ((22.5 + 45 * i) * Math.PI) / 180
  return [Math.cos(a), Math.sin(a)]
})
export const octagon = (r: number) => oct.map(([x, y]) => `${100 + r * x},${100 + r * y}`).join(' ')

export const SIGN_ART: Record<SignId, ReactNode> = {
  stop: (
    <>
      <polygon points={octagon(92)} fill={W} stroke={K} strokeWidth="1" />
      <polygon points={octagon(85)} fill={R} />
      <text x="100" y="120" fontSize="56" fill={W} {...txt}>STOP</text>
    </>
  ),
  yield: (
    <>
      <path d="M22 26H178a10 10 0 0 1 9 15L109 172a10 10 0 0 1-18 0L13 41a10 10 0 0 1 9-15Z" fill={R} />
      <path d="M50 52H150L100 137Z" fill={W} />
      <text x="100" y="74" fontSize="20" fill={R} {...txt}>YIELD</text>
    </>
  ),
  doNotEnter: (
    <>
      <rect x="14" y="14" width="172" height="172" rx="10" fill={W} stroke={K} strokeWidth="2" />
      <circle cx="100" cy="100" r="76" fill={R} />
      <rect x="44" y="88" width="112" height="24" rx="3" fill={W} />
      <text x="100" y="74" fontSize="25" fill={W} {...txt}>DO NOT</text>
      <text x="100" y="143" fontSize="25" fill={W} {...txt}>ENTER</text>
    </>
  ),
  wrongWay: (
    <>
      <rect x="6" y="44" width="188" height="112" rx="10" fill={W} stroke={K} strokeWidth="1.5" />
      <rect x="12" y="50" width="176" height="100" rx="7" fill={R} />
      <text x="100" y="96" fontSize="42" fill={W} {...txt}>WRONG</text>
      <text x="100" y="138" fontSize="42" fill={W} {...txt}>WAY</text>
    </>
  ),
  rrAdvance: (
    <>
      <circle cx="100" cy="100" r="88" fill={Y} />
      <circle cx="100" cy="100" r="81" fill="none" stroke={K} strokeWidth="4" />
      <path d="M44 44 156 156M156 44 44 156" stroke={K} strokeWidth="15" />
      <text x="50" y="117" fontSize="46" fill={K} {...txt}>R</text>
      <text x="150" y="117" fontSize="46" fill={K} {...txt}>R</text>
    </>
  ),
  crossbuck: (
    <>
      <rect x="94" y="96" width="12" height="102" fill="#8b9692" />
      <g transform="rotate(-45 100 84)">
        <rect x="6" y="66" width="188" height="36" rx="3" fill={W} stroke={K} strokeWidth="3" />
      </g>
      <g transform="rotate(45 100 84)">
        <rect x="6" y="66" width="188" height="36" rx="3" fill={W} stroke={K} strokeWidth="3" />
        <text x="50" y="92" fontSize="21" fill={K} {...txt}>RAIL</text>
        <text x="152" y="92" fontSize="21" fill={K} {...txt}>ROAD</text>
      </g>
      <g transform="rotate(-45 100 84)">
        <text x="50" y="92" fontSize="21" fill={K} {...txt}>CROS</text>
        <text x="152" y="92" fontSize="21" fill={K} {...txt}>SING</text>
      </g>
    </>
  ),
  school: (
    <>
      <path d="M100 10 184 78V188H16V78Z" fill="#c8e63c" />
      <path d="M100 20 176 82V180H24V82Z" fill="none" stroke={K} strokeWidth="4" strokeLinejoin="round" />
      <g fill={K} stroke={K} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="78" cy="76" r="8" strokeWidth="0" fill={K} transform="translate(0 0) scale(1)" />
        <path d="M78 94v28M78 122l-13 34M78 122l14 34M78 98l-17 18M78 98l19 14" fill="none" />
        <circle cx="128" cy="92" r="7.5" strokeWidth="0" />
        <path d="M128 108v22M128 130l-11 27M128 130l12 27M128 111l-15 13M128 111l15 14" fill="none" strokeWidth="8" />
      </g>
    </>
  ),
  noUturn: (
    <NoCircle>
      <path d="M124 144V92a24 24 0 0 0-48 0v26" fill="none" stroke={K} strokeWidth="15" />
      {head(76, 126, 180, 1.5)}
    </NoCircle>
  ),
  noLeft: (
    <NoCircle>
      <path d="M126 146V124a14 14 0 0 0-14-14H84" fill="none" stroke={K} strokeWidth="14" />
      {head(74, 110, -90, 1.5)}
    </NoCircle>
  ),
  slippery: (
    <Diamond>
      <g transform="translate(100 74)">
        <path d="M-27 14V-2l8-18a6 6 0 0 1 6-4h26a6 6 0 0 1 6 4l8 18v16Z" fill={K} />
        <path d="M-17 -4-12-16h24l5 12Z" fill={Y} />
        <circle cx="-17" cy="5" r="3.5" fill={Y} /><circle cx="17" cy="5" r="3.5" fill={Y} />
      </g>
      <path d="M82 96c-20 14 22 20 4 36s8 16 2 26M118 96c-20 14 22 20 4 36s8 16 2 26" fill="none" stroke={K} strokeWidth="6.5" strokeLinecap="round" transform="translate(8 6) scale(.92)" />
    </Diamond>
  ),
  merge: (
    <Diamond>
      <path d="M94 146V74" stroke={K} strokeWidth="12" />
      {head(94, 70, 0, 1.4)}
      <path d="M126 138c0-20-26-20-29-42" fill="none" stroke={K} strokeWidth="10" />
    </Diamond>
  ),
  laneEnds: (
    <Diamond>
      <path d="M76 140V66" stroke={K} strokeWidth="9" />
      <path d="M130 138v-16l-22-28V58" fill="none" stroke={K} strokeWidth="9" strokeLinejoin="round" />
      <path d="M103 150v-13M103 127v-13" stroke={K} strokeWidth="6" />
    </Diamond>
  ),
  addedLane: (
    <Diamond>
      <path d="M84 140V82" stroke={K} strokeWidth="10" />
      {head(84, 78, 0, 1.15)}
      <path d="M134 130c-3-18-18-16-18-36V82" fill="none" stroke={K} strokeWidth="10" />
      {head(116, 78, 0, 1.15)}
    </Diamond>
  ),
  divided: (
    <Diamond>
      <path d="M91 44h18v24a9 9 0 0 1-18 0Z" fill={K} />
      <path d="M118 144c0-26 10-24 10-46" fill="none" stroke={K} strokeWidth="10" />
      {head(128, 92, 0, 1.15)}
      <path d="M72 80c0 24 10 22 10 42" fill="none" stroke={K} strokeWidth="10" />
      {head(82, 130, 180, 1.15)}
    </Diamond>
  ),
  twoWay: (
    <Diamond>
      <path d="M82 72v46" stroke={K} strokeWidth="11" />
      {head(82, 124, 180, 1.2)}
      <path d="M118 128V82" stroke={K} strokeWidth="11" />
      {head(118, 76, 0, 1.2)}
    </Diamond>
  ),
  winding: (
    <Diamond>
      <path d="M92 146c0-18 24-18 24-34s-32-14-32-32 16-10 16-18" fill="none" stroke={K} strokeWidth="11" strokeLinecap="butt" />
      {head(100, 60, 6, 1.2)}
    </Diamond>
  ),
  slowVehicle: (
    <>
      <path d="M100 14 190 168H10Z" fill={R} stroke={R} strokeWidth="12" strokeLinejoin="round" />
      <path d="M100 58 152 146H48Z" fill="#ff8a1f" />
    </>
  ),
  workAhead: (
    <Diamond fill="#ff8a1f">
      <circle cx="92" cy="62" r="10" fill={K} />
      <path d="M90 78 78 112l22 12v28M78 112l-14 38M90 82l26 22M84 92l34 22" fill="none" stroke={K} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M104 92 140 140" stroke={K} strokeWidth="5" />
      <path d="M124 152c4-20 30-20 34 0Z" fill={K} transform="translate(-6 0)" />
    </Diamond>
  ),
  signalAhead: (
    <Diamond>
      <rect x="78" y="46" width="44" height="108" rx="10" fill={K} />
      <circle cx="100" cy="68" r="13" fill="#e5452f" /><circle cx="100" cy="100" r="13" fill={Y} /><circle cx="100" cy="132" r="13" fill="#2fb574" />
    </Diamond>
  ),
  diamond: <Diamond />,
  rectangle: (
    <>
      <rect x="34" y="8" width="132" height="184" rx="10" fill={W} stroke={K} strokeWidth="2" />
      <rect x="41" y="15" width="118" height="170" rx="6" fill="none" stroke={K} strokeWidth="4" />
      <path d="M62 60h76M62 84h76M74 108h52" stroke="#9aa6a1" strokeWidth="10" strokeLinecap="round" />
    </>
  ),
}

const ALT: Record<SignId, string> = {
  stop: 'Red eight-sided sign that says STOP', yield: 'Red and white triangle that says YIELD', doNotEnter: 'White square with a red circle and white bar',
  wrongWay: 'Red rectangle that says WRONG WAY', rrAdvance: 'Round yellow sign with an X and two letter Rs', crossbuck: 'White X-shaped sign on a post',
  school: 'Five-sided sign with two children walking', noUturn: 'U-turn arrow inside a red circle with a line through it', noLeft: 'Left arrow inside a red circle with a line through it',
  slippery: 'Yellow diamond with a car and wavy tracks', merge: 'Yellow diamond with a side road joining an arrow', laneEnds: 'Yellow diamond where the right line bends inward',
  addedLane: 'Yellow diamond with two arrows running side by side', divided: 'Yellow diamond with arrows on each side of a divider', twoWay: 'Yellow diamond with one arrow up and one down',
  winding: 'Yellow diamond with a curvy arrow', slowVehicle: 'Orange triangle with a red border', workAhead: 'Orange diamond with a person digging',
  signalAhead: 'Yellow diamond with a traffic light', diamond: 'Blank yellow diamond', rectangle: 'White rectangular sign',
}

export const Sign = ({ id }: { id: SignId }) => (
  <svg viewBox="0 0 200 200" role="img" aria-label={ALT[id]} className="art art-sign">{SIGN_ART[id]}</svg>
)
