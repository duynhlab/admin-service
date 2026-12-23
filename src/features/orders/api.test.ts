import { describe, expect, it, vi } from 'vitest'
import { getOrder, listOrders, resolveOrder } from '@/features/orders/api'
import { ordersKeys } from '@/features/orders/queries'
import { fetched } from '@/test/api-mock'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(() => Promise.resolve(undefined)),
}))

describe('orders api', () => {
  it('lists, reads one case and resolves on the protected paths', () => {
    const input = { target: 'cancelled', version: 4, reason: 'NO_SIDE_EFFECTS', note: 'n' } as const
    void listOrders({ page: 1, page_size: 20, status: 'manual_review' })
    void getOrder('42')
    void resolveOrder('42', input)
    expect(fetched().mock.calls).toEqual([
      ['/order/v1/protected/orders', { query: { page: 1, page_size: 20, status: 'manual_review' }, signal: undefined }],
      ['/order/v1/protected/orders/42', { signal: undefined }],
      ['/order/v1/protected/orders/42/resolve', { method: 'POST', body: input }],
    ])
    expect(ordersKeys.all).toEqual(['orders'])
  })
})
