import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, LegalList, LegalSection } from "@/components/LegalDocument";
import { legalConfig } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Aviso legal — NitroFlow",
  description:
    "Información legal del titular del sitio web y de la aplicación NitroFlow (LSSI-CE)."
};

export default function AvisoLegalPage() {
  return (
    <LegalDocument
      title="Aviso legal"
      description="Información sobre el titular de este sitio web y de la aplicación NitroFlow, conforme al artículo 10 de la Ley 34/2002 de Servicios de la Sociedad de la Información y de Comercio Electrónico (LSSI-CE)."
    >
      <LegalSection title="1. Datos del titular">
        <LegalList
          items={[
            <>
              <strong className="text-white">Titular:</strong> {legalConfig.companyName}
            </>,
            <>
              <strong className="text-white">NIF:</strong> {legalConfig.taxId}
            </>,
            <>
              <strong className="text-white">Domicilio:</strong> {legalConfig.address}
            </>,
            legalConfig.registry ? (
              <>
                <strong className="text-white">Datos registrales:</strong> {legalConfig.registry}
              </>
            ) : null,
            <>
              <strong className="text-white">Correo de contacto:</strong>{" "}
              <a className="text-[var(--color-info)] hover:underline" href={`mailto:${legalConfig.email}`}>
                {legalConfig.email}
              </a>
            </>,
            <>
              <strong className="text-white">Sitio web:</strong> {legalConfig.productName}
            </>
          ].filter(Boolean)}
        />
        <p className="mt-3">
          El titular es el responsable de este sitio web y de la aplicación de escritorio
          NitroFlow, así como de los servicios de cuenta, licencia y soporte ofrecidos a través
          de ellos.
        </p>
      </LegalSection>

      <LegalSection title="2. Objeto y condiciones de uso">
        <p>
          Este sitio web tiene como finalidad informar sobre NitroFlow, permitir la creación de
          una cuenta, la contratación del plan Pro y la gestión de licencias y tickets de
          soporte. La aplicación de escritorio se distribuye para Windows 10 y 11 y requiere la
          aceptación de los{" "}
          <Link className="text-[var(--color-info)] hover:underline" href="/legal/terminos">
            Términos de uso
          </Link>{" "}
          y de la{" "}
          <Link className="text-[var(--color-info)] hover:underline" href="/legal/privacidad">
            Política de privacidad
          </Link>
          .
        </p>
        <p>
          El acceso al sitio es gratuito, salvo el coste de la conexión a internet y el plan Pro
          cuando se contrate. El uso del sitio atribuye la condición de usuario e implica la
          aceptación de este aviso legal.
        </p>
      </LegalSection>

      <LegalSection title="3. Propiedad intelectual e industrial">
        <p>
          Los contenidos, marcas, logotipos, textos, interfaces, código fuente, diseño y
          elementos gráficos de NitroFlow pertenecen al titular o se utilizan con licencia y
          están protegidos por la normativa de propiedad intelectual e industrial. Queda
          prohibida su reproducción, distribución, transformación o comunicación pública sin
          autorización expresa, salvo los usos permitidos por la ley.
        </p>
        <p>
          Las marcas de terceros que aparecen en el sitio (Windows, NVIDIA, Stripe, Google,
          Supabase, etc.) pertenecen a sus respectivos titulares y se mencionan únicamente con
          fines identificativos o descriptivos.
        </p>
      </LegalSection>

      <LegalSection title="4. Responsabilidad sobre el software de optimización">
        <p>
          NitroFlow modifica ajustes del sistema operativo para mejorar el rendimiento. Aunque
          la aplicación aplica protecciones, copias de seguridad del registro y confirmaciones
          antes de las acciones irreversibles, el uso de herramientas de optimización conlleva
          riesgos inherentes. El usuario es responsable de mantener copias de seguridad de sus
          datos y de revisar cada acción antes de confirmarla.
        </p>
        <p>
          El titular no será responsable de daños derivados de un uso contrario a las
          instrucciones, de la manipulación del equipo por terceros, de fallos previos del
          sistema, de la falta de permisos de administrador o de la interrupción de una
          operación por parte del usuario.
        </p>
        <p>
          Nada en este aviso excluye o limita los derechos que la normativa de consumo reconoce
          a los consumidores y usuarios.
        </p>
      </LegalSection>

      <LegalSection title="5. Enlaces">
        <p>
          El sitio puede incluir enlaces a servicios de terceros (por ejemplo, Stripe para pagos,
          Google para el inicio de sesión o el panel de NVIDIA para obtener una clave de IA). El
          titular no controla esos servicios ni sus contenidos, y no asume responsabilidad por
          sus políticas o prácticas. Se recomienda leer sus condiciones y políticas de
          privacidad antes de utilizarlos.
        </p>
      </LegalSection>

      <LegalSection title="6. Alojamiento y prestadores técnicos">
        <p>
          El sitio web se aloja en Vercel Inc. y utiliza Supabase Inc. para autenticación y base
          de datos, Stripe Payments Europe, Ltd. para el procesamiento de pagos y NVIDIA
          Corporation para el asistente de IA. Estos prestadores actúan como encargados del
          tratamiento bajo las condiciones descritas en la Política de privacidad.
        </p>
      </LegalSection>

      <LegalSection title="7. Legislación aplicable y resolución de conflictos">
        <p>
          Este aviso legal se rige por la legislación española. Para los consumidores, la
          competencia judicial corresponde a los juzgados y tribunales del domicilio del
          consumidor. Los usuarios pueden presentar reclamaciones ante las autoridades de
          consumo competentes o solicitar información a través de{" "}
          <a className="text-[var(--color-info)] hover:underline" href={`mailto:${legalConfig.email}`}>
            {legalConfig.email}
          </a>
          .
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
