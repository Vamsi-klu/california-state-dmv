import type { Visual } from '../data'
import { Hand, HandLight, Lines, Signal } from './Road'
import { RoadSign, Shape } from './RoadSign'
import { SceneView } from './SceneView'
import { Sign } from './Sign'

export const VisualView = ({ v, demo, playKey }: { v: Visual; demo?: boolean; playKey?: number }) => {
  switch (v.t) {
    case 'sign': return <Sign id={v.id} />
    case 'signal': return <Signal id={v.id} />
    case 'lines': return <Lines id={v.id} />
    case 'hand': return <Hand id={v.id} />
    case 'scene': return <SceneView scene={v.scene} reveal={demo} playKey={playKey} />
    case 'road': return <RoadSign id={v.id} />
    case 'shape': return <Shape id={v.id} />
    case 'hand-light': return <HandLight />
  }
}
