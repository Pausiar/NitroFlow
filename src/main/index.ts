import { app, BrowserWindow, dialog, ipcMain, session, shell } from 'electron'
import { execFile } from 'child_process'
import { existsSync } from 'fs'
import { join } from 'path'
import log from 'electron-log'
import { setupIpcHandlers } from './ipc'
import { SystemMonitor } from './services/system-monitor'
import { SettingsService } from './services/settings'
import { isElevated } from './utils/powershell'
import { IPC_CHANNELS } from '../shared/types'
import type { AppSettings } from '../shared/types'

log.initialize({ preload: true })
log.info('NitroFlow starting...')

process.on('unhandledRejection', (reason) => {
  log.error('Unhandled promise rejection:', reason)
})

if (process.platform === 'win32') {
  app.setAppUserModelId('com.nitroflow.app')
}

let mainWindow: BrowserWindow | null = null
// One monitor for the whole app (it used to be created twice: here and in the
// IPC layer, doubling the PowerShell work and keeping two separate histories).
const systemMonitor = new SystemMonitor()

// Renderer dev server URL. It comes from the environment under `electron-vite
// dev`, or from --renderer-url when a dev instance is relaunched elevated
// (UAC launches a fresh process without the parent's custom environment).
const RENDERER_URL_ARG = '--renderer-url='
const DEV_RENDERER_URL =
  process.env.ELECTRON_RENDERER_URL ??
  process.argv.find((arg) => arg.startsWith(RENDERER_URL_ARG))?.slice(RENDERER_URL_ARG.length) ??
  ''

interface ElevationResult {
  started: boolean
  childPid?: number
  error?: string
}

/**
 * Windows only grants the operations NitroFlow needs (services, HKLM, energy
 * plans) to elevated processes. When the app is not running as administrator,
 * ask Windows for elevation with the standard UAC prompt instead of failing
 * later with "access denied" when the user applies a tweak.
 */
function relaunchAsAdministrator(): Promise<ElevationResult> {
  return new Promise((resolve) => {
    const exe = process.execPath.replace(/'/g, "''")
    const args: string[] = []
    if (!app.isPackaged) {
      args.push(app.getAppPath())
      if (process.env.ELECTRON_RENDERER_URL) {
        args.push(`${RENDERER_URL_ARG}${process.env.ELECTRON_RENDERER_URL}`)
      }
    }
    const psArgs =
      args.length > 0
        ? ` -ArgumentList @(${args.map((a) => `'${a.replace(/'/g, "''")}'`).join(',')})`
        : ''
    const script = [
      "$ProgressPreference = 'SilentlyContinue'",
      'try {',
      `  $p = Start-Process -FilePath '${exe}'${psArgs} -Verb RunAs -PassThru -ErrorAction Stop`,
      '  if ($p -and $p.Id) { Write-Output $p.Id } else { Write-Error "No se pudo iniciar el proceso elevado" }',
      '} catch {',
      '  [Console]::Error.WriteLine($_.Exception.Message)',
      '  exit 1',
      '}',
      'exit 0'
    ].join('\n')
    const encoded = Buffer.from(script, 'utf16le').toString('base64')
    execFile(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      { timeout: 180000, encoding: 'utf8', windowsHide: true },
      (err, stdout, stderr) => {
        if (err) {
          resolve({ started: false, error: String(stderr || err.message || '').trim() })
          return
        }
        const pid = Number(String(stdout).trim())
        resolve({
          started: true,
          childPid: Number.isFinite(pid) && pid > 0 ? pid : undefined
        })
      }
    )
  })
}

/** The main window, or null if it was never created / already destroyed. */
const getWindow = (): BrowserWindow | null =>
  mainWindow !== null && !mainWindow.isDestroyed() ? mainWindow : null

/** Only web links are ever handed to the OS; anything else (file:, ms-*:, custom schemes) is dropped. */
function openExternalSafe(url: string): void {
  try {
    const { protocol } = new URL(url)
    if (protocol === 'https:' || protocol === 'http:' || protocol === 'mailto:') {
      void shell.openExternal(url)
    } else {
      log.warn(`Blocked external URL with protocol ${protocol}`)
    }
  } catch {
    log.warn('Blocked malformed external URL')
  }
}

/** True for the app's own renderer (dev server or packaged file). */
function isAppUrl(url: string): boolean {
  return DEV_RENDERER_URL ? url.startsWith(DEV_RENDERER_URL) : url.startsWith('file://')
}

/**
 * Metrics are only useful while the window can be seen. Pausing when it is
 * minimized or hidden stops the periodic polling, so NitroFlow (a performance
 * tool) does not burn CPU in the background.
 */
function updateMonitoring(settings: AppSettings = SettingsService.getInstance().get()): void {
  systemMonitor.stop()
  const win = getWindow()
  if (!win || !settings.autoMonitor) return
  if (win.isMinimized() || !win.isVisible()) return

  const intervalMs = Math.max(1, settings.monitorIntervalSeconds || 3) * 1000
  systemMonitor.start((metrics) => {
    const target = getWindow()
    if (target && !target.webContents.isDestroyed()) {
      target.webContents.send(IPC_CHANNELS.METRICS_UPDATE, metrics)
    }
  }, intervalMs)
}

function resolveWindowIcon(): string | undefined {
  const dirs = app.isPackaged
    ? [join(process.resourcesPath, 'resources'), process.resourcesPath]
    : [join(__dirname, '../../resources'), join(app.getAppPath(), 'resources')]
  for (const dir of dirs) {
    for (const name of ['icon.ico', 'icon.png']) {
      const candidate = join(dir, name)
      if (existsSync(candidate)) return candidate
    }
  }
  return undefined
}

function createWindow(): void {
  const iconPath = resolveWindowIcon()

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#1c1c1e',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    },
    ...(iconPath ? { icon: iconPath } : {})
  })
  if (iconPath && process.platform === 'win32') {
    win.setIcon(iconPath)
    // Windows resolves the taskbar button from the AppUserModelID. Point it at
    // the installed executable and the real .ico so the NitroFlow mark shows
    // instead of the default Electron icon. In development the window still
    // runs inside electron.exe, so only the icon and app ID apply.
    if (app.isPackaged) {
      const exe = app.getPath('exe')
      win.setAppDetails({
        appId: 'com.nitroflow.app',
        appIconPath: iconPath,
        appIconIndex: 0,
        relaunchCommand: `"${exe}"`,
        relaunchDisplayName: 'NitroFlow'
      })
    } else {
      win.setAppDetails({
        appId: 'com.nitroflow.app',
        appIconPath: iconPath,
        appIconIndex: 0
      })
    }
  }
  mainWindow = win

  win.once('ready-to-show', () => {
    win.show()
    updateMonitoring()
  })

  win.on('minimize', () => updateMonitoring())
  win.on('restore', () => updateMonitoring())
  win.on('show', () => updateMonitoring())
  win.on('hide', () => updateMonitoring())

  // The window object is destroyed on close; drop the reference so nothing
  // tries to talk to it afterwards ("Object has been destroyed").
  win.on('closed', () => {
    systemMonitor.stop()
    mainWindow = null
  })

  // Surface renderer failures and console errors in the main log so a blank
  // window can be diagnosed from logs/main.log.
  win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) log.error(`[renderer] ${message} (${sourceId}:${line})`)
  })
  win.webContents.on('did-fail-load', (_event, code, description, url) => {
    log.error(`[renderer] did-fail-load ${code} ${description} ${url}`)
  })
  win.webContents.on('render-process-gone', (_event, details) => {
    log.error('[renderer] render-process-gone:', details)
  })
  win.webContents.on('preload-error', (_event, preloadPath, error) => {
    log.error('[preload] error:', preloadPath, error)
  })
  win.webContents.on('did-finish-load', () => {
    log.info(`[renderer] loaded ${win.webContents.getURL()}`)
  })

  // Open external links in the default browser (web links only)
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url)
    return { action: 'deny' }
  })

  // The app window must never navigate away from the bundled UI.
  win.webContents.on('will-navigate', (event: { preventDefault(): void }, url: string) => {
    if (!isAppUrl(url)) {
      event.preventDefault()
      openExternalSafe(url)
    }
  })

  if (DEV_RENDERER_URL) {
    void win.loadURL(DEV_RENDERER_URL)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// Running two copies would fight over the same history/settings files.
const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = getWindow()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  app.whenReady().then(async () => {
    // Always run with administrator rights on Windows. The installer asks
    // through its manifest; in development (or if that is bypassed) NitroFlow
    // asks for elevation itself so tweaks never fail later with "access denied".
    if (process.platform === 'win32' && !(await isElevated())) {
      app.releaseSingleInstanceLock()
      const elevation = await relaunchAsAdministrator()
      if (elevation.started) {
        if (!app.isPackaged && elevation.childPid) {
          // In dev, keep this process alive until the elevated window closes:
          // it owns the Vite dev server the new instance loads its UI from.
          const childPid = elevation.childPid
          const timer = setInterval(() => {
            try {
              process.kill(childPid, 0)
            } catch (err) {
              // EPERM only means the elevated process exists but cannot be
              // signalled from here; ESRCH means it has really exited.
              if ((err as NodeJS.ErrnoException).code === 'ESRCH') {
                clearInterval(timer)
                app.quit()
              }
            }
          }, 2000)
          // Keep the timer referenced on purpose: this process must not exit
          // while the elevated window uses the Vite dev server it spawns.
          return
        }
        app.quit()
        return
      }
      dialog.showMessageBoxSync({
        type: 'warning',
        title: 'NitroFlow',
        message: 'NitroFlow necesita permisos de administrador',
        detail:
          'Windows pidió los permisos y la solicitud se canceló. Sin ellos no se pueden aplicar ajustes del sistema. Vuelve a abrir NitroFlow y acepta el aviso de permisos.',
        buttons: ['Salir']
      })
      app.quit()
      return
    }

    // The UI needs no camera, microphone, geolocation, etc.
    session.defaultSession.setPermissionRequestHandler((_webContents: unknown, _permission: string, callback: (granted: boolean) => void) =>
      callback(false)
    )

    const services = setupIpcHandlers({
      systemMonitor,
      onSettingsSaved: (settings) => updateMonitoring(settings)
    })
    services.autoOptimizer.start()
    services.updateService.init()
    createWindow()

    app.on('before-quit', () => {
      systemMonitor.stop()
      services.autoOptimizer.stop()
      services.updateService.dispose()
    })

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
      }
    })
  })

  app.on('window-all-closed', () => {
    systemMonitor.stop()
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}

// Window control IPC
ipcMain.on('window:minimize', () => getWindow()?.minimize())
ipcMain.on('window:maximize', () => {
  const win = getWindow()
  if (!win) return
  if (win.isMaximized()) {
    win.unmaximize()
  } else {
    win.maximize()
  }
})
ipcMain.on('window:close', () => getWindow()?.close())
