import { useState } from 'react'
import { useTrack } from '../lib/account'
import { NUMBERS } from '../data/numbers'
import { Back } from '../ui/bits'

export const Numbers = ({ onHome }: { onHome: () => void }) => {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const track = useTrack()
  return (
    <main className="page">
      <Back onClick={onHome} />
      <h1>Numbers to know</h1>
      <p>Say the answer out loud, then tap the card to check.</p>
      {NUMBERS.map((g) => (
        <section key={g.group}>
          <h2>{g.group}</h2>
          <div className="flips">
            {g.cards.map(([front, back]) => {
              const id = g.group + front
              return (
                <button key={id} type="button" className={`flip ${open[id] ? 'open' : ''}`} aria-pressed={!!open[id]} onClick={() => { if (!open[id]) track('number_card', { card: front }); setOpen((o) => ({ ...o, [id]: !o[id] })) }}>
                  <span className="front" aria-hidden={!!open[id]}>{front}</span><span className="rear" aria-hidden={!open[id]}>{back}</span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </main>
  )
}
