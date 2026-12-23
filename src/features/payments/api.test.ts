import { describe, expect, it, vi } from 'vitest'
import {
  getPaymentCase,
  getReconRun,
  listOpenAttempts,
  listPayments,
  listReconRuns,
} from '@/features/payments/api'
import { fetched } from '@/test/api-mock'

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  apiFetch: vi.fn(() => Promise.resolve(undefined)),
}))

const BASE = '/payment/v1/protected/payments'

describe('payments api', () => {
  it('reads payments, open attempts and reconciliation runs', () => {
    void listPayments({ page: 1, page_size: 20, status: 'failed' })
    void getPaymentCase(7)
    void listOpenAttempts({ page: 2, page_size: 10 })
    void listReconRuns({ page: 1, page_size: 5 })
    void getReconRun(3)
    expect(fetched().mock.calls).toEqual([
      [BASE, { query: { page: 1, page_size: 20, status: 'failed' }, signal: undefined }],
      [`${BASE}/7`, { signal: undefined }],
      [`${BASE}/attempts`, { query: { status: 'open', page: 2, page_size: 10 }, signal: undefined }],
      [`${BASE}/reconciliation/runs`, { query: { page: 1, page_size: 5 }, signal: undefined }],
      [`${BASE}/reconciliation/runs/3`, { signal: undefined }],
    ])
  })
})
