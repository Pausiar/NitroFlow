import { EventEmitter } from 'events'

class MockAutoUpdater extends EventEmitter {
  logger: unknown = null
  autoDownload = false
  autoInstallOnAppQuit = false
  allowPrerelease = true

  checkForUpdates = jest.fn(async () => null)
  quitAndInstall = jest.fn()
}

export const autoUpdater = new MockAutoUpdater()
