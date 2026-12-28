# Despliegue reproducible y operación segura

## 1. Qué vive en GitHub y qué vive en el servidor

| GitHub | Servidor privado |
|---|---|
| `src/`, `server.js`, `website.js`, `public/`, `templates/` | Datos SQLite de clientes, citas, galería, configuración y CRM |
| `package.json`, `package-lock.json`, Dockerfile, Vite, TypeScript | PIN Staff, clave de sesión, SMTP, claves n8n y feed |
| Migraciones de arranque, pruebas, ejemplos y herramientas de backup | Webhook de avisos y clave privada, backups y copias de imagen |
| Historial de commits y rama revisada | Dominio, proxy y montaje persistente configurados en EasyPanel |

La imagen y el código se reconstruyen desde GitHub, pero **los datos y secretos no se reconstruyen desde GitHub**: se mantienen y restauran desde el almacenamiento privado del salón. No copiar datos reales a un ensayo salvo autorización expresa. Los workflows externos de n8n son una dependencia independiente; esta app no los crea ni los activa.

En una actualización de la misma instalación, conserva el `DB_PATH` existente y haz una copia verificada antes de arrancar la nueva versión. El arranque actualiza los textos públicos de la marca y retira el contacto anterior, sin cambiar teléfonos de reservas, clientes o facturas. Sin `DB_PATH` explícito se respeta el archivo histórico del volumen antes de crear una base.

## 2. Servicio nuevo, sin datos anteriores

1. Crear una aplicación de EasyPanel con fuente GitHub `manuelalcalavilchez/bj-beauty-web`, ruta `/`, rama aprobada (habitualmente `main`) y **autodeploy desactivado** hasta que haya una política de release acordada.
2. Build Dockerfile `Dockerfile`. Verificar que la revisión construida coincide con el SHA aprobado.
3. Definir entorno a partir de `.env.easypanel.example`, completando sólo en EasyPanel las claves necesarias. No pasar secretos al frontend, Git, argumentos de build ni logs.
4. Crear un volumen persistente independiente para la app, montado en **`/data`**, UID/GID 1000, directorio 0700. `DB_PATH=/data/bettynails.sqlite`. Dockerfile declara `VOLUME /data`, pero un volumen anónimo no sustituye un volumen gestionado y persistente entre despliegues.
5. Una réplica, estrategia stop-first (zeroDowntime=false). SQLite y el bloqueo de reservas viven en un único proceso; dos réplicas escritoras sobre la misma base no son seguras.
6. Puerto interno 38275, protocolo HTTP; no publicar un puerto de host. Configurar el dominio/SSL/middlewares existentes sólo tras probar el servicio. No cambiar la configuración de Cloudflare para solucionar el despliegue.
7. Deploy y verificar por consola del contenedor: UID 1000, versión Node 22, `DB_PATH`, permisos, `/api/health`. La app inicializa su esquema y crea tres servicios de ejemplo de 60 min y 20 € en una base realmente nueva. Verificar los datos del salón desde Staff; nunca asumir datos de contacto o tarifas definitivas.

```bash
node -e 'fetch("http://127.0.0.1:"+process.env.PORT+"/api/health").then(async r=>{console.log(r.status,(await r.json()).status);if(!r.ok)process.exit(1)})'
node scripts/sqlite-backup.cjs inspect "$DB_PATH"
```

La imagen declara HEALTHCHECK que consulta SQL y HTTP localmente. El resultado saludable confirma que la aplicación ha inicializado su base; no demuestra que SMTP o WhatsApp funcionen.

## 3. Instalación existente: no inicializar por accidente

El código tiene migraciones idempotentes para las tablas y columnas históricas (incluidas privacidad, aprobación y estados de avisos). Si los tres servicios activos coinciden exactamente con los valores demo antiguos (1/10, 2/20, 3/30), la migración establece 60 min/20 € y la jornada partida 09–13, 17–20 conservando los días deshabilitados. No sustituye una configuración posterior del Staff que no coincida con ese catálogo demo. Antes de desplegar, revisar si procede esa migración.

1. Identificar servicio, revisión declarada, **imagen realmente en ejecución** (ID/digest), ruta de DB efectiva, montaje persistente y permisos. Una rama o un tag mutable no demuestran que la imagen coincida con el código activo.
2. Registrar dominio, puerto, middleware y estado autodeploy. Verificar si existen cambios de runtime no versionados. En caso de divergencia, recuperar/parificar código y contrato, no sobrescribir la aplicación a ciegas.
3. Comprobar el backup online con la herramienta anterior y almacenar la imagen previa de forma restaurable en el propio servidor (o preservar el servicio anterior). Conservar configuración privada por medios autorizados; no imprimirla ni copiarla a Git.
4. Probar exactamente el commit candidato en servicio **sin dominio, puertos publicados, base real ni credenciales de producción**. Configurar HOST=127.0.0.1, DB privada de ensayo, SMTP/vía webhook deshabilitados. El fichero operativo `booking-notifications.json` no debe existir en ese ensayo.
5. Hacer pruebas sintéticas en entorno aislado únicamente. En producción, validar lectura, estado y conteos: no crear citas ni enviar notificaciones reales para probar un despliegue.
6. Para el corte definitivo, parar nuevas escrituras web + Staff + n8n, esperar operaciones en curso, realizar backup final verificado y detener el escritor anterior antes de arrancar otro sobre el mismo volumen. Atención: algunos GET autorizados de la app (p. ej. CRM) llevan sincronización, por lo que bloquear sólo POST/PUT no es congelación completa.
7. Desplegar revisión exacta y comprobar salud, esquema/conteos, configuración y agenda. Reactivar integraciones sólo si el servicio nuevo está listo. No habilitar autodeploy accidentalmente.

**No desplegar si el rollback no está comprobado.** Si EasyPanel sólo ofrece reconstruir una referencia Git o descargar una imagen, eso no garantiza volver a un runtime que divergía de Git.

### Estrategia alternativa blue/green

Mantener intacta la aplicación vieja y su imagen, probar la nueva aislada con almacenamiento propio. Congelar todas las entradas antes de copiar la base final; comprobar que no hubo commits entre snapshot y corte. Al pasar al servicio verde, cambiar únicamente el destino del dominio preexistente, preservando hostname, ID, tipo, puerto, SSL y middlewares. Comprobar también las rutas internas usadas por n8n; no asumir que usan siempre el dominio público. Nunca conectar dos escritores al mismo SQLite. No trasladar secretos a otro entorno sin autorización explícita y mecanismo privado en el servidor.

## 4. Backup SQLite consistente

No copiar simplemente el fichero principal mientras se escribe, porque SQLite puede estar usando WAL. El script usa SQLite en modo lectura y `VACUUM INTO`, luego contrasta `quick_check`, hash de esquema, conteos y cambios concurrentes mediante `data_version`. No muestra filas ni nombres de clientes.

Dentro del contenedor, como usuario autorizado y con destino privado existente, por ejemplo:

```bash
mkdir -p /data/.bj-backups
chmod 700 /data/.bj-backups
node scripts/sqlite-backup.cjs backup "$DB_PATH" "/data/.bj-backups/bj-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
```

La herramienta no sobrescribe destinos; genera archivo 0600 y SHA256. Un resultado `stable:false` (exit 2) es una instantánea coherente, pero detectó cambios o discrepancias y **no es evidencia suficiente para el corte**. Volver a efectuar la copia cuando las escrituras estén congeladas. Error de verificación exit 1: no usar el archivo sin revisar. Las copias incluyen datos sensibles: retención, cifrado, acceso y almacenamiento independiente deben ser autorizados; no subirlas a GitHub ni compartirlas en chats.

## 5. Rollback

**Antes:** comprobar en el host autorizado que el ID de la imagen vieja se conserva, crear un tag inmutable de rescate y exportar esa imagen mediante Docker a almacenamiento privado, verificar SHA256 e ID y comprobar restauración en un ensayo sin dominio ni datos reales. Si no se dispone de host o de mecanismo de restauración demostrado, conservar la app vieja sin reconstruir y aplazar el corte. No confiar en `latest` ni en reconstruir una rama anterior si el binario difería.

**Si falla el nuevo:** congelar de nuevo entradas, detener escritor nuevo y restaurar destino al servicio viejo o iniciar su imagen exacta, según el plan probado. Antes de restaurar SQLite comprobar si hubo reservas, cancelaciones o cambios desde el corte. No sobrescribir una base con nuevas escrituras usando una copia anterior: conservar registros y conciliar primero. Si se demuestra cero escrituras nuevas y hay que restaurar, hacerlo con proceso detenido, conservar la base fallida por separado, restaurar la copia verificada con UID/GID 1000 y permisos 0600, y comprobar `quick_check` y conteos. Reactivar web/n8n sólo tras salud y validación.

## 6. Checklist de release

- [ ] Código y recursos completos en GitHub, SHA exacto y CI Node 22 verde.
- [ ] `npm ci`, lint, tests e imagen reconstruidos desde código/lockfile.
- [ ] Ruta, volumen persistente, usuario y permisos revisados sin secretos en logs.
- [ ] Backup SQLite consistente, SHA256 y prueba de restauración/imagen antigua recuperable.
- [ ] Prueba privada sin notificaciones ni reserva real; dominio/puertos ausentes.
- [ ] Autodeploy, réplica única, ventana de corte y rollback coordinados.
- [ ] Health y conteos post-corte; servicios y horario correctos; integraciones reactivadas.
- [ ] Guardar SHA desplegado, fecha, checks y responsable; no publicar datos privados.
