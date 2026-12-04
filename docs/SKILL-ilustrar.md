# SKILL · Ilustrar un tema con calidad de editorial

> **Esta pasada es parte de crear un tema, no un extra.** Un tema con el texto
> escrito y sin ilustrar **no está terminado**, aunque nadie haya pedido dibujos.
> El nivel por defecto es el de **un libro de texto de editorial**, no el de un
> esquema hecho para salir del paso.
>
> Es **agnóstica de materia**. Vale igual para un articulado que para un tema de
> redes: cambian los ejemplos, no el método.

## 0. El nivel exigido

Mira estas tres imágenes **antes de dibujar nada**. Son el suelo, no el techo:

| Imagen | Qué enseña del estándar |
|---|---|
| [`laminas-referencia/objeto-3d-h.webp`](laminas-referencia/objeto-3d-h.webp) | el objeto real con volumen y materiales; el mismo objeto repetido en sus cuatro variantes |
| [`laminas-referencia/escena-svg-h.webp`](laminas-referencia/escena-svg-h.webp) | una escena completa en SVG isométrico, con un detalle ampliado y las medidas acotadas sobre el dibujo |
| [`laminas-referencia/vertical-v.webp`](laminas-referencia/vertical-v.webp) | la composición de móvil: recompuesta en columna, no encogida |

Una **lámina** cumple todo esto:

- Dibuja **la cosa**: aparatos, cortes, edificios, personas, documentos, un plano.
  Reconocible sin leer los rótulos, con volumen, sombra suave y detalle.
- Enseña **una idea**, con título, subtítulo de una frase y un pie que empieza por
  **«Para el examen:»**.
- Rotula **sobre el dibujo**, con líneas de guía finas terminadas en punto.
- Usa el color **con significado**, el mismo en toda la lámina.
- Cuando compara, repite **el mismo caso** en cada panel (los mismos tres
  usuarios, el mismo mensaje, el mismo byte).
- Dice las cosas en **lenguaje llano**, con las mismas palabras que la tarjeta.

No es una lámina, y no se entrega:

- **cajas con una palabra dentro unidas por flechas**;
- una fila de iconos o emojis haciendo de dibujo;
- **iconos de aparatos unidos por flechas, aunque tengan volumen**;
- el texto de la tarjeta repartido en recuadros de colores;
- una imagen generada por IA, o copiada del PDF o de internet.

**La prueba de los rótulos.** Tapa mentalmente todo el texto. Si los paneles
quedan indistinguibles, o lo que queda son dos dibujos genéricos unidos por
flechas y repetidos, no es una lámina. O falta dibujar **lo que ocurre dentro**
(el dato en tránsito, el estado de la memoria cambiando, la pieza que se mueve) o
era una tabla. Un dibujo repetido sin cambiar no enseña nada.

**Materias sin objeto físico** (derecho, organización, gestión). Una institución
dibujada como un edificio o un grupo de personas es un icono, no «la cosa». Sí
son dibujo: **lo que se cuenta** (cien escaños y los que faltan), un **documento
con sus partes**, un **eje de tiempo a escala**, un recorrido con ramas que no
caben en una fila. Si no hay nada de eso, es tabla o es nada: en un articulado lo
normal es que casi todo acabe ahí, y eso es un buen resultado.

> **De dónde sale esto.** Un tema de redes se entregó con sus conceptos en cajas y
> flechas. Funcionaba, pasaba `verify` y nadie lo habría reportado como fallo. La
> respuesta del usuario fue: *«esto es muy básico; busco la calidad de una
> editorial»*. Las 31 láminas que lo sustituyeron son el nivel de arriba. Un
> dibujo pobre es un **fallo sin síntoma**: solo lo ve quien estudia.

**No todo es una lámina.** Elegir bien el medio también es parte del estándar:

| Lo que hay que enseñar | Medio |
|---|---|
| un objeto, una estructura, un recorrido, una escena, una comparación que se *ve* | **lámina** |
| filas y columnas de datos (categorías, generaciones, plazos, versiones) | **tabla HTML**: se busca, se subraya y reflota sola |
| un proceso que el lector necesita recorrer a su ritmo | **simulación** con `mountStepper`, `preset: 'deck'`: Anterior y Siguiente, sin reproducción automática |
| nada que el texto no diga ya | **nada** |

Si la «lámina» te sale como texto en recuadros, la respuesta es una de dos: era
una tabla, o todavía no has pensado qué objeto o qué caso hay que dibujar.

**Regla de precedencia.** Dos o más casos descritos por dos o más atributos son
**una tabla**, aunque dentro de cada caso haya un orden (el orden va como columna
o numeración). «Un proceso con orden pide recorrido» vale para **un** proceso, no
para comparar tres.

## 1. El orden de trabajo

1. **Mira las imágenes de la fuente.** Extrae las del PDF (PyMuPDF) y haz una hoja
   de contactos. No se copian: dicen **qué conceptos** el autor consideró que
   necesitaban dibujo. Una lista hecha de memoria se queda corta siempre. Si no
   hay PDF o no trae imágenes, dilo: la lista sale entonces del texto y del banco
   de preguntas, y es menos fiable.
2. **Audita punto por punto** (§2) y deja una tabla: punto · la frase que no se
   puede saber leyendo · medio · texto suficiente o frase que falta · figura que
   ya hay y qué se hace con ella (conservar, sustituir, retirar) · imágenes de la
   fuente. Con sus «nada» razonados. El recuento se hace sobre puntos.
3. **Muestras.** Dos o tres láminas de las más distintas entre sí, **ya pasadas
   por las dos revisiones de §4**. Si es la primera vez en este curso, o un tipo
   de dibujo que el usuario no ha visto, **enséñalas y espera el visto bueno**.
   Con el estilo ya aprobado, sigue.
4. **Produce el resto**, cada una en sus dos composiciones (§3).
5. **Dos revisiones** del conjunto, con ojos que no son los del autor (§4).
6. **Mira tú el conjunto** en una hoja de contactos (`kit.py hoja`).
7. **Integra** (§5) y **comprueba en el navegador** a 375 px y en escritorio.
8. **Di lo que quedó flojo.** Qué tarjetas van sin figura y por qué, qué dibujos
   son esquemáticos, qué errores tenía la fuente.

El alcance es **el tema entero**. Ilustrar tres tarjetas vistosas y dejar el resto
como estaba no es esta pasada.

## 2. La auditoría: qué hay que ilustrar

Se hace **después de escribir** el tema. Mientras redactas todo parece claro,
porque acabas de entenderlo tú; estos fallos solo aparecen releyendo.

Por cada punto del temario, una sola pregunta:

> **¿Qué exactamente no se puede saber leyendo solo este texto?**

Si la respuesta no cabe en **una frase concreta**, no hay nada que ilustrar. La
auditoría tiene que poder decir **que no**: si propone una figura para cada punto,
está decorando. Y si cabe en una frase, esa frase es el **encargo** de la figura.

- **Si la frase lleva una «y»** que une dos preguntas distintas, son dos láminas.
- **Antes de aprobar una lámina**, mira si la lección ya la dicen el `truco`, la
  `desc` o una tabla que esta misma auditoría propone. Si es así, es «nada» o una
  fila de esa tabla.
- **Si la lámina necesita un dato que la tarjeta no dice**, anota la frase y su
  respaldo (la fuente, el banco o un examen oficial) y **añádela a la tarjeta
  antes de dibujar**. Sin respaldo, es «nada». Los supuestos del ejemplo (cuántos
  datos, cuántos votos) se declaran como ejemplo en la propia lámina.

### Los modos de fallo, y qué composición pide cada uno

La composición **sale del fallo**, no del gusto:

| Síntoma en el texto | Qué falta | Composición que lo arregla |
|---|---|---|
| Se nombra algo físico o con partes que el lector **no ha tenido en la mano** | verlo | **el objeto**, en corte o despiece, rotulado |
| Una **proporción o porcentaje** sin decir sobre qué conjunto | el referente | **parte / todo**, con el total rotulado |
| **Dos categorías que se confunden** | la frontera | **dos escenas y el criterio** que las separa, escrito en la línea |
| Una **lista larga** que puedes memorizar y aun así fallar | el discriminador | **criba o dos columnas**, con la palabra que decide destacada |
| Una **serie de cifras** en la **misma unidad** | el patrón | **escala** con longitudes proporcionales al valor |
| Cifras que **parecen comparables y no lo son** | la unidad común | **la equivalencia en la propia fila, y el factor**; antes de cualquier escala, convertir |
| **Un término con varios significados** | el desambiguador | **tabla** «dónde lo lees / qué significa ahí» |
| **N casos que son el producto de dos ejes** | las dos preguntas | **matriz** con las preguntas en las cabeceras |
| Una **definición abstracta** | el dato | **el mismo caso concreto** en cada variante |
| Un **proceso con orden** o estados | la secuencia | **recorrido numerado** sobre la escena, o simulación |
| Una **jerarquía o composición** | la forma | **el conjunto en corte**: el edificio con sus plantas, la trama con sus campos |
| Una regla que **solo se entiende aplicándola** | la experiencia | **simulación**: se cambia una entrada y se ve el resultado |

La simulación es la más cara y la que más se abusa: solo se gana su coste cuando
**la lección aparece al mover algo**. Si enseña lo mismo que una lámina, haz la
lámina.

### La forma afirma por su cuenta

Cada composición trae una afirmación de fábrica: una **escala** dice «estas cifras
son comparables»; una **tarta**, «este es el total»; una **matriz**, «los ejes son
independientes»; **dos zonas**, «todo cae a un lado o al otro». Y un dibujo afirma
además **cuántos** hay, **en qué orden** van y **quién recibe** cada cosa.

Si la afirmación es falsa, la figura miente **con aspecto de rigor**. Una columna
«Velocidad» que mezclaba gigabits y gigabytes habría dibujado la mentira a escala;
una tarta rotulada como el total que solo contenía una parte se leyó como el total
aunque el párrafo de debajo lo desmentía. **Un texto no corrige lo que la forma
afirma**: se arregla la forma o se elige otra.

### Cómo saber si ha funcionado

1. **Enuncia la frase**: «después de ver esto se sabe que ___». Si no puedes, es
   decoración.
2. **Enseña el dato, no lo nombres.** Si la tarjeta dice «cinco principios» y la
   figura dice «5 principios», sobra.
3. **Quita una parte.** Si la lección no cambia, era adorno.
4. **Trae el contraejemplo** cuando lo haya: el caso que *no* cumple enseña más.
5. **Contrasta contra el banco de preguntas.** Lo bonito de dibujar y lo que cae
   no siempre coinciden.
6. **Números redondos** en los ejemplos, y declarados como ejemplo.

## 3. Cómo se hace una lámina

### Dos composiciones, medidas

La ficha mide unos **859 px** en escritorio y **287 px** en un móvil de 375. Una
sola imagen no sirve para las dos.

| | Horizontal `-h` | Vertical `-v` |
|---|---|---|
| Lienzo | 1600 × 1000 | 640 × alto libre |
| Se ve a | ~860 px (×0,54) | ~287 px (×0,45) |
| Rótulos | 24–28 px | 28–30 px |
| Mínimo | **20 px** | **25 px** |
| Alto | fijo | ideal 900–1500, máximo 1900 |
| Fichero | WebP de 1440 px | WebP de 800 px |

La vertical **no es la horizontal encogida**: se recompone en una columna. Con SVG,
las unidades son píxeles de lienzo si el `viewBox` mide lo que el hueco útil:
**1456 × unos 650** en horizontal (menos alto si el pie lleva nota o el
subtítulo ocupa dos líneas) y **592 de ancho** en vertical.

La vertical **conserva todos los dibujos, datos y rótulos** de la horizontal:
cambiar un dibujo por un rótulo o una barra de color no es recomponer. Si no cabe
legible, **parte la lámina en dos**; no reduzcas la letra. Por encima de 1500 px
de alto hay que partirla o decir por qué no.

### Reglas de dibujo

- **Color con significado, nombrado en cada composición** y donde aparece, mejor
  que en una leyenda aparte. Si hacen falta más de tres o cuatro, sobran estados
  o paneles. Dos estados que haya que distinguir no van solo en rojo y verde.
- Todo dibujo auxiliar mide **al menos 160 px** de lienzo en horizontal y
  **contiene la cosa que nombra** (el que dice «cabezal» dibuja un cabezal).
- Guías **cortas**, con un codo como mucho, que terminan en la pieza y empiezan
  pegadas a su rótulo, sin atravesar otra cosa (`kit.guia` lo hace).
- Ningún rótulo pegado a un dibujo (menos de 8 px). Lo translúcido no tiñe piezas
  ajenas. No hay trazos sin significado.
- En direccionamientos, codificaciones, recuentos y fórmulas, el caso lleva **sus
  valores escritos** en cada variante. Una pregunta sin respuesta no es un
  ejemplo.

Peso orientativo: menos de 130 KB por fichero. Si las medidas de la ficha cambian
en el SDK, vuelve a medirlas antes de dibujar.

### Con qué se dibuja

- **SVG generado desde un script**, el camino normal. Las posiciones se
  **calculan** (ondas, rayos, retardos, ángulos), no se colocan a ojo: así lo que
  el dibujo da a entender es cierto. La perspectiva isométrica da volumen barato.
- **3D (Blender, en CPU)** cuando la forma o el material **son la lección**: un
  cable pelado, un conector, un aparato abierto. Se renderiza el objeto y los
  rótulos se ponen encima.

Los generadores se **guardan en el repositorio de la app** (por ejemplo en
`tools/laminas/<tema>/`), con rutas relativas al propio script. Una lámina que no
se puede regenerar no se puede corregir.

### El kit

`scripts/laminas/kit.py` pone el marco, exporta con un navegador sin interfaz y
dice lo que puede medir. Necesita **Python 3 con Pillow** (`pip install pillow`) y
Edge, Chrome o Chromium (si no los encuentra, variable `LAMINAS_NAVEGADOR`). Si en
tu entorno no se puede ejecutar, el tema queda **sin terminar**: dilo y entrega la
auditoría.

```python
# tools/laminas/<tema>/mi-lamina.py
import sys
from pathlib import Path
sys.dont_write_bytecode = True      # no dejar __pycache__ en node_modules
APP = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(APP / 'node_modules/apuntes-sdk/scripts/laminas'))
import kit

OBRA = str(APP / 'obra' / 'mi-lamina')
comun = dict(num='3.2', titulo='…', subtitulo='…', pie='<b>Para el examen:</b> …')

h = kit.exportar(OBRA, 'mi-lamina', fmt='h',
                 cuerpo='<svg viewBox="0 0 1456 650">…</svg>', **comun)
v = kit.exportar(OBRA, 'mi-lamina', fmt='v',
                 cuerpo='<svg viewBox="0 0 592 900">…</svg>', **comun)

for informe in (h, v):
    print(informe['png'], informe['avisos'])   # vacío = nada medible
    kit.miniatura(informe['png'])              # como se ve en la ficha
print(kit.comparar(h, v))                      # palabras que solo están en una
```

`titulo`, `subtitulo`, `cuerpo` y `pie` son HTML (`&lt;`, `&amp;`).

**Un informe limpio no es una lámina buena.** No ve texto tapado por un dibujo,
dibujos irreconocibles ni datos falsos. **Abre cada PNG y míralo**, y mira la
miniatura de la vertical.

El número de figura es `<tema>.<orden de aparición>`. Los PNG y HTML intermedios
se quedan en una carpeta `obra/` sin versionar; a `public/laminas/<tema>/` van
solo los `.webp`. La lámina lleva su fondo claro también en modo oscuro: es una
página impresa dentro de la app.

**Un informe limpio no es una lámina buena.** No ve líneas que cruzan rótulos,
dibujos irreconocibles ni datos falsos. **Abre cada PNG y míralo**, y mira la
miniatura de la vertical.

### El contenido

- Solo lo que dice el temario. Una lámina no es sitio para ampliar.
- Cada dato de la lámina está **también en el texto de la tarjeta**: dentro de una
  imagen no se busca ni se subraya.
- Si la fuente se equivoca (una cifra, una atribución), **no lo reproduzcas** y
  pon un aviso visible junto a la figura.
- Al corregir, no cueles jerga que el temario no usa.

## 4. Las dos revisiones

El autor no ve sus errores. Van **dos pasadas distintas**, cada una con un revisor
que no ha dibujado la lámina (otro agente, si tu entorno los permite; si no, tú
mismo, en una vuelta aparte y mirando las imágenes de nuevo).

**Maquetación — «el editor antes de imprenta».** Para cada lámina y cada
composición, abre el PNG y corrige:

- solapes, cortes, líneas que atraviesan texto, flechas que no apuntan a nada;
- guías que no llegan a su rótulo o pinchan otra pieza; dibujos que tapan texto;
- colores sin nombrar en alguna de las dos composiciones;
- huecos mal repartidos;
- dibujos que no se reconocen sin leer el rótulo;
- la vertical reducida a 287 px: ¿se lee la letra principal?

**Contenido — «el tribunal hostil».** Su trabajo es **refutar**, no aprobar:

- sentido de cada flecha y quién recibe cada cosa;
- **contar** lo dibujado contra lo afirmado (bits, contactos, pasos, miembros),
  en cada vista por separado y comparando las vistas entre sí;
- título, subtítulo y pie contra el dibujo, panel por panel: si dice «cambia X»,
  X tiene que ser distinto entre paneles; lo que es hipótesis del ejemplo no se
  redacta como regla; cada figura jurídica o técnica va con su nombre completo;
- orden de colores, capas, fases y plazos; unidades y nombres de normas;
- causa y efecto en el orden correcto;
- que ninguna lámina contradiga una respuesta correcta del banco de preguntas;
- distinguir error de matiz opinable: se corrige lo falso o muy engañoso.

Errores reales que solo cazó la segunda, sobre láminas que ya habían pasado la
primera: un conector de ocho contactos dibujado con cinco; el ruido empezando
antes que el rayo que lo causa; un pie que decía «su par» señalando a otro; un
filtrado descrito como automático cuando depende del equipo.

Revisa por zonas y ampliando, no solo la imagen entera. **Si no hay otro revisor
que el autor, la entrega lo dice**: la autorrevisión ha dado por corregidas
láminas que seguían teniendo un corte, una guía rota y una afirmación falsa.

**Coste orientativo.** Un tema de 30 láminas rondó los 20 agentes, unos 5 millones
de tokens y 45 minutos. Repartido en lotes de 3 o 4 láminas por agente.

## 5. Integrar en la app

Las láminas **no se incrustan** en el HTML único: treinta pesan más que toda la
aplicación y se bajarían sin abrir el tema. Van en `public/laminas/<tema>/`, se
piden al acercarse y la ruta es **relativa** (como `base: './'`).

```bash
python node_modules/apuntes-sdk/scripts/laminas/kit.py manifiesto \
  public/laminas/<tema> alts.json src/temas/<tema>/laminas.js
```

Con láminas, **lo que se publica o se comparte es la carpeta `dist/` entera**: el
`index.html` suelto sigue abriendo, pero las imágenes salen rotas y nada avisa.

`alts.json` es `{"slug": "Figura 3.2. Qué muestra, en una o tres frases"}`. Falla
si a una lámina le falta una composición o el texto alternativo.

```js
import { LAMINAS } from './laminas.js';
const RUTA = 'laminas/<tema>/';
const medidas = (m) => ' width="' + m[0] + '" height="' + m[1] + '"';
const escapa = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

const lamina = (id) => {
  const l = LAMINAS[id];
  return '<picture class="lamina">'
    + '<source media="(max-width:700px)" srcset="' + RUTA + id + '-v.webp"' + medidas(l.v) + '>'
    + '<img src="' + RUTA + id + '-h.webp"' + medidas(l.h)
    + ' alt="' + escapa(l.alt) + '" loading="lazy" decoding="async">'
    + '</picture>';
};
```

```css
.lamina img{width:100%;height:auto;border-radius:10px;border:1px solid var(--line)}
```

- `width` y `height` reservan el hueco: sin ellos la página salta al llegar a una
  ficha.
- Si la app envuelve las imágenes (un visor con zoom), que envuelva el
  `<picture>` y no el `<img>`, o la composición de móvil deja de elegirse.
- En la tarjeta deja un hueco (`<div data-widget="…">`) y móntalo desde
  `renderContent`, como cualquier otra figura.

Las figuras que **sí** van en HTML o SVG en línea siguen las reglas de §9.2 del
contrato de autoría: el SVG en línea es para lo que tiene coordenadas y los
rótulos largos van fuera, porque el `viewBox` los encoge. Las láminas se libran
de eso porque tienen una composición medida para cada ancho.

## 6. Trampas caras, todas ocurridas

**Entregar sin mirar.** Las figuras que hubo que rehacer enteras se habían
entregado con las comprobaciones en verde y sin que nadie las mirara dibujadas.

**Una figura que no monta pasa `verify`.** Comprueba en el DOM que cada hueco
tiene dentro lo que debía —cuenta los elementos— y en la red que cada fichero
responde. Desconfía de los `replace` sobre código.

**Ilustrar algo que ya no está.** Al declarar `omitir` algo, busca qué figuras y
qué otras tarjetas se apoyaban en ello. `npm run verify` avisa
(`referencia-huerfana`) de las tarjetas, no de lo dibujado.

**Medir lo que no es.** El texto de un elemento oculto se lee igual con
`textContent`. Fija el viewport antes de medir: un panel sin dimensionar da anchos
que parecen un fallo de maquetación.

**Fuentes que mueren con la sesión.** Generadores con rutas a una carpeta temporal:
el día de la corrección no existen.

## Checklist

Las muestras cumplen todo salvo las líneas marcadas con *(tema entero)*.

- [ ] He mirado las imágenes de la fuente y las tres de referencia.
- [ ] He recorrido **todos** los puntos del tema, y la tabla de auditoría está
      completa, con los «nada» razonados.
- [ ] Cada lámina aguanta la prueba de los rótulos tapados.
- [ ] Nada que sea 2+ casos por 2+ atributos se ha dibujado en vez de tabular.
- [ ] Ninguna figura es cajas con flechas, iconos o texto en recuadros.
- [ ] Los datos en filas y columnas son tablas HTML, no imágenes.
- [ ] Cada lámina tiene composición horizontal **y** vertical, texto alternativo y
      su generador guardado en el repositorio.
- [ ] He **abierto cada PNG** y la miniatura de cada vertical.
- [ ] Pasadas la revisión de maquetación y la de contenido.
- [ ] Nada de lo dibujado falta en el texto de la tarjeta, ni lo contradice, ni
      contradice el banco de preguntas.
- [ ] *(tema entero)* Contados en el DOM los elementos; los ficheros responden;
      sin desbordes a **375 px y ~1100 px**.
- [ ] He dicho al usuario qué quedó sin figura o flojo.
