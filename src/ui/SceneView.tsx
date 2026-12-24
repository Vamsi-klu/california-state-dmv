import { useEffect, useMemo, useRef } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import type { Scene, SceneCar } from '../data'
import { TopCar } from './Road'

interface Props {
  scene: Scene
  /** Called when something tappable is chosen. Leave out for a picture only. */
  onPick?: (id: string) => void
  picked?: string
  answer?: string
  /** Show the right answer and play the right order. */
  reveal?: boolean
  /** Change this to play the animation again. */
  playKey?: number
}

const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

const START = { S: [184, 246], N: [136, 74], E: [246, 136], W: [74, 184] } as const
const PATH: Record<string, string> = {
  'S-N': 'M184 246V-50', 'N-S': 'M136 74V370', 'E-W': 'M246 136H-50', 'W-E': 'M74 184H370',
  'S-E': 'M184 246V222Q184 184 222 184H370', 'S-W': 'M184 246V176Q184 136 144 136H-50',
}

/** Moves each item along its path, one after another. */
const useParade = (ids: string[], play: boolean, playKey = 0, paths: Record<string, string>, spin = true) => {
  const refs = useRef<Record<string, SVGGElement | null>>({})
  const key = ids.join()
  useEffect(() => {
    const names = key.split(',').filter(Boolean)
    const tracks = new Map<string, { path: SVGPathElement; len: number }>()
    for (const id of names) {
      if (!paths[id]) continue
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      p.setAttribute('d', paths[id])
      tracks.set(id, { path: p, len: p.getTotalLength() })
    }
    const place = (id: string, t: number) => {
      const g = refs.current[id], track = tracks.get(id)
      if (!g || !track) return
      const { path: p, len } = track
      const a = p.getPointAtLength(Math.min(len, t * len))
      const b = p.getPointAtLength(Math.min(len, t * len + 1))
      const c = p.getPointAtLength(Math.max(0, t * len - 1))
      const deg = (Math.atan2(b.y - c.y, b.x - c.x) * 180) / Math.PI + 90
      g.setAttribute('transform', `translate(${a.x} ${a.y})${spin ? ` rotate(${deg})` : ''}`)
    }
    names.forEach((id) => place(id, 0))
    if (!play || calm()) return
    let raf = 0
    const t0 = performance.now() + 350
    const each = 1500
    const gap = 900
    const tick = (now: number) => {
      let busy = false
      names.forEach((id, i) => {
        const t = Math.max(0, Math.min(1, (now - t0 - i * gap) / each))
        place(id, t * t * (3 - 2 * t))
        if (t < 1) busy = true
      })
      if (busy) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [key, play, playKey, paths, spin])
  return refs
}

export const SceneView = (p: Props) => {
  switch (p.scene.k) {
    case 'cross': return <Cross {...p} scene={p.scene} />
    case 'round': return <Round {...p} />
    case 'hill': return <Hill {...p} />
    case 'truck': return <Truck {...p} />
    case 'curbs': return <Curbs {...p} />
    case 'bus': return <Bus divided={p.scene.divided} />
  }
}

const Hot = ({ id, label, p, children, ring }: { id: string; label: string; p: Props; children: ReactNode; ring: ReactNode }) => {
  const live = !!p.onPick && !p.reveal
  const cls = ['hot', live && 'live', p.picked === id && 'picked', p.reveal && p.answer === id && 'good', p.reveal && p.picked === id && p.answer !== id && 'bad'].filter(Boolean).join(' ')
  const key = (e: KeyboardEvent) => { if (live && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); p.onPick!(id) } }
  return (
    <g className={cls} role={p.onPick ? 'button' : undefined} tabIndex={live ? 0 : undefined} aria-label={p.onPick ? label : undefined}
      data-target={id} onClick={live ? () => p.onPick!(id) : undefined} onKeyDown={key}>
      <g className="ring">{ring}</g>
      {children}
    </g>
  )
}

const Label = ({ x, y, children, anchor = 'middle' }: { x: number; y: number; children: string; anchor?: 'start' | 'middle' | 'end' }) => (
  <text x={x} y={y} textAnchor={anchor} className="scene-label">{children}</text>
)

const LABEL_AT: Record<string, [number, number, 'start' | 'middle' | 'end']> = { S: [220, 262, 'start'], N: [100, 62, 'end'], E: [284, 98, 'middle'], W: [42, 234, 'middle'] }

const Cross = (p: Props & { scene: Extract<Scene, { k: 'cross' }> }) => {
  const { cars, shape, control, ped, order } = p.scene
  const paths = useMemo(() => {
    const m: Record<string, string> = {}
    cars.forEach((c: SceneCar) => { m[c.id] = PATH[`${c.from}-${c.to}`] })
    if (ped) m.ped = 'M229 96V236'
    return m
  }, [cars, ped])
  const refs = useParade(order, !!p.reveal, p.playKey, paths)
  const tee = shape === 'tee'
  return (
    <svg viewBox="0 0 320 320" className="art art-scene" role={p.onPick ? 'group' : 'img'} aria-label="Intersection seen from above">
      <defs><clipPath id="frame"><rect width="320" height="320" rx="16" /></clipPath></defs>
      <g clipPath="url(#frame)">
        <rect width="320" height="320" fill="#8cc59a" />
        <circle cx="52" cy="52" r="24" fill="#5fa673" /><circle cx="276" cy="276" r="26" fill="#5fa673" /><circle cx="44" cy="274" r="18" fill="#5fa673" />{!tee && <circle cx="282" cy="44" r="17" fill="#5fa673" />}
        <rect y="112" width="320" height="96" fill="#3a4145" />
        <rect x="112" y={tee ? 160 : 0} width="96" height="320" fill="#3a4145" />
        <g stroke="#ffc72c" strokeWidth="3">
          {!tee && <path d="M160 0V104" />}<path d="M160 216V320" /><path d={tee ? 'M0 160H320' : 'M0 160H104M216 160H320'} strokeDasharray={tee ? '18 14' : undefined} />
        </g>
        {control === 'stop' && (
          <g>
            <path d="M162 216h44M114 104h44M216 114v44M104 162v44" stroke="#fff" strokeWidth="6" />
            {[[222, 226], [98, 94], [226, 98], [94, 222]].map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y})`}>
                <polygon points="-5,-12 5,-12 12,-5 12,5 5,12 -5,12 -12,5 -12,-5" fill="#c8321f" stroke="#fff" strokeWidth="2" />
                <text y="3" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#fff">STOP</text>
              </g>
            ))}
          </g>
        )}
        {ped && <g fill="#fff">{[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x="216" y={115 + i * 16} width="26" height="9" />)}</g>}
        {cars.map((c) => (
          <Hot key={c.id} id={c.id} label={c.label} p={p} ring={<circle cx={START[c.from][0]} cy={START[c.from][1]} r="32" />}>
            <g ref={(el) => { refs.current[c.id] = el }}><TopCar color={c.color} /></g>
          </Hot>
        ))}
        {ped && (
          <Hot id="ped" label="Pedestrian" p={p} ring={<circle cx="229" cy="96" r="24" />}>
            <g ref={(el) => { refs.current.ped = el }}>
              <ellipse rx="12" ry="7" fill="#7b3fa0" /><circle r="6.5" fill="#5b3a26" />
            </g>
          </Hot>
        )}
        {!p.reveal && cars.map((c) => <Label key={c.id} x={LABEL_AT[c.from][0]} y={LABEL_AT[c.from][1]} anchor={LABEL_AT[c.from][2]}>{c.label}</Label>)}
        {!p.reveal && ped && <Label x={236} y={66}>Pedestrian</Label>}
      </g>
    </svg>
  )
}

const ROUND_PATHS = { red: 'M95 160A65 65 0 0 0 206 206Q226 184 262 184H372', you: 'M184 288V232Q184 222 194 216A65 65 0 0 0 190 102Q184 92 184 60V-50' }
const Round = (p: Props) => {
  const refs = useParade(['red', 'you'], !!p.reveal, p.playKey, ROUND_PATHS)
  return (
    <svg viewBox="0 0 320 320" className="art art-scene" role={p.onPick ? 'group' : 'img'} aria-label="Roundabout seen from above">
      <defs><clipPath id="frameR"><rect width="320" height="320" rx="16" /></clipPath></defs>
      <g clipPath="url(#frameR)">
        <rect width="320" height="320" fill="#8cc59a" />
        <rect y="116" width="320" height="88" fill="#3a4145" /><rect x="116" width="88" height="320" fill="#3a4145" />
        <circle cx="160" cy="160" r="98" fill="#3a4145" />
        <g stroke="#ffc72c" strokeWidth="3"><path d="M160 0V58M160 262V320M0 160H58M262 160H320" /></g>
        <circle cx="160" cy="160" r="36" fill="#5fa673" stroke="#dfe6e4" strokeWidth="5" />
        <g fill="none" stroke="#fff" strokeWidth="4" opacity=".75"><path d="M224 126A73 73 0 0 0 196 97" /></g>
        <path d="M190 90 200 88 200 101Z" fill="#fff" opacity=".75" />
        {[0, 1, 2].map((i) => <path key={i} d={`M${165 + i * 13} 242h11l-5.500 13Z`} fill="#fff" />)}
        <Hot id="red" label="Red car, already inside" p={p} ring={<circle cx="95" cy="160" r="32" />}><g ref={(el) => { refs.current.red = el }}><TopCar color="#d8412f" /></g></Hot>
        <Hot id="you" label="You" p={p} ring={<circle cx="184" cy="288" r="30" />}><g ref={(el) => { refs.current.you = el }}><TopCar color="#ffc72c" /></g></Hot>
        {!p.reveal && <><Label x={220} y={300} anchor="start">You</Label><Label x={66} y={238}>Red, inside</Label></>}
      </g>
    </svg>
  )
}

const SideCar = ({ color, flip }: { color: string; flip?: boolean }) => (
  <g transform={flip ? 'scale(-1 1)' : undefined}>
    <path d="M-32 -8c0-5 4-8 9-9l8-12c2-3 5-4 8-4H8c4 0 7 2 9 4l8 11 6 2c4 1 6 4 6 8v4H-32Z" fill={color} />
    <path d="M-10 -26h9v9h-15ZM3 -26h5c2 0 4 1 5 3l4 6H3Z" fill="#17201d" opacity=".8" />
    <circle cx="-17" cy="-4" r="7" fill="#17201d" /><circle cx="20" cy="-4" r="7" fill="#17201d" />
  </g>
)
const HILL_PATHS = { up: 'M96 208L330 104', down: 'M212 156.500L360 90.700' }
const Hill = (p: Props) => {
  const refs = useParade(['down', 'up'], !!p.reveal, p.playKey, HILL_PATHS, false)
  return (
    <svg viewBox="0 0 320 260" className="art art-scene" role={p.onPick ? 'group' : 'img'} aria-label="Two cars facing each other on a steep narrow road">
      <defs><clipPath id="frameH"><rect width="320" height="260" rx="16" /></clipPath></defs>
      <g clipPath="url(#frameH)">
        <rect width="320" height="260" fill="#bfe3ee" />
        <path d="M0 150 70 70 130 130 190 50 270 120 320 80V260H0Z" fill="#8fb9c4" />
        <path d="M-10 255 330 104V260H-10Z" fill="#6b5a48" /><path d="M-10 255 330 104v12L-10 267Z" fill="#3a4145" />
        {([['up', '#d8412f', 'Car facing uphill'], ['down', '#2f7dd1', 'Car facing downhill']] as const).map(([id, color, label]) => (
          <Hot key={id} id={id} label={label} p={p} ring={<circle cx={id === 'up' ? 96 : 212} cy={id === 'up' ? 190 : 138} r="42" />}>
            <g ref={(el) => { refs.current[id] = el }}><g transform="rotate(-24)"><SideCar color={color} flip={id === 'down'} /></g></g>
          </Hot>
        ))}
        {!p.reveal && <><Label x={70} y={146}>Facing uphill</Label><Label x={218} y={90}>Facing downhill</Label></>}
        {p.reveal && <Label x={160} y={36}>The downhill car backs up</Label>}
      </g>
    </svg>
  )
}

const TRUCK_CARS: [string, number, number, string, string][] = [
  ['seen', 96, 44, '#ffc72c', 'Yellow car, well ahead of the truck'], ['left', 96, 196, '#2f7dd1', 'Blue car, left side of the truck'],
  ['right', 224, 206, '#d8412f', 'Red car, right side of the truck'], ['back', 160, 326, '#7b3fa0', 'Purple car, close behind the truck'],
]
const Truck = (p: Props) => (
  <svg viewBox="0 0 320 370" className="art art-scene" role={p.onPick ? 'group' : 'img'} aria-label="A truck and cars seen from above">
    <rect width="320" height="370" rx="16" fill="#3a4145" />
    <path d="M128 0V370M192 0V370" stroke="#fff" strokeWidth="3" strokeDasharray="24 20" /><path d="M58 0V370" stroke="#ffc72c" strokeWidth="4" /><path d="M262 0V370" stroke="#fff" strokeWidth="4" />
    {(p.reveal || !p.onPick) && (
      <g fill="#ff5a45" opacity=".5" className="nozone">
        <rect x="134" y="66" width="52" height="38" rx="6" /><rect x="68" y="140" width="56" height="100" rx="10" /><rect x="196" y="110" width="60" height="180" rx="10" /><rect x="132" y="290" width="56" height="76" rx="10" />
      </g>
    )}
    <rect x="137" y="142" width="46" height="144" rx="4" fill="#eef5f3" /><path d="M137 168h46M137 214h46M137 256h46" stroke="#c9d5d1" strokeWidth="2" />
    <rect x="139" y="108" width="42" height="32" rx="7" fill="#00694e" /><path d="M143 118c4-5 30-5 34 0v7h-34Z" fill="#17201d" />
    <rect x="130" y="116" width="8" height="5" rx="2" fill="#17201d" /><rect x="182" y="116" width="8" height="5" rx="2" fill="#17201d" />
    {TRUCK_CARS.map(([id, x, y, color, label]) => (
      <Hot key={id} id={id} label={label} p={p} ring={<circle cx={x} cy={y} r="32" />}><g transform={`translate(${x} ${y})`}><TopCar color={color} scale={0.95} /></g></Hot>
    ))}
  </svg>
)

const CURB = [['white', '#ffffff'], ['green', '#2f9e63'], ['yellow', '#ffc72c'], ['red', '#c8321f'], ['blue', '#2f6fd1']] as const
const Curbs = (p: Props) => (
  <svg viewBox="0 0 340 210" className="art art-scene" role={p.onPick ? 'group' : 'img'} aria-label="Five painted curbs">
    <rect width="340" height="210" rx="16" fill="#c9d5d1" /><path d="M0 130H340V194a16 16 0 0 1-16 16H16a16 16 0 0 1-16-16Z" fill="#3a4145" />
    {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${i * 68} 0V104`} stroke="#b3c1bc" strokeWidth="2" />)}
    {CURB.map(([id, color], i) => (
      <Hot key={id} id={id} label={`${id} curb`} p={p} ring={<rect x={i * 68 + 5} y="62" width="58" height="98" rx="10" />}>
        <rect x={i * 68 + 5} y="62" width="58" height="98" fill="transparent" />
        <rect x={i * 68 + 8} y="98" width="52" height="14" fill={color} /><rect x={i * 68 + 8} y="112" width="52" height="22" fill={color} />
        <rect x={i * 68 + 8} y="112" width="52" height="22" fill="#17201d" opacity=".2" />
        <text x={i * 68 + 34} y="88" textAnchor="middle" className="scene-label dark">{id[0].toUpperCase() + id.slice(1)}</text>
      </Hot>
    ))}
  </svg>
)

const Bus = ({ divided }: { divided: boolean }) => (
  <svg viewBox="0 0 320 260" className="art art-scene" role="img" aria-label={divided ? 'School bus on the far side of a divided highway' : 'School bus stopped ahead of you on a two-lane road'}>
    <rect width="320" height="260" rx="16" fill="#8cc59a" />
    {divided ? (
      <>
        <rect x="22" width="122" height="260" fill="#3a4145" /><rect x="176" width="122" height="260" fill="#3a4145" />
        <rect x="144" width="32" height="260" fill="#5fa673" /><rect x="156" width="8" height="260" fill="#dfe6e4" />
        <path d="M83 0V260M237 0V260" stroke="#fff" strokeWidth="3" strokeDasharray="22 18" />
        <g transform="translate(52 104) rotate(180)"><BusBody /></g>
        <g transform="translate(267 196)"><TopCar color="#ffc72c" scale={1.3} /></g><Label x={267} y={248}>You</Label>
      </>
    ) : (
      <>
        <rect x="80" width="160" height="260" fill="#3a4145" /><path d="M157 0V260M163 0V260" stroke="#ffc72c" strokeWidth="3" />
        <g transform="translate(202 78)"><BusBody /></g>
        <g transform="translate(202 206)"><TopCar color="#ffc72c" scale={1.3} /></g><Label x={120} y={212}>You</Label><path d="M140 208h34" stroke="#fff" strokeWidth="2" />
      </>
    )}
  </svg>
)
const BusBody = () => (
  <g>
    <rect x="-22" y="-58" width="44" height="116" rx="7" fill="#f5a800" /><rect x="-22" y="-14" width="44" height="3" fill="#17201d" /><rect x="-22" y="20" width="44" height="3" fill="#17201d" />
    <path d="M-17 -48h34v11h-34Z" fill="#17201d" /><text transform="rotate(-90)" y="4" x="-4" textAnchor="middle" fontSize="13" fontWeight="800" fill="#17201d">SCHOOL</text>
    <g className="flash" fill="#ff3322"><circle cx="-16" cy="52" r="6" /><circle cx="16" cy="52" r="6" /><circle cx="-16" cy="-53" r="6" /><circle cx="16" cy="-53" r="6" /></g>
  </g>
)
