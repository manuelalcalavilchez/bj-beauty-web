# Lectores automáticos de Bettynails

La portada pública del sitio sirve HTML inicial semántico para todos los usuarios, también sin JavaScript. Express obtiene la información editorial y el catálogo activo de las mismas tablas que alimentan las API públicas. El cliente React y las rutas de reservas, Staff, autenticación e integraciones conservan su funcionamiento existente. El HTML se vuelve a crear en cada petición para recoger modificaciones editoriales sin recompilar. No contiene reservas, datos privados de clientes, ni configuración operativa.

El dominio canónico es https://bettynails.es/ (puede ajustarse con PUBLIC_SITE_ORIGIN HTTPS si se reutiliza el producto). /robots.txt informa del sitemap /sitemap.xml. El resto de las vistas de la app y las previsualizaciones utilizan X-Robots-Tag noindex, follow.

Pruebas: npm run build; npm test. En una instancia aislada confirmar con GET / que aparezcan los servicios y el contenido publicado sin ejecutar JS; comparar con el cliente usando distintos User-Agent. Verificar MIME de robots/sitemap y probar las rutas de Staff, API y reserva sin enviar solicitudes. No realizar reservas reales ni cambiar el volumen productivo en la verificación.
