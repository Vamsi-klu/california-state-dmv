import { useEffect, useRef, useState } from 'react'

/** Longer than the gap between the two taps of a double tap, shorter than anyone needs to read and answer. */
const MOMENT = 350

/**
 * Class for something that just appeared under the finger. The second tap of a double tap was meant for what was there before,
 * so for a moment taps pass through. Keys work at once.
 */
export const useFresh = (): string => {
  const [fresh, setFresh] = useState(true)
  useEffect(() => {
    const cards = [...document.querySelectorAll('.fresh')], until = performance.now() + MOMENT
    let stray = false
    /*
     * A busy phone hears of a tap late, maybe after that moment. So what counts is when the finger came down, and the click it makes goes with it.
     * It is not a first move on the new question either, so whatever measures answers does not hear of it. Taps on anything else, like "Leave", are fine.
     */
    const down = (e: PointerEvent) => {
      const on = (c: Element) => { const r = c.getBoundingClientRect(); return (e.target as Node).contains(c) || (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) }
      stray = e.timeStamp < until && cards.some(on)
      if (stray) e.stopImmediatePropagation()
    }
    /* Keys make clicks too, with a detail of 0. Those always count. */
    const click = (e: MouseEvent) => { if (stray && e.detail) { stray = false; e.stopImmediatePropagation(); e.preventDefault() } }
    addEventListener('pointerdown', down, true); addEventListener('click', click, true)
    const t = setTimeout(() => setFresh(false), MOMENT)
    return () => { clearTimeout(t); removeEventListener('pointerdown', down, true); removeEventListener('click', click, true) }
  }, [])
  return fresh ? 'fresh' : ''
}

/** For the heading of a new card. "Next" takes the focus with it when it goes, so the heading picks it up and a screen reader reads on from there. */
export const useReadFirst = () => {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (!document.activeElement || document.activeElement === document.body) heading.current?.focus({ preventScroll: true }) }, [])
  return heading
}
