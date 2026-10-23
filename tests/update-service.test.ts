import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import { UpdateService } from '../src/main/services/update-service'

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
