# Ejemplos pulsables — cómo enseñar el resultado de lo que se nombra

Esta guía es la **regla de trabajo** para los temas técnicos: cualquier cosa que el
temario nombre como código (una etiqueta, una propiedad, un selector, un método, una
cláusula SQL, un comando) se puede pulsar y enseña **qué hace**, no solo cómo se escribe.

Se aplica a temas en los que el alumno tiene que *ver* el efecto para entenderlo
(HTML/CSS/JS, SQL, Java, redes…). En un tema de teoría pura no hace falta.

## 1. La regla

Un tema técnico **no está terminado** hasta que cada término de código que aparece en
sus tarjetas tiene su ejemplo, igual que no lo está sin láminas. El encargo «añade el
tema» incluye esto.

Orden de trabajo que funcionó (Tema 7 de TAI, dic-2026):

1. **Inventariar** todo el código que nombra el tema: etiquetas, propiedades, selectores,
   métodos, atributos. Es una lista cerrada; no se improvisa mientras se escribe.
2. **Repartir** el inventario entre quien redacta, por bloques, para que cada redactor
   pruebe su parte en el navegador o en el motor correspondiente.
3. **Escribir** cada ejemplo con datos de verdad: lo que se pinta lo pinta el
   navegador (o el motor), no una captura.
4. **Revisar con capturas** lo que cambia visualmente. Aquí aparecen las afirmaciones
   de las tarjetas que el navegador desmiente (ver §5).
5. **Repasar lo que falte**: buscar código nombrado sin muestra y decidir si le toca o si
   es deliberadamente sin ejemplo.

## 2. Qué forma tiene el ejemplo

La forma depende de lo que se enseña. No se usa la misma para todo.

| Lo que se enseña | Forma del ejemplo |
|---|---|
| Un elemento o un estilo en web | Página pintada en una ventana aislada, con el código debajo |
| Una propiedad CSS con varios valores | Varios paneles con el mismo HTML y distinto CSS, para comparar |
| Un comportamiento de JavaScript | Página con el código y su `console.log` en una consola bajo el resultado |
| Una consulta SQL | El laboratorio de SQL del tema (datos de prueba y resultado), no una ventana de web |
| Java o un lenguaje sin navegador | Editor de solo lectura con el resultado de la ejecución |

Una muestra **no es el temario**: el código de muestra es propio y puede ser mínimo.
Lo que sí tiene que ser exacto es lo que la muestra afirma.

## 3. Cómo se escribe una muestra

Cada muestra es una entrada de un diccionario. La clave es el **texto exacto** del
`<code>` de la tarjeta que la abre:

```js
{ claves: ['<table>'],           // textos exactos de los <code> que la abren
  titulo: 'Tabla de datos',      // qué es, en pocas palabras
  html: '<table>…</table>',      // lo que se pinta
  css: 'table{border-collapse:collapse}',
  nota: 'Cada <code>&lt;tr&gt;</code> es una fila.',  // 1-2 frases; se admite <b> y <code>
  // opcional: paneles para comparar 2-3 casos (html/css/js de arriba son comunes)
  // opcional: codigo para enseñar si no es el que se pinta
  // opcional: sinCodigo: true, solo resultado
}
```

Reglas que se incumplieron y costaron una revisión:

- **La clave es el texto exacto**, con sus espacios. Una clave que no coincide no se
  marca: el ejemplo existe y nadie lo encuentra.
- **La misma palabra puede significar cosas distintas** según el lenguaje (`width` como
  atributo de HTML y como propiedad de CSS; `>` como selector y como operador). Por eso
  la búsqueda va por la parte del tema donde está el código, no solo por el texto.
- **Una etiqueta suelta** (`<tabla>`) busca en HTML salvo en XML, donde las etiquetas
  son del documento de datos.
- **Los ejemplos con `@media`** tienen un ancho fijo (`ancho`): la ventana lo encoge
  entero para caber, sin reflujo.

## 4. Lo que hace la ventana (comportamientos que el alumno espera)

Estos comportamientos **no son obvios** y cada uno apareció como un fallo en la práctica.
Un ejemplo pulsable los tiene todos o no es utilizable.

**Apertura y cierre**
- Se abre con el ratón y con el teclado (Enter o Espacio sobre el código).
- Cierra con Escape, con el botón ✕, o pulsando el fondo. Pulsar el fondo solo cierra si
  el gesto **empieza** en el fondo: seleccionar código y soltar fuera no cierra.
- **«Atrás» del navegador cierra la ventana** en vez de sacar al alumno del tema. Para
  eso, abrirla añade una entrada al historial, y cerrarla de otra forma la retira.
- Cambiar de tema o de página con la ventana abierta la cierra.

**Convivencia con el resto de la página**
- Un código marcado no debe chocar con **subrayar** (seleccionar texto para subrayar),
  con **quitar un subrayado**, con **colocar el marcapáginas**, ni con el **modo repaso**
  (en repaso, primero se revela la tarjeta). El clic en esos casos lo gana la función de
  la página, no la muestra.
- Escape cierra **esta** ventana y nada de lo que haya debajo.
- Los atajos de la página no actúan mientras se está dentro de la ventana.

**Teclado y foco**
- El foco entra en la ventana y no sale por Tab: da la vuelta dentro.
- Las flechas y AvPág mueven la ventana, no la página de debajo.
- Al cerrar, el foco vuelve al código que la abrió.

**Rendimiento**
- La ventana es una **capa propia** en el cuerpo de la página, **no un `<dialog>` modal**.
  `showModal()` vuelve inerte todo el documento, y en un tema de muchos elementos tarda
  cerca de medio segundo en abrir y lo mismo en cerrar. Medido: 0,4 s en un tema de
  37.000 elementos.

**Ejecución del ejemplo**
- El ejemplo corre aislado (`sandbox` sin `same-origin`): no ve el sitio ni sus datos.
- Un `console.log` se ve en una consola bajo el resultado.
- Enviar un formulario **no navega**: se enseña qué se enviaría. Pulsar un enlace externo
  tampoco navega: se enseña a dónde iría.
- Un error del ejemplo se muestra en la consola de la muestra, no en la página.

## 5. Las afirmaciones de la tarjeta, contra el navegador

Una muestra puede desmentir lo que dice la tarjeta. Pasó en el Tema 7 con
`vertical-align` en un párrafo, el borde de `:checked`, `keypress` en Edge, `readyState 2`
en JavaScript y una etiqueta `<blink>`.

Regla: **si el ejemplo contradice la tarjeta, no se corrige en silencio**. Se anota y se
decide con quien redacta el tema, porque puede ser un matiz del temario y no un error.

## 6. Lista de comprobación antes de dar el tema por bueno

- [ ] Todo el código nombrado en las tarjetas tiene muestra o está marcado como sin ejemplo a propósito.
- [ ] Cada clave coincide con el `<code>` exacto (espacios y mayúsculas incluidos).
- [ ] Las muestras de la misma palabra en distintos lenguajes no se mezclan.
- [ ] La ventana cierra con Escape, con ✕, con el fondo y con «Atrás».
- [ ] Pulsar código no choca con subrayar, quitar subrayado, marcapáginas ni repaso.
- [ ] El foco da la vuelta dentro de la ventana y vuelve al código al cerrar.
- [ ] Abrir y cerrar en un tema grande no se nota lento.
- [ ] Un formulario o un enlace dentro del ejemplo no navega.
- [ ] Ninguna afirmación de la tarjeta contradice lo que pinta el navegador (o se ha anotado).
- [ ] Revisado a 375 px y en escritorio.

## 7. Dónde está hoy

Hoy el motor de la ventana vive en la app del Tema 7 de TAI, no en el SDK: es su
`muestras.js` y sus diccionarios. Moverlo al SDK es un paso posterior, y se hará cuando
haya un segundo tema que lo use (hoy solo el Tema 7 lo necesita para HTML, CSS y JS).
Mientras tanto, otro tema técnico que quiera esto lo hace con el mismo formato y los
mismos comportamientos de la §4.
