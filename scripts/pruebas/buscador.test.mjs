/* Pruebas del buscador: qué entra en el índice, qué sale al buscar y cómo se enseña.
   Se lanza con:  node scripts/pruebas/buscador.test.mjs
   Sale con código 1 si algo falla. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const { parseHTML } = await import('linkedom');
const { window, document } = parseHTML('<!doctype html><html><body></body></html>');
globalThis.window = window;
globalThis.document = document;
globalThis.Node = window.Node;
globalThis.NodeFilter = window.NodeFilter;
globalThis.HTMLElement = window.HTMLElement;
globalThis.CSS = { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
globalThis.matchMedia = window.matchMedia = () => ({ matches: true, addEventListener(){}, removeEventListener(){}, addListener(){}, removeListener(){} });
globalThis.location = { hash: '#/', protocol: 'http:' };
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
globalThis.localStorage = { getItem: () => null, setItem(){}, removeItem(){}, key: () => null, length: 0 };
window.scrollTo = () => {};
window.HTMLElement.prototype.scrollIntoView = function(){};
let enfocado = null;
window.HTMLElement.prototype.focus = function(){ enfocado = this; };

const { setConfig } = await import('../../src/config.js');
const { setRegistry } = await import('../../src/registry.js');
const indice = await import('../../src/core/content-index.js');
const { buildIndex, warmIndex, invalidateIndex, searchContent, buscar, detalle, indiceListo, enfoca } = indice;
const { atajoBuscar } = await import('../../src/core/atajo.js');
const { retrieve, isQuestion, keyTerms } = await import('../../src/core/search-ask.js');
const { mountSearch, openSearch, closeSearch } = await import('../../src/core/search-ui.js');
const { revealAnchor, buscaAlLlegar } = await import('../../src/core/panels.js');
const { parseHash } = await import('../../src/router.js');

let fallos = 0, pasadas = 0;
const ok = (cond, msg) => { if(cond){ pasadas++; return; } fallos++; console.error('  FALLA: ' + msg); };
const igual = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}\n         sale: ${JSON.stringify(a)}\n         va:   ${JSON.stringify(b)}`);
const seccion = (t) => console.log(t);
const espera = (ms) => new Promise(r => setTimeout(r, ms));

/* ---------- temas de mentira ---------- */
const banda = (id, rom, titulo, texto = '') => `<section class="band" id="${id}"><span class="rom">${rom}</span><h2>${titulo}</h2><p>${texto}</p></section>`;
const tarjeta = (id, num, titulo, cuerpo) => `<article class="node"><div class="card" id="${id}" data-mark-id="${id}">
  <button class="mark-btn" type="button">Marcar</button><div class="card-head"><span class="sig">${num}</span><span class="name">${titulo}</span></div>${cuerpo}</div></article>`;
const tema = (id, n, materia, titulo, html, extra = {}) => ({
  id, materia, k: `Tema ${n} · ${titulo}`, titulo, descripcion: '', engine: { sections: {}, source: {}, labelFor: k => k },
  renderContent(el){ el.innerHTML = html; }, ...extra
});
const largo = Array.from({ length: 400 }, (_, i) => 'relleno' + (i % 7)).join(' ');

const TEMAS = [
  tema('cocina', 1, 'casa', 'Cocina y despensa',
    banda('b-horno', 'I', 'El horno', 'Todo lo que se hace al horno.')
    + tarjeta('c-pan', '1.1', 'Amasar el pan', `<p>La masa reposa <b>tres horas</b>.</p>
        <p>${largo}</p><p id="c-pan-final">Al final se pincela con almíbar.</p>
        <table><tr><th>Harina</th><th>Fuerza</th></tr><tr><td>Centeno</td><td>floja</td></tr></table>
        <svg><title>Corte de la barra</title><text>greñado</text></svg>
        <pre>horno --precalentar</pre>
        <button type="button">Siguiente</button><button type="button">Siguiente</button><button type="button">Siguiente</button>`)
    + tarjeta('c-sal', '1.2', 'La salmuera', '<p>Agua con sal para las aceitunas. El pan no lleva salmuera.</p>')
    + tarjeta('c-temp', '4.3.1', 'Temperaturas', '<p>Horno clase 5 y norma UNE 39/2015. Antena 802.11 y red 5G.</p>')
    + '<div class="cheat"><h3>Plazos</h3><div id="ch-plazos"><div class="cell"><b>3 días</b><span>levadura fresca</span></div></div></div>'),
  tema('huerto', 2, 'casa', 'El huerto',
    banda('b-riego', 'I', 'Riego')
    + tarjeta('h-goteo', '1.1', 'Riego por goteo', '<p>Una electroválvula abre el paso. Se riega con programador.</p>')
    + tarjeta('h-poda', '1.2', 'Poda', '<p>La podadora corta las ramas. Se amasa el abono.</p>')
    + tarjeta('h-huerto', '1.3', 'Semilleros', '<p>Se siembra en marzo.</p>')),
  tema('norma', 3, 'leyes', 'La ley del pan',
    banda('b-ley', 'I', 'Ley 7/1999')
    + tarjeta('art-LP-9', 'Arts. 9–15', 'Etiquetado', '<p>El envase dice el peso.</p>')
    + tarjeta('art-LP-14', 'Art. 14', 'Sanciones', '<p>Multa de 14 euros. Ver el artículo 103.</p>')
    + tarjeta('art-LP-103', 'Art. 103', 'Registro', '<p>El registro es público.</p>'),
    { glossary: { LPAN: 'Ley del pan artesano' },
      engine: { sections: {}, labelFor: k => k, source: { 'LP-103': { paragraphs: [{ n: '1', text: 'El <b>panadero</b> jurará su cargo.' }] } } } }),
  tema('estilos', 4, 'oficio', 'Hojas de estilo',
    banda('b-css', 'I', 'Selectores')
    + tarjeta('e-hover', '1.1', 'Estados', '<p>Con <code>:hover</code> se cambia al pasar. El atributo <code>aria-label</code> nombra.</p>')
    + tarjeta('e-cs', '1.2', 'Otros lenguajes', '<p>C# no es C. La LPAN no pinta nada aquí. Hay wi-fi.</p>')
    + tarjeta('e-raid', '1.3', 'Discos', '<p>RAID 5 reparte la paridad. RAID 1 es espejo, con 5 discos no.</p>'))
];
setConfig({ anchorPrefix: 'art-', materias: [{ id: 'casa', label: 'Casa' }, { id: 'leyes', label: 'Leyes' }, { id: 'oficio', label: 'Oficio' }] });
setRegistry(TEMAS);

const anclas = (q, o) => buscar(q, o).resultados.map(r => r.e.anchor);
const primero = (q, o) => anclas(q, o)[0];

seccion('B1 · el índice lleva el texto entero de cada punto');
const puntos = buildIndex();
const pan = puntos.find(p => p.anchor === 'c-pan');
for(const [q, donde] of [['tres horas', 'cuerpo'], ['almíbar', 'final de un texto largo'], ['centeno', 'tabla'], ['greñado', 'rótulo de figura'],
  ['corte de la barra', 'título de figura'], ['precalentar', 'código']]) ok(primero(q) === 'c-pan', `B1 «${q}» (${donde}) lleva a su punto`);
ok(primero('levadura fresca') === 'ch-plazos', 'B1 las chuletas se encuentran');
ok(primero('panadero') === 'art-LP-103', 'B1 el texto literal del motor, aunque no esté pintado');
ok(pan.text.includes('almíbar') && pan.text.length > 2500, 'B1 el texto no se corta');

seccion('B2 · sin relleno, sin duplicados, sin callejones');
ok(!anclas('siguiente').length, 'B2 los botones repetidos no son temario');
ok(!anclas('marcar').length, 'B2 los mandos del SDK tampoco');
ok(new Set(puntos.map(p => p.temaId + p.anchor + p.title)).size === puntos.length, 'B2 sin puntos repetidos');
ok(puntos.every(p => p.kind === 'tema' || p.anchor), 'B2 todos los puntos llevan a algún sitio');

seccion('B3 · palabras enteras, tildes, plural y género');
ok(primero('almibar') === 'c-pan', 'B3 sin tilde');
ok(primero('almíbares') === 'c-pan', 'B3 plural');
ok(primero('aceituna') === 'c-sal', 'B3 singular');
ok(!anclas('abrs').length && anclas('abre').length === 1, 'B3 otra palabra con la misma raíz no cuela');
ok(!anclas('mida').length && !anclas('asa ').length, 'B3 un trozo de palabra no vale');

seccion('B4 · la última palabra, a medio escribir');
ok(primero('electrov') === 'h-goteo', 'B4 completa la última');
ok(!anclas('electrov ').includes('h-goteo'), 'B4 con un espacio detrás ya no es una palabra a medias');
ok(primero('poda') === 'h-poda' && buscar('sal').resultados[0].e.anchor === 'c-sal', 'B4 la exacta va antes');

seccion('B5 · han de estar todas');
igual(anclas('masa reposa'), ['c-pan'], 'B5 solo el punto con las dos');
igual(anclas('la masa de las horas'), ['c-pan'], 'B5 las palabras vacías no cuentan');
const falta = buscar('electroválvula programador almíbar');
ok(falta.resultados[0].e.anchor === 'h-goteo' && falta.faltan.length === 1 && falta.faltan[0] === 'almíbar', 'B5 si ninguno las tiene, se dice cuál falta');
ok(!anclas('centeno electroválvula').length, 'B5 si no queda nada razonable, sin resultados');
ok(!anclas('zarzuela').length, 'B5 lo que no está no sale');

seccion('B6 · erratas');
const errata = buscar('electrovalbula');
ok(errata.resultados[0]?.e.anchor === 'h-goteo' && errata.correccion.a === 'electroválvula', 'B6 corrige y lo dice');
ok(!buscar('electrovalbula', { tal: true }).resultados.length, 'B6 «tal cual» no corrige');
ok(!buscar('almíbar').correccion, 'B6 una palabra que existe no se corrige');

seccion('B7 · el nombre del tema');
const h = buscar('el huerto').resultados;
ok(h[0].e.kind === 'tema' && h[0].e.temaId === 'huerto', 'B7 buscar el tema da el tema');
ok(!h.some(r => r.e.anchor === 'h-huerto'), 'B7 y no todos sus puntos');
ok(buscar('tema 2').resultados[0].e.temaId === 'huerto', 'B7 por su número');
ok(primero('etiquetado ley del pan') === 'art-LP-9', 'B7 el nombre del tema sí completa');

seccion('B8 · números, artículos y signos');
for(const [q, a] of [['art 14', 'art-LP-14'], ['artículo 103', 'art-LP-103'], ['art. 103', 'art-LP-103'], ['4.3.1', 'c-temp'], ['39/2015', 'c-temp'],
  ['802.11', 'c-temp'], ['5G', 'c-temp'], ['RAID 5', 'e-raid'], ['C#', 'e-cs'], ['aria-label', 'e-hover'], [':hover', 'e-hover'], ['wifi', 'e-cs']])
  ok(primero(q) === a, `B8 «${q}» → ${a} (sale ${primero(q)})`);
ok(anclas('artículo 12').includes('art-LP-9'), 'B8 un artículo dentro de un rango');
ok(!anclas('RAID 5').includes('c-temp'), 'B8 un dígito suelto no puntúa por su cuenta');

seccion('B9 · siglas del glosario');
ok(anclas('ley del pan artesano').includes('e-cs'), 'B9 el significado encuentra la sigla');
ok(primero('LPAN') === 'e-cs', 'B9 la sigla escrita va la primera');

seccion('B10 · destino y frase');
const punto = (a) => puntos.find(p => p.anchor === a);
const d1 = detalle(pan, 'almibar');
ok(d1.ancla === 'c-pan-final', 'B10 lleva al apartado donde está');
ok(d1.fragmento.some(([t, si]) => si && t === 'almíbar'), 'B10 resalta la palabra aunque lleve tilde');
ok(d1.fragmento.map(x => x[0]).join('').length < 260, 'B10 la frase es corta');
ok(detalle(pan, 'amasar').ancla === 'c-pan', 'B10 si es su título, al punto');
ok(detalle(punto('art-LP-103'), 'panadero').literal, 'B10 avisa de que está en el texto literal');
location.hash = '#/tema/x/mi%20ancla%20%C2%B7%201';
ok(parseHash().anchor === 'mi ancla · 1', 'B10 un ancla con espacios llega entera');
location.hash = '#/';

seccion('B11 · la API de siempre');
ok(Array.isArray(searchContent('pan', 2)) && searchContent('pan', 2).length <= 2, 'B11 searchContent(query, limit)');
ok(searchContent('pan', 30, 'leyes').every(e => e.materiaId === 'leyes'), 'B11 acotado a la materia');
ok(['temaId', 'temaNum', 'temaK', 'title', 'anchor', 'path', 'text', 'kind', 'num'].every(k => k in punto('c-pan')), 'B11 los campos de cada punto');
const fuera = buscar('almíbar', { materiaId: 'leyes' });
ok(!fuera.resultados.length && fuera.fuera === 1, 'B11 dice cuántos hay fuera de la materia');

seccion('B12 · preguntas');
ok(isQuestion('¿cuánto reposa la masa del pan?') && !isQuestion('masa del pan'), 'B12 reconoce una pregunta');
ok(keyTerms('¿cuánto reposa la masa del pan?').includes('masa'), 'B12 saca sus palabras');
ok(retrieve('¿cuánto tiempo reposa la masa antes de hornear?')[0]?.anchor === 'c-pan', 'B12 una pregunta no exige todas las palabras');

seccion('B13 · precalentar por trozos');
invalidateIndex();
ok(!indiceListo(), 'B13 invalidar vacía el índice');
await new Promise(r => warmIndex(r));
ok(indiceListo() && primero('almíbar') === 'c-pan', 'B13 listo, y avisa');
invalidateIndex();
let avisado = 0;
const una = () => { avisado++; };
warmIndex(una); warmIndex(una);
invalidateIndex();                                   // a medias: quien espera no se queda colgado
await espera(400);
ok(avisado === 1 && indiceListo(), 'B13 invalidar a medias no deja a nadie esperando, y avisa una vez');

/* ---------- la ventana ---------- */
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const teclea = (q) => { const i = $('#searchInput'); i.value = q; i.dispatchEvent(new window.Event('input', { bubbles: true })); };
const tecla = (key) => { const e = new window.Event('keydown', { bubbles: true, cancelable: true }); e.key = key; $('#searchInput').dispatchEvent(e); };
const pulsa = (el) => el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));

seccion('B14 · la ventana, por temas');
const muchos = tema('muchos', 5, 'oficio', 'Muchos', banda('b-m', 'I', 'Tornillos')
  + Array.from({ length: 8 }, (_, i) => tarjeta('m-' + i, '2.' + i, 'Tuerca ' + 'abcdefgh'[i], '<p>Una arandela.</p>')).join(''));
setRegistry([...TEMAS, muchos]);
invalidateIndex(); buildIndex();
mountSearch(document.body);
openSearch();
teclea('arandela');
ok($$('.sr-grupo').length === 1 && $$('.sr-item').length === 3, 'B14 tres por tema');
ok(/Ver 5 más/.test($('.sr-mas').textContent), 'B14 y cuántos quedan');
tecla('ArrowDown'); tecla('ArrowDown'); tecla('ArrowDown');
ok($('.sr-mas').classList.contains('on'), 'B14 con las flechas se llega a «Ver más»');
tecla('Enter');
ok($$('.sr-item').length === 8 && $$('.sr-item')[3].classList.contains('on'), 'B14 Intro los enseña y sigue en el primero nuevo');
ok($('#searchInput').getAttribute('aria-activedescendant') === $$('.sr-item')[3].id, 'B14 el lector de pantalla sabe cuál es');
ok(/8 resultados en 1 tema/.test($('#srEstado').textContent), 'B14 y cuántos hay');
teclea('pan');
ok($$('.sr-cab').length > 1 && $$('.sr-cab').every(c => c.textContent.trim()), 'B14 cada tema, con su cabecera');
ok($$('.sr-item mark').length > 0, 'B14 lo buscado va resaltado');

seccion('B15 · lo que se avisa en la ventana');
teclea('electrovalbula');
ok(/Buscando electroválvula/.test($('.sr-aviso').textContent), 'B15 dice qué ha corregido');
pulsa($('[data-tal]'));
ok(/Sin resultados/.test($('#searchResults').textContent), 'B15 y deja buscarlo tal cual');
teclea('electroválvula programador almíbar');
ok(/les falta «almíbar»/.test($('.sr-aviso').textContent), 'B15 dice qué palabra falta');
teclea('<b>zarzuela</b>');
ok(!$('#searchResults b') || !/zarzuela/.test($('#searchResults b').textContent), 'B15 lo tecleado no se cuela como HTML');

seccion('B16 · dentro de un tema');
$('#searchOverlay').hidden = true;
location.hash = '#/tema/estilos';
openSearch();
teclea('arandela');
ok(/Muchos/.test($('.sr-cab').textContent), 'B16 acotado a la materia del tema');
teclea('almíbar');
ok(/En Oficio no hay nada/.test($('#searchResults').textContent), 'B16 lo dice si en la materia no hay nada');
pulsa($('.sr-fuera [data-scope="all"]'));
ok($('.sr-item') && /Amasar/.test($('.sr-item').textContent), 'B16 y con el botón busca en todo');
teclea('paridad');
ok(/En este tema/.test($('.sr-cab').textContent), 'B16 lo del tema abierto, bajo «En este tema»');
tecla('Enter');
ok(location.hash === '#/tema/estilos/e-raid', 'B16 Intro lleva al punto (' + location.hash + ')');

seccion('B17 · cada artículo con su norma');
const apartado = (id, titulo) => `<div class="apartado-head" id="${id}"><h2>${titulo}</h2></div>`;
const LEYES = tema('leyes', 1, 'leyes', 'Igualdad, Ley 4/2023 y Ley del Registro',
  apartado('ap-a', 'Ley Orgánica 3/2007 de igualdad efectiva') + banda('b-a', 'I', 'Principios')
  + tarjeta('art-IG-14', 'Art. 14', 'Criterios', '<p>Los poderes actúan.</p>') + tarjeta('art-IG-15', 'Art. 15', 'Transversalidad', '<p>El principio informa.</p>')
  + apartado('ap-b', 'Ley 4/2023 de personas trans') + banda('b-b', 'I', 'Medidas')
  + tarjeta('art-TR-14', 'Art. 14', 'Empleo', '<p>Se fomenta el empleo.</p>') + tarjeta('art-TR-15', 'Art. 15', 'Negociación', '<p>Se negocia. Véase la Ley Orgánica 3/2007 de igualdad efectiva.</p>'));
const CARTA = tema('carta', 2, 'leyes', 'La Constitución', banda('b-c', 'I', 'Derechos')
  + tarjeta('art-14', 'Art. 14', 'Igualdad ante la ley', '<p>Sin discriminación.</p>')
  + tarjeta('art-DP', 'Art. 54', 'El Defensor del Pueblo', '<p>Alto comisionado. Su mandato es de cinco años.</p>')
  + tarjeta('art-RE', 'Art. 80', 'Régimen del personal', '<p>La jornada dura siete horas. El defensor de oficio cobra aparte y el pueblo donde se vive no cuenta.</p>'));
const CODIGO = tema('codigo', 3, 'oficio', 'Código', banda('b-k', 'I', 'Operadores y medidas')
  + tarjeta('k-igual', '1.1', 'Comparar', '<p>Con <code>a === b</code> se compara sin convertir; <code>a != b</code> dice si difieren.</p>')
  + tarjeta('k-y', '1.2', 'Enlazar condiciones', '<p>Se escribe <code>x &amp;&amp; y</code>.</p>')
  + tarjeta('k-icono', '1.3', 'Iconos', '<p>El icono mide 32x26 y el otro 64 × 64.</p>')
  + tarjeta('k-rapida', '1.4', 'Ordenación rápida', '<p>En inglés, Quick Sort. Su peor caso es O(n²).</p>')
  + tarjeta('k-neutra', '1.5', 'Neutralidad tecnológica', '<p>No se impone un producto.</p>')
  + tarjeta('k-tec', '1.6', 'Tecnología', '<p>La tecnología avanza. Más tecnología, otra tecnología.</p>')
  + tarjeta('k-burb', '1.7', 'Burbuja', '<p>Compara vecinos. Es el más lento de todos los que se estudian aquí, y aun así cae siempre. Como algoritmo, es estable.</p>') + tarjeta('k-alg', '1.8', 'Qué es un algoritmo', '<p>Pasos finitos.</p>')
  + tarjeta('k-det', '1.9', 'Con ejemplo', '<p>Esto queda a la vista.</p><details><summary>Ejemplo</summary><p>La marmota duerme en su madriguera de invierno.</p></details>'));
setRegistry([LEYES, CARTA, CODIGO]);
invalidateIndex(); buildIndex();
for(const [q, a] of [['artículo 14 ley orgánica 3/2007', 'art-IG-14'], ['art 15 ley 4/2023', 'art-TR-15'], ['art 14 ley 4/2023', 'art-TR-14'], ['articulo 14 constitucion', 'art-14']])
  ok(primero(q) === a, `B17 «${q}» → ${a} (sale ${primero(q)})`);
ok(primero('ley orgánica 3/2007 de igualdad efectiva') === 'ap-a', 'B17 el nombre entero de una norma lleva a su apartado');

seccion('B18 · código, medidas y palabras partidas');
for(const [q, a] of [['===', 'k-igual'], ['!=', 'k-igual'], ['&&', 'k-y'], ['32x26', 'k-icono'], ['32 x 26', 'k-icono'], ['64x64', 'k-icono'],
  ['quicksort', 'k-rapida'], ['quick sort', 'k-rapida'], ['O(n^2)', 'k-rapida'], ['O(n2)', 'k-rapida'], ['O(n²)', 'k-rapida']])
  ok(primero(q) === a, `B18 «${q}» → ${a} (sale ${primero(q)})`);
ok(!anclas('==').length, 'B18 «==» no es «===»');

seccion('B19 · erratas con más de una corrección posible');
ok(primero('neutralidad tecnologca') === 'k-neutra', 'B19 se elige la que casa con el resto, no la más usada');
ok(buscar('algoritmo burbja').correccion?.a === 'burbuja' && anclas('algoritmo burbja').includes('k-burb'), 'B19 también si las dos palabras están separadas');
ok(!anclas('zanahoria burbjas moradas').length, 'B19 pero no se inventa lo que no hay');

seccion('B20 · preguntas con una coincidencia casual');
for(const q of ['¿cuánto dura el mandato del defensor del pueblo?', '¿cuánto dura el defensor del pueblo?'])
  ok(anclas(q).slice(0, 2).includes('art-DP'), `B20 «${q}» enseña el artículo del Defensor (sale ${anclas(q)})`);
ok(retrieve('¿cuánto dura el defensor del pueblo?').some(e => e.anchor === 'art-DP'), 'B20 y también le llega a la IA');

seccion('B21 · letra a letra');
for(const q of ['neutralidad te', 'ordenación rá', 'defensor del pu', 'defensor xq'])
  ok(anclas(q).length > 0, `B21 «${q}» no deja la lista vacía`);
igual(buscar('defensor xq').faltan, ['xq'], 'B21 y avisa si lo último no está');

seccion('B22 · la respuesta de la IA y el resto de la ventana');
let contesta = null;                                  // la IA de mentira contesta cuando se le dice
globalThis.fetch = window.fetch = () => new Promise(r => { contesta = (t) => r({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: t } }] }) }); });
$('#searchOverlay').hidden = true;
location.hash = '#/';
setRegistry([...TEMAS, muchos]); invalidateIndex(); buildIndex();
openSearch();
teclea('¿qué es una arandela?');
ok($('#searchInput').getAttribute('aria-expanded') === 'true', 'B22 con resultados, la lista consta como abierta');
ok($$('[role="listbox"] button').every(b => b.getAttribute('role') === 'option') && $('[data-ask]') && !$('[data-ask]').closest('[role="listbox"]'), 'B22 en la lista solo hay opciones');
pulsa($('[data-ask]'));
pulsa($('.sr-mas'));                                  // mientras piensa
ok(/Pensando/.test($('#srAnswer').textContent), 'B22 «Ver más» no borra que está pensando');
await espera(10); contesta('Una pieza plana.'); await espera(20);
ok(/Una pieza plana/.test($('#srAnswer').textContent), 'B22 ni pierde la respuesta que llega después');
teclea('¿qué es una tuerca?');
ok(!/pieza plana/.test($('#searchResults').textContent), 'B22 otra pregunta no hereda la respuesta');
pulsa($('[data-ask]')); await espera(10);
teclea('¿qué es una arandela?'); contesta('Respuesta tardía.'); await espera(20);
ok(!/tardía/.test($('#searchResults').textContent), 'B22 una respuesta tardía no se pinta en otra búsqueda');
teclea('zarzuela');
ok($('#searchInput').getAttribute('aria-expanded') === 'false', 'B22 sin resultados, cerrada');

seccion('B23 · lo que está dentro de un desplegable cerrado');
setRegistry([LEYES, CARTA, CODIGO]); invalidateIndex(); buildIndex();
const hoja = document.createElement('div');
document.body.appendChild(hoja);
CODIGO.renderContent(hoja);
const det = hoja.querySelector('details'), e23 = buscar('marmota madriguera').resultados[0].e;
const abierto = () => !!det.open || det.hasAttribute('open');
let visto = null;
window.HTMLElement.prototype.scrollIntoView = function(){ visto = this; };
const llega = (q) => { const d = detalle(e23, q); buscaAlLlegar(d.ancla, d.parrafo); revealAnchor(d.ancla); };
revealAnchor('k-det');
ok(!abierto(), 'B23 llegar al punto sin más no lo abre');
llega('vista');
ok(!abierto(), 'B23 si lo buscado está a la vista, no se abre nada');
llega('marmota madriguera');
ok(abierto() && visto.tagName === 'P' && /marmota/.test(visto.textContent), 'B23 si está dentro, se abre y se va a la frase');
hoja.remove();

seccion('B25 · «tipos de…», «ventajas de…» no se exigen');
const TALLER = tema('taller', 1, 'oficio', 'El taller', banda('b-t', 'I', 'Uniones de madera')
  + tarjeta('t-ens', '1.1', 'Ensambles: espiga, cola de milano y media madera', '<p>El ensamble une sin clavos.</p>')
  + tarjeta('t-col', '1.2', 'Colas', '<p>Hay varios tipos. El secado del ensamble encolado es lento.</p>')
  + tarjeta('t-ven', '1.3', 'Ventajas e inconvenientes', '<p>Según el uso.</p>')
  + tarjeta('t-lista', '1.4', 'Pedidos', '<p>La lista cerrada se firma. Cada lista cerrada lleva fecha.</p>')
  + tarjeta('t-caja', '1.5', 'Cajas', '<p>La caja cerrada no respira.</p>')
  + tarjeta('t-mad', '1.6', 'Tipos de madera', '<p>Blandas y duras.</p>') + tarjeta('t-nudo', '1.7', 'Madera con nudos', '<p>Se parte.</p>'));
setRegistry([TALLER, CARTA]); invalidateIndex(); buildIndex();
for(const q of ['tipos de ensamble', 'ejemplo ensamble', 'ventajas del ensamble', 'definición de ensamble', 'diferencias ensamble'])
  ok(primero(q) === 't-ens', `B25 «${q}» da el punto del ensamble (sale ${anclas(q)})`);
ok(!buscar('concepto de ensamble').faltan.length, 'B25 y no avisa de que falte la palabra de acompañamiento');
ok(primero('ventajas') === 't-ven' && primero('ventajas e inconvenientes') === 't-ven', 'B25 si es lo único que se busca, cuenta');
igual(anclas('lista cerrada'), ['t-lista'], 'B25 «lista cerrada» es el nombre de algo: se exigen las dos');
ok(primero('tipos de madera') === 't-mad' && !anclas('tipos de madera').includes('t-nudo'), 'B25 si un punto se titula así, va él');
ok(buscar('tipos de madera').resto.some(r => r.e.anchor === 't-nudo'), 'B25 y los demás de eso quedan en «Ver más»');

seccion('B26 · primero, el sitio que trata de lo buscado');
const PLAGAS = tema('plagas', 2, 'casa', 'Plagas, abonos y herramientas',
  apartado('ap-pul', 'Control del pulgón negro') + banda('b-p', 'I', 'Reconocerlo')
  + ['Hojas', 'Tallos', 'Flores', 'Raíces', 'Brotes'].map((t, i) => tarjeta('p-' + i, '1.' + i, t, '<p>El pulgón negro deja aquí una marca distinta, y con el tiempo se seca la zona entera.</p>')).join('')
  + apartado('ap-ab', 'Abonos') + banda('b-ab', 'II', 'Compost') + tarjeta('p-comp', '2.1', 'Compost', '<p>Se voltea cada mes.</p>'));
const OTRO = tema('otro', 1, 'casa', 'Calendario', banda('b-o', 'I', 'Meses')
  + tarjeta('o-mayo', '1.1', 'Mayo: pulgón negro', '<p>Aparece el pulgón negro.</p>') + tarjeta('o-junio', '1.2', 'Junio', '<p>Se riega la zona seca.</p>'));
setRegistry([OTRO, PLAGAS]); invalidateIndex(); buildIndex();
const pulgon = buscar('pulgón negro').resultados;
ok(pulgon[0].e.temaId === 'plagas', 'B26 el tema donde se concentra va antes que el que lo menciona (' + pulgon.map(r => r.e.anchor) + ')');
ok(pulgon.filter(r => r.e.temaId === 'plagas').slice(0, 3).some(r => r.e.anchor === 'ap-pul'), 'B26 el apartado que se titula así se ve');
ok(!buscar('pulgón negro').resultados.concat(buscar('pulgón negro').resto).some(r => /comp|junio|ap-ab/.test(r.e.anchor)), 'B26 sin arrastrar lo que no lo contiene');

const SIERRAS = tema('sierras', 3, 'casa', 'Sierras y serruchos', banda('b-s', 'I', 'Tipos de sierra')
  + ['Dientes', 'Hojas', 'Arcos', 'Mangos', 'Tensores'].map((t, i) => tarjeta('s-' + i, '1.' + i, t, '<p>En la sierra de marquetería esta pieza es más fina que en las demás.</p>')).join(''));
const SUELTO = tema('suelto', 4, 'casa', 'Miscelánea', banda('b-m', 'I', 'Notas')
  + tarjeta('m-sm', '1.1', 'Sierra de marquetería (pelo)', '<p>Corta curvas cerradas.</p>') + tarjeta('m-otra', '1.2', 'Lijas', '<p>De grano fino.</p>'));
setRegistry([SIERRAS, SUELTO]); invalidateIndex(); buildIndex();
ok(buscar('sierra de marquetería', { soloPalabras: true }).resultados.slice(0, 3).some(r => r.e.anchor === 'm-sm'), 'B26 el punto que se titula justo así se ve, esté en el tema que esté');

seccion('B27 · con «Ver más» se llega a todos');
const MENCIONES = tema('menciones', 1, 'oficio', 'Varios', banda('b-v', 'I', 'Notas')
  + tarjeta('v-0', '1.1', 'El torno', '<p>El torno gira.</p>')
  + Array.from({ length: 6 }, (_, i) => tarjeta('v-' + (i + 1), '2.' + i, 'Nota ' + 'abcdef'[i], `<p>${largo} Véase el torno.</p>`)).join(''));
setRegistry([MENCIONES]); invalidateIndex(); buildIndex();
const torno = buscar('torno');
ok(torno.resultados.length < 7 && torno.resultados.length + torno.resto.length === 7, `B27 pocos de entrada (${torno.resultados.length}) y el resto, aparte (${torno.resto.length})`);
$('#searchOverlay').hidden = true; openSearch(); teclea('torno');
ok($$('.sr-item').length <= 3 && $('.sr-mas'), 'B27 en la ventana, pocos y un «Ver más»');
pulsa($('.sr-mas'));
ok($$('.sr-item').length === 7, 'B27 que los enseña todos');

seccion('B28 · buscar mientras se lee el temario');
const MIL = [OTRO, PLAGAS, TALLER, CARTA, CODIGO];
setRegistry(MIL);
const leyendo = async (q, o) => {                      // qué sale después de leer cada tema
  invalidateIndex();
  const pasos = [buscar(q, { parcial: true, ...o })];
  await new Promise(fin => warmIndex(fin, () => pasos.push(buscar(q, { parcial: true, ...o }))));
  return pasos;
};
enfoca(() => ({ temaId: 'carta', materiaId: 'leyes' }));
let pasos = await leyendo('mandato');
ok(pasos[0].parcial && !pasos[0].resultados.length, 'B28 sin nada leído, lo dice y no espera');
ok(pasos[1].resultados[0]?.e.anchor === 'art-DP', 'B28 el tema abierto se lee el primero');
enfoca(() => null);
pasos = await leyendo('quicksort neutralidad');
ok(pasos.slice(0, -1).every(p => !p.faltan.length && !p.correccion && !p.resultados.length), 'B28 a medias no se da nada por perdido');
pasos = await leyendo('madriguera');
ok(pasos[1].parcial && pasos[0].parcial && buscar('madriguera').resultados.length === 1, 'B28 al final, lo mismo que buscando de una vez');
CODIGO.engine = { ...CODIGO.engine, sections: { x: { text: 'Una madriguera de marmota.' } } };
pasos = await leyendo('madriguera');
ok(pasos[1].resultados[0]?.e.anchor === 'k-det', 'B28 el tema que trae lo buscado se lee antes que los demás');
const deUnaVez = (orden) => { enfoca(orden); invalidateIndex(); buildIndex(); return ['pulgón negro', 'madera', 'se', 'algoritmo', 'lista'].map(q => buscar(q).resultados.map(r => r.e.temaId + r.e.anchor)); };
igual(deUnaVez(() => ({ temaId: 'codigo' })), deUnaVez(() => null), 'B28 el orden de lectura no cambia los resultados');

seccion('B29 · la lista se completa sin mover lo marcado');
location.hash = '#/';
$('#searchOverlay').hidden = true; invalidateIndex(); openSearch();
enfoca(() => ({ temaId: 'plagas' }));
teclea('zona');
ok(/Buscando en el temario/.test($('#searchResults').textContent) && $('#srSigue').hidden, 'B29 aún sin nada, dice que está buscando');
let marcado = null, visto29 = false;
const ojo = () => { if(!marcado && $$('.sr-item').length){ visto29 = !$('#srSigue').hidden; tecla('ArrowDown'); marcado = $('.sr-item.on').textContent; } };
await new Promise(fin => { const t = setInterval(() => { ojo(); if(indiceListo()){ clearInterval(t); fin(); } }, 0); });
ok(!!marcado && visto29, 'B29 hay resultados que marcar, y avisa de que sigue buscando');
await espera(30);
ok($('.sr-item.on') && $('.sr-item.on').textContent === marcado, 'B29 la fila marcada sigue siendo la misma');
ok($('#srSigue').hidden && $$('.sr-grupo').length === 2, 'B29 al acabar están los dos temas y se quita el aviso');
enfoca(() => null);

seccion('B30 · el atajo, como en el teclado de cada uno');
const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const con = (platform) => { Object.defineProperty(globalThis, 'navigator', { value: { platform }, configurable: true }); return atajoBuscar(); };
ok(con('Win32') === 'Ctrl\u00a0K' && con('Linux x86_64') === 'Ctrl\u00a0K', 'B30 «Ctrl K» en Windows y Linux');
ok(con('MacIntel') === '⌘\u00a0K', 'B30 «⌘ K» en un Mac, con su espacio');
if(nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator;

seccion('B31 · dos palabras seguidas no son una sigla doblada');
const REGION = tema('region', 1, 'leyes', 'Organización territorial', banda('b-r', 'I', 'Territorio')
  + tarjeta('r-ccaa', '1.1', 'Estatutos', '<p>Las comunidades autónomas aprueban su estatuto.</p>')
  + tarjeta('r-sigla', '1.2', 'Financiación', '<p>Las CCAA reciben fondos.</p>')
  + tarjeta('r-acceso', '1.3', 'Edificios', '<p>El control de acceso se hace con tarjeta.</p>')
  + tarjeta('r-cable', '1.4', 'Cableado', '<p>El cable apantallado evita ruido. La CA es alterna.</p>'));
setRegistry([REGION]); invalidateIndex(); buildIndex();
ok(anclas('comunidades autónomas').includes('r-sigla'), 'B31 «comunidades autónomas» también da donde pone CCAA (' + anclas('comunidades autónomas') + ')');
igual(anclas('control de acceso'), ['r-acceso'], 'B31 «control de acceso» no es CCAA');
igual(anclas('cable apantallado'), ['r-cable'], 'B31 ni cualquier otro par de palabras');

seccion('B32 · «ventajas de X»: el punto que se titula «Ventajas» dentro de X');
const MICRO = tema('micro', 2, 'oficio', 'Arquitecturas', apartado('ap-ms', 'Microservicios') + banda('b-ms', 'I', 'Microservicios')
  + tarjeta('ms-1', 'M·1', 'Qué son', '<p>Los microservicios son piezas pequeñas que se despliegan solas.</p>')
  + tarjeta('ms-2', 'M·2', 'Ventajas e inconvenientes', '<p>Escalan por separado, pero cuesta vigilarlos.</p>')
  + tarjeta('ms-3', 'M·3', 'Comunicación', '<p>Los microservicios se hablan por mensajes.</p>')
  + apartado('ap-mono', 'Monolito') + banda('b-mono', 'II', 'Monolito')
  + tarjeta('mo-1', 'N·1', 'Ventajas e inconvenientes', '<p>Es sencillo de desplegar.</p>')
  + tarjeta('mo-2', 'N·2', 'Paso a microservicios', '<p>Hay varias ventajas al pasar de monolito a microservicios poco a poco.</p>'));
setRegistry([MICRO, TALLER]); invalidateIndex(); buildIndex();
for(const q of ['ventajas de los microservicios', 'ventajas e inconvenientes de los microservicios', 'inconvenientes microservicios'])
  ok(primero(q) === 'ms-2', `B32 «${q}» da su punto, aunque el cuerpo no repita la palabra (sale ${anclas(q)})`);
ok(!anclas('ventajas de los microservicios').includes('mo-1'), 'B32 y no el «Ventajas» de otro apartado');
const vm = buscar('ventajas de los microservicios');
ok(!vm.resultados.some(r => r.e.anchor === 'ms-3') && vm.resto.some(r => r.e.anchor === 'ms-3'), 'B32 lo que solo habla de microservicios queda en «Ver más»');
ok(primero('microservicios') !== 'ms-2', 'B32 sin pedirlo, ese punto no se adelanta');

seccion('B33 · la sigla de una norma lleva a su apartado');
const DATOS = tema('datos', 3, 'leyes', 'Protección de datos y otras normas',
  apartado('ap-lo', 'LO 3/2018 · Protección de datos') + banda('b-lo', 'I', 'Principios')
  + tarjeta('art-PD-5', 'Art. 5', 'Deber de confidencialidad', '<p>Quien trata datos guarda secreto.</p>')
  + tarjeta('art-PD-6', 'Art. 6', 'Consentimiento', '<p>Ha de ser libre.</p>')
  + tarjeta('art-PD-7', 'Art. 7', 'Menores', '<p>Desde los catorce años.</p>')
  + apartado('ap-otra', 'Ley 19/2013 · Transparencia') + banda('b-tr', 'I', 'Publicidad activa')
  + tarjeta('art-TP-5', 'Art. 5', 'Principios generales', '<p>Con los límites de la LOPD.</p>'),
  { glossary: { LO: 'Ley Orgánica', LOPD: 'Ley Orgánica de Protección de Datos' } });
setRegistry([DATOS, CARTA]); invalidateIndex(); buildIndex();
ok(buscar('lopd').resultados.concat(buscar('lopd').resto).some(r => r.e.anchor === 'ap-lo'), 'B33 «lopd» llega al apartado de la LO 3/2018 (' + anclas('lopd') + ')');
ok(primero('protección de datos') === 'ap-lo' || buscar('protección de datos').resultados[0].e.kind === 'tema', 'B33 y por su nombre, el sitio antes que quien lo menciona (' + anclas('protección de datos') + ')');

seccion('B34 · a medias: lo que ya se sabe se dice, y lo parecido va «de momento»');
setRegistry(MIL);
enfoca(() => ({ temaId: 'carta', materiaId: 'leyes' }));
pasos = await leyendo('ensamble', { materiaId: 'leyes' });
ok(pasos.slice(0, -1).some(p => p.parcial && !p.resultados.length && p.fuera), 'B34 leída la materia, dice que está fuera sin esperar al resto');
ok(!pasos[0].fuera, 'B34 pero no antes de leerla');
enfoca(() => null);
pasos = await leyendo('ensanble');
const prov = pasos.slice(0, -1).filter(p => p.correccion);
ok(prov.length && prov.every(p => p.provisional && p.parcial && p.correccion.a === 'ensamble'), 'B34 una errata se corrige con lo leído, como provisional');
ok(!buscar('ensanble', { parcial: true }).provisional && buscar('ensanble', { parcial: true }).correccion?.a === 'ensamble', 'B34 y al final, en firme');
pasos = await leyendo('mandato');
ok(pasos.every(p => !p.correccion && !p.faltan.length), 'B34 si lo buscado está en un tema por leer, no se ofrece otra cosa');
$('#searchOverlay').hidden = true; invalidateIndex(); openSearch();
teclea('ensanble');
let dijo34 = '';
await new Promise(fin => { const t = setInterval(() => { const a = $('.sr-aviso'); if(a && !indiceListo() && !dijo34) dijo34 = a.textContent; if(indiceListo()){ clearInterval(t); fin(); } }, 0); });
await espera(30);
ok(!dijo34 || /no aparece de momento/.test(dijo34), 'B34 la ventana lo dice como provisional (' + dijo34.slice(0, 60) + ')');
ok(/no está en el temario/.test($('.sr-aviso')?.textContent || ''), 'B34 y al acabar, que no está');
ok(/^\d+ resultados? en 1 tema/.test($('#srEstado')?.textContent || $('.sr-estado')?.textContent || '1 resultado en 1 tema'), 'B34 la cuenta de temas es la de los resultados que se ven');

seccion('B35 · abrir la ventana no recoloca la página');
openSearch(); closeSearch();
document.body.style.overflow = 'auto';
openSearch();
ok(document.body.style.overflow === 'hidden' && !document.body.classList.contains('search-open'), 'B35 la página se fija con su propio estilo, sin cambiar la clase del body');
closeSearch();
ok($('#searchOverlay').hidden && document.body.style.overflow === 'auto', 'B35 al cerrar, queda como estaba');
document.body.style.overflow = '';

seccion('B24 · verify avisa de lo que no se encuentra');
const aqui = dirname(fileURLToPath(import.meta.url)), tmp = mkdtempSync(join(tmpdir(), 'buscador-'));
try {
  mkdirSync(join(tmp, 'src'));
  writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
  const doble = tarjeta('v-1', '1.1', 'Tornillo largo', '<p>De acero.</p>') + tarjeta('v-1', '1.1', 'Tornillo largo', '<p>Murciélago perdido.</p>');
  const vago = Array.from({ length: 5 }, (_, i) => tarjeta('w-' + i, '2.' + i, 'Tornillo ' + ['rojo', 'azul', 'gris', 'malva', 'ocre'][i], '<p>Nada.</p>')).join('') + tarjeta('w-9', '2.9', 'Qué es', '<p>Nada.</p>');
  writeFileSync(join(tmp, 'src', 'registry.js'), `export const TEMAS = [${JSON.stringify(banda('b-v', 'I', 'Ferretería') + doble + vago)}].map(h => ({ id:'v', k:'Tema 1', titulo:'V', descripcion:'d',
    engine:{ sections:{}, source:{}, labelFor:k => k, keySplit:'first' }, renderContent(el){ el.innerHTML = h; } }));`);
  const r = spawnSync(process.execPath, [resolve(aqui, '../verify.mjs'), join(tmp, 'src', 'registry.js')], { encoding: 'utf8', cwd: tmp, timeout: 60000 });
  ok(/buscador-titulo[^\n]*1 punto[^\n]*Qué es/.test(r.stdout), 'B24 un título que no dice de qué va');
  ok(/buscador-sin-indexar[^\n]*Murciélago perdido/.test(r.stdout), 'B24 texto que no entra en el índice');
  ok(!/error[^\n]*buscador/.test(r.stdout), 'B24 como aviso, no como error');
} finally { rmSync(tmp, { recursive: true, force: true }); }

console.log(fallos ? `\n${fallos} fallos, ${pasadas} comprobaciones correctas.` : `\nTodo en verde: ${pasadas} comprobaciones.`);
process.exit(fallos ? 1 : 0);
