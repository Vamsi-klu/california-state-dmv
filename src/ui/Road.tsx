import type { LinesId, SignalId } from '../data'

const ASPHALT = '#3a4145'
const YEL = '#ffc72c'

/** A car seen from above, pointing up, centered on 0,0. */
export const TopCar = ({ color, scale = 1 }: { color: string; scale?: number }) => (
  <g transform={`scale(${scale})`}>
    <rect x="-13" y="-22" width="26" height="45" rx="8" fill="#0006" transform="translate(2 3)" />
    <rect x="-13" y="-22" width="26" height="44" rx="8" fill={color} />
    <path d="M-10 -8c3-4 17-4 20 0l-2 7H-8Z" fill="#17201d" opacity=".82" />
    <path d="M-8 12h16l2 5c-4 3-16 3-20 0Z" fill="#17201d" opacity=".7" />
    <rect x="-10" y="-21.5" width="6" height="3.5" rx="1.5" fill="#fff" /><rect x="4" y="-21.5" width="6" height="3.5" rx="1.5" fill="#fff" />
  </g>
)

/* ---------- Traffic signals ---------- */

const arrowUp = 'M0 -13 11 1H4V12H-4V1H-11Z'
const LAMPS: Record<SignalId, { lamp: 0 | 1 | 2; color: string; arrow?: number; flash?: boolean } | null> = {
  red: { lamp: 0, color: '#ff4b36' },
  redArrow: { lamp: 0, color: '#ff4b36', arrow: 90 },
  flashRed: { lamp: 0, color: '#ff4b36', flash: true },
  yellow: { lamp: 1, color: YEL },
  flashYellow: { lamp: 1, color: YEL, flash: true },
  flashYellowArrow: { lamp: 1, color: YEL, arrow: -90, flash: true },
  green: { lamp: 2, color: '#35d08a' },
  greenArrow: { lamp: 2, color: '#35d08a', arrow: -90 },
  dark: null,
}
const SIGNAL_ALT: Record<SignalId, string> = {
  red: 'Solid red light', redArrow: 'Red right arrow', flashRed: 'Flashing red light', yellow: 'Solid yellow light', flashYellow: 'Flashing yellow light',
  flashYellowArrow: 'Flashing yellow left arrow', green: 'Solid green light', greenArrow: 'Green left arrow', dark: 'Traffic light with no lights on',
}

export const Signal = ({ id }: { id: SignalId }) => {
  const on = LAMPS[id]
  return (
    <svg viewBox="0 0 120 230" role="img" aria-label={SIGNAL_ALT[id]} className="art art-signal">
      <rect x="54" y="0" width="12" height="24" fill="#5d686d" />
      <rect x="18" y="14" width="84" height="206" rx="16" fill="#17201d" />
      <rect x="23" y="19" width="74" height="196" rx="12" fill="none" stroke="#ffc72c" strokeWidth="3" />
      {[0, 1, 2].map((i) => {
        const lit = on?.lamp === i
        const cy = 52 + i * 65
        return (
          <g key={i}>
            <circle cx="60" cy={cy} r="26" fill="#2c3437" />
            {lit && (
              <g className={on.flash ? 'flash' : undefined}>
                <circle cx="60" cy={cy} r="34" fill={on.color} opacity=".22" />
                {on.arrow === undefined
                  ? <circle cx="60" cy={cy} r="25" fill={on.color} />
                  : <path d={arrowUp} fill={on.color} transform={`translate(60 ${cy}) rotate(${on.arrow}) scale(1.7)`} />}
              </g>
            )}
          </g>
        )
      })}
    </svg>
  )
}

/* ---------- Lane markings, seen from above. Your car is yellow and points up. ---------- */

const V = ({ x, dash, c = YEL, w = 4 }: { x: number; dash?: boolean; c?: string; w?: number }) => (
  <path d={`M${x} 0V240`} stroke={c} strokeWidth={w} strokeDasharray={dash ? '26 20' : undefined} />
)
const LINES_ALT: Record<LinesId, string> = {
  doubleYellow: 'Two solid yellow lines down the middle of a two-way road',
  brokenYours: 'A broken yellow line on your side and a solid one on the other side',
  solidYours: 'A solid yellow line on your side and a broken one on the other side',
  barrier: 'Two sets of solid double yellow lines with a gap between them',
  dashedWhite: 'Broken white lines between lanes going the same way',
  doubleWhite: 'Double solid white lines between your lane and the carpool lane',
  yieldLine: 'A row of white triangles across your lane, pointing at you',
  centerTurn: 'A center lane with a solid outer line and a broken inner line on each side',
  hov: 'A lane with a white diamond painted on it',
}
const GREY = '#dfe6e4'
const diamond = (x: number, y: number) => <path d={`M${x} ${y - 34} ${x + 13} ${y} ${x} ${y + 34} ${x - 13} ${y}Z`} fill="none" stroke="#fff" strokeWidth="5" />

export const Lines = ({ id }: { id: LinesId }) => {
  const sameWay = id === 'dashedWhite' || id === 'doubleWhite' || id === 'hov'
  return (
    <svg viewBox="0 0 280 240" role="img" aria-label={LINES_ALT[id]} className="art art-lines">
      <rect width="280" height="240" rx="14" fill="#7fb58a" />
      <rect x="22" width="236" height="240" fill={ASPHALT} />
      {id !== 'yieldLine' && <><V x={30} c={sameWay ? YEL : '#fff'} w={3} /><V x={250} c="#fff" w={3} /></>}

      {id === 'doubleYellow' && <><V x={136} /><V x={144} /><Car x={84} y={70} down color={GREY} /><Car x={196} y={172} /></>}
      {id === 'brokenYours' && <><V x={135} /><V x={145} dash /><Car x={196} y={62} color={GREY} /><Car x={196} y={178} /></>}
      {id === 'solidYours' && <><V x={135} dash /><V x={145} /><Car x={196} y={62} color={GREY} /><Car x={196} y={178} /></>}
      {id === 'barrier' && <>
        <V x={118} /><V x={126} /><V x={154} /><V x={162} />
        <Car x={74} y={70} down color={GREY} /><Car x={206} y={172} />
      </>}
      {id === 'dashedWhite' && <><V x={103} dash c="#fff" /><V x={177} dash c="#fff" /><Car x={66} y={80} color={GREY} /><Car x={140} y={172} /></>}
      {id === 'doubleWhite' && <>
        <V x={101} c="#fff" /><V x={109} c="#fff" /><V x={178} dash c="#fff" />
        {diamond(65, 60)}<Car x={65} y={168} color={GREY} /><Car x={143} y={172} />
      </>}
      {id === 'hov' && <><V x={103} c="#fff" /><V x={177} dash c="#fff" />{diamond(66, 58)}{diamond(66, 168)}<Car x={140} y={172} /></>}
      {id === 'centerTurn' && <>
        <V x={92} /><V x={100} dash /><V x={188} /><V x={180} dash />
        <path d="M130 214v-34a14 14 0 0 0-14-12h-2M150 26v34a14 14 0 0 0 14 12h2" fill="none" stroke="#fff" strokeWidth="5" />
        <path d="M116 158v20l-12-10ZM164 62v20l12-10Z" fill="#fff" />
        <Car x={62} y={74} down color={GREY} /><Car x={219} y={176} />
      </>}
      {id === 'yieldLine' && <>
        <rect x="22" y="0" width="236" height="64" fill="#474f54" />
        <path d="M140 92V240" stroke={YEL} strokeWidth="4" />
        {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${152 + i * 21} 78h16l-8 22Z`} fill="#fff" />)}
        <Car x={200} y={176} /><g transform="translate(84 32) rotate(90)"><TopCar color={GREY} scale={1.2} /></g>
      </>}
    </svg>
  )
}
const Car = ({ x, y, down, color = YEL }: { x: number; y: number; down?: boolean; color?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${down ? 180 : 0})`}><TopCar color={color} scale={1.3} /></g>
)

/* ---------- Hand signals, seen from behind the car ---------- */

const ARM = { left: 'M74 92H18', right: 'M74 92H40V44', stop: 'M74 92H40V138' }
const HANDPOS = { left: [14, 92], right: [40, 38], stop: [40, 144] }
const HAND_ALT = { left: 'Driver\'s left arm straight out of the window', right: 'Driver\'s left arm bent up at the elbow', stop: 'Driver\'s left arm bent down at the elbow' }

export const Hand = ({ id }: { id: 'left' | 'right' | 'stop' }) => (
  <svg viewBox="0 0 260 200" role="img" aria-label={HAND_ALT[id]} className="art art-hand">
    <rect width="260" height="200" rx="14" fill="#cfe6ee" />
    <rect y="160" width="260" height="40" fill={ASPHALT} />
    <rect x="80" y="150" width="22" height="26" rx="5" fill="#17201d" /><rect x="198" y="150" width="22" height="26" rx="5" fill="#17201d" />
    <path d="M92 104 106 60a12 12 0 0 1 11-8h66a12 12 0 0 1 11 8l14 44Z" fill="#00694e" />
    <path d="M106 98 116 66a6 6 0 0 1 6-4h56a6 6 0 0 1 6 4l10 32Z" fill="#bfe0ea" />
    <circle cx="130" cy="84" r="11" fill="#17201d" opacity=".55" /><path d="M116 98c2-10 26-10 28 0Z" fill="#17201d" opacity=".55" />
    <rect x="70" y="100" width="160" height="58" rx="14" fill="#00694e" />
    <rect x="78" y="112" width="24" height="14" rx="4" fill="#ff5a45" /><rect x="198" y="112" width="24" height="14" rx="4" fill="#ff5a45" />
    <rect x="126" y="122" width="48" height="20" rx="3" fill="#fff" />
    <path d={ARM[id]} transform="translate(18 0)" fill="none" stroke="#ffc72c" strokeWidth="15" strokeLinejoin="round" strokeLinecap="round" />
    <circle cx={HANDPOS[id][0] + 18} cy={HANDPOS[id][1]} r="10" fill="#c98a5e" />
  </svg>
)
