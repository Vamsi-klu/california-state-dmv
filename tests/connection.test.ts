import { afterEach, describe, expect, it, vi } from 'vitest'
import { strictTls } from '../server/db'
import { api } from '../src/lib/account'

afterEach(() => { vi.unstubAllGlobals() })
const answer = (body: string, status: number, type: string) => vi.stubGlobal('fetch', async () => new Response(body, { status, headers: { 'content-type': type } }))

describe('errors from the server', () => {
  it('passes on what our own server says', async () => {
    answer('{"error":"Log in to continue.","code":"signed_out"}', 401, 'application/json')
    await expect(api('me')).rejects.toMatchObject({ status: 401, message: 'Log in to continue.' })
  })
  it('hands over newer progress from another device, which comes without a message', async () => {
    answer('{"code":"behind","rev":7,"state":{"v":2}}', 409, 'application/json')
    await expect(api('sync', {})).rejects.toMatchObject({ status: 409, body: { rev: 7, state: { v: 2 } } })
  })
  it('treats a page from Vercel in front of the app as busy, so progress is sent again and nobody is logged out', async () => {
    for (const status of [200, 401, 403, 429, 502]) {
      answer('<!DOCTYPE html><title>Vercel Security Checkpoint</title>', status, 'text/html')
      await expect(api('sync', {})).rejects.toMatchObject({ status: 503, message: 'The site is busy. Try again in a minute.' })
    }
  })
})

describe('database link', () => {
  it('always checks the certificate', () => {
    expect(strictTls('postgresql://u:p@h/d?sslmode=require')).toBe('postgresql://u:p@h/d?sslmode=verify-full')
    expect(strictTls('postgresql://u:p@h/d?channel_binding=require&sslmode=require')).toBe('postgresql://u:p@h/d?channel_binding=require&sslmode=verify-full')
    expect(strictTls('postgresql://u:p@h/d?sslmode=verify-full')).toBe('postgresql://u:p@h/d?sslmode=verify-full')
    expect(strictTls('postgresql://u:p@localhost/d')).toBe('postgresql://u:p@localhost/d')
  })
})
