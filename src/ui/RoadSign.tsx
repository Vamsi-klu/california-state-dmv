import type { ReactNode } from 'react'
import { ROAD_LOOK, SHAPE_LOOK } from '../data/looks'
import { OUTLINE } from '../data/outlines'
import type { RoadSignId, ShapeId } from '../data'
import { Diamond, K, NoCircle, R, SIGN_ART, W, Y, head, octagon, txt } from './Sign'

const BLUE = '#0b4a9b'
const GREEN = '#00694e'

/* ---------- Parts ---------- */

/** A yellow diamond with an official outline in it. The outline's own picture is as wide as its diamond, corner to corner. */
const outlined = (id: keyof typeof OUTLINE, shift = '') => (
  <Diamond><g transform={`translate(12.3 12.3) scale(${175.4 / OUTLINE[id].size})`}><path d={OUTLINE[id].d} fill={K} fillRule="evenodd" transform={shift} /></g></Diamond>
)
const line = (d: string, width: number, color = K) => <path d={d} fill="none" stroke={color} strokeWidth={width} />
/** White sign, taller than wide. */
const Tall = ({ children }: { children: ReactNode }) => (
  <><rect x="32" y="8" width="136" height="184" rx="11" fill={W} stroke="#9aa6a1" /><rect x="37" y="13" width="126" height="174" rx="8" fill="none" stroke={K} strokeWidth="4" />{children}</>
)
const Square = ({ fill = W, edge = K, children }: { fill?: string; edge?: string; children: ReactNode }) => (
  <><rect x="14" y="14" width="172" height="172" rx="12" fill={fill} stroke="#9aa6a1" /><rect x="20" y="20" width="160" height="160" rx="8" fill="none" stroke={edge} strokeWidth="4" />{children}</>
)
const say = (rows: [string, number, number][], fill = K, x = 100) => rows.map(([s, y, size]) => <text key={s} x={x} y={y} fontSize={size} fill={fill} {...txt}>{s}</text>)
const NoP = ({ y, r }: { y: number; r: number }) => (
  <>
    <text x="100" y={y + r * 0.62} fontSize={r * 1.72} fill={K} {...txt}>P</text>
    <circle cx="100" cy={y} r={r} fill="none" stroke={R} strokeWidth={r * 0.2} />
    <path d={`M${100 - r * 0.7} ${y - r * 0.7}L${100 + r * 0.7} ${y + r * 0.7}`} stroke={R} strokeWidth={r * 0.2} />
  </>
)

/* ---------- The signs ---------- */

const ART: Record<RoadSignId, ReactNode> = {
  hill: outlined('hill'),
  'lane-ends': outlined('lane-ends'),
  slippery: outlined('slippery'),
  divided: outlined('divided'),
  'divided-ends': outlined('divided-ends'),
  'two-way': outlined('two-way', 'translate(89.36 -81.802)'),
  merge: outlined('merge'),
  roundabout: outlined('roundabout'),
  'cross-road': <Diamond>{line('M47 100H153M100 47V153', 21)}</Diamond>,
  'side-road': <Diamond>{line('M90 47V153M90 100H143', 21)}</Diamond>,
  'sharp-turn': <Diamond>{line('M76 150V108a10 10 0 0 1 10-10H118', 19)}{head(122, 98, 90, 1.9)}</Diamond>,
  curve: <Diamond>{line('M78 152V128c0-28 14-44 38-51', 19)}{head(119, 76, 73, 1.9)}</Diamond>,
  'double-curve': <Diamond>{line('M76 152V138c0-34 46-26 46-62', 18)}{head(122, 71, 0, 1.8)}</Diamond>,
  winding: <Diamond>{line('M88 158c0-11 24-11 24-25s-32-11-32-27 34-12 34-28c0-7-4-10-7-13', 15)}{head(103, 60, -36, 1.5)}</Diamond>,
  'big-arrow': (
    <>
      <rect x="6" y="44" width="188" height="112" rx="10" fill={Y} /><rect x="12" y="50" width="176" height="100" rx="7" fill="none" stroke={K} strokeWidth="4" />
      {line('M30 100H132', 25)}{head(132, 100, 90, 2.7)}
    </>
  ),
  dip: <Diamond>{say([['DIP', 119, 56]])}</Diamond>,
  'stop-ahead': (
    <Diamond>
      {line('M100 82V60', 17)}{head(100, 52, 0, 1.9)}
      <g transform="translate(62 82) scale(.38)"><polygon points={octagon(98)} fill={W} /><polygon points={octagon(86)} fill={R} /></g>
    </Diamond>
  ),
  'yield-ahead': (
    <Diamond>
      {line('M100 86V60', 17)}{head(100, 52, 0, 1.9)}
      <path d="M64 97H136L100 157Z" fill={R} stroke={R} strokeWidth="6" strokeLinejoin="round" /><path d="M83 107H117L100 135Z" fill={W} />
    </Diamond>
  ),
  'signal-ahead': SIGN_ART.signalAhead,
  pedestrian: (
    <Diamond>
      <circle cx="104" cy="50" r="10.5" fill={K} />
      <g fill="none" stroke={K} strokeLinecap="round" strokeLinejoin="round">
        <path d="M103 71 98 101" strokeWidth="19" />
        <path d="M100 104 112 126 115 152" strokeWidth="11.5" /><path d="M96 104 88 128 72 149" strokeWidth="11.5" />
        <path d="M107 69 120 88 134 95" strokeWidth="8.5" /><path d="M98 69 81 82 76 101" strokeWidth="8.5" />
      </g>
    </Diamond>
  ),
  school: (
    <>
      <path d="M100 8 188 78V190H12V78Z" fill="#c8e63c" /><path d="M100 18 180 82V182H20V82Z" fill="none" stroke={K} strokeWidth="4" strokeLinejoin="round" />
      <circle cx="118" cy="66" r="9.5" fill={K} /><circle cx="70" cy="86" r="8.5" fill={K} />
      <g fill="none" stroke={K} strokeLinecap="round" strokeLinejoin="round">
        <path d="M117 86 114 112" strokeWidth="18" /><path d="M116 116 126 140 128 168" strokeWidth="10.5" /><path d="M112 116 104 142 92 166" strokeWidth="10.5" />
        <path d="M121 84 134 102 146 108" strokeWidth="7.5" /><path d="M112 84 98 98 94 112" strokeWidth="7.5" />
        <path d="M69 104 67 124" strokeWidth="16" /><path d="M64 128 60 134H78L74 126" strokeWidth="8" /><path d="M71 134 78 150 80 168" strokeWidth="8.5" /><path d="M64 134 57 152 47 166" strokeWidth="8.5" />
        <path d="M72 102 84 114" strokeWidth="6.5" /><path d="M65 102 54 116 48 124" strokeWidth="6.5" />
      </g>
    </>
  ),
  railroad: SIGN_ART.rrAdvance,
  workers: SIGN_ART.workAhead,
  'slow-vehicle': SIGN_ART.slowVehicle,
  stop: SIGN_ART.stop,
  yield: SIGN_ART.yield,
  'do-not-enter': SIGN_ART.doNotEnter,
  'wrong-way': SIGN_ART.wrongWay,
  'no-right': <NoCircle><g transform="matrix(-1 0 0 1 200 0)"><path d="M126 146V124a14 14 0 0 0-14-14H84" fill="none" stroke={K} strokeWidth="14" />{head(74, 110, -90, 1.5)}</g></NoCircle>,
  'no-left': SIGN_ART.noLeft,
  'no-u-turn': SIGN_ART.noUturn,
  'no-turn-on-red': <Tall>{say([['NO', 58, 44], ['TURN', 98, 40], ['ON', 132, 32], ['RED', 174, 40]])}</Tall>,
  'do-not-pass': <Tall>{say([['DO', 66, 48], ['NOT', 116, 48], ['PASS', 166, 45]])}</Tall>,
  'one-way': (
    <>
      <rect x="4" y="54" width="192" height="92" rx="9" fill={K} /><path d="M16 80H134V64L186 100 134 136V120H16Z" fill={W} />
      <text x="80" y="110" fontSize="27" fill={K} {...txt}>ONE WAY</text>
    </>
  ),
  'left-only': (
    <Square>
      {line('M74 116V96c0-20-9-28-24-31', 12)}{head(45, 64, -76, 1.35)}
      <text x="57" y="164" fontSize="24" fill={K} {...txt}>ONLY</text>
      {line('M95 112V176', 4)}
      {line('M146 172V62', 13)}{head(146, 54, 0, 1.5)}{line('M146 138c0-30-8-42-24-49', 12)}{head(118, 88, -64, 1.3)}
    </Square>
  ),
  'straight-or-left': <Tall>{line('M122 172V60', 15)}{head(122, 50, 0, 1.7)}{line('M122 138c0-34-14-46-42-53', 14)}{head(74, 84, -74, 1.55)}</Tall>,
  'u-turn-only': <Tall>{line('M128 128V78a27 27 0 0 0-54 0V92', 15)}{head(74, 100, 180, 1.7)}{say([['ONLY', 172, 42]])}</Tall>,
  'left-yield-green': <Tall>{say([['LEFT TURN', 43, 19.5], ['YIELD', 79, 34], ['ON GREEN', 106, 19.5]])}<circle cx="100" cy="148" r="25" fill="#0a7a52" /></Tall>,
  'speed-limit': <Tall>{say([['SPEED', 52, 34], ['LIMIT', 86, 34], ['50', 168, 92]])}</Tall>,
  'center-lane': (
    <Tall>
      {say([['CENTER', 42, 27], ['LANE', 68, 27], ['ONLY', 178, 27]])}{line('M50 76H150', 3)}
      {line('M103 154c0-24-6-34-25-38', 10)}{head(72, 115, -78, 1.15)}{line('M97 82c0 24 6 34 25 38', 10)}{head(128, 121, 102, 1.15)}
    </Tall>
  ),
  hov: (
    <>
      <rect x="32" y="8" width="136" height="184" rx="11" fill={W} stroke="#9aa6a1" /><path d="M43 13H157a6 6 0 0 1 6 6V78H37V19a6 6 0 0 1 6-6Z" fill={K} /><rect x="37" y="13" width="126" height="174" rx="8" fill="none" stroke={K} strokeWidth="4" />
      <path d="M100 20 117 45.5 100 71 83 45.5Z" fill="none" stroke={W} strokeWidth="5" strokeLinejoin="round" />{say([['HOV 2+', 120, 32], ['ONLY', 156, 36], ['24 HOURS', 176, 16]])}
    </>
  ),
  disabled: (
    <Square fill={BLUE} edge={BLUE}>
      <circle cx="86" cy="46" r="11" fill={W} />
      <g fill="none" stroke={W} strokeLinecap="round" strokeLinejoin="round"><path d="M87 66 91 108H126L142 146 153 141" strokeWidth="12" /><path d="M90 84H118" strokeWidth="10" /><path d="M76 92A36 36 0 1 0 126 138" strokeWidth="10" /></g>
    </Square>
  ),
  'no-parking': <Square>{<NoP y={100} r={68} />}</Square>,
  'no-parking-hours': (
    <><rect x="32" y="8" width="136" height="184" rx="11" fill={W} stroke="#9aa6a1" /><rect x="37" y="13" width="126" height="174" rx="8" fill="none" stroke={R} strokeWidth="4" /><NoP y={66} r={42} />{say([['8:30 AM', 146, 27], ['TO 5:30 PM', 173, 21]], R)}</>
  ),
  hospital: <Square fill={BLUE} edge={BLUE}><path d="M48 40H78V84H122V40H152V160H122V112H78V160H48Z" fill={W} /></Square>,
  phone: (
    <Square fill={BLUE} edge={BLUE}>
      <path d="M94 40C62 62 62 138 94 160" fill="none" stroke={W} strokeWidth="24" /><g fill={W}><rect x="84" y="30" width="38" height="34" rx="8" transform="rotate(-14 103 47)" /><rect x="84" y="136" width="38" height="34" rx="8" transform="rotate(14 103 153)" /></g>
    </Square>
  ),
  county: (
    <>
      <path d="M100 8 190 62 172 190H28L10 62Z" fill={Y} stroke={Y} strokeWidth="4" strokeLinejoin="round" /><path d="M100 17 181 66 165 183H35L19 66Z" fill={BLUE} />
      {say([['J2', 128, 72], ['COUNTY', 166, 27]], Y)}
    </>
  ),
  'exit-only': (
    <>
      <rect x="2" y="54" width="196" height="92" rx="9" fill={Y} /><rect x="7" y="59" width="186" height="82" rx="6" fill="none" stroke={K} strokeWidth="4" />
      <text x="45" y="110" fontSize="26" fill={K} {...txt}>EXIT</text><text x="149" y="110" fontSize="24" fill={K} {...txt}>ONLY</text>{line('M96 74V107', 10)}{head(96, 113, 180, 1.15)}
    </>
  ),
  guide: (
    <>
      <rect x="4" y="30" width="192" height="140" rx="13" fill={GREEN} /><rect x="10" y="36" width="180" height="128" rx="9" fill="none" stroke={W} strokeWidth="4" />
      <g fill={W} fontFamily="inherit" fontWeight="750" fontSize="31"><text x="62" y="84">Fresno</text><text x="62" y="139">Merced</text></g>
      {line('M12 100H188', 3, W)}
      <g transform="translate(40 73)"><path d="M0 14V-6" stroke={W} strokeWidth="7" /><path d="M0 -20 11 -3H-11Z" fill={W} /></g><g transform="translate(40 128) rotate(-90)"><path d="M0 14V-6" stroke={W} strokeWidth="7" /><path d="M0 -20 11 -3H-11Z" fill={W} /></g>
    </>
  ),
}

/** A road sign from the practice tests, drawn from the federal designs. */
export const RoadSign = ({ id }: { id: RoadSignId }) => <svg viewBox="0 0 200 200" role="img" aria-label={ROAD_LOOK[id]} className="art art-sign">{ART[id]}</svg>

const at = (n: number, r: number, turn: number) => Array.from({ length: n }, (_, i) => { const a = ((turn + (360 / n) * i) * Math.PI) / 180; return `${(100 + r * Math.cos(a)).toFixed(1)},${(100 + r * Math.sin(a)).toFixed(1)}` }).join(' ')
const EDGE: Record<ShapeId, string> = {
  octagon: at(8, 88, 22.5), diamond: '100,14 186,100 100,186 14,100', triangle: '14,28 186,28 100,178', pennant: '18,40 188,100 18,160',
  pentagon: '100,16 184,84 184,184 16,184 16,84', circle: '', rectangle: '40,14 160,14 160,186 40,186',
}
/** A sign outline with nothing on it. One color for all, so the color gives nothing away. */
export const Shape = ({ id }: { id: ShapeId }) => (
  <svg viewBox="0 0 200 200" role="img" aria-label={SHAPE_LOOK[id]} className="art art-sign">
    {id === 'circle' ? <circle cx="100" cy="100" r="86" fill="#343b3f" /> : <polygon points={EDGE[id]} fill="#343b3f" stroke="#343b3f" strokeWidth="8" strokeLinejoin="round" />}
  </svg>
)
