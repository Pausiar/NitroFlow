import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, LegalList, LegalSection } from "@/components/LegalDocument";
import { legalConfig } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Política de privacidad — NitroFlow",
  description:
    "Qué datos trata NitroFlow, con qué finalidad, base legal, plazos de conservación y cómo ejercer tus derechos (RGPD y LOPDGDD)."
};

export default function PrivacidadPage() {
  return (
    <LegalDocument
      title="Política de privacidad"
      description="Información sobre el tratamiento de datos personales conforme al Reglamento (UE) 2016/679 (RGPD) y a la Ley Orgánica 3/2018 (LOPDGDD)."
    >
      <LegalSection title="1. Responsable del tratamiento">
        <LegalList
          items={[
            <>
              <strong className="text-white">Responsable:</strong> {legalConfig.companyName}
            </>,
            <>
              <strong className="text-white">NIF:</strong> {legalConfig.taxId}
            </>,
            <>
              <strong className="text-white">Domicilio:</strong> {legalConfig.address}
            </>,
            <>
              <strong className="text-white">Correo para privacidad:</strong>{" "}
              <a className="text-[var(--color-info)] hover:underline" href={`mailto:${legalConfig.email}`}>
                {legalConfig.email}
              </a>
            </>
          ]}
        />
      </LegalSection>

      <LegalSection title="2. Qué datos tratamos y de dónde proceden">
        <LegalList
          items={[
            <>
              <strong className="text-white">Cuenta:</strong> nombre, dirección de correo
              electrónico, foto de perfil y proveedor de identidad cuando inicias sesión con
              Google.
            </>,
            <>
              <strong className="text-white">Suscripción y facturación:</strong> plan contratado,
              estado de la suscripción, identificador de cliente y de pago de Stripe, historial
              de facturas y códigos promocionales. NitroFlow no almacena los datos completos de
              tu tarjeta.
            </>,
            <>
              <strong className="text-white">Soporte:</strong> asunto, mensajes, adjuntos que
              decidas enviar y estado de los tickets.
            </>,
            <>
              <strong className="text-white">Licencia de escritorio:</strong> token firmado de
              activación, correo asociado y plan, para validar el acceso Pro.
            </>,
            <>
              <strong className="text-white">Datos técnicos:</strong> dirección IP, fecha y hora
              de las peticiones, navegador y registros de errores necesarios para la seguridad y
              el funcionamiento del servicio.
            </>,
            <>
              <strong className="text-white">Asistente de IA:</strong> el texto de tus preguntas
              y el contexto del sistema que decidas enviar. En la app de escritorio, rutas de
              usuario, nombre de equipo, IP y MAC se anonimizan antes de enviarse a NVIDIA NIM.
              La clave de NVIDIA se guarda en tu equipo, no en nuestros servidores.
            </>
          ]}
        />
        <p>
          No solicitamos datos especialmente protegidos (salud, ideología, biometría, etc.). Te
          pedimos que no los incluyas en los tickets de soporte.
        </p>
      </LegalSection>

      <LegalSection title="3. Finalidades y bases legales">
        <LegalList
          items={[
            <>
              <strong className="text-white">Crear y gestionar tu cuenta</strong> y prestarte el
              servicio: ejecución de un contrato (art. 6.1.b RGPD).
            </>,
            <>
              <strong className="text-white">Procesar pagos, renovaciones y facturas:</strong>{" "}
              ejecución del contrato y cumplimiento de obligaciones legales (art. 6.1.b y 6.1.c
              RGPD).
            </>,
            <>
              <strong className="text-white">Atender tickets y reclamaciones:</strong> ejecución
              del contrato e interés legítimo en ofrecer soporte (art. 6.1.b y 6.1.f RGPD).
            </>,
            <>
              <strong className="text-white">Validar licencias y prevenir fraudes o abusos:</strong>{" "}
              interés legítimo en proteger el servicio (art. 6.1.f RGPD).
            </>,
            <>
              <strong className="text-white">Mejorar el asistente de IA:</strong> únicamente con
              datos agregados o anonimizados; no se usa contenido identificable para entrenar
              modelos propios.
            </>,
            <>
              <strong className="text-white">Cookies no esenciales:</strong> consentimiento (art.
              6.1.a RGPD). Actualmente solo usamos cookies técnicas necesarias.
            </>
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Destinatarios y encargados del tratamiento">
        <p>
          Para prestar el servicio nos apoyamos en proveedores que tratan datos por nuestra
          cuenta y bajo contrato:
        </p>
        <LegalList
          items={[
            <>
              <strong className="text-white">Supabase Inc.</strong> — autenticación, base de datos
              y almacenamiento de la cuenta y los tickets.
            </>,
            <>
              <strong className="text-white">Vercel Inc.</strong> — alojamiento del sitio web y
              registros técnicos.
            </>,
            <>
              <strong className="text-white">Stripe Payments Europe, Ltd.</strong> — procesamiento
              de pagos, suscripciones y facturación.
            </>,
            <>
              <strong className="text-white">Google LLC</strong> — inicio de sesión con Google
              (OAuth) cuando eliges ese método.
            </>,
            <>
              <strong className="text-white">NVIDIA Corporation</strong> — servicio NVIDIA NIM
              para generar respuestas del asistente y del soporte, cuando está configurado.
            </>
          ]}
        />
        <p>
          Algunos proveedores están ubicados fuera del Espacio Económico Europeo. Cuando
          corresponda, las transferencias se amparan en decisiones de adecuación (como el Marco
          de Privacidad de Datos UE-EE. UU.) o en cláusulas contractuales tipo aprobadas por la
          Comisión Europea. Puedes solicitar más información escribiendo a {legalConfig.email}.
        </p>
        <p>
          No vendemos datos personales ni los cedemos a terceros con fines publicitarios.
        </p>
      </LegalSection>

      <LegalSection title="5. Plazos de conservación">
        <LegalList
          items={[
            "Datos de cuenta: mientras la cuenta esté activa y, después, durante el plazo necesario para atender responsabilidades legales.",
            "Facturación y datos fiscales: 6 años, conforme a la normativa contable y fiscal española.",
            "Tickets de soporte: hasta 2 años desde el cierre, para poder atender reclamaciones.",
            "Registros técnicos y de seguridad: hasta 12 meses.",
            "Tokens de licencia: mientras la licencia esté activa o hasta que solicites su eliminación."
          ]}
        />
      </LegalSection>

      <LegalSection title="6. Tus derechos">
        <p>
          Puedes ejercer los derechos de acceso, rectificación, supresión, limitación del
          tratamiento, portabilidad y oposición, así como retirar tu consentimiento en cualquier
          momento, escribiendo a{" "}
          <a className="text-[var(--color-info)] hover:underline" href={`mailto:${legalConfig.email}`}>
            {legalConfig.email}
          </a>{" "}
          desde el correo de tu cuenta. Responderemos en el plazo máximo de un mes.
        </p>
        <p>
          Para eliminar tu cuenta y los datos asociados, abre un ticket de soporte o escribe al
          correo anterior indicando «Eliminar cuenta». Conservaremos únicamente los datos que la
          ley nos obligue a mantener (por ejemplo, facturas).
        </p>
        <p>
          Si consideras que no hemos atendido correctamente tu solicitud, puedes reclamar ante
          la Agencia Española de Protección de Datos (AEPD), C/ Jorge Juan 6, 28001 Madrid, o a
          través de{" "}
          <a
            className="text-[var(--color-info)] hover:underline"
            href="https://www.aepd.es"
            target="_blank"
            rel="noopener noreferrer"
          >
            www.aepd.es
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="7. Seguridad">
        <p>
          Aplicamos medidas técnicas y organizativas razonables: conexiones cifradas (HTTPS),
          contraseñas y tokens gestionados por Supabase, acceso restringido a la base de datos,
          validación de licencias en el servidor y separación de claves. Ningún sistema es
          completamente infalible; si detectamos una brecha con riesgo para tus derechos, te
          informaremos y notificaremos a la autoridad competente según el RGPD.
        </p>
      </LegalSection>

      <LegalSection title="8. Menores de edad">
        <p>
          El servicio no está dirigido a menores de 14 años. Si eres menor de 14, no debes crear
          una cuenta ni enviarnos datos personales. Entre 14 y 18 años necesitas la autorización
          de tu padre, madre o tutor para contratar el plan Pro.
        </p>
      </LegalSection>

      <LegalSection title="9. Cookies">
        <p>
          Usamos cookies técnicas necesarias para mantener la sesión y procesar el pago. Puedes
          consultar el detalle en la{" "}
          <Link className="text-[var(--color-info)] hover:underline" href="/legal/cookies">
            Política de cookies
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="10. Cambios en esta política">
        <p>
          Podemos actualizar esta política para reflejar cambios legales o del servicio. La
          versión vigente estará siempre publicada en esta página e indicará la fecha de última
          actualización. Si el cambio es sustancial, te avisaremos por correo o desde el panel.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
