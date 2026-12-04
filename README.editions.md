# GP APP · dos distribuciones, un código común

## GP APP Mercados · web pública

`npm ci` y `npm run build:web` generan `dist/web`. Vercel utiliza `vercel.json` para publicar esa salida, conservando las API públicas de mercado del repositorio. La configuración de rama/dominio sigue siendo la del proyecto de Vercel. No publicar el `index.html` raíz directamente: es la fuente compartida de desarrollo y contiene ambos ámbitos.

`npm run package:web` genera además `web-release`: proyecto público autocontenido, con HTML, recursos, API y servidor, listo para desplegar por separado en Vercel. No necesita la fuente privada ni el compilador. No mantengas cambios manuales en las salidas generadas: corrige las fuentes compartidas y vuelve a generar.

La web incluye Mercados, Valoración relativa y absoluta y Macro Dashboard. El compilador elimina físicamente las secciones privadas y solo incluye las declaraciones alcanzables desde los controles y módulos públicos; falla si alcanza los cargadores privados principales. No incorpora Panel de control, clientes, cartera, categorización, guardado en origen ni selectores de ficheros. `.vercelignore` excluye los documentos de datos y la distribución local.

En «Descargar históricos públicos», introduce exclusivamente tickers públicos y fechas. La descarga genera un JSON `gp-public-prices` v1 con ticker, nombre público, moneda, tipo de precio, fechas y precios. No hay importación de carteras en esta web. No pegues cuentas, nombres de clientes, importes ni asignaciones. Los proveedores reciben las consultas de tickers y las fechas. La rama `codex/gp-app-mercados` permite revisar esta versión desde Vercel.

## GP APP Local · clientes y análisis privados

`npm run build:local` genera `local-release` (y `local.html` para pruebas). Comparte la carpeta completa comprimida por el canal corporativo habitual. Cada usuario debe extraerla completa a una ubicación estable, abrir `local.html` y vincular sus carpetas corporativas. Los Excel no forman parte del programa ni del ZIP.

GP APP incluye Panel de control, Análisis Individual, Análisis Cartera, GDC/GICI, optimizador, sensibilidad, informes y ayuda. Trabaja exclusivamente con Excel. No contiene el importador JSON de precios ni el banner «Históricos públicos importados». Se mantienen las hojas existentes de tickers en los Excel de categorización, pero no se piden como datos pendientes ni se muestran controles de consulta Yahoo.

En Análisis Individual, selecciona un activo de los históricos del Maestro cargado. Puedes filtrar por nombre o ISIN. Al seleccionar un activo, las fechas se rellenan con su histórico disponible; el cálculo respeta el intervalo elegido y detecta su frecuencia. Se conservan General, Drawdowns, Rolling, Estacionalidad y Forecast. Se retiran VIX, petróleo, tipos, correlaciones y las comparaciones de activos basadas en descargas externas. Las comparativas de carteras y las correlaciones calculadas entre componentes de un Excel siguen disponibles.

En Carga de datos se reconocen también los archivos «Fondos de terceros…», validando las cabeceras ISIN, Nombre y categoría de su hoja Fondos. Se reutiliza el importador de fondos aprobados y se muestran como cargados en ambos paneles. No se clasifica un archivo solo por su nombre. Los tipos de cambio requeridos se completan en el panel; no se descargan cotizaciones.

## Acceso de escritorio GP APP

Después de extraer la carpeta, ejecuta «Crear acceso GP APP.vbs». Crea un acceso «GP APP» en el escritorio del usuario con el logo de la web en una base de esquinas redondeadas. Resuelve la ruta de esa copia, por lo que funciona en carpetas distintas en cada equipo. No necesita instalar un ejecutable ni solicita privilegios de administrador. Si la empresa bloquea scripts, no eludas la restricción: crea manualmente un acceso a `local.html` y selecciona `assets/gp-app-rounded.ico` como icono. Si mueves la carpeta después, vuelve a crear el acceso.

## Actualización y límites

Web: publicar una nueva versión en Vercel actualiza el enlace habitual. Local: sustituir el paquete de programa conservando los Excel fuera de él; volver a abrir y vincular cuando corresponda. No hay actualización de código por Internet desde la versión privada.

La edición local mantiene CSP sin conexiones y bloqueos adicionales en JavaScript; no es una máquina aislada ni una garantía de riesgo cero. Windows, extensiones, permisos de documentos y OneDrive siguen fuera de ese bloqueo. OneDrive continúa sincronizando las escrituras corporativas. No se han instalado servicios, cambiado políticas de Windows ni habilitado API en la versión privada.

Las dos salidas son independientes durante el uso; los componentes y cálculos comunes se mantienen una sola vez en este repositorio. `index.html`, `assets` y `scripts` son fuentes de desarrollo, no un tercer paquete para usuarios.
