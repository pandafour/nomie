import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const HOUR = 1000 * 60 * 60
let store: Record<string, string>
let getCurrentPosition: any

// Each test is a fresh app open: new module, same phone storage
const openApp = async (state?: PermissionState) => {
  vi.resetModules()
  getCurrentPosition = vi.fn((ok) => ok({ coords: { latitude: 40, longitude: -86 } }))
  vi.stubGlobal('navigator', {
    geolocation: { getCurrentPosition },
    permissions: state ? { query: async () => ({ state }) } : undefined,
  })
  return import('./locate')
}

const oldLocation = () => {
  store['loc-cache'] = JSON.stringify({ time: Date.now() - HOUR, latitude: 1, longitude: 2 })
}

describe('modules/locate/locate', () => {
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => (store[k] = v),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('asks once on a new device, then never again', async () => {
    const first = await openApp('prompt')
    expect((await first.locateQuietly())?.latitude).toBe(40)
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)

    oldLocation()
    const second = await openApp('prompt')
    expect(await second.locateQuietly()).toBeUndefined()
    expect(getCurrentPosition).not.toHaveBeenCalled()
  })

  it('does not ask again after a no', async () => {
    store['loc-asked'] = '1'
    const { locateQuietly } = await openApp('prompt')
    expect(await locateQuietly()).toBeUndefined()
    expect(getCurrentPosition).not.toHaveBeenCalled()
  })

  it('does not ask someone who allowed it before this rule existed', async () => {
    oldLocation()
    const { locateQuietly } = await openApp('prompt')
    expect(await locateQuietly()).toBeUndefined()
    expect(getCurrentPosition).not.toHaveBeenCalled()
  })

  it('does not ask when the browser cannot say if it would prompt', async () => {
    oldLocation()
    const { locateQuietly } = await openApp(undefined)
    expect(await locateQuietly()).toBeUndefined()
    expect(getCurrentPosition).not.toHaveBeenCalled()
  })

  it('keeps looking up the location while permission stands', async () => {
    oldLocation()
    const { locateQuietly } = await openApp('granted')
    expect((await locateQuietly())?.latitude).toBe(40)
  })

  it('works for the rest of the session once a direct lookup was allowed', async () => {
    oldLocation()
    const { default: locate, locateQuietly } = await openApp('prompt')
    await locate()
    oldLocation()
    expect((await locateQuietly())?.latitude).toBe(40)
    expect(getCurrentPosition).toHaveBeenCalledTimes(2)
  })

  it('gives up quietly when the lookup fails', async () => {
    const { locateQuietly } = await openApp('granted')
    getCurrentPosition.mockImplementation((_ok: any, fail: any) => fail({ message: 'timeout' }))
    expect(await locateQuietly()).toBeUndefined()
  })
})
