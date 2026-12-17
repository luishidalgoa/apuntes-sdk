/* Pruebas de la tarjeta de «texto único» (variantes de renderCard).
   Se lanza con:  node scripts/pruebas/tarjeta-variantes.test.mjs
   Sale con código 1 si algo falla.
   Con --snapshot regenera scripts/pruebas/instantanea-base.json: SOLO debe
   hacerse con el código de la v0.13.2 (la referencia de P1 y P2). */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RUTA_SNAP = join(AQUI, 'instantanea-base.json');
const RUTA_SNAP_U = join(AQUI, 'instantanea-unico-v0.14.0.json');

/* ---------- DOM headless (copia del bloque de scripts/verify.mjs · montarDom) ---------- */
const { parseHTML } = await import('linkedom');
const { window, document } = parseHTML('<!doctype html><html><body></body></html>');
globalThis.window = window;
globalThis.document = document;
globalThis.Node = window.Node;
globalThis.NodeFilter = window.NodeFilter;
globalThis.HTMLElement = window.HTMLElement;
globalThis.CSS = { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
globalThis.matchMedia = () => ({ matches: false, addEventListener(){}, removeEventListener(){}, addListener(){}, removeListener(){} });
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
globalThis.localStorage = {
  _d: new Map(),
  getItem(k){ return this._d.has(k) ? this._d.get(k) : null; },
  setItem(k, v){ this._d.set(k, String(v)); },
  removeItem(k){ this._d.delete(k); },
  key(i){ return [...this._d.keys()][i] ?? null; },
  get length(){ return this._d.size; }
};

const { setConfig } = await import('../../src/config.js');
const { renderCard, renderCardTreesInto } = await import('../../src/core/render-tema.js');

/* Lo que hace la app en src/main.js:58-60 */
setConfig({
  anchorPrefix: 'art-',
  detailLabel: n => n === 1 ? 'Ver el artículo' : 'Ver los ' + n + ' artículos'
});

/* ---------- Juego fijo de datos ---------- */
const SECCIONES = {
  K: { title: 'Título de K', apartados: [
    { n: '1', text: 'Primer apartado de K con una frase única alfa.' },
    { n: '2', text: 'Segundo apartado: a) uno; b) dos; c) tres.' } ] },
  L: { title: 'Título de L', text: 'Texto corrido de L sin apartados, frase única beta.' },
  M: { title: 'Título de M', apartados: [ { n: '1', text: 'Único apartado de M.' } ] },
  'X.1': { title: 'Título de X.1', apartados: [ { n: '1', text: 'Apartado de la clave con punto.' } ] }
};
/* Motor A: con texto literal (paragraphs), como Legislación. */
const SOURCE_A = {
  K: { title: 'Título de K', paragraphs: [ { n: '1', text: 'Literal 1 de K.' }, { n: '2', text: 'Literal 2 de K.' } ] },
  L: { title: 'Título de L', paragraphs: [ { n: '', text: 'Literal de L.' } ] },
  M: { title: 'Título de M', paragraphs: [ { n: '1', text: 'Literal de M.' } ] },
  'X.1': { title: 'Título de X.1', paragraphs: [ { n: '1', text: 'Literal de X.1.' } ] }
};
const labelFor = k => 'Art. ' + k;

export function motor(nombre, extra){
  const base = { sections: SECCIONES, labelFor, keySplit: 'first' };
  if(nombre === 'A') return { ...base, source: SOURCE_A, ...(extra || {}) };
  return { ...base, source: SECCIONES, ...(extra || {}) };   // B: source === sections (temas técnicos)
}

const SVG_TEXTO = '<svg viewBox="0 0 10 10"><text>AB</text></svg>';
export const TARJETAS = {
  conIllusYPregunta: { sig: '1', name: 'Con dibujo y pregunta', artNums: ['K'], illus: SVG_TEXTO,
    desc: '<span class="crit-q">¿Qué dice K?</span> Resto del resumen frase única gamma.', truco: 'Truco de K' },
  sinIllusSinPregunta: { sig: '2', name: 'Sin dibujo ni pregunta', artNums: ['L'],
    desc: 'Resumen de L sin pregunta, frase única delta.', truco: 'Truco de L' },
  dosClaves: { sig: '3', name: 'Dos claves', artNums: ['K', 'M'], illus: '<svg viewBox="0 0 4 4"><circle r="1"/></svg>',
    desc: '<span class="crit-q">¿Y las dos?</span> Resto de dos.', truco: 'Truco de dos' },
  sinArtNums: { sig: '4', name: 'Sin artNums', desc: 'Resumen que es el único texto, frase única epsilon.', truco: 'Truco 4', illus: SVG_TEXTO },
  clavePunto: { sig: '5', name: 'Clave con punto', artNums: ['X.1'],
    desc: '<span class="crit-q">¿Punto?</span> Resto punto.', truco: 'Truco punto' },
  conExtra: { sig: '6', name: 'Con extra', artNums: ['K'], desc: 'Desc con extra.', truco: 'Truco extra',
    extra: '<table class="tb"><tr><td>Celda extra</td></tr></table>' },
  soloPregunta: { sig: '7', name: 'Solo pregunta', artNums: ['M'],
    desc: '<span class="crit-q">¿Solo la pregunta?</span>', truco: 'Truco 7' },
  conMarkId: { sig: '8', name: 'Con markId y prioridad', artNums: ['L'], markId: 'mi-marca', prioridad: 'alta',
    desc: 'Desc 8.', truco: 'Truco 8', trucoIcon: '🔥' },
  claveInexistente: { sig: '9', name: 'Clave inexistente', artNums: ['ZZ'], desc: 'Desc 9 frase única zeta.', truco: 'Truco 9' }
};

export function pintar(engine, card, cls = 'c-test'){
  const html = renderCard(engine, card, cls);
  const caja = document.createElement('div');
  caja.innerHTML = html;
  const el = caja.querySelector('.card');
  return { html, caja, card: el, text: el ? el.textContent : '' };
}

/* ---------- Modo instantánea ---------- */
if(process.argv.includes('--snapshot')){
  if(process.argv.includes('--unico')){
    const su = {};
    for(const m of ['A', 'B'])
      for(const [nombre, c] of Object.entries(TARJETAS)){
        const r = pintar(motor(m, { card: { variante: 'texto-unico' } }), c);
        su[m + ':' + nombre] = { html: r.html, text: r.text };
      }
    writeFileSync(RUTA_SNAP_U, JSON.stringify(su, null, 2) + '\n', 'utf8');
    console.log('Instantánea de texto único escrita: ' + Object.keys(su).length + ' entradas.');
    process.exit(0);
  }
  const snap = {};
  for(const m of ['A', 'B']){
    for(const [nombre, c] of Object.entries(TARJETAS)){
      const r = pintar(motor(m), c);
      snap[m + ':' + nombre] = { html: r.html, text: r.text };
    }
  }
  writeFileSync(RUTA_SNAP, JSON.stringify(snap, null, 2) + '\n', 'utf8');
  console.log('Instantánea escrita: ' + Object.keys(snap).length + ' entradas.');
  process.exit(0);
}

/* ---------- Comprobaciones ---------- */
let fallos = 0, pasadas = 0;
function ok(cond, msg){
  if(cond){ pasadas++; return; }
  fallos++;
  console.error('  FALLA: ' + msg);
}
function seccion(t){ console.log(t); }

const SNAP = JSON.parse(readFileSync(RUTA_SNAP, 'utf8'));

seccion('P1 · camino por defecto idéntico a la instantánea');
for(const m of ['A', 'B']){
  for(const [nombre, c] of Object.entries(TARJETAS)){
    const r = pintar(motor(m), c);
    ok(r.html === SNAP[m + ':' + nombre].html, `P1 ${m}:${nombre} HTML distinto de la v0.13.2`);
  }
}

const UNICO = { card: { variante: 'texto-unico' } };
const ids = (el) => [...el.querySelectorAll('[id]')].map(x => x.id).sort().join('|');

seccion('P2-P4 · texto, anclas e identidad iguales a las del modelo base');
for(const m of ['A', 'B']){
  for(const [nombre, c] of Object.entries(TARJETAS)){
    const base = pintar(motor(m), c);
    const uni = pintar(motor(m, UNICO), c);
    const clave = `${m}:${nombre}`;
    ok(uni.text === SNAP[clave].text, `P2 ${clave} textContent distinto del de la v0.13.2`);
    ok(ids(uni.card) === ids(base.card), `P3 ${clave} conjunto de id distinto`);
    ok(uni.card.getAttribute('data-mark-id') === base.card.getAttribute('data-mark-id'), `P4 ${clave} data-mark-id distinto`);
  }
}

seccion('P5 · en texto-unico no hay botón, ni .det, ni dibujo visible');
for(const m of ['A', 'B']){
  for(const nombre of ['conIllusYPregunta', 'sinIllusSinPregunta', 'dosClaves', 'clavePunto', 'conExtra', 'soloPregunta', 'conMarkId']){
    const c = TARJETAS[nombre];
    const r = pintar(motor(m, UNICO), c);
    const clave = `${m}:${nombre}`;
    ok(r.card.classList.contains('card--unico') && r.card.getAttribute('data-variante') === 'texto-unico', `P5 ${clave} sin card--unico`);
    ok(!r.card.querySelector('.disclosure'), `P5 ${clave} tiene .disclosure`);
    ok(!r.card.querySelector('.det'), `P5 ${clave} tiene .det`);
    ok(!!r.card.querySelector('.puntos > .det-inner'), `P5 ${clave} sin .puntos > .det-inner`);
    ok([...r.card.querySelectorAll('.illus')].every(x => x.hasAttribute('hidden')), `P5 ${clave} .illus visible`);
    ok(!!r.card.querySelector('.u-compat[hidden]'), `P5 ${clave} sin .u-compat oculto`);
    const nums = [...r.card.querySelectorAll('.anum, .art-hd-num')];
    if(m === 'B'){
      ok(nums.length > 0 && nums.every(x => x.tagName === 'SPAN' && !x.hasAttribute('data-ref')), `P5 ${clave} .anum no es SPAN sin data-ref`);
    } else {
      ok(nums.length > 0 && nums.every(x => x.tagName === 'BUTTON' && x.hasAttribute('data-ref')), `P5 ${clave} con paragraphs debe conservar los botones`);
    }
    const hds = [...r.card.querySelectorAll('.art-hd')];
    const una = c.artNums.length === 1;
    ok(hds.every(h => h.hasAttribute('hidden') === una), `P5 ${clave} .art-hd hidden=${una} esperado`);
  }
}
{
  /* desc: pregunta visible y resto oculto; sin pregunta, el desc entero oculto */
  const r = pintar(motor('B', UNICO), TARJETAS.conIllusYPregunta);
  ok(r.card.querySelector('.desc > .crit-q') && r.card.querySelector('.desc .desc-resto[hidden]'), 'P5 desc con pregunta no se parte');
  ok(!r.card.querySelector('.desc').hasAttribute('hidden'), 'P5 .desc con pregunta debe verse');
  const s = pintar(motor('B', UNICO), TARJETAS.sinIllusSinPregunta);
  ok(s.card.querySelector('.desc').hasAttribute('hidden'), 'P5 .desc sin pregunta debe ir oculto');
  const q = pintar(motor('B', UNICO), TARJETAS.soloPregunta);
  ok(!q.card.querySelector('.desc-resto'), 'P5 no debe emitir .desc-resto vacío');
}

seccion('P6 · tarjeta de respaldo');
for(const m of ['A', 'B']){
  const r = pintar(motor(m, UNICO), TARJETAS.sinArtNums);
  ok(r.card.getAttribute('data-variante-respaldo') === 'sin-artnums', 'P6 falta data-variante-respaldo=sin-artnums');
  ok(!r.card.classList.contains('card--unico') && !r.card.hasAttribute('data-variante'), 'P6 el respaldo no debe llevar card--unico');
  const d = r.card.querySelector('.desc');
  ok(d && !d.hasAttribute('hidden') && d.textContent.includes('frase única epsilon'), 'P6 el desc entero debe verse');
  ok(!r.card.querySelector('.illus:not([hidden])'), 'P6 el illus del respaldo debe ir oculto');
  const z = pintar(motor(m, UNICO), TARJETAS.claveInexistente);
  ok(z.card.getAttribute('data-variante-respaldo') === 'sin-secciones', 'P6 falta data-variante-respaldo=sin-secciones');
}

seccion('P7 · sin desc o sin truco no se pinta «undefined»');
{
  for(const eng of [motor('B'), motor('B', UNICO)]){
    const r = pintar(eng, { sig: '1', name: 'N', artNums: ['L'], truco: 'T' });
    ok(!r.card.querySelector('.desc') && !r.html.includes('undefined'), 'P7 sin desc: no debe haber .desc ni undefined');
    const t = pintar(eng, { sig: '1', name: 'N', artNums: ['L'], desc: 'D' });
    ok(!t.card.querySelector('.truco') && !t.html.includes('undefined'), 'P7 sin truco: no debe haber .truco ni undefined');
  }
}

seccion('P8 · variante desconocida');
{
  const r = pintar(motor('B', { card: { variante: 'Raro<>!' } }), TARJETAS.sinIllusSinPregunta);
  ok(r.card.getAttribute('data-variante-invalida') === 'Raro<>!', 'P8 data-variante-invalida debe mostrar el valor escrito');
  ok(r.card.querySelector('.disclosure') && !r.card.classList.contains('card--unico'), 'P8 debe pintar el modelo base');
  const e = pintar(motor('B', UNICO), { ...TARJETAS.sinIllusSinPregunta, variante: 'resumen-detalle' });
  ok(e.card.querySelector('.disclosure') && !e.card.hasAttribute('data-variante'), 'P8 card.variante debe poder volver al modelo base');
  const f = pintar(motor('B', { card: { illus: false } }), TARJETAS.conIllusYPregunta);
  ok(f.card.querySelector('.illus[hidden]') && f.card.querySelector('.disclosure'), 'P8 card.illus === false oculta el dibujo en el modelo base');
}

seccion('P9 · buscador');
{
  const { setRegistry } = await import('../../src/registry.js');
  const { buildIndex, invalidateIndex } = await import('../../src/core/content-index.js');
  const eng = motor('B', UNICO);
  setRegistry([{ id: 't', titulo: 'T', k: 'Tema 1', renderContent: (el) => {
    el.innerHTML = '<div id="g"></div>';
    renderCardTreesInto(el, eng, [{ containerId: 'g', cls: 'c-test', cards: [TARJETAS.conIllusYPregunta, TARJETAS.sinIllusSinPregunta] }]);
  } }]);
  invalidateIndex();
  const idx = buildIndex();
  const e1 = idx.find(e => e.title.includes('Con dibujo y pregunta'));
  const e2 = idx.find(e => e.title.includes('Sin dibujo ni pregunta'));
  ok(!!e1 && !!e2, 'P9 el índice no tiene las dos tarjetas');
  if(e1){
    ok(e1.text.includes('Primer apartado de K'), 'P9 el texto indexado debe contener el primer apartado');
    ok(!e1.text.includes('frase única gamma'), 'P9 el texto indexado no debe contener el resto oculto del desc');
  }
  if(e2){
    ok(e2.text.includes('frase única beta'), 'P9 el texto de L debe indexarse');
    ok(!e2.text.includes('frase única delta'), 'P9 el desc oculto (sin pregunta) no debe indexarse');
  }
  invalidateIndex();
}

seccion('P10 · «Ver texto literal» sin paragraphs');
{
  const { buildFullTextContent } = await import('../../src/core/panels.js');
  const eng = motor('B');
  for(const k of ['K', 'K.1', 'X.1', 'L', 'M.1']){
    let r, error = null;
    try { r = buildFullTextContent(eng, k); } catch(e){ error = e; }
    ok(!error && r && r.body && !/No tengo el texto literal/.test(r.body), `P10 ${k}: lanza o devuelve «No disponible» (${error && error.message})`);
  }
  ok(buildFullTextContent(eng, 'K.1').body.includes('Primer apartado de K'), 'P10 K.1 debe devolver el texto del apartado');
  ok(buildFullTextContent(eng, 'X.1').body.includes('Apartado de la clave con punto'), 'P10 X.1 debe devolver su texto');
  ok(buildFullTextContent(eng, 'K').body.includes('Segundo apartado'), 'P10 K debe devolver todos los apartados');
  /* con paragraphs sigue igual */
  ok(buildFullTextContent(motor('A'), 'K.1').body.includes('Literal 1 de K'), 'P10 con paragraphs no debe cambiar');
}

seccion('P11 · el clic en un número sin data-ref no abre panel');
{
  const SEL = '.anum[data-ref], .art-num[data-ref], .art-hd-num[data-ref], .ap-n[data-ref]';
  const caja = document.createElement('div');
  caja.innerHTML = '<span class="anum" id="s">1</span><button class="anum" data-ref="K.1" id="b">1</button>';
  ok(!caja.querySelector('#s').closest(SEL), 'P11 el span.anum no debe casar');
  ok(!!caja.querySelector('#b').closest(SEL), 'P11 el botón .anum con data-ref debe casar');
}

seccion('P12 · hallazgos de revisión');
{
  /* colisión: «K.2» es a la vez sección y apartado 2 de K → manda el apartado */
  const colis = { ...motor('B'), sections: { ...SECCIONES, 'K.2': { title: 'Sección K.2', text: 'Texto de la sección homónima.' } } };
  colis.source = colis.sections;
  const { buildFullTextContent } = await import('../../src/core/panels.js');
  const b = buildFullTextContent(colis, 'K.2').body;
  ok(b.includes('Segundo apartado') && !b.includes('sección homónima'), 'P12 K.2 debe resolver el apartado, no la sección homónima');
  ok(buildFullTextContent(colis, 'X.1').body.includes('Apartado de la clave con punto'), 'P12 X.1 sigue resolviendo por clave entera');
  /* título sin duplicar */
  const igual = { ...motor('B'), labelFor: k => (SECCIONES[k] || {}).title || k };
  const t = buildFullTextContent(igual, 'X.1').title;
  ok(t === 'Título de X.1', 'P12 título duplicado: ' + t);
  /* pregunta con span anidado y con clases extra */
  const U = motor('B', UNICO);
  const n = pintar(U, { sig: '1', name: 'N', artNums: ['K'], desc: '<span class="crit-q">¿Q <span class="k">k</span> fin?</span> RESTO-OCULTO', truco: 'T' });
  const dq = n.card.querySelector('.desc');
  ok(dq.querySelector('.crit-q').textContent === '¿Q k fin?' && dq.querySelector('.desc-resto[hidden]') && dq.querySelector('.desc-resto').textContent.trim() === 'RESTO-OCULTO', 'P12 crit-q con span anidado mal partido');
  const x = pintar(U, { sig: '1', name: 'N', artNums: ['K'], desc: '<span class="crit-q big">¿Q?</span> resto', truco: 'T' });
  ok(!x.card.querySelector('.desc').hasAttribute('hidden') && x.card.querySelector('.crit-q'), 'P12 crit-q con clase extra pierde la pregunta');
  /* claves ausentes parciales */
  const p = pintar(U, { sig: '1', name: 'N', artNums: ['K', 'zz'], desc: '<span class="crit-q">¿Q?</span>' });
  ok(p.card.getAttribute('data-variante-claves-ausentes') === 'zz', 'P12 falta rastro de clave parcial ausente');
  /* clave de engine.card mal escrita */
  const v = pintar(motor('B', { card: { variant: 'texto-unico' } }), TARJETAS.sinIllusSinPregunta);
  ok(v.card.getAttribute('data-card-clave-desconocida') === 'variant', 'P12 falta rastro de engine.card.variant');
  ok(!pintar(U, TARJETAS.conIllusYPregunta).card.hasAttribute('data-card-clave-desconocida'), 'P12 falso positivo en engine.card válido');
  /* valor inválido mostrado tal cual */
  for(const val of ['Texto-Unico', 'texto-unico ']){
    const w = pintar(motor('B', { card: { variante: val } }), TARJETAS.sinIllusSinPregunta);
    ok(w.card.getAttribute('data-variante-invalida') === val, 'P12 valor inválido alterado: ' + val);
  }
  /* markId con comillas */
  const mk = pintar(motor('B'), { sig: '1', name: 'n', desc: 'd', truco: 't', artNums: ['K'], markId: 'a"b' });
  ok(mk.card.getAttribute('data-mark-id') === 'a"b', 'P12 markId con comillas rompe el atributo');
  /* buscador: el camino por defecto no filtra lo hidden */
  const { setRegistry } = await import('../../src/registry.js');
  const { buildIndex, invalidateIndex } = await import('../../src/core/content-index.js');
  setRegistry([{ id: 't2', titulo: 'T', k: 'Tema 2', renderContent: (el) => {
    el.innerHTML = '<div id="g2"></div>';
    renderCardTreesInto(el, motor('B'), [{ containerId: 'g2', cls: 'c-test', cards: [{ sig: '1', name: 'Con widget', artNums: ['L'], desc: 'Resumen <button hidden>PalabraOculta</button> fin', truco: 'T' }] }]);
  } }]);
  invalidateIndex();
  const e = buildIndex().find(z => z.title.includes('Con widget'));
  ok(e && e.text.includes('PalabraOculta'), 'P12 el índice por defecto no debe quitar lo hidden');
  invalidateIndex();
  /* CSS: lo oculto lo es siempre */
  const css = readFileSync(join(AQUI, '../../styles/shared.css'), 'utf8');
  ok(!/card--unico \[hidden\]:not\(:has/.test(css), 'P12 el CSS de texto único no debe tener la excepción :has(mark.hl)');
}

/* ====================== Vista de lectura (fases 1-3) ====================== */
const LEC = { card: { variante: 'lectura' } };
const click = (el) => el.dispatchEvent(new window.Event('click', { bubbles: true }));
const SNAP_U = JSON.parse(readFileSync(RUTA_SNAP_U, 'utf8'));
const CON_ARTNUMS = Object.entries(TARJETAS).filter(([, c]) => c.artNums && c.artNums.some(k => SECCIONES[k]));

seccion('P13 · texto-unico idéntico a la instantánea de la v0.14.0');
for(const m of ['A', 'B']){
  for(const [nombre, c] of Object.entries(TARJETAS)){
    const r = pintar(motor(m, UNICO), c);
    const s = SNAP_U[m + ':' + nombre];
    ok(!!s && r.html === s.html, `P13 ${m}:${nombre} HTML distinto de la v0.14.0`);
    ok(!!s && r.text === s.text, `P13 ${m}:${nombre} texto distinto de la v0.14.0`);
  }
}

seccion('P14 · lectura: mismo textContent que texto-unico y que el modelo base');
for(const m of ['A', 'B']){
  for(const [nombre, c] of Object.entries(TARJETAS)){
    const lec = pintar(motor(m, LEC), c);
    const clave = `${m}:${nombre}`;
    ok(lec.text === SNAP[clave].text, `P14 ${clave} textContent de lectura distinto del base`);
    ok(lec.text === SNAP_U[clave].text, `P14 ${clave} textContent de lectura distinto del de texto-unico`);
  }
}

seccion('P15 · lectura: mismos id y data-mark-id');
for(const m of ['A', 'B']){
  for(const [nombre, c] of Object.entries(TARJETAS)){
    const uni = pintar(motor(m, UNICO), c), lec = pintar(motor(m, LEC), c);
    const clave = `${m}:${nombre}`;
    ok(ids(lec.card) === ids(uni.card), `P15 ${clave} conjunto de id distinto`);
    ok(lec.card.getAttribute('data-mark-id') === uni.card.getAttribute('data-mark-id'), `P15 ${clave} data-mark-id distinto`);
  }
}

seccion('P16 · lectura: clases y atributos');
for(const m of ['A', 'B']){
  for(const [nombre] of CON_ARTNUMS){
    const r = pintar(motor(m, LEC), TARJETAS[nombre]);
    const clave = `${m}:${nombre}`;
    ok(r.card.classList.contains('card--unico') && r.card.classList.contains('card--lectura'), `P16 ${clave} sin card--unico/card--lectura`);
    ok(r.card.getAttribute('data-variante') === 'lectura', `P16 ${clave} data-variante`);
    ok(['1', '2', '3'].includes(r.card.getAttribute('data-nivel')), `P16 ${clave} data-nivel`);
  }
}

seccion('P17 · lectura: sin botón de destapar ni frase «Debajo hay…»');
for(const m of ['A', 'B']){
  for(const [nombre] of CON_ARTNUMS){
    const r = pintar(motor(m, LEC), TARJETAS[nombre]), clave = `${m}:${nombre}`;
    ok(!r.card.querySelector('.lec-destapar'), `P17 ${clave} no debe llevar botón lec-destapar`);
    ok(r.card.querySelectorAll('button').length === pintar(motor(m, UNICO), TARJETAS[nombre]).card.querySelectorAll('button').length, `P17 ${clave} no debe llevar más botones que texto-unico`);
    ok(!r.card.hasAttribute('data-debajo') && !r.html.includes('data-debajo') && !r.html.includes('Debajo hay'), `P17 ${clave} lleva restos de «Debajo hay…»`);
    const head = r.card.querySelector('.card-head');
    ok(head && head.nextElementSibling && head.nextElementSibling.classList.contains('u-compat'), `P17 ${clave} tras .card-head debe venir .u-compat`);
  }
}

seccion('P18 · lectura: el render no trae nada de tapar');
{
  const E = motor('B', LEC);
  for(const c of [{ sig: '1', name: 'n', artNums: ['M'] }, { sig: '1', name: 'n', artNums: ['M'], truco: 't', extra: '<table><tr><td>x</td></tr></table>' }, { sig: '1', name: 'n', artNums: ['K'] }]){
    const r = pintar(E, c);
    ok(!/lec-destapar|lec-valora|lec-retapar|data-lec-cuenta|aria-expanded/.test(r.html), 'P18 el HTML de lectura no debe llevar controles de tapar');
  }
}

seccion('P19 · sig partido y glosario');
{
  /* linkedom no trae NodeFilter: el recorrido del glosario necesita sus constantes. */
  if(!globalThis.NodeFilter) globalThis.NodeFilter = { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 };
  /* Su TreeWalker tampoco respeta el filtro (envolvería hasta el texto de un
     botón): se sustituye por uno mínimo, solo para nodos de texto. */
  const walkerReal = document.createTreeWalker;
  document.createTreeWalker = (raiz, _que, filtro) => {
    const nodos = [];
    (function rec(n){
      for(const h of n.childNodes){
        if(h.nodeType === 3){ if(!filtro || filtro.acceptNode(h) === 1) nodos.push(h); }
        else rec(h);
      }
    })(raiz);
    let i = 0;
    return { nextNode: () => nodos[i++] || null };
  };
  const { wrapGlossary } = await import('../../src/core/glossary.js');
  const E = motor('B', LEC);
  const a = pintar(E, { sig: 'PR4.3', name: 'n', desc: 'd', truco: 't', artNums: ['K'] });
  ok(a.card.querySelector('.sig-pref') && a.card.querySelector('.sig-pref').textContent === 'PR', 'P19 falta .sig-pref «PR»');
  ok(a.card.querySelector('.sig').textContent === 'PR4.3', 'P19 el texto del .sig cambia');
  const b = pintar(E, { sig: '4.3', name: 'n', desc: 'd', truco: 't', artNums: ['K'] });
  ok(!b.card.querySelector('.sig-pref'), 'P19 «4.3» no debe llevar .sig-pref');
  wrapGlossary(a.caja, { glossary: { PR: 'Prueba' } });
  ok(a.caja.querySelector('.sig-pref .acro') === null, 'P19 el glosario convierte el prefijo del sig en acrónimo');
  document.createTreeWalker = walkerReal;
}

seccion('P20 · nivel por grupo');
{
  const niveles = (sigs, extra) => {
    document.body.innerHTML = '<div id="g"></div>';
    const cards = sigs.map((s, i) => ({ sig: s, name: 'n', desc: 'd', truco: 't', artNums: ['K'], ...((extra && extra[i]) || {}) }));
    renderCardTreesInto(document, motor('B', LEC), [{ containerId: 'g', cls: 'c', cards }]);
    const r = [...document.querySelectorAll('#g .card')].map(c => c.getAttribute('data-nivel') + (c.hasAttribute('data-nivel-invalido') ? '!' : ''));
    document.body.innerHTML = '';
    return r.join(',');
  };
  ok(niveles(['MT3.2.0', 'MT3.2.0.1', 'MT3.2.0.1.1', 'MT3.2.0.1.1.1']) === '1,2,3,3', 'P20 caso 1: ' + niveles(['MT3.2.0', 'MT3.2.0.1', 'MT3.2.0.1.1', 'MT3.2.0.1.1.1']));
  ok(niveles(['MT3.2.0', 'MT3.2.1', 'MT3.2.1.1', 'MT3.2.1.1.1']) === '1,1,2,3', 'P20 caso 2');
  ok(niveles(['CS1', 'CS1.1']) === '1,2', 'P20 caso 3');
  ok(niveles(['A1', 'A1.1'], [{ nivel: 2 }, {}]) === '2,2', 'P20 nivel fijado: ' + niveles(['A1', 'A1.1'], [{ nivel: 2 }, {}]));
  ok(niveles(['A1', 'A1.1'], [{ nivel: 0 }, {}]) === '1!,2', 'P20 nivel inválido: ' + niveles(['A1', 'A1.1'], [{ nivel: 0 }, {}]));
}

seccion('P21 · respaldo en lectura');
{
  /* En un tema de lectura el respaldo entra en el recorrido y se maqueta sin caja. */
  for(const nombre of ['sinArtNums', 'claveInexistente']){
    const r = pintar(motor('B', LEC), TARJETAS[nombre]), base = pintar(motor('B'), TARJETAS[nombre]);
    ok(r.card.classList.contains('card--lectura') && r.card.classList.contains('card--lec-resp') && !r.card.classList.contains('card--unico'), `P21 ${nombre}: el respaldo de un tema de lectura debe llevar card--lectura card--lec-resp`);
    ok(r.card.hasAttribute('data-variante-respaldo') && r.card.getAttribute('data-nivel') === '1', `P21 ${nombre}: atributos del respaldo`);
    ok(r.text === base.text, `P21 ${nombre}: textContent distinto del modelo base`);
    ok(ids(r.card) === ids(base.card) && r.card.getAttribute('data-mark-id') === base.card.getAttribute('data-mark-id'), `P21 ${nombre}: id o data-mark-id distintos`);
    ok(!r.card.querySelector('.illus:not([hidden])'), `P21 ${nombre}: el dibujo del respaldo sigue oculto`);
  }
  /* fuera de un tema de lectura (texto-unico, o lectura pedida solo por una tarjeta) sigue con caja */
  for(const [E, c] of [[motor('B', UNICO), TARJETAS.sinArtNums], [motor('B'), { ...TARJETAS.sinArtNums, variante: 'lectura' }]]){
    const r = pintar(E, c);
    ok(!r.card.classList.contains('card--lectura') && !r.card.classList.contains('card--lec-resp') && !r.card.hasAttribute('data-nivel'), 'P21 sin tema de lectura el respaldo no cambia');
  }
}

seccion('P22 · «Lectura» no es una variante');
{
  const r = pintar(motor('B', { card: { variante: 'Lectura' } }), TARJETAS.sinIllusSinPregunta);
  ok(r.card.getAttribute('data-variante-invalida') === 'Lectura', 'P22 falta data-variante-invalida');
  const sin = r.html.replace(' data-variante-invalida="Lectura"', '');
  ok(sin === pintar(motor('B'), TARJETAS.sinIllusSinPregunta).html, 'P22 el HTML no es el del modelo base');
}

seccion('P23 · en lectura el repaso no se aplica');
{
  const { bindCardInteractions } = await import('../../src/core/render-tema.js');
  document.body.classList.add('repaso');
  const l = pintar(motor('B', LEC), TARJETAS.conIllusYPregunta);
  bindCardInteractions(l.caja);
  click(l.card.querySelector('.card-head'));
  ok(!l.card.classList.contains('revealed'), 'P23 el título no debe destapar en lectura');
  click(l.card.querySelector('.puntos'));
  ok(!l.card.classList.contains('revealed'), 'P23 el texto no debe destapar en lectura');
  const u = pintar(motor('B', UNICO), TARJETAS.conIllusYPregunta);
  bindCardInteractions(u.caja);
  click(u.card.querySelector('.card-head'));
  ok(u.card.classList.contains('revealed'), 'P23 el título de texto-unico sigue destapando');
  document.body.classList.remove('repaso');
}

seccion('P24 · pulsar el texto de texto-unico solo destapa');
{
  const { bindCardInteractions } = await import('../../src/core/render-tema.js');
  const u = pintar(motor('B', UNICO), TARJETAS.conIllusYPregunta);
  bindCardInteractions(u.caja);
  click(u.card.querySelector('.puntos'));
  ok(!u.card.classList.contains('revealed'), 'P24 sin repaso no debe hacer nada');
  document.body.classList.add('repaso');
  click(u.card.querySelector('.puntos'));
  ok(u.card.classList.contains('revealed'), 'P24 con repaso debe destapar');
  click(u.card.querySelector('.puntos'));
  ok(u.card.classList.contains('revealed'), 'P24 el segundo clic no debe volver a tapar');
  document.body.classList.remove('repaso');
}

seccion('P23b · saltos a un ancla en lectura');
{
  const { revealAnchor } = await import('../../src/core/panels.js');
  window.HTMLElement.prototype.scrollIntoView = function(){};
  let n = 0;
  const cuenta = () => n++;
  document.addEventListener('lec:cambio', cuenta);
  document.body.innerHTML = '';
  const l = pintar(motor('B', LEC), { sig: '1', name: 'n', desc: 'd', truco: 't', artNums: ['K'] });
  document.body.appendChild(l.caja);
  document.body.classList.add('repaso');
  for(const a of ['art-K', 'K', 'art-K-2']){
    ok(revealAnchor(a) === true, 'P23b ' + a + ' debe encontrarse');
    ok(!l.card.classList.contains('revealed'), 'P23b ' + a + ' no debe destapar nada en lectura');
  }
  ok(n === 0, 'P23b ya no se lanza lec:cambio, salió ' + n);
  document.removeEventListener('lec:cambio', cuenta);
  document.body.innerHTML = '';
  document.body.classList.remove('repaso');
}

seccion('P25 · buscador: número y texto separados');
{
  const { setRegistry } = await import('../../src/registry.js');
  const { buildIndex, invalidateIndex } = await import('../../src/core/content-index.js');
  for(const [nombre, E] of [['unico', motor('B', UNICO)], ['lectura', motor('B', LEC)]]){
    setRegistry([{ id: 'tp25' + nombre, titulo: 'T', k: 'Tema 1', renderContent: (el) => {
      el.innerHTML = '<div id="g25"></div>';
      renderCardTreesInto(el, E, [{ containerId: 'g25', cls: 'c-test', cards: [{ sig: '1', name: 'Tarjeta veinticinco', desc: '<span class="crit-q">¿Q?</span> r', truco: 't', artNums: ['K'] }] }]);
    } }]);
    invalidateIndex();
    const e = buildIndex().find(z => z.title.includes('Tarjeta veinticinco'));
    ok(!!e, `P25 ${nombre}: la tarjeta no está en el índice`);
    if(e){
      ok(!/\d[A-ZÁÉÍÓÚ¿]/.test(e.text), `P25 ${nombre}: número pegado al texto: ${e.text}`);
      ok(!/[.;:»)]\d/.test(e.text), `P25 ${nombre}: apartados pegados: ${e.text}`);
    }
    invalidateIndex();
  }
}

seccion('P26 · hoja de estilos de lectura');
{
  const css = readFileSync(join(AQUI, '../../styles/lectura.css'), 'utf8');
  const idx = readFileSync(join(AQUI, '../../styles/index.css'), 'utf8');
  const iS = idx.indexOf("@import './shared.css'"), iL = idx.indexOf("@import './lectura.css'"), iN = idx.indexOf("@import './navbar.css'");
  ok(iS >= 0 && iL > iS && iN > iL, 'P26 index.css debe importar lectura.css tras shared.css y antes de navbar.css');
  ok(!/border-radius:\s*999px/.test(css) && !/border-radius:\s*50%/.test(css), 'P26 lectura.css lleva píldoras');
  const regla = (sel) => { const i = css.indexOf(sel + '{'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
  ok(/\.truco::before\{content:"Pista de examen"/.test(css), 'P26 la pista lleva su rótulo por content');
  ok(/\.truco::after\{content:""[^}]*mask/.test(css), 'P26 la bombilla de la pista se dibuja por CSS (máscara), no con texto');
  ok(!/border-left/.test(regla('.card.card--lectura .truco')), 'P26 la pista ya no es un filete a la izquierda');
  ok(/\.tema--lectura \.bm-chip\{[^}]*border-radius:3px/.test(css), 'P26 el chip del marcador debe ser sobrio, no una píldora');
  ok(/\.card\.card--lectura table:where\(\.card > table,table:has\(> caption\),\.tablewrap table,\.tscroll > table,\[class\*="wrap"\] > table:where\(:not\(\[data-widget\]:has\(textarea\) table\)\)\)\{display:block;width:fit-content;max-width:100%;overflow-x:auto/.test(css), 'P26 las tablas se desplazan por dentro y no desbordan la página');
  ok(/thead th\{[^}]*background:color-mix\(in srgb,var\(--accent\) 14%/.test(css), 'P26 la cabecera de las tablas lleva la tinta del bloque');
  ok(/body:has\(\.tema--lectura\)\{--paper:#F9F4EE/.test(css) && /\.tema--lectura\{[^}]*--a1:#5A2146[^}]*--a2:#0B6E77/.test(css), 'P26 la paleta C (vino y turquesa) cuelga de .tema--lectura');
  ok(/--f-title:"Spectral"/.test(css) && /--f-read:"Lora"/.test(css) && /--f-label:"Manrope"/.test(css), 'P26 faltan las tres fuentes con su pila de respaldo');
  ok(/\[data-bloque="2"\]\{--bloque:#946000/.test(css), 'P26 faltan los acentos por bloque');
  ok(/\.card\.card--lectura\[data-mark-level="3"\]\{[^}]*background:var\(--tinte\)[^}]*border-radius:6px/.test(css), 'P26 la prioridad debe teñir el punto entero (fondo, esquinas de 6 px)');
  ok(/\[data-mark-level="1"\][^}]*--tinte:#FAF4DB/.test(css) && /\[data-mark-level="3"\][^}]*--tinte:#FAD9D1|--tinte:#FADAD2/.test(css), 'P26 faltan los tintes por nivel');
  ok(/\.lec-ind \.sus-puntos a\[data-prio\]\{border-right:3px solid var\(--mk\)\}/.test(css), 'P26 el índice marca la prioridad');
  ok(/\.lec-prog-barra\{height:6px;[^}]*border-radius:3px/.test(css) && !/\.lec-prog[^{]*\{[^}]*border-radius:(999|50%)/.test(css), 'P26 la barra de progreso es un rectángulo de esquinas discretas, no una píldora');
  ok(/\.lec-rastro::after\{[^}]*var\(--p,0\)/.test(css), 'P26 la barra de rastro lleva su raya de progreso');
  ok(/\.lec-t-ini\{--ico:url\(/.test(css) && /\.lec-t-fin\{--ico:url\(/.test(css) && /\.lec-t::before\{[^}]*mask:var\(--ico\)/.test(css), 'P26 los botones de inicio y final dibujan su icono por máscara CSS (van vacíos)');
  ok(/\.lec-ind li\[data-tramo="fuera"\]\{opacity:/.test(css) && /\.lec-ind li\[data-aqui\] \.t::after/.test(css), 'P26 el índice atenúa lo de fuera del tramo y marca el punto del marcador');
  ok(/\.tema--lectura \.controls\{grid-template-columns:repeat\(5,1fr\)\}/.test(css), 'P26 la barra de abajo de lectura tiene 5 huecos (ya no hay «Tapar»)');
  ok(!/@import\s+(url\()?\s*["']?(https?:)?\/\//.test(css) && !/https?:\/\/fonts\./.test(css), 'P26 lectura.css no debe importar nada de una URL externa (el SDK funciona sin red)');
  const fuentes = readFileSync(join(AQUI, '../../styles/fonts.css'), 'utf8');
  for(const fam of ['Spectral', 'Lora', 'Manrope']){
    const re = new RegExp("font-family:'" + fam + "';\\s*src:url\\('\\./fonts/([^']+\\.woff2)'\\)", 'g');
    const ficheros = [...fuentes.matchAll(re)].map(m => m[1]);
    ok(ficheros.length > 0, `P26 fonts.css no declara ${fam}`);
    for(const f of ficheros) ok(existsSync(join(AQUI, '../../styles/fonts', f)), `P26 falta el fichero de fuente ${f}`);
  }
  for(const l of ['Spectral', 'Lora', 'Manrope'])
    ok(existsSync(join(AQUI, '../../styles/fonts/LICENSES', l + '-OFL.txt')), `P26 falta la licencia de ${l}`);
  ok(/min-width:1100px\)\{[^@]*lec-con-indice\{max-width:none;padding-left:24px/.test(css), 'P26 desde 1100 px el panel se pega al borde y la lectura usa el ancho');
  ok(/@media \(max-width:859px\)\{[^@]*\.sig\{flex:1 1 0;order:1[^@]*\.mark-btn\{order:3[^@]*\.note-btn\{order:4[^@]*\.name\{order:5;flex:0 0 100%/.test(css), 'P26 en móvil la prioridad y la nota van en la línea del número, y el título debajo');
}

/* ---------- Vista de lectura: panel, rastro, índice y valoración (P27-P31) ---------- */
/* Monta la página mínima que pinta tema.js y la vista con tres puntos. La
   geometría se simula: cada pieza ocupa 1000 px y «scrollIntoView» mueve el
   desplazamiento hasta ella, lo justo para que «dónde estás» tenga qué medir. */
let Y27 = 0;
const ORDEN27 = '.apartado-head, .band, .card';
function montarLectura(tema){
  document.body.innerHTML =
    '<div class="wrap tema--lectura"><div class="lec-cuerpo"><aside id="lecPanel"><div class="lec-barra">'
    + '<div id="lecProgreso" class="lec-prog"></div></div>'
    + '<nav id="lecIndice"></nav></aside><div class="lec-columna">'
    + '<div id="lecRastro"><ol id="lecMigas"></ol><button id="lecAnterior" type="button"></button><span id="lecRP"></span><span id="lecDonde"></span>'
    + '<button id="lecSiguiente" type="button"></button></div>'
    + '<div id="temaContent"><div class="apartado-head" id="ap1"><h2>Parte uno</h2></div>'
    + '<div class="band" id="b1"><span class="rom">1</span><h2>Bloque uno</h2></div><div id="g27"></div></div></div></div></div>'
    + '<button id="bookmarkBtn" type="button"></button><div id="lecIndicePop"></div>';
  renderCardTreesInto(document, motor('B', LEC), [{ containerId: 'g27', cls: 'c', cards: [
    { sig: 'PR4.3', name: 'Primero', desc: '<span class="crit-q">¿Uno?</span> r', truco: 't', artNums: ['K'], markId: 'm1' },
    { sig: 'PR4.3.1', name: 'Segundo', desc: '<span class="crit-q">¿Dos?</span> r', truco: 't', artNums: ['L'], markId: 'm2' },
    { sig: 'PR4.3.2', name: 'Tercero', desc: '<span class="crit-q">¿Tres?</span> r', truco: 't', artNums: ['M'], markId: 'm3' }
  ] }]);
  return document.getElementById('temaContent');
}
function simularGeometria(){
  const pos = (el) => [...document.querySelectorAll(ORDEN27)].indexOf(el);
  window.HTMLElement.prototype.getBoundingClientRect = function(){
    const i = this.matches && this.matches(ORDEN27) ? pos(this) : -1;
    if(i < 0) return { top: 0, bottom: 0, height: 0, width: 0 };
    return { top: i * 1000 - Y27, bottom: i * 1000 - Y27 + 900, height: 900, width: 600 };
  };
  window.HTMLElement.prototype.scrollIntoView = function(){ const i = pos(this); if(i >= 0) Y27 = i * 1000; };
  window.scrollBy = () => {};
}
const esperar = (ms = 5) => new Promise(r => setTimeout(r, ms));
const ID27 = { id: 'tema27' };

seccion('P27 · rastro: tramos, «n de M» y Anterior / Siguiente');
{
  const { mountLectura } = await import('../../src/core/lectura.js');
  const { bindCardInteractions } = await import('../../src/core/render-tema.js');
  simularGeometria(); Y27 = 0;
  const antes = montarLectura(ID27);
  const textos = [...antes.querySelectorAll('.card')].map(c => c.textContent);
  const ac = new AbortController();
  mountLectura(document, ID27, { signal: ac.signal });
  bindCardInteractions(antes);
  const migas = () => document.getElementById('lecMigas');
  ok(document.getElementById('lecDonde').textContent === '1 de 3', 'P27 «1 de 3», salió ' + document.getElementById('lecDonde').textContent);
  ok(document.getElementById('lecAnterior').disabled && !document.getElementById('lecSiguiente').disabled, 'P27 Anterior debe estar apagado al principio');
  ok(migas().textContent.includes('Parte uno') && migas().textContent.includes('Bloque 1'), 'P27 faltan los tramos de parte y bloque: ' + migas().textContent);
  const aqui = migas().querySelector('li.lec-aqui');
  ok(aqui && aqui.querySelector('.n').textContent === '4.3' && aqui.textContent.includes('Primero'), 'P27 el último tramo no es «4.3 Primero»');
  ok(aqui && aqui.getAttribute('aria-current') === 'location', 'P27 el tramo actual no marca aria-current');
  click(document.getElementById('lecSiguiente')); await esperar();
  ok(document.getElementById('lecDonde').textContent === '2 de 3', 'P27 Siguiente no avanza: ' + document.getElementById('lecDonde').textContent);
  ok(migas().querySelector('a[data-mark="m1"]'), 'P27 el punto 4.3 cuelga de su sección y debe ser un tramo enlazado');
  click(document.getElementById('lecSiguiente')); await esperar();
  ok(document.getElementById('lecSiguiente').disabled, 'P27 Siguiente debe apagarse en el último punto');
  click(document.getElementById('lecAnterior')); await esperar();
  ok(document.getElementById('lecDonde').textContent === '2 de 3', 'P27 Anterior no retrocede');
  const despues = [...antes.querySelectorAll('.card')].map(c => c.textContent);
  ok(despues.every((t, i) => t === textos[i]), 'P27 montar la vista cambia el textContent de una tarjeta');
  ac.abort();
}

seccion('P27b · el punto actual es el que ha llegado a la línea de lectura');
{
  const { mountLectura } = await import('../../src/core/lectura.js');
  simularGeometria(); Y27 = 0;
  montarLectura(ID27);
  const ac = new AbortController();
  mountLectura(document, ID27, { signal: ac.signal });
  const donde = () => document.getElementById('lecDonde').textContent;
  window.innerHeight = 800;   // tope 90 + 33 % de lo que queda = 323
  /* el título del segundo punto sigue bajo la línea (top 400): se lee el primero */
  Y27 = 3000 - 400; window.dispatchEvent(new window.Event('scroll')); await esperar(30);
  ok(donde() === '1 de 3', 'P27b con el título del 2.º punto bajo la línea debe seguir el 1.º, salió ' + donde());
  /* ya ha subido hasta la línea (top 250, aún por debajo de la barra): es el 2.º */
  Y27 = 3000 - 250; window.dispatchEvent(new window.Event('scroll')); await esperar(30);
  ok(donde() === '2 de 3', 'P27b con el título a 250 px (la barra acaba en 90) debe ser el 2.º, salió ' + donde());
  ok(document.querySelector('#lecMigas .lec-aqui').textContent.includes('Segundo'), 'P27b el rastro no sigue al índice');
  ac.abort();
  delete window.innerHeight;
}

const prog = () => document.getElementById('lecProgreso');
const campo = (sel, caja = prog()) => { const e = caja.querySelector(sel); return e ? e.textContent : null; };
const anclaDe = (cont, i) => cont.querySelectorAll('.card')[i].querySelector('[id]').id;
async function montar27(){
  const { mountLectura } = await import('../../src/core/lectura.js');
  const { bindCardInteractions } = await import('../../src/core/render-tema.js');
  simularGeometria(); Y27 = 0;
  const cont = montarLectura(ID27);
  const ac = new AbortController();
  const lec = mountLectura(document, ID27, { signal: ac.signal });
  bindCardInteractions(cont);
  return { cont, ac, lec, cards: [...cont.querySelectorAll('.card')] };
}

seccion('P28 · índice: puntos, banderitas y saltos');
{
  localStorage._d.clear();
  const { cont, ac, lec, cards } = await montar27();
  for(const id of ['lecIndice', 'lecIndicePop']){
    const caja = document.getElementById(id);
    ok(caja.querySelectorAll('a[data-mark]').length === 3, `P28 ${id}: debe haber un enlace por punto`);
    ok(caja.querySelector('li[data-banda="b1"] .num').textContent === '1', `P28 ${id}: falta el número del bloque`);
    ok(caja.querySelector('a[data-mark="m1"] .n').textContent === '4.3', `P28 ${id}: el número de «PR4.3» debe ser «4.3»`);
    ok(!caja.querySelector('ol.lec-ind').hasAttribute('data-prog'), `P28 ${id}: sin tramo ni marcador no hay cuadrados`);
    const filas = caja.querySelectorAll('li.lec-i-ep');
    ok([...filas].every(li => li.querySelector('.lec-t-ini[aria-label="Empiezo a estudiar aquí"]') && li.querySelector('.lec-t-fin[aria-label="Termino de estudiar aquí"]')), `P28 ${id}: cada fila lleva sus dos botones con aria-label`);
    ok([...caja.querySelectorAll('.lec-t')].every(b => b.textContent === ''), `P28 ${id}: los botones de las filas van vacíos`);
  }
  ok(document.querySelector('.wrap').classList.contains('lec-con-indice'), 'P28 el wrap no recibe lec-con-indice');
  ok(document.querySelector('#lecIndice a[aria-current]').getAttribute('data-mark') === 'm1', 'P28 el punto actual no está marcado');
  ok(document.querySelector('#lecIndice li[data-banda="b1"]').classList.contains('actual'), 'P28 el bloque actual no está abierto');
  click(document.querySelector('#lecIndice a[data-mark="m3"]')); await esperar();
  ok(!cards[2].classList.contains('revealed'), 'P28 ir a un punto no destapa nada');
  ok(document.getElementById('lecDonde').textContent === '3 de 3', 'P28 el salto no mueve «dónde estás»: ' + document.getElementById('lecDonde').textContent);
  /* la prioridad de la tarjeta se ve como marca en el índice (sin tocar el texto de la tarjeta) */
  const antesTxt = cards[2].textContent;
  cards[2].setAttribute('data-mark-level', '3'); lec.pintar();
  ok(document.querySelector('#lecIndice a[data-mark="m3"]').getAttribute('data-prio') === '3', 'P28 el índice no refleja la prioridad 3');
  ok(!document.querySelector('#lecIndice a[data-mark="m1"]').hasAttribute('data-prio'), 'P28 un punto sin prioridad no lleva marca');
  cards[2].removeAttribute('data-mark-level'); lec.pintar();
  ok(!document.querySelector('#lecIndice a[data-mark="m3"]').hasAttribute('data-prio'), 'P28 al quitar la prioridad la marca desaparece');
  ok(cards[2].textContent === antesTxt, 'P28 la prioridad no cambia el textContent');
  /* los botones del índice fijan el tramo, y el desplegable sigue abierto (retiene el clic) */
  click(document.querySelector('#lecIndice li[data-k="1"] .lec-t-ini')); await esperar();
  ok(JSON.parse(localStorage.getItem('apuntes-tramo')).tema27.ini === 'm2', 'P28 el botón de la fila no guarda el inicio');
  ok(document.querySelector('#lecIndice li[data-k="1"]').hasAttribute('data-ini') && document.querySelector('#lecIndice li[data-k="0"]').getAttribute('data-tramo') === 'fuera', 'P28 el índice no marca el inicio ni atenúa lo que queda fuera');
  ok(document.querySelector('#lecIndice li[data-k="2"]').getAttribute('data-tramo') === 'dentro', 'P28 lo posterior al inicio debe quedar dentro del tramo');
  ok(cards[1].querySelector('.lec-t-ini').getAttribute('aria-pressed') === 'true', 'P28 el botón de la tarjeta no refleja el inicio puesto desde el índice');
  click(document.querySelector('#lecIndicePop li[data-k="2"] .lec-t-fin')); await esperar();
  ok(document.querySelector('#lecIndice li[data-k="2"]').hasAttribute('data-fin'), 'P28 el final puesto desde el desplegable no llega al panel');
  ac.abort();
}

seccion('P28b · el índice y la barra no dependen de #temaContent');
{
  const cont = document.getElementById('temaContent');
  ok(!cont || (!cont.querySelector('#lecIndice') && !cont.querySelector('#lecRastro') && !cont.querySelector('#lecPanel')), 'P28b el panel y el rastro viven fuera de #temaContent');
  ok(!cont || (!cont.querySelector('.lec-prog') && !cont.querySelector('#lecRP') && !cont.querySelector('.lec-i-acc')), 'P28b el progreso (panel, desplegable y rastro) vive fuera de #temaContent');
  const c = cont && cont.querySelector('.card');
  ok(!c || [...c.querySelectorAll('.lec-t')].length === 2, 'P28b cada punto lleva sus dos botones de tramo');
  ok(!c || [...c.querySelectorAll('.lec-t')].every(b => b.textContent === '' && b.getAttribute('aria-label')), 'P28b cada botón vacío necesita aria-label');
  ok(!c || c.querySelector('.lec-tramo').textContent === '', 'P28b el grupo de botones de tramo no añade texto a la tarjeta');
}

seccion('P29 · tramo de estudio: inicio y final');
{
  localStorage._d.clear();
  const { cont, ac, lec, cards } = await montar27();
  const textos = cards.map(c => c.textContent);
  const bt = (i, t) => cards[i].querySelector('.lec-t-' + t);
  const guardado = () => (JSON.parse(localStorage.getItem('apuntes-tramo') || '{}').tema27 || null);
  ok(cards.every(c => c.querySelectorAll('.lec-tramo .lec-t').length === 2), 'P29 cada punto lleva sus dos botones');
  ok(bt(0, 'ini').getAttribute('aria-label') === 'Empiezo a estudiar aquí' && bt(0, 'fin').getAttribute('aria-label') === 'Termino de estudiar aquí', 'P29 los rótulos de los botones');
  ok(campo('.lec-prog-tramo') === 'Todo el tema' && campo('.lec-prog-cifra') === '0 de 3 puntos', 'P29 sin tramo debe decir «Todo el tema» y «0 de 3 puntos»: ' + campo('.lec-prog-tramo') + ' / ' + campo('.lec-prog-cifra'));
  ok(prog().textContent.includes('Marca dónde empiezas y dónde terminas con los botones de cada punto.'), 'P29 falta la guía para marcar el tramo');
  ok(prog().textContent.includes('Coloca el marcador donde vayas.'), 'P29 falta la guía del marcador');
  click(bt(0, 'ini')); await esperar();
  ok(guardado() && guardado().ini === 'm1', 'P29 el inicio no se guarda por tema');
  ok(bt(0, 'ini').getAttribute('aria-pressed') === 'true' && bt(0, 'ini').getAttribute('aria-label') === 'Quitar el inicio del tramo', 'P29 el botón del inicio no refleja que está puesto');
  ok(campo('.lec-prog-tramo') === 'Desde 4.3 hasta el final', 'P29 tramo solo con inicio: ' + campo('.lec-prog-tramo'));
  ok(!prog().textContent.includes('Marca dónde empiezas') && prog().querySelector('[data-acc="quitar"]'), 'P29 con tramo sale «Quitar tramo» y no la guía');
  click(bt(2, 'fin')); await esperar();
  ok(campo('.lec-prog-tramo') === 'De 4.3 a 4.3.2' && campo('.lec-prog-cifra') === '0 de 3 puntos', 'P29 tramo completo: ' + campo('.lec-prog-tramo') + ' / ' + campo('.lec-prog-cifra'));
  click(bt(1, 'ini')); await esperar();
  ok(campo('.lec-prog-tramo') === 'De 4.3.1 a 4.3.2' && campo('.lec-prog-cifra') === '0 de 2 puntos', 'P29 cambiar el inicio: ' + campo('.lec-prog-tramo') + ' / ' + campo('.lec-prog-cifra'));
  ok(bt(0, 'ini').getAttribute('aria-pressed') === 'false' && bt(1, 'ini').getAttribute('aria-pressed') === 'true', 'P29 solo un punto puede ser el inicio');
  /* inicio ≤ final en el orden del tema */
  click(bt(0, 'fin')); await esperar();
  ok(guardado() && guardado().fin === 'm1' && !guardado().ini, 'P29 un final antes del inicio debe quitar el inicio: ' + JSON.stringify(guardado()));
  ok(prog().querySelector('.lec-prog-aviso') && /inicio/.test(campo('.lec-prog-aviso')), 'P29 falta el aviso de que se quitó el inicio');
  ok(campo('.lec-prog-tramo') === 'Del principio a 4.3', 'P29 tramo solo con final: ' + campo('.lec-prog-tramo'));
  click(bt(2, 'ini')); await esperar();
  ok(guardado() && guardado().ini === 'm3' && !guardado().fin, 'P29 un inicio después del final debe quitar el final: ' + JSON.stringify(guardado()));
  click(bt(2, 'ini')); await esperar();
  ok(guardado() === null, 'P29 pulsar otra vez el inicio lo quita (y sin tramo no queda nada guardado)');
  click(bt(1, 'ini')); click(bt(1, 'fin')); await esperar();
  ok(campo('.lec-prog-tramo') === 'Solo 4.3.1' && campo('.lec-prog-cifra') === '0 de 1 punto', 'P29 inicio y final en el mismo punto: ' + campo('.lec-prog-tramo') + ' / ' + campo('.lec-prog-cifra'));
  /* «Quitar tramo», en el panel y en el desplegable */
  click(prog().querySelector('[data-acc="quitar"]')); await esperar();
  ok(guardado() === null && campo('.lec-prog-tramo') === 'Todo el tema', 'P29 «Quitar tramo» del panel no lo quita');
  click(bt(0, 'ini')); await esperar();
  click(document.querySelector('#lecIndicePop [data-acc="quitar"]')); await esperar();
  ok(guardado() === null, 'P29 «Quitar tramo» del desplegable no lo quita');
  /* un punto que ya no existe se descarta */
  localStorage.setItem('apuntes-tramo', JSON.stringify({ tema27: { ini: 'zzz' }, otro: { ini: 'm1' } }));
  lec.pintar();
  ok(campo('.lec-prog-tramo') === 'Todo el tema', 'P29 un inicio que no existe debe ignorarse');
  ok(JSON.parse(localStorage.getItem('apuntes-tramo')).otro.ini === 'm1', 'P29 el tramo de otro tema no se toca');
  ok(cards.every((c, i) => c.querySelector('.lec-tramo').textContent === '' && c.textContent === textos[i]), 'P29 los botones de tramo no cambian el textContent de la tarjeta');
  ac.abort();
}

seccion('P30 · el marcador es el «voy por aquí»');
{
  localStorage._d.clear();
  const { markAnchor, clearBookmark } = await import('../../src/core/bookmark.js');
  const { cont, ac, lec, cards } = await montar27();
  const bt = (i, t) => cards[i].querySelector('.lec-t-' + t);
  const rp = () => document.getElementById('lecRP').textContent;
  const est = (m) => document.querySelector(`#lecIndice a[data-mark="${m}"]`).getAttribute('data-est');
  const cifra = () => campo('.lec-prog-cifra');
  const vas = () => campo('.lec-prog-vas');
  /* sin marcador: 0 y guía */
  click(bt(0, 'ini')); click(bt(2, 'fin')); await esperar();
  ok(cifra() === '0 de 3 puntos' && rp() === '0/3', 'P30 sin marcador el progreso es 0: ' + cifra() + ' / ' + rp());
  ok(prog().textContent.includes('Coloca el marcador donde vayas.') && !prog().querySelector('.lec-prog-vas'), 'P30 sin marcador sale la guía');
  let pulsado = 0;
  document.getElementById('bookmarkBtn').addEventListener('click', () => { pulsado++; });
  click(prog().querySelector('[data-acc="marcador"]'));
  ok(pulsado === 1, 'P30 «Colocar el marcador» debe pulsar el botón del marcapáginas');
  /* con marcador en el 2.º punto */
  markAnchor('tema27', anclaDe(cont, 1)); await esperar();
  ok(cifra() === '2 de 3 puntos' && rp() === '2/3', 'P30 marcador en el 2.º de 3: ' + cifra() + ' / ' + rp());
  ok(vas() === 'Vas por 4.3.1', 'P30 «Vas por 4.3.1», salió: ' + vas());
  const barra = prog().querySelector('.lec-prog-barra');
  ok(barra.getAttribute('aria-valuenow') === '2' && barra.getAttribute('aria-valuemax') === '3' && barra.getAttribute('style').includes('0.6667'), 'P30 la barra no sigue al marcador');
  ok(document.getElementById('lecRastro').style.getPropertyValue('--p').startsWith('0.666'), 'P30 la raya del rastro no sigue al marcador');
  ok(document.querySelector('#lecIndicePop .lec-prog .lec-prog-cifra').textContent === '2 de 3 puntos', 'P30 la cabecera del desplegable repite el progreso');
  ok(est('m1') === 'hecho' && est('m2') === 'hecho' && est('m3') === 'falta', 'P30 cuadrados del índice: ' + [est('m1'), est('m2'), est('m3')]);
  ok(document.querySelector('#lecIndice li[data-k="1"]').hasAttribute('data-aqui') && !document.querySelector('#lecIndice li[data-k="0"]').hasAttribute('data-aqui'), 'P30 el índice marca el punto del marcador');
  ok(document.querySelector('#lecIndice li[data-banda="b1"] .bx').textContent === '2/3 del tramo', 'P30 el bloque debe contar «2/3 del tramo»: ' + document.querySelector('#lecIndice li[data-banda="b1"] .bx').textContent);
  ok(document.querySelector('#lecIndice ol.lec-ind').hasAttribute('data-prog'), 'P30 con tramo o marcador el índice lleva sus cuadrados');
  /* mover el marcador al 3.º y quitarlo: se actualiza en vivo */
  markAnchor('tema27', anclaDe(cont, 2)); await esperar();
  ok(cifra() === '3 de 3 puntos' && vas() === 'Vas por 4.3.2', 'P30 al mover el marcador: ' + cifra() + ' / ' + vas());
  clearBookmark('tema27'); await esperar();
  ok(cifra() === '0 de 3 puntos' && prog().textContent.includes('Coloca el marcador donde vayas.'), 'P30 al quitar el marcador vuelve a 0 y a la guía');
  /* marcador antes y después del tramo */
  click(bt(0, 'ini')); click(bt(1, 'ini')); await esperar();
  markAnchor('tema27', anclaDe(cont, 0)); await esperar();
  ok(cifra() === '0 de 2 puntos' && vas() === 'Vas por 4.3, antes del tramo', 'P30 marcador antes del tramo: ' + cifra() + ' / ' + vas());
  ok(document.querySelector('#lecIndice li[data-k="0"]').getAttribute('data-tramo') === 'fuera' && est('m1') === '', 'P30 lo de fuera del tramo va atenuado y sin cuadrado');
  click(bt(1, 'fin')); await esperar();
  markAnchor('tema27', anclaDe(cont, 2)); await esperar();
  ok(cifra() === '1 de 1 punto' && vas() === 'Vas por 4.3.2, después del tramo', 'P30 marcador después del tramo: ' + cifra() + ' / ' + vas());
  /* marcador en un bloque: aún no ha empezado ninguno de sus puntos */
  markAnchor('tema27', 'b1'); await esperar();
  ok(vas() === 'Vas por el principio del tema' && cifra() === '0 de 1 punto', 'P30 marcador en el bloque: ' + vas() + ' / ' + cifra());
  /* sin tramo, el progreso es sobre todo el tema */
  click(prog().querySelector('[data-acc="quitar"]')); markAnchor('tema27', anclaDe(cont, 1)); await esperar();
  ok(cifra() === '2 de 3 puntos' && campo('.lec-prog-tramo') === 'Todo el tema', 'P30 sin tramo cuenta sobre todo el tema: ' + cifra());
  ok(document.querySelector('#lecIndice li[data-banda="b1"] .bx').textContent === '2/3 leídos', 'P30 sin tramo el bloque cuenta «leídos»');
  /* otra pestaña */
  localStorage.setItem('apuntes-tramo', JSON.stringify({ tema27: { ini: 'm2' } }));
  window.dispatchEvent(new window.Event('storage')); await esperar();
  ok(campo('.lec-prog-tramo') === 'Desde 4.3.1 hasta el final' && cifra() === '1 de 2 puntos', 'P30 un cambio desde otra pestaña debe repintar: ' + cifra());
  /* tras recargar sigue igual (todo sale de localStorage) */
  ac.abort();
  const otra = await montar27();
  ok(campo('.lec-prog-tramo') === 'Desde 4.3.1 hasta el final' && campo('.lec-prog-cifra') === '1 de 2 puntos' && document.getElementById('lecRP').textContent === '1/2', 'P30 al recargar debe verse lo mismo');
  otra.ac.abort();
  localStorage._d.clear();
}

seccion('P30b · lectura no lleva ningún control de tapar');
{
  localStorage._d.clear();
  const { cont, ac } = await montar27();
  document.body.classList.add('repaso');
  const SOBRAN = '.lec-destapar, .lec-retapar, .lec-valora, .lec-v, #lecSwitch, #lecTaparBtn, #lecEstado, #lecReinicio, [data-debajo], [data-lec-cuenta]';
  ok(!document.querySelector(SOBRAN), 'P30b la página montada no debe llevar controles de tapar');
  ok(!cont.querySelector('.card--lectura.revealed') && !cont.querySelector('[data-repaso]'), 'P30b con repaso activo no se tapa ni se marca nada en lectura');
  document.body.classList.remove('repaso');
  ac.abort();
  const leer = (f) => readFileSync(join(AQUI, '../../', f), 'utf8');
  const PROHIBIDO = /lec-destapar|lec-retapar|lec-valora|lecSwitch|lecTaparBtn|lecReinicio|lecEstado|Tapar las respuestas|Empezar de nuevo|data-lec-cuenta|debajoDe|data-debajo|apuntes-repaso/;
  for(const f of ['src/core/lectura.js', 'src/core/render-tema.js', 'src/views/tema.js', 'src/core/panels.js', 'styles/lectura.css']){
    ok(!PROHIBIDO.test(leer(f)), 'P30b ' + f + ' aún nombra algo de tapar, «debajo hay» o las notas retiradas');
  }
}

seccion('P31 · teclas J y K');
{
  const { mountLectura } = await import('../../src/core/lectura.js');
  simularGeometria(); Y27 = 0;
  montarLectura(ID27);
  const ac = new AbortController();
  mountLectura(document, ID27, { signal: ac.signal });
  const tecla = (k, destino = document.body, extra = {}) => {
    const e = new window.Event('keydown', { bubbles: true, cancelable: true });
    e.key = k; Object.assign(e, extra);
    destino.dispatchEvent(e);
  };
  const donde = () => document.getElementById('lecDonde').textContent;
  tecla('j'); await esperar();
  ok(donde() === '2 de 3', 'P31 J no avanza: ' + donde());
  tecla('k'); await esperar();
  ok(donde() === '1 de 3', 'P31 K no retrocede: ' + donde());
  const campo = document.createElement('input');
  document.body.appendChild(campo);
  tecla('j', campo); await esperar();
  ok(donde() === '1 de 3', 'P31 J no debe saltar si se escribe en un campo');
  tecla('j', document.body, { ctrlKey: true }); await esperar();
  ok(donde() === '1 de 3', 'P31 Ctrl+J no debe saltar');
  document.body.classList.add('search-open');
  tecla('j'); await esperar();
  ok(donde() === '1 de 3', 'P31 J no debe saltar con el buscador abierto');
  document.body.classList.remove('search-open');
  ac.abort();   // linkedom ignora `signal` en addEventListener: el desmontaje se comprueba en el navegador
}

seccion('P32 · apartados con rótulo de texto y cabeceras repetidas');
{
  const sec = {
    R: { title: 'Los cuatro lenguajes', text: 'El SGBD aporta lenguajes.' },
    A: { title: 'Modelos lógicos', apartados: [
      { n: '1', text: 'Numérico.' },
      { n: 'DML · manipular datos', text: '<b>DML · manipular datos</b>: insertar.' },
      { n: 'Ojo con esto', text: 'Texto que no repite el rótulo.' },
      { n: 'a)', text: 'Letra corta, cabe en la columna.' } ] },
    B: { title: 'Otro título', apartados: [ { n: '1.2', text: 'x' } ] }
  };
  const et = { R: 'Los cuatro lenguajes', A: 'Modelos lógicos', B: 'Art. B' };
  const eng = (card) => ({ sections: sec, source: sec, keySplit: 'first', labelFor: k => et[k], ...card });
  const c = { sig: '1', name: 'n', desc: 'd', truco: 't', artNums: ['R', 'A', 'B'] };
  const r = pintar(eng(LEC), c);
  const arts = [...r.card.querySelectorAll('.puntos .art')];
  const rot = arts.map(a => a.hasAttribute('data-lec-rotulo') ? (a.getAttribute('data-lec-rotulo') || 'propio') : '-').join(',');
  ok(rot === 'repetido,-,repetido,propio,-,-', 'P32 data-lec-rotulo: ' + rot);
  const hd = [...r.card.querySelectorAll('.art-hd')].map(h => h.hasAttribute('data-lec-rep')).join(',');
  ok(hd === 'true,false', 'P32 data-lec-rep solo cuando etiqueta y título coinciden: ' + hd);
  const u = pintar(eng(UNICO), c);
  ok(!/data-lec-/.test(u.html), 'P32 texto-unico no lleva marcas de lectura');
  ok(u.text === r.text, 'P32 las marcas no cambian el textContent');
}

seccion('P33 · el número con su prefijo, y el respaldo en el recorrido');
{
  localStorage._d.clear();
  const { mountLectura } = await import('../../src/core/lectura.js');
  const gcs = window.getComputedStyle;
  let display = 'none';
  window.getComputedStyle = (el) => el.matches && el.matches('.sig-pref') ? { display } : { display: 'block', top: '' };
  const montar = (cards) => {
    simularGeometria(); Y27 = 0;
    montarLectura(ID27);
    renderCardTreesInto(document, motor('B', LEC), [{ containerId: 'g27', cls: 'c', cards }]);
    const ac = new AbortController();
    mountLectura(document, ID27, { signal: ac.signal });
    const nums = [...document.querySelectorAll('#lecIndice li.lec-i-ep .n')].map(x => x.textContent).join('|');
    return { ac, nums };
  };
  const t = (sig, id) => ({ sig, name: id, desc: 'd', truco: 't', artNums: ['L'], markId: id });
  let m = montar([t('HT1.2', 'a'), t('HT1.3', 'b'), t('CS1.2', 'c')]);
  ok(m.nums === 'HT1.2|HT1.3|CS1.2', 'P33 con un número repetido, todos llevan prefijo: ' + m.nums);
  ok(document.querySelector('#lecMigas .lec-aqui .n').textContent === 'HT1.2', 'P33 la barra lleva el prefijo del número repetido');
  localStorage.setItem('apuntes-tramo', JSON.stringify({ tema27: { ini: 'a', fin: 'b' } }));
  window.dispatchEvent(new window.Event('storage'));
  ok(campo('.lec-prog-tramo') === 'De HT1.2 a HT1.3', 'P33 el tramo no mezcla números con y sin prefijo: ' + campo('.lec-prog-tramo'));
  localStorage._d.clear();
  m.ac.abort();
  m = montar([t('HT1.2', 'a'), t('HT1.3', 'b'), t('CS1.4', 'c')]);
  ok(m.nums === '1.2|1.3|1.4', 'P33 sin números repetidos el prefijo se recorta: ' + m.nums);
  m.ac.abort();
  m = montar([{ ...t('HT1.2', 'a'), extra: '<table><caption>Los avisos de <code>corto</code></caption><tbody><tr><td><code>VARCHAR(255)</code></td><td><code>SELECT nombre FROM alumnos</code></td></tr></tbody></table>' }]);
  const cortos = [...document.querySelectorAll('#temaContent code[data-lec-corto]')].map(x => x.textContent).join('|');
  ok(cortos === 'VARCHAR(255)', 'P33 solo los identificadores cortos, fuera del título, se marcan sin partir: ' + cortos);
  m.ac.abort();
  display = 'inline';
  m = montar([t('AW7.2', 'a'), t('CS1.1', 'b')]);
  ok(m.nums === 'AW7.2|CS1.1', 'P33 si la app enseña .sig-pref no se recorta: ' + m.nums);
  localStorage.setItem('apuntes-tramo', JSON.stringify({ tema27: { ini: 'a', fin: 'b' } }));
  window.dispatchEvent(new window.Event('storage'));
  ok(campo('.lec-prog-tramo') === 'De AW7.2 a CS1.1', 'P33 el tramo lleva el prefijo que se ve: ' + campo('.lec-prog-tramo'));
  ok(document.getElementById('lecRP').getAttribute('data-rot') === 'tramo', 'P33 el progreso compacto dice que cuenta el tramo');
  m.ac.abort();
  localStorage._d.clear();
  display = 'none';
  m = montar([t('2.1', 'a'), { sig: '2.R', name: 'Retos', desc: 'Retos de consulta.', markId: 'retos', extra: '<div data-widget="x">widget</div>' }, t('2.9', 'b')]);
  ok(document.getElementById('lecDonde').textContent === '1 de 3', 'P33 el respaldo cuenta en «n de M»: ' + document.getElementById('lecDonde').textContent);
  ok(m.nums === '2.1|2.R|2.9', 'P33 el respaldo sale en el índice, en su sitio: ' + m.nums);
  ok(document.querySelector('.card[data-mark-id="retos"] .lec-t-ini'), 'P33 el respaldo lleva sus botones de tramo');
  ok(document.getElementById('lecRP').getAttribute('data-rot') === 'leídos', 'P33 sin tramo el progreso compacto dice «leídos»');
  m.ac.abort();
  window.getComputedStyle = gcs;
}

seccion('P34 · bloques con número largo');
{
  const { mountLectura } = await import('../../src/core/lectura.js');
  for(const [rom, largo] of [['1', false], ['12', false], ['1·2', true], ['3.4·3.5', true]]){
    simularGeometria(); Y27 = 0;
    montarLectura(ID27);
    document.querySelector('.band .rom').textContent = rom;
    const ac = new AbortController();
    mountLectura(document, ID27, { signal: ac.signal });
    ok(document.querySelector('.band').hasAttribute('data-lec-largo') === largo, `P34 «${rom}» data-lec-largo=${largo}`);
    ac.abort();
  }
}

seccion('P35 · la barra pegada se marca');
{
  const { mountLectura } = await import('../../src/core/lectura.js');
  const gcs = window.getComputedStyle;
  window.getComputedStyle = () => ({ display: 'none', top: '72px' });
  simularGeometria(); Y27 = 0;
  montarLectura(ID27);
  const ac = new AbortController();
  mountLectura(document, ID27, { signal: ac.signal });
  const barra = document.getElementById('lecRastro');
  ok(barra.hasAttribute('data-pegada'), 'P35 con la barra en su tope debe llevar data-pegada');
  barra.getBoundingClientRect = () => ({ top: 400, bottom: 448 });
  window.dispatchEvent(new window.Event('scroll')); await esperar(30);
  ok(!barra.hasAttribute('data-pegada'), 'P35 sin pegar no lleva data-pegada');
  ac.abort();
  window.getComputedStyle = gcs;
}

seccion('P36 · reproducción automática de los pasos');
{
  const { mountStepper } = await import('../../src/core/stepper.js');
  const montar = (cls, spec) => {
    document.body.innerHTML = '<div class="wrap' + cls + '"><div id="h36"></div></div>';
    mountStepper(document.getElementById('h36'), { steps: [1, 2], render: () => 'x', ...spec });
    return document.getElementById('h36');
  };
  ok(montar('', {}).querySelector('.stp-play'), 'P36 por defecto el reproductor conserva ▶');
  ok(montar(' tema--lectura', {}).querySelector('.stp-play'), 'P36 lo que decide es tema--sin-autoplay (lo pone la vista)');
  const sin = montar(' tema--sin-autoplay', {});
  ok(!sin.querySelector('.stp-play') && sin.querySelector('.stp-step'), 'P36 sin autoplay no hay ▶ y sí botón de avanzar');
  const soloPlay = montar(' tema--sin-autoplay', { controls: { step: false, speed: { min: 200, max: 2000 } } });
  ok(soloPlay.querySelector('.stp-step') && !soloPlay.querySelector('.stp-speed'), 'P36 sin autoplay siempre queda avanzar, y no hay velocidad');
  const vista = readFileSync(join(AQUI, '../../src/views/tema.js'), 'utf8');
  ok(/autoplay === false \|\| \(lectura && autoplay !== true\)/.test(vista) && /tema--sin-autoplay/.test(vista), 'P36 la vista quita el autoplay en lectura y con engine.stepper.autoplay false');
  document.body.innerHTML = '';
}

seccion('P37 · hoja de estilos: arreglos de lectura');
{
  const css = readFileSync(join(AQUI, '../../styles/lectura.css'), 'utf8').replace(/\r/g, '');
  ok(/@media \(max-width:520px\)\{\n  \.lec-rastro\{margin:0 -16px;padding:0 16px\}\n  \.wrap\.tema--lectura \.band\{margin-left:-16px;margin-right:-16px/.test(css), 'P37 bajo 520 px la barra y la banda sangran 16 px');
  ok(!/\.card\.card--lectura table(?!:where)/.test(css), 'P37 ninguna regla de tabla de lectura alcanza a las minitablas de widget');
  ok(/:has\(> table:where\([^{]*\)\):where\(:not\(\.tscroll,\[data-widget\]:has\(textarea\) \*\)\)\{overflow:visible\}/.test(css), 'P37 .tscroll y el envoltorio de un ejecutor conservan su desplazamiento');
  ok(!/table[^{}]* code\{white-space:nowrap\}/.test(css) && /code\[data-lec-corto\]\{white-space:nowrap\}/.test(css), 'P37 sin partir van solo los identificadores cortos');
  ok(/caption code\{white-space:normal;overflow-wrap:anywhere\}/.test(css), 'P37 el código de un título de tabla se parte');
  ok(/:where\(table\) thead th\{font-size:15px\}/.test(css), 'P37 cabecera de 15 px también en las minitablas');
  ok(!/~ :has\(picture,img,svg\)\{grid-column:1 \/ -1\}/.test(css), 'P37 un svg cualquiera ya no manda el extra a la columna ancha');
  ok(/caption\{position:sticky;left:0/.test(css), 'P37 el título de tabla se queda a la vista');
  ok(/@media \(hover:none\)\{[^@]*min-width:36px;min-height:36px/.test(css), 'P37 en táctil los botones miden 36 px');
  ok(/code\{font-size:max\(\.9em,15px\)\}/.test(css) && /caption::before\{font-size:15px\}/.test(css), 'P37 letra mínima de 15 px en móvil');
  ok(/\n\.lec-rastro\[data-pegada\]::before\{[^}]*left:0;right:0[^}]*background:var\(--paper\)/.test(css), 'P37 la franja sobre la barra se tapa sin salirse de la barra');
}

/* ====================== Lectura con cuerpo de resumen ====================== */
const RES = { card: { variante: 'lectura', cuerpo: 'resumen' } };
const conLiteral = Object.entries(TARJETAS).filter(([n]) => ['conIllusYPregunta', 'sinIllusSinPregunta', 'dosClaves', 'clavePunto', 'conExtra', 'conMarkId'].includes(n));

seccion('P38 · resumen: texto, id e identidad iguales a lectura y al modelo base');
for(const m of ['A', 'B']){
  for(const [nombre, c] of Object.entries(TARJETAS)){
    const lec = pintar(motor(m, LEC), c), res = pintar(motor(m, RES), c), clave = `${m}:${nombre}`;
    ok(res.text === SNAP[clave].text, `P38 ${clave} textContent distinto del de la v0.13.2 (subrayados)`);
    ok(ids(res.card) === ids(lec.card), `P38 ${clave} conjunto de id distinto`);
    ok(res.card.getAttribute('data-mark-id') === lec.card.getAttribute('data-mark-id'), `P38 ${clave} data-mark-id distinto`);
  }
}

seccion('P39 · resumen: desc entero visible, apartados ocultos, pista y pie');
for(const [nombre, c] of conLiteral){
  const r = pintar(motor('A', RES), c);
  ok(r.card.classList.contains('card--lectura') && r.card.classList.contains('card--lec-resumen') && r.card.getAttribute('data-cuerpo') === 'resumen', `P39 ${nombre}: clases`);
  const d = r.card.querySelector('.desc');
  ok(d && !d.hasAttribute('hidden') && !d.querySelector('.desc-resto') && !d.hasAttribute('hidden'), `P39 ${nombre}: el desc debe verse entero`);
  ok(r.card.querySelector('.puntos').hasAttribute('hidden'), `P39 ${nombre}: los apartados deben ir ocultos`);
  ok(!!r.card.querySelector('.truco'), `P39 ${nombre}: la pista sigue`);
  const pie = r.card.querySelector('.lec-pie');
  ok(pie && pie === r.card.lastElementChild, `P39 ${nombre}: el pie cierra la tarjeta`);
  ok(pie && pie.textContent === '' && [...pie.querySelectorAll('button')].every(b => b.getAttribute('aria-label')), `P39 ${nombre}: el pie va sin texto y con aria-label`);
  ok(r.card.querySelectorAll('.lec-lit').length === 1, `P39 ${nombre}: un solo «Ver el texto literal»`);
}
{
  const desc = '<span class="crit-q">¿Qué?</span> Hilo. <span class="t7-defs"><span class="t7-def"><span class="n">a</span><span class="t">fila</span></span></span>';
  const r = pintar(motor('A', RES), { sig: '1', name: 'n', artNums: ['K'], desc, truco: 't', extra: '<picture class="lam"><img alt=""></picture>' });
  ok(r.html.includes('<p class="desc">' + desc + '</p>'), 'P39 el desc se emite con su HTML, rejilla de span incluida');
  const extra = r.card.querySelector('picture.lam');
  ok(extra && !extra.closest('[hidden]'), 'P39 el extra se ve');
}

seccion('P40 · resumen: acceso al texto literal, por tarjeta y por apartado');
{
  const E = motor('A', RES);
  const uno = pintar(E, TARJETAS.conIllusYPregunta).card;
  ok(uno.querySelector('.lec-lit').getAttribute('data-ref') === 'K', 'P40 una clave: data-ref es la clave');
  ok([...uno.querySelectorAll('.lec-ap')].map(b => b.getAttribute('data-ref') + '/' + b.getAttribute('data-lab')).join('|') === 'K.1/1|K.2/2', 'P40 un botón por apartado, con el mismo destino que el número');
  ok(uno.querySelector('.lec-aps').getAttribute('data-lab') === 'Por apartado', 'P40 rótulo de la fila de apartados');
  const dos = pintar(E, TARJETAS.dosClaves).card;
  ok(dos.querySelector('.lec-lit').getAttribute('data-ref') === 'multi:K|M', 'P40 varias claves: multi:K|M');
  ok([...dos.querySelectorAll('.lec-aps')].map(f => f.getAttribute('data-lab')).join('|') === 'Art. K|Art. M', 'P40 varias claves: una fila por artículo');
  ok(!pintar(E, TARJETAS.sinIllusSinPregunta).card.querySelector('.lec-aps'), 'P40 artículo sin apartados: sin fila');
  const { buildFullTextContent } = await import('../../src/core/panels.js');
  const t = buildFullTextContent(E, 'multi:K|M');
  ok(t.title === 'Art. K · Art. M', 'P40 título del panel con varios: ' + t.title);
  for(const frase of ['Literal 1 de K.', 'Literal 2 de K.', 'Literal de M.']) ok(t.body.includes(frase), 'P40 el panel con varios incluye ' + frase);
  ok(!t.body.includes('Primer apartado de K'), 'P40 el panel enseña la ley, no los apartados de sections');
  const SEL = readFileSync(join(AQUI, '../../src/core/panels.js'), 'utf8');
  ok(/closest\('[^']*\.lec-lit\[data-ref\], \.lec-ap\[data-ref\]'\)/.test(SEL), 'P40 la delegación de clics abre el literal desde .lec-lit y .lec-ap');
}

seccion('P41 · resumen: las referencias salientes no desaparecen');
{
  const secs = { ...SECCIONES, R: { title: 'Con refs', apartados: [
    { n: '1', text: 'Remite al artículo 53.2 de la otra.', refs: [{ t: 'artículo 53.2', r: 'T1-53.2' }] },
    { n: '2', text: 'Y otra vez al artículo 53.2, y a los dos.', refs: [{ t: 'artículo 53.2', r: 'T1-53.2' }, { t: 'los dos', rs: ['K', 'L'] }] },
    { n: '3', text: 'Escrita a mano: <button class="ref-tag" data-ref="LODP-1" type="button">→ el Defensor</button> y <button class="ref-tag" data-ref="YA" type="button">→ ya visible</button>.' } ] } };
  const E = { ...motor('A', RES), sections: secs, source: { ...SOURCE_A, R: { title: 'Con refs', paragraphs: [{ n: '1', text: 'x' }] } } };
  const r = pintar(E, { sig: '1', name: 'n', artNums: ['R'], desc: 'Resumen con texto.', truco: 'Mira <button class="ref-tag" data-ref="YA" type="button">→ ya</button>' });
  const refs = [...r.card.querySelectorAll('.lec-refs .ref-tag')].map(b => b.getAttribute('data-ref') + '/' + b.getAttribute('data-lab'));
  ok(refs.join(';') === 'T1-53.2/artículo 53.2;multi:K|L/los dos;LODP-1/el Defensor', 'P41 referencias del pie: ' + refs.join(';'));
  ok(!r.card.querySelector('.lec-refs [data-ref="YA"]'), 'P41 lo que ya se ve en desc o pista no se repite');
  ok(!pintar(motor('A', RES), TARJETAS.conIllusYPregunta).card.querySelector('.lec-refs'), 'P41 sin refs no hay fila');
}

seccion('P42 · resumen: insignias de relaciones');
{
  const E = { ...motor('A', RES), relations: { K: ['L'], L: ['K'] } };
  const r = pintar(E, TARJETAS.conIllusYPregunta);
  ok(r.card.querySelector('.row1 .rel-badge.rel-in') && r.card.querySelector('.row1 .rel-badge.rel-out'), 'P42 ← y → siguen en la fila del título');
}

seccion('P43 · resumen: respaldos');
{
  const lecDe = (m, c) => pintar(motor(m, LEC), c);
  /* source === sections (sin paragraphs): no hay ley aparte → lectura de siempre */
  for(const [nombre, c] of conLiteral){
    const r = pintar(motor('B', RES), c);
    ok(r.card.getAttribute('data-cuerpo-respaldo') === 'sin-literal', `P43 B:${nombre} debe marcar sin-literal`);
    ok(r.html.replace(' data-cuerpo-respaldo="sin-literal"', '') === lecDe('B', c).html, `P43 B:${nombre} sin literal debe ser la lectura de siempre`);
  }
  for(const c of [{ sig: '1', name: 'n', artNums: ['K'], truco: 't' }, { sig: '1', name: 'n', artNums: ['K'], desc: '  ' }, TARJETAS.soloPregunta]){
    const r = pintar(motor('A', RES), c);
    ok(r.card.getAttribute('data-cuerpo-respaldo') === 'sin-desc', 'P43 sin desc (o solo la pregunta) debe marcar sin-desc');
    ok(r.html.replace(' data-cuerpo-respaldo="sin-desc"', '') === lecDe('A', c).html, 'P43 sin desc debe ser la lectura de siempre');
  }
  /* una clave con literal y otra sin él: no se oculta nada */
  const E = { ...motor('A', RES), source: { K: SOURCE_A.K } };
  ok(pintar(E, TARJETAS.dosClaves).card.getAttribute('data-cuerpo-respaldo') === 'sin-literal', 'P43 literal parcial: sin-literal');
  /* sin artNums: el respaldo de lectura de siempre, sin pie */
  ok(pintar(motor('A', RES), TARJETAS.sinArtNums).html === lecDe('A', TARJETAS.sinArtNums).html, 'P43 sin artNums no cambia');
  /* una tarjeta puede volver a sus apartados, y una sola puede pedir resumen */
  const c = TARJETAS.conIllusYPregunta;
  ok(pintar(motor('A', RES), { ...c, cuerpo: 'apartados' }).html === lecDe('A', c).html, 'P43 card.cuerpo apartados vuelve a la lectura de siempre');
  ok(pintar(motor('A', LEC), { ...c, cuerpo: 'resumen' }).html === pintar(motor('A', RES), c).html, 'P43 card.cuerpo resumen en un tema de lectura');
}

seccion('P44 · resumen: sin la opción no cambia nada');
for(const m of ['A', 'B']){
  for(const [nombre, c] of Object.entries(TARJETAS)){
    const clave = `${m}:${nombre}`;
    ok(!/lec-pie|lec-resumen|data-cuerpo/.test(pintar(motor(m, LEC), c).html), `P44 ${clave} lectura sin opción lleva restos de resumen`);
    ok(pintar(motor(m, { card: { cuerpo: 'resumen' } }), c).html === SNAP[clave].html, `P44 ${clave} cuerpo sin lectura debe ser el modelo base`);
    ok(pintar(motor(m, { card: { variante: 'texto-unico', cuerpo: 'resumen' } }), c).html === SNAP_U[clave].html, `P44 ${clave} cuerpo en texto-unico no hace nada`);
  }
}
{
  const r = pintar(motor('A', { card: { variante: 'lectura', cuerpo: 'Resumen' } }), TARJETAS.conIllusYPregunta);
  ok(r.card.getAttribute('data-cuerpo-invalido') === 'Resumen', 'P44 valor inválido deja rastro');
  ok(r.html.replace(' data-cuerpo-invalido="Resumen"', '') === pintar(motor('A', LEC), TARJETAS.conIllusYPregunta).html, 'P44 valor inválido se pinta como apartados');
  ok(!r.card.hasAttribute('data-card-clave-desconocida'), 'P44 cuerpo es una clave conocida de engine.card');
}

seccion('P45 · resumen: anclas de apartado llevan a la tarjeta');
{
  const { revealAnchor } = await import('../../src/core/panels.js');
  let destino = null;
  window.HTMLElement.prototype.scrollIntoView = function(o){ destino = [this, o && o.block]; };
  document.body.innerHTML = '';
  const l = pintar(motor('A', RES), TARJETAS.dosClaves);
  document.body.appendChild(l.caja);
  for(const a of ['art-K', 'art-K-2', 'art-M', 'art-M-1', 'K']){
    destino = null;
    ok(revealAnchor(a, { flash: false }) === true, 'P45 ' + a + ' debe encontrarse');
    ok(destino && destino[0] === l.card && destino[1] === 'start', 'P45 ' + a + ' debe llevar a la tarjeta, que es lo visible');
  }
  document.body.innerHTML = '';
  /* en la lectura de siempre un apartado se sigue centrando */
  const s = pintar(motor('A', LEC), TARJETAS.dosClaves);
  document.body.appendChild(s.caja);
  revealAnchor('art-K-2', { flash: false });
  ok(destino && destino[0].id === 'art-K-2' && destino[1] === 'center', 'P45 lectura de siempre: el apartado se centra');
  document.body.innerHTML = '';
}

seccion('P46 · resumen: subrayados guardados sobre el desc y sobre un apartado');
{
  const texto = (el) => el.textContent;
  const c = TARJETAS.conIllusYPregunta;
  const base = pintar(motor('A'), c), res = pintar(motor('A', RES), c);
  for(const frase of ['frase única gamma', 'Truco de K']){
    const i = texto(base.card).indexOf(frase);
    ok(i >= 0 && texto(res.card).slice(i, i + frase.length) === frase, `P46 «${frase}» conserva su posición dentro de la tarjeta`);
  }
  const frase = 'frase única alfa';
  const ab = base.card.querySelector('#art-K-1'), ar = res.card.querySelector('#art-K-1');
  ok(ar && texto(ar) === texto(ab) && texto(ar).indexOf(frase) === texto(ab).indexOf(frase), 'P46 un subrayado anclado a un apartado conserva su ancla y su posición');
}

seccion('P47 · resumen: buscador');
{
  const { setRegistry } = await import('../../src/registry.js');
  const { buildIndex, invalidateIndex } = await import('../../src/core/content-index.js');
  setRegistry([{ id: 'tp47', titulo: 'T', k: 'Tema 1', renderContent: (el) => {
    el.innerHTML = '<div id="g47"></div>';
    renderCardTreesInto(el, motor('A', RES), [{ containerId: 'g47', cls: 'c-test', cards: [TARJETAS.conIllusYPregunta] }]);
  } }]);
  invalidateIndex();
  const e = buildIndex().find(z => z.title.includes('Con dibujo y pregunta'));
  ok(!!e, 'P47 la tarjeta está en el índice');
  ok(e && e.text.includes('frase única gamma'), 'P47 el desc, que es lo que se ve, se indexa');
  ok(e && e.text.includes('frase única alfa'), 'P47 los apartados del punto se siguen encontrando');
  ok(e && e.text.indexOf('frase única gamma') < e.text.indexOf('frase única alfa'), 'P47 el desc va antes que los apartados');
  ok(e && !e.text.includes('AB'), 'P47 el dibujo oculto no se indexa');
  ok(e && e.anchor === 'art-K', 'P47 el ancla del resultado no cambia');
  invalidateIndex();
  setRegistry([{ id: 'tp47b', titulo: 'T', k: 'Tema 1', renderContent: (el) => {
    el.innerHTML = '<div id="g47"></div>';
    renderCardTreesInto(el, motor('A', RES), [{ containerId: 'g47', cls: 'c-test', cards: [{ ...TARJETAS.conIllusYPregunta, desc: 'relleno '.repeat(140) + 'ultimafila' }] }]);
  } }]);
  invalidateIndex();
  const largo = buildIndex().find(z => z.title.includes('Con dibujo y pregunta'));
  ok(largo && largo.text.includes('ultimafila'), 'P47 la última fila de un desc largo se indexa');
  ok(largo && largo.text.includes('frase única alfa'), 'P47 un desc largo no deja fuera los apartados');
  invalidateIndex();
}

seccion('P48 · resumen: glosario');
{
  const walkerReal = document.createTreeWalker;
  document.createTreeWalker = (raiz, _que, filtro) => {
    const nodos = [];
    (function rec(n){
      for(const h of n.childNodes){
        if(h.nodeType === 3){ if(!filtro || filtro.acceptNode(h) === 1) nodos.push(h); }
        else rec(h);
      }
    })(raiz);
    let i = 0;
    return { nextNode: () => nodos[i++] || null };
  };
  const { wrapGlossary } = await import('../../src/core/glossary.js');
  const r = pintar(motor('A', RES), { sig: '1', name: 'n', artNums: ['K'], desc: 'El RGPD manda aquí.', truco: 't' });
  const antes = r.card.textContent;
  wrapGlossary(r.caja, { glossary: { RGPD: 'Reglamento general de protección de datos' } });
  ok(!!r.caja.querySelector('.desc .acro'), 'P48 un acrónimo del desc visible se envuelve');
  ok(r.card.textContent === antes && r.card.querySelector('.lec-pie').textContent === '', 'P48 el glosario no mete texto ni toca el pie');
  document.createTreeWalker = walkerReal;
}

seccion('P49 · resumen: la vista (índice, «n de M», tramo)');
{
  localStorage._d.clear();
  const { mountLectura } = await import('../../src/core/lectura.js');
  simularGeometria(); Y27 = 0;
  montarLectura(ID27);
  renderCardTreesInto(document, motor('A', RES), [{ containerId: 'g27', cls: 'c', cards: [
    { ...TARJETAS.conIllusYPregunta, markId: 'r1' }, { ...TARJETAS.dosClaves, markId: 'r2' }, { ...TARJETAS.sinIllusSinPregunta, markId: 'r3' }
  ] }]);
  const textos = [...document.querySelectorAll('#temaContent .card')].map(c => c.textContent);
  const ac = new AbortController();
  mountLectura(document, ID27, { signal: ac.signal });
  ok(document.getElementById('lecDonde').textContent === '1 de 3', 'P49 «1 de 3»');
  ok(document.querySelectorAll('#lecIndice li.lec-i-ep').length === 3, 'P49 los tres puntos salen en el índice');
  ok(document.querySelectorAll('#temaContent .lec-t').length === 6, 'P49 cada punto lleva inicio y final');
  click(document.getElementById('lecSiguiente')); await esperar();
  ok(document.getElementById('lecDonde').textContent === '2 de 3', 'P49 Siguiente avanza');
  ok([...document.querySelectorAll('#temaContent .card')].every((c, i) => c.textContent === textos[i]), 'P49 montar la vista no cambia el textContent');
  ac.abort();
  document.body.innerHTML = '';
  localStorage._d.clear();
}

seccion('P50 · resumen: hoja de estilos');
{
  const css = readFileSync(join(AQUI, '../../styles/lectura.css'), 'utf8');
  ok(/\.card--lec-resumen > \.puntos ~ :where\(:not\(\.bm-tab,\.bm-stem,\.note-panel,\.lec-pie\)\)\{order:4\}/.test(css), 'P50 el extra va antes que la pista');
  ok(/\.card--lec-resumen > \.lec-pie\{order:7/.test(css), 'P50 el pie va detrás de la pista y antes de la nota');
  ok(/\.lec-lit::before\{content:"Ver el texto literal"/.test(css), 'P50 el rótulo del enlace va por content');
  ok(/\.lec-ref\.ref-tag::before\{content:"→ " attr\(data-lab\)/.test(css), 'P50 el rótulo de cada referencia va por attr');
}

seccion('P51 · resumen: el panel con varios artículos subraya bajo la clave de cada uno');
{
  const { buildFullTextContent } = await import('../../src/core/panels.js');
  const E = motor('A', RES);
  const caja = document.createElement('div');
  caja.innerHTML = buildFullTextContent(E, 'multi:K|M').body;
  const secs = [...caja.querySelectorAll('[data-ft-key]')];
  ok(secs.map(x => x.getAttribute('data-ft-key')).join('|') === 'K|M', 'P51 una superficie por artículo');
  for(const x of secs){
    ok(x.innerHTML === (() => { const d = document.createElement('div'); d.innerHTML = buildFullTextContent(E, x.getAttribute('data-ft-key')).body; return d.innerHTML; })(), 'P51 ' + x.getAttribute('data-ft-key') + ': mismo cuerpo que su panel suelto (mismas posiciones)');
    ok(!x.querySelector('.ft-h'), 'P51 el título de cada artículo queda fuera de la superficie');
  }
  ok(!/data-ft-key/.test(buildFullTextContent(E, 'K').body) && !/data-ft-key/.test(buildFullTextContent(E, 'K.1').body), 'P51 el panel de un solo artículo o apartado no cambia');
  const { almacenesDe } = await import('../../src/core/highlight.js');
  const { resolveVerbatim } = await import('../../src/core/panels.js');
  const res = (k) => resolveVerbatim(E, k);
  for(const k of ['K', 'M']) ok(almacenesDe([], 'tema-x', k, res, [], [])[0].id === 'tema-x::ft::' + k, 'P51 lo nuevo se guarda bajo la clave del artículo: ' + k);
  const ks = almacenesDe(['tema-x::ft::K', 'tema-x::ft::M', 'tema-x::ft::multi:K|M', 'otro::ft::K'], 'tema-x', 'K', res, [], []);
  ok(ks.length === 1 && ks[0].id === 'tema-x::ft::K', 'P51 un artículo no lee los subrayados de otro artículo ni de otro tema');
}

seccion('P52 · resumen: rótulo de las referencias del pie');
{
  const art = (n) => ({ title: 'T' + n, apartados: [{ n: '1', text: 'x' }] });
  const refs = [
    { t: 'arts. 3', r: 'X-3' }, { t: 'y 8', r: 'X-8' }, { t: '11.2', r: 'X-11' }, { t: '(76)', r: 'X-76' },
    { t: 'arts. 7.2', r: 'X-7' }, { t: 'art. 14', r: 'X-14' }, { t: 'Consejo Territorial', r: 'X-9' }, { t: 'y 53.2', r: 'T1-53.2' },
    { t: 'arts. 21 y 22 del Reglamento', rs: ['X-21', 'X-22'] }, { t: '31 y 32', rs: ['X-31', 'X-32'] }, { t: 'y 99', r: 'ZZ-99' }, { t: 'LO 3/2018', r: 'T1-1' }
  ];
  const sections = { R: { title: 'R', apartados: [{ n: '1', text: refs.map(r => r.t).join(' ; '), refs }] } };
  for(const n of [3, 7, 8, 9, 11, 14, 21, 22, 31, 32, 76]) sections['X-' + n] = art(n);
  const E = { ...motor('A', RES), sections, source: { R: { title: 'R', paragraphs: [{ n: '1', text: 'x' }] } },
    keySplit: 'last', labelFor: (k) => 'Art. ' + String(k).replace(/^X-/, ''), external: { prefix: 'T1-', map: {}, temaId: 't1', label: 'Tema 1' } };
  const r = pintar(E, { sig: '1', name: 'n', artNums: ['R'], desc: 'Resumen con texto.' });
  const labs = Object.fromEntries([...r.card.querySelectorAll('.lec-ref')].map(b => [b.getAttribute('data-ref'), b.getAttribute('data-lab')]));
  const espera = { 'X-3': 'Art. 3', 'X-8': 'Art. 8', 'X-11': 'Art. 11.2', 'X-76': 'Art. 76', 'X-7': 'Art. 7.2', 'X-14': 'art. 14',
    'X-9': 'Consejo Territorial', 'T1-53.2': 'Tema 1 · 53.2', 'multi:X-21|X-22': 'arts. 21 y 22 del Reglamento', 'multi:X-31|X-32': 'Art. 31 · Art. 32', 'ZZ-99': 'y 99', 'T1-1': 'LO 3/2018' };
  for(const [k, v] of Object.entries(espera)) ok(labs[k] === v, 'P52 ' + k + ': «' + labs[k] + '», se esperaba «' + v + '»');
  ok([...r.card.querySelectorAll('.lec-ref')].every(b => b.getAttribute('aria-label') === 'Referencia: ' + b.getAttribute('data-lab')), 'P52 el aria-label lleva el mismo rótulo');
  const css = readFileSync(join(AQUI, '../../styles/lectura.css'), 'utf8');
  ok(/\.card\.card--lectura\.card--lec-resumen > table\{max-width:100%\}/.test(css), 'P52 una tabla suelta no se sale de su columna');
}

/* ====================== Lectura con cuerpo de resumen y desarrollo ====================== */
const DES = { card: { variante: 'lectura', cuerpo: 'resumen-desarrollo' } };
const conArt = Object.entries(TARJETAS).filter(([, c]) => c.artNums && c.artNums.some(k => SECCIONES[k]));

seccion('P53 · desarrollo: texto, id e identidad iguales a lectura y al modelo base');
for(const m of ['A', 'B']){
  for(const [nombre, c] of Object.entries(TARJETAS)){
    const lec = pintar(motor(m, LEC), c), des = pintar(motor(m, DES), c), clave = `${m}:${nombre}`;
    ok(des.text === SNAP[clave].text, `P53 ${clave} textContent distinto del de la v0.13.2 (subrayados)`);
    ok(ids(des.card) === ids(lec.card), `P53 ${clave} conjunto de id distinto`);
    ok(des.card.getAttribute('data-mark-id') === lec.card.getAttribute('data-mark-id'), `P53 ${clave} data-mark-id distinto`);
  }
}

seccion('P54 · desarrollo: lo que se ve, lo que queda oculto y el pie');
for(const [nombre, c] of conLiteral){
  const r = pintar(motor('B', DES), c);
  const x = r.card;
  ok(x.classList.contains('card--lectura') && x.classList.contains('card--lec-resumen') && x.classList.contains('card--lec-desarrollo') && x.getAttribute('data-cuerpo') === 'resumen-desarrollo', `P54 ${nombre}: clases`);
  ok(!x.hasAttribute('data-cuerpo-respaldo'), `P54 ${nombre}: ya no cae en sin-literal`);
  const d = x.querySelector('.desc');
  ok(d && !d.hasAttribute('hidden') && !d.querySelector('.desc-resto'), `P54 ${nombre}: el desc se ve entero`);
  ok(x.querySelector('.puntos').hasAttribute('hidden'), `P54 ${nombre}: los apartados van ocultos`);
  ok(!x.querySelector('.lec-lit') && !x.querySelector('.lec-ap'), `P54 ${nombre}: sin acceso al literal (no lo hay)`);
  const pie = x.querySelector('.lec-pie');
  ok(pie && pie === x.lastElementChild && pie.textContent === '' && [...pie.querySelectorAll('button')].every(b => b.getAttribute('aria-label')), `P54 ${nombre}: el pie cierra la tarjeta, sin texto y con aria-label`);
  const abre = pie.querySelector(':scope > .lec-des') || [...pie.children].find(h => h.classList.contains('lec-des'));
  ok(abre && abre.getAttribute('aria-expanded') === 'false' && abre.getAttribute('aria-label') === 'Ver el desarrollo', `P54 ${nombre}: «Ver el desarrollo» cerrado`);
  const cierra = x.querySelector('.puntos .lec-des-fin .lec-des');
  ok(cierra && cierra.getAttribute('aria-label') === 'Cerrar el desarrollo' && cierra.textContent === '', `P54 ${nombre}: cierre al final del desarrollo`);
  ok(x.querySelectorAll('.puntos button:not(.lec-des):not(.anum):not(.art-hd-num):not(.ref-tag)').length === 0, `P54 ${nombre}: el desarrollo no mete más botones`);
  for(const b of x.querySelectorAll('.lec-des-ap')) ok(!!x.querySelector('[id="' + b.getAttribute('data-ir') + '"]'), `P54 ${nombre}: ${b.getAttribute('data-ir')} existe en la tarjeta`);
}
{
  const E = motor('B', DES);
  const uno = pintar(E, TARJETAS.conIllusYPregunta).card;
  ok([...uno.querySelectorAll('.lec-des-ap')].map(b => b.getAttribute('data-ir') + '/' + b.getAttribute('data-lab')).join('|') === 'art-K-1/1|art-K-2/2', 'P54 un acceso por apartado con el id del apartado');
  ok(uno.querySelector('.lec-aps').getAttribute('data-lab') === 'Por apartado', 'P54 rótulo de la fila');
  const dos = pintar(E, TARJETAS.dosClaves).card;
  ok([...dos.querySelectorAll('.lec-aps')].map(f => f.getAttribute('data-lab')).join('|') === 'Art. K|Art. M', 'P54 varias claves: una fila por artículo (también el de un solo apartado)');
  ok(!pintar(E, TARJETAS.sinIllusSinPregunta).card.querySelector('.lec-aps'), 'P54 un solo artículo de texto corrido: sin fila');
  ok(pintar(E, { sig: '1', name: 'n', artNums: ['K', 'L'], desc: 'Desc dos.' }).card.querySelectorAll('.lec-des-ap[data-ir="art-L"]').length === 1, 'P54 artículo sin apartados entre varios: tiene su acceso');
  const ex = pintar(E, TARJETAS.conExtra).card;
  ok(ex.querySelector('table.tb') && !ex.querySelector('table.tb').closest('[hidden]'), 'P54 el extra se ve');
  /* el desarrollo contiene lo que vivía en los apartados: tablas, listas y refs */
  const secs = { ...SECCIONES, T: { title: 'T', apartados: [
    { n: '1', text: 'Tabla: <table class="tt"><tr><td>celda interna</td></tr></table>' },
    { n: '2', text: 'Remite al artículo 5 de otra.', refs: [{ t: 'artículo 5', r: 'T9-5' }] } ] } };
  const E2 = { ...motor('B', DES), sections: secs, source: secs };
  const r = pintar(E2, { sig: '1', name: 'n', artNums: ['T'], desc: 'Desc con texto.' });
  ok(r.card.querySelector('.puntos table.tt') && r.card.querySelector('.puntos').hasAttribute('hidden'), 'P54 la tabla de un apartado vive en el desarrollo');
  ok([...r.card.querySelectorAll('.lec-refs .ref-tag')].map(b => b.getAttribute('data-ref')).join() === 'T9-5', 'P54 la referencia saliente sale en el pie');
  ok(r.card.querySelectorAll('.puntos .ref-tag').length === 1, 'P54 y sigue en su frase');
}

seccion('P55 · desarrollo: con literal para todo, igual que el resumen; mezclado, desarrollo');
for(const [nombre, c] of conLiteral){
  const d = pintar(motor('A', DES), c), r = pintar(motor('A', RES), c);
  ok(d.html === r.html, `P55 A:${nombre}: con literal es idéntico a cuerpo resumen`);
  ok(!d.card.classList.contains('card--lec-desarrollo'), `P55 A:${nombre}: sin clase de desarrollo`);
}
{
  const E = { ...motor('A', DES), source: { K: SOURCE_A.K } };
  const r = pintar(E, TARJETAS.dosClaves).card;
  ok(r.classList.contains('card--lec-desarrollo') && !r.hasAttribute('data-cuerpo-respaldo'), 'P55 una clave con literal y otra sin él: desarrollo');
  ok(!!r.querySelector('.puntos button.anum[data-ref="K.1"]') && !r.querySelector('.puntos button.anum[data-ref="M.1"]'), 'P55 dentro, el número de K sigue llevando a su literal y el de M no');
  const ap = pintar(motor('A', DES), { ...TARJETAS.conIllusYPregunta, cuerpo: 'apartados' });
  ok(ap.html === pintar(motor('A', LEC), { ...TARJETAS.conIllusYPregunta, cuerpo: 'apartados' }).html, 'P55 card.cuerpo apartados vuelve a la lectura de siempre');
  ok(pintar(motor('B', LEC), { ...TARJETAS.conIllusYPregunta, cuerpo: 'resumen-desarrollo' }).html === pintar(motor('B', DES), TARJETAS.conIllusYPregunta).html, 'P55 una sola tarjeta puede pedir desarrollo');
}

seccion('P56 · desarrollo: respaldos y valores inválidos');
{
  const lecDe = (m, c) => pintar(motor(m, LEC), c);
  for(const c of [{ sig: '1', name: 'n', artNums: ['K'], truco: 't' }, { sig: '1', name: 'n', artNums: ['K'], desc: '  ' }, TARJETAS.soloPregunta]){
    const r = pintar(motor('B', DES), c);
    ok(r.card.getAttribute('data-cuerpo-respaldo') === 'sin-desc' && r.html.replace(' data-cuerpo-respaldo="sin-desc"', '') === lecDe('B', c).html, 'P56 sin desc: lectura de siempre y rastro sin-desc');
  }
  for(const c of [TARJETAS.sinArtNums, TARJETAS.claveInexistente]){
    const r = pintar(motor('B', DES), c), l = lecDe('B', c);
    ok(r.html === l.html, 'P56 ' + c.name + ': igual que la lectura (respaldo)');
  }
  const r = pintar(motor('B', { card: { variante: 'lectura', cuerpo: 'Resumen-Desarrollo' } }), TARJETAS.conIllusYPregunta);
  ok(r.card.getAttribute('data-cuerpo-invalido') === 'Resumen-Desarrollo' && !r.card.querySelector('.lec-pie'), 'P56 valor inválido: rastro y lectura de siempre');
  /* lo que ya estaba publicado no cambia: 'resumen' sin literal sigue cayendo a sin-literal */
  for(const [nombre, c] of conLiteral){
    const x = pintar(motor('B', RES), c);
    ok(x.card.getAttribute('data-cuerpo-respaldo') === 'sin-literal' && !x.card.querySelector('.lec-des'), `P56 B:${nombre} cuerpo resumen sigue igual`);
  }
}
for(const m of ['A', 'B']){
  for(const [nombre, c] of Object.entries(TARJETAS)){
    ok(!/lec-des|lec-pie/.test(pintar(motor(m, LEC), c).html), `P56 ${m}:${nombre} lectura sin opción lleva restos de desarrollo`);
    ok(!/lec-des/.test(pintar(motor(m, RES), c).html), `P56 ${m}:${nombre} cuerpo resumen lleva restos de desarrollo`);
    ok(pintar(motor(m, { card: { cuerpo: 'resumen-desarrollo' } }), c).html === SNAP[m + ':' + nombre].html, `P56 ${m}:${nombre} desarrollo sin lectura debe ser el modelo base`);
    ok(pintar(motor(m, { card: { variante: 'texto-unico', cuerpo: 'resumen-desarrollo' } }), c).html === SNAP_U[m + ':' + nombre].html, `P56 ${m}:${nombre} desarrollo en texto-unico no hace nada`);
  }
}

seccion('P57 · desarrollo: abrir, cerrar y anclas');
{
  const { revealAnchor, setDesarrollo } = await import('../../src/core/panels.js');
  let destino = null;
  window.HTMLElement.prototype.scrollIntoView = function(o){ destino = [this, o && o.block]; };
  document.body.innerHTML = '';
  const l = pintar(motor('B', DES), TARJETAS.dosClaves);
  document.body.appendChild(l.caja);
  const x = l.card, pu = x.querySelector('.puntos');
  const botones = () => [...x.querySelectorAll('.lec-des')].map(b => b.getAttribute('aria-expanded')).join();
  const antes = x.textContent;
  ok(setDesarrollo(x, true) && !pu.hasAttribute('hidden') && botones() === 'true,true', 'P57 abrir quita hidden y marca los botones');
  ok(x.querySelector('.lec-pie > .lec-des').getAttribute('aria-label') === 'Cerrar el desarrollo', 'P57 abierto, el botón del pie ofrece cerrar');
  ok(setDesarrollo(x, false) && pu.hasAttribute('hidden') && botones() === 'false,false' && x.querySelector('.lec-pie > .lec-des').getAttribute('aria-label') === 'Ver el desarrollo', 'P57 cerrar lo deja como estaba');
  ok(x.textContent === antes, 'P57 abrir y cerrar no cambia el textContent');
  ok(setDesarrollo(pintar(motor('A', RES), TARJETAS.conIllusYPregunta).card, true) === false, 'P57 una tarjeta sin desarrollo no hace nada');
  /* la tarjeta por su data-mark-id (índice, rastro) no abre; la sección entera abre y se ve desde
     el título; un apartado abre y se centra */
  destino = null; setDesarrollo(x, false);
  ok(revealAnchor('K', { flash: false }) === true && destino && destino[0] === x && destino[1] === 'start' && pu.hasAttribute('hidden'), 'P57 K (data-mark-id): lleva a la tarjeta y no abre');
  destino = null;
  ok(revealAnchor('art-K', { flash: false }) === true && destino && destino[0] === x && destino[1] === 'start' && !pu.hasAttribute('hidden') && botones() === 'true,true', 'P57 art-K (sección entera): abre y se ve desde el título');
  {
    const r = pintar(motor('B', RES), { sig: '1', name: 'n', artNums: ['K'], desc: 'Desc.' });
    ok(!r.card.classList.contains('card--lec-desarrollo'), 'P57 la tarjeta de resumen no entra en esta regla');
  }
  for(const a of ['art-K-2', 'art-M', 'art-M-1']){
    destino = null; setDesarrollo(x, false);
    ok(revealAnchor(a, { flash: false }) === true && !pu.hasAttribute('hidden') && botones() === 'true,true', 'P57 ' + a + ': abre el desarrollo');
    ok(destino && destino[0].id === a && destino[1] === 'center', 'P57 ' + a + ': va al apartado, que ya se ve');
  }
  document.body.innerHTML = '';
  const SEL = readFileSync(join(AQUI, '../../src/core/panels.js'), 'utf8');
  ok(/closest\('\.lec-des, \.lec-des-ap'\)/.test(SEL), 'P57 la delegación de clics atiende .lec-des y .lec-des-ap');
  ok(/des\.closest\('\.lec-des-fin'\) && pie\.querySelector\('\.lec-des'\);\s*if\(b\) b\.focus\(\{ preventScroll: true \}\)/.test(SEL), 'P57 cerrar desde el final devuelve el foco al botón del pie');
  const VISTA = readFileSync(join(AQUI, '../../src/views/tema.js'), 'utf8');
  ok(/if\(e\.target\.closest\('\.disclosure, \.lec-des, \.lec-des-ap'\)\) return;/.test(VISTA), 'P57 con el marcapáginas activo se puede abrir el desarrollo');
}

seccion('P58 · desarrollo: subrayados guardados, buscador y glosario');
{
  const c = TARJETAS.conIllusYPregunta;
  /* lo que pintaba la v0.16.0 para esta tarjeta (respaldo sin-literal) */
  const v16 = pintar(motor('B', RES), c), des = pintar(motor('B', DES), c);
  ok(v16.text === des.text && ids(v16.card) === ids(des.card), 'P58 mismo texto e id que lo que pintaba la v0.16.0');
  /* los subrayados son posiciones de carácter dentro de la tarjeta (desc) o de un id (apartado) */
  for(const frase of ['frase única gamma', 'Truco de K']){
    const i = v16.text.indexOf(frase);
    ok(i >= 0 && des.text.slice(i, i + frase.length) === frase, `P58 «${frase}» conserva su posición dentro de la tarjeta`);
  }
  const av = v16.card.querySelector('#art-K-1'), ad = des.card.querySelector('#art-K-1');
  ok(ad && ad.textContent === av.textContent && ad.closest('.puntos[hidden]'), 'P58 el apartado conserva su id y su texto, dentro del desarrollo');
  const css = readFileSync(join(AQUI, '../../styles/lectura.css'), 'utf8');
  ok(/\.card--lec-desarrollo:has\(> \.puntos\[hidden\] mark\.hl\) > \.lec-pie > \.lec-des::after\{content:" · con subrayados"/.test(css), 'P58 un desarrollo cerrado con subrayados lo avisa en su botón');
}
{
  const { setRegistry } = await import('../../src/registry.js');
  const { buildIndex, invalidateIndex, anclaDeResultado } = await import('../../src/core/content-index.js');
  setRegistry([{ id: 'tp58', titulo: 'T', k: 'Tema 1', renderContent: (el) => {
    el.innerHTML = '<div id="g58"></div>';
    renderCardTreesInto(el, motor('B', DES), [{ containerId: 'g58', cls: 'c-test', cards: [TARJETAS.conIllusYPregunta] }]);
  } }]);
  invalidateIndex();
  const e = buildIndex().find(z => z.title.includes('Con dibujo y pregunta'));
  ok(e && e.text.includes('frase única gamma') && e.text.includes('frase única alfa') && e.text.indexOf('frase única gamma') < e.text.indexOf('frase única alfa'), 'P58 el buscador indexa el desc y, tras él, los apartados');
  ok(e && e.anchor === 'art-K' && !e.text.includes('AB'), 'P58 ancla del resultado intacta y dibujo oculto sin indexar');
  invalidateIndex();
  const secs = { S: { title: 'S', apartados: [{ n: '1', text: 'Primero, palabra común.' }, { n: '2', text: 'Segundo con ornitorrinco.' }, { n: '3', text: 'Tercero con ornitorrinco y murciélago.' }] },
    W: { title: 'W', text: 'Texto corrido con axolote.' } };
  setRegistry([{ id: 'tp58b', titulo: 'T', k: 'Tema 1', renderContent: (el) => {
    el.innerHTML = '<div id="g58"></div><div id="g58r"></div>';
    const E = { ...motor('B', DES), sections: secs, source: secs };
    renderCardTreesInto(el, E, [{ containerId: 'g58', cls: 'c', cards: [{ sig: '1', name: 'Con desarrollo', artNums: ['S', 'W'], desc: 'Resumen con jirafa.' }] },
      { containerId: 'g58r', cls: 'c', cards: [{ sig: '2', name: 'Lectura normal', artNums: ['S'], desc: 'Otro.', cuerpo: 'apartados' }] }]);
  } }]);
  invalidateIndex();
  const idx = buildIndex();
  const d = idx.find(z => z.title.includes('Con desarrollo')), n = idx.find(z => z.title.includes('Lectura normal'));
  ok(anclaDeResultado(d, 'ornitorrinco') === 'art-S-2', 'P58 palabra que solo está en el desarrollo: al primer apartado que la tiene');
  ok(anclaDeResultado(d, 'ornitorrinco murcielago') === 'art-S-3', 'P58 varios términos: al apartado que más tiene, sin acentos');
  ok(anclaDeResultado(d, 'axolote') === 'art-W', 'P58 palabra en una sección sin apartados: a esa sección');
  ok(anclaDeResultado(d, 'jirafa') === d.anchor && anclaDeResultado(d, '') === d.anchor && anclaDeResultado(d, 'zzzz') === d.anchor, 'P58 palabra del desc, consulta vacía o sin coincidencia: el ancla de siempre');
  ok(n && anclaDeResultado(n, 'Otro') === n.anchor && anclaDeResultado(n, 'murciélago') === 'art-S-3', 'P58 sin desarrollo también se llega al apartado, que está a la vista');
  ok(anclaDeResultado(null, 'x') === null, 'P58 sin entrada, sin ancla');
  invalidateIndex();
}
{
  const walkerReal = document.createTreeWalker;
  document.createTreeWalker = (raiz, _que, filtro) => {
    const nodos = [];
    (function rec(n){ for(const h of n.childNodes){ if(h.nodeType === 3){ if(!filtro || filtro.acceptNode(h) === 1) nodos.push(h); } else rec(h); } })(raiz);
    let i = 0;
    return { nextNode: () => nodos[i++] || null };
  };
  const { wrapGlossary } = await import('../../src/core/glossary.js');
  const secs = { Q: { title: 'Q', apartados: [{ n: '1', text: 'El RGPD en el apartado.' }] } };
  const r = pintar({ ...motor('B', DES), sections: secs, source: secs }, { sig: '1', name: 'n', artNums: ['Q'], desc: 'El RGPD manda aquí.' });
  const antes = r.card.textContent;
  wrapGlossary(r.caja, { glossary: { RGPD: 'Reglamento general de protección de datos' } });
  ok(!!r.caja.querySelector('.desc .acro') && !!r.caja.querySelector('.puntos .acro'), 'P58 el glosario envuelve el desc y el desarrollo');
  ok(r.card.textContent === antes && r.card.querySelector('.lec-pie').textContent === '', 'P58 el glosario no mete texto ni toca el pie');
  document.createTreeWalker = walkerReal;
}

seccion('P59 · desarrollo: la vista y la hoja de estilos');
{
  localStorage._d.clear();
  const { mountLectura } = await import('../../src/core/lectura.js');
  simularGeometria(); Y27 = 0;
  montarLectura(ID27);
  renderCardTreesInto(document, motor('B', DES), [{ containerId: 'g27', cls: 'c', cards: [
    { ...TARJETAS.conIllusYPregunta, markId: 'd1' }, { ...TARJETAS.dosClaves, markId: 'd2' }, { ...TARJETAS.sinIllusSinPregunta, markId: 'd3' }
  ] }]);
  const textos = [...document.querySelectorAll('#temaContent .card')].map(c => c.textContent);
  const ac = new AbortController();
  mountLectura(document, ID27, { signal: ac.signal });
  ok(document.getElementById('lecDonde').textContent === '1 de 3', 'P59 «1 de 3»');
  ok(document.querySelectorAll('#lecIndice li.lec-i-ep').length === 3, 'P59 los tres puntos salen en el índice');
  ok([...document.querySelectorAll('#temaContent .card')].every((c, i) => c.textContent === textos[i]), 'P59 montar la vista no cambia el textContent');
  ac.abort();
  document.body.innerHTML = '';
  localStorage._d.clear();
}
{
  const css = readFileSync(join(AQUI, '../../styles/lectura.css'), 'utf8');
  ok(/\.card\.card--lectura\.card--lec-desarrollo > \.puntos\{order:8/.test(css), 'P59 el desarrollo va después del pie');
  ok(/\.lec-des::before\{content:"Ver el desarrollo"/.test(css) && /\.lec-des\[aria-expanded="true"\]::before\{content:"Cerrar el desarrollo"\}/.test(css), 'P59 rótulos por content');
  ok(/@media print\{\s*\.card--lec-desarrollo > \.puntos\[hidden\]\{display:block !important\}/.test(css), 'P59 al imprimir el desarrollo sale');
}

seccion('P60 · lector: el cuerpo de un artículo tiene el mismo texto que el panel de v0.16');
{
  const { buildFullTextContent } = await import('../../src/core/panels.js');
  const { partesDe, cuerpoLiteral } = await import('../../src/core/lector.js');
  const src = { N: { title: 'Con lista', paragraphs: [
    { n: '1', text: 'Se reconocen: a) la primera cosa; b) la segunda cosa; c) la tercera cosa.' },
    { n: '2', text: 'Segundo con <b>negrita</b> dentro.' }, { n: null, text: 'Cola sin número.' } ] } };
  const E = { sections: { N: { title: 'Con lista', text: 'resumen' } }, source: src, labelFor, keySplit: 'first', sourceDigitFallback: true };
  const txt = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; };
  const ps = partesDe(E, 'ft', 'N');
  ok(ps.length === 1 && ps[0].t === 'lit', 'P60 un artículo con literal da una pieza');
  ok(txt(cuerpoLiteral(ps[0])) === txt(buildFullTextContent(E, 'N').body), 'P60 mismo textContent que el artículo entero de v0.16');
  const d = document.createElement('div'); d.innerHTML = cuerpoLiteral(ps[0]);
  ok(!d.querySelector('[id], [data-mark-id]'), 'P60 dentro del cuerpo no hay id ni data-mark-id (serían otro anclaje de subrayado)');
}

seccion('P61 · lector: qué se abre para cada clave');
{
  const { partesDe } = await import('../../src/core/lector.js');
  const A = motor('A'), B = motor('B');
  let p = partesDe(A, 'ref', 'K.2');
  ok(p.length === 1 && p[0].t === 'lit' && p[0].artNum === 'K' && p[0].focos.length === 1 && p[0].focos[0].i === 1, 'P61 una referencia a un apartado abre el artículo entero por ese apartado');
  p = partesDe(A, 'ft', 'K');
  ok(p[0].t === 'lit' && p[0].focos.length === 0, 'P61 el artículo entero se abre sin foco');
  p = partesDe(A, 'ref', 'multi:K.1|K.2|M');
  ok(p.length === 2 && p[0].focos.length === 2 && p[1].artNum === 'M', 'P61 dos claves del mismo artículo se funden');
  p = partesDe(B, 'ref', 'K');
  ok(p.length === 1 && p[0].t === 'ref', 'P61 sin ley aparte, la referencia enseña su contenido');
  p = partesDe(A, 'ref', 'rel:in:K');
  ok(p[0].t === 'ref', 'P61 las relaciones son contenido de referencia');
  p = partesDe(A, 'ft', 'NO');
  ok(p[0].t === 'nd', 'P61 literal que no existe');
  p = partesDe({ ...A, external: { prefix: 'T9-', map: {}, temaId: 'no-cargado', label: 'Tema 9' } }, 'ref', 'T9-4');
  ok(p[0].t === 'ref', 'P61 externa de un tema que no está: contenido de referencia');
}

seccion('P62 · lector: resumen y artículos vecinos');
{
  const { partesDe, resumenDe, vecinoDe } = await import('../../src/core/lector.js');
  const par = (n) => ({ title: 'T' + n, paragraphs: [{ n: '1', text: 'uno' }, { n: '2', text: 'dos' }] });
  const E = { sections: { 'CE-53': { title: 'T53', apartados: [{ n: '1a', text: 'res uno a' }, { n: '1b', text: 'res uno b' }, { n: '2', text: 'res dos' }, { n: '10', text: 'res diez' }] } },
    source: { 'CE-52': par(52), 'CE-53': par(53) }, labelFor, keySplit: 'last', sourceDigitFallback: true };
  let p = partesDe(E, 'ref', 'CE-53.2')[0];
  ok(resumenDe(p) && resumenDe(p).titulo === 'Tu resumen del apartado 2' && /res dos/.test(resumenDe(p).html) && !/res uno/.test(resumenDe(p).html), 'P62 resumen del apartado citado');
  p = partesDe(E, 'ft', 'CE-53.1')[0];
  ok(resumenDe(p) && /res uno a/.test(resumenDe(p).html) && /res uno b/.test(resumenDe(p).html) && !/res diez/.test(resumenDe(p).html), 'P62 el párrafo 1 reúne 1a y 1b, no el 10');
  const igual = { x: par(1) };
  ok(resumenDe(partesDe({ sections: igual, source: igual, labelFor, keySplit: 'first' }, 'ft', 'x')[0]) === null, 'P62 sin ley aparte no hay «Tu resumen»');
  p = partesDe(E, 'ft', 'CE-53')[0];
  ok(vecinoDe(p, -1) && vecinoDe(p, -1).key === 'CE-52', 'P62 anterior conocido');
  ok(vecinoDe(p, 1) === null, 'P62 sin siguiente conocido no hay botón');
}

seccion('P63 · lector: los subrayados de un apartado suelto caen en su sitio dentro del artículo');
{
  const { almacenesDe } = await import('../../src/core/highlight.js');
  const { buildFullTextContent, resolveVerbatim } = await import('../../src/core/panels.js');
  const { partesDe, cuerpoLiteral } = await import('../../src/core/lector.js');
  const txt = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; };
  const E = motor('A');
  const p = partesDe(E, 'ft', 'K')[0];
  const d = document.createElement('div'); d.innerHTML = cuerpoLiteral(p);
  const inicios = []; let pos = 'Texto literal completo'.length;
  for(const ap of d.querySelectorAll('.lx-ap')){ inicios.push(pos); pos += ap.textContent.length; }
  const res = (k) => resolveVerbatim(E, k);
  const st = almacenesDe(['t::ft::K', 't::ft::K.2', 't::ft::K.1', 't::ft::K.9'], 't', 'K', res, p.paras, inicios);
  const de = (id) => st.find(x => x.id === 't::ft::' + id);
  for(const k of ['K.1', 'K.2']){
    const suelto = txt(buildFullTextContent(E, k).body), s = suelto.indexOf('Literal'), e = suelto.length;
    ok(txt(cuerpoLiteral(p)).slice(s + de(k).delta, e + de(k).delta) === suelto.slice(s, e), 'P63 ' + k + ': las posiciones guardadas señalan el mismo texto en el artículo entero');
  }
  ok(de('K.9') && de('K.9').delta === 0, 'P63 una clave de apartado que no existe se guardó sobre el artículo entero');
  ok(st[0].id === 't::ft::K' && st[0].delta === 0, 'P63 el almacén del artículo va primero');
}

seccion('P64 · notas: borrar se puede deshacer');
{
  const { bindNotes, getNote, setNote } = await import('../../src/core/notes.js');
  const habia = globalThis.localStorage;
  const mem = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: {
    getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) } });
  setNote('t', 'uno', 'mi nota **mía**');
  const root = document.createElement('div');
  root.innerHTML = '<div class="card" data-mark-id="uno"><div class="card-head"><div class="row1"></div></div></div>';
  bindNotes(root, 't');
  const pulsa = (sel) => root.querySelector(sel).dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
  pulsa('.note-clear');
  ok(getNote('t', 'uno') === '', 'P64 «Borrar nota» la borra');
  ok(!!root.querySelector('.note-state .note-undo'), 'P64 y ofrece «Deshacer»');
  pulsa('.note-undo');
  ok(getNote('t', 'uno') === 'mi nota **mía**', 'P64 «Deshacer» la devuelve idéntica');
  ok(!root.querySelector('.note-undo') && !root.querySelector('.note-clear').hasAttribute('hidden'), 'P64 tras deshacer vuelve «Borrar nota»');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: habia });
}

console.log(fallos ? `\n${fallos} fallos, ${pasadas} comprobaciones correctas.` : `\nTodo en verde: ${pasadas} comprobaciones.`);
process.exit(fallos ? 1 : 0);
