import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api'
import { queryClient } from '@/lib/query'

type Retry = (failureCount: number, error: Error) => boolean
const retry = queryClient.getDefaultOptions().queries?.retry as Retry

describe('queryClient defaults', () => {
  it('never retries a 4xx, rate limits included', () => {
    expect(retry(0, new ApiError(404, 'NOT_FOUND', 'x'))).toBe(false)
    expect(retry(0, new ApiError(429, 'RATE_LIMITED', 'x'))).toBe(false)
  })

  it('retries a 5xx or a transport failure once', () => {
    expect(retry(0, new ApiError(503, 'UNAVAILABLE', 'x'))).toBe(true)
    expect(retry(0, new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe(true)
    expect(retry(0, new Error('boom'))).toBe(true)
    expect(retry(1, new ApiError(503, 'UNAVAILABLE', 'x'))).toBe(false)
  })

  it('never retries a mutation', () => {
    expect(queryClient.getDefaultOptions().mutations?.retry).toBe(false)
  })
})
