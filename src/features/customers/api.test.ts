import { describe, expect, it, vi } from 'vitest'
import { getCustomer, searchCustomers } from '@/features/customers/api'
import { getShipment, listShipments } from '@/features/shipments/api'
import { fetched } from '@/test/api-mock'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(() => Promise.resolve(undefined)),
}))

describe('customers and shipments api', () => {
  it('search and read customers', () => {
    void searchCustomers({ page: 1, page_size: 20, query: 'alice' })
    void getCustomer('u-1')
    expect(fetched().mock.calls).toEqual([
      ['/user/v1/protected/users', { query: { page: 1, page_size: 20, query: 'alice' }, signal: undefined }],
      ['/user/v1/protected/users/u-1', { signal: undefined }],
    ])
  })

  it('list and read shipments', () => {
    void listShipments({ page: 1, page_size: 20, status: 'in_transit' })
    void getShipment(9)
    expect(fetched().mock.calls).toEqual([
      ['/shipping/v1/protected/shipments', { query: { page: 1, page_size: 20, status: 'in_transit' }, signal: undefined }],
      ['/shipping/v1/protected/shipments/9', { signal: undefined }],
    ])
  })
})
