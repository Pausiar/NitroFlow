import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument, LegalList, LegalSection } from "@/components/LegalDocument";
import { legalConfig } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Términos de uso — NitroFlow",
  description:
    "Condiciones de contratación del plan Pro, renovación, cancelación, derecho de desistimiento y licencia de uso de NitroFlow."
};

export default function TerminosPage() {
  return (
    <LegalDocument
      title="Términos de uso"
      description="Condiciones que regulan el uso del sitio web, de la cuenta y de la aplicación NitroFlow, incluida la contratación del plan Pro."
    >
      <LegalSection title="1. Aceptación y capacidad">
        <p>
          Al crear una cuenta, contratar el plan Pro o utilizar NitroFlow aceptas estos
          Términos, el{" "}
          <Link className="text-[var(--color-info)] hover:underline" href="/legal/aviso-legal">
            Aviso legal
          </Link>{" "}
          y la{" "}
          <Link className="text-[var(--color-info)] hover:underline" href="/legal/privacidad">
            Política de privacidad
          </Link>
          . Si no estás de acuerdo, no utilices el servicio.
        </p>
        <p>
          Debes ser mayor de 18 años para contratar el plan Pro. Entre 14 y 18 años necesitas la
          autorización de tu padre, madre o tutor legal.
        </p>
      </LegalSection>

      <LegalSection title="2. Descripción del servicio">
        <p>
          NitroFlow es una aplicación de escritorio para Windows 10/11 que ofrece limpieza de
          archivos temporales, gestión de procesos y servicios, optimización del registro,
          gestión de programas de inicio, perfiles de rendimiento y un asistente de IA. El sitio
          web permite crear una cuenta, contratar el plan Pro, obtener el token de licencia y
          abrir tickets de soporte.
        </p>
        <p>
          Las funciones de optimización modifican ajustes del sistema. Los resultados dependen
          del hardware, del software instalado y del uso del equipo: no garantizamos una mejora
          concreta de rendimiento, velocidad de arranque o espacio liberado.
        </p>
      </LegalSection>

      <LegalSection title="3. Cuenta y seguridad">
        <LegalList
          items={[
            "Debes proporcionar información veraz y mantenerla actualizada.",
            "Eres responsable de custodiar el acceso a tu cuenta de Google y tu token de licencia.",
            "No compartas tu cuenta ni el token de escritorio; la licencia es personal.",
            "Debes avisarnos de inmediato si detectas un uso no autorizado."
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Planes, precio y facturación">
        <p>
          El plan Free es gratuito. El plan Pro tiene el precio que se muestra en la página de
          precios y en la pasarela de pago de Stripe en el momento de la contratación (actualmente
          9,99 USD al mes). Los impuestos aplicables se calculan y muestran antes de confirmar el
          pago.
        </p>
        <p>
          El plan Pro es una suscripción de renovación automática mensual. Se cobrará el importe
          vigente al inicio de cada periodo en el método de pago indicado, salvo que canceles
          antes de la renovación. Si el pago falla, podremos suspender las funciones Pro hasta
          que se regularice.
        </p>
        <p>
          Podemos cambiar el precio en el futuro; te avisaremos con antelación razonable y podrás
          cancelar antes de que se aplique. Los precios se muestran en dólares estadounidenses;
          tu entidad bancaria puede aplicar comisiones de cambio de divisa.
        </p>
      </LegalSection>

      <LegalSection title="5. Cancelación">
        <p>
          Puedes cancelar la renovación en cualquier momento abriendo un ticket de soporte desde
          tu panel o escribiendo a {legalConfig.email}. Tramitaremos la cancelación y te lo
          confirmaremos por correo. La cancelación detiene las renovaciones futuras y mantienes
          el acceso Pro hasta el final del periodo ya pagado. No se realizan reembolsos
          prorrateados por periodos parciales, salvo que la ley lo exija.
        </p>
      </LegalSection>

      <LegalSection title="6. Derecho de desistimiento">
        <p>
          Si contratas como consumidor, dispones de 14 días naturales desde la contratación para
          desistir sin justificación. No obstante, al contratar el plan Pro solicitas el acceso
          inmediato a contenido y servicios digitales y aceptas que el servicio comience de
          inmediato; en consecuencia, reconoces que pierdes el derecho de desistimiento una vez
          iniciado el servicio, conforme al artículo 103.m del Texto Refundido de la Ley General
          para la Defensa de los Consumidores y Usuarios.
        </p>
        <p>
          Si no has accedido al servicio y deseas desistir, escribe a {legalConfig.email} en el
          plazo indicado. Te devolveremos el importe por el mismo medio de pago utilizado.
        </p>
      </LegalSection>

      <LegalSection title="7. Licencia de uso">
        <p>
          Te concedemos una licencia personal, limitada, no exclusiva, no sublicenciable e
          intransferible para instalar y usar NitroFlow en los equipos que uses habitualmente,
          mientras tu suscripción esté activa o el plan Free lo permita.
        </p>
        <p>No está permitido:</p>
        <LegalList
          items={[
            "Copiar, vender, alquilar, sublicenciar o redistribuir la aplicación o el token de licencia.",
            "Realizar ingeniería inversa, descompilar o intentar eludir la validación de licencia, salvo en los casos permitidos por la ley.",
            "Usar el servicio para actividades ilícitas, para dañar sistemas de terceros o para automatizar abusos del soporte o de la IA.",
            "Eliminar avisos de propiedad intelectual o de autoría."
          ]}
        />
      </LegalSection>

      <LegalSection title="8. Asistente de IA">
        <p>
          El asistente puede generar respuestas inexactas o incompletas. Sus recomendaciones son
          orientativas y nunca ejecutan acciones por sí solas: cada cambio requiere tu
          confirmación. No uses el asistente como sustituto de un profesional informático en
          casos críticos. No envíes secretos, contraseñas ni datos personales de terceros en tus
          mensajes.
        </p>
      </LegalSection>

      <LegalSection title="9. Actualizaciones y disponibilidad">
        <p>
          Podemos publicar actualizaciones que se instalan desde la propia aplicación para
          corregir errores, mejorar la seguridad o añadir funciones. Algunas actualizaciones
          pueden ser necesarias para seguir usando el servicio.
        </p>
        <p>
          Procuramos mantener el sitio y la validación de licencias disponibles, pero no
          garantizamos una disponibilidad ininterrumpida. Podemos suspender temporalmente el
          servicio por mantenimiento, seguridad o causas de fuerza mayor.
        </p>
      </LegalSection>

      <LegalSection title="10. Responsabilidad">
        <p>
          En la medida permitida por la ley, no respondemos de daños indirectos, pérdida de
          beneficios o pérdida de datos derivados del uso de herramientas de optimización. Antes
          de aplicar cambios, haz una copia de seguridad de tus datos importantes. Esta limitación
          no se aplica a dolo o negligencia grave, ni reduce los derechos que la normativa de
          consumo te reconoce.
        </p>
      </LegalSection>

      <LegalSection title="11. Suspensión y terminación">
        <p>
          Podemos suspender o cancelar tu cuenta si incumples estos Términos, si detectamos
          fraude, abuso o un uso que ponga en riesgo el servicio o a otros usuarios. Puedes
          cerrar tu cuenta en cualquier momento solicitándolo en {legalConfig.email}; se aplicarán
          los plazos de conservación legal indicados en la Política de privacidad.
        </p>
      </LegalSection>

      <LegalSection title="12. Legislación y jurisdicción">
        <p>
          Estos Términos se rigen por la ley española. Si actúas como consumidor, podrás acudir a
          los juzgados y tribunales de tu domicilio y a las autoridades de consumo competentes.
          Si actúas como empresa o profesional, las partes se someten a los juzgados y tribunales
          del domicilio del titular indicado en el Aviso legal.
        </p>
      </LegalSection>

      <LegalSection title="13. Contacto">
        <p>
          Para cualquier duda sobre estos Términos, escribe a{" "}
          <a className="text-[var(--color-info)] hover:underline" href={`mailto:${legalConfig.email}`}>
            {legalConfig.email}
          </a>{" "}
          o abre un{" "}
          <Link className="text-[var(--color-info)] hover:underline" href="/support">
            ticket de soporte
          </Link>
          .
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
