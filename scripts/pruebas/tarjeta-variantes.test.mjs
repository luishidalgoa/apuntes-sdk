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

console.log(fallos ? `\n${fallos} fallos, ${pasadas} comprobaciones correctas.` : `\nTodo en verde: ${pasadas} comprobaciones.`);
process.exit(fallos ? 1 : 0);
