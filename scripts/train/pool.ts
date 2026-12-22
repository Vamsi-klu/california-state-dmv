import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'

/** Several copies of one job file, each with its own memory, so work can be split over the processor's cores. */
export class Team {
  readonly size: number
  private workers: Worker[]
  /** For every worker, who waits for its next answers. Workers answer in order. */
  private waiting: ((x: unknown) => void)[][]
  constructor(file: URL, size: number) {
    this.size = size
    this.waiting = Array.from({ length: size }, () => [])
    this.workers = Array.from({ length: size }, (_, i) => {
      const w = new Worker(file, { workerData: 'team' })
      w.on('message', (m) => this.waiting[i].shift()!(m))
      w.on('error', (e) => { console.error(e); process.exit(1) })
      return w
    })
  }
  ask<T>(who: number, job: object): Promise<T> { return new Promise((done) => { this.waiting[who].push(done as (x: unknown) => void); this.workers[who].postMessage(job) }) }
  /** One job for everyone. */
  all<T>(make: (who: number) => object): Promise<T[]> { return Promise.all(this.workers.map((_, i) => this.ask<T>(i, make(i)))) }
  /** Many jobs, each for whoever is free. */
  async spread<T>(jobs: object[]): Promise<T[]> {
    const out: T[] = new Array(jobs.length)
    let next = 0
    await Promise.all(this.workers.map(async (_, i) => { while (next < jobs.length) { const k = next++; out[k] = await this.ask<T>(i, jobs[k]) } }))
    return out
  }
  async close() { await Promise.all(this.workers.map((w) => w.terminate())) }
}
/** Called by the job file. */
export const serve = (work: (job: never) => unknown) => { if (!isMainThread && workerData === 'team') parentPort!.on('message', (job) => parentPort!.postMessage(work(job as never))) }
/** Learners `from`, `from + 1` and so on, cut into jobs of `size`. */
export const parts = <T extends object>(from: number, count: number, size: number, extra: T): (T & { from: number; count: number })[] =>
  Array.from({ length: Math.ceil(count / size) }, (_, i) => ({ ...extra, from: from + i * size, count: Math.min(size, count - i * size) }))
