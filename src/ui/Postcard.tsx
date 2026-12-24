import { useId } from 'react'
import type { ReactNode } from 'react'
import type { DayNo } from '../lib/engine'

/* Seven stops, drawn as layered landscapes. viewBox is 800x500, and the lower 90 is always road. */

const Pine = ({ x, y, s = 1, c }: { x: number; y: number; s?: number; c: string }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} fill={c} d="M0-90 16-56H8L24-28H12L32 4H5V16H-5V4H-32L-12-28H-24L-8-56H-16Z" />
)
const Palm = ({ x, y, s = 1, c = '#2a2147' }: { x: number; y: number; s?: number; c?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke={c} strokeLinecap="round">
    <path d="M0 0C6-60 2-120 12-176" strokeWidth="8" />
    <path d="M12-176c-18-22-44-20-58-4M12-176c-12-28-34-38-52-34M12-176c2-28 22-42 42-38M12-176c18-20 44-16 56 2M12-176c-14-6-34 4-40 24M12-176c14-4 32 6 38 26" strokeWidth="7" />
  </g>
)
const Joshua = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} stroke="#1c1836" strokeLinecap="round" fill="none">
    <path d="M0 0V-70M0-40C-6-62-34-58-36-92M0-56C8-84 34-74 38-112M0-70C-4-92 6-104 0-126" strokeWidth="13" />
    <g strokeWidth="5">
      {[[-36, -98], [38, -118], [0, -132]].map(([a, b]) => (
        <path key={a} d={`M${a} ${b}l-20-6M${a} ${b}l-16-18M${a} ${b}l0-26M${a} ${b}l16-18M${a} ${b}l20-6M${a} ${b}l-18 8M${a} ${b}l18 8`} />
      ))}
    </g>
  </g>
)
const Road = ({ edge = '#4b7a58' }: { edge?: string }) => (
  <>
    <rect y="402" width="800" height="14" fill={edge} />
    <rect y="412" width="800" height="90" fill="#343b3f" />
    <rect y="412" width="800" height="4" fill="#fff" opacity=".7" />
    <path d="M0 456H800" stroke="#ffc72c" strokeWidth="6" strokeDasharray="44 30" />
  </>
)
const lin = (id: string, stops: [string, string][]) => (
  <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">{stops.map(([o, c]) => <stop key={o} offset={o} stopColor={c} />)}</linearGradient>
)

const ART: Record<DayNo, (id: string) => ReactNode> = {
  1: (id) => (
    <>
      <defs>{lin(id, [['0', '#0f4b47'], ['.55', '#4fa28d'], ['1', '#d8efc8']])}</defs>
      <rect width="800" height="500" fill={`url(#${id})`} />
      <g fill="#f4ffd9" opacity=".22"><path d="M420-20 250 420H380L470-20ZM520-20 470 420H640L590-20ZM330-20 60 420H170L380-20Z" /></g>
      <g fill="#2c7a6b" opacity=".55">{[30, 110, 205, 300, 372, 455, 540, 610, 700, 770].map((x, i) => <path key={x} d={`M${x} 420V-10h${14 + (i % 3) * 5}V420Z`} />)}</g>
      <g fill="#7c3a22">
        <path d="M-20 420C6 380 4 200 10-10H92C96 200 98 380 128 420Z" /><path d="M646 420c22-40 24-220 30-430h70c4 210 8 390 34 430Z" />
        <path d="M212 420c12-30 14-220 18-430h36c2 210 4 400 18 430ZM520 420c12-30 14-220 18-430h32c2 210 6 400 20 430Z" fill="#64301f" />
      </g>
      <g stroke="#4c2114" strokeWidth="4" opacity=".7"><path d="M34 410C44 300 34 160 40-10M66 410C58 300 68 160 62-10M700 410c8-110-2-250 6-420M724 410c-6-110 4-250-2-420M246 410c4-120-2-240 2-420M554 410c4-120-2-240 2-420" fill="none" /></g>
      <g fill="#0f4b47">{[150, 330, 400, 480, 620].map((x) => <path key={x} d={`M${x - 44} 416c4-26 18-40 44-44 26 4 40 18 44 44Z`} />)}</g>
      <g fill="#1d6b54">{[176, 366, 440, 600].map((x) => <path key={x} d={`M${x - 30} 416c0-20 10-30 30-32 20 2 30 12 30 32Z`} />)}</g>
      <Road edge="#1d6b54" />
    </>
  ),
  2: (id) => (
    <>
      <defs>{lin(id, [['0', '#2f6f9f'], ['.6', '#9cc9dd'], ['1', '#e8f3f2']])}</defs>
      <rect width="800" height="500" fill={`url(#${id})`} />
      <path d="M0 300 90 220 190 262 300 196 420 268 560 210 690 262 800 214V420H0Z" fill="#6c9fae" />
      <rect y="306" width="800" height="110" fill="#2b6d86" /><path d="M0 330H800M40 352H760M0 374H800" stroke="#4e93aa" strokeWidth="3" strokeDasharray="60 46" />
      <g stroke="#d1462f" fill="none">
        <path d="M-60 120Q80 330 230 70Q400 420 570 70Q720 330 860 120" strokeWidth="7" />
        <g strokeWidth="2.5">{Array.from({ length: 27 }, (_, i) => {
          const x = 246 + i * 12
          const t = (x - 230) / 340
          const y = (1 - t) ** 2 * 70 + 2 * t * (1 - t) * 420 + t * t * 70
          return <path key={x} d={`M${x} ${Math.min(y, 288)}V288`} />
        })}</g>
      </g>
      <g fill="#c03d28"><path d="M216 60h28V360h-28ZM556 60h28V360h-28Z" /></g>
      <g fill="#9cc9dd"><path d="M224 84h12v38h-12ZM224 136h12v44h-12ZM224 196h12v52h-12ZM564 84h12v38h-12ZM564 136h12v44h-12ZM564 196h12v52h-12Z" /></g>
      <rect x="-10" y="284" width="820" height="13" fill="#c03d28" /><path d="M0 300H800" stroke="#8e2c1d" strokeWidth="3" />
      <g fill="#fff"><path opacity=".88" d="M-20 262c30-34 78-26 96-6 24-22 70-14 82 8 34-10 60 6 62 24H-20Z" /><path opacity=".8" d="M600 268c20-28 60-24 78-6 24-22 62-16 78 6 20-8 50 0 56 20H594Z" /><path opacity=".6" d="M320 128c14-20 44-18 56-4 18-14 46-8 54 8 18-4 30 4 32 14H314Z" /></g>
      <path d="M0 416V350c60-10 120 6 180 30s120 24 180 36Z" fill="#3c7a55" /><path d="M800 416v-50c-80-6-130 12-200 50Z" fill="#4b8d63" />
      <Road edge="#3c7a55" />
    </>
  ),
  3: (id) => (
    <>
      <defs>{lin(id, [['0', '#3d8fd0'], ['.7', '#bfe2f3'], ['1', '#f3f8e6']])}</defs>
      <rect width="800" height="500" fill={`url(#${id})`} />
      <g fill="#fff" opacity=".85"><path d="M90 110c12-22 42-20 54-4 18-12 42-4 46 12H86ZM330 70c10-18 36-16 46-4 16-10 36-2 40 12H326Z" /></g>
      <path d="M-10 420V130L70 104l60 30 30 120 40 20V420Z" fill="#8a97a3" /><path d="M-10 420V130L70 104l18 80-30 60 34 176Z" fill="#a4b0ba" />
      <path d="M440 420c6-130 26-250 86-292 40-26 92-18 106 24l16 96 40 40 30 132Z" fill="#9aa7b2" />
      <path d="M632 152c-10-10-24-14-38-12l-16 88 22 60-20 132H718l-30-132-40-40Z" fill="#74828f" />
      <path d="M526 128c-36 30-56 110-62 200l20-40 14-90 28 40Z" fill="#b8c3cb" />
      <path d="M176 250c10 40 6 100 14 170h16c-10-60-4-120-14-172Z" fill="#eaf6fb" />
      <path d="M150 420c60-70 180-100 330-60v60Z" fill="#6ca06a" />
      <g>{[210, 262, 318, 372, 430].map((x, i) => <Pine key={x} x={x} y={404} s={0.7 + (i % 2) * 0.25} c="#3d7a50" />)}</g>
      <g>{[20, 82, 148, 484, 560, 636, 712, 778].map((x, i) => <Pine key={x} x={x} y={410} s={1.15 + (i % 3) * 0.3} c={i % 2 ? '#1f5a3d' : '#27694a'} />)}</g>
      <Road edge="#3d7a50" />
    </>
  ),
  4: (id) => (
    <>
      <defs>{lin(id, [['0', '#2d9fb8'], ['.62', '#bfe8e2'], ['1', '#fff3c9']])}</defs>
      <rect width="800" height="500" fill={`url(#${id})`} />
      <circle cx="128" cy="150" r="42" fill="#fff6d2" />
      <rect y="250" width="620" height="170" fill="#167d92" /><path d="M0 280H470M30 312H450M0 346H440" stroke="#48a9b8" strokeWidth="4" strokeDasharray="70 40" />
      <path d="M800 420V60L700 86 640 150 560 178 520 260 470 290 452 420Z" fill="#4e8f58" /><path d="M640 150 610 260 660 330 640 420H800V60L700 86Z" fill="#66a565" />
      <path d="M-10 420V300l70-24 60 40 20 104Z" fill="#8c6b4c" /><path d="M-10 300l70-24 60 40-46 4-40-16-44 14Z" fill="#66a565" />
      <g fill="#e9e2d0"><path d="M100 268H560v18H100Z" /><path d="M150 420C176 330 250 300 330 300s154 30 180 120h-22C462 346 400 318 330 318s-132 28-158 102Z" />
        {[176, 208, 240, 272, 304, 348, 380, 412, 444, 476].map((x) => <path key={x} d={`M${x} 284h8v${x < 200 || x > 470 ? 90 : x < 230 || x > 430 ? 56 : 34}h-8Z`} />)}
      </g>
      <path d="M60 420c10-20 40-26 60-14s46 2 60 14ZM520 420c20-18 50-20 70-6s40 0 50 6Z" fill="#fff" />
      <path d="M190 392c20-16 44-12 56 0s40-8 60 4 40 0 60 8" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <Road edge="#4e8f58" />
    </>
  ),
  5: (id) => (
    <>
      <defs>{lin(id, [['0', '#4b2a7b'], ['.45', '#e2557a'], ['.8', '#ffa94d'], ['1', '#ffd97a']])}</defs>
      <rect width="800" height="500" fill={`url(#${id})`} />
      <circle cx="250" cy="300" r="66" fill="#ffe9a8" /><rect y="304" width="800" height="112" fill="#7a3a86" />
      <path d="M190 322H310M170 344H330M200 366H300" stroke="#ffcf7a" strokeWidth="7" strokeLinecap="round" /><path d="M400 330H800M0 352H140M420 372H760" stroke="#96539c" strokeWidth="4" strokeDasharray="60 40" />
      <g stroke="#2a2147" fill="none">
        <circle cx="560" cy="200" r="86" strokeWidth="8" /><circle cx="560" cy="200" r="66" strokeWidth="3" />
        {Array.from({ length: 8 }, (_, i) => <path key={i} d="M560 200V114" strokeWidth="4" transform={`rotate(${i * 45} 560 200)`} />)}
        <path d="M560 200 512 316M560 200l48 116" strokeWidth="8" />
      </g>
      {Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return <circle key={i} cx={560 + 86 * Math.sin(a)} cy={200 - 86 * Math.cos(a)} r="12" fill={i % 2 ? '#ffc72c' : '#4fd0c4'} /> })}
      <path d="M640 316c10-60 34-100 50-60s26 20 40 60M430 316c14-30 30-40 44-14" fill="none" stroke="#2a2147" strokeWidth="6" />
      <g fill="#2a2147"><rect x="380" y="312" width="440" height="16" />{[400, 450, 500, 550, 600, 650, 700, 750].map((x) => <rect key={x} x={x} y="326" width="8" height="90" />)}<path d="M664 312v-34h56v34Z" /></g>
      <path d="M0 416c80-26 180-34 330-14l60 14Z" fill="#f2b36b" />
      <Palm x={70} y={414} s={1.5} /><Palm x={150} y={414} s={1.1} /><Palm x={744} y={416} s={1.35} />
      <Road edge="#c97b45" />
    </>
  ),
  6: (id) => (
    <>
      <defs>{lin(id, [['0', '#101a4a'], ['.5', '#53459b'], ['.82', '#e07a8b'], ['1', '#ffb987']])}</defs>
      <rect width="800" height="500" fill={`url(#${id})`} />
      <g fill="#fff">{Array.from({ length: 54 }, (_, i) => <circle key={i} cx={(i * 137.5) % 800} cy={(i * 61.8) % 230} r={i % 7 === 0 ? 2.8 : 1.4} opacity={0.5 + (i % 5) / 10} />)}</g>
      <path d="M640 82a34 34 0 1 0 30 50 28 28 0 0 1-30-50Z" fill="#fff1c9" />
      <path d="M0 330 120 288 240 316 380 270 520 312 660 282 800 322V420H0Z" fill="#7b4a86" />
      <g fill="#b9624f"><path d="M250 420c-8-60 20-96 64-96 20-30 74-30 90 4 40-8 70 30 64 92Z" /><path d="M314 324c-10 30 0 50-4 96M404 328c6 30-10 60 0 92" stroke="#8f4640" strokeWidth="6" fill="none" /><path d="M290 372c40-14 100-16 150 4" stroke="#8f4640" strokeWidth="6" fill="none" /></g>
      <path d="M314 324c20-30 74-30 90 4-30-14-60-14-90-4Z" fill="#dd8a68" />
      <path d="M0 420v-24c160-24 300 8 420-2s250-22 380 2v24Z" fill="#8c4a56" />
      <Joshua x={120} y={414} s={1.5} /><Joshua x={600} y={412} s={1.2} /><Joshua x={716} y={414} s={1.75} /><Joshua x={224} y={410} s={0.7} />
      <Road edge="#6b3a50" />
    </>
  ),
  7: (id) => (
    <>
      <defs>{lin(id, [['0', '#1f8fd6'], ['.7', '#a8def2'], ['1', '#eafaf5']])}</defs>
      <rect width="800" height="500" fill={`url(#${id})`} />
      <circle cx="670" cy="96" r="46" fill="#ffe27a" /><g fill="#fff"><path d="M130 100c14-24 46-22 58-4 20-14 46-4 50 14H126ZM420 70c10-18 36-16 46-4 16-10 36-2 40 12H416Z" /></g>
      <g fill="#5c93b5"><path d="M330 310V190h40v120ZM376 310V150l24-16 24 16v160ZM430 310V206h36v104ZM472 310V168h42v142ZM520 310V196l20-22 20 22v114ZM566 310V226h44v84ZM616 310V206h30v104Z" /></g>
      <g fill="#a8d3e6">{[340, 386, 440, 482, 530, 576].map((x) => [0, 1, 2, 3].map((r) => <path key={`${x}${r}`} d={`M${x} ${222 + r * 20}h20v7h-20Z`} />))}</g>
      <rect y="304" width="800" height="112" fill="#2383a8" /><path d="M0 330H800M60 354H740M0 378H800" stroke="#56abc6" strokeWidth="4" strokeDasharray="64 44" />
      <path d="M-20 304C80 200 220 210 330 304" fill="none" stroke="#2f5d86" strokeWidth="11" /><g stroke="#2f5d86" strokeWidth="7">{[40, 90, 140, 190, 240].map((x) => <path key={x} d={`M${x} ${x < 60 ? 252 : x > 220 ? 240 : 226}V330`} />)}</g>
      <g><path d="M520 376h70l-12 16h-46Z" fill="#c8321f" /><path d="M552 372V296l34 72ZM546 372v-60l-24 56Z" fill="#fff" /><path d="M690 360h54l-10 13h-36Z" fill="#ffc72c" /><path d="M714 356v-60l26 56ZM709 356v-46l-18 42Z" fill="#fff" /></g>
      <Palm x={50} y={416} s={1.2} c="#1d5a45" /><Palm x={786} y={416} s={1.3} c="#1d5a45" />
      <Road edge="#e8cf96" />
    </>
  ),
}

const ALT: Record<DayNo, string> = {
  1: 'Sunlight through giant redwood trees', 2: 'Golden Gate Bridge in the fog', 3: 'Half Dome and pine trees in Yosemite',
  4: 'Bixby Bridge on the Big Sur coast', 5: 'Santa Monica pier at sunset', 6: 'Joshua trees under the stars', 7: 'San Diego bay with sailboats',
}

export const Postcard = ({ day, className = '' }: { day: DayNo; className?: string }) => {
  const uid = useId()
  return <svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMax slice" role="img" aria-label={ALT[day]} className={`postcard ${className}`}>{ART[day](`p${day}-${uid}`)}</svg>
}

/** The postcard uncovers one tile for every question answered, right or wrong. */
export const HiddenPostcard = ({ day, shown, of, name }: { day: DayNo; shown: number; of: number; name?: string }) => {
  const cols = of === 36 ? 9 : 8
  return (
    <div className="hidden-card" role="img" aria-label={`Postcard, ${shown} of ${of} pieces uncovered`}>
      {shown > 0 && <Postcard day={day} />}
      <div className="tiles" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }} aria-hidden="true">
        {Array.from({ length: of }, (_, i) => <i key={i} className={(i * 7) % of < shown ? 'off' : ''} />)}
      </div>
      {name && <span className="place">{name}</span>}
    </div>
  )
}

/** The yellow car, seen from the side. */
export const SideCar = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 150 70" className={`side-car ${className}`} aria-hidden="true">
    <ellipse cx="75" cy="63" rx="66" ry="5" fill="#000" opacity=".3" />
    <path d="M8 50V38c0-7 5-11 13-12l20-3L58 7c3-3 7-4 11-4h28c6 0 10 2 13 6l12 15 16 4c6 2 9 6 9 12v10Z" fill="#ffc72c" />
    <path d="M47 23 61 10c2-2 5-3 8-3h7v16ZM82 7h14c4 0 7 1 9 4l9 12H82Z" fill="#17201d" />
    <path d="M8 40h139v5H8Z" fill="#17201d" opacity=".14" /><rect x="138" y="32" width="9" height="7" rx="3" fill="#fff" /><rect x="7" y="33" width="7" height="8" rx="3" fill="#d8412f" />
    <g className="wheel"><circle cx="38" cy="51" r="13" fill="#17201d" /><circle cx="38" cy="51" r="5.500" fill="#dfe6e4" /></g>
    <g className="wheel"><circle cx="114" cy="51" r="13" fill="#17201d" /><circle cx="114" cy="51" r="5.500" fill="#dfe6e4" /></g>
  </svg>
)
