# Bettynails · Web y reservas

Aplicación de estética y bienestar: diseño y laminado de cejas, manicura y pedicura. Incluye web pública, reservas, Cabina Staff, agenda, clientes, galería, bonos, ofertas y API para el agente n8n.

Este repositorio es la fuente de verdad del código desplegable: React/Vite, Express, SQLite, plantillas de correo, recursos públicos, Dockerfile, lockfile, migraciones y pruebas. El estado operativo (citas, clientes, galería cargada y configuración del salón) y las credenciales se guardan en el servidor, no en GitHub.

## Personalizar la web en Staff

1. En **Apariencia**, prueba Clásica, Moderna, Alternativa, Natural o Editorial. La vista previa se abre sin publicar cambios. Las reservas enviadas desde la web de vista previa se tramitan en el mismo sistema.
2. Pulsa **Publicar estilo**. Se guarda únicamente `web_theme` en SQLite. El estilo se aplica a la web pública y a la reserva en las siguientes cargas. Puedes volver a Clásica en cualquier momento.
3. En **Configuración** puedes cambiar el emblema y los iconos de los servicios. El teléfono directo y el WhatsApp del agente son independientes y opcionales. En una instalación nueva ambos están vacíos. Revisa también los datos legales.
4. En **Contenidos** edita los textos y los enlaces sociales. Las imágenes de portada son ilustrativas. La galería solo muestra fotografías publicadas desde Staff.

Para una clienta distinta, usa un volumen vacío e integraciones propias. No reutilices la base de clientes de otro salón. El enlace de Autopilot solo aparece si `AUTOPILOT_STAFF_URL` contiene la dirección HTTPS del espacio correspondiente. Comprueba el remitente SMTP, el buzón de avisos y los destinos externos de n8n antes de activar envíos.

## Desarrollo reproducible

Requisitos: Node.js 22, npm y, opcionalmente, Docker.

```bash
cp .env.example .env
npm ci --legacy-peer-deps
npm run lint
npm test
npm run build
npm start
```

Por defecto con la plantilla local, abrir `http://127.0.0.1:38275`. Para probar Staff, definir un PIN y secreto de sesión **de ensayo**, distintos de producción. Los tests crean bases SQLite temporales y un webhook local ficticio, sin SMTP ni avisos reales.

No apuntar `DB_PATH` de desarrollo a una base real. La plantilla usa `./data/bettynails.sqlite`; si una instalación anterior conserva otro archivo, mantener explícitamente su ruta o migrar una copia verificada. Nunca crear una base vacía por error.

## Despliegue

- [Guía reproducible EasyPanel, persistencia, backup y rollback](docs/DEPLOY-EASYPANEL.md).
- [Contrato de n8n y avisos](docs/N8N-INTEGRATION.md).
- `.env.easypanel.example`: ejemplo sin secretos del entorno del servicio.
- `config/booking-notifications.example.json`: ejemplo del fichero privado opcional, con valores vacíos.
- `scripts/sqlite-backup.cjs`: auditoría de esquema/conteos y backup online verificable.

El Dockerfile construye el frontend desde el código, instala dependencias mediante `npm ci`, ejecuta el backend bajo Node 22 con usuario sin privilegios UID/GID 1000 y escucha en 38275. Para una instalación nueva, la plantilla define `/data/bettynails.sqlite`. La imagen conserva el nombre histórico del archivo cuando no se especifica otra ruta en el entorno.

No publicar credenciales, bases SQLite, archivos WAL/SHM, backups, contenido privado de clientes ni configuración de avisos. Desplegar desde un commit GitHub verificado y conservar una imagen anterior realmente restaurable.
