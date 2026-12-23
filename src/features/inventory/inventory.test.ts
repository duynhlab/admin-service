import { describe, expect, it, vi } from 'vitest'
import {
  adjustStock,
  listBalances,
  listMovements,
  listReservations,
  receiveStock,
} from '@/features/inventory/api'
import {
  balancesQuery,
  inventoryKeys,
  movementsQuery,
  reservationsQuery,
  skuTrackedQuery,
} from '@/features/inventory/queries'
import { fetched, queryContext } from '@/test/api-mock'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(() => Promise.resolve(undefined)),
}))

const BASE = '/inventory/v1/protected'

describe('inventory api', () => {
  it('drops an empty SKU filter and sends low_stock only when set', () => {
    void listBalances({ page: 1, page_size: 20, sku_id: '', low_stock: false })
    void listBalances({ page: 1, page_size: 20, sku_id: 'SKU-1', low_stock: true })
    void listMovements({ page: 1, page_size: 20, sku_id: '' })
    void listReservations({ page: 1, page_size: 20, status: 'reserved' })
    expect(fetched().mock.calls).toEqual([
      [`${BASE}/balances`, { query: { page: 1, page_size: 20, sku_id: undefined, low_stock: undefined }, signal: undefined }],
      [`${BASE}/balances`, { query: { page: 1, page_size: 20, sku_id: 'SKU-1', low_stock: 'true' }, signal: undefined }],
      [`${BASE}/movements`, { query: { page: 1, page_size: 20, sku_id: undefined }, signal: undefined }],
      [`${BASE}/reservations`, { query: { page: 1, page_size: 20, status: 'reserved' }, signal: undefined }],
    ])
  })

  it('posts receipts and adjustments with their command id', () => {
    const receipt = { command_id: 'c1', sku_id: 'S', warehouse_id: 1, quantity: 5 }
    const adjustment = { command_id: 'c2', sku_id: 'S', warehouse_id: 1, delta: -2, reason: 'damaged' }
    void receiveStock(receipt)
    void adjustStock(adjustment)
    expect(fetched().mock.calls).toEqual([
      [`${BASE}/receipts`, { method: 'POST', body: receipt }],
      [`${BASE}/adjustments`, { method: 'POST', body: adjustment }],
    ])
  })
})

describe('inventory queries', () => {
  it('keys each list by its query under one root', async () => {
    const q = { page: 1, page_size: 20 }
    expect(balancesQuery(q).queryKey).toEqual(['inventory', 'balances', q])
    expect(movementsQuery(q).queryKey).toEqual(inventoryKeys.movements(q))
    expect(reservationsQuery(q).queryKey).toEqual(['inventory', 'reservations', q])
    await balancesQuery(q).queryFn!(queryContext())
    await movementsQuery(q).queryFn!(queryContext())
    await reservationsQuery(q).queryFn!(queryContext())
    expect(fetched()).toHaveBeenCalledTimes(3)
  })

  it('asks whether a SKU is tracked with a one-row read, never retried', async () => {
    const options = skuTrackedQuery('SKU-9', false)
    expect(options.queryKey).toEqual(['inventory', 'tracked', 'SKU-9'])
    expect(options.enabled).toBe(false)
    expect(options.retry).toBe(false)
    await options.queryFn!(queryContext())
    expect(fetched().mock.calls[0]?.[1]?.query).toMatchObject({ page: 1, page_size: 1, sku_id: 'SKU-9' })
  })
})
