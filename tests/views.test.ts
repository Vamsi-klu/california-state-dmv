import { describe, expect, it } from 'vitest'
import { nameOnly, pathOf } from '../src/lib/views'

describe('page views', () => {
  it('have a name for every page', () => {
    expect([pathOf('', ''), pathOf('drive', ''), pathOf('drill', 'x'), pathOf('topics', '')]).toEqual(['/', '/drive', '/drill', '/topics'])
  })
  it('name a topic only when it is a real one', () => {
    const topics = [{ id: 'park' }]
    expect([pathOf('topics', 'park', topics), pathOf('topics', 'my-name', topics), pathOf('topics', 'park')]).toEqual(['/topics/park', '/topics', undefined])
  })
  it('say nothing but that name', () => {
    expect(nameOnly({ type: 'pageview', url: 'https://trip.test/topics/park?gclid=7#/topics/park' })).toEqual({ type: 'pageview', url: 'https://trip.test/topics/park' })
    expect(nameOnly({ url: 'https://trip.test/#/' }).url).toBe('https://trip.test/')
  })
})
