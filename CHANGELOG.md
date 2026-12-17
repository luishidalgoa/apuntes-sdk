# Changelog — apuntes-sdk

Una entrada por versión (tag `vX.Y.Z`). Al arrancar una sesión de trabajo,
revisa aquí qué cambió respecto a la versión que consume tu app.

Cómo consume una app una versión (en su `package.json`):
`"apuntes-sdk": "git+https://github.com/luishidalgoa/apuntes-sdk.git#vX.Y.Z"`
(el lockfile debe quedar en `git+https`, no `git+ssh`, para el `npm ci` de Vercel).

## v0.22.0 — 2026-12-17

- Vista de lectura: los puntos marcados «omitir» se pliegan a su título. Se abren con su flecha o tocando la fila, y solos al llegar desde el buscador o un enlace.

## v0.21.0 — buscador nuevo

- **Buscador rehecho: encuentra lo que se busca y deja de mezclar.**
  - **Índice completo.** Cada punto lleva todo su texto (antes se cortaba a 700 caracteres):
    desarrollo, tablas, chuletas, rótulos de figuras, código y el texto literal de `engine.source`.
    Cada frase recuerda su apartado, y ahí lleva el resultado. El propio tema también sale.
  - **Palabras enteras.** «IP» ya no sale en «participar» o «principio». Valen singular, plural y
    género, y solo la última palabra puede ir a medias. Han de estar todas; si ningún punto las
    tiene, se quitan las que menos dicen y se avisa de cuál falta. Las erratas se corrigen solo si la
    palabra no existe en el temario, con un botón para buscarla tal cual; si hay varias
    correcciones posibles, gana la que casa con el resto de lo escrito.
  - **Artículos, números y signos**: «art 14», «artículo 12» dentro de «Arts. 9–15», «4.3.1»,
    «39/2015», «RAID 5», «C#», «:hover», «aria-label», «===», «&&», «32x26», «O(n²)» (también
    «O(n^2)»), «quicksort» por «Quick Sort». Siglas por el glosario de los temas.
  - **Cada artículo, con su norma.** En un tema con varias leyes, «artículo 14 ley 4/2023» da el de
    esa ley, y el nombre entero de una norma lleva a su apartado.
  - **Preguntas.** Un punto que tiene todas las palabras por casualidad ya no esconde a los que
    responden; tampoco en lo que recibe la IA.
  - **Ventana por temas**, con tres resultados de cada uno y «Ver N más». Si estás leyendo un tema,
    sus buenos resultados van primero, bajo «En este tema». Si en la materia no hay nada y fuera sí,
    se dice y se ofrece. La frase enseñada es la que contiene lo buscado. Mientras se escribe, la
    lista no se vacía por una palabra a medias. «Ver más» ya no borra la respuesta de la IA.
  - **Primero, el sitio que trata de lo buscado.** Un tema o un apartado va delante si se titula así
    o si lo buscado se concentra en él, y detrás quedan los que solo lo mencionan. El apartado que
    se titula como lo buscado se ve entre los tres primeros de su tema.
  - **«Tipos de…», «ventajas de…», «ejemplo de…»** ayudan a ordenar, pero no se exigen si queda otra
    palabra con contenido («tipos de join»). Si son lo único que se busca, cuentan.
  - **«Ventajas de X» da el punto que se titula «Ventajas» dentro de X**, aunque su texto no
    repita la palabra: basta con que esté en el título de su apartado. Lo demás que solo habla de
    X queda tras «Ver más».
  - **Siglas dobladas** («CCAA», «RRHH») solo por dos palabras que el temario escribe juntas y en
    plural: «control de acceso» ya no es «CCAA». La sigla de una norma («LOPD») lleva también al
    apartado que la desarrolla con otro nombre («LO 3/2018 · Protección de datos»).
  - **«Ver más» llega a todo**: pocos resultados de entrada, y detrás todos los puntos que tienen
    todas las palabras.
  - **Al llegar**: si lo buscado está en un desplegable cerrado, se abre y se va a la frase. En
    móvil, un punto más alto que la pantalla ya no empieza tapado por la cabecera.
  - Para el lector de pantalla, la lista solo contiene resultados, y consta si está abierta.
  - **Busca desde el principio.** Preparar el índice ya no congela la página: va a trozos, y
    mientras tanto se busca en los temas ya leídos, con el aviso «Buscando también en los demás
    temas…». Se leen antes el tema abierto, los que traen lo buscado y los de su materia. Al
    completarse la lista no se mueven ni la fila marcada ni el desplazamiento. Como ahora lee todo
    el texto, en un equipo muy lento tarda más que antes en terminar.
  - **Lo que ya se sabe se dice sin esperar al final.** Leída la materia, si no lo tiene y fuera sí,
    se avisa ya. Una errata o una palabra que falta se resuelven con lo leído y se dice que es «de
    momento», salvo que quede por leer un tema que trae lo buscado.
  - **Abrir la ventana dentro de un tema largo ya no tarda segundos**: la página se fija con el
    estilo del propio `body` (sin la clase `search-open`, que obligaba a repasar todo el tema) y se
    guarda el hueco de la barra de desplazamiento.
  - Al llegar a un punto largo, si la frase buscada queda fuera de la pantalla, se baja hasta ella.
  - Lo que se teclea justo después de abrir la ventana ya no se pierde en un equipo lento.
  - El atajo se lee «Ctrl K» en Windows y Linux y «⌘ K» en un Mac, sin que se monten los signos.
- **`verify` avisa de lo que no se encuentra**: `buscador-titulo`, `buscador-sin-destino` y
  `buscador-sin-indexar`. Son avisos, no errores. Suma unos segundos a la comprobación.
- API: nueva `buscar()`; `buildIndex`, `warmIndex`, `invalidateIndex` y `searchContent` siguen igual.
  `buscar` devuelve también `resto` (lo que hay tras «Ver más») y con `parcial: true` busca en lo ya
  leído (`provisional: true` si lo que da es lo más parecido de momento). `warmIndex` admite una función a la que avisar al acabar y otra a la que avisar tras cada tema. Las entradas ya no tienen `_sub` ni
  `_vis` (eran internos).
- Enlaces a un ancla con espacios o signos: el router los descodifica. `revealAnchor` abre el
  desplegable (`<details>`) que tape el destino, y lo que es más alto que la ventana se enseña desde
  arriba en vez de centrado.
- Prueba nueva: `scripts/pruebas/buscador.test.mjs`.

## v0.20.0 — navbar de escritorio en una sola barra

- **Vista de lectura, escritorio: una sola cabecera.** Desde 1100 px la barra de navegación y la
  de «dónde estás» se funden en una barra de 56 px pegada arriba, de borde a borde: volver y Temas
  sobre la columna del índice; la ruta y el punto actual en dos líneas, con Anterior, «n de N» y
  Siguiente; y a la derecha Buscar, Examen, marcapáginas, subrayar y Opciones. Por debajo de
  1360 px el buscador, Anterior y Siguiente van solo con icono. Los saltos a un punto aterrizan
  bajo la cabecera.
- Sin marcado nuevo: `core/cabecera.js` mueve `#lecRastro` dentro de `.controls` mientras la
  ventana mide 1100 px o más (mismos ids y manejadores) y pone `body.lec-cabecera`; los estilos van
  en `styles/cabecera.css`. Por debajo de 1100 px, en móvil y fuera de la vista de lectura no
  cambia nada.
- El punto actual y la parte, en las migas, llevan `title` con su texto entero.

## v0.19.4 — migas de pan a todo el ancho y con margen

- **Vista de lectura, escritorio: la barra de migas ocupa todo el ancho.** Desde 1100 px con el
  índice lateral la barra iba sin sangrado ni relleno: el texto y «Siguiente» pegados a sus bordes y
  22 px de banda asomando a cada lado. Ahora sangra 22 px con 22 px de relleno, como por debajo de
  1100 px, y su fondo es opaco.

## v0.19.3 — Atrás cierra el examen

- **Atrás cierra el examen por temas.** Con el examen abierto, Atrás cambiaba de página y
  el examen se quedaba encima con el reloj corriendo. Ahora se comporta como el lector de
  la ley: abrirlo es una entrada de historial con la misma URL, Atrás lo cierra y te deja
  en la misma página y el mismo scroll, y cerrarlo con la X, Esc, fuera o arrastrando retira
  esa entrada. Si la ruta cambia por otro lado, el examen se cierra; lo que navega desde
  dentro (convocatorias, «Ir al tema», el buscador) retira antes la entrada.
- Con el examen abierto, la página de detrás queda inerte. Con el buscador o la vista previa
  del temario encima, Atrás los cierra a ellos y el examen sigue.
- `closeExam(despues)` admite una función que se ejecuta con el examen cerrado y el
  historial ya asentado.

## v0.19.2 — el reloj del examen sigue al cerrar y volver a abrir

- Examen con temporizador: cerrar el examen y volver a abrirlo sin recargar dejaba el reloj
  parado para siempre. Ahora sigue desde donde estaba (cerrado no corre) y se agota a su
  hora. Cerrar a mitad de un segundo no regala la fracción, tampoco si después se recarga,
  y si la misma pregunta siguió corriendo en otra pestaña se reabre con lo que quedaba allí.
- Oficiales y simulacros con minutos: «Empezar de cero» después de agotarse el tiempo con la
  hoja abierta dejaba el reloj parado. Y confirmarlo cuando el examen ya se había corregido
  borraba lo marcado en la hoja corregida.

## v0.19.1 — el examen a medias aguanta recargar la página

**Un examen a medias aguanta recargar la página** y cerrar la pestaña.

- Examen por temas: vuelven las mismas preguntas en el mismo orden, con sus opciones en el
  mismo orden, lo contestado, la pregunta actual y los aciertos. Con temporizador, cada
  pregunta conserva los segundos que le quedaban (también al ir a Anterior y volver).
- Exámenes oficiales y simulacros: vuelven lo marcado, las dudosas y el reloj.
- Con el mismo examen abierto en dos pestañas, la que se ha quedado atrás se pone al día
  antes de escribir o borrar: no pisa lo contestado ni resucita un examen terminado.
- Se guarda en `localStorage`, una clave por examen (`apuntes-examen:banco:<materia>`,
  `apuntes-examen:hoja:<id>`), y se borra al terminar, corregir o descartar. No entra en la
  copia de seguridad. Si lo guardado está corrupto, es de otra versión o sus preguntas han
  cambiado, o no se puede escribir, se empieza de cero.

## v0.19.0 — lector ancho para la ley y las referencias

**El texto literal y las referencias se abren en un lector ancho**, por encima de la página.

- Escritorio: hoja a la derecha con el fondo atenuado. Arriba, fijos, el rastro
  (Tus apuntes › origen › actual, cada paso pulsable), **Subrayar** y **Cerrar (Esc)**; a la
  izquierda, «Venías leyendo», los apartados del artículo y «Tu resumen» si el tema lo tiene;
  abajo, anterior / **Volver a mis apuntes** / siguiente (solo con vecino conocido).
- Móvil: pantalla entera, con «Venías de…», los apartados arriba y «Comparar con mi resumen»
  plegado.
- Una referencia a un apartado abre el artículo entero por ese apartado, resaltado. Una
  referencia externa (`external`) abre la ley del tema que la tiene, con «Abrir en …».
- La página de detrás no se recoloca ni se desplaza. El botón Atrás recorre el rastro y
  después cierra, sin cambiar de ruta; cerrar por otro camino retira sus entradas del
  historial. Tocar fuera no cierra. El modo «Saltar» no cambia.
- Subrayados: el formato y las claves `<tema>::ft::<clave>` no cambian. El lector pinta a la
  vez lo guardado sobre el artículo entero y sobre sus apartados sueltos; cada marca se borra
  de su almacén de origen y lo nuevo se guarda bajo la clave del artículo.
- API: `openPanel`, `closePanel`, `openFullText` y `closeFullText` siguen existiendo y abren o
  cierran el lector. `#fullTextPanel` e `#infoPanel` siguen siendo los ids de su contenido,
  pero ya no son paneles fijos y **`body.panel-open` / `body.fulltext-open` ya no se ponen**:
  una app que estilara esas clases debe usar `body.lector-abierto`.

Arreglos:

- Examen: tras contestar, «Siguiente» / «Ver resultado» queda pegado abajo, a la vista. Cada
  pregunta nueva empieza arriba.
- Examen: «Nuevo examen» con preguntas ya contestadas pide confirmación; abrir el examen de
  otra materia ya no descarta el que estaba a medias.
- Examen oficial: salir y volver conserva lo contestado (con «Empezar de cero»), y «Corregir»
  con preguntas en blanco pide confirmación. En móvil, «Corregir» ya no queda debajo de la
  barra de navegación fija.
- Notas: «Borrar nota» ofrece **Deshacer**.
- Lector: «Abrir en …» conserva el ancla del artículo; el foco no sale del lector; Esc lo cierra aunque
  esté activado Subrayar; pulsar dos veces un paso del rastro no retrocede de más.
- Confirmaciones del examen: un doble clic no confirma.

## v0.18.0 — «Ver el desarrollo» en temas sin ley literal aparte

Vista de lectura con **resumen y desarrollo**, para temas sin ley literal aparte
(`source === sections`). Se activa con
`card: { variante: 'lectura', cuerpo: 'resumen-desarrollo' }` en el `engine`. Es un valor
nuevo: `'resumen'`, `'apartados'` y los temas sin la opción no cambian.

- El punto se ve como con `cuerpo: 'resumen'`; en lugar de «Ver el texto literal» hay un
  **«Ver el desarrollo»** que despliega los apartados ahí mismo y se cierra desde el pie o
  desde el final. Acceso por apartado y referencias en el pie.
- Una tarjeta con texto literal para todos sus `artNums` se pinta igual que con `'resumen'`.
- Un ancla de apartado o de la sección entera abre el desarrollo (el índice no). El buscador
  indexa `desc` y apartados, y si lo buscado solo está en el desarrollo lleva a su apartado. No cambian `textContent`, `id` ni `data-mark-id`: los subrayados guardados
  siguen en su sitio, y un desarrollo cerrado con subrayados lo dice en su botón.
- `verify` acepta el valor nuevo y no cuenta los botones del desarrollo como `escena-muda`.

## v0.17.0 — página de materia en estantería

Vista de materia **«Estantería»**: la página `#/materia/<id>` con los temas como librillos
sobre baldas, una por bloque, y una barra lateral con buscador, Plan de estudio, Exámenes
(acotados a la materia) e índice de bloques. Opt-in:
`appConfig.estanteria = { portadas: { [temaId]: '<svg …>…</svg>' } }`. Sin la opción, el
HTML es el de la v0.16.0, y la portada `#/` no cambia.

- Portada de cada tema: `t.portada`, o `estanteria.portadas[t.id]`, o su numeral en grande.
- El color del librillo es `t.accent`; si no da contraste con el texto claro, se oscurece.
- «Seguir donde lo dejaste» usa el marcapáginas más reciente de esa materia; los librillos
  con marcapáginas llevan una cinta con el punto y el más reciente, «Estás aquí».
- La descripción del tema se lee al pasar o enfocar el librillo y, en táctil, con el botón
  «i» de cada librillo.
- `verify`: aviso `sin-portada` si la app usa la estantería y un tema no tiene portada.

## v0.16.0 — vista de lectura con resumen y texto literal aparte

Vista de lectura con **cuerpo de resumen**, para temas con la ley literal aparte. Se activa
con `card: { variante: 'lectura', cuerpo: 'resumen' }` en el `engine`; sin `cuerpo` no cambia
nada.

- Cada punto se lee: número y título, el `desc` entero con su HTML, el `extra`, la «Pista de
  examen» y, al final, **«Ver el texto literal»**. Los apartados de `sections` no se pintan:
  siguen en el DOM con `hidden`, así que no cambian el `textContent`, los `id`,
  `data-mark-id` ni los subrayados guardados.
- Con varios `artNums`, el enlace abre todos los artículos en un mismo panel
  (`openFullText('multi:K1|K2')`). El acceso por apartado se conserva en una fila al pie, y
  las referencias (`.ref-tag`) que vivían en los apartados salen en otra.
- Un ancla de un apartado oculto (enlace directo, buscador, referencia en modo «Saltar»,
  marcapáginas) lleva a su tarjeta. El buscador sigue indexando los apartados, tras el `desc`.
- Una tarjeta sin `desc`, o con algún `artNums` sin `source` con `paragraphs`, se pinta con
  sus apartados (la lectura de siempre). `card.cuerpo: 'apartados'` lo fuerza en una tarjeta.
- `verify`: `lectura-cuerpo-invalido` (error), `lectura-cuerpo-sin-lectura` (aviso) y
  `lectura-resumen-respaldo` (nota).

## v0.15.2 — separación entre apartados

La vista de lectura pone una línea tenue entre los apartados numerados de cada punto.

## v0.15.1 — arreglos de la vista de lectura

Arreglos de la vista de lectura, medidos en los temas 5-20 de TAI a 1280 y 375 px. Nada
cambia fuera de los temas con `card: { variante: 'lectura' }`, salvo la opción nueva
del reproductor de pasos (apagada por defecto). No cambian el `textContent` de las
tarjetas, las anclas ni `data-mark-id`.

- Móvil (<=520 px): la barra de rastro y la banda ya no desbordan 6 px de lado.
- Apartados cuyo «número» es un rótulo de texto: dejan la columna del número
  (`data-lec-rotulo`); si el texto ya empieza por el rótulo, no se repite.
- Cabecera de apartado cuya etiqueta es igual a su título: se lee una vez.
- Números de bloque largos («1·2», «3.4·3.5»): la columna crece con ellos, también en
  el índice.
- Tablas: el estilo de lectura se limita a las tablas de contenido (hijas de la tarjeta,
  con `<caption>`, o dentro de `.tablewrap`, `.tscroll` o un envoltorio `*wrap*`); las
  minitablas de widgets conservan el suyo, y también la de resultados de un ejecutor
  (widget con `textarea`). `.tscroll` vuelve a desplazarse. El título de una tabla ancha
  se queda a la vista, hay sombra en el borde por el que queda tabla y los identificadores
  cortos de una celda (`code` sin espacios, hasta 12 caracteres) no se parten.
- Números con prefijo: índice, rastro y tramo lo llevan si la app enseña `.sig-pref`; y
  en cuanto un número sin prefijo se repite en el tema, lo llevan todos («HT1.2»).
- A la columna ancha solo van las láminas (imagen, `figure` con dibujo o svg propio); un
  svg dentro de un widget o de un botón ya no saca el extra de la columna.
- Táctil: prioridad, nota, inicio y final miden 36 px. En móvil, cabeceras y rótulo de
  tabla y el código en línea no bajan de 15 px. El progreso compacto va rotulado
  («0/28 leídos»).
- Las tarjetas de respaldo (sin `artNums`) de un tema de lectura se pintan sin caja
  (`card--lectura card--lec-resp`) y entran en el índice, el rastro y «n de M».
- La franja entre el menú flotante y la barra de rastro pegada va tapada.
- Reproductor de pasos: sin ▶ en los temas de lectura. Opción nueva
  `engine.stepper.autoplay`: `false` lo quita en cualquier tema y `true` lo conserva
  en uno de lectura.
- Pruebas P32-P37.

## v0.15.0 — vista de lectura

- **Nuevo (tarjeta y página)**: variante **`lectura`** (`card: { variante: 'lectura' }`
  en el engine): el mismo contenido que `texto-unico` pintado como un capítulo de
  libro. Número del epígrafe colgado a la izquierda, título por nivel (`data-nivel`),
  pregunta en cursiva, apartados con su número en el color del tema, la pista de
  examen en un recuadro suave dentro de la columna, y las tablas sobre una superficie
  propia con la cabecera del color del tema. No cambia el camino por defecto ni
  `texto-unico` (siguen idénticos a la v0.14.0); anclas, `data-mark-id` y el
  `textContent` de la tarjeta tampoco cambian, así que los subrayados guardados se
  conservan.
- **Todo el texto se ve siempre**: la vista de lectura no tapa nada (sin «Tapar las
  respuestas», sin «Destapar», sin «La sabía / A repasar»); el repaso del resto de
  temas no cambia. El render ya no lleva el botón vacío `lec-destapar` ni
  `data-debajo`.
- **Tramo de estudio y progreso con el marcapáginas**: en cada punto (junto a los iconos
  de prioridad y nota) y en cada fila del índice hay dos botones vacíos, «Empiezo a
  estudiar aquí» y «Termino de estudiar aquí», que fijan el tramo del tema (se guarda en
  `localStorage`, clave `apuntes-tramo` = `{ temaId: { ini, fin } }`; entra en la copia de
  seguridad como las demás). El inicio no puede quedar después del final: si pasa, se
  quita el otro y se avisa. «Quitar tramo» lo borra. El **marcapáginas** es el «voy por
  aquí»: el progreso es el punto k de n del tramo (o del tema entero si no hay tramo) en
  que está el marcador, y se actualiza al colocarlo, moverlo o quitarlo (`bookmark.js`
  avisa con el evento `bookmark:cambio`). Panel y cabecera del desplegable «Índice»:
  tramo («De 4.1 a 4.3.2»), cifra grande, barra fina y «Vas por 4.2.2»; barra de rastro:
  «12/30» y una raya; índice: lo de fuera del tramo atenuado, banderitas, cuadrado lleno
  hasta el marcador, marca en el punto del marcador y «x/y del tramo» por bloque.
- **Panel fijo con índice** (desde 1100 px) y **barra de «dónde estás»** con Anterior /
  «n de M» / Siguiente y las teclas J y K. Por debajo de 1100 px el índice es un
  desplegable de la barra. El marcapáginas se asienta en el margen de la columna.
- **Paleta C y anchura**: la vista de lectura usa su propia paleta (papel cálido, vino
  `#5A2146` y turquesa `#0B6E77`, éxito `#2F7A2B`, aviso `#B8301E`) y tipografía
  Spectral (títulos), Lora (texto) y Manrope (etiquetas), todo bajo `.tema--lectura`
  (otras vistas y temas no cambian). Cada bloque lleva un acento en rotación (vino,
  turquesa, ocre: atributo `data-bloque`) que pintan su banda, su número grande, su
  tabla y su pista, y el bloque actual del índice. Desde 1100 px el panel se pega al
  borde izquierdo de la ventana y la lectura usa el resto del ancho: texto de unos
  820 px a 18 px y tablas, láminas y código hasta 1160 px. Las fuentes van **incluidas**
  (woff2 latin en `styles/fonts/`, declaradas en `fonts.css`, licencia SIL OFL en
  `styles/fonts/LICENSES/`; unos 214 KB que el build inlina como `data:`): funciona sin
  red, como Fraunces y Hanken.
- Pruebas P13-P31 en `scripts/pruebas/tarjeta-variantes.test.mjs`; avisos de `verify`:
  `lectura-suelta`, `lectura-mixta`, `lectura-boton-con-texto`, `lectura-nivel-invalido`.

## v0.14.0
- **Nuevo (tarjeta)**: variante de tarjeta **`texto-unico`**, para los temas donde el
  resumen y el «artículo» son el mismo texto (temas técnicos sin norma literal). Se
  declara en el engine del tema: `card: { variante: 'texto-unico' }` (una tarjeta
  concreta puede volver a `'resumen-detalle'` con `card.variante`). La tarjeta
  muestra el contenido una sola vez: los apartados a la vista, sin botón «Ver el
  artículo»; del resumen solo queda la pregunta inicial (`crit-q`); se conserva el
  truco; el dibujo `illus` deja de verse. Lo que no se ve sigue en el DOM con
  `hidden`, así que el texto de la tarjeta no cambia y los subrayados guardados no se
  descolocan (un subrayado dentro de lo oculto sigue sin verse). El camino por
  defecto no cambia: el HTML de los 29 temas de la app sale idéntico.
  - Tarjeta de respaldo: sin `artNums` o con claves inexistentes se pinta con el
    modelo base (`data-variante-respaldo`).
  - `ctx.card.illus === false` oculta el dibujo también en el modelo base.
- **Corrección**: «Ver texto literal» ya no falla en los temas sin `paragraphs`; el
  buscador y «Desplegar todo» entienden la variante; el panel de referencias no se
  abre al pulsar un número de apartado que no es botón.
- **verify**: errores `variante-invalida`, `card-clave-desconocida` y
  `card-undefined`; avisos `texto-unico-sin-secciones` y
  `texto-unico-claves-ausentes`; notas `texto-unico-respaldo` y `desc-oculto`.
- **Excepción a «el camino por defecto no cambia»**: una tarjeta sin `desc` o sin
  `truco` (o con `null`) ya no pinta «undefined»/«null». Ninguna de los 29 temas reales
  cae en ese caso.
- Pruebas: `node scripts/pruebas/tarjeta-variantes.test.mjs` (235 comprobaciones).
- Docs: `SKILL-crear-tema.md` §3.3 y `crear-temario.md`.

## v0.13.2
- **Nuevo (guía)**: `docs/SKILL-ejemplos-pulsables.md`, la regla de trabajo para los
  temas técnicos: todo código nombrado en una tarjeta tiene su ejemplo pulsable. Recoge
  la forma del ejemplo según lo que se enseña, el formato del diccionario, los
  comportamientos de la ventana que el alumno espera y una lista de comprobación. Está
  enlazada desde `SKILL-crear-tema.md` §9.4. Sin cambios de código.

## v0.13.1
- **Corrección (listas a) b) c)…)**: la detección reconoce la letra **ñ**, entre la
  n y la o. Después de «n» vale «ñ» u «o» (hay normas con ñ y otras sin ella).
- **Remisiones internas**: un marcador precedido de «letra» o «letras» ("letra b) del
  artículo 17", "letras h) e i)", "b), c) y k)") ya no corta la enumeración.
  Con esto no hace falta escribir el paréntesis como entidad en los datos.

## v0.13.0

- **Las figuras de un tema, con calidad de editorial por defecto.**
  `docs/SKILL-ilustrar.md` pasa de borrador de auditoría a estándar: nivel exigido
  con tres imágenes de referencia, orden de trabajo, dos composiciones medidas,
  dos revisiones e integración. `docs/SKILL-crear-tema.md` (§9.3) deja de dar por
  terminado un tema sin ilustrar.
- **Nuevo `scripts/laminas/kit.py`**: marco común, exportación con Edge o Chrome,
  informe de solapes y tamaños, miniatura de móvil, hoja de contactos y
  manifiesto `laminas.js`. Necesita Python con Pillow.
- Probado con dos agentes sin contexto sobre un tema técnico y uno jurídico;
  de sus fallos salen la regla de precedencia tabla/lámina, la prueba de los
  rótulos tapados, las muestras revisadas antes de enseñarse y los avisos del
  kit (texto o dibujo cortado, guías sobre rótulos, `guia`, `comparar`).
- MCP: nueva herramienta `leer_guia_ilustracion`.
- Sin cambios en el código que ejecuta la app.

## v0.12.1

- **Fix: una tarjeta sin `illus` pintaba «undefined».** `renderCard` concatenaba
  `card.illus` sin comprobarlo, así que en el hueco del dibujo salía la palabra
  literal. `illus` es opcional según el contrato; ahora, si falta, no se pinta el
  contenedor y el texto ocupa el ancho entero. Lo destaparon los dos primeros
  temas que dejaron tarjetas sin icono (41 tarjetas afectadas en producción).
  Sin cambios de API: los temas que ya traían `illus` en todas sus tarjetas
  renderizan idéntico.

## v0.3.0

- **Claves de tarjeta estables** — nueva API `assignCardKeys(root)` (+ `cardTitle`,
  `slugify`). La clave `data-mark-id` de una tarjeta es la IDENTIDAD bajo la que
  el navegador del usuario guarda su importancia, su prioridad del plan de
  estudio y sus subrayados. Los temas escritos a mano la derivaban del TÍTULO, así
  que **renombrar una tarjeta dejaba huérfano lo que el usuario hubiera marcado**,
  sin error ni síntoma visible (pasó de verdad: «Software de E/S y técnicas» →
  «Técnicas de E/S»).
  - `assignCardKeys` **respeta la clave que la tarjeta declare** en su HTML y solo
    cae al slug del título si no hay ninguna → al renombrar, se clava la clave
    vieja y no se pierde nada. Sirve también para desempatar dos títulos que
    slugifican igual («Árbol B» / «Árbol B+»), que hoy comparten marca.
  - Pone además el ancla `sec-<clave>` en el `.node`, con dos cautelas para no
    tocar temas que no lo piden: solo si la clave ya tiene forma de slug (las de
    `renderCard` salen de `sig` y pueden ser «2015 · ONU») y solo si ese id está
    libre (una tarjeta con `artNums:['97']` ya contiene un `#sec-97` propio).
  - Contrastado contra las **254 tarjetas reales** de la app: no-op en los 8 temas,
    y sustituir el bucle propio por el helper da claves idénticas en 118 de 119
    tarjetas escritas a mano (la excepción, «Árbol B+», es justo la que necesita
    clave propia).
- **`apuntes-verify`: dos comprobaciones nuevas**, ambas con 0 avisos sobre los 8
  temas actuales.
  - `clave-duplicada` (**error**): dos tarjetas con el mismo `data-mark-id`
    comparten marca, prioridad y subrayados — marcar una marca la otra.
  - `clave-perdida` (**aviso**): una clave que existía ya no está. Es lo único que
    puede cazar un renombrado, porque el daño es invisible mirando solo el DOM de
    hoy. Se apoya en `.apuntes-claves.json` (raíz de la app, **versionado**, un
    tema por línea para que no dé conflictos entre carriles): verify lo reescribe
    solo, así que el aviso salta UNA vez —en el commit del renombrado, diciendo
    qué clave clavar— y se apaga al commitear el fichero. Nunca salta al añadir
    contenido.

## v0.1.43

- **Glosario de ACRÓNIMOS clicables** (nueva API `appConfig.glossary`). La app
  aporta `glossary = { 'AGE':'Administración General del Estado', … }` (y opcional
  `tema.glossary` por manifiesto); el SDK auto-envuelve sus apariciones en el
  contenido del tema en un `<abbr class="acro">` clicable (subrayado punteado).
  Al clicar (o Enter/Espacio) muestra un **rótulo** con el título completo:
  posicionado junto al acrónimo con flecha, se **voltea** arriba/abajo si no cabe,
  **uno abierto a la vez**, se cierra con 2º clic · Escape · clic fuera; tokens del
  SDK + micro-animación que respeta `prefers-reduced-motion`.
  - **Robusto**: solo la LISTA BLANCA del glosario (nunca "cualquier mayúscula"),
    con límites de palabra y **normalizando puntuación** (CCAA ≡ CC.AA.). No
    envuelve dentro de encabezados, enlaces, refs, chips, código ni SVG; es
    **idempotente**. NO cambia la longitud del texto → no rompe subrayado,
    marcadores ni búsqueda (el índice usa el texto plano). Sin lookbehind
    (compat Safari). Funciona offline (single-file).
  - Se ejecuta en el render del tema ANTES de marcas/subrayado.
  - Nuevo módulo `core/glossary.js` (`wrapGlossary`/`mountGlossary`/`closeAcro`) +
    `styles/glossary.css`.

## v0.1.42

- **Marcar importancia en 3 NIVELES** (antes era un booleano: la estrella). Ahora
  el indicador cicla off→**baja**→**media**→**alta**→off a cada clic, y se lee de
  un vistazo por **color de severidad + forma**: baja=verde, media=ámbar,
  alta=rojo, con un icono de **barras 1·2·3** que se rellenan según el nivel
  (legible también sin depender del color). El bloque marcado se tiñe/enmarca en
  ese color. El color de nivel (`--mk`) es independiente del acento de la materia.
  - Storage `tai-marks` pasa de `{ temaId: [ids] }` a `{ temaId: { id: nivel } }`
    con **migración automática**: lo marcado en el formato viejo pasa a "alta".
  - API: `markLevel`/`cycleMark` (nuevas); `bindMarks`/`markButton` adaptados;
    `isMarked`/`markedIds`/`toggleMark` se mantienen (compat).

## v0.1.39

- **Subrayado en el "texto literal"** (panel de fuente), persistido. Antes: (a)
  clicar la paleta del subrayador CERRABA el panel literal (era un clic "fuera"
  que disparaba `closeFullText`), y (b) el subrayado solo estaba ligado a
  `#temaContent`. Ahora:
  - `panels.js` excluye la paleta (`.hl-palette`/`#hlPalette`) del cierre por
    clic-fuera → el panel ya no se cierra al elegir color/goma.
  - El subrayado se generaliza a varias SUPERFICIES: handlers `doMouseUp/doClick
    (root, storeId)`; el panel literal se liga con `bindFullTextHighlighting` y
    persiste bajo `<temaId>::ft::<ref>` (reaparece al reabrir el artículo).
  - `mousedown` de la paleta hace `preventDefault` (no colapsa la selección).
  - El `::selection` coloreado del color activo también aplica en `#fullTextPanel`.

## v0.1.38

- **Examen · navegación entre preguntas (revisar / volver atrás)**. Antes solo
  se avanzaba; ahora hay **← Anterior / Siguiente →** y se puede volver a una
  pregunta ya respondida para revisarla (opciones marcadas correcta/elegida +
  explicación, en modo solo-lectura). El estado por pregunta se guarda en
  `examState.qstate[i]` (orden barajado FIJO + respuesta elegida), así que al
  volver el orden NO cambia y **no se re-puntúa** (score/fallos solo la 1ª vez).
  La pantalla de resultados añade **«← Revisar preguntas»** (salta a la última y
  navegas con Anterior). El temporizador solo corre en preguntas aún sin
  responder.

## v0.1.37

- **`.apartado-head` promovido a componente GENÉRICO del SDK** (nivel intra-tema
  de v0.1.25). Antes cada tema tenía su copia local: `tai-tema3.css` (acento
  `--t3`) y `leg-tema4/tema4.css` (scopeada a `.view-leg-tema4`). Ahora vive en
  `shared.css` con `var(--tema-accent)` (que cada vista de tema fija en su
  `.wrap`). Estructura: `<div class="apartado-head"><span class="apn">…</span>
  <h2>…</h2><p class="apsub">…</p></div>`. **Migración sin roturas**: el CSS del
  SDK carga ANTES que el de la app, así que las copias locales (igual o más
  específicas) siguen ganando hasta que cada materia borre la suya y caiga al
  genérico. Acción para los carriles de materia: eliminar su `.apartado-head`
  local.

## v0.1.36

- **Buscador con contexto de MATERIA**: si lo abres dentro de una materia (su
  hub o un tema suyo), la búsqueda se acota a esa materia; fuera (portada global)
  busca en todo el temario. Un **chip** «Buscando en <Materia> · Buscar en todo el
  temario» permite ampliar a global de un toque (y volver a acotar). El índice
  ahora guarda `materiaId` por entrada y `searchContent(q, limit, scopeMateriaId)`
  filtra por él.

## v0.1.35

- **Examen ahora es un OVERLAY (SPA), ya no una ruta**. Antes `#/examen`
  reemplazaba la vista y perdías dónde ibas. Ahora los botones "Examen" llaman a
  `openExam({materiaId, temaId})`: abre encima de la vista actual **sin cambiar de
  hash ni de scroll**, y al cerrar (X · Esc · arrastrar la hoja · toque fuera)
  vuelves EXACTAMENTE donde estabas. Patrón como el overlay de minijuegos.
  Escritorio: modal centrado alto. Móvil: bottom-sheet (92vh) con grip arrastrable.
- **Reanuda donde lo dejaste**: si cierras a mitad de examen y reabres (misma
  materia), continúas en la misma pregunta y marcador. Botón "Nuevo examen" para
  reiniciar; se oculta cuando no hay examen en curso.
- **Contexto de MATERIA**: al abrir el examen desde una materia (o un tema suyo),
  el banco se acota a esa materia y el setup NO repite su cabecera; desde la
  portada global, banco completo. Título "Examen · <Materia>".
- **Se retira el `exam-nav`** (fila Temario · Tema 1 · Tema 2…): redundante y te
  sacaba del examen. En el overlay con contexto ya no aplica.
- API nueva: `openExam`, `closeExam`, `mountExamOverlay` (sustituye a
  `examenViewFactory`; `#/examen` ya no es ruta — un enlace antiguo cae en la
  portada sin romper).

## v0.1.34

- **Examen · las opciones ya salen en orden ALEATORIO**. El contenido trae la
  respuesta correcta primera en `q.respuestas` y, sin barajar, salía siempre la
  1ª. Ahora `renderExamQuestion` guarda un orden barajado en
  `examState.currentOpts` (Fisher-Yates) que usan pintado y corrección; la
  corrección casa por TEXTO (`q.correcta`), así que resultados/repaso no cambian.
- **Examen · "Ver en el temario" sin perder el test**, reconvertido de modal
  centrado a:
  - **Escritorio**: DRAWER vertical a la derecha (440px, altura completa) con la
    teoría referida; velo tenue detrás (el test sigue visible; tocar fuera o Esc
    cierra). El botón «Ir al tema →» permanece como salida explícita.
  - **Móvil**: BOTTOM-SHEET (82vh) con "grip"; se **arrastra** para cerrar
    (desplazamiento vertical claro → cierra; corto → vuelve). Pointer Events con
    captura. El estado del examen se conserva intacto por debajo.

## v0.1.33

- **Navbar en escritorio/tablet ya no envuelve a 2 filas**: en el rango estrecho
  (~780px, isla) el `.nav-left` heredaba `flex-wrap:wrap` del móvil antiguo y la
  barra se volvía un pegote alto con radio 999px. Ahora `>760px` es una barra de
  una sola fila garantizada: 3 zonas fijas (izquierda · buscador · derecha) con
  el buscador elástico en medio (crece hasta 460px, encoge sin envolver).
- **Marcapáginas · el tallo ya no sobresale de la card**: el ancla puede caer
  unos px fuera de su tarjeta (p.ej. la lista de artículos de una card plegada),
  y el tallo se pasaba de largo por debajo. Ahora se **clampa a la caja de la
  tarjeta** (`min(raw, cardH - top - 6)`): con la card plegada el tallo termina
  justo dentro del borde; con la card abierta llega al ancla exacta como antes.

## v0.1.32

- **Barras de fondo mutuamente excluyentes**: el modo «colocar marcapáginas» y
  la barra de subrayado (ambas pegadas abajo) ya no se superponen — al abrir una
  se cierra la otra. Nuevo `registerExclusive()` en `modal-stack.js`; la vista
  de tema dispone su registro al desmontarse.
- **Animación de entrada/salida** de ambas barras: entran deslizando de abajo
  arriba y salen de arriba abajo (keyframes `bmBarIn`/`bmBarOut` compartidos;
  la salida difiere el `hidden` hasta el `animationend`). Respeta
  `prefers-reduced-motion`.
- **Hint del marcapáginas en móvil**: ya no hace wrap ni engorda a lo alto —
  `white-space:nowrap` + texto corto («Toca dónde marcar») por media query, con
  ellipsis como red de seguridad.
- **Iconos SVG** en la barra de subrayado: el rotulador (`.hl-cap`) y la goma
  (`.hl-eraser`) sustituyen a los emojis 🖍️/🧼.
- La barra de subrayado también se eleva por encima del dock móvil.

## v0.1.31

- **Navbar responsive moderno** (inspiración Aceternity UI; un solo DOM de
  `.controls`, tres vestidos — nuevo `core/navbar.js` + `styles/navbar.css`):
  - **Desktop >1100px · inline**: la barra en su sitio, como píldora glass
    (blur + saturate, borde translúcido, sombra flotante, micro-hover).
  - **Tablet 761–1100px · isla**: sticky flotante despegada, blur fuerte.
  - **Móvil ≤760px · dock inferior fijo** de 4 huecos (Temas · Buscar ·
    Examen · Más), iconos + label, safe-area. **"Más" abre una hoja** (bottom
    sheet con telón) a la que se MUEVEN Volver/Marcapáginas/Subrayar/Opciones
    (moverlos conserva sus listeners; al ensanchar se restauran). El popup de
    Temas abre por ENCIMA del dock. Chip/hint del marcapáginas se elevan.
  - **Safari iOS (`body.nav-top`)**: su barra de URL vive abajo → el dock se
    ancla ARRIBA (detección de UA en `isIOSSafari()`).
  - En móvil la animación de entrada de vista pasa a solo-opacidad: el
    transform de `#view.view-in` convertía a la vista en containing-block y el
    dock fijo saltaba durante 340ms.
  - `.exam-nav` (vista examen) adopta la misma píldora glass; en móvil,
    scroll horizontal. `.hub-back` alineado con la familia.

## v0.1.30

- **Fix marcapáginas · el tallo cruzaba tarjetas enteras** cuando el ancla no
  tenía `.card` contenedora (p.ej. la nota `innernote#art-14`): el anfitrión
  caía directamente al `.node`, que en el layout de árbol envuelve varios
  bloques, y la pestañita quedaba colgada arriba del todo con el tallo
  atravesando las tarjetas intermedias. Ahora el anfitrión es el bloque visual
  MÁS CERCANO (`.card` → `.innernote`/`.art-block` → `.node`), con
  `position:relative` garantizado vía `.bm-host`.
- **Marcapáginas en temas sin `anchorPrefix`** (p.ej. TAI técnica con ids
  `sec-*`): `anchorFromClick` acepta como ancla cualquier elemento con id
  dentro de `#temaContent` si no encuentra nada con el prefijo. La etiqueta del
  chip cae al genérico «tu marcador».
- **Iconos SVG en vez de emojis** en los botones de la barra (🔖 → banderín,
  🖍️ → rotulador), en el chip de retorno y en el hint del modo colocar.

## v0.1.29

- **Fix marcapáginas · no se podía colocar en tarjetas del layout de árbol**
  (p.ej. "Capítulo II" de leg-tema1): en ese layout las anclas (`innernote#art-14`)
  son HERMANAS de la `.card` dentro del `.node`, no hijas, y `anchorFromClick`
  solo miraba dentro de la tarjeta clicada → el clic no colocaba nada. Ahora,
  si la tarjeta no tiene anclas dentro, se busca en el `.node` contenedor. La
  pestañita cuelga del nodo y el tallo se estira hasta el ancla hermana.

## v0.1.28

- **Marcapáginas · rediseño completo** (sutil, elegante y por fin visible en
  móvil; la cinta de página completa con física de cuerda queda retirada):
  - **Pestañita** (banderín con cola de milano, acento del tema) colgada del
    borde superior-derecho de la tarjeta marcada. Si el marcador apunta a un
    subpunto interno, un **tallo** fino se estira por el borde derecho hasta la
    altura exacta de ese subpunto (jerarquía tarjeta → apartado), terminando en
    una bolita. Se recoloca solo (ResizeObserver + transitionend + scroll rAF).
  - **Chip flotante "volver al marcador"** abajo-derecha (`🔖 Art. 11.2 ↓`):
    aparece SOLO cuando la marca está fuera de pantalla (IntersectionObserver);
    tap → scroll con flash. En móvil este chip es el marcapáginas visible.
  - **Uno por tema** (antes uno global que se pisaba en silencio): storage
    `tai-bookmarks` = `{ [temaId]: { anchor, ts } }` con **migración silenciosa**
    del formato viejo. El hub enseña el más reciente (`getLatestBookmark`).
  - API: `createRibbon` → `createBookmarkUI(root, temaId, {onTabClick})`;
    `getBookmark(temaId)` / `clearBookmark(temaId)` ahora exigen temaId.
  - **Retirado**: física verlet/espiral, textura de paja, panel "Marcapáginas…"
    de Opciones (`bookmark-settings.js`, export `openBookmarkSettings`) y la
    clave `tai-bookmark-anim`. El CSS `.bks-*` se queda (lo usa el editor de
    colores de subrayado).
  - Nota: colocar el marcador exige anclas con `config().anchorPrefix` (igual
    que antes). Los temas cuyo contenido use otros ids (p.ej. `sec-*` en TAI)
    siguen sin poder colocarlo — pendiente de alinear contenido o generalizar.

## v0.1.27

- **Safari · el chrome del navegador (barras superior/inferior) se veía BLANCO**
  en vez del papel de la app, rompiendo la inmersión. Dos capas:
  `html{background-color:var(--paper)}` en `base.css` (Safari tiñe la barra
  inferior/overscroll con el fondo del documento; antes `html` no tenía fondo) y
  `ensureThemeColor()` en `createApp` (inyecta `<meta name="theme-color">` con
  el `--paper` computado para la barra superior; respeta un meta estático si la
  app ya lo trae en su `index.html`, que es lo recomendado para evitar el flash
  blanco antes del JS).

## v0.1.26

- **Fix navbar del tema · el buscador se solapaba con los botones de la derecha**
  (Examen/marcar/subrayar/Opciones). Causa: `.controls .nav-right` tenía
  `flex:1 1 0` + `min-width:0`, así que su caja se forzaba al mismo ancho que la
  izquierda pese a tener más contenido; con `justify-content:flex-end` el exceso
  desbordaba hacia la izquierda e invadía la caja de búsqueda (medido: ~17px de
  solape a 1000px de ancho). Ahora `flex:0 1 auto; min-width:max-content`: la
  derecha se fija a su contenido y es el buscador el que encoge. Solo cambia
  `styles/search.css`; el layout estrecho (<760px, buscador en su propia fila)
  no se toca.

## v0.1.25

- **Examen · renombrado del nivel intra-tema `bloques` → `apartados`** (petición
  TAI para deshacer el choque de nombres: «bloque» queda reservado para AGRUPAR
  temas —jerarquía Materia › Bloque › Tema— y el nivel de DENTRO del tema pasa a
  llamarse «apartado», cada uno = un PDF de teoría). Cambia `views/examen.js` y
  `styles/exam.css`: `.exam-bloque-row`/`.exam-bloque-cb`/`.exam-bloques` →
  `.exam-apartado-row`/`.exam-apartado-cb`/`.exam-apartados`; `data-bloque` →
  `data-apartado`; textos «bloque» → «apartado». **Retrocompatible:** el motor
  acepta el nombre antiguo (`tema.bloques` / `q.bloque`) como respaldo, así que
  las apps que aún no han migrado (Legislación) siguen funcionando sin tocar
  nada. Migrar = cambiar `bloques:`→`apartados:` en el manifiesto y `bloque:`→
  `apartado:` en cada pregunta. **NO afecta** a la capa «bloque» que agrupa temas
  (`bloqueOf`/`.exam-bloque-group`/`.exam-bloqueg-cb`), que sigue igual.

## v0.1.24
- **Nuevo (UI)**: tarjetas de **materia y examen "vivas"** (inspiración
  Aceternity UI), sustituyendo el numeral/emoji genérico:
  - **Tilt 3D** (3D Card Effect): la tarjeta rota siguiendo el ratón
    (perspective + rotateX/rotateY) y sus capas internas (`[data-depth]`) se
    **elevan** con translateZ al hover; la vuelta al reposo lleva un muelle.
  - **Iconos a medida** por materia: escenas SVG dibujadas ex profeso sobre una
    losa con gradiente del acento, **animadas con Motion** (la API vanilla de la
    casa de Framer Motion, nueva dependencia `motion`): la **balanza** (`law`)
    oscila, el **chip** (`chip`) late y sus pistas fluyen, y los **checks** del
    examen (`exam`) se dibujan en secuencia. La app elige el icono con
    `materias[].icon` (fallback: el `numeral` de siempre).
  - **Badge en abanico** (Images Badge): los numerales de los temas de la
    materia, solapados, se despliegan al hover.
  - Respeta `prefers-reduced-motion`. Módulo `core/materia-cards.js`
    (`bindMateriaCards`, catálogo `MATERIA_ICONS` ampliable); CSS en
    `styles/hub.css`; cableado en el hub y en el hub de materia.

## v0.1.23
- **Nuevo (animaciones)**: la navegación y el scroll cobran vida, de forma
  genérica (todas las apps lo heredan; el router lo cablea solo).
  - **Transición de entrada** al cambiar de vista: el contenido aparece con un
    breve fundido + desplazamiento (`#view.view-in`), en vez de un salto brusco.
  - **Scroll-reveal**: las tarjetas, bandas y bloques (`.tema-card/.card/.node/
    .band/.art-block`) suben y aparecen al **entrar** en el viewport y se atenúan
    al **salir** (IntersectionObserver, bidireccional), con un **fallback de
    scroll** que revela lo que va entrando aunque el observador no dispare (así
    el contenido nunca queda invisible). Revelación inicial **síncrona** (antes
    del primer paint) → sin parpadeo.
  - Respeta **`prefers-reduced-motion`** (sin animación si el usuario lo pide).
  - Módulo `core/scroll-reveal.js` (API `bindScrollReveal`/`unbindScrollReveal`);
    CSS en `styles/base.css`; cableado en `router.js`.

## v0.1.22
- **Nuevo (navegación)**: capa **«materia»**, una puerta de navegación de primer
  nivel por encima del tema (p. ej. «Legislación» y «TAI técnica» en una misma
  app). Contrato: `appConfig.materias = [{ id, label, descripcion?, accent?,
  numeral? }]` y cada tema declara `materia:'<id>'`. **Opcional y retrocompatible**:
  si no hay materias, la portada es directamente la lista de temas (una sola
  materia), como hasta ahora.
  - **Portada** (`#/`): selector con una **tarjeta por materia**; al entrar,
    **hub de la materia** (`#/materia/<id>`) con sus temas.
  - La **barra del tema** vuelve al hub de su materia («← Materia») y el
    desplegable de Temas se acota a los temas de esa materia.
  - **Buscador**: las migas incluyen la materia («Legislación › Tema 2 › …») y el
    nombre de la materia es buscable.
  - **Examen**: el setup agrupa los temas por **materia** (cabecera + checkbox que
    marca/desmarca sus temas); si no hay materias, cae a la agrupación por bloque.
  - La agrupación por `bloque` sigue actuando **DENTRO** de cada materia (materia
    NO reemplaza a bloque). Helpers nuevos en el registry: `hasMaterias`,
    `materiaOf`, `temasOfMateria`, `materiasWithTemas`. Cambios en `config.js`,
    `registry.js`, `router.js`, `index.js`, `core/content-index.js`,
    `views/{temario,tema,examen}.js`, `styles/hub.css`.

## v0.1.21
- **Nuevo**: el **buscador entiende lenguaje natural + IA** (mini-RAG genérico).
  Al escribir una pregunta, en vez de solo casar palabras, el buscador:
  1. Detecta que es una pregunta y extrae sus **términos clave** (fuera palabras
     vacías/de pregunta; conserva acrónimos como AVL/ABB) — algorítmico, sin
     depender de la gramática.
  2. **Recupera** los puntos del temario relevantes con el propio índice del
     buscador (los detecta porque están indexados).
  3. Se los pasa a la **IA** (misma `/api/groq` del tutor del examen) como
     contexto para que **responda conciso y cite el/los punto(s)** → botones
     «Ir a la explicación» (deep-link al punto exacto).
  - Sin clave IA, los pasos 1-2 (detectar + recuperar + saltar) funcionan igual;
    solo el botón «Responder con IA» queda deshabilitado con aviso.
  - `core/ai.js` (nuevo): cliente Groq compartido `callGroq`, extraído de
    `exam/ai.js` (que ahora lo importa). `core/search-ask.js` (nuevo):
    `isQuestion`, `keyTerms`, `retrieve`, `askTemario`. `search-ui.js`: barra
    «✨ Responder con IA». `config.js`: `searchAiSystemPrompt` (opcional).
    `styles/search.css`. 100% agnóstico, lo heredan todas las apps del núcleo.

## v0.12.8
- **Nuevo (verify)**: comprobaciones del mapa de referencias, opt-in con
  `engine.mapaReferencias: true`. Avisa si el tema no tiene refs ni relations
  (`mapa-sin-aplicar`), si una clave de relations no es data-mark-id de ninguna
  tarjeta (`relacion-sin-tarjeta`) o si una relación apunta a una clave que no
  existe (`relacion-huerfana`). Sin el campo, no cambia nada.

## v0.12.7
- **Cambio (relaciones)**: `engine.relations` se declara desde la tarjeta
  AMPLIADA: `{ 'LOPDGDD-13': ['LOPDGDD-12'] }`. Sustituye al formato de v0.12.6
  (que lo declaraba desde la padre).
  - La ampliada muestra una flecha de entrada «← N» con quién la amplía.
  - La ampliadora muestra una flecha de salida «→ N» con a quién amplía. Esa
    salida se deduce invirtiendo el mismo mapa: no hay que escribirla.

## v0.12.6
- **Nuevo (referencias)**: tres ampliaciones del formato de referencias, sin
  tocar los temas que ya funcionan:
  - `relations` en el `engine` del tema: `{ claveTarjeta: [claves hijas] }`.
    La tarjeta padre muestra un badge «amplía N» y, al pulsarlo, lista los hijos
    (cada uno abre su panel). Las hijas no llevan badge.
  - `external` admite una lista de destinos (cada uno con su prefijo). Un objeto
    sigue valiendo.
  - `refs` admite `rs: [destinos]` para un mismo texto. El panel muestra el
    contenido de cada destino. Con un solo elemento funciona como `r`.

## v0.12.5
- **Cambio (navegación)**: el desplegable «Temas» del navbar es compacto. Cada
  tema muestra solo su número y su título (antes listaba todos sus apartados
  debajo, y el menú ocupaba casi toda la pantalla). Los bloques se pliegan y se
  abre el que contiene el tema actual; plegar un bloque no cierra el menú. El
  «Plan de estudio» queda arriba como fila compacta, y el menú tiene altura máxima
  con desplazamiento.

## v0.12.4
- **Cambio (notas)**: el panel de cada nota tiene dos pestañas, como en GitHub:
  **Escribir** (el editor, donde va la notación de markdown) y **Vista previa**
  (el texto ya compilado). Por defecto se ve la vista previa; una nota vacía se
  abre en Escribir. Sustituye a la vista en bruto y la previa a la vez de v0.12.3.

## v0.12.3
- **Nuevo (notas)**: las notas admiten **markdown** y se muestran formateadas
  mientras se escribe (vista previa en vivo bajo el texto). Soporta negrita,
  cursiva, tachado, `código`, ==resaltado==, enlaces http(s), títulos (`#`),
  listas (`-` y `1.`), citas (`>`) y párrafos; un salto de línea es un salto real.
  El HTML que escriba el alumno sale como texto: nunca se interpreta.
  - Nuevo módulo `core/markdown.js`, exportado como `renderMarkdown(texto)`
    por si una app quiere el mismo formato fuera de las notas.

## v0.12.2
- **Nuevo (anotación)**: **notas personales por bloque**. Cada tarjeta y cada
  artículo gana un botón de post-it junto a la estrella ★: el usuario escribe lo
  que le ha costado entender y la nota se guarda sola. Se muestra abierta si ya
  hay texto y se borra vaciándola. Se guarda en `localStorage` (clave
  `tai-notes`, por tema y bloque), igual que las marcas; la copia de seguridad ya
  respalda todas las claves, así que entra sin cambios.
  - Nuevo módulo `core/notes.js`, exportado desde el índice: `bindNotes`,
    `noteButton`, `getNote`, `setNote`. Las bandas de título no tienen nota.
  - No hace falta tocar la app: `createApp` lo engancha en la vista del tema.
  - Estilos en `styles/shared.css` (`.note-*`).

## v0.1.20
- **Nuevo (estructura)**: capa opcional **«bloque»** por encima del tema, para
  agrupar temas (p. ej. «Bloque 1», «Bloque 2»…). Contrato agnóstico: un tema
  declara `bloque` (una etiqueta `'Bloque 1'` o `{ id, label }`) y el SDK agrupa
  y etiqueta por él, **sin hardcodear nada**; si ningún tema trae `bloque`, no hay
  agrupación (100% retrocompatible). Aparece en las **cuatro superficies**:
  - **Hub**: los temas se agrupan bajo cabeceras de bloque.
  - **Buscador**: las migas incluyen el bloque («Bloque 1 › Tema 4 › …») y el
    nombre del bloque es **buscable** (encuentra los temas de ese bloque).
  - **Examen**: cabecera de bloque con **checkbox** que marca/desmarca todos sus
    temas (con estado indeterminado), por encima de la agrupación por tema.
  - **Desplegable de Temas**: los temas se listan bajo su bloque.
  - Helpers nuevos en el registry: `bloqueOf(tema)`, `hasBloques()`,
    `groupedTemas()`. Cambios en `registry.js`, `core/content-index.js`,
    `views/{temario,tema,examen}.js` y `styles/{hub,exam,shared}.css`.

## v0.1.19
- **Fix (móvil)**: el **marcapáginas de tela** (la cinta vertical) tapaba el
  texto en el móvil, donde el contenido va a todo el ancho (la cinta de 56px
  caía sobre la columna de lectura). Ahora en ≤560px la cinta se **estrecha a
  22px y se pega al canto derecho** (`right:-4px`), quedando en el margen sin
  solaparse con el texto de las tarjetas. Se hace con `preserveAspectRatio=none`
  en el SVG: la cinta solo se **comprime en horizontal**, conserva su altura
  (baja hasta la tarjeta marcada) y **la animación verlet de caída/ondulación
  sigue intacta**. Además se desvanece al abrir un panel lateral. El clic sigue
  saltando al marcador. En tablet/escritorio, sin cambios (56px). Solo
  `core/bookmark.js` (atributo del SVG) + `styles/shared.css`.

## v0.1.18
- **Fix (móvil)**: el desplegable de **Opciones** dejaba ver los chips de «En
  esta página» por encima. Causa: en ≤560px `.controls` pasaba a
  `position:static`, que destruía su contexto de apilamiento (z-index:30) y el
  popup (z-index:40, dentro) dejaba de dominar a los chips (que quedan detrás en
  el DOM). Ahora `.controls` usa `position:relative` en móvil (sigue sin ser
  sticky, pero conserva el contexto), así el popup los tapa.
- **Fix (móvil)**: el **modo tablet** ya no se activa en teléfonos. El modo
  agranda tipografías/layout (pensado para tablets); en un teléfono la
  preferencia guardada (`ce-tablet-mode=1`) lo dejaba oversized. Ahora
  `applyTabletMode`/`bindTabletButton` sólo aplican la clase `tablet-mode` si el
  ancho es >600px (reevaluado al redimensionar/rotar), y el botón «Modo tablet»
  se oculta/deshabilita en teléfono. La preferencia se conserva para cuando se
  abra en una tablet o escritorio.

## v0.1.17
- **Mejora (móvil)**: ergonomía táctil en pantallas ≤560px. Los objetivos de
  pulsación pequeños suben a un tamaño cómodo (≈44px): botones de icono de la
  barra (🔖🖍️🔍), la estrella de «marcar importante» (`.mark-btn`, SVG 17→20px +
  padding), los `.btn` en general (min-height 42px) y los chips de salto de
  sección (`.chip`, más padding). Padding lateral del `.wrap` a 16px en móvil
  para ganar ancho. Solo CSS en `styles/shared.css` (media query existente);
  cero cambios de markup, lo heredan todas las apps.

## v0.1.16
- **Mejora (UI)**: el **desplegable de Temas** muestra cada tema como
  «Tema N — Título» y, debajo, sus **bloques/secciones** (las labels de sus
  `chips`) separados por «·» y con **ellipsis** si no caben. Antes solo se veía
  el título («Estructura de datos») aunque el tema tuviera varios bloques.
  Cambio en `views/tema.js` (genérico: usa los chips del manifiesto; si un tema
  no tiene chips, cae a su `descripcion`).

## v0.1.15
- **Cambio (UI)**: el acceso al buscador en la **barra del tema** pasa de un
  icono 🔍 suelto a una **barra de búsqueda** (caja tipo input con lupa,
  «Buscar en el temario…» y atajo `⌘K`), **centrada** entre los dos grupos de
  navegación (izquierda: Temario/Temas · derecha: Examen/marcar/subrayar/
  Opciones), que reparten peso a partes iguales. Sigue abriendo el mismo overlay.
  En pantallas estrechas la barra baja a una **fila propia** a lo ancho. Coherente
  con la barra de búsqueda del hub. Cambios en `views/tema.js` y `styles/search.css`.

## v0.1.14
- **Fix (rendimiento)**: el **precalentado del índice** del buscador ya no
  bloquea el hilo principal al arrancar. Antes se construía el índice entero de
  golpe en un único hueco de inactividad (renderizaba los N temas seguidos), lo
  que en apps con temas de contenido pesado (p. ej. Legislación) podía congelar
  la UI varios segundos. Ahora es **incremental**: `warmIndex()` indexa **un
  tema por hueco de inactividad**, cediendo el hilo entre temas, así que ningún
  bloqueo supera el coste de renderizar un solo tema.
  - `buildIndex()` se conserva como camino **síncrono de respaldo** (si el
    usuario busca antes de terminar el precalentado, se completa de una vez); en
    cuanto está el índice, `warmIndex` se detiene. Nueva API: `warmIndex`.
  - El overlay (`search-ui.js`) llama a `warmIndex` en vez de `buildIndex`.

## v0.1.13
- **Nuevo**: **buscador global** genérico (🔍 en la barra del tema y en el hub,
  atajo `⌘/Ctrl+K` y `/`). Aprovecha la **estructura de contenido común** del
  SDK (bandas `.band`, tarjetas `.node/.card` con `.name`/`.desc`) que producen
  todas las apps: renderiza cada tema en un contenedor **desmontado** (sin cargar
  imágenes ni forzar layout) y saca un índice de "puntos" buscables con su tema,
  número de esquema y ancla para deep-link. 100% agnóstico de la asignatura, así
  que Legislación (u otras) lo heredan sin tocar contenido.
  - Búsqueda por **concepto** (título y cuerpo), por **número de punto** (5.9,
    4.3…) y con **tolerancia a erratas** (Jaro-Winkler: «djistrak»→Dijkstra).
  - Overlay tipo paleta de comandos: resultados rankeados con Tema · nº · título
    · migaja · fragmento; teclado ↑↓/↵/Esc; clic o ↵ salta al punto
    (`#/tema/<id>/<ancla>`, abre el desplegable si el ancla está dentro).
  - El índice se **precalienta** en inactividad tras cargar la app → 1ª búsqueda
    instantánea. API: `openSearch`, `searchContent`, `buildIndex`, `invalidateIndex`.
- **Módulos**: `core/content-index.js` (índice+scorer), `core/search-ui.js`
  (overlay), `styles/search.css`. Montado en `createApp` (`mountSearch`).

## v0.1.12
- **Fix**: la paleta de subrayado no se cerraba con ✕ / 🖍️ / Esc. Sí se llamaba
  a desactivar (ponía el atributo `hidden`), pero `.hl-palette{display:flex}`
  pisaba el `display:none` del atributo. Añadido `.hl-palette[hidden]{display:none}`.

## v0.1.11
- **Nuevo**: herramienta de **subrayado** de texto (🖍️ en la barra del tema).
  Paleta flotante ("chuleta") con colores y su **significado configurable**;
  selección **orgánica** (el texto se tiñe del color activo al arrastrar,
  reemplaza el azul del navegador); **goma** de borrar (arrastrar o clic sobre un
  subrayado lo quita); recolorear con un clic; ✕/🖍️/Esc para desactivar.
  Persiste por tema (`tai-highlights`), anclando al `id`/`data-mark-id` más
  cercano + offsets de carácter (con fallback al contenedor del tema), y se
  reaplica tras cada render. API: `bindHighlighting`, `applyHighlightsInto`,
  `toggleHighlight`, `registerHighlightButton`, `getHighlightColors`/`set…`.
  CSS `highlight.css`.
- **Nuevo**: **copia de seguridad** de anotaciones (Opciones → Exportar /
  Importar copia). Vuelca TODAS las claves de localStorage a un JSON que el
  usuario guarda y restaura en cualquier navegador/dispositivo (sin backend);
  red de seguridad frente a la fragilidad de localStorage. API: `exportBackup`,
  `importBackup`, `buildBackup`, `applyBackup`.

## v0.1.10
- **Nuevo**: el **examen se elige por TEMA**, no por bloque suelto. El setup
  agrupa los bloques bajo cada tema (checkbox de tema que marca/desmarca todos
  sus bloques, con estado *indeterminado* si hay selección parcial) y cada tema
  es **expandible** para elegir bloques concretos. Además, al entrar al examen
  desde la página de un tema (`#/examen/<temaId>`) se **preselecciona solo ese
  tema** (los demás quedan sin marcar pero se pueden añadir). Router: `#/examen`
  admite `/<temaId>`; el enlace "Examen" de la barra del tema lo incluye. La
  etiqueta de tema usa su número real (de la `k`). Genérico (agrupa por los
  `bloques` de cada tema del registry).

## v0.1.9
- **Nuevo**: motor de **infografías de cierre** de título/sección, data-driven.
  `renderInfographic(spec)` / `renderInfographicInto(el, spec)` montan un recap
  visual (cabecera con ilustración SVG propia + bloques tipados: `attrs`,
  `icons`, `steps`, `flows`, `banner`) teñido por `--info-accent` (cae a
  `--tema-accent`). Catálogo de iconos de línea `INFO_ICONS` (ampliable con SVG
  en crudo por ítem) y separador de `flows` configurable (`card.sep`, por
  defecto `→`). CSS nuevo `styles/infographic.css`. En legislación se usa para
  una infografía por título al final de cada tema (Título I, Corona, Cortes,
  TC, Defensor, Gobierno y relaciones con las Cortes).

## v0.1.8
- **Nuevo**: "marcar como importante" bloques de contenido. Una estrella ★ en
  cada tarjeta (`.card`), bloque de sección (`.art-block`) y banda/título
  (`.band[id]`); al marcar, el bloque se resalta con el acento y el estado se
  guarda por tema (localStorage `tai-marks`), reaplicándose al re-renderizar.
  Genérico: en legislación son artículos, secciones o títulos. API:
  `bindMarks(root, temaId)`, `markButton`, `isMarked`, `toggleMark`, `markedIds`.

## v0.1.7
- **Fix**: el desplegable de temas del navbar numeraba por posición (`Tema 1`,
  `Tema 2`…) en vez del número real del tema. Ahora toma el número de la `k` del
  manifiesto (p.ej. `"Tema 2 · …"` → `Tema 2`) y cae a la posición solo si no lo
  encuentra. Retrocompatible: apps con temas 1..N correlativos no cambian.
  Necesario para asignaturas cuyos temas no empiezan en 1 (p.ej. TAI: temas 2 y 3).

## v0.1.6
- **Fix**: destello de cinta recta antes de la animación del marcapáginas. El
  `ResizeObserver` disparaba `reposition()` al colocar y (herencia del rebote)
  re-renderizaba la cinta recta, pisando el primer frame. Ahora `reposition`
  solo endereza en reposo (`!raf`), nunca durante la animación.

## v0.1.5
- Marcapáginas, estilo "yo-yo": la cinta arranca **enrollada en espiral
  (caracol)** arriba y se desenrolla cayendo de arriba abajo (~2,2 s), lento,
  hasta quedar recta (reemplaza el rebote vertical de v0.1.4). Etiqueta del
  panel: "Yo-yo".

## v0.1.4
- Marcapáginas "muelle" pasa a **rebote vertical** (resorte): la punta cae, se
  pasa de largo y rebota arriba/abajo, sin balanceo lateral. Salto acotado a
  ~220px. (Sustituido en v0.1.5.)

## v0.1.3
- Marcapáginas con **dos estilos de animación** seleccionables (ajuste
  persistido `tai-bookmark-anim`) + **panel lateral de ajustes** que se abre
  desde Opciones → "Marcapáginas…". API: `getBookmarkAnim`/`setBookmarkAnim`/
  `previewBookmarkAnim`, `openBookmarkSettings`.

## v0.1.2
- Marcapáginas "cuerda" **flexible**: contorno con curvas bézier (Catmull-Rom)
  desplazando cada vértice por la perpendicular + arranque con onda lateral →
  se dobla como tela, no como un palo. Amplitud acotada con la longitud.

## v0.1.1
- Marcapáginas: física de cuerda por **vértices (verlet)** en vez del muelle por
  transform. (Refinado en v0.1.2.)

## v0.1.0
- **Primera versión.** Núcleo extraído de la app de Legislación a un SDK
  agnóstico de asignatura: shell + router, motor de examen (con IA vía proxy),
  minijuegos, marcapáginas, paneles y sistema de diseño (tipografía, tarjetas,
  bandas, rail). API `createApp(appConfig, TEMAS)` + helpers de render. Contrato
  de tema neutral (`sections`/`source`/`labelFor`/`keySplit`/`specialTags`).
  Frontera limpia (0 legislación en el SDK); `examples/starter` como plantilla.
