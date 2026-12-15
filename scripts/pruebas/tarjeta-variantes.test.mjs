/* Pruebas de la tarjeta de «texto único» (variantes de renderCard).
   Se lanza con:  node scripts/pruebas/tarjeta-variantes.test.mjs
   Sale con código 1 si algo falla.
   Con --snapshot regenera scripts/pruebas/instantanea-base.json: SOLO debe
   hacerse con el código de la v0.13.2 (la referencia de P1 y P2). */
import { readFileSync, writeFileSync } from 'node:fs';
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

seccion('P17 · botón .lec-destapar');
for(const m of ['A', 'B']){
  for(const [nombre] of CON_ARTNUMS){
    const r = pintar(motor(m, LEC), TARJETAS[nombre]);
    const b = r.card.querySelector('.lec-destapar'), clave = `${m}:${nombre}`;
    ok(!!b && b.textContent === '' && !b.hasAttribute('id'), `P17 ${clave} botón ausente, con texto o con id`);
    if(!b) continue;
    ok(b.previousElementSibling && b.previousElementSibling.classList.contains('card-head'), `P17 ${clave} el hermano anterior no es .card-head`);
    ok(b.nextElementSibling && b.nextElementSibling.classList.contains('u-compat'), `P17 ${clave} el hermano siguiente no es .u-compat`);
    const d = b.getAttribute('data-debajo') || '';
    ok(d.startsWith('Debajo hay ') && d.endsWith('.'), `P17 ${clave} data-debajo mal formado: ${d}`);
  }
}

seccion('P18 · frase «Debajo hay…»');
{
  const E = motor('B', LEC);
  const deb = (c) => pintar(E, c).card.querySelector('.lec-destapar').getAttribute('data-debajo');
  ok(deb({ sig: '1', name: 'n', artNums: ['M'] }).startsWith('Debajo hay 1 apartado'), 'P18 un apartado');
  ok(deb({ sig: '1', name: 'n', artNums: ['M'], extra: '<table><tr><td>x</td></tr></table>' }).includes('una tabla'), 'P18 tabla');
  ok(deb({ sig: '1', name: 'n', artNums: ['M'], extra: '<div class="lam-hueco" data-widget="x"></div>' }).includes('una figura'), 'P18 figura por data-widget');
  ok(deb({ sig: '1', name: 'n', artNums: ['M'], truco: 't' }).endsWith('y la pista de examen.'), 'P18 pista de examen');
  ok(deb({ sig: '1', name: 'n', artNums: ['K'] }) === 'Debajo hay 2 apartados.', 'P18 dos apartados: ' + deb({ sig: '1', name: 'n', artNums: ['K'] }));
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
  const r = pintar(motor('B', LEC), TARJETAS.sinArtNums);
  ok(!r.card.classList.contains('card--lectura') && r.card.getAttribute('data-variante-respaldo') === 'sin-artnums', 'P21 el respaldo no cae bien');
}

seccion('P22 · «Lectura» no es una variante');
{
  const r = pintar(motor('B', { card: { variante: 'Lectura' } }), TARJETAS.sinIllusSinPregunta);
  ok(r.card.getAttribute('data-variante-invalida') === 'Lectura', 'P22 falta data-variante-invalida');
  const sin = r.html.replace(' data-variante-invalida="Lectura"', '');
  ok(sin === pintar(motor('B'), TARJETAS.sinIllusSinPregunta).html, 'P22 el HTML no es el del modelo base');
}

seccion('P23 · clics de tapar y destapar');
{
  const { bindCardInteractions } = await import('../../src/core/render-tema.js');
  document.body.classList.add('repaso');
  const l = pintar(motor('B', LEC), TARJETAS.conIllusYPregunta);
  bindCardInteractions(l.caja);
  const b = l.card.querySelector('.lec-destapar');
  click(b);
  ok(l.card.classList.contains('revealed') && b.getAttribute('aria-expanded') === 'true', 'P23 el primer clic no destapa');
  click(b);
  ok(!l.card.classList.contains('revealed') && b.getAttribute('aria-expanded') === 'false', 'P23 el segundo clic no tapa');
  click(l.card.querySelector('.card-head'));
  ok(!l.card.classList.contains('revealed'), 'P23 el título no debe destapar en lectura');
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
  revealAnchor('art-K');
  ok(!l.card.classList.contains('revealed'), 'P23b art-K no debe destapar');
  revealAnchor('K');
  ok(!l.card.classList.contains('revealed'), 'P23b K (data-mark-id) no debe destapar');
  revealAnchor('art-K-2');
  ok(l.card.classList.contains('revealed') && l.card.querySelector('.lec-destapar').getAttribute('aria-expanded') === 'true', 'P23b art-K-2 debe destapar');
  ok(n === 1, 'P23b lec:cambio debe lanzarse una vez, salió ' + n);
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
}

console.log(fallos ? `\n${fallos} fallos, ${pasadas} comprobaciones correctas.` : `\nTodo en verde: ${pasadas} comprobaciones.`);
process.exit(fallos ? 1 : 0);
