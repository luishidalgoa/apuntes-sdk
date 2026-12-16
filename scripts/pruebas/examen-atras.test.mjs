/* Pruebas de Atrás con el examen por temas abierto (historial).
   Se lanza con:  node scripts/pruebas/examen-atras.test.mjs
   Sale con código 1 si algo falla. */
const { parseHTML } = await import('linkedom');
const { window: ventana, document } = parseHTML('<!doctype html><html><body></body></html>');
/* lo que linkedom no tiene (historial, scroll, oyentes de ventana) se pone encima */
const propios = {};
const window = new Proxy(ventana, {
  get: (t, k) => k in propios ? propios[k] : t[k],
  set: (t, k, v) => { propios[k] = v; return true; }
});
globalThis.window = window;
globalThis.document = document;
globalThis.Node = window.Node;
globalThis.NodeFilter = window.NodeFilter;
globalThis.HTMLElement = window.HTMLElement;
globalThis.CSS = { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
globalThis.matchMedia = window.matchMedia = () => ({ matches: true, addEventListener(){}, removeEventListener(){}, addListener(){}, removeListener(){} });
window.HTMLElement.prototype.scrollIntoView = function(){};
window.HTMLElement.prototype.focus = function(){};
for(const p of [window.HTMLInputElement && window.HTMLInputElement.prototype].filter(Boolean)){
  if(!Object.getOwnPropertyDescriptor(p, 'checked')) Object.defineProperty(p, 'checked', {
    configurable: true,
    get(){ return this.hasAttribute('checked'); },
    set(v){ if(v) this.setAttribute('checked', ''); else this.removeAttribute('checked'); }
  });
}
window.scrollY = 0;
window.scrollTo = (o) => { window.scrollY = o.top; };

const datos = new Map();
globalThis.localStorage = {
  get length(){ return datos.size; },
  key(i){ return [...datos.keys()][i]; },
  getItem(k){ return datos.has(k) ? datos.get(k) : null; },
  setItem(k, v){ datos.set(k, String(v)); },
  removeItem(k){ datos.delete(k); }
};

const relojes = new Map();
let idReloj = 0;
let ahora = 1e12;
Date.now = () => ahora;
globalThis.setInterval = (fn) => { relojes.set(++idReloj, fn); return idReloj; };
globalThis.clearInterval = (id) => { relojes.delete(id); };
const pasan = (n) => { for(let i = 0; i < n; i++){ ahora += 1000; for(const fn of [...relojes.values()]) fn(); } };
globalThis.setTimeout = () => 0;      // la red de 4 s de los viajes no hace falta aquí
globalThis.clearTimeout = () => {};

/* Historial de mentira, como el del navegador: go() es asíncrono (se resuelve en
   `asentar`), pushState no avisa a nadie y un cambio de hash apila una entrada y
   dispara popstate (sin estado) y hashchange. */
const oyentes = { popstate: [], hashchange: [] };
window.addEventListener = (t, f) => { if(oyentes[t]) oyentes[t].push(f); };
let entradas, idx, cola;
const emitir = (t, state) => {
  if(t === 'popstate') oyentes.popstate.forEach(f => f({ state }));
  else oyentes.hashchange.forEach(f => f({}));
};
window.dispatchEvent = (e) => { if(oyentes[e.type]) oyentes[e.type].forEach(f => f(e)); return true; };
globalThis.location = window.location = {
  get hash(){ return entradas[idx].hash; },
  set hash(h){
    if(h === entradas[idx].hash) return;
    entradas.splice(idx + 1); entradas.push({ hash: h, state: null }); idx++;
    cola.push(() => { emitir('popstate', null); emitir('hashchange'); });
  }
};
window.history = {
  get state(){ return entradas[idx].state; },
  replaceState(state){ entradas[idx].state = state; },
  pushState(state){ entradas.splice(idx + 1); entradas.push({ hash: entradas[idx].hash, state }); idx++; },
  go(d){
    cola.push(() => {
      const a = idx + d;
      if(a < 0 || a >= entradas.length) return;
      const antes = entradas[idx].hash;
      idx = a;
      emitir('popstate', entradas[idx].state);
      if(entradas[idx].hash !== antes) emitir('hashchange');
    });
  }
};
const asentar = () => { let v = 0; while(cola.length){ if(++v > 100) throw new Error('el historial no se asienta'); cola.shift()(); } };
const atras = () => { window.history.go(-1); asentar(); };
const adelante = () => { window.history.go(1); asentar(); };

const { setConfig } = await import('../../src/config.js');
const { setRegistry } = await import('../../src/registry.js');
const { setExamenes } = await import('../../src/core/examen-oficial.js');
const { installEscapeHandler } = await import('../../src/core/modal-stack.js');

const banco = Array.from({ length: 12 }, (_, i) => ({
  pregunta: 'pregunta ' + i, apartado: 'Ap', articulo: '1',
  explicacion: 'ver <a class="interno" href="#/tema/t-tec/art-9">aquí</a>',
  respuestas: ['buena ' + i, 'mala A ' + i, 'mala B ' + i, 'mala C ' + i], correcta: 'buena ' + i
}));
setConfig({ materias: [{ id: 'tec', label: 'Técnica' }] });
setRegistry([{ id: 't-tec', materia: 'tec', k: 'Tema 1', titulo: 't', apartados: ['Ap'], questions: banco,
  engine: { sections: { 1: { title: 'Uno', text: 'texto' } }, labelFor: k => k } }]);
setExamenes([{ id: 'ofi', titulo: 'ofi', minutos: 10, preguntas: [{ pregunta: 'p', respuestas: ['a', 'b', 'c', 'd'], correcta: 1 }] }]);
installEscapeHandler();

let fallos = 0, pasadas = 0;
const ok = (cond, msg) => { if(cond){ pasadas++; return; } fallos++; console.error('  FALLA: ' + msg); };
const seccion = (t) => console.log(t);
const evento = (el, tipo, props) => {
  const e = new window.Event(tipo, { bubbles: true, cancelable: true });
  Object.assign(e, props);
  el.dispatchEvent(e);
  return e;
};
const click = (el) => evento(el, 'click', { detail: 1, button: 0 });

let n = 0, su = null, ex = null, pv = null, body = null, overlay = null;
async function montar(){
  relojes.clear();
  oyentes.popstate.length = oyentes.hashchange.length = 0;
  cola = [];
  document.body.innerHTML = '';
  const vista = document.createElement('div');
  vista.id = 'view';
  vista.innerHTML = '<a id="enlace" href="#/tema/otro">otro</a>';

  document.body.appendChild(vista);
  ex = await import('../../src/views/examen.js?atras=' + (++n));
  ex.mountExamOverlay(document.body);
  su = await import('../../src/core/search-ui.js');
  su.mountSearch(document.body);
  pv = await import('../../src/exam/preview.js');
  pv.mountRefPreview(document.body);
  overlay = document.querySelector('#examOverlay');
  body = document.querySelector('#examBody');
  asentar();
}
const P = '#/tema/t-tec';
const limpio = async () => {
  if(ex){ ex.closeExam(); asentar(); }
  datos.clear();
  entradas = [{ hash: '#/', state: null }, { hash: P, state: null }]; idx = 1; cola = [];
  window.scrollY = 700;
  await montar();
};
const abrir = () => { ex.openExam({ materiaId: 'tec' }); asentar(); };
const abierto = () => overlay.classList.contains('open');
const enPagina = () => idx === 1 && location.hash === P && !(window.history.state && window.history.state.__examen);
const preguntas = (conTiempo) => {
  if(conTiempo) click(body.querySelector('[data-timed="1"]'));
  click(body.querySelector('[data-n="10"]'));
};

seccion('A1 · Atrás cierra el examen y deja página, ruta y scroll; el segundo Atrás sale');
await limpio();
abrir();
ok(abierto() && idx === 2 && location.hash === P, 'A1 abrir apila una entrada con la misma URL');
window.scrollY = 120;
atras();
ok(!abierto(), 'A1 Atrás lo cierra');
ok(enPagina(), 'A1 sigue en la misma página');
ok(window.scrollY === 700, 'A1 mismo scroll: ' + window.scrollY);
atras();
ok(idx === 0 && location.hash === '#/', 'A1 el segundo Atrás hace lo normal');

seccion('A2 · a medias con reloj: Atrás lo para y al reabrir sigue');
await limpio();
abrir();
preguntas(true);
pasan(12);
atras();
ok(!abierto() && !relojes.size, 'A2 cerrado y sin reloj');
pasan(20);
abrir();
ok(abierto() && relojes.size === 1 && body.querySelector('#examTimerN').textContent === '33s', 'A2 reabre en 33 s y corriendo');

seccion('A3 · cerrar por cualquier otro medio no deja entrada');
const caminos = {
  'X': () => click(overlay.querySelector('.exam-sheet-close')),
  'Esc': () => evento(document, 'keydown', { key: 'Escape' }),
  'tocar fuera': () => click(overlay),
  'arrastrar': () => {
    const g = overlay.querySelector('.exam-sheet-grip');
    evento(g, 'pointerdown', { clientY: 0, pointerId: 1 });
    evento(g, 'pointermove', { clientY: 200, pointerId: 1 });
    evento(g, 'pointerup', { pointerId: 1 });
  },
  'closeExam()': () => ex.closeExam()
};
for(const [nombre, cerrar] of Object.entries(caminos)){
  await limpio();
  for(let v = 0; v < 5; v++){
    abrir();
    ok(abierto() && idx === 2, 'A3 ' + nombre + ' vuelta ' + v + ': abierto con una sola entrada');
    cerrar(); asentar();
    ok(!abierto() && enPagina(), 'A3 ' + nombre + ' vuelta ' + v + ': cerrado y de vuelta en la entrada de la página');
  }
  atras();
  ok(idx === 0, 'A3 ' + nombre + ': un solo Atrás sale de la página');
}

seccion('A4 · abrir estando abierto no apila otra');
await limpio();
abrir(); abrir();
ok(idx === 2, 'A4');

seccion('A5 · en todas sus pantallas');
const pantallas = {
  'configuración': () => {},
  'pregunta': () => preguntas(false),
  'resultados': () => {
    preguntas(false);
    for(let i = 0; i < 10; i++){ click(body.querySelector('.exam-opt')); click(body.querySelector('#examNextBtn')); }
  },
  'confirmación': () => {
    preguntas(false);
    click(body.querySelector('.exam-opt'));
    click(document.querySelector('#examNewBtn'));
  },
};
for(const [nombre, ir] of Object.entries(pantallas)){
  await limpio();
  abrir(); ir(); asentar();
  atras();
  ok(!abierto() && enPagina(), 'A5 ' + nombre + ': Atrás cierra y se queda en la página');
  ok(!document.querySelector('#refPreviewOverlay').classList.contains('open'), 'A5 ' + nombre + ': sin vista previa encima');
}

seccion('A5b · con la vista previa o el buscador encima, Atrás cierra lo de encima');
const encima = {
  'vista previa': [() => {
    preguntas(false);
    click(body.querySelector('.exam-opt'));
    click(body.querySelector('[data-ref-i]'));
  }, () => document.querySelector('#refPreviewOverlay').classList.contains('open')],
  'buscador': [() => su.openSearch(), () => !document.querySelector('#searchOverlay').hidden]
};
for(const [nombre, [ir, hay]] of Object.entries(encima)){
  await limpio();
  abrir(); ir(); asentar();
  ok(hay(), 'A5b ' + nombre + ': está encima');
  atras();
  ok(!hay() && abierto() && idx === 2, 'A5b ' + nombre + ': Atrás la cierra y el examen sigue, con su entrada');
  atras();
  ok(!abierto() && enPagina(), 'A5b ' + nombre + ': el siguiente Atrás cierra el examen');
  atras();
  ok(idx === 0, 'A5b ' + nombre + ': y el siguiente sale de la página');
}

seccion('A6 · pulsaciones rápidas, antes de que llegue el popstate');
await limpio();
abrir();
ex.closeExam(); ex.closeExam();
asentar();
ok(enPagina(), 'A6 cerrar dos veces seguidas retrocede una sola');
abrir();
ex.closeExam(); ex.openExam({ materiaId: 'tec' });
asentar();
ok(abierto() && idx === 2, 'A6 cerrar y reabrir sin esperar: abierto con su entrada');
ex.closeExam(); ex.openExam({ materiaId: 'tec' }); ex.closeExam();
asentar();
ok(!abierto() && enPagina(), 'A6 cerrar, reabrir y cerrar sin esperar: cerrado y sin entrada');

seccion('A7 · la ruta cambia por otro lado con el examen abierto');
await limpio();
abrir();
location.hash = '#/materia/tec';
asentar();
ok(!abierto() && location.hash === '#/materia/tec', 'A7 el examen no se queda encima');
atras();
ok(enPagina() && !abierto(), 'A7 un Atrás vuelve a la página, saltando la entrada del examen');
atras();
ok(idx === 0, 'A7 y otro sale de ella');

seccion('A8 · Adelante hacia un examen ya cerrado');
await limpio();
abrir();
atras();
adelante();
ok(!abierto() && enPagina(), 'A8 no se queda en la entrada fantasma');

seccion('A9 · recargar con el examen abierto');
await limpio();
abrir();
overlay.classList.remove('open');   // el módulo viejo muere con la página
await montar();
ok(!abierto() && enPagina(), 'A9 la página nueva retira la entrada');
atras();
ok(idx === 0, 'A9 un solo Atrás sale');

seccion('A10 · navegar desde dentro del examen llega a su destino, sin entrada en medio');
const salidas = {
  'convocatorias': ['#/examenes', () => click(body.querySelector('#examVerOficiales'))],
  'enlace en una explicación': ['#/tema/t-tec/art-9', () => {
    preguntas(false); click(body.querySelector('.exam-opt')); click(body.querySelector('a.interno'));
  }],
  '«Ir al tema»': ['#/tema/t-tec/sec-1', () => {
    preguntas(false); click(body.querySelector('.exam-opt')); click(body.querySelector('[data-ref-i]'));
    click(document.querySelector('#refPreviewGoto'));
  }]
};
for(const [nombre, [destino, ir]] of Object.entries(salidas)){
  await limpio();
  abrir(); ir(); asentar();
  ok(!abierto() && location.hash === destino, 'A10 ' + nombre + ': llega a ' + destino + ' (está en ' + location.hash + ')');
  ok(idx === 2 && !entradas.some(e => e.state && e.state.__examen), 'A10 ' + nombre + ': historial [portada, página, destino]');
  atras();
  ok(enPagina(), 'A10 ' + nombre + ': un Atrás vuelve a la página');
}

seccion('A12 · X y, antes de que llegue su popstate, un enlace de la página');
await limpio();
abrir();
click(overlay.querySelector('.exam-sheet-close'));
const porDefecto = (e) => { if(!e.defaultPrevented && e.target.id === 'enlace') location.hash = '#/tema/otro'; };
document.addEventListener('click', porDefecto);
click(document.querySelector('#enlace'));
ok(location.hash === P, 'A12 el enlace espera');
asentar();
ok(!abierto() && location.hash === '#/tema/otro', 'A12 y después llega a su destino (está en ' + location.hash + ')');
ok(idx === 2 && !entradas.some(e => e.state && e.state.__examen), 'A12 historial [portada, página, destino]');
document.removeEventListener('click', porDefecto);

seccion('A13 · la ruta cambió con el examen abierto: Atrás y Adelante cruzan su entrada');
await limpio();
abrir();
location.hash = '#/materia/tec';
asentar();
for(let v = 0; v < 3; v++){
  atras();
  ok(idx === 1 && location.hash === P && !abierto(), 'A13 vuelta ' + v + ': Atrás llega a la página');
  adelante();
  ok(idx === 3 && location.hash === '#/materia/tec' && !abierto(), 'A13 vuelta ' + v + ': Adelante llega a la posterior (idx ' + idx + ')');
}

seccion('A14 · con el examen abierto, la página de detrás está inerte');
for(const [nombre, cerrar] of Object.entries({ X: () => { click(overlay.querySelector('.exam-sheet-close')); asentar(); }, 'Atrás': atras })){
  await limpio();
  abrir();
  ok(document.querySelector('#view').inert === true, 'A14 ' + nombre + ': inerte al abrir');
  cerrar();
  ok(!document.querySelector('#view').inert, 'A14 ' + nombre + ': deja de estarlo al cerrar');
}

seccion('A11 · sin pushState el examen funciona igual');
await limpio();
const ps = window.history.pushState;
window.history.pushState = () => { throw new Error('SecurityError'); };
abrir();
ok(abierto() && idx === 1, 'A11 abre');
ex.closeExam(); asentar();
ok(!abierto() && enPagina(), 'A11 cierra sin retroceder nada');
window.history.pushState = ps;

console.log(fallos ? `\n${fallos} fallos, ${pasadas} comprobaciones correctas.` : `\nTodo en verde: ${pasadas} comprobaciones.`);
process.exit(fallos ? 1 : 0);
