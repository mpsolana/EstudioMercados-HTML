# GP APP · dos distribuciones, un código común

## GP APP Mercados · web pública

`npm ci` y `npm run build:web` generan `dist/web`. Vercel utiliza `vercel.json` para publicar esa salida, conservando las API públicas de mercado del repositorio. La configuración de rama/dominio sigue siendo la del proyecto de Vercel. No publicar el `index.html` raíz directamente: es la fuente compartida de desarrollo y contiene ambos ámbitos.

`npm run package:web` genera además `web-release`: proyecto público autocontenido, con HTML, recursos, API y servidor, listo para desplegar por separado en Vercel. No necesita la fuente privada ni el compilador. No mantengas cambios manuales en las salidas generadas: corrige las fuentes compartidas y vuelve a generar.

La web incluye Mercados, Valoración relativa y absoluta y Macro Dashboard. El compilador elimina físicamente las secciones privadas y solo incluye las declaraciones alcanzables desde los controles y módulos públicos; falla si alcanza los cargadores privados principales. No incorpora Panel de control, clientes, cartera, categorización, guardado en origen ni selectores de ficheros. `.vercelignore` excluye los documentos de datos y la distribución local.

En «Descargar históricos para GP APP Local», introduce exclusivamente tickers públicos y fechas. La descarga genera un JSON `gp-public-prices` v1 con ticker, nombre público, moneda, tipo de precio, fechas y precios. No hay importación de carteras en esta web. No pegues cuentas, nombres de clientes, importes ni asignaciones. Los proveedores reciben las consultas de tickers y las fechas; la web no permite inferir confidencialidad de esas búsquedas.

## GP APP Local · clientes y análisis privados

`npm run build:local` genera `local-release` (y `local.html` para pruebas). Comparte la carpeta completa comprimida por el canal corporativo habitual. Cada usuario debe extraerla completa a una ubicación estable, abrir `local.html` y vincular sus carpetas corporativas. Los Excel no forman parte del programa ni del ZIP.

La versión local incluye Panel de control, Análisis Individual, Análisis Cartera, GDC/GICI, optimizador, sensibilidad, informes y ayuda. Excluye las secciones web de mercados, valoración online y macro, los clientes de sus API y las consultas OpenFIGI. La correspondencia de tickers sigue siendo un identificador local editable. Los cálculos comunes conservan su implementación compartida.

Importa el JSON de precios en «Históricos públicos importados». Se comprueban formato, versión, divisa, fechas, orden y precios positivos antes de sustituir los históricos activos. Un error conserva los datos anteriores. El programa solo obtiene precios de ese archivo; si falta un ticker o no tiene dos datos en el periodo elegido, lo indica sin intentar conexión. Incluye también VIX, petróleo, tipos y pares de divisas si los análisis o conversiones los necesitan. Los cálculos anteriores no se recalculan automáticamente: vuelve a ejecutar los afectados. El Maestro Excel y sus históricos siguen funcionando por su vía habitual.

El JSON indica si los precios son ajustados o cierres sin ajustar y sus fechas efectivas. No garantiza cobertura total del periodo pedido ni equivalencia entre ticker y clase ISIN. La fecha final de la consulta Yahoo es exclusiva.

## Acceso de escritorio GP APP

Después de extraer la carpeta, ejecuta «Crear acceso GP APP.vbs». Crea un acceso «GP APP» en el escritorio del usuario con el mismo logo de la web. Resuelve la ruta de esa copia, por lo que funciona en carpetas distintas en cada equipo. No necesita instalar un ejecutable ni solicita privilegios de administrador. Si la empresa bloquea scripts, no eludas la restricción: crea manualmente un acceso a `local.html` y selecciona `assets/gp-app.ico` como icono. Si mueves la carpeta después, vuelve a crear el acceso.

## Actualización y límites

Web: publicar una nueva versión en Vercel actualiza el enlace habitual. Local: sustituir el paquete de programa conservando los Excel fuera de él; volver a abrir y vincular cuando corresponda. No hay actualización de código por Internet desde la versión privada.

La edición local mantiene CSP sin conexiones y bloqueos adicionales en JavaScript; no es una máquina aislada ni una garantía de riesgo cero. Windows, extensiones, permisos de documentos y OneDrive siguen fuera de ese bloqueo. OneDrive continúa sincronizando las escrituras corporativas. No se han instalado servicios, cambiado políticas de Windows ni habilitado API en la versión privada.

Las dos salidas son independientes durante el uso; los componentes y cálculos comunes se mantienen una sola vez en este repositorio. `index.html`, `assets` y `scripts` son fuentes de desarrollo, no un tercer paquete para usuarios.
