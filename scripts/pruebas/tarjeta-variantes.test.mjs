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
  const regla = (sel) => { const i = css.indexOf(sel + '{'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
  ok(/\.truco::before\{content:"Pista de examen"/.test(css), 'P26 la pista lleva su rótulo por content');
  ok(/\.truco::after\{content:""[^}]*mask/.test(css), 'P26 la bombilla de la pista se dibuja por CSS (máscara), no con texto');
  ok(!/border-left/.test(regla('.card.card--lectura .truco')), 'P26 la pista ya no es un filete a la izquierda');
  ok(/\.tema--lectura \.bm-chip\{[^}]*border-radius:3px/.test(css), 'P26 el chip del marcador debe ser sobrio, no una píldora');
  ok(/\.card\.card--lectura table\{display:block;width:fit-content;max-width:100%;overflow-x:auto/.test(css), 'P26 las tablas se desplazan por dentro y no desbordan la página');
  ok(/thead th\{[^}]*background:color-mix\(in srgb,var\(--accent\) 14%/.test(css), 'P26 la cabecera de las tablas lleva la tinta del bloque');
  ok(/body:has\(\.tema--lectura\)\{--paper:#F9F4EE/.test(css) && /\.tema--lectura\{[^}]*--a1:#5A2146[^}]*--a2:#0B6E77/.test(css), 'P26 la paleta C (vino y turquesa) cuelga de .tema--lectura');
  ok(/--f-title:"Spectral"/.test(css) && /--f-read:"Lora"/.test(css) && /--f-label:"Manrope"/.test(css), 'P26 faltan las tres fuentes con su pila de respaldo');
  ok(/\[data-bloque="2"\]\{--bloque:#946000/.test(css), 'P26 faltan los acentos por bloque');
  ok(/\.card\.card--lectura\[data-mark-level="3"\]\{[^}]*background:var\(--tinte\)[^}]*border-radius:6px/.test(css), 'P26 la prioridad debe teñir el punto entero (fondo, esquinas de 6 px)');
  ok(/\[data-mark-level="1"\][^}]*--tinte:#FAF4DB/.test(css) && /\[data-mark-level="3"\][^}]*--tinte:#FAD9D1|--tinte:#FADAD2/.test(css), 'P26 faltan los tintes por nivel');
  ok(/\.lec-ind \.sus-puntos a\[data-prio\]\{border-right:3px solid var\(--mk\)\}/.test(css), 'P26 el índice marca la prioridad');
  ok(/\.lec-prog-barra\{height:6px;[^}]*border-radius:3px/.test(css) && !/\.lec-prog[^{]*\{[^}]*border-radius:(999|50%)/.test(css), 'P26 la barra de progreso es un rectángulo de esquinas discretas, no una píldora');
  ok(/\.lec-rastro::after\{[^}]*var\(--p,0\)/.test(css), 'P26 la barra de rastro lleva su raya de progreso');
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
    + '<button id="lecSwitch" type="button" aria-checked="false"></button><p id="lecEstado"></p>'
    + '<button id="lecReinicio" type="button" hidden></button><div id="lecProgreso" class="lec-prog"></div></div>'
    + '<nav id="lecIndice"></nav></aside><div class="lec-columna">'
    + '<div id="lecRastro"><ol id="lecMigas"></ol><button id="lecAnterior" type="button"></button><span id="lecRP"></span><span id="lecDonde"></span>'
    + '<button id="lecSiguiente" type="button"></button></div>'
    + '<div id="temaContent"><div class="apartado-head" id="ap1"><h2>Parte uno</h2></div>'
    + '<div class="band" id="b1"><span class="rom">1</span><h2>Bloque uno</h2></div><div id="g27"></div></div></div></div></div>'
    + '<button id="lecTaparBtn" type="button"></button><div id="lecIndicePop"></div>';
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

seccion('P28 · índice: puntos, estado y saltos');
{
  const { mountLectura } = await import('../../src/core/lectura.js');
  const { bindCardInteractions } = await import('../../src/core/render-tema.js');
  simularGeometria(); Y27 = 0;
  const cont = montarLectura(ID27);
  const ac = new AbortController();
  mountLectura(document, ID27, { signal: ac.signal });
  bindCardInteractions(cont);
  for(const id of ['lecIndice', 'lecIndicePop']){
    const caja = document.getElementById(id);
    ok(caja.querySelectorAll('a[data-mark]').length === 3, `P28 ${id}: debe haber un enlace por punto`);
    ok(caja.querySelector('li[data-banda="b1"] .num').textContent === '1', `P28 ${id}: falta el número del bloque`);
    ok(caja.querySelector('a[data-mark="m1"] .n').textContent === '4.3', `P28 ${id}: el número de «PR4.3» debe ser «4.3»`);
    ok([...caja.querySelectorAll('a[data-mark]')].every(a => a.getAttribute('data-est') === 'tapado'), `P28 ${id}: todos los puntos empiezan tapados`);
  }
  ok(document.querySelector('.wrap').classList.contains('lec-con-indice'), 'P28 el wrap no recibe lec-con-indice');
  ok(document.querySelector('#lecIndice a[aria-current]').getAttribute('data-mark') === 'm1', 'P28 el punto actual no está marcado');
  ok(document.querySelector('#lecIndice li[data-banda="b1"]').classList.contains('actual'), 'P28 el bloque actual no está abierto');
  /* ir a un punto desde el índice con «Tapar» puesto NO lo destapa */
  click(document.getElementById('lecSwitch')); await esperar();
  click(document.querySelector('#lecIndice a[data-mark="m3"]')); await esperar();
  const c3 = cont.querySelectorAll('.card')[2];
  ok(!c3.classList.contains('revealed'), 'P28 ir a un punto desde el índice no debe destaparlo');
  ok(document.getElementById('lecDonde').textContent === '3 de 3', 'P28 el salto no mueve «dónde estás»: ' + document.getElementById('lecDonde').textContent);
  /* el estado de cada punto se refleja en el índice */
  click(c3.querySelector('.lec-destapar')); await esperar();
  ok(document.querySelector('#lecIndice a[data-mark="m3"]').getAttribute('data-est') === 'destapado', 'P28 un punto destapado debe verse relleno en el índice');
  click(c3.querySelector('.lec-v[data-nota="r"]')); await esperar();
  ok(document.querySelector('#lecIndice a[data-mark="m3"]').getAttribute('data-est') === 'repasar', 'P28 un punto «a repasar» debe verse marcado en el índice');
  ok(document.querySelector('#lecIndice li[data-banda="b1"] .cuenta').textContent.includes('1 a repasar'), 'P28 el recuento del bloque no cuenta lo que hay que repasar');
  /* la prioridad de la tarjeta se ve como marca en el índice (sin tocar el texto de la tarjeta) */
  const antesTxt = c3.textContent;
  c3.setAttribute('data-mark-level', '3');
  click(c3.querySelector('.lec-v[data-nota="s"]')); await esperar();
  ok(document.querySelector('#lecIndice a[data-mark="m3"]').getAttribute('data-prio') === '3', 'P28 el índice no refleja la prioridad 3');
  ok(!document.querySelector('#lecIndice a[data-mark="m1"]').hasAttribute('data-prio'), 'P28 un punto sin prioridad no lleva marca');
  c3.removeAttribute('data-mark-level');
  click(c3.querySelector('.lec-v[data-nota="s"]')); await esperar();
  ok(!document.querySelector('#lecIndice a[data-mark="m3"]').hasAttribute('data-prio'), 'P28 al quitar la prioridad la marca desaparece');
  ok(c3.textContent === antesTxt, 'P28 la prioridad no cambia el textContent');
  ac.abort();
  document.body.classList.remove('repaso');
}

seccion('P28b · el índice y la barra no dependen de #temaContent');
{
  const cont = document.getElementById('temaContent');
  ok(!cont || (!cont.querySelector('#lecIndice') && !cont.querySelector('#lecRastro') && !cont.querySelector('#lecPanel')), 'P28b el panel y el rastro viven fuera de #temaContent');
  const c = cont && cont.querySelector('.card');
  ok(!c || c.querySelector('.lec-valora').textContent === '', 'P28b dentro de la tarjeta solo van botones vacíos');
  ok(!cont || (!cont.querySelector('.lec-prog') && !cont.querySelector('#lecRP')), 'P28b el progreso (panel, desplegable y rastro) vive fuera de #temaContent');
  ok(!c || [...c.querySelectorAll('.lec-v, .lec-retapar')].every(b => b.textContent === '' && b.getAttribute('aria-label')), 'P28b cada botón vacío necesita aria-label');
}

seccion('P29 · «¿Cómo te ha ido?», volver a tapar y progreso');
{
  const { mountLectura } = await import('../../src/core/lectura.js');
  const { bindCardInteractions } = await import('../../src/core/render-tema.js');
  simularGeometria(); Y27 = 0;
  localStorage._d.clear();
  const cont = montarLectura(ID27);
  const ac = new AbortController();
  mountLectura(document, ID27, { signal: ac.signal });
  bindCardInteractions(cont);
  const c1 = cont.querySelector('.card');
  document.body.classList.add('repaso');
  click(c1.querySelector('.lec-destapar')); await esperar();
  ok(c1.classList.contains('revealed'), 'P29 no destapa');
  click(c1.querySelector('.lec-v[data-nota="s"]')); await esperar();
  const guardado = JSON.parse(localStorage.getItem('apuntes-repaso') || '{}');
  ok(guardado.tema27 && guardado.tema27.m1 && guardado.tema27.m1.n === 's', 'P29 «La sabía» no se guarda por tema y punto');
  ok(c1.getAttribute('data-repaso') === 's' && c1.querySelector('.lec-v[data-nota="s"]').getAttribute('aria-pressed') === 'true', 'P29 el botón no queda pulsado');
  const prog = () => document.querySelectorAll('.lec-prog');
  const cifra = () => document.querySelector('#lecProgreso .lec-prog-cifra').textContent;
  ok(cifra() === '1 de 3', 'P29 el progreso no cuenta el punto: ' + cifra());
  ok(document.querySelector('#lecProgreso .lec-prog-barra').getAttribute('aria-valuenow') === '1', 'P29 la barra de progreso no marca 1');
  ok(document.querySelector('#lecProgreso .lec-prog-det').textContent.includes('Hoy: 1'), 'P29 «Hoy» no cuenta lo marcado hoy: ' + document.querySelector('#lecProgreso .lec-prog-det').textContent);
  ok(document.getElementById('lecRP').textContent === '1/3', 'P29 el indicador compacto del rastro debe decir 1/3');
  ok(document.getElementById('lecRastro').style.getPropertyValue('--p').startsWith('0.333'), 'P29 la raya del rastro no sigue el progreso');
  ok(document.querySelector('#lecIndicePop .lec-prog .lec-prog-cifra').textContent === '1 de 3', 'P29 la cabecera del desplegable no repite el progreso');
  ok(document.querySelector('#lecIndice li[data-banda="b1"] .bx').textContent === '1/3 sabidos', 'P29 el bloque del índice no cuenta lo sabido: ' + document.querySelector('#lecIndice li[data-banda="b1"] .bx').textContent);
  /* marcar «A repasar» cuenta aparte */
  click(c1.querySelector('.lec-v[data-nota="r"]')); await esperar();
  ok(cifra() === '0 de 3' && document.querySelector('#lecProgreso .lec-prog-det').textContent.includes('A repasar: 1'), 'P29 «A repasar» no se cuenta aparte');
  click(c1.querySelector('.lec-v[data-nota="r"]')); await esperar();
  ok(document.querySelector('#lecProgreso .lec-prog-det').textContent === 'Aún no has marcado ningún punto', 'P29 con cero marcas debe decir «Aún no has marcado ningún punto»: ' + document.querySelector('#lecProgreso .lec-prog-det').textContent);
  click(c1.querySelector('.lec-v[data-nota="s"]')); await esperar();
  click(c1.querySelector('.lec-v[data-nota="s"]')); await esperar();
  ok(!c1.hasAttribute('data-repaso') && !(JSON.parse(localStorage.getItem('apuntes-repaso')).tema27 || {}).m1, 'P29 pulsar otra vez debe quitar la nota');
  ok(cifra() === '0 de 3', 'P29 el progreso no baja al quitar la nota');
  /* una nota guardada otro día cuenta en el total pero no en «Hoy» */
  const alm = JSON.parse(localStorage.getItem('apuntes-repaso'));
  alm.tema27 = { m2: { n: 's', d: '2020-01-01' } };
  localStorage.setItem('apuntes-repaso', JSON.stringify(alm));
  const c2 = cont.querySelectorAll('.card')[1];
  c2.setAttribute('data-repaso', 's'); click(c1.querySelector('.lec-v[data-nota="r"]')); click(c1.querySelector('.lec-v[data-nota="r"]')); await esperar();
  ok(cifra() === '1 de 3' && document.querySelector('#lecProgreso .lec-prog-det').textContent.includes('Hoy: 0'), 'P29 un punto de otro día cuenta en el total pero no en «Hoy»: ' + cifra() + ' / ' + document.querySelector('#lecProgreso .lec-prog-det').textContent);
  click(c1.querySelector('.lec-retapar')); await esperar();
  ok(!c1.classList.contains('revealed'), 'P29 «Volver a tapar» no tapa');
  ok(c1.querySelector('.lec-destapar').getAttribute('aria-expanded') === 'false', 'P29 «Volver a tapar» deja aria-expanded sin actualizar');
  ac.abort();
  document.body.classList.remove('repaso');
}

seccion('P30 · interruptor, estado y «Empezar de nuevo»');
{
  const { mountLectura } = await import('../../src/core/lectura.js');
  const { bindCardInteractions } = await import('../../src/core/render-tema.js');
  simularGeometria(); Y27 = 0;
  localStorage._d.clear();
  const cont = montarLectura(ID27);
  const ac = new AbortController();
  mountLectura(document, ID27, { signal: ac.signal });
  bindCardInteractions(cont);
  const sw = document.getElementById('lecSwitch'), est = document.getElementById('lecEstado');
  ok(est.textContent === 'Ahora se lee todo seguido.' && sw.getAttribute('aria-checked') === 'false', 'P30 el estado inicial no es «se lee todo seguido»');
  ok(document.getElementById('lecReinicio').hidden, 'P30 «Empezar de nuevo» no debe verse si no se ha tapado nada');
  click(sw); await esperar();
  ok(document.body.classList.contains('repaso') && sw.getAttribute('aria-checked') === 'true', 'P30 el interruptor no tapa');
  ok(est.textContent === 'Quedan 3 de 3 por destapar.', 'P30 estado al tapar: ' + est.textContent);
  ok(document.getElementById('lecTaparBtn').getAttribute('aria-pressed') === 'true', 'P30 el botón de la barra inferior no refleja el estado');
  click(cont.querySelector('.lec-destapar')); await esperar();
  ok(est.textContent === 'Quedan 2 de 3 por destapar.', 'P30 estado tras destapar uno: ' + est.textContent);
  ok(!document.getElementById('lecReinicio').hidden, 'P30 «Empezar de nuevo» debe verse al destapar algo');
  click(document.getElementById('lecReinicio')); await esperar();
  ok(![...cont.querySelectorAll('.card')].some(c => c.classList.contains('revealed')), 'P30 «Empezar de nuevo» no vuelve a tapar');
  ok(est.textContent === 'Quedan 3 de 3 por destapar.', 'P30 estado tras empezar de nuevo: ' + est.textContent);
  click(document.getElementById('lecTaparBtn')); await esperar();
  ok(!document.body.classList.contains('repaso'), 'P30 el botón de la barra inferior no destapa todo');
  ac.abort();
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

console.log(fallos ? `\n${fallos} fallos, ${pasadas} comprobaciones correctas.` : `\nTodo en verde: ${pasadas} comprobaciones.`);
process.exit(fallos ? 1 : 0);
