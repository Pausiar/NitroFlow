import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import { UpdateService, describeError } from '../src/main/services/update-service'

const emitter = autoUpdater as unknown as {
  emit: (event: string, ...args: unknown[]) => boolean
}

describe('UpdateService', () => {
  let service: UpdateService

  beforeEach(() => {
    jest.clearAllMocks()
    ;(app as unknown as { isPackaged: boolean }).isPackaged = false
    service = new UpdateService(() => undefined)
    service.init()
  })

  afterEach(() => {
    service.dispose()
  })

  it('reports updates as disabled outside an installed build', async () => {
    const status = await service.check()

    expect(status.state).toBe('disabled')
    expect(status.currentVersion).toBe('1.2.0')
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled()
  })

  it('tracks checking and not-available states', async () => {
    ;(app as unknown as { isPackaged: boolean }).isPackaged = true
    ;(autoUpdater.checkForUpdates as jest.Mock).mockImplementation(async () => {
      emitter.emit('checking-for-update')
      emitter.emit('update-not-available', { version: '1.2.0' })
      return null
    })

    const status = await service.check()

    expect(status.state).toBe('not-available')
    expect(status.message).toContain('última versión')
  })

  it('only installs a downloaded update', () => {
    expect(service.quitAndInstall().success).toBe(false)

    emitter.emit('update-downloaded', { version: '1.3.0' })
    expect(service.getStatus().state).toBe('downloaded')

    expect(service.quitAndInstall().success).toBe(true)
    expect(autoUpdater.quitAndInstall).toHaveBeenCalledWith(false, true)
  })

  it('exposes download errors without throwing', () => {
    emitter.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'))

    const status = service.getStatus()

    expect(status.state).toBe('error')
    expect(status.error).toContain('servidor de actualizaciones')
  })
})

describe('describeError', () => {
  // electron-updater attaches the raw HTTP response to the message; the UI must
  // never show its headers or cookies.
  const httpError =
    '404 "method: GET url: https://github.com/Pausiar/NitroFlow/releases.atom\\n\\nPlease double check that your authentication token is correct." Headers: {"set-cookie":["gh_sess=super-secret"]}'

  it('keeps a single readable line and drops the response headers', () => {
    const message = describeError(new Error(httpError))

    expect(message).not.toContain('gh_sess')
    expect(message).not.toContain('\n')
    expect(message.length).toBeLessThanOrEqual(190)
  })

  it('explains that the release feed has to be public', () => {
    expect(describeError(new Error(httpError))).toMatch(/público/)
    expect(describeError(new Error('403 "method: GET url: ..."'))).toMatch(/público/)
  })

  it('falls back when the error message is empty', () => {
    expect(describeError(new Error(''))).toBe('No se pudo comprobar si hay actualizaciones')
  })
})
