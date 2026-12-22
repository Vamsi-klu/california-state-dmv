/* Numbers in plain words, the same on every screen. */

/** With fewer answers than this, the forecast is mostly what is true for anyone. */
export const EARLY = 20

/** A chance in whole percent. Never quite 0 or 100, because nothing here is certain. */
export const pct = (p: number): string => (p < 0.01 ? 'under 1%' : p > 0.99 ? 'over 99%' : `${Math.round(p * 100)}%`)
export const between = (low: number, high: number): string => {
  if (low < 0.01) return high < 0.01 ? 'under 1%' : `up to ${pct(high)}`
  if (high > 0.99) return low > 0.99 ? 'over 99%' : `${pct(low)} or more`
  return pct(low) === pct(high) ? `about ${pct(low)}` : `between ${pct(low)} and ${pct(high)}`
}
/** Two decimals, and never "-0.00". */
export const two = (x: number): string => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2)
export const points = (x: number): string => { const s = x < 0.05 ? 'under 0.1' : x.toFixed(1); return `${s} ${s === '1.0' ? 'point' : 'points'}` }
export const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
export const time = (ms: number): string => {
  const s = ms / 1000
  if (s < 1) return 'under a second'
  if (s < 9.95) return `${s.toFixed(1)} seconds`
  if (s < 90) return `${Math.round(s)} seconds`
  return s < 5400 ? count(Math.round(s / 60), 'minute') : s < 129_600 ? count(Math.round(s / 3600), 'hour') : count(Math.round(s / 86_400), 'day')
}
export const ago = (ms: number): string => (ms < 10_000 ? 'just now' : `${time(Math.floor(ms / 10_000) * 10_000)} ago`)
