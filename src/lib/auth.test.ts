import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

interface FakeKeycloak {
  config: unknown
  authenticated?: boolean
  token?: string
  tokenParsed?: Record<string, unknown>
  init: ReturnType<typeof vi.fn>
  login: ReturnType<typeof vi.fn>
  logout: ReturnType<typeof vi.fn>
  updateToken: ReturnType<typeof vi.fn>
  hasRealmRole: ReturnType<typeof vi.fn>
  onAuthSuccess?: () => void
  onTokenExpired?: () => void
}

const kc = vi.hoisted(() => ({ current: undefined as unknown }))

vi.mock('keycloak-js', () => ({
  default: vi.fn(function Keycloak(config: unknown) {
    const instance: FakeKeycloak = {
      config,
      init: vi.fn(() => Promise.resolve(true)),
      login: vi.fn(() => Promise.resolve()),
      logout: vi.fn(() => Promise.resolve()),
      updateToken: vi.fn(() => Promise.resolve(true)),
      hasRealmRole: vi.fn(() => false),
    }
    kc.current = instance
    return instance
  }),
}))

async function load() {
  vi.resetModules()
  const module = await import('@/lib/auth')
  return { ...module, keycloak: kc.current as FakeKeycloak }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
})

describe('auth', () => {
  it('builds the adapter for the workforce realm and client', async () => {
    const { keycloak } = await load()
    expect(keycloak.config).toEqual({
      url: 'http://localhost:8081',
      realm: 'duynhlab-staff',
      clientId: 'admin-portal',
    })
  })

  it('initialises once, check-sso with PKCE', async () => {
    const { initAuth, keycloak } = await load()
    await expect(Promise.all([initAuth(), initAuth()])).resolves.toEqual([true, true])
    expect(keycloak.init).toHaveBeenCalledOnce()
    expect(keycloak.init).toHaveBeenCalledWith({
      onLoad: 'check-sso',
      pkceMethod: 'S256',
      silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
    })
  })

  it('renders signed out when init fails', async () => {
    const { initAuth, keycloak } = await load()
    keycloak.init.mockRejectedValueOnce(new Error('unreachable'))
    await expect(initAuth()).resolves.toBe(false)
  })

  it('renders signed out when init never settles', async () => {
    vi.useFakeTimers()
    const { initAuth, keycloak } = await load()
    keycloak.init.mockReturnValueOnce(new Promise(() => {}))
    const result = initAuth()
    await vi.advanceTimersByTimeAsync(10_000)
    await expect(result).resolves.toBe(false)
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('did not settle'))
  })

  it('reads identity and roles from the token', async () => {
    const { auth, keycloak, BACKOFFICE_ROLE } = await load()
    expect(auth.isAuthenticated()).toBe(false)
    expect(auth.realmRoles()).toEqual([])

    keycloak.authenticated = true
    keycloak.tokenParsed = { preferred_username: 'ops', realm_access: { roles: [BACKOFFICE_ROLE] } }
    keycloak.hasRealmRole.mockReturnValue(true)
    expect(auth.isAuthenticated()).toBe(true)
    expect(auth.username()).toBe('ops')
    expect(auth.realmRoles()).toEqual(['backoffice_admin'])
    expect(auth.hasBackofficeRole()).toBe(true)
    expect(keycloak.hasRealmRole).toHaveBeenCalledWith('backoffice_admin')
  })

  it('logs in to the given path and out to /login', async () => {
    const { auth, keycloak } = await load()
    void auth.login('/orders')
    void auth.login()
    void auth.logout()
    expect(keycloak.login).toHaveBeenNthCalledWith(1, { redirectUri: `${window.location.origin}/orders` })
    expect(keycloak.login).toHaveBeenNthCalledWith(2, { redirectUri: `${window.location.origin}/` })
    expect(keycloak.logout).toHaveBeenCalledWith({ redirectUri: `${window.location.origin}/login` })
  })

  it('getToken refreshes with 60s of margin and re-authenticates a dead session', async () => {
    const { auth, keycloak } = await load()
    await expect(auth.getToken()).resolves.toBeNull()

    keycloak.authenticated = true
    keycloak.token = 'abc'
    await expect(auth.getToken()).resolves.toBe('abc')
    expect(keycloak.updateToken).toHaveBeenCalledWith(60)

    keycloak.updateToken.mockRejectedValueOnce(new Error('expired'))
    await expect(auth.getToken()).resolves.toBeNull()
    expect(keycloak.login).toHaveBeenCalledWith({ redirectUri: window.location.href })
  })

  it('fans adapter events out to subscribers', async () => {
    const { auth, keycloak } = await load()
    const listener = vi.fn()
    const unsubscribe = auth.onChange(listener)
    keycloak.onAuthSuccess?.()
    keycloak.updateToken.mockRejectedValueOnce(new Error('expired'))
    keycloak.onTokenExpired?.()
    await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(2))
    unsubscribe()
    keycloak.onAuthSuccess?.()
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
