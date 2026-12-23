import { describe, expect, it, vi } from 'vitest'
import { getOverview } from '@/features/analytics/api'
import {
  availability,
  chartSafe,
  filtersSchema,
  money,
  overviewSchema,
  presetFilters,
  type Overview,
} from '@/features/analytics/contract'
import { analyticsKeys, overviewQuery } from '@/features/analytics/queries'
import { fetched, queryContext } from '@/test/api-mock'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(() => Promise.resolve(undefined)),
}))

const NOW = Date.parse('2026-12-20T12:00:00Z')
const at = (secondsAgo: number) => new Date(NOW - secondsAgo * 1000).toISOString()
const filters = { currency: 'USD', from: '2026-11-20', to: '2026-12-20' } as const

function overview(patch: { sources?: Array<Partial<Overview['meta']['sources'][number]>>; meta?: Partial<Overview['meta']> } = {}): Overview {
  const base = ['order', 'checkout', 'payment'] as const
  return {
    filters,
    kpis: {
      settled_capture_minor: '10000',
      refunded_minor: '500',
      net_captured_minor: '9500',
      captured_orders: 3,
      average_captured_order_minor: '3333',
    },
    trend: [{ date: '2026-12-19', settled_capture_minor: '100', refunded_minor: '0', net_captured_minor: '100' }],
    funnel: { checkout_started: 9, order_created: 5, payment_captured: 3, order_completed: 2 },
    top_products: [],
    meta: {
      generated_at: at(10),
      data_through: at(30),
      stale: false,
      sources: base.map((name, i) => ({
        name,
        synced_at: at(20),
        lag_seconds: 5,
        state: 'healthy' as const,
        ...patch.sources?.[i],
      })),
      ...patch.meta,
    },
  }
}

describe('filtersSchema', () => {
  it('accepts a 1 to 90 day UTC interval', () => {
    expect(filtersSchema.safeParse(filters).success).toBe(true)
    expect(filtersSchema.safeParse({ ...filters, from: '2026-09-21' }).success).toBe(true)
  })

  it('rejects an empty, reversed or too long interval, and unknown keys', () => {
    expect(filtersSchema.safeParse({ ...filters, from: filters.to }).success).toBe(false)
    expect(filtersSchema.safeParse({ ...filters, from: '2026-12-21' }).success).toBe(false)
    expect(filtersSchema.safeParse({ ...filters, from: '2026-09-20' }).success).toBe(false)
    expect(filtersSchema.safeParse({ ...filters, extra: 1 }).success).toBe(false)
  })
})

describe('overviewSchema', () => {
  it('parses a well-formed payload', () => {
    expect(overviewSchema.parse(overview())).toEqual(overview())
  })

  it('rejects a payload missing a source or repeating one', () => {
    const repeated = overview()
    repeated.meta.sources[2] = { ...repeated.meta.sources[0]! }
    expect(overviewSchema.safeParse(repeated).success).toBe(false)

    const missing = overview()
    missing.meta.sources.pop()
    expect(overviewSchema.safeParse(missing).success).toBe(false)
  })

  it('rejects money that is not an integer string', () => {
    const bad = overview()
    bad.kpis.refunded_minor = '5.00'
    expect(overviewSchema.safeParse(bad).success).toBe(false)
  })
})

describe('availability', () => {
  it('is healthy when every source and the data are fresh', () => {
    expect(availability(overview(), NOW)).toBe('healthy')
  })

  it('is stale when the server says so, a source says so, or an age passes two minutes', () => {
    expect(availability(overview({ meta: { stale: true } }), NOW)).toBe('stale')
    expect(availability(overview({ sources: [{ state: 'stale' }] }), NOW)).toBe('stale')
    expect(availability(overview({ sources: [{ lag_seconds: 121 }] }), NOW)).toBe('stale')
    expect(availability(overview({ meta: { data_through: at(150) } }), NOW)).toBe('stale')
  })

  it('is unavailable when a source never synced, is down, or is too old', () => {
    expect(availability(overview({ sources: [{ synced_at: null }] }), NOW)).toBe('unavailable')
    expect(availability(overview({ sources: [{ lag_seconds: null }] }), NOW)).toBe('unavailable')
    expect(availability(overview({ sources: [{ state: 'unavailable' }] }), NOW)).toBe('unavailable')
    expect(availability(overview({ sources: [{ synced_at: at(301) }] }), NOW)).toBe('unavailable')
    expect(availability(overview({ meta: { data_through: at(301) } }), NOW)).toBe('unavailable')
  })

  it('distrusts timestamps from the future', () => {
    expect(availability(overview({ sources: [{ synced_at: at(-5) }] }), NOW)).toBe('unavailable')
    expect(availability(overview({ meta: { data_through: at(-5) } }), NOW)).toBe('unavailable')
  })
})

describe('money', () => {
  it('formats integer minor units exactly, beyond the float range', () => {
    expect(money('199990', 'USD')).toBe('$1,999.90')
    expect(money('5', 'USD')).toBe('$0.05')
    expect(money('900719925474099312', 'USD')).toBe('$9,007,199,254,740,993.12')
  })

  it('keeps the sign, including below one dollar', () => {
    expect(money('-250', 'USD')).toBe('-$2.50')
    expect(money('-5', 'USD')).toBe('-$0.05')
  })

  it('shows a dash for no value', () => {
    expect(money(null, 'USD')).toBe('—')
  })
})

describe('chartSafe and presetFilters', () => {
  it('refuses to chart values a float cannot hold', () => {
    const row = { date: '2026-12-19', settled_capture_minor: '1', refunded_minor: '0', net_captured_minor: '1' }
    expect(chartSafe([row])).toBe(true)
    expect(chartSafe([{ ...row, net_captured_minor: '9007199254740991' }])).toBe(false)
    expect(chartSafe([])).toBe(true)
  })

  it('moves from back by the preset, keeping to', () => {
    expect(presetFilters(filters, 7)).toEqual({ ...filters, from: '2026-12-13' })
  })
})

describe('analytics api and query', () => {
  it('reads the overview with the filters and validates the answer', async () => {
    fetched().mockResolvedValueOnce(overview())
    await expect(getOverview(filters)).resolves.toEqual(overview())
    expect(fetched()).toHaveBeenCalledWith('/analytics/v1/protected/commerce/overview', {
      query: { currency: 'USD', from: '2026-11-20', to: '2026-12-20' },
      signal: undefined,
    })
  })

  it('rejects an answer that breaks the contract', async () => {
    fetched().mockResolvedValueOnce({ kpis: {} })
    await expect(getOverview(filters)).rejects.toThrow()
  })

  it('polls every minute and never retries', async () => {
    const options = overviewQuery(filters)
    expect(options.queryKey).toEqual(analyticsKeys.overview(filters))
    expect(options.refetchInterval).toBe(60_000)
    expect(options.retry).toBe(false)
    fetched().mockResolvedValueOnce(overview())
    await options.queryFn!(queryContext())
  })
})
