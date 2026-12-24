import { useCallback, useEffect, useState } from 'react'
import type { Bank } from '../../bank/types.ts'
import { BANK_KEY, api, knownBankVersion, noteBankVersion, read, write } from './account'
import type { ApiError } from './account'
import { indexBank } from './bank'
import type { Loaded } from './bank'

type SavedBank = Bank & { checkedAt?: number }
/** Revalidate the question bank at most once an hour unless explicitly retried. */
const FRESH_MS = 60 * 60_000

let now: Loaded | undefined
let checkedAt = 0
let asking: Promise<Loaded> | undefined

const saved = (): SavedBank | undefined => {
  try {
    const b = JSON.parse(read(BANK_KEY) ?? 'null')
    return b && Array.isArray(b.facts) && Array.isArray(b.topics) && typeof b.version === 'string' ? b : undefined
  } catch { return undefined }
}
const hydrate = (): Loaded | undefined => {
  if (!now) {
    const b = saved()
    if (b) { now = indexBank(b); checkedAt = typeof b.checkedAt === 'number' ? b.checkedAt : 0 }
  }
  return now
}
const persist = (b: Bank, at: number) => {
  checkedAt = at
  write(BANK_KEY, JSON.stringify({ version: b.version, topics: b.topics, facts: b.facts, checkedAt: at }))
}

/** The questions from the 20 practice tests. They stay in this browser after the first visit, so practice works offline. */
export const loadBank = (force = false, expectedVersion?: string | number): Promise<Loaded> => {
  hydrate()
  const known = expectedVersion !== undefined && expectedVersion !== null && expectedVersion !== '' ? String(expectedVersion) : knownBankVersion()
  if (!force && now) {
    if (known && now.version === known) {
      checkedAt = Date.now()
      return Promise.resolve(now)
    }
    if (!known && checkedAt > 0 && Date.now() - checkedAt < FRESH_MS && read(BANK_KEY) !== null) {
      return Promise.resolve(now)
    }
  }
  return (asking ??= (async () => {
    try {
      const b = await api<Bank & { same?: boolean }>(`bank${now ? `?have=${now.version}` : ''}`)
      const at = Date.now()
      if (!b.same) { now = indexBank(b); persist(b, at) } else if (now) persist(now, at)
      noteBankVersion(now!.version)
      return now!
    } catch (e) {
      if (!now) throw e
      return now
    } finally { asking = undefined }
  })())
}

/** Starts loading the question bank right after auth settles, or skips the fetch when the cached bank already matches `version`. */
export const primeBank = (version?: string | number) => {
  if (version !== undefined && version !== null && version !== '') noteBankVersion(version)
  void loadBank(false, version).catch(() => {})
}

/** Clears the in-memory bank cache. Used by tests. */
export const resetBankCache = () => { now = undefined; checkedAt = 0; asking = undefined }

export const useBank = (): { bank?: Loaded; error?: string; retry: () => void } => {
  const [bank, setBank] = useState(hydrate)
  const [error, setError] = useState<string>()
  const load = useCallback((force: boolean) => { setError(undefined); loadBank(force).then(setBank).catch((e: ApiError) => setError(e.message)) }, [])
  const retry = useCallback(() => load(true), [load])
  useEffect(() => load(false), [load])
  useEffect(() => {
    if (bank || !error) return
    const on = () => load(false)
    addEventListener('online', on)
    return () => removeEventListener('online', on)
  }, [bank, error, load])
  return { bank, error, retry }
}
