import { QUESTIONS } from '../data'
import { DAYS } from '../lib/engine'
import { Postcard } from '../ui/Postcard'
import { VisualView } from '../ui/bits'
import { SceneView } from '../ui/SceneView'
import type { Scene, Visual } from '../data'

/** Development only: every drawing on one page, to check by eye. */
export const Gallery = () => {
  const seen = new Map<string, Visual>()
  const scenes = new Map<string, { scene: Scene; answer: string }>()
  for (const q of QUESTIONS) {
    if (q.visual) seen.set(JSON.stringify(q.visual), q.visual)
    if (q.kind === 'tap') scenes.set(q.id, { scene: q.scene, answer: q.answer })
  }
  return (
    <div className="gallery">
      <div id="g-visuals">{[...seen.values()].map((v, i) => <figure key={i}><VisualView v={v} /><figcaption>{v.t === 'scene' ? v.scene.k : v.id}</figcaption></figure>)}</div>
      <div id="g-scenes">{[...scenes].map(([id, s]) => <figure key={id}><SceneView scene={s.scene} onPick={() => {}} answer={s.answer} /><figcaption>{id}</figcaption></figure>)}</div>
      <div id="g-cards">{DAYS.map((d) => <figure key={d.day}><Postcard day={d.day} /><figcaption>{d.place}</figcaption></figure>)}</div>
    </div>
  )
}
