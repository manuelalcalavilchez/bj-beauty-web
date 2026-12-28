# Integración de reservas y avisos

El backend expone una API para los workflows n8n ya existentes. El servicio web se puede desplegar sin n8n; la reserva web y la agenda siguen disponibles. n8n y Evolution/WhatsApp son servicios externos a esta imagen; sus propios workflows y credenciales deben gestionarse/versionarse por separado (exportación sanitizada, sin valores de credenciales). No activar flujos por importación automática.

## API

- `GET /api/integrations/n8n/health`: autenticación `X-API-Key`, distinta del PIN Staff.
- `GET /api/integrations/n8n/catalog`: servicios, duración, precio, `approvalRequired` y `requiresApproval`, especialistas y configuración del salón.
- `GET /api/integrations/n8n/availability?date=YYYY-MM-DD&serviceIds=...`: huecos disponibles, teniendo en cuenta horario, pausa, bloqueos y especialistas.
- `POST /api/integrations/n8n/appointments`: crea cita con fecha, hora, servicio y cliente. Usa precios/duración del catálogo y bloqueo de concurrencia; llamadas repetidas a mismo cliente, servicio y hueco son idempotentes.
- Consultas de citas por ID, localizador o teléfono requieren filtro de titularidad. El agente puede cancelar/completar según validaciones del backend; **no puede confirmar una cita pendiente** (respuesta 403). La gerente la confirma en Staff.
- `GET /api/public/availability` y `POST /api/booking-request`: web pública comparte disponibilidad y reglas de aprobación.

Configurar una clave exclusiva en entorno `N8N_API_KEY`; proporcionar al workflow una credencial HTTP Header Auth `X-API-Key` con ese valor desde el gestor de credenciales autorizado. NO incorporar valor en el JSON del workflow, código del cliente, repositorio o logs. `CONTENT_FEED_API_KEY` es independiente para el feed.

Los servicios con `approvalRequired=null` heredan categoría: diseño personalizado requiere aprobación; otros, confirmación directa. Staff puede ajustar el requisito. Una cita pendiente ocupa hueco; una vez confirmada desde Staff no se envía doble aviso por reintento.

## Avisos de gerente

La aplicación usa el webhook existente, con petición POST JSON `{ "text": "..." }` y cabecera `X-BJ-Booking-Key`. La aceptación de WhatsApp se confirma sólo si respuesta HTTP exitosa lleva ID de mensaje (formatos admitidos: `key.id`, `id`, `message.key.id`). Un error de aviso no revierte la cita; Staff muestra advertencia. Los campos SQLite `noticePending` y `noticeConfirmed` registran estado para no duplicar avisos.

Configurar de una de estas maneras (ambas exclusivamente servidor):

1. Entorno `BJ_BOOKING_WEBHOOK_URL` y `BJ_BOOKING_WEBHOOK_KEY_FILE` apuntando a un archivo privado 0600 en el volumen persistente; no poner clave en Git o parámetros públicos.
2. Copiar el esquema `config/booking-notifications.example.json` a **`/data/booking-notifications.json`** y completar URL/clave en el servidor. Permisos 0600, directorio 0700. Este archivo se lee si no hay valores de entorno.

No crear ese fichero operativo en ensayo. El entorno de ensayo debe carecer de SMTP y de URL/key-file de webhook. Pruebas automáticas usan HTTP loopback con clave ficticia, no contactan a WhatsApp.

## SMTP

Variables privadas: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SALON_NOTIFICATION_EMAIL`. El envío se habilita sólo con usuario y contraseña. Plantillas versionadas en `templates/`. Una reserva se mantiene guardada aunque la entrega no esté confirmada. Antes de activar correos en un nuevo entorno, comprobar credenciales y destinatarios autorizados sin hacer pruebas con clientes reales.

## Corte

Antes de reubicar la API, inventariar los workflows activos que llaman estas rutas, sus URL de destino y las ejecuciones en curso. Congelar sólo el tráfico correspondiente a Bettynails, sin desactivar automatizaciones de otros proyectos. Reanudar después de verificar la salud y credenciales de la app. Prevenir bucles/dobles respuestas en WhatsApp y no reenviar mensajes históricos de prueba.
