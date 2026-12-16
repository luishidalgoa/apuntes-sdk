/* Pruebas de los exámenes a medias tras recargar la página (banco por temas y hoja
   de oficiales/simulacros). Se lanza con:  node scripts/pruebas/examen-recarga.test.mjs
   Sale con código 1 si algo falla.

   «Recargar» = volver a importar el módulo de la vista (su estado en memoria nace
   vacío) y montarla en un documento limpio, con el mismo localStorage. */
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
let modo = 'normal';   // 'normal' | 'lleno' | 'sin-almacen'
globalThis.localStorage = {
  get length(){ return datos.size; },
  key(i){ return [...datos.keys()][i]; },
  getItem(k){ if(modo === 'sin-almacen') throw new Error('SecurityError'); return datos.has(k) ? datos.get(k) : null; },
  setItem(k, v){ if(modo !== 'normal') throw new Error('QuotaExceededError'); datos.set(k, String(v)); },
  removeItem(k){ if(modo === 'sin-almacen') throw new Error('SecurityError'); datos.delete(k); }
};

/* Relojes a mano: `pasan(n)` hace correr n segundos. */
const relojes = new Map();
let idReloj = 0;
globalThis.setInterval = (fn) => { relojes.set(++idReloj, fn); return idReloj; };
globalThis.clearInterval = (id) => { relojes.delete(id); };
const pasan = (n) => { for(let i = 0; i < n; i++) for(const fn of [...relojes.values()]) fn(); };
let ahora = 1e12;
Date.now = () => (ahora += 1000);   // las confirmaciones ignoran clics en los primeros 700 ms

const { setConfig } = await import('../../src/config.js');
const { setRegistry } = await import('../../src/registry.js');
const { setExamenes, normalizarExamen } = await import('../../src/core/examen-oficial.js');
const { buildBackup, applyBackup } = await import('../../src/core/backup.js');

const banco = (materia, n) => Array.from({ length: n }, (_, i) => ({
  pregunta: materia + ' pregunta ' + i, apartado: 'Ap ' + materia,
  respuestas: ['buena ' + i, 'mala A ' + i, 'mala B ' + i, 'mala C ' + i], correcta: 'buena ' + i
}));
const tema = (id, materia) => ({ id, materia, k: 'Tema 1', titulo: id, apartados: ['Ap ' + materia],
  questions: banco(materia, 12), engine: { sections: {}, labelFor: k => k } });
const temas = () => [tema('t-tec', 'tec'), tema('t-leg', 'leg')];
setConfig({ materias: [{ id: 'tec', label: 'Técnica' }, { id: 'leg', label: 'Legislación' }] });
setRegistry(temas());

let fallos = 0, pasadas = 0;
const ok = (cond, msg) => { if(cond){ pasadas++; return; } fallos++; console.error('  FALLA: ' + msg); };
const seccion = (t) => console.log(t);
const click = (el) => {
  const e = new window.Event('click', { bubbles: true, cancelable: true });
  e.detail = 1;
  el.dispatchEvent(e);
};
const limpiar = () => { datos.clear(); relojes.clear(); modo = 'normal'; };
const claves = () => [...datos.keys()].filter(k => k.startsWith('apuntes-examen:')).sort();

/* ---------- banco por temas ---------- */
let n = 0, ex = null, body = null;
async function recargar(){
  relojes.clear();
  document.body.innerHTML = '';
  ex = await import('../../src/views/examen.js?recarga=' + (++n));
  ex.mountExamOverlay(document.body);
  body = document.querySelector('#examBody');
}
const abrir = (materiaId) => { ex.closeExam(); ex.openExam({ materiaId }); };
const enSetup = () => !!body.querySelector('.exam-setup');
const empezar = (cuantas = '10', conTiempo = false) => {
  if(conTiempo) click(body.querySelector('[data-timed="1"]'));
  click(body.querySelector('[data-n="' + cuantas + '"]'));
};
const contestar = (bien) => {
  const texto = body.querySelector('.exam-q').textContent;
  const i = texto.match(/(\d+)$/)[1];
  const btn = [...body.querySelectorAll('.exam-opt')].find(b => (b.textContent === 'buena ' + i) === bien);
  click(btn);
};
const siguiente = () => click(body.querySelector('#examNextBtn'));
const foto = () => ({
  progreso: body.querySelector('.exam-progress').textContent,
  pregunta: body.querySelector('.exam-q').textContent,
  opciones: [...body.querySelectorAll('.exam-opt')].map(b => b.textContent + '|' + b.getAttribute('class')).join('\n'),
  contestada: !!body.querySelector('#examNextBtn')
});
const recorrido = () => {   // todas las preguntas vistas, de la 1 a la actual, y vuelta
  const out = [];
  while(body.querySelector('#examPrevBtn')) click(body.querySelector('#examPrevBtn'));
  for(;;){
    out.push(foto());
    if(!body.querySelector('#examNextBtn') || /Pregunta 4 de/.test(out[out.length - 1].progreso)) break;
    siguiente();
  }
  return out;
};

seccion('R1 · banco: contestar, recargar, mismas preguntas, orden, opciones, respuestas y marcador');
limpiar();
await recargar();
abrir(null);
empezar('10');
contestar(true); siguiente();
contestar(false); siguiente();
contestar(true); siguiente();
{
  const antes = recorrido();
  ok(antes.length === 4 && /Aciertos: 2/.test(antes[3].progreso) && !antes[3].contestada, 'R1 punto de partida');
  await recargar();
  abrir(null);
  ok(!enSetup(), 'R1 tras recargar se retoma el examen, no la configuración');
  if(!enSetup()){
    ok(JSON.stringify(foto()) === JSON.stringify(antes[3]), 'R1 misma pregunta actual, opciones en el mismo orden y marcador');
    ok(JSON.stringify(recorrido()) === JSON.stringify(antes), 'R1 las ya contestadas se revisan igual que antes');
  }
}

seccion('R2 · banco: cerrar y volver a abrir la pestaña dos veces; la opción recién barajada no se rebaraja');
{
  const a = !enSetup() && foto();
  await recargar(); await recargar();
  abrir(null);
  ok(a && !enSetup() && JSON.stringify(foto()) === JSON.stringify(a), 'R2 estable tras dos recargas');
}

seccion('R3 · banco: contestar + recargar + terminar = contestar + terminar');
{
  const hasta = async (conRecarga) => {
    limpiar();
    await recargar();
    abrir(null);
    const azar = Math.random;
    let s = 7;
    Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;
    empezar('10');
    for(let i = 0; i < 10; i++){
      contestar(i % 3 !== 0);
      if(conRecarga && i === 4){ await recargar(); abrir(null); }
      if(enSetup()) break;
      siguiente();
    }
    Math.random = azar;
    const r = body.querySelector('.exam-results');
    return r ? { nota: r.querySelector('.exam-score').textContent, fallos: r.querySelectorAll('.exam-wrong-list li').length } : null;
  };
  const sin = await hasta(false);
  const con = await hasta(true);
  ok(sin && sin.nota === '6 / 10 correctas' && sin.fallos === 4, 'R3 referencia sin recargar');
  ok(con && con.nota === sin.nota && con.fallos === sin.fallos, 'R3 con recarga a mitad: mismo resultado y mismos fallos');
}

seccion('R4 · banco: terminado no reaparece');
ok(!claves().length, 'R4 al ver el resultado no queda nada guardado');
click(body.querySelector('#examReviewBtn'));
ok(!claves().length, 'R4 revisar un examen terminado no lo vuelve a guardar');
await recargar();
abrir(null);
ok(enSetup(), 'R4 tras recargar, configuración');

seccion('R5 · banco: «Nuevo examen» descarta solo si se confirma');
limpiar();
await recargar();
abrir(null);
empezar('10');
contestar(true);
click(document.querySelector('#examNewBtn'));
click(document.querySelector('[data-conf="seguir"]'));
await recargar();
abrir(null);
ok(!enSetup() && /Aciertos: 1/.test(body.textContent), 'R5 «Seguir con este»: sigue tras recargar');
if(!enSetup()){
  click(document.querySelector('#examNewBtn'));
  click(document.querySelector('[data-conf="tirar"]'));
}
ok(enSetup() && !claves().length, 'R5 «Empezar otro» borra lo guardado');
await recargar();
abrir(null);
ok(enSetup(), 'R5 descartado no reaparece');
empezar('10');
click(document.querySelector('#examNewBtn'));
await recargar();
abrir(null);
ok(enSetup(), 'R5 «Nuevo examen» sin nada contestado tampoco reaparece');

seccion('R6 · banco: varios ámbitos a medias no se pisan');
limpiar();
await recargar();
abrir('tec'); empezar('10'); contestar(true); siguiente();
abrir('leg'); empezar('10'); contestar(false);
abrir(null); empezar('20'); contestar(true); siguiente(); contestar(true); siguiente();
ok(claves().length === 3, 'R6 una clave por ámbito');
await recargar();
abrir('leg');
ok(!enSetup() && foto().contestada && /leg pregunta/.test(foto().pregunta) && /1 de 10.*Aciertos: 0/.test(foto().progreso), 'R6 legislación');
abrir('tec');
ok(!enSetup() && /tec pregunta/.test(foto().pregunta) && /2 de 10.*Aciertos: 1/.test(foto().progreso), 'R6 técnica');
abrir(null);
ok(!enSetup() && /3 de 20.*Aciertos: 2/.test(foto().progreso), 'R6 global');

seccion('R7 · banco: el temporizador ni se resetea ni regala tiempo');
limpiar();
await recargar();
abrir(null);
empezar('10', true);
pasan(31);
ok(body.querySelector('#examTimerN').textContent === '14s', 'R7 punto de partida');
await recargar();
abrir(null);
{
  const t = body.querySelector('#examTimerN');
  ok(t && t.textContent === '14s', 'R7 tras recargar quedan los mismos 14 s: ' + (t && t.textContent));
  pasan(14);
  ok(/Tiempo agotado/.test(body.textContent), 'R7 se agota a su hora');
  await recargar();
  abrir(null);
  ok(/Tiempo agotado/.test(body.textContent) && !body.querySelector('#examTimerN'), 'R7 agotada sigue agotada tras recargar');
  if(body.querySelector('#examNextBtn')){
    siguiente();
    ok(body.querySelector('#examTimerN').textContent === '45s', 'R7 la siguiente empieza con 45 s');
  }
}

seccion('R8 · banco: guardado corrupto, de otra versión o con preguntas cambiadas');
{
  const K = 'apuntes-examen:banco:';
  limpiar();
  await recargar();
  abrir(null);
  empezar('10'); contestar(true);
  const bueno = JSON.parse(datos.get(K) || '{}');
  ok(bueno.v === 1, 'R8 hay un guardado del que partir');
  const casos = {
    'no es JSON': '{{{', 'null': 'null', 'otra versión': JSON.stringify({ ...bueno, v: 99 }),
    'índice fuera': JSON.stringify({ ...bueno, i: 500 }), 'sin preguntas': JSON.stringify({ ...bueno, q: [] }),
    'pregunta que no existe': JSON.stringify({ ...bueno, q: ['nada', ...(bueno.q || []).slice(1)] }),
    'orden de opciones roto': JSON.stringify({ ...bueno, s: [{ p: [0, 0, 1, 2], u: 0 }] }),
    'respuesta fuera de rango': JSON.stringify({ ...bueno, s: [{ p: [0, 1, 2, 3], u: 9 }] })
  };
  for(const [nombre, crudo] of Object.entries(casos)){
    datos.set(K, crudo);
    await recargar();
    let error = null;
    try { abrir(null); } catch(e){ error = e; }
    ok(!error && enSetup() && !claves().length, 'R8 ' + nombre + ': configuración, sin error y sin resto' + (error ? ' (' + error.message + ')' : ''));
  }
  datos.set(K, JSON.stringify(bueno));
  const cambiados = temas();
  cambiados.forEach(t => t.questions.forEach(q => { q.pregunta += ' (redactada de nuevo)'; }));
  setRegistry(cambiados);
  await recargar();
  abrir(null);
  ok(enSetup() && !claves().length, 'R8 las preguntas han cambiado en el banco: se empieza de cero');
  setRegistry(temas());
}

seccion('R9 · banco: almacén lleno o no disponible');
limpiar();
await recargar();
abrir(null);
empezar('10'); contestar(true);
ok(claves().length === 1, 'R9 punto de partida');
modo = 'lleno';
siguiente(); contestar(true);
ok(/Aciertos: 2/.test(body.textContent), 'R9 lleno: el examen sigue funcionando');
ok(!claves().length, 'R9 lleno: no se deja un estado más viejo que el real');
modo = 'sin-almacen';
await recargar();
{
  let error = null;
  try {
    abrir(null); empezar('10');
    for(let i = 0; i < 10; i++){ contestar(true); siguiente(); }
  } catch(e){ error = e; }
  ok(!error && /10 \/ 10 correctas/.test(body.textContent), 'R9 sin localStorage: examen entero sin errores' + (error ? ' (' + error.message + ')' : ''));
}

/* ---------- hoja: oficiales y simulacros ---------- */
const crudoDe = (id, extra = {}) => ({ id, titulo: id, ...extra,
  preguntas: Array.from({ length: 5 }, (_, i) => ({ pregunta: id + ' p' + (i + 1), respuestas: ['a', 'b', 'c', 'd'], correcta: 1 })) });
const OFI = normalizarExamen(crudoDe('ofi', { minutos: 10 }));
const SIM = normalizarExamen(crudoDe('sim', { tipo: 'simulacro' }));
setExamenes([]);
let hoja = null, ctl = null, corregidos = 0, mod = null;
async function recargarHoja(examen){
  relojes.clear();   // la página se va sin llegar a llamar a destroy()
  document.body.innerHTML = '<div id="h"></div>';
  mod = await import('../../src/views/examen-hoja.js?recarga=' + (++n));
  montarHoja(examen);
}
function montarHoja(examen){
  hoja = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(hoja);
  ctl = mod.mountExamenHoja(hoja, examen, { onCorregido: () => { corregidos++; } });
}
const marcar = (q, i) => {
  const r = hoja.querySelectorAll('#exh-q' + q + ' input')[i];
  r.setAttribute('checked', '');
  if(r.value !== String(i)) Object.defineProperty(r, 'value', { value: String(i) });
  r.dispatchEvent(new window.Event('change', { bubbles: true }));
};
const marcadasDe = () => [...hoja.querySelectorAll('.exh-op.on')].map(l => l.closest('.exh-q').dataset.n + ':' + [...l.parentNode.querySelectorAll('.exh-op')].indexOf(l)).join(',');
const cron = () => hoja.querySelector('#exhCron').textContent;

seccion('R10 · hoja: marcadas, dudosas, contador y reloj tras recargar');
limpiar();
await recargarHoja(OFI);
marcar(1, 1); marcar(3, 2);
click(hoja.querySelector('#exh-q4 .exh-duda'));
pasan(125);
ok(cron() === '7:55', 'R10 punto de partida');
await recargarHoja(OFI);
ok(marcadasDe() === '1:1,3:2', 'R10 lo contestado sigue: ' + marcadasDe());
ok(hoja.querySelector('#exhResp').textContent === '2', 'R10 contador');
ok(hoja.querySelector('#exh-q4').classList.contains('dudosa'), 'R10 la dudosa sigue');
ok(cron() === '7:55', 'R10 la cuenta atrás ni se resetea ni regala: ' + cron());
ok(hoja.querySelector('.exh-retomado'), 'R10 aviso de retomado');

seccion('R11 · hoja: sin nada marcado, recargar tampoco resetea el reloj');
limpiar();
await recargarHoja(OFI);
pasan(60);
await recargarHoja(OFI);
ok(cron() === '9:00', 'R11 ' + cron());
ok(!hoja.querySelector('.exh-retomado'), 'R11 sin nada marcado no sale el aviso de retomado');
ctl.destroy();
ok(!claves().length, 'R11 salir de la ruta sin haber marcado nada no deja nada (como hasta ahora)');

seccion('R12 · hoja: tiempo agotado sigue agotado');
limpiar();
await recargarHoja(OFI);
marcar(1, 1);
pasan(600);
await recargarHoja(OFI);
ok(cron() === '¡tiempo!', 'R12 ' + cron());
pasan(5);
await recargarHoja(OFI);
ok(JSON.parse(datos.get('apuntes-examen:hoja:ofi') || '{}').seg === 600, 'R12 recargar no suma tiempo empleado');

seccion('R13 · hoja: oficial y simulacro a medias no se pisan');
limpiar();
await recargarHoja(OFI);
marcar(1, 0); pasan(1);
ctl.destroy();
montarHoja(SIM);
marcar(2, 3); pasan(1);
ok(claves().join() === 'apuntes-examen:hoja:ofi,apuntes-examen:hoja:sim', 'R13 una clave por examen');
await recargarHoja(SIM);
ok(marcadasDe() === '2:3', 'R13 simulacro');
await recargarHoja(OFI);
ok(marcadasDe() === '1:0', 'R13 oficial');

seccion('R14 · hoja: contestar + recargar + corregir = contestar + corregir');
{
  const hacer = async (conRecarga) => {
    limpiar(); corregidos = 0;
    await recargarHoja(SIM);
    marcar(1, 1); marcar(2, 1); marcar(3, 0);
    if(conRecarga) await recargarHoja(SIM);
    marcar(4, 1); marcar(5, 3);
    click(hoja.querySelector('#exhCorregir'));
    const r = ctl.resultado;
    return r && { ok: r.ok, mal: r.mal, blanco: r.blanco, nota: r.nota, avisos: corregidos };
  };
  const sin = await hacer(false), con = await hacer(true);
  ok(sin && sin.ok === 3 && sin.mal === 2 && sin.avisos === 1, 'R14 referencia sin recargar');
  ok(JSON.stringify(con) === JSON.stringify(sin), 'R14 mismo resultado y un solo onCorregido');
}

seccion('R15 · hoja: corregido no reaparece');
ok(!claves().length, 'R15 al corregir no queda nada guardado');
pasan(3);
ok(!claves().length, 'R15 ni lo vuelve a escribir nada después');
corregidos = 0;
await recargarHoja(SIM);
ok(!marcadasDe() && !ctl.resultado && !corregidos && !hoja.querySelector('.exh-retomado'), 'R15 tras recargar, hoja en blanco');

seccion('R16 · hoja: «Empezar de cero»');
limpiar();
await recargarHoja(OFI);
marcar(1, 1); pasan(30);
await recargarHoja(OFI);
if(hoja.querySelector('#exhDeCero')){
  click(hoja.querySelector('#exhDeCero'));
  const si = hoja.querySelector('[data-conf="si"]');
  /* la confirmación usa onclick en la caja */
  hoja.querySelector('#exhConfirma').onclick({ target: si, detail: 1 });
  ok(!claves().length, 'R16 borra lo guardado');
  await recargarHoja(OFI);
  ok(!marcadasDe() && cron() === '10:00', 'R16 tras recargar, en blanco y con el reloj entero');
} else ok(false, 'R16 no se retomó, no hay «Empezar de cero»');

seccion('R17 · hoja: guardado corrupto, de otra versión o de otro cuadernillo');
{
  const K = 'apuntes-examen:hoja:ofi';
  limpiar();
  await recargarHoja(OFI);
  marcar(1, 1); pasan(2);
  const bueno = JSON.parse(datos.get(K) || '{}');
  ok(bueno.v === 1, 'R17 hay un guardado del que partir');
  const casos = {
    'no es JSON': 'xx', 'otra versión': JSON.stringify({ ...bueno, v: 0 }),
    'pregunta que no existe': JSON.stringify({ ...bueno, m: { 99: 1 } }),
    'opción que no existe': JSON.stringify({ ...bueno, m: { 1: 7 } }),
    'reloj roto': JSON.stringify({ ...bueno, seg: 'mucho' }),
    'otro cuadernillo': JSON.stringify({ ...bueno, h: 'otro' })
  };
  for(const [nombre, crudo] of Object.entries(casos)){
    datos.set(K, crudo);
    let error = null;
    try { await recargarHoja(OFI); } catch(e){ error = e; }
    ok(!error && !marcadasDe() && cron() === '10:00' && !claves().length, 'R17 ' + nombre + (error ? ' (' + error.message + ')' : ''));
  }
  /* Publicar o corregir la plantilla no tira lo marcado. */
  datos.set(K, JSON.stringify(bueno));
  await recargarHoja({ ...OFI, preguntas: OFI.preguntas.map(q => ({ ...q, correcta: 2 })) });
  ok(marcadasDe() === '1:1', 'R17 cambiar la plantilla conserva lo marcado');
}

seccion('R18 · hoja: almacén lleno o no disponible');
limpiar();
await recargarHoja(SIM);
marcar(1, 1);
modo = 'lleno';
marcar(2, 2);
ok(!claves().length && marcadasDe() === '1:1,2:2', 'R18 lleno: sigue funcionando y no deja un estado viejo');
modo = 'sin-almacen';
{
  let error = null;
  try { await recargarHoja(SIM); marcar(1, 1); pasan(3); ctl.destroy(); } catch(e){ error = e; }
  ok(!error, 'R18 sin localStorage: sin errores' + (error ? ' (' + error.message + ')' : ''));
}

seccion('R19 · los exámenes a medias no entran en la copia de seguridad');
limpiar();
datos.set('tai-notes', '{"x":1}');
datos.set('apuntes-examen:hoja:ofi', '{"v":1}');
{
  const copia = buildBackup('t');
  ok(copia.data['tai-notes'] && !('apuntes-examen:hoja:ofi' in copia.data), 'R19 exportar los deja fuera');
  limpiar();
  applyBackup({ data: { 'tai-notes': '{}', 'apuntes-examen:banco:': '{"v":1}' } });
  ok(datos.has('tai-notes') && !claves().length, 'R19 importar tampoco los mete');
}

seccion('R20 · otra pestaña con el mismo examen abierto: su reloj no resucita ni pisa nada');
{
  limpiar();
  await recargarHoja(SIM);
  marcar(1, 1); pasan(3);
  const K = 'apuntes-examen:hoja:sim';
  datos.delete(K);   // la otra pestaña lo ha corregido
  pasan(3);
  ok(!datos.has(K), 'R20 hoja: el reloj no resucita un examen corregido en otra pestaña');
  limpiar();
  await recargarHoja(SIM);
  marcar(1, 1); pasan(3);
  const ajeno = JSON.stringify({ ...JSON.parse(datos.get(K) || '{}'), m: { 1: 1, 2: 2 } });
  datos.set(K, ajeno);   // la otra pestaña ha contestado otra
  pasan(3);
  ok(datos.get(K) === ajeno, 'R20 hoja: el reloj no pisa lo contestado en otra pestaña');
  marcar(3, 0);
  ok(JSON.parse(datos.get(K)).m[3] === 0, 'R20 hoja: contestar aquí sí se guarda');
  limpiar();
  await recargar();
  abrir(null);
  empezar('10', true); pasan(3);
  datos.delete('apuntes-examen:banco:');
  pasan(3);
  ok(!claves().length, 'R20 banco: el reloj no resucita un examen terminado en otra pestaña');
}

console.log(fallos ? `\n${fallos} fallos, ${pasadas} comprobaciones correctas.` : `\nTodo en verde: ${pasadas} comprobaciones.`);
process.exit(fallos ? 1 : 0);
