import { vi } from 'vitest'
import { apiFetch } from '@/lib/api'

/**
 * The feature modules' contract is the path and options they hand to
 * apiFetch. A test file replaces it with vi.mock('@/lib/api', …) and reads
 * the calls through `fetched()`.
 */
export function fetched() {
  return vi.mocked(apiFetch)
}

/** A queryFn context with only what the feature queries read. */
export function queryContext() {
  return { signal: new AbortController().signal } as never
}
