# NitroFlow

**Intelligent Windows System Optimizer** — Optimize your computer with 0 effort.

NitroFlow is a professional desktop application for Windows 10/11 that combines powerful system optimization tools with an AI-powered assistant (NVIDIA NIM) to help you understand and improve your system's performance — safely and intelligently.

All features are free. There is no paid plan, license activation or subscription in the app or on the website.

---

## Features

### 🧹 System Cleanup
- Temporary files (Windows + user)
- Prefetch cache
- Thumbnail cache
- Windows Update download cache
- Recent files list
- Recycle Bin

### ⚙️ Process & Service Manager
- Real-time process list with CPU/RAM usage
- Kill user processes safely (system processes are protected)
- View and control Windows services

### 📝 Registry Optimizer
- Scan for orphaned entries from uninstalled software
- Detect invalid startup registry entries
- Automatic backup before any registry modification
- Protected critical keys (SYSTEM, SAM, Security, Winlogon)

### 🚀 Startup Manager
- View all startup programs (HKCU/HKLM/Startup folder)
- Enable/disable entries with one click
- Impact rating (High/Medium/Low) for each entry

### 📊 Performance Dashboard
- Real-time CPU, RAM, and Disk metrics
- Historical usage charts (last 60 data points)
- Disk space visualization

### 🧠 Automatic Optimization
- Scheduled cleanup of Windows/user temp files and the thumbnail cache
- DNS resolver cache flush
- Optional RAM relief: trims the working set of heavy background processes only above 85% RAM usage
- Extra cleanup when the system drive falls below a configurable free-space threshold
- Every run is recorded in the history and announced with a notification

### ⚙️ Professional Optimization
- Curated list of unnecessary Windows services (telemetry, Xbox, fax, retail demo, remote registry…) with their current state
- Advanced toggles for Search indexing, SysMain and the print spooler
- Performance tweaks: background apps, transparency, taskbar animations, menu delay, visual effects, desktop startup delay and Windows tips
- Each change records its previous value, so it can be undone from the History page

### 🔄 In-App Updates
- Checks for new releases in the background and installs them without downloading the installer again
- NSIS differential updates: only the changed blocks are downloaded
- Manual "Buscar actualizaciones" and "Reiniciar e instalar" in Settings

### 🤖 AI Assistant (NVIDIA NIM)
- Powered by current NVIDIA NIM models (Nemotron 3.5 Lightning by default, plus Nemotron, GPT-OSS, DeepSeek, GLM and Mistral options)
- The model list can be refreshed from `GET /v1/models`, so retired models do not break the assistant
- Receives full system context (metrics, processes, recent actions)
- Answers natural-language questions about your system
- Provides personalized optimization recommendations
- Works in offline mode without an API key

---

## Architecture

```
NitroFlow/
├── src/
│   ├── main/                 # Electron main process (Node.js)
│   │   ├── index.ts          # App entry point
│   │   ├── ipc/              # IPC channel handlers
│   │   ├── services/         # Core services
│   │   │   ├── system-monitor.ts   # WMI/PowerShell metrics
│   │   │   ├── cleanup.ts          # File cleanup
│   │   │   ├── registry.ts         # Registry operations
│   │   │   ├── process-manager.ts  # Process/service control
│   │   │   ├── startup-manager.ts  # Startup entries
│   │   │   ├── auto-optimizer.ts   # Scheduled cleanup, DNS, RAM relief
│   │   │   ├── update-service.ts   # electron-updater (in-app updates)
│   │   │   ├── ai-service.ts       # NVIDIA NIM integration
│   │   │   ├── history.ts          # Action history & undo
│   │   │   └── settings.ts         # App settings
│   │   └── utils/
│   │       ├── security.ts         # Path/registry/process protection, AI anonymization
│   │       ├── powershell.ts       # PowerShell runner
│   │       ├── ps-errors.ts        # Friendly PowerShell error messages
│   │       └── settings-validation.ts  # Whitelist for settings coming from the UI
│   ├── preload/              # Context bridge (IPC exposure)
│   ├── renderer/             # React frontend
│   │   └── src/
│   │       ├── components/   # UI components per module
│   │       │   └── ui/       # Shared kit (Button, Switch, Tabs, Badge, …)
│   │       ├── store/        # Zustand state management
│   │       └── styles/       # Tailwind CSS, tokens imported from web/design
│   └── shared/               # Shared TypeScript types
├── web/                      # Next.js website (companion product)
│   ├── design/tokens.css     # Single source of truth for colors/radius/shadows
│   └── src/components/ui/    # Web kit mirroring the desktop kit semantics
├── rust/nitroflow-core/      # Portable Rust sidecar (JSON-lines over stdin/stdout)
├── tests/                    # Jest unit tests
└── resources/                # App icons
```

**Tech stack:** Electron · React · TypeScript · Vite · Tailwind CSS · Zustand · Recharts · NVIDIA NIM API · Rust (sidecar)

### Rust core (progressive backend migration)

`rust/nitroflow-core` is a portable crate (no Tauri yet) that Electron spawns as a
sidecar. It speaks JSON-lines: `{"id":n,"method":m,"params":{}}` on stdin,
`{"id":n,"ok":true,"result":…}` or `{"id":n,"ok":false,"error":{code,message}}` on
stdout. Methods: `ping`, `system_info`, `processes`, `kill_process`, `memory_info`,
`purge_standby`, `network_probe`, `disk_benchmark`, `startup_list`, `cleanup_scan`.

The main-process client (`src/main/services/rust-core.ts`) spawns it lazily,
respawns on death and enforces per-method timeouts. When the binary is missing
the IPC layer resolves `{available:false,error:"core_missing"}` and the renderer
centers show an honest notice instead of invented numbers — the app keeps working
with the TypeScript services. Tauri is the planned next step, not a dependency today.

---

## Security

NitroFlow is built with a safety-first approach:

- **Protected paths**: System32, SysWOW64, WinSxS, user Documents/Pictures/Music/Videos are never touched
- **Protected registry keys**: SYSTEM, SAM, Security, Winlogon, Policies keys are read-only
- **Protected processes**: Critical OS processes (lsass, csrss, winlogon, svchost, etc.) cannot be terminated; matching ignores the `.exe` suffix because Windows reports names without it
- **Protected services**: Critical services (Defender, Windows Update, RPC, Event Log, ...) cannot be stopped or disabled, enforced in the main process and not only in the UI
- **Registry backups**: Only the keys about to be modified are exported (one `.reg` per key, in `~/NitroFlow/registry-backups/backup-<timestamp>/`). If the backup fails, nothing is changed
- **Real results**: Operations report PowerShell failures (for example "access denied, run as administrator") instead of claiming success
- **Undo**: Registry cleanups, startup toggles, service start/stop/disable (the previous start type and running state are snapshotted) and performance modes can be reverted from the History page
- **User confirmation**: Required before every irreversible action
- **AI never executes**: The AI module only analyzes and recommends — the user approves each action
- **Data anonymization**: Personal paths, usernames, computer names, IPs, and MAC addresses are stripped from every message before it is sent to NVIDIA NIM

---

## Getting Started

### Prerequisites
- Node.js 18+
- npm 9+
- Windows 10/11 (for full functionality; runs in demo mode on other platforms)

### Install & Run

```bash
npm install
npm run dev          # Development mode with hot reload
```

### Build

```bash
npm run build        # Build for production
npm run build:rust   # Compile the Rust sidecar (cargo, release profile)
npm run package      # Create Windows installer (.exe); builds the sidecar first
```

### Test

```bash
npm test             # Run unit tests
npm run test:coverage  # With coverage report
npm run type-check   # Renderer and main process (both tsconfigs)
npm run lint         # ESLint over src/
```

`.github/workflows/ci.yml` runs lint, type-check, tests and build for the desktop app and for `web/` on every push to `main` and on pull requests.

---

## Releases & In-App Updates

NitroFlow updates itself with `electron-updater` (NSIS differential updates):

1. Bump the version: `npm version 1.3.1 --no-git-tag-version` (updates `package.json` and `package-lock.json`).
2. Commit and push to `main`. `.github/workflows/release.yml` reads the new version, derives the tag `v<version>` and publishes the release. Pushing a `v<version>` tag or running the workflow manually also works, and a version whose release already exists is skipped instead of rebuilt.
3. The workflow runs the tests, builds the app and publishes `NitroFlow-Setup-<version>.exe` together with `latest.yml` and the `.blockmap` files.
4. Installed apps check for updates shortly after launch and every 6 hours (or when the user presses **Buscar actualizaciones** in Ajustes). Only the changed blocks are downloaded, and the app offers **Reiniciar e instalar**.

The updater reads the GitHub provider configured in `build.publish` (`Pausiar/NitroFlow`). Never delete `latest.yml` or a `.blockmap` from a release: clients need them to find and apply an update. GitHub must serve those files without authentication; if the repository is private, publish the update files to a public mirror (or switch the provider to a public feed). Signed builds automatically record the certificate publisher in `app-update.yml`, so `electron-updater` verifies the downloaded installer's signature.

---

## Windows Signing, SmartScreen and Antivirus

`electron-builder` signs the executable and the installer automatically when a certificate is provided:

```bash
CSC_LINK=/path/to/certificate.pfx CSC_KEY_PASSWORD=... npm run package
```

For CI, add the repository secrets `WIN_CSC_LINK` (base64 of the `.pfx`, for example `base64 -w0 certificate.pfx`) and `WIN_CSC_KEY_PASSWORD`. The release workflow passes them to electron-builder and verifies the resulting Authenticode signature.

- `win.publisherName` is `null` by default: unsigned builds can still self-update, and signed builds automatically use the certificate's Common Name (electron-builder writes it to `app-update.yml`). If you set it manually, it must match the certificate's Common Name because `electron-updater` uses it to verify update signatures.
- An OV or EV certificate identifies the publisher, but Microsoft no longer gives EV an automatic SmartScreen bypass: reputation builds over time with consistent, signed releases. Microsoft Store distribution avoids the download warning entirely.
- Azure Artifact Signing (formerly Trusted Signing) is not supported by electron-builder 24; using it requires upgrading electron-builder (25+) and configuring the Azure credentials in CI.
- If Microsoft Defender flags the installer, submit that exact file at [Microsoft Security Intelligence](https://www.microsoft.com/en-us/wdsi/filesubmission) as a false positive and include the detection name. Do not repack or modify signed binaries: that invalidates the signature.
- NitroFlow requests administrator rights (`requireAdministrator`) because registry and service operations need them. Keep the publisher identity, icon, version metadata and product name stable between releases.

---

## AI Configuration

1. Get a free API key at [build.nvidia.com](https://build.nvidia.com)
2. Open NitroFlow → **Ajustes** (Settings)
3. Paste your `nvapi-…` key in the "API Key de NVIDIA NIM" field
4. Select your preferred model (Nemotron 3.5 Lightning by default, plus Nemotron Super/Nano, GPT-OSS, DeepSeek, GLM and Mistral)
5. Click **Guardar configuración**

NVIDIA regularly retires hosted models (Llama 3.1 8B, Llama 3 8B and GLM 5.1 are no longer served). If the assistant returns an error, use **Actualizar lista** next to the model selector: NitroFlow fetches the live catalog from `GET https://integrate.api.nvidia.com/v1/models` and you can pick an available ID. The web support assistant uses the same current model list (`AI_PROVIDER_MODEL`).

The app works in offline mode without an API key — you'll still get basic analysis based on the metrics.

---

## Web Legal Compliance

The web platform (`web/`) includes the documents required for a Spanish/EU digital service:

- `/legal/aviso-legal` — LSSI-CE identification of the owner
- `/legal/privacidad` — GDPR/LOPDGDD purposes, legal bases, processors, transfers, retention and rights
- `/legal/terminos` — free-use terms, handling of purchases made before the product became free, cancellation and withdrawal rights
- `/legal/cookies` — cookie inventory (essential cookies only) and browser controls
- Cookie banner with "Solo necesarias" / "Aceptar todas" and a "Preferencias de cookies" link in the footer
- Checkout requires an explicit terms/privacy checkbox, and `/api/stripe/checkout` rejects requests without `termsAccepted: true`

Before publishing, set `NEXT_PUBLIC_LEGAL_NAME`, `NEXT_PUBLIC_LEGAL_NIF`, `NEXT_PUBLIC_LEGAL_ADDRESS`, `NEXT_PUBLIC_LEGAL_EMAIL` and, if applicable, `NEXT_PUBLIC_LEGAL_REGISTRY` in the web environment. The legal texts are a solid technical baseline, not a substitute for review by a qualified lawyer.

---

## Optimization Profiles

| Profile | Description |
|---------|-------------|
| **Rápido** (Quick) | Basic cleanup of temp files and prefetch |
| **Profundo** (Deep) | Full scan: cleanup + registry + startup review |
| **Personalizado** (Custom) | Choose exactly what to optimize |

