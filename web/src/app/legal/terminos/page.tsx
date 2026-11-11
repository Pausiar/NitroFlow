import type { Metadata } from "next";
import { LegalDocument, LegalLink, LegalList, LegalSection } from "@/components/LegalDocument";
import { legalConfig } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Términos de uso — NitroFlow",
  description:
    "Condiciones de uso gratuito de NitroFlow, cancelación, derecho de desistimiento sobre compras anteriores y licencia de uso."
};

export default function TerminosPage() {
  return (
    <LegalDocument
      title="Términos de uso"
      description="Condiciones que regulan el uso del sitio web, de la cuenta y de la aplicación NitroFlow, que se ofrece de forma gratuita y sin suscripciones de pago."
    >
      <LegalSection title="1. Aceptación y capacidad">
        <p>
          Al crear una cuenta o utilizar NitroFlow aceptas estos Términos, el{" "}
          <LegalLink href="/legal/aviso-legal">
            Aviso legal
          </LegalLink>{" "}
          y la{" "}
          <LegalLink href="/legal/privacidad">
            Política de privacidad
          </LegalLink>
          . Si no estás de acuerdo, no utilices el servicio.
        </p>
        <p>
          Debes ser mayor de 18 años para usar NitroFlow. Entre 14 y 18 años necesitas la
          autorización de tu padre, madre o tutor legal.
        </p>
      </LegalSection>

      <LegalSection title="2. Descripción del servicio">
        <p>
          NitroFlow es una aplicación de escritorio para Windows 10/11 que ofrece limpieza de
          archivos temporales, gestión de procesos y servicios, optimización del registro,
          gestión de programas de inicio, perfiles de rendimiento y un asistente de IA. El sitio
          web permite crear una cuenta, obtener el token de licencia y abrir tickets de soporte.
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

      <LegalSection title="4. Gratuidad y facturación">
        <p>
          NitroFlow es gratuito. No se vende ningún plan ni suscripción y no se realiza ningún
          cargo por usar el sitio web o la aplicación de escritorio.
        </p>
        <p>
          No hay renovaciones automáticas ni cobros periódicos. Si contrataste una suscripción de
          pago en el pasado, puedes cancelar su renovación conforme a la sección 5.
        </p>
        <p>
          En las compras anteriores los precios se mostraron en dólares estadounidenses y los
          impuestos aplicables se calculaban antes de confirmar el pago; tu entidad bancaria pudo
          aplicar comisiones de cambio de divisa. Los datos de facturación de esas compras se
          conservan según los plazos de la Política de privacidad.
        </p>
      </LegalSection>

      <LegalSection title="5. Cancelación">
        <p>
          Al ser NitroFlow gratuito no hay renovaciones que cancelar. Si contrataste una
          suscripción de pago en el pasado, puedes cancelar su renovación en cualquier momento
          abriendo un ticket de soporte desde tu panel o escribiendo a {legalConfig.email}.
          Tramitaremos la cancelación y te lo confirmaremos por correo. La cancelación detiene las
          renovaciones futuras y mantienes el acceso Pro hasta el final del periodo ya pagado. No
          se realizan reembolsos prorrateados por periodos parciales, salvo que la ley lo exija.
        </p>
      </LegalSection>

      <LegalSection title="6. Derecho de desistimiento">
        <p>
          NitroFlow es gratuito y no se realizan nuevas contrataciones, por lo que este apartado
          se aplica a las compras efectuadas con anterioridad. Si contrataste como consumidor,
          dispones de 14 días naturales desde la contratación para desistir sin justificación. No
          obstante, al contratar el plan Pro solicitaste el acceso inmediato a contenido y
          servicios digitales y aceptaste que el servicio comenzara de inmediato; en consecuencia,
          reconociste que perdías el derecho de desistimiento una vez iniciado el servicio,
          conforme al artículo 103.m del Texto Refundido de la Ley General para la Defensa de los
          Consumidores y Usuarios.
        </p>
        <p>
          Si no accediste al servicio y deseas desistir de una compra anterior, escribe a{" "}
          {legalConfig.email} en el plazo indicado. Te devolveremos el importe por el mismo medio
          de pago utilizado.
        </p>
      </LegalSection>

      <LegalSection title="7. Licencia de uso">
        <p>
          Te concedemos una licencia personal, limitada, no exclusiva, no sublicenciable e
          intransferible para instalar y usar NitroFlow de forma gratuita en los equipos que uses
          habitualmente.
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
          <LegalLink href={`mailto:${legalConfig.email}`}>
            {legalConfig.email}
          </LegalLink>{" "}
          o abre un{" "}
          <LegalLink href="/support">
            ticket de soporte
          </LegalLink>
          .
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
