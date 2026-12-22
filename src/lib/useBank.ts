import { useCallback, useEffect, useState } from 'react'
import type { Bank } from '../../bank/types.ts'
import { BANK_KEY, api, read, write } from './account'
import type { ApiError } from './account'
import { indexBank } from './bank'
import type { Loaded } from './bank'

let now: Loaded | undefined
let asking: Promise<Loaded> | undefined

const saved = (): Bank | undefined => { try { const b = JSON.parse(read(BANK_KEY) ?? 'null'); return b && Array.isArray(b.facts) && Array.isArray(b.topics) && typeof b.version === 'string' ? b : undefined } catch { return undefined } }

/** The questions from the 20 practice tests. They stay in this browser after the first visit, so practice works offline. */
export const loadBank = (): Promise<Loaded> => (asking ??= (async () => {
  if (!now) { const b = saved(); if (b) now = indexBank(b) }
  try {
    const b = await api<Bank & { same?: boolean }>(`bank${now ? `?have=${now.version}` : ''}`)
    if (!b.same) { now = indexBank(b); write(BANK_KEY, JSON.stringify(b)) }
  } catch (e) { asking = undefined; if (!now) throw e }
  return now!
})())

export const useBank = (): { bank?: Loaded; error?: string; retry: () => void } => {
  const [bank, setBank] = useState(() => { if (!now) { const b = saved(); if (b) now = indexBank(b) } return now })
  const [error, setError] = useState<string>()
  const retry = useCallback(() => { setError(undefined); loadBank().then(setBank).catch((e: ApiError) => setError(e.message)) }, [])
  useEffect(retry, [retry])
  return { bank, error, retry }
}
