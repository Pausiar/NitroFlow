import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, LegalList, LegalSection } from "@/components/LegalDocument";
import { legalConfig } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Política de cookies — NitroFlow",
  description:
    "Cookies y almacenamiento local que utiliza NitroFlow, su finalidad, duración y cómo gestionarlas."
};

const cookies = [
  {
    name: "sb-<proyecto>-auth-token",
    provider: "Supabase (propia)",
    purpose: "Mantener la sesión iniciada y autenticar las peticiones al panel.",
    duration: "Hasta 400 días o hasta cerrar sesión",
    type: "Técnica necesaria"
  },
  {
    name: "sb-<proyecto>-auth-token-code-verifier",
    provider: "Supabase (propia)",
    purpose: "Completar el inicio de sesión seguro con Google (PKCE).",
    duration: "Minutos (se elimina al finalizar)",
    type: "Técnica necesaria"
  },
  {
    name: "__stripe_mid / __stripe_sid / private_machine_identifier",
    provider: "Stripe",
    purpose: "Procesar el pago y prevenir fraude en la pasarela de Stripe.",
    duration: "30 minutos – 1 año",
    type: "Técnica necesaria de terceros"
  },
  {
    name: "nitroflow-cookie-consent",
    provider: "NitroFlow (almacenamiento local)",
    purpose: "Recordar tu elección sobre cookies no esenciales.",
    duration: "12 meses",
    type: "Técnica necesaria"
  }
];

export default function CookiesPage() {
  return (
    <LegalDocument
      title="Política de cookies"
      description="Información sobre las cookies y el almacenamiento local que usa NitroFlow, conforme al artículo 22.2 de la LSSI-CE."
    >
      <LegalSection title="1. Qué son las cookies">
        <p>
          Una cookie es un pequeño archivo que un sitio web guarda en tu navegador para recordar
          información. También usamos almacenamiento local del navegador para recordar tu
          elección de cookies. Algunas cookies son imprescindibles para que el servicio funcione.
        </p>
      </LegalSection>

      <LegalSection title="2. Cookies que utilizamos">
        <p>
          Actualmente NitroFlow solo utiliza cookies y almacenamiento técnico necesarios para
          iniciar sesión, mantener la sesión y procesar pagos. <strong className="text-white">No
          utilizamos cookies de analítica, publicidad ni seguimiento</strong>.
        </p>
        <div className="mt-3 overflow-x-auto rounded-xl border border-[var(--color-border)]">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead className="bg-[var(--color-surface-2)] text-[var(--color-text)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Nombre</th>
                <th className="px-4 py-3 font-semibold">Proveedor</th>
                <th className="px-4 py-3 font-semibold">Finalidad</th>
                <th className="px-4 py-3 font-semibold">Duración</th>
                <th className="px-4 py-3 font-semibold">Tipo</th>
              </tr>
            </thead>
            <tbody>
              {cookies.map((cookie) => (
                <tr key={cookie.name} className="border-t border-[var(--color-border)] align-top">
                  <td className="px-4 py-3 font-mono text-[11px] text-white">{cookie.name}</td>
                  <td className="px-4 py-3">{cookie.provider}</td>
                  <td className="px-4 py-3">{cookie.purpose}</td>
                  <td className="px-4 py-3">{cookie.duration}</td>
                  <td className="px-4 py-3">{cookie.type}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </LegalSection>

      <LegalSection title="3. Base legal y consentimiento">
        <p>
          Las cookies técnicas necesarias están exentas de consentimiento porque permiten el
          funcionamiento básico del servicio que has solicitado. Si en el futuro incorporamos
          cookies de analítica o marketing, solo se activarán después de que las aceptes en el
          banner de cookies y podrás retirar tu consentimiento en cualquier momento.
        </p>
      </LegalSection>

      <LegalSection title="4. Cómo gestionar o eliminar las cookies">
        <p>
          Puedes cambiar o retirar tu consentimiento en cualquier momento con el botón
          «Preferencias de cookies» del pie de página. También puedes bloquear o eliminar cookies
          desde la configuración de tu navegador:
        </p>
        <LegalList
          items={[
            "Chrome: Configuración → Privacidad y seguridad → Cookies y otros datos de sitios.",
            "Edge: Configuración → Cookies y permisos del sitio → Administrar y eliminar cookies.",
            "Firefox: Ajustes → Privacidad y seguridad → Cookies y datos del sitio.",
            "Safari: Preferencias → Privacidad → Gestionar datos de sitios web."
          ]}
        />
        <p>
          Si bloqueas las cookies técnicas, es posible que no puedas iniciar sesión ni completar
          un pago.
        </p>
      </LegalSection>

      <LegalSection title="5. Más información">
        <p>
          Puedes consultar cómo tratamos tus datos en la{" "}
          <Link className="text-[var(--color-info)] hover:underline" href="/legal/privacidad">
            Política de privacidad
          </Link>
          . Para cualquier duda, escribe a {legalConfig.email}.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
