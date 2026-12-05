# GP APP · dos distribuciones, un código común

## GP APP Mercados · web pública

`npm ci` y `npm run build:web` generan `dist/web`. Vercel utiliza `vercel.json` para publicar esa salida, conservando las API públicas de mercado del repositorio. La configuración de rama/dominio sigue siendo la del proyecto de Vercel. No publicar el `index.html` raíz directamente: es la fuente compartida de desarrollo y contiene ambos ámbitos.

`npm run package:web` genera además `web-release`: proyecto público autocontenido, con HTML, recursos, API y servidor, listo para desplegar por separado en Vercel. No necesita la fuente privada ni el compilador. No mantengas cambios manuales en las salidas generadas: corrige las fuentes compartidas y vuelve a generar.

La web incluye Mercados, Valoración relativa y absoluta, Macro Dashboard, Análisis Individual y carteras ad hoc con Yahoo. El compilador elimina físicamente los controles de clientes, BBDD, scoring privado y guardado en origen; solo incorpora declaraciones alcanzables desde los controles y módulos públicos y falla si alcanza los cargadores privados principales. El único selector de fichero es el catálogo público de activos. `.vercelignore` excluye los documentos de datos y la distribución privada.

En Mercados, «Asignación de Activos» utiliza los 13 tickers representativos habituales de clases de activo y se consulta con «Cargar Mercados», sin necesitar un Excel. Sus gráficos, matriz y mapa de calor conservan este universo. Los indicadores y los activos de un Excel tienen almacenes de precios separados: importar o filtrar un archivo no sustituye los tickers de clases de activo.

En «Activos en cartera», al final de Mercados, pulsa «Subir Excel» para abrir el selector de archivos. Admite Categorizacion_carteras.xlsx y el catálogo exportado. Lee únicamente «Categorización» (ISIN, nombre, tipo y categoría) y «Yahoo tickers» o «Yahoo finance» (ISIN, ticker). Las hojas auxiliares conocidas Renta fija, Limites RV, Fondos Santalucia y Criterios de clasificación se omiten. Al seleccionar el archivo se consultan los precios y se actualizan la tabla y gráfica de esa sección. Se unen por ISIN, nunca por orden de fila. Un ticker compartido por varios ISIN se representa una sola vez; si hay categorías contradictorias se identifica como «Categorías múltiples». Los activos sin ticker, sin coincidencia en categorías o sin precios válidos no aparecen. Los filtros de tipo y categoría se aplican únicamente a los activos de este panel. Se pueden seleccionar varios activos en la gráfica; inicialmente se muestran hasta ocho. Las incidencias identifican las series no disponibles. La fecha opcional se aplica también a esta tabla.

Para obtener el catálogo reducido, carga Categorización en GP APP y pulsa «Exportar catálogo de mercados» en BBDD compartidas. Se crea un libro nuevo de dos hojas con solo ISIN, nombres, categorías y tickers, sin cantidades, pesos, cuentas, clientes ni otras hojas del origen. No se filtra por posiciones de un cliente. La web rechaza libros con hojas adicionales no admitidas; no sube ningún Excel al servidor. Las consultas de precios transmiten únicamente ticker y fechas.

Análisis Individual recupera los cálculos Yahoo y la comparación de activos. Análisis Cartera permite crear, duplicar y comparar hasta 20 carteras ad hoc, con pesos explícitos que deben sumar 100 %, fechas, moneda base, benchmark opcional, rebalanceo y costes. Reutiliza FinanceCore, PortfolioCompareCore y MultiAssetCompare. Convierte precios a la moneda base con cambios anteriores disponibles, sin utilizar tipos futuros ni mayores de siete días; preserva la unidad GBp/GBX. Si falla una posición o un cambio, el cálculo se detiene sin eliminar posiciones ni renormalizarlas. La normalización de pesos requiere pulsar su botón. «Analizar cartera» abre el análisis individual de la serie calculada. Los resultados se invalidan al modificar los parámetros.

En «Descarga de datos», introduce tickers públicos o utiliza los activos con precios del catálogo, fechas y frecuencia. «Consultar y visualizar» muestra un gráfico y una tabla; «Descargar Excel» exporta todas las observaciones en prices, sus Metadatos y Notas, incluyendo incidencias y divisa. Hay frecuencia diaria, semanal (lunes a domingo), mensual, trimestral y anual. Se usa el último cierre observado de cada periodo, con su fecha real; no se promedian precios ni se inventan cierres. Se descarga el histórico diario y se cambia la frecuencia de vista/exportación sin repetir consultas. La fecha final es exclusiva según Yahoo. No pegues cuentas, nombres de clientes, importes ni asignaciones. Los proveedores reciben las consultas de tickers y las fechas. La rama `codex/gp-app-mercados` permite revisar esta versión desde Vercel.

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
