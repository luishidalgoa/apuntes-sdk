/* Pruebas del reloj de los exámenes al cerrar y volver a abrir sin recargar.
   Se lanza con:  node scripts/pruebas/examen-reloj.test.mjs
   Sale con código 1 si algo falla. */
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
globalThis.location = { hash: '' };
window.HTMLElement.prototype.scrollIntoView = function(){};
window.HTMLElement.prototype.focus = function(){};
/* linkedom solo conoce `checked` como atributo */
for(const p of [window.HTMLInputElement && window.HTMLInputElement.prototype].filter(Boolean)){
  if(!Object.getOwnPropertyDescriptor(p, 'checked')) Object.defineProperty(p, 'checked', {
    configurable: true,
    get(){ return this.hasAttribute('checked'); },
    set(v){ if(v) this.setAttribute('checked', ''); else this.removeAttribute('checked'); }
  });
}

const datos = new Map();
globalThis.localStorage = {
  get length(){ return datos.size; },
  key(i){ return [...datos.keys()][i]; },
  getItem(k){ return datos.has(k) ? datos.get(k) : null; },
  setItem(k, v){ datos.set(k, String(v)); },
  removeItem(k){ datos.delete(k); }
};

/* Relojes a mano: `pasan(n)` hace correr n segundos. El tiempo solo se mueve cuando
   se suma a `ahora`. */
const relojes = new Map();
let idReloj = 0;
const plazos = [];
globalThis.setInterval = (fn, ms) => { plazos.push(ms); relojes.set(++idReloj, fn); return idReloj; };
globalThis.clearInterval = (id) => { relojes.delete(id); };
const pasan = (n) => { for(let i = 0; i < n; i++){ ahora += 1000; for(const fn of [...relojes.values()]) fn(); } };
let ahora = 1e12;
Date.now = () => ahora;

const { setConfig } = await import('../../src/config.js');
const { setRegistry } = await import('../../src/registry.js');
const { normalizarExamen } = await import('../../src/core/examen-oficial.js');
const { installEscapeHandler } = await import('../../src/core/modal-stack.js');

const banco = (materia) => Array.from({ length: 12 }, (_, i) => ({
  pregunta: materia + ' pregunta ' + i, apartado: 'Ap ' + materia,
  respuestas: ['buena ' + i, 'mala A ' + i, 'mala B ' + i, 'mala C ' + i], correcta: 'buena ' + i
}));
const tema = (id, materia) => ({ id, materia, k: 'Tema 1', titulo: id, apartados: ['Ap ' + materia],
  questions: banco(materia), engine: { sections: {}, labelFor: k => k } });
setConfig({ materias: [{ id: 'tec', label: 'Técnica' }, { id: 'leg', label: 'Legislación' }] });
setRegistry([tema('t-tec', 'tec'), tema('t-leg', 'leg')]);
installEscapeHandler();

let fallos = 0, pasadas = 0;
const ok = (cond, msg) => { if(cond){ pasadas++; return; } fallos++; console.error('  FALLA: ' + msg); };
const seccion = (t) => console.log(t);
const click = (el) => {
  const e = new window.Event('click', { bubbles: true, cancelable: true });
  e.detail = 1;
  el.dispatchEvent(e);
};
const evento = (el, tipo, props) => {
  const e = new window.Event(tipo, { bubbles: true, cancelable: true });
  Object.assign(e, props);
  el.dispatchEvent(e);
};

let n = 0, ex = null, body = null, overlay = null;
async function recargar(){
  relojes.clear();
  document.body.innerHTML = '';
  ex = await import('../../src/views/examen.js?reloj=' + (++n));
  ex.mountExamOverlay(document.body);
  overlay = document.querySelector('#examOverlay');
  body = document.querySelector('#examBody');
}
const abrir = (materiaId = 'tec') => ex.openExam({ materiaId });
const nuevo = async (conTiempo = true) => {
  if(ex) ex.closeExam();
  datos.clear();
  await recargar();
  abrir();
  if(conTiempo) click(body.querySelector('[data-timed="1"]'));
  click(body.querySelector('[data-n="10"]'));
};
const marca = () => { const t = body.querySelector('#examTimerN'); return t ? t.textContent : null; };
const abierto = () => overlay.classList.contains('open');
/* Los módulos de «recargas» anteriores siguen registrados en la pila de Esc, pero
   sus capas están cerradas. */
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

seccion('C1 · cerrar y reabrir: el reloj sigue desde donde estaba y llega a agotarse');
await nuevo();
pasan(12);
ok(marca() === '33s', 'C1 punto de partida');
ex.closeExam();
ok(!relojes.size, 'C1 cerrado no hay reloj');
pasan(20);
ok(marca() === '33s', 'C1 cerrado no corre');
abrir();
ok(marca() === '33s', 'C1 reabre con los mismos 33 s');
ok(relojes.size === 1, 'C1 reabre con el reloj en marcha');
pasan(5);
ok(marca() === '28s', 'C1 y descuenta: ' + marca());
pasan(28);
ok(/Tiempo agotado/.test(body.textContent) && !relojes.size, 'C1 se agota');

seccion('C2 · da igual cómo se cierre y cuántas veces');
for(const [nombre, cerrar] of Object.entries(caminos)){
  await nuevo();
  let queda = 45;
  for(let v = 0; v < 3; v++){
    pasan(4); queda -= 4;
    ok(marca() === queda + 's', 'C2 ' + nombre + ' vuelta ' + v + ': corre a su ritmo (' + marca() + ')');
    cerrar();
    ok(!abierto() && !relojes.size, 'C2 ' + nombre + ' vuelta ' + v + ': cerrado y sin reloj');
    pasan(7);
    abrir();
    ok(abierto() && relojes.size === 1, 'C2 ' + nombre + ' vuelta ' + v + ': abierto con un solo reloj (' + relojes.size + ')');
  }
  abrir();
  ok(relojes.size === 1, 'C2 ' + nombre + ': abrir estando abierto no pone otro reloj');
}

seccion('C3 · con la confirmación de «Nuevo examen» abierta');
await nuevo();
click(body.querySelector('.exam-opt'));
click(body.querySelector('#examNextBtn'));
pasan(9);
click(document.querySelector('#examNewBtn'));
ok(!!document.querySelector('.exam-confirm'), 'C3 confirmación abierta');
caminos.Esc();
ok(!abierto() && !relojes.size, 'C3 cerrado y sin reloj');
abrir();
ok(!document.querySelector('.exam-confirm') && marca() === '36s' && relojes.size === 1, 'C3 reabre sin confirmación, en 36 s y corriendo');

seccion('C4 · cambiar de materia, cerrando antes o sin cerrar');
for(const cerrando of [true, false]){
  const como = cerrando ? 'cerrando' : 'sin cerrar';
  await nuevo();
  pasan(10);
  if(cerrando) ex.closeExam();
  abrir('leg');
  ok(!relojes.size, 'C4 ' + como + ': la configuración de la otra materia no tiene reloj');
  pasan(15);
  ex.closeExam();
  abrir();
  ok(marca() === '35s' && relojes.size === 1, 'C4 ' + como + ': al volver, 35 s y un reloj: ' + marca());
  ex.closeExam(); abrir();
  pasan(5);
  ok(marca() === '30s' && relojes.size === 1, 'C4 ' + como + ': y otra vez: ' + marca());
}

seccion('C5 · contestada, agotada, terminado o sin temporizador: el reloj no arranca');
await nuevo();
click(body.querySelector('.exam-opt'));
ex.closeExam(); abrir();
ok(!relojes.size && !marca(), 'C5 contestada');
await nuevo();
pasan(45);
ex.closeExam(); abrir();
ok(!relojes.size && /Tiempo agotado/.test(body.textContent), 'C5 agotada');
for(let i = 0; i < 10; i++){
  const opt = body.querySelector('.exam-opt:not([disabled])');
  if(opt && !body.querySelector('#examNextBtn')) click(opt);
  click(body.querySelector('#examNextBtn'));
}
ok(!!body.querySelector('.exam-results'), 'C5 examen terminado');
ex.closeExam(); abrir();
ok(!relojes.size, 'C5 en el resultado');
click(body.querySelector('#examReviewBtn'));
ex.closeExam(); abrir();
ok(!relojes.size, 'C5 revisando un examen terminado');
await nuevo(false);
ex.closeExam(); abrir();
ok(!relojes.size && !marca(), 'C5 sin temporizador');

seccion('C6 · cerrar a mitad de un segundo no regala la fracción, tampoco recargando después');
await nuevo();
ahora += 700;
ex.closeExam();
ahora += 5000;
plazos.length = 0;
abrir();
ok(plazos[0] === 300, 'C6 al reabrir, el primer tic llega a los 300 ms: ' + plazos[0]);
ahora += 200;
ex.closeExam();
plazos.length = 0;
abrir();
ok(plazos[0] === 100, 'C6 dos cierres en el mismo segundo se acumulan: ' + plazos[0]);
ex.closeExam();
await recargar();
plazos.length = 0;
abrir();
ok(plazos[0] === 100, 'C6 cerrar y luego recargar conserva la fracción: ' + plazos[0]);

seccion('C7 · recargar + cerrar/reabrir');
await nuevo();
pasan(20);
await recargar();
abrir();
pasan(5);
ex.closeExam(); abrir();
ok(marca() === '20s' && relojes.size === 1, 'C7 tras recargar y reabrir quedan 20 s: ' + marca());
ex.closeExam();
await recargar();
abrir();
ok(marca() === '20s' && relojes.size === 1, 'C7 tras cerrar y recargar, los mismos 20 s: ' + marca());

seccion('C8 · la misma pregunta siguió corriendo en otra pestaña mientras aquí estaba cerrado');
await nuevo();
pasan(5);
ex.closeExam();
{
  const K = 'apuntes-examen:banco:tec';
  const d = JSON.parse(datos.get(K));
  d.s[0].r = 12; datos.set(K, JSON.stringify(d));
  abrir();
  ok(marca() === '12s' && relojes.size === 1, 'C8 reabre con lo que quedaba allí: ' + marca());
  pasan(2);
  ok(marca() === '10s' && JSON.parse(datos.get(K)).s[0].r === 10, 'C8 y no le devuelve el tiempo al guardar');
}

seccion('C9 · hoja oficial: salir de la ruta y volver, varias veces');
{
  ex.closeExam();
  datos.clear(); relojes.clear();
  const OFI = normalizarExamen({ id: 'ofi', titulo: 'ofi', minutos: 10,
    preguntas: Array.from({ length: 5 }, (_, i) => ({ pregunta: 'p' + (i + 1), respuestas: ['a', 'b', 'c', 'd'], correcta: 1 })) });
  const mod = await import('../../src/views/examen-hoja.js');
  const host = document.createElement('div');
  document.body.appendChild(host);
  let ctl = mod.mountExamenHoja(host, OFI);
  click(host.querySelector('#exh-q1 .exh-duda'));
  let queda = 600;
  for(let v = 0; v < 3; v++){
    pasan(20); queda -= 20;
    ctl.destroy();
    ok(!relojes.size, 'C9 vuelta ' + v + ': fuera de la ruta no hay reloj');
    pasan(30);
    ctl = mod.mountExamenHoja(host, OFI);
    const esperado = Math.floor(queda / 60) + ':' + String(queda % 60).padStart(2, '0');
    ok(host.querySelector('#exhCron').textContent === esperado && relojes.size === 1, 'C9 vuelta ' + v + ': sigue en ' + esperado + ' con un solo reloj');
  }
  pasan(queda);
  ok(host.querySelector('#exhCron').textContent === '¡tiempo!' && !relojes.size, 'C9 llega a agotarse');
}

seccion('C10 · hoja oficial: «Empezar de cero» con el tiempo agotado con la hoja abierta, o antes de abrirla');
for(const agotadoAlMontar of [false, true]){
  const como = agotadoAlMontar ? 'agotado al montar' : 'agotado con la hoja abierta';
  datos.clear(); relojes.clear();
  const OFI = normalizarExamen({ id: 'ofi-' + agotadoAlMontar, titulo: 'ofi', minutos: 1,
    preguntas: Array.from({ length: 2 }, (_, i) => ({ pregunta: 'p' + (i + 1), respuestas: ['a', 'b', 'c', 'd'], correcta: 1 })) });
  const mod = await import('../../src/views/examen-hoja.js');
  /* un nodo nuevo por montaje: linkedom no quita los oyentes al abortar la señal */
  let host = null;
  const montar = () => { if(host) host.remove(); host = document.createElement('div'); document.body.appendChild(host); return mod.mountExamenHoja(host, OFI); };
  const cron = () => host.querySelector('#exhCron').textContent;
  let ctl = montar();
  click(host.querySelector('#exh-q1 .exh-duda'));
  pasan(agotadoAlMontar ? 60 : 21);
  ctl.destroy();
  ctl = montar();
  if(!agotadoAlMontar) pasan(39);
  ok(cron() === '¡tiempo!' && !relojes.size, 'C10 ' + como + ': punto de partida');
  click(host.querySelector('#exhDeCero'));
  ahora += 900;
  host.querySelector('#exhConfirma').onclick({ target: host.querySelector('#exhConfirma [data-conf="si"]'), detail: 1 });
  ok(cron() === '1:00' && relojes.size === 1, 'C10 ' + como + ': vuelve a 1:00 con un reloj: ' + cron() + ', ' + relojes.size);
  pasan(15);
  ok(cron() === '0:45', 'C10 ' + como + ': y descuenta: ' + cron());
  pasan(45);
  ok(cron() === '¡tiempo!' && !relojes.size, 'C10 ' + como + ': y se vuelve a agotar');
  ctl.destroy(); host.remove();
}

seccion('C11 · hoja oficial: «Empezar de cero» confirmado después de corregir no toca nada');
{
  datos.clear(); relojes.clear();
  const OFI = normalizarExamen({ id: 'ofi-corr', titulo: 'ofi', minutos: 1,
    preguntas: Array.from({ length: 2 }, (_, i) => ({ pregunta: 'p' + (i + 1), respuestas: ['a', 'b', 'c', 'd'], correcta: 1 })) });
  const mod = await import('../../src/views/examen-hoja.js');
  /* un nodo nuevo por montaje: linkedom no quita los oyentes al abortar la señal */
  let host = null;
  const montar = () => { if(host) host.remove(); host = document.createElement('div'); document.body.appendChild(host); return mod.mountExamenHoja(host, OFI); };
  const marcar = (q) => { const r = host.querySelectorAll('#exh-q' + q + ' input')[1]; r.value = '1'; evento(r, 'change', {}); };
  let ctl = montar();
  marcar(1);
  ctl.destroy();
  ctl = montar();
  marcar(2);
  click(host.querySelector('#exhDeCero'));
  click(host.querySelector('#exhCorregir'));
  ok(!!ctl.resultado && !relojes.size, 'C11 corregido');
  ahora += 900;
  host.querySelector('#exhConfirma').onclick({ target: host.querySelector('#exhConfirma [data-conf="si"]'), detail: 1 });
  ok(!relojes.size && host.querySelectorAll('.exh-op.on').length === 2 && host.querySelector('#exhResp').textContent === '2', 'C11 ni reloj ni respuestas borradas');
  ctl.destroy(); host.remove();
}

console.log(fallos ? `\n${fallos} fallos, ${pasadas} comprobaciones correctas.` : `\nTodo en verde: ${pasadas} comprobaciones.`);
process.exit(fallos ? 1 : 0);
