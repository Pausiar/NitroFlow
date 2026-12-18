import Image from "next/image";
import Link from "next/link";
import {
  Archive,
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  Cpu,
  Database,
  Gamepad2,
  Gauge,
  HardDrive,
  History,
  LayoutDashboard,
  Lock,
  Monitor,
  Network,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Trash2,
  Undo2,
  VideoOff,
  Wrench,
  MemoryStick,
  Timer,
  Zap
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Badge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { env } from "@/lib/env";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50";

const valueProps = [
  {
    icon: LayoutDashboard,
    title: "Todo el sistema en un panel",
    description:
      "CPU, RAM, disco y red en tiempo real con historial visual, más centros de memoria, red, hardware, benchmark y latencia, y acciones rápidas para limpiar, optimizar y gestionar el arranque sin salir de la app."
  },
  {
    icon: ShieldCheck,
    title: "Seguro por defecto",
    description:
      "Listas de protección para procesos, servicios, rutas y claves críticas del registro. Las acciones destructivas piden confirmación explícita."
  },
  {
    icon: Undo2,
    title: "Todo se puede deshacer",
    description:
      "Backup .reg por clave, snapshots del optimizador e historial con deshacer real. Volver atrás no es un extra: es parte del diseño."
  }
];

// Truthful, verifiable numbers only: no invented "GB freed" or "% faster" claims.
const stats = [
  { value: "Win 10/11", label: "Sistemas compatibles" },
  { value: "3", label: "Modos de rendimiento" },
  { value: "22", label: "Ajustes de Windows documentados" },
  { value: "8", label: "Centros de diagnóstico" }
];

const performanceNotes = [
  "Panel en vivo con historial de CPU y RAM, uso por disco y tráfico de red.",
  "Tres modos de rendimiento aplicados sobre ajustes reales de Windows, no sobre promesas.",
  "Optimización automática opcional: temporales, caché DNS y RAM bajo presión, con frecuencia configurable.",
  "Aviso de disco lleno con umbral ajustable y ejecución manual cuando tú decidas.",
  "Perfiles Rápido, Profundo y Personalizado para decidir el nivel de limpieza.",
  "Catálogo de 22 ajustes de Windows y 3 modos de rendimiento con snapshot previo y deshacer."
];

const modes = [
  {
    icon: Gauge,
    name: "Equilibrado",
    description: "Los valores por defecto de Windows: plan equilibrado, efectos visuales normales y red estándar."
  },
  {
    icon: Zap,
    name: "Rendimiento",
    description: "Plan de alto rendimiento, CPU al 100% de estado mínimo y efectos visuales mínimos."
  },
  {
    icon: Gamepad2,
    name: "Gaming",
    description: "Todo lo anterior más ajustes de red y scheduling orientados a partidas online."
  }
];

const features = [
  {
    icon: Trash2,
    title: "Limpieza profunda",
    description:
      "Ocho categorías con su tamaño real antes de borrar: temporales de Windows y de usuario, Prefetch, archivos recientes, miniaturas, papelera, caché de Windows Update y registros de eventos. Solo los registros de eventos van marcados como avanzados."
  },
  {
    icon: Cpu,
    title: "Procesos y servicios",
    description:
      "Lista en vivo con CPU y RAM por proceso, más una vista avanzada con la ruta real de cada uno. Cierra procesos de usuario y gestiona servicios; los críticos del sistema aparecen protegidos."
  },
  {
    icon: Rocket,
    title: "Gestor de inicio",
    description:
      "Programas de arranque en HKCU, HKLM y carpeta Startup con impacto Alto/Medio/Bajo. Desactiva con un clic y vuelve a activarlo cuando quieras."
  },
  {
    icon: Database,
    title: "Registro con backup",
    description:
      "Detecta entradas huérfanas y de inicio inválidas. Genera un .reg por clave antes de modificar nada y bloquea las claves críticas del sistema."
  },
  {
    icon: History,
    title: "Historial y deshacer",
    description:
      "Cada acción queda registrada. Deshacer reimporta los backups, restaura el tipo de inicio de los servicios, devuelve el snapshot del optimizador y recupera el valor exacto de cada ajuste de Windows."
  },
  {
    icon: Bot,
    title: "Asistente con IA",
    description:
      "Usa NVIDIA NIM con el contexto de tu sistema para responder dudas y recomendar mejoras. Funciona en modo offline sin clave y nunca ejecuta nada por su cuenta."
  },
  {
    icon: Gauge,
    title: "Modos de rendimiento",
    description:
      "Equilibrado, Rendimiento y Gaming con un snapshot previo de cada valor: cambiar de modo revierte los cambios anteriores."
  },
  {
    icon: RefreshCw,
    title: "Actualizaciones en la app",
    description:
      "La app comprueba, descarga e instala sus propias actualizaciones desde dentro, sin buscadores ni instaladores sueltos."
  },
  {
    icon: Wrench,
    title: "Ajustes de Windows",
    description:
      "Catálogo de 22 ajustes documentados (15 servicios y 7 de registro). Cada tarjeta muestra en todo momento si está activado o desactivado, con explicación técnica, riesgo y compatibilidad, y cada ajuste se aplica, se revierte o se deshace con su valor anterior."
  },
  {
    icon: Timer,
    title: "Optimización automática",
    description:
      "Limpia temporales, vacía la caché DNS y libera RAM cuando supera el 85 %, con frecuencia configurable. También limpia antes si el disco baja del umbral que elijas."
  },
  {
    icon: Gamepad2,
    title: "Centro Gaming",
    description:
      "Activa el modo Gaming con un clic y lista los procesos de fondo conocidos que puedes cerrar antes de jugar, con su CPU y RAM reales."
  },
  {
    icon: MemoryStick,
    title: "Centro de memoria",
    description:
      "Muestra caché standby, páginas modificadas y commit. Vacía la caché standby a mano o de forma automática cuando la memoria disponible baja de tu umbral."
  },
  {
    icon: Network,
    title: "Red y latencia",
    description:
      "Sondeo DNS y TCP real de los hosts que elijas, tráfico de la interfaz y diagnósticos de latencia: planificador, temporizador del sistema, eventos de entrada y red."
  },
  {
    icon: HardDrive,
    title: "Hardware y benchmark",
    description:
      "Inventario real de CPU, memoria, sistema y unidades, velocidad secuencial de disco y medida de fluidez de la propia interfaz."
  }
];

const gallery = [
  {
    src: "/product/cleanup-dark.png",
    width: 1440,
    height: 900,
    alt: "Pantalla de limpieza de NitroFlow con ocho categorías de archivos y su tamaño en MB",
    title: "Limpieza por categorías",
    caption: "Tamaño real por categoría antes de borrar; lo delicado va marcado como avanzado.",
    className: ""
  },
  {
    src: "/product/processes-dark.png",
    width: 1440,
    height: 900,
    alt: "Pantalla de procesos y servicios de NitroFlow con uso de CPU y RAM por proceso",
    title: "Procesos y servicios",
    caption: "CPU y RAM por proceso; los del sistema aparecen protegidos y no se pueden cerrar.",
    className: ""
  },
  {
    src: "/product/dashboard-light.png",
    width: 1440,
    height: 900,
    alt: "Panel de rendimiento de NitroFlow con el tema claro activado",
    title: "Tema claro incluido",
    caption: "La app de escritorio ofrece tema claro y oscuro; la web se mantiene en oscuro.",
    className: "sm:col-span-2 lg:col-span-1"
  }
];

// Every write OptimizerService.applyGaming() performs, including the ones it
// inherits from applyPerformance() (src/main/services/optimizer.ts).
const gamingTweaks = [
  {
    icon: Zap,
    title: "Plan de energía de alto rendimiento",
    description:
      "Activa el plan de alto rendimiento (lo duplica si tu equipo no lo trae), deja la CPU al 100% de estado mínimo, reduce los efectos visuales y pone SystemResponsiveness a 0, igual que el modo Rendimiento."
  },
  {
    icon: Network,
    title: "Algoritmo Nagle desactivado",
    description:
      "TcpAckFrequency y TCPNoDelay en todas las interfaces TCP: los paquetes pequeños salen sin esperar acumularse, reduciendo latencia."
  },
  {
    icon: Gauge,
    title: "Throttling de red desactivado",
    description:
      "NetworkThrottlingIndex al máximo: Windows deja de limitar el ancho de banda del tráfico multimedia en segundo plano."
  },
  {
    icon: Cpu,
    title: "Prioridad de scheduling para juegos",
    description:
      "Priority, Scheduling Category y SFIO Priority en alto dentro del perfil multimedia de Windows (Tasks\\Games)."
  },
  {
    icon: Gamepad2,
    title: "Windows Game Mode activado",
    description:
      "AllowAutoGameMode y AutoGameModeEnabled activados para que Windows priorice el juego en primer plano."
  },
  {
    icon: VideoOff,
    title: "Xbox Game DVR desactivado",
    description:
      "La grabación en segundo plano se apaga (GameDVR_Enabled y FSEBehaviorMode), liberando GPU y RAM mientras juegas."
  }
];

const safety = [
  {
    icon: Archive,
    title: "Backup .reg antes de tocar el registro",
    description:
      "Cada limpieza genera un archivo .reg por clave modificada en tu carpeta NitroFlow. Si el backup no se puede crear, no se modifica nada."
  },
  {
    icon: Undo2,
    title: "Deshacer de verdad, no de adorno",
    description:
      "El historial reimporta los .reg, restaura el tipo de inicio y el estado de los servicios, y devuelve el snapshot exacto del optimizador: los valores que no existían se eliminan."
  },
  {
    icon: ShieldCheck,
    title: "Listas de protección",
    description:
      "System32, WinSxS y carpetas personales intactas. Procesos como lsass o csrss y servicios como Defender o Windows Update nunca se detienen. Claves SAM, SECURITY, Winlogon y Policies bloqueadas."
  },
  {
    icon: Lock,
    title: "Confirmación y verificación",
    description:
      "Las acciones destructivas piden confirmación explícita, los errores de Windows se muestran tal cual y la app pide permisos de administrador al arrancar. La IA recomienda; ejecutar siempre es tu decisión."
  }
];

const faqs = [
  {
    q: "¿NitroFlow es gratis?",
    a: "Sí. La app de escritorio y todas sus herramientas son gratuitas, y la cuenta web también. No hay funciones de pago ni planes que comprar. Incluye los centros de memoria, red, hardware, benchmark y latencia."
  },
  {
    q: "¿La app de escritorio necesita una cuenta?",
    a: "No. NitroFlow Desktop funciona sin cuenta. Si quieres, puedes vincularla con un token opcional desde tu panel web, pero ninguna herramienta depende de ello."
  },
  {
    q: "¿Qué me da la cuenta web?",
    a: "Un panel web con tu actividad, el centro de soporte con tickets y el token opcional para vincular la app de escritorio. No desbloquea nada de pago: todo ya está incluido en la app."
  },
  {
    q: "¿Qué versiones de Windows soporta?",
    a: "Windows 10 y Windows 11. El resto de sistemas operativos no están soportados: las herramientas leen APIs y registro reales de Windows."
  },
  {
    q: "¿Desactiva Defender o Windows Update?",
    a: "Nunca. WinDefend y wuauserv están en la lista de servicios críticos protegidos: la app no puede detenerlos ni deshabilitarlos. La limpieza de caché de Windows Update solo borra paquetes de actualización ya instalados y está marcada como categoría avanzada."
  },
  {
    q: "¿Es seguro tocar el registro?",
    a: "Sí, dentro de lo que cabe: cada limpieza crea un backup .reg por clave antes de modificar nada, las claves críticas (SAM, SECURITY, Winlogon, Policies…) están bloqueadas y, si el backup falla, no se ejecuta ningún cambio."
  },
  {
    q: "¿Puedo deshacer los cambios?",
    a: "Sí. El historial guarda cada acción reversible: reimporta los backups del registro, restaura el tipo de inicio y estado de los servicios y devuelve el snapshot previo del optimizador, incluido el plan de energía."
  },
  {
    q: "¿El modo Gaming mejora siempre el ping?",
    a: "No prometemos cifras. El modo Gaming aplica ajustes reales (Nagle, throttling de red, scheduling, Game Mode, Game DVR) cuyo efecto depende de tu hardware y de tu proveedor de internet. Todos son reversibles con un clic."
  },
  {
    q: "¿Necesita permisos de administrador?",
    a: "Sí. Windows los pide al instalar y al abrir la app, porque los ajustes de servicios y del registro los necesitan. Si cancelas el aviso de permisos, NitroFlow te lo explica y se cierra."
  },
  {
    q: "¿Cómo consigo el instalador?",
    a: "Escríbenos desde el centro de soporte y te indicamos cómo obtener el instalador para Windows 10/11. Una vez instalado, la app se actualiza sola desde dentro."
  }
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "NitroFlow",
  url: env.appUrl,
  operatingSystem: "Windows 10, Windows 11",
  applicationCategory: "UtilitiesApplication",
  isAccessibleForFree: true,
  description:
    "Optimizador gratuito para Windows 10/11: panel de rendimiento, limpieza, ajustes de Windows, modos de rendimiento, centros de memoria, red, hardware, benchmark y latencia, y asistente IA, con backup y deshacer en cada cambio.",
  screenshot: `${env.appUrl}/product/dashboard-dark.png`
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        // Static, trusted payload; escape "<" so the JSON can never break out of the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <SiteHeader />

      <main>
        {/* 1 · Hero */}
        <section className="border-b border-border">
          <div className="mx-auto max-w-7xl px-4 pt-16 pb-16 sm:px-6 sm:pt-24 sm:pb-20">
            <div className="mx-auto max-w-3xl text-center">
              <Badge tone="accent" className="px-2.5 py-1">
                <Monitor size={12} />
                Gratis para Windows 10 y 11
              </Badge>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-text sm:text-5xl">
                Toma el control del rendimiento de{" "}
                <span className="text-accent">Windows</span>
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-text-muted sm:text-lg">
                NitroFlow reúne panel en vivo, limpieza, arranque, catálogo de ajustes de
                Windows, modos de rendimiento y centros de memoria, red, hardware, benchmark y
                latencia en una app de escritorio gratuita. Cada cambio, con copia y deshacer.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link href="/auth/login" className={buttonClass("primary", "lg")}>
                  Crear cuenta
                  <ArrowRight size={16} />
                </Link>
                <Link href="/support" className={buttonClass("secondary", "lg")}>
                  <HardDrive size={16} />
                  Consigue el instalador
                </Link>
              </div>
              <p className="mt-4 text-xs text-text-muted">
                La app de escritorio funciona sin cuenta. Vincularla es opcional.
              </p>
            </div>

            <figure className="mx-auto mt-14 max-w-6xl overflow-hidden rounded-fluent-lg border border-border bg-surface shadow-fluent-lg">
              <Image
                src="/product/dashboard-dark.png"
                alt="Panel de rendimiento de NitroFlow con métricas en vivo de CPU, RAM, disco y red, e historial de uso"
                width={1440}
                height={900}
                priority
                sizes="(min-width: 1216px) 1152px, (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)"
                className="h-auto w-full"
              />
              <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-text-muted">
                <span>Panel en tiempo real: captura de la app de escritorio, no una maqueta.</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
                  Datos en vivo de tu sistema
                </span>
              </figcaption>
            </figure>
          </div>
        </section>

        {/* Key numbers */}
        <section aria-label="Datos clave de NitroFlow" className="border-b border-border bg-surface">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 sm:grid-cols-4 sm:px-6">
            {stats.map((s) => (
              <div key={s.label} className="text-center">
                <div className="text-2xl font-semibold tracking-tight text-text">{s.value}</div>
                <div className="mt-1 text-xs uppercase tracking-wide text-text-muted">
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 2 · Value proposition */}
        <section id="producto" className="scroll-mt-20">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
            <SectionHeading
              eyebrow="Por qué NitroFlow"
              title="Herramientas de verdad, con red de seguridad"
              description="Nada de cajas negras ni promesas de milagros: NitroFlow lee tu sistema real, aplica ajustes documentados de Windows y te deja volver atrás en cualquier momento."
            />
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {valueProps.map((v) => (
                <Card
                  key={v.title}
                  className="transition-colors duration-150 hover:border-border-strong"
                >
                  <div className="inline-flex h-9 w-9 items-center justify-center rounded-fluent bg-accent/10 text-accent">
                    <v.icon size={18} />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-text">{v.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-text-muted">{v.description}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* 3 · Performance & optimization */}
        <section id="rendimiento" className="scroll-mt-20 border-y border-border bg-surface">
          <div className="mx-auto grid max-w-7xl items-start gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2">
            <div>
              <SectionHeading
                eyebrow="Rendimiento"
                title="Mide, entiende y optimiza"
                description="El panel muestra qué está pasando ahora mismo en tu equipo; los modos y la optimización automática actúan sobre ese diagnóstico, no a ciegas."
              />
              <ul className="mt-8 space-y-3">
                {performanceNotes.map((note) => (
                  <li key={note} className="flex items-start gap-2.5 text-sm text-text">
                    <Check size={16} className="mt-0.5 shrink-0 text-success" />
                    {note}
                  </li>
                ))}
              </ul>
            </div>
            <Card>
              <div className="divide-y divide-border">
                {modes.map((m) => (
                  <div key={m.name} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
                    <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-fluent bg-accent/10 text-accent">
                      <m.icon size={18} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-text">{m.name}</p>
                      <p className="mt-1 text-sm leading-relaxed text-text-muted">
                        {m.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-4 flex items-start gap-2 border-t border-border pt-4 text-xs leading-relaxed text-text-muted">
                <Undo2 size={14} className="mt-0.5 shrink-0 text-success" />
                Cada modo guarda un snapshot previo de los valores que toca: cambiar de modo o
                volver a Equilibrado revierte los cambios anteriores.
              </p>
            </Card>
          </div>
        </section>

        {/* 4 · Main features */}
        <section id="caracteristicas" className="scroll-mt-20">
          {/* Legacy anchor kept for existing links elsewhere in the site. */}
          <span id="features" aria-hidden="true" className="block scroll-mt-20" />
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
            <SectionHeading
              align="center"
              eyebrow="Características"
              title="Todo lo que necesitas, en una sola app"
              description="Herramientas de nivel profesional con la simplicidad de un clic, diseñadas para ser seguras por defecto."
            />
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {features.map((f) => (
                <Card
                  key={f.title}
                  className="transition-colors duration-150 hover:border-border-strong"
                >
                  <div className="inline-flex h-9 w-9 items-center justify-center rounded-fluent bg-accent/10 text-accent">
                    <f.icon size={18} />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-text">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-text-muted">{f.description}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* 5 · Real screenshots */}
        <section id="capturas" className="scroll-mt-20 border-y border-border bg-surface">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
            <SectionHeading
              align="center"
              eyebrow="Capturas"
              title="La app, por dentro"
              description="Capturas del renderer real de la app, con datos de ejemplo: ninguna interfaz está inventada ni maqueta."
            />
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {gallery.map((g) => (
                <figure
                  key={g.src}
                  className={`overflow-hidden rounded-fluent-lg border border-border bg-bg shadow-fluent ${g.className}`}
                >
                  <Image
                    src={g.src}
                    alt={g.alt}
                    width={g.width}
                    height={g.height}
                    sizes="(min-width: 1024px) 400px, (min-width: 640px) calc(50vw - 32px), calc(100vw - 32px)"
                    className="h-auto w-full"
                  />
                  <figcaption className="border-t border-border px-4 py-3">
                    <p className="text-sm font-semibold text-text">{g.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-text-muted">{g.caption}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* 6 · Gaming showcase */}
        <section id="gaming" className="scroll-mt-20">
          <div className="mx-auto grid max-w-7xl items-start gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2">
            <div>
              <SectionHeading
                eyebrow="Modo Gaming"
                title="Optimización para juegos, sin humo"
                description="El modo Gaming aplica ajustes concretos de Windows sobre energía, red y scheduling. Esto es exactamente lo que hace, ni más ni menos:"
              >
                <Badge tone="success" className="mt-4">
                  <Undo2 size={12} />
                  Reversible con un clic
                </Badge>
              </SectionHeading>
              <ul className="mt-8 space-y-4">
                {gamingTweaks.map((t) => (
                  <li key={t.title} className="flex items-start gap-3">
                    <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-fluent bg-accent/10 text-accent">
                      <t.icon size={18} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-text">{t.title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-text-muted">
                        {t.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-8 rounded-fluent border border-border bg-surface p-4 text-xs leading-relaxed text-text-muted">
                Sin cifras mágicas: el efecto en ping y FPS depende de tu hardware y de tu
                proveedor de internet. Cada ajuste queda en un snapshot y se revierte al volver a
                Equilibrado o al deshacer desde el historial.
              </p>
            </div>
            <div>
              <figure className="overflow-hidden rounded-fluent-lg border border-border bg-surface shadow-fluent-lg">
                <Image
                  src="/product/optimizer-dark.png"
                  alt="Optimizador de rendimiento de NitroFlow con los modos Equilibrado, Rendimiento y Gaming y la optimización automática"
                  width={1440}
                  height={1060}
                  sizes="(min-width: 1024px) 600px, (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)"
                  className="h-auto w-full"
                />
                <figcaption className="border-t border-border px-4 py-3 text-xs text-text-muted">
                  Los tres modos y la optimización automática, tal como se ven en la app.
                </figcaption>
              </figure>
              <Card className="mt-4">
                <div className="flex items-start gap-3">
                  <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-fluent bg-success/10 text-success">
                    <Undo2 size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-text">Vuelve atrás cuando quieras</p>
                    <p className="mt-1 text-sm leading-relaxed text-text-muted">
                      Cambiar a Equilibrado o deshacer desde el historial restaura el plan de
                      energía y cada valor del registro exactamente como estaba, borrando los que
                      no existían.
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* 7 · Safety & rollback */}
        <section id="seguridad" className="scroll-mt-20 border-y border-border bg-surface">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
            <SectionHeading
              eyebrow="Seguridad y rollback"
              title="Cada cambio deja una puerta de vuelta"
              description="Optimizar Windows implica tocar partes delicadas del sistema. Por eso cada mecanismo de NitroFlow está pensado para que ningún cambio sea definitivo."
            />
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              {safety.map((s) => (
                <Card
                  key={s.title}
                  className="transition-colors duration-150 hover:border-border-strong"
                >
                  <div className="flex items-start gap-3">
                    <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-fluent bg-accent/10 text-accent">
                      <s.icon size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-text">{s.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-text-muted">
                        {s.description}
                      </p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* 8 · FAQ */}
        <section id="faq" className="scroll-mt-20">
          <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
            <SectionHeading
              align="center"
              eyebrow="FAQ"
              title="Preguntas frecuentes"
              description="Lo que nos preguntan antes de instalar NitroFlow, respondido sin letra pequeña."
            />
            <div className="mt-10 space-y-3">
              {faqs.map((f) => (
                <details
                  key={f.q}
                  className="group rounded-fluent-lg border border-border bg-surface transition-colors duration-150 open:bg-surface-2/50"
                >
                  <summary
                    className={`flex cursor-pointer list-none items-center justify-between gap-4 rounded-fluent-lg px-5 py-4 text-sm font-semibold text-text [&::-webkit-details-marker]:hidden ${focusRing}`}
                  >
                    {f.q}
                    <ChevronDown
                      size={16}
                      className="shrink-0 text-text-muted transition-transform duration-150 group-open:rotate-180"
                    />
                  </summary>
                  <p className="px-5 pb-4 text-sm leading-relaxed text-text-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 9 · Closing CTA */}
        <section className="border-t border-border bg-surface">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
            <Card className="p-8 text-center sm:p-10">
              <h2 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
                ¿Listo para tomar el control de tu PC?
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-text-muted sm:text-base">
                Crea tu cuenta gratuita, vincula la app si quieres y empieza con el panel en vivo.
                Todas las herramientas incluidas, con backup y deshacer en cada cambio.
              </p>
              <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link href="/auth/login" className={buttonClass("primary", "lg")}>
                  Crear cuenta
                  <ArrowRight size={16} />
                </Link>
                <Link href="/support" className={buttonClass("secondary", "lg")}>
                  <HardDrive size={16} />
                  Consigue el instalador
                </Link>
              </div>
              <p className="mt-4 text-xs text-text-muted">
                Windows 10 y 11 · Gratis · La app de escritorio no requiere cuenta
              </p>
            </Card>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}