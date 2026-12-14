# Edición local y BBDD compartidas

Descomprime el paquete completo en tu equipo y abre `local.html` con Chrome, Edge o Brave. Conserva la carpeta `assets` junto al HTML. No publiques esta edición en una web ni incorpores Excel de clientes al repositorio de código.

Para crear el icono del escritorio, ejecuta **Crear acceso GP APP.vbs** después de descomprimir en una ubicación estable. El acceso se llama **GP APP** y utiliza el logo de la web con esquinas redondeadas. Si la empresa bloquea scripts, crea manualmente el acceso a `local.html` y selecciona `assets/gp-app-rounded.ico`; no cambies políticas de seguridad. Si mueves la carpeta, vuelve a crear el acceso.

GP APP trabaja con vuestros Excel. Carga el Maestro con pesos e históricos y selecciona el activo en Análisis Individual. Las fechas iniciales proceden del histórico del activo; puedes acotarlas antes de calcular. No se requiere ningún JSON de cotizaciones ni se muestra un importador de históricos públicos. Se conservan los análisis calculables con el Excel y se retiran las funciones que necesitaban Yahoo.

Si necesitas visualizar el catálogo en GP APP Mercados, carga Categorización y pulsa **Exportar catálogo de mercados** en BBDD compartidas. Descarga un libro nuevo con solo las hojas Categorización y Yahoo tickers y las columnas de ISIN, nombre, tipo, categoría y ticker. No contiene cuentas, clientes, importes, pesos ni otras hojas del Excel original; tampoco se limita a posiciones de un cliente. Cárgalo en la web y pulsa Cargar Mercados. El programa privado sigue sin consultar Yahoo.

## Primera carga

1. Comprueba en OneDrive que tus carpetas corporativas han terminado de sincronizar. Marca las fuentes necesarias como disponibles en el dispositivo si utilizáis archivos solo en línea.
2. En **Carga Datos**, pulsa **Vincular BBDD** y selecciona la carpeta sincronizada `SL_SLAM_DPTO_GDC - General`. En una sola selección se buscan los Excel de `Comités/BBDD`, Control DNI en `Dia Dia GDC & Gestión Pasiva/Dia Dia` y Traspaso Bloomberg en `Cuadro de Mando BI`.
3. Si prefieres conectar fuentes por separado, puedes seleccionar `Comités/BBDD` directamente o usar **Vincular Control DNI** y **Elegir Excel Bloomberg**.
4. Revisa los candidatos. Elige el Maestro que corresponda: puede haber varias plantillas válidas. Confirma que sus históricos están expresados en EUR únicamente si lo has verificado.
5. Pulsa **Cargar selección**. Revisa las fechas de valoración y los tipos de cambio pendientes en **Archivos del panel patrimonial**, dentro de **Carga Datos**. Si falta la fecha del extracto y su nombre no la identifica, se propone hoy. Si el extracto indica fechas distintas, la conciliación queda pendiente.

Al vincular se muestra el progreso y el número de Excel encontrados y reconocidos. Vincular descubre y propone los archivos: los datos se incorporan al análisis después de pulsar **Cargar selección**. Si no se encuentra ningún Excel, se indica qué carpeta seleccionar. Un archivo no disponible en OneDrive se señala con su nombre y no impide revisar los demás; comprueba que esté descargado en el equipo y vuelve a revisar.

Se reconocen las hojas y las columnas, aunque cambie el nombre del archivo. Los tipos compatibles son universo/ranking, fondos aprobados («Fondos de terceros…», con ISIN, Nombre y categoría), Maestro con pesos y precios, estados GDC y GICI, categorización, posiciones, saldos y Control DNI. El Control requiere su formato habitual de columnas y la hoja `Control DNI & TEST`. Los formatos desconocidos y los Excel temporales no se cargan. Posiciones y Saldos aceptan sus cabeceras habituales en inglés y español. Las filas de posiciones con estado «BLOCKED», «Bloqueado» o «Inmovilizado» quedan fuera del panel y del análisis agregado. La búsqueda desde la carpeta general se limita a las rutas indicadas. En las selecciones individuales se revisan los archivos del primer nivel.

## Actualización y navegadores

Pulsa **Actualizar** cuando OneDrive haya terminado de sincronizar. Revisa la selección y pulsa **Cargar selección** para aplicar la nueva copia. Solo se procesan las fuentes cuyo contenido ha cambiado. Los archivos idénticos se omiten, y la lectura completa de cada libro se reutiliza en su importador para evitar descomprimirlo dos veces.

**Cargar solo Control DNI** incorpora exclusivamente el fichero de clientes: no vuelve a calcular universo, Maestro, posiciones o carteras modelo. El diálogo muestra la operación y el archivo en curso, las últimas operaciones y el tiempo transcurrido. Cada fuente tiene su tramo del progreso total; el porcentaje interno de un importador no se confunde con el progreso del lote.

Cuando el navegador permite vincular una carpeta, se solicita permiso de **lectura**. Si esa función está deshabilitada, utiliza la selección manual de carpeta o **Elegir archivos**; tendrás que volver a seleccionarlos para actualizar. No cambies las protecciones de Brave ni las políticas corporativas para activar esta función. Los permisos, selecciones y archivos cargados se mantienen en memoria durante esta sesión.

## Tipos de cambio

El Excel de Categorización puede incluir la hoja **Tipos de cambio** con las columnas **Fecha**, **Divisa**, **Unidades por EUR** y **Fuente**. Introduce una fila por fecha y divisa, con un tipo positivo. Por ejemplo, 1,20 para USD significa que 1 EUR equivale a 1,20 USD. Se utiliza únicamente la fecha de valoración declarada en Saldos. Si falta la cotización de ese día, el saldo queda pendiente de conversión.

También puedes introducir el tipo y su fuente en **Carga Datos → Archivos del panel patrimonial** y pulsar **Guardar tipos de cambio**. Si la hoja falta, se crea al guardar. El programa utiliza el Excel local y conserva las cotizaciones históricas.

## Guardar en el origen

En Categorización, cada sección (clasificación por ISIN, YTM/duración, límites RV, fondos de la casa y tickers Yahoo) tiene un botón **Guardar cambios**. Todos esos botones guardan juntos los cambios pendientes de Categorización y Parametrización en el Excel de categorización que se cargó. El botón **Aplicar ISIN** conserva la edición en pantalla; **Guardar cambios** también recoge los formularios de ISIN editados que aún no hayas aplicado.

La clasificación muestra el catálogo completo, con buscador por ISIN/nombre y **Añadir activo** para altas manuales. Las pantallas de Yahoo y TER identifican los activos presentes en Posiciones. Al guardar Yahoo, YTM/duración o TER se añaden los ISIN nuevos de Posiciones que falten en Categorización; se conservan los activos antiguos y las columnas adicionales. Guardar una sección no aplica borradores de clasificación de otros activos.

En Parametrización, los selectores de efectivo tienen un buscador por nombre o número de cuenta. **Guardar cambios** conserva las correspondencias en la hoja **Correspondencias efectivo** del mismo Excel de categorización; incluye las coincidencias automáticas confirmadas y las asignaciones manuales, con identificadores de cuentas, sin nombres ni saldos. Se recuperan al cargar Categorización: ya no hace falta importar o exportar archivos JSON separados. Las cuentas ya enlazadas también se pueden reasignar.

Parametrización reúne los activos sin clasificación, YTM/duración, TER, ticker Yahoo o exposición de divisa completa en formularios editables. **Guardar activo** y el botón general **Guardar cambios** registran todos los formularios editados y las correspondencias pendientes en una misma escritura del Excel de categorización. La clasificación aparece también en Categorización. Las filas completas dejan de aparecer en pendientes; deja el ticker vacío si no existe una equivalencia válida. El TER se conserva en **Fondos Santalucia** para cualquier fondo/ETF, sea o no de la casa; YTM y duración en **Renta fija**; tickers en **Yahoo tickers**. Si falta alguna hoja, se crea automáticamente sin sustituir el resto del libro.

El resultado del guardado permanece en pantalla con el archivo, las hojas modificadas y el número de celdas verificadas. Si no existen cambios o hay un error, se indica expresamente: cerrar la barra de progreso no significa que se haya escrito el archivo.

GDC/GICI muestran una confirmación persistente junto a **Actualizar archivo de origen**, separada del diagnóstico: **Guardado con éxito** solo tras releer y comprobar los bytes escritos; **Sin cambios** cuando no hubo escritura; o un aviso con la causa del fallo (permisos, origen cambiado, archivo bloqueado, OneDrive no disponible, etc.). Se indican el archivo, la carpeta vinculada cuando está disponible y la hora. Los cambios posteriores al último guardado se señalan como pendientes. Esta comprobación acredita la copia local; el estado remoto de SharePoint depende de OneDrive.

Los TER y puntuaciones que falten en el universo se exportan vacíos, sin convertirse en cero ni bloquear el guardado con `NaN`. Los números inválidos en campos editables siguen impidiendo la escritura. El aviso identifica perfil, categoría, campo y celda Excel cuando procede, explica cómo corregirlo y ofrece **Ir al campo que debes corregir** para los controles de pantalla. Ese botón recupera el perfil afectado antes de enfocar el campo.

Al vincular o cargar un Excel idéntico desde otra carpeta se actualiza también su destino de guardado, aunque se omita el recálculo. Antes de escribir se recupera la entrada actual del archivo en la carpeta vinculada, por si OneDrive la ha sustituido. Los borrados de ISIN se reconocen como celdas vacías y no provocan reescrituras en guardados posteriores sin cambios.

Al guardar se mantienen las unidades originales de las exposiciones EUR/USD/Otros, tanto en fracciones como en puntos porcentuales o celdas con formato %. Cambiar solo la clasificación conserva los datos parciales preexistentes y sus fórmulas. Si editas las exposiciones, completa las tres y haz que sumen 1 o 100; también puedes dejarlas vacías para indicar datos desconocidos.

En GDC/GICI, **Descargar copia Excel mensual** mantiene la descarga existente. **Actualizar archivo de origen** sobrescribe el comité cargado del modo seleccionado, conservando las hojas históricas de precios y las hojas ajenas al comité. Los YTM y duraciones compartidos se guardan en la base de categorización con **Guardar cambios RF en BBDD**; los comités incluyen una copia de esos parámetros. Una actualización incremental del comité conserva los parámetros activos de esa base compartida.

El ajuste de posición en banda se guarda como pesos de cartera en **Asignacion** y como porcentaje en **Resumen**. **Carteras Modelo** conserva los pesos del benchmark. Tras guardar puedes volver a cargar el comité y recuperar la asignación. Los indicadores de GDC/GICI reflejan también las cargas realizadas desde la carga unificada.

**Actualizar archivo de origen** conserva todos los perfiles del modo seleccionado, sus ISIN y repartos actuales y propuestos, pesos por categoría, clasificación, comentarios/views, nombres, métricas RF, clases de score y supuestos. **GDC/GICI Estado** recoge la cartera mensual elegida; **GDC/GICI Edicion** conserva por separado posiciones actuales y propuestas, incluso si una de ellas no es la cartera elegida. **GDC/GICI Parametros** conserva el perfil seleccionado y la fecha del comité. Estas hojas se crean si no existían; los comités anteriores siguen siendo compatibles. El selector duplicado de cartera y la importación «Selección del mes anterior» se han retirado de la vista; usa **Perfil de riesgo** y la carga unificada para recuperar comités.

El guardado directo requiere Chrome o Edge con acceso de escritura habilitado. Al pulsar Guardar, el navegador puede pedir permiso de escritura. Si se importó mediante selección manual, elige el Excel original en el selector: se comprueba que coincida con la copia cargada. No se convierte ni sobrescribe un `.xls` ni un libro firmado digitalmente.

Se verifica el contenido antes de preparar los cambios y de nuevo justo antes de escribir. Si se detectan cambios en el origen, se detiene el guardado: actualiza y concilia los datos. El Excel preparado se vuelve a leer para verificar las celdas cambiadas antes de escribirlo. Se conservan el paquete XLSX, los estilos, las columnas adicionales y las hojas no editadas; las fórmulas ajenas a las celdas editadas se mantienen y Excel recalcula sus cachés al abrir. Si no hay cambios de datos, no se reescribe el archivo.

**Guardado local completado** significa que la copia de OneDrive de este equipo ya está actualizada. OneDrive se encarga después de sincronizarla con SharePoint. Comprueba su estado antes de que otro compañero actualice: la comprobación de versiones locales no constituye un bloqueo distribuido ni puede detectar una modificación que OneDrive todavía no haya descargado. No hay nuevas credenciales, conectores, servidores o envíos desde la aplicación.

El identificador de la última carga y los hashes de cada archivo permiten comparar copias entre compañeros. No garantizan que OneDrive haya terminado ni que varios archivos representen la misma fecha financiera. Cada fuente conserva su fecha y sus controles de conciliación. El análisis no sustituye un cambio de divisa desconocido por 1:1.

Se validan los formatos antes de iniciar la carga. Si falla un importador, se muestra **Carga incompleta**, con el número de archivos aplicados. En ese caso revisa y vuelve a cargar antes de analizar. Las importaciones manuales posteriores también pueden modificar el análisis.

## Alcance de esta entrega

La edición local incluye las bibliotecas en el paquete y bloquea las conexiones de red desde la aplicación mediante CSP y guardas adicionales. Las consultas de mercado, Yahoo, FIGI y actualizaciones web no están disponibles: usa precios importados y tipos de cambio manuales. Los exportadores siguen trabajando localmente. Esto no controla el propio navegador, sus extensiones, el equipo, OneDrive ni las políticas de la empresa.

GitHub/Vercel publica exclusivamente `dist/web`, generado mediante `npm run build:web` según `vercel.json`, con las API públicas. El `index.html` raíz es fuente de desarrollo y no debe publicarse directamente. `local.html` es la entrada privada y no se publica desde Git. Las mejoras de fecha opcional de matrices están en la web; las barras/rangos frente a peers de Comparativa de universo están en la local. No se ha habilitado red en la entrada que lee las BBDD confidenciales. El archivo «Dos versiones GP APP.md» explica el intercambio y la distribución.

No se ha incorporado un recolector ni un puente automático con la web de Mercados. Los cálculos privados dependen de los Excel cargados y de los parámetros introducidos por el gestor.

La aplicación no guarda las nuevas fuentes en localStorage o en una base de datos del navegador. Las ediciones siguen en memoria hasta pulsar Guardar o descargar una copia; el guardado explícito modifica el archivo de origen autorizado. No hay edición simultánea transaccional, publicación de propuestas o un servicio central de versiones oficiales.

## Desarrollo y distribución

En Análisis Cartera → Cartera individual → Diagnóstico → Distribución se muestran las métricas y contribuciones por activo. Las rentabilidades por plazo son medias de las mismas ventanas que la gráfica superior (anualizadas desde un año). La volatilidad es la desviación típica muestral anualizada de retornos simples; el drawdown individual se mide sobre el histórico común. El selector de contribuciones permite elegir el plazo: las aportaciones suman la media de cartera y respetan pesos efectivos, rebalanceos y costes. Los costes se muestran como un componente separado. La contribución a volatilidad se calcula por covarianza con la cartera, y puede ser negativa; utiliza todo el histórico común. La atribución de drawdown mide el P&L de cada componente entre el pico y el mínimo de la peor caída de cartera, no la suma de las caídas máximas individuales. Las nuevas tablas y el gráfico de peso/riesgo se incorporan al informe de cartera.

Las tablas incluyen un mapa de calor por columna: azul para valores positivos y gris para negativos, con intensidad por magnitud; no significa que un resultado sea mejor. El total no altera la escala. **Sharpe anual** usa exceso de retorno periódico frente al tipo libre anual convertido a la frecuencia de los datos y desviación típica muestral. La tasa libre se comparte con los parámetros generales de la cartera y puede editarse desde Distribución. Sharpe no es aditivo y no se calcula con volatilidad nula. El gráfico permite comparar el peso con contribución a volatilidad, retorno del plazo elegido, peor caída o Sharpe individual. Cuando las unidades difieren, se muestran ejes separados con sus unidades y una nota; no se transforma Sharpe en un porcentaje de contribución.

Ejecuta `node scripts/package-local.cjs`. Genera `local-release` con una lista explícita de código, bibliotecas y documentación; no incorpora los Excel de origen. Distribuye esa carpeta completa. `local.html` y `local-release` son artefactos generados y no se versionan.

Las dependencias tienen versiones fijadas, licencias y hashes SHA-256 en `assets/vendor/local/manifest.json`. La construcción comprueba esos hashes. `scripts/vendor-local.cjs` solo se ejecuta para actualizar dependencias públicas, nunca durante el uso ni con documentos de clientes.

Pruebas: `node scripts/check-syntax.cjs`, `node --test --test-concurrency=1 tests/*.test.cjs`, `node tests/shared-data-browser.cjs` y `node tests/shared-source-write-browser.cjs` (requieren Playwright; `CHROME_PATH` permite elegir Chrome o Edge). El último comprueba las escrituras sobre ficheros de prueba en memoria y nunca sobre los Excel corporativos. Brave usa la alternativa manual de lectura; si no ofrece escritura de archivos, conserva la descarga de copias.
## Transferir decisiones del comité a GDC/GICI

En Posiciones agregadas → Informe, «Transferir cambios a GDC/GICI» permite seleccionar los perfiles cargados y revisar qué sustituciones confirmadas se pueden aplicar. Se excluyen fondos desmarcados, decisiones de mantener y clases usadas solo como referencia de datos. Se busca el ISIN real de origen dentro de la propuesta efectiva de cada modelo; si aún no hay propuesta, se parte de sus posiciones actuales. Si el gestor ya ha elegido una propuesta distinta del origen, se conserva su selección.

La transferencia cambia únicamente los ISIN de las propuestas compatibles con las subcategorías del bloque. Conserva posiciones actuales, pesos de cartera, benchmark, bandas y repartos internos. Si el destino ya está presente, agrupa sus pesos. Los casos sin encaje, con destinos contradictorios o con pesos internos incompletos se muestran como no aplicados, con su motivo. Revisar o cancelar no aplica sustituciones. Si los datos cambian después de la revisión, se exige revisarlos de nuevo.

Tras aplicar, el programa abre GDC/GICI. Guarda cada tipo afectado mediante «Actualizar archivo de origen»; no se escribe un Excel por el mero hecho de transferir. El guardado habitual incluye posiciones y propuestas en Estado/Edicion y un registro en «GDC Transferencias» o «GICI Transferencias» con fecha, archivo agregado, perfil, categoría, ISIN de origen/destino y pesos. El registro se recupera al importar el comité. Evita repetir una decisión del mismo archivo y fecha de comité, incluso en sustituciones encadenadas; para una nueva revisión mensual, comprueba la fecha del comité en GDC/GICI.
