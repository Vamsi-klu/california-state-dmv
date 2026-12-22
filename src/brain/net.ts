import { normal, sigmoid } from './rand.ts'
import type { Rand } from './rand.ts'

/** All weights of a model in one block, with their gradients and the Adam optimizer's running averages. */
export class Weights {
  w: Float32Array
  g: Float32Array
  private m: Float32Array
  private v: Float32Array
  private t = 0
  constructor(size: number) { this.w = new Float32Array(size); this.g = new Float32Array(size); this.m = new Float32Array(size); this.v = new Float32Array(size) }
  private calm(clip: number) { let norm = 0; for (let i = 0; i < this.g.length; i++) norm += this.g[i] * this.g[i]; return Math.min(1, clip / (Math.sqrt(norm) + 1e-9)) }
  /**
   * A plain step, for learning live from one person. It keeps nothing in memory, so saving and loading changes nothing.
   * `anchor` pulls gently back toward the trained weights, so a few odd answers cannot undo the training.
   * There is no limit on the size of a slope here: misses have longer slopes than right answers, so a limit would teach the model to expect too much.
   */
  nudge(rate: number, anchor: Float32Array, pull: number) {
    const { w, g } = this, a = rate, b = rate * pull
    for (let i = 0; i < w.length; i++) { w[i] -= a * g[i] + b * (w[i] - anchor[i]); g[i] = 0 }
  }
  /** One Adam step, for training on many learners. */
  step(rate: number, anchor?: Float32Array, pull = 0, clip = 1) {
    const { w, g, m, v } = this
    const scale = this.calm(clip)
    this.t++
    const a = rate * Math.sqrt(1 - 0.999 ** this.t) / (1 - 0.9 ** this.t)
    for (let i = 0; i < w.length; i++) {
      const d = g[i] * scale
      m[i] += 0.1 * (d - m[i]); v[i] += 0.001 * (d * d - v[i])
      w[i] -= a * m[i] / (Math.sqrt(v[i]) + 1e-7) + (anchor ? rate * pull * (w[i] - anchor[i]) : 0)
      g[i] = 0
    }
  }
}

const fill = (w: Float32Array, from: number, inputs: number, outputs: number, rand: Rand, gain = 1) => {
  const s = gain * Math.sqrt(2 / (inputs + outputs))
  for (let i = 0; i < inputs * outputs; i++) w[from + i] = normal(rand) * s
}

/* ---------- A network that reads a sequence of answers ---------- */

/** Positions of the numbers that are not zero. Most inputs are zero, and skipping them saves most of the work. */
const spots = (x: Float32Array): number[] => { const out: number[] = []; for (let j = 0; j < x.length; j++) if (x[j] !== 0) out.push(j); return out }

/**
 * Knowledge tracing with a gated recurrent unit (GRU). After every answer it updates a short summary of the learner.
 * To judge a question it combines that summary with what is known about the question. The question's facts also have
 * a direct line to the output, so the network starts from the statistics and learns what they miss.
 */
export class Tracer {
  readonly p: Weights
  readonly X: number
  readonly Q: number
  readonly H: number
  readonly K: number
  /* Where each part starts. `wx` holds one column per input, `wh` and `head` one row per unit. */
  private at: { wx: number; wh: number; b: number; head: number; headB: number; out: number; outB: number; skip: number }
  constructor(X: number, Q: number, H: number, K: number, rand?: Rand) {
    this.X = X; this.Q = Q; this.H = H; this.K = K
    const wx = 0, wh = 3 * H * X, b = wh + 3 * H * H, head = b + 3 * H, headB = head + K * (H + Q), out = headB + K, outB = out + K, skip = outB + 1
    this.at = { wx, wh, b, head, headB, out, outB, skip }
    this.p = new Weights(skip + Q)
    if (rand) {
      const size = (n: number) => Math.sqrt(2 / n)
      for (let i = 0; i < wh; i++) this.p.w[i] = normal(rand) * size(X + H)
      for (let i = wh; i < b; i++) this.p.w[i] = normal(rand) * size(2 * H)
      fill(this.p.w, head, H + Q, K, rand); fill(this.p.w, out, K, 1, rand, 0.3)
    }
  }
  start(): Float32Array { return new Float32Array(this.H) }
  /** Takes away the random start of some inputs. Rare ones then have no say until training gives them one. */
  hush(xs: number[], qs: number[]) {
    const { H, Q, K, p: { w }, at } = this
    for (const j of xs) w.fill(0, at.wx + j * 3 * H, at.wx + (j + 1) * 3 * H)
    for (const j of qs) for (let k = 0; k < K; k++) w[at.head + k * (H + Q) + H + j] = 0
  }

  /** One update of the summary. `z`, `r` and `c` receive the two gates and the candidate, `rh` the part of the old summary that passed. */
  private gates(h: Float32Array, x: Float32Array, on: number[], z: Float32Array, r: Float32Array, c: Float32Array, rh: Float32Array, next: Float32Array) {
    const { H, p: { w }, at } = this, sum = this.sum
    for (let i = 0; i < 3 * H; i++) sum[i] = w[at.b + i]
    for (const j of on) { const v = x[j], col = at.wx + j * 3 * H; for (let i = 0; i < 3 * H; i++) sum[i] += v * w[col + i] }
    for (let i = 0; i < 2 * H; i++) { let s = sum[i]; const row = at.wh + i * H; for (let j = 0; j < H; j++) s += w[row + j] * h[j]; sum[i] = s }
    for (let i = 0; i < H; i++) { z[i] = sigmoid(sum[i]); r[i] = sigmoid(sum[H + i]); rh[i] = r[i] * h[i] }
    for (let i = 0; i < H; i++) { let s = sum[2 * H + i]; const row = at.wh + (2 * H + i) * H; for (let j = 0; j < H; j++) s += w[row + j] * rh[j]; c[i] = Math.tanh(s); next[i] = (1 - z[i]) * h[i] + z[i] * c[i] }
  }
  private get sum(): Float64Array { return (this.sums ??= new Float64Array(3 * this.H)) }
  private sums?: Float64Array

  /** The summary after one more answer. */
  read(h: Float32Array, x: Float32Array): Float32Array {
    const { H } = this, next = new Float32Array(H)
    this.gates(h, x, spots(x), new Float32Array(H), new Float32Array(H), new Float32Array(H), new Float32Array(H), next)
    return next
  }

  /** The score of a right answer before squashing. `hidden` receives the middle layer. */
  judge(h: Float32Array, q: Float32Array, hidden: Float32Array = new Float32Array(this.K), on = spots(q)): number {
    const { H, Q, K, p: { w }, at } = this
    let s = w[at.outB]
    for (let k = 0; k < K; k++) {
      let a = w[at.headB + k]
      const row = at.head + k * (H + Q)
      for (let j = 0; j < H; j++) a += w[row + j] * h[j]
      for (const j of on) a += w[row + H + j] * q[j]
      hidden[k] = Math.tanh(a)
      s += w[at.out + k] * hidden[k]
    }
    for (const j of on) s += w[at.skip + j] * q[j]
    return s
  }

  /** Room to work in, kept between lessons. */
  private desk(n: number) {
    if (!this.table || this.table.zs.length < n) {
      const room = (size: number) => Array.from({ length: n }, () => new Float32Array(size))
      this.table = { next: room(this.H), zs: room(this.H), rs: room(this.H), cs: room(this.H), rhs: room(this.H), mids: room(this.K) }
    }
    return this.table
  }
  private table?: Record<'next' | 'zs' | 'rs' | 'cs' | 'rhs' | 'mids', Float32Array[]>

  /** Adds up gradients over a run of answers, back through time. Returns the average log loss. A `ys` below 0 is read but not learned from. `end` receives the last summary. */
  learn(h0: Float32Array, xs: Float32Array[], qs: Float32Array[], ys: ArrayLike<number>, end?: Float32Array): number {
    const { H, Q, K, p: { w, g }, at } = this
    const n = xs.length, { next, zs, rs, cs, rhs, mids } = this.desk(n), hs: Float32Array[] = [h0, ...next]
    const onX = xs.map(spots), onQ = qs.map(spots), errs = new Float64Array(n)
    let loss = 0
    for (let t = 0; t < n; t++) {
      const pr = sigmoid(this.judge(hs[t], qs[t], mids[t], onQ[t]))
      if (ys[t] >= 0) { loss -= Math.log(Math.max(1e-6, ys[t] ? pr : 1 - pr)); errs[t] = (pr - ys[t]) / n }
      this.gates(hs[t], xs[t], onX[t], zs[t], rs[t], cs[t], rhs[t], hs[t + 1])
    }
    end?.set(hs[n])
    let dh = new Float64Array(H), back = new Float64Array(H)
    const d = new Float64Array(3 * H), drh = new Float64Array(H)
    for (let t = n - 1; t >= 0; t--) {
      const h = hs[t], x = xs[t], q = qs[t], z = zs[t], r = rs[t], c = cs[t], rh = rhs[t], mid = mids[t]
      back.fill(0)
      /* Back through the update of the summary. The last one has no later answer to learn from. */
      if (t < n - 1) {
        drh.fill(0)
        for (let i = 0; i < H; i++) { d[i] = dh[i] * (c[i] - h[i]) * z[i] * (1 - z[i]); d[2 * H + i] = dh[i] * z[i] * (1 - c[i] * c[i]); back[i] = dh[i] * (1 - z[i]) }
        for (let i = 0; i < H; i++) { const e = d[2 * H + i], row = at.wh + (2 * H + i) * H; for (let j = 0; j < H; j++) { drh[j] += w[row + j] * e; g[row + j] += e * rh[j] } }
        for (let i = 0; i < H; i++) { d[H + i] = drh[i] * h[i] * r[i] * (1 - r[i]); back[i] += drh[i] * r[i] }
        for (let i = 0; i < 2 * H; i++) { const e = d[i], row = at.wh + i * H; for (let j = 0; j < H; j++) { g[row + j] += e * h[j]; back[j] += e * w[row + j] } }
        for (let i = 0; i < 3 * H; i++) g[at.b + i] += d[i]
        for (const j of onX[t]) { const v = x[j], col = at.wx + j * 3 * H; for (let i = 0; i < 3 * H; i++) g[col + i] += v * d[i] }
      }
      /* Back through the judgement made before this answer. */
      const e = errs[t], on = onQ[t]
      g[at.outB] += e
      for (let k = 0; k < K; k++) {
        g[at.out + k] += e * mid[k]
        const f = e * w[at.out + k] * (1 - mid[k] * mid[k]), row = at.head + k * (H + Q)
        g[at.headB + k] += f
        for (let j = 0; j < H; j++) { g[row + j] += f * h[j]; back[j] += f * w[row + j] }
        for (const j of on) g[row + H + j] += f * q[j]
      }
      for (const j of on) g[at.skip + j] += e * q[j]
      const swap = dh; dh = back; back = swap
    }
    return loss / n
  }
}

/* ---------- A network that values each move ---------- */

/**
 * A plain network with two middle layers. For a situation it gives the long-run value of every move.
 * With `start`, it begins from a value that can be worked out directly, and only learns what that misses.
 */
export class Values {
  readonly p: Weights
  readonly sizes: number[]
  private from: number[] = []
  private start?: (x: Float32Array, move: number) => number
  constructor(sizes: number[], rand?: Rand, start?: (x: Float32Array, move: number) => number) {
    this.sizes = sizes; this.start = start
    let n = 0
    for (let l = 1; l < sizes.length; l++) { this.from.push(n); n += (sizes[l - 1] + 1) * sizes[l] }
    this.p = new Weights(n)
    if (rand) for (let l = 1; l < sizes.length; l++) fill(this.p.w, this.from[l - 1], sizes[l - 1], sizes[l], rand, l === sizes.length - 1 ? 0.1 : 1.3)
  }
  /** Sets the last layer to zero, so every value is the starting one. */
  quiet() { this.p.w.fill(0, this.from[this.from.length - 1]) }
  /** Activations of every layer. The last one holds the values. Weights can be swapped for an older copy. */
  run(x: Float32Array, w = this.p.w): Float32Array[] {
    const out = [x]
    for (let l = 1; l < this.sizes.length; l++) {
      const a = out[l - 1], n = this.sizes[l], m = this.sizes[l - 1], at = this.from[l - 1], b = at + n * m
      const y = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        let s = w[b + i]
        const row = at + i * m
        for (let j = 0; j < m; j++) s += w[row + j] * a[j]
        y[i] = l === this.sizes.length - 1 ? s + (this.start?.(x, i) ?? 0) : s > 0 ? s : 0.01 * s
      }
      out.push(y)
    }
    return out
  }
  /** Adds the gradient that moves the value of one move toward `target`. Uses the Huber loss, so one odd reward cannot shake everything. */
  learn(x: Float32Array, move: number, target: number, share: number): number {
    const layers = this.run(x)
    const L = this.sizes.length - 1
    const err = layers[L][move] - target
    let d = new Float32Array(this.sizes[L])
    d[move] = Math.max(-1, Math.min(1, err)) * share
    const { w, g } = this.p
    for (let l = L; l > 0; l--) {
      const a = layers[l - 1], n = this.sizes[l], m = this.sizes[l - 1], at = this.from[l - 1], b = at + n * m
      const back = new Float32Array(m)
      for (let i = 0; i < n; i++) {
        const e = d[i]
        if (e === 0) continue
        const row = at + i * m
        g[b + i] += e
        for (let j = 0; j < m; j++) { g[row + j] += e * a[j]; back[j] += e * w[row + j] }
      }
      if (l > 1) for (let j = 0; j < m; j++) back[j] *= a[j] > 0 ? 1 : 0.01
      d = back
    }
    return Math.abs(err)
  }
}
