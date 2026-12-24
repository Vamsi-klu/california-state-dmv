import { QUESTIONS } from '../data'
import { ROAD_LOOK, SHAPE_LOOK } from '../data/looks'
import { DAYS } from '../lib/engine'
import { Postcard } from '../ui/Postcard'
import { VisualView } from '../ui/VisualView'
import { SceneView } from '../ui/SceneView'
import type { RoadSignId, Scene, ShapeId, Visual } from '../data'

/** Development only: every drawing on one page, to check by eye. */
export const Gallery = () => {
  const seen = new Map<string, Visual>()
  const scenes = new Map<string, { scene: Scene; answer: string }>()
  for (const q of QUESTIONS) {
    if (q.visual) seen.set(JSON.stringify(q.visual), q.visual)
    if (q.kind === 'tap') scenes.set(q.id, { scene: q.scene, answer: q.answer })
  }
  const extra: Visual[] = [...(['brokenYellow', 'exitLane', 'sharrow'] as const).map((id) => ({ t: 'lines', id }) as const), { t: 'hand-light' }, ...(Object.keys(SHAPE_LOOK) as ShapeId[]).map((id) => ({ t: 'shape', id }) as const), ...(Object.keys(ROAD_LOOK) as RoadSignId[]).map((id) => ({ t: 'road', id }) as const)]
  for (const v of extra) seen.set(JSON.stringify(v), v)
  return (
    <div className="gallery">
      <div id="g-visuals">{[...seen.values()].map((v, i) => <figure key={i}><VisualView v={v} /><figcaption>{v.t === 'scene' ? v.scene.k : 'id' in v ? v.id : v.t}</figcaption></figure>)}</div>
      <div id="g-scenes">{[...scenes].map(([id, s]) => <figure key={id}><SceneView scene={s.scene} onPick={() => {}} answer={s.answer} /><figcaption>{id}</figcaption></figure>)}</div>
      <div id="g-cards">{DAYS.map((d) => <figure key={d.day}><Postcard day={d.day} /><figcaption>{d.place}</figcaption></figure>)}</div>
    </div>
  )
}
