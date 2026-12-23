import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiFetch } from '@/lib/api'
import { auth } from '@/lib/auth'

vi.mock('@/lib/auth', () => ({ auth: { getToken: vi.fn() } }))

const getToken = vi.mocked(auth.getToken)

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function stubFetch(response: Response) {
  const fetchMock = vi.fn((_url: URL, _init: RequestInit) => Promise.resolve(response))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function caught(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ApiError)
  return error as ApiError
}

beforeEach(() => {
  getToken.mockResolvedValue('token-1')
  vi.unstubAllGlobals()
})

describe('apiFetch', () => {
  it('sends the token, a request id, the query, a JSON body and the idempotency key', async () => {
    const fetchMock = stubFetch(json(200, { ok: true }))

    await expect(
      apiFetch('/order/v1/protected/orders', {
        method: 'POST',
        body: { reason: 'x' },
        query: { page: 2, status: undefined },
        idempotencyKey: 'key-1',
      }),
    ).resolves.toEqual({ ok: true })

    const [url, init] = fetchMock.mock.calls[0]!
    expect(url.origin + url.pathname).toBe('http://localhost:8080/order/v1/protected/orders')
    expect(url.searchParams.get('page')).toBe('2')
    expect(url.searchParams.has('status')).toBe(false)
    const headers = init.headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer token-1')
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(headers.get('Idempotency-Key')).toBe('key-1')
    expect(headers.get('X-Request-ID')).toMatch(/^[0-9a-f-]{36}$/)
    expect(init.body).toBe('{"reason":"x"}')
    expect(init.signal).toBeNull()
  })

  it('sends a bare GET when signed out', async () => {
    getToken.mockResolvedValue(null)
    const fetchMock = stubFetch(json(200, []))
    await apiFetch('/x')
    const [, init] = fetchMock.mock.calls[0]!
    const headers = init.headers as Headers
    expect(init.method).toBe('GET')
    expect(headers.has('Authorization')).toBe(false)
    expect(headers.has('Content-Type')).toBe(false)
    expect(headers.has('Idempotency-Key')).toBe(false)
  })

  it('returns undefined for 204', async () => {
    stubFetch(new Response(null, { status: 204 }))
    await expect(apiFetch('/x')).resolves.toBeUndefined()
  })

  it('maps an unreachable edge to NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    const error = await caught(apiFetch('/x'))
    expect(error.status).toBe(0)
    expect(error.code).toBe('NETWORK_ERROR')
  })

  it('rethrows an abort as is', async () => {
    const abort = new DOMException('aborted', 'AbortError')
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(abort)))
    await expect(apiFetch('/x')).rejects.toBe(abort)
  })

  it('throws the shared envelope', async () => {
    stubFetch(json(409, { error: 'version moved', code: 'VERSION_CONFLICT' }))
    const error = await caught(apiFetch('/x'))
    expect(error.status).toBe(409)
    expect(error.code).toBe('VERSION_CONFLICT')
    expect(error.message).toBe('version moved')
  })

  it('falls back to a stable shape without an envelope', async () => {
    stubFetch(new Response('<html>bad gateway</html>', { status: 502 }))
    const error = await caught(apiFetch('/x'))
    expect(error.code).toBe('INTERNAL_ERROR')
    expect(error.message).toBe('Request failed with status 502')
  })
})
