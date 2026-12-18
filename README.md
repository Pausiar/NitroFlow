# NitroFlow

Optimizador y monitor de sistema para Windows 10 y 11. Aplicación de escritorio gratuita, sin cuenta obligatoria, sin planes de pago y con licencia MIT.

## Qué hace

- **Panel de rendimiento**: CPU, RAM, disco y red en tiempo real, con historial y acciones rápidas.
- **Limpieza**: 8 categorías con el tamaño real antes de borrar (temporales de Windows y del usuario, Prefetch, archivos recientes, miniaturas, papelera, caché de Windows Update y registros de eventos). Las categorías avanzadas van marcadas y el perfil de optimización (Rápido, Profundo o Personalizado) decide la selección inicial.
- **Registro**: detecta entradas huérfanas de programas desinstalados y entradas de inicio inválidas. Crea un backup `.reg` por cada clave antes de borrar y no modifica nada si el backup falla.
- **Procesos y servicios**: lista en vivo con CPU y RAM. Puedes cerrar procesos de usuario y gestionar servicios; los procesos y servicios críticos de Windows están protegidos.
- **Procesos avanzados**: tabla detallada con ruta real de cada proceso y la misma protección para procesos críticos.
- **Inicio**: gestiona los programas de arranque de `HKCU`, `HKLM` y la carpeta Startup, con impacto estimado y activación o desactivación en un clic.
- **Optimización de rendimiento**: tres modos (Equilibrado, Rendimiento y Gaming) que aplican cambios reales en el plan de energía y el registro. Cada cambio guarda un snapshot previo para poder deshacerlo. El modo Gaming desactiva Nagle, el throttling de red, activa Game Mode y desactiva Game DVR.
- **Optimización automática**: limpieza de temporales y miniaturas, vaciado de la caché DNS y liberación de RAM bajo presión (más del 85 %), con frecuencia configurable. También hace una limpieza extra si el disco baja del umbral indicado.
- **Ajustes de Windows**: catálogo de 22 ajustes documentados (15 servicios y 7 ajustes de registro) con explicación técnica, efecto esperado, nivel de riesgo y compatibilidad. Cada tarjeta indica en todo momento si está activado o desactivado, y cada ajuste se puede aplicar, revertir o deshacer.
- **Centro Gaming**: activa el modo Gaming y muestra procesos de fondo conocidos que puedes cerrar antes de jugar.
- **Centro de memoria**: muestra caché standby, páginas modificadas y commit. Permite vaciar la caché standby a mano o de forma automática al superar un umbral de memoria libre.
- **Red y latencia**: sondeo DNS y TCP real de los hosts que elijas, tráfico de la interfaz y diagnósticos locales de latencia (planificador, temporizador del sistema, eventos de entrada y red).
- **Hardware y benchmark**: inventario de CPU, memoria, sistema y unidades; velocidad secuencial de disco y fluidez de la propia interfaz.
- **Asistente IA**: usa la API de NVIDIA NIM con el contexto del sistema. Funciona en modo offline sin clave y solo recomienda: nunca ejecuta acciones por su cuenta.
- **Historial y actualizaciones**: registra las acciones para deshacerlas y la app comprueba e instala sus propias actualizaciones.

Las mediciones de hardware, memoria, red, disco y latencia usan un núcleo auxiliar en Rust. Si el binario no está disponible, esas pantallas lo indican y el resto de la app sigue funcionando.

## Seguridad

- **Permisos**: en Windows la app se ejecuta siempre como administrador. Al arrancar, NitroFlow solicita la elevación con el aviso de Windows (UAC).
- **Rutas, registro y procesos protegidos**: nunca toca `System32`, `SysWOW64`, `WinSxS` ni tus carpetas personales. Bloquea claves críticas (`SAM`, `SECURITY`, `Winlogon`, `Policies`, etc.), procesos del sistema (`lsass`, `csrss`, `winlogon`, `svchost`, etc.) y servicios críticos (Defender, Windows Update, RPC, etc.). La protección se aplica también en el proceso principal, no solo en la interfaz.
- **Copias antes de cambiar**: la limpieza del registro exporta solo las claves que va a modificar. Los ajustes, servicios y modos de rendimiento guardan el valor anterior exacto (o su ausencia) en el historial.
- **Deshacer**: restaura el valor y tipo originales, el tipo de inicio y estado del servicio, o el snapshot del plan de energía y del registro.
- **Errores reales**: si PowerShell falla, la app muestra el error en vez de decir que todo fue bien.
- **Confirmación**: las acciones destructivas piden confirmación.
- **IA**: los datos personales se anonimizan antes de enviarse al asistente y la IA nunca ejecuta cambios.

## Instalación

### Instalador (recomendado)

1. Descarga `NitroFlow-Setup-<versión>.exe` desde [Releases](https://github.com/Pausiar/NitroFlow/releases).
2. Ejecútalo en Windows 10 u 11. Windows pedirá permisos de administrador.
3. Instala y abre NitroFlow. Las actualizaciones posteriores se descargan e instalan desde la propia app.

### Desde el código

Requisitos: Node.js 18+, npm 9+ y Windows 10/11. Para compilar el núcleo Rust hace falta también la herramienta de Rust (Cargo).

```bash
npm install
npm run build:rust   # opcional: núcleo Rust para hardware, memoria, red, disco y latencia
npm run dev          # inicia la app en desarrollo (pedirá permisos de administrador)
```

Otros comandos:

```bash
npm run build        # compila la app
npm run package      # crea el instalador NSIS en release/
npm test             # ejecuta las pruebas
npm run type-check   # comprueba los tipos
```

## Licencia

MIT. Copyright © 2026 NitroFlow.

Puedes usar, copiar, modificar y distribuir el software libremente, siempre que se mantenga el aviso de copyright y la licencia. El software se entrega «tal cual», sin garantías.
