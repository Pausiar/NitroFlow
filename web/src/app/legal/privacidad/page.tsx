import type { Metadata } from "next";
import { LegalDocument, LegalLink, LegalList, LegalSection } from "@/components/LegalDocument";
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
              <strong className="font-semibold text-text">Responsable:</strong> {legalConfig.companyName}
            </>,
            <>
              <strong className="font-semibold text-text">NIF:</strong> {legalConfig.taxId}
            </>,
            <>
              <strong className="font-semibold text-text">Domicilio:</strong> {legalConfig.address}
            </>,
            <>
              <strong className="font-semibold text-text">Correo para privacidad:</strong>{" "}
              <LegalLink href={`mailto:${legalConfig.email}`}>
                {legalConfig.email}
              </LegalLink>
            </>
          ]}
        />
      </LegalSection>

      <LegalSection title="2. Qué datos tratamos y de dónde proceden">
        <LegalList
          items={[
            <>
              <strong className="font-semibold text-text">Cuenta:</strong> nombre, dirección de correo
              electrónico, foto de perfil y proveedor de identidad cuando inicias sesión con
              Google.
            </>,
            <>
              <strong className="font-semibold text-text">Compras anteriores y facturación:</strong> plan
              contratado, estado de la suscripción, identificador de cliente y de pago de Stripe,
              historial de facturas y códigos promocionales. NitroFlow no almacena los datos
              completos de tu tarjeta. Al ser NitroFlow gratuito no se generan nuevos datos de
              pago.
            </>,
            <>
              <strong className="font-semibold text-text">Soporte:</strong> asunto, mensajes, adjuntos que
              decidas enviar y estado de los tickets.
            </>,
            <>
              <strong className="font-semibold text-text">Licencia de escritorio:</strong> token firmado de
              activación, correo asociado y plan, para validar el uso de la aplicación.
            </>,
            <>
              <strong className="font-semibold text-text">Datos técnicos:</strong> dirección IP, fecha y hora
              de las peticiones, navegador y registros de errores necesarios para la seguridad y
              el funcionamiento del servicio.
            </>,
            <>
              <strong className="font-semibold text-text">Asistente de IA:</strong> el texto de tus preguntas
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
              <strong className="font-semibold text-text">Crear y gestionar tu cuenta</strong> y prestarte el
              servicio: ejecución de un contrato (art. 6.1.b RGPD).
            </>,
            <>
              <strong className="font-semibold text-text">
                Procesar pagos, renovaciones y facturas de compras anteriores:
              </strong>{" "}
              ejecución del contrato y cumplimiento de obligaciones legales (art. 6.1.b y 6.1.c
              RGPD). NitroFlow es gratuito y no se procesan nuevos pagos.
            </>,
            <>
              <strong className="font-semibold text-text">Atender tickets y reclamaciones:</strong> ejecución
              del contrato e interés legítimo en ofrecer soporte (art. 6.1.b y 6.1.f RGPD).
            </>,
            <>
              <strong className="font-semibold text-text">Validar licencias y prevenir fraudes o abusos:</strong>{" "}
              interés legítimo en proteger el servicio (art. 6.1.f RGPD).
            </>,
            <>
              <strong className="font-semibold text-text">Mejorar el asistente de IA:</strong> únicamente con
              datos agregados o anonimizados; no se usa contenido identificable para entrenar
              modelos propios.
            </>,
            <>
              <strong className="font-semibold text-text">Cookies no esenciales:</strong> consentimiento (art.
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
              <strong className="font-semibold text-text">Supabase Inc.</strong> — autenticación, base de datos
              y almacenamiento de la cuenta y los tickets.
            </>,
            <>
              <strong className="font-semibold text-text">Vercel Inc.</strong> — alojamiento del sitio web y
              registros técnicos.
            </>,
            <>
              <strong className="font-semibold text-text">Stripe Payments Europe, Ltd.</strong> — procesamiento
              de pagos, suscripciones y facturación de compras anteriores.
            </>,
            <>
              <strong className="font-semibold text-text">Google LLC</strong> — inicio de sesión con Google
              (OAuth) cuando eliges ese método.
            </>,
            <>
              <strong className="font-semibold text-text">NVIDIA Corporation</strong> — servicio NVIDIA NIM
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
          <LegalLink href={`mailto:${legalConfig.email}`}>
            {legalConfig.email}
          </LegalLink>{" "}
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
          <LegalLink href="https://www.aepd.es">
            www.aepd.es
          </LegalLink>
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
          de tu padre, madre o tutor para usar NitroFlow.
        </p>
      </LegalSection>

      <LegalSection title="9. Cookies">
        <p>
          Usamos cookies técnicas necesarias para mantener la sesión. Puedes consultar el detalle
          en la{" "}
          <LegalLink href="/legal/cookies">
            Política de cookies
          </LegalLink>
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
