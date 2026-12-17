/* Pruebas de la vista de materia «Estantería» (appConfig.estanteria).
   Se lanza con:  node scripts/pruebas/estanteria.test.mjs
   Sale con código 1 si algo falla.
   Con --snapshot regenera scripts/pruebas/instantanea-materia-v0.16.0.json: SOLO
   debe hacerse con el código de la v0.16.0 (la referencia de E1). */
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RUTA_SNAP = join(AQUI, 'instantanea-materia-v0.16.0.json');

const { parseHTML } = await import('linkedom');
const { window, document } = parseHTML('<!doctype html><html><body></body></html>');
globalThis.window = window;
globalThis.document = document;
globalThis.Node = window.Node;
globalThis.NodeFilter = window.NodeFilter;
globalThis.HTMLElement = window.HTMLElement;
globalThis.CSS = { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
/* Con «menos movimiento»: las tarjetas de siempre no arrancan animaciones. */
globalThis.matchMedia = window.matchMedia = () => ({ matches: true, addEventListener(){}, removeEventListener(){}, addListener(){}, removeListener(){} });
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
globalThis.location = { hash: '' };
window.HTMLElement.prototype.scrollIntoView = function(){ window.__scroll = this; };
globalThis.localStorage = {
  _d: new Map(),
  getItem(k){ return this._d.has(k) ? this._d.get(k) : null; },
  setItem(k, v){ this._d.set(k, String(v)); },
  removeItem(k){ this._d.delete(k); }
};

const { setConfig } = await import('../../src/config.js');
const { setRegistry } = await import('../../src/registry.js');
const { materiaView, temarioView } = await import('../../src/views/temario.js');

const tema = (id, extra) => ({
  id, numeral: 'I', k: 'Tema 1 · ' + id, titulo: 'Título de ' + id, descripcion: 'Descripción de ' + id,
  accent: '#2c6e7a', materia: 'tec',
  engine: { sections: {}, labelFor: k => k },
  renderContent(el){
    el.innerHTML = '<div class="card" data-mark-id="m"><div class="card-head"><span class="sig"><span class="sig-pref">SQ</span>2.4</span>'
      + '<span class="name">P</span></div><div id="art-' + id + '-x">texto</div></div>';
  },
  ...extra
});
const TEMAS = [
  tema('a', { bloque: 'Bloque 2', numeral: 'I' }),
  tema('b', { bloque: 'Bloque 2', numeral: 'II', portada: '<svg viewBox="0 0 120 100" data-de="tema"><path d="M0 0h10"/></svg>' }),
  tema('c', { bloque: 'Bloque 3', numeral: 'III' }),
  tema('d', { materia: 'leg', numeral: 'IV' }),
  tema('e', { materia: 'leg', numeral: 'V' })
];
const BASE = {
  title: 'Oposiciones', anchorPrefix: 'art-',
  materias: [{ id: 'tec', label: 'Técnica', descripcion: 'La parte técnica.' }, { id: 'leg', label: 'Legislación', descripcion: 'Leyes.' }]
};
setRegistry(TEMAS);
setConfig(BASE);

const montar = (vista, route) => {
  const root = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(root);
  const limpia = vista.mount(root, route);
  return { root, limpia };
};
const materia = (id) => montar(materiaView, { name: 'materia', materiaId: id });
const bookmarks = (m) => localStorage.setItem('tai-bookmarks', JSON.stringify(m));
/* El atajo del buscador depende del teclado de quien lo mira: en la instantánea, siempre el mismo. */
const sinAtajo = (h) => h.replace(/(?:Ctrl|⌘)(?:\u00a0|&nbsp;|&#160;)K/g, '⌘K');
const foto = () => {
  const s = {};
  s['materia:tec'] = sinAtajo(materia('tec').root.innerHTML);
  s['materia:leg'] = sinAtajo(materia('leg').root.innerHTML);
  s['portada'] = sinAtajo(montar(temarioView, { name: 'hub' }).root.innerHTML);
  return s;
};

if(process.argv.includes('--snapshot')){
  writeFileSync(RUTA_SNAP, JSON.stringify(foto(), null, 2) + '\n', 'utf8');
  console.log('Instantánea escrita.');
  process.exit(0);
}

let fallos = 0, pasadas = 0;
const ok = (cond, msg) => { if(cond){ pasadas++; return; } fallos++; console.error('  FALLA: ' + msg); };
const seccion = (t) => console.log(t);
const esperar = (ms = 30) => new Promise(r => setTimeout(r, ms));
const click = (el) => el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
const SNAP = JSON.parse(readFileSync(RUTA_SNAP, 'utf8'));

seccion('E1 · sin la opción, HTML idéntico al de la v0.16.0');
{
  const f = foto();
  for(const k of Object.keys(SNAP)) ok(f[k] === SNAP[k], `E1 ${k}: HTML distinto del de la v0.16.0`);
}

const PORTADAS = { a: '<svg viewBox="0 0 120 100" data-de="mapa"><circle cx="5" cy="5" r="2"/></svg>', b: '<svg viewBox="0 0 120 100" data-de="mapa-b"></svg>' };
setConfig({ ...BASE, estanteria: { portadas: PORTADAS } });

seccion('E2 · con la opción: la portada #/ no cambia');
ok(sinAtajo(montar(temarioView, { name: 'hub' }).root.innerHTML) === SNAP.portada, 'E2 la portada #/ ha cambiado');

seccion('E3 · estructura: barra, baldas por bloque y librillos');
{
  localStorage._d.clear();
  const { root, limpia } = materia('tec');
  ok(root.querySelector('.es-pag .es-lado') && !root.querySelector('.tema-card'), 'E3 no se pinta la estantería');
  ok(root.querySelector('.es-volver').getAttribute('href') === '#/', 'E3 volver a Materias');
  ok(root.querySelector('.es-materia h1').textContent === 'Técnica' && root.querySelector('.es-materia p').textContent === 'La parte técnica.', 'E3 nombre y descripción de la materia');
  ok(root.querySelector('#hubSearchBtn') && root.querySelector('#hubPlanBtn'), 'E3 buscador y plan de estudio');
  ok(root.querySelector('[data-exam]').getAttribute('data-materia') === 'tec', 'E3 exámenes acotados a la materia');
  const bloques = [...root.querySelectorAll('.es-bloque header h2')].map(x => x.textContent).join('|');
  ok(bloques === 'Bloque 2|Bloque 3', 'E3 baldas por bloque: ' + bloques);
  ok([...root.querySelectorAll('.es-enlace')].map(x => x.getAttribute('href')).join('|') === '#/tema/a|#/tema/b|#/tema/c', 'E3 un enlace real por tema de la materia');
  ok(root.querySelector('[data-tema="a"] .es-num').textContent === 'Tema I', 'E3 «Tema N»');
  ok(root.querySelector('[data-tema="a"]').getAttribute('style').includes('--es-c:#2c6e7a'), 'E3 el color es t.accent');
  ok(root.querySelector('[data-tema="a"] .es-contra').textContent.includes('Descripción de a'), 'E3 la descripción está en la contra');
  ok(root.querySelector('[data-tema="a"] .es-info'), 'E3 botón para leer la descripción en táctil');
  ok(!root.querySelector('a[href^="#"]:not([href^="#/"]):not([data-exam])'), 'E3 ningún href="#ancla" (el router es por hash)');
  ok(!root.querySelector('.es-seguir') && !root.querySelector('.es-cinta') && !root.querySelector('.es-libro--aqui'), 'E3 sin marcapáginas no hay seguir, ni cinta, ni «Estás aquí»');
  const botones = root.querySelectorAll('.es-indice button');
  ok(botones.length === 2, 'E3 índice con un botón por bloque');
  window.__scroll = null;
  click(botones[1]);
  ok(window.__scroll === root.querySelectorAll('.es-bloque')[1], 'E3 el índice hace scroll a su bloque');
  limpia && limpia();
}

seccion('E4 · portada: t.portada, mapa y respaldo');
{
  const { root } = materia('tec');
  ok(root.querySelector('[data-tema="a"] .es-dib svg[data-de="mapa"]'), 'E4 del mapa');
  ok(root.querySelector('[data-tema="b"] .es-dib svg[data-de="tema"]') && !root.querySelector('[data-de="mapa-b"]'), 'E4 t.portada manda sobre el mapa');
  const c = root.querySelector('[data-tema="c"] .es-dib');
  ok(c && c.classList.contains('es-dib--num') && c.textContent === 'III' && !c.querySelector('svg'), 'E4 sin portada, el numeral');
}

seccion('E5 · materia sin bloques: una balda sin cabecera ni índice');
{
  const { root } = materia('leg');
  ok(root.querySelectorAll('.es-bloque').length === 1 && !root.querySelector('.es-bloque header'), 'E5 una sola balda sin cabecera');
  ok(!root.querySelector('.es-indice'), 'E5 sin índice de bloques');
}

seccion('E6 · marcapáginas: seguir, cinta y «Estás aquí», solo de esta materia');
{
  bookmarks({ a: { anchor: 'art-a-x', ts: Date.now() - 2 * 864e5 }, c: { anchor: 'art-c-x', ts: Date.now() - 9 * 864e5 }, d: { anchor: 'art-d-x', ts: Date.now() } });
  const { root } = materia('tec');
  await esperar();
  const s = root.querySelector('.es-seguir');
  ok(s && s.querySelector('.es-seguir-btn').getAttribute('href') === '#/tema/a/art-a-x', 'E6 seguir lleva al más reciente de la materia (no al de otra)');
  ok(s && s.querySelector('.es-donde').textContent === 'Bloque 2, Tema I. Te quedaste en el punto 2.4, hace 2 días.', 'E6 texto: ' + (s && s.querySelector('.es-donde').textContent));
  ok(root.querySelectorAll('.es-cinta').length === 2 && root.querySelector('[data-tema="a"] .es-cinta').textContent === '2.4', 'E6 cinta con el punto en cada librillo con marcapáginas');
  ok(root.querySelectorAll('.es-libro--aqui').length === 1 && root.querySelector('.es-libro--aqui').getAttribute('data-tema') === 'a', 'E6 «Estás aquí» solo en el más reciente');
  ok(root.querySelector('[data-tema="a"] .es-aqui').textContent === 'Estás aquí', 'E6 el rótulo');
  ok(root.querySelector('[data-tema="a"] .es-enlace').getAttribute('aria-label').includes('Estás aquí'), 'E6 el rótulo llega al lector de pantalla');
  click(root.querySelector('.es-descartar'));
  await esperar();
  const guardados = JSON.parse(localStorage.getItem('tai-bookmarks'));
  ok(!('a' in guardados) && 'c' in guardados && 'd' in guardados, 'E6 descartar quita solo ese marcapáginas');
  ok(root.querySelector('.es-libro--aqui').getAttribute('data-tema') === 'c', 'E6 tras descartar, «Estás aquí» pasa al siguiente');
  localStorage._d.clear();
}

seccion('E6b \u00b7 marcapaginas cuyo ancla ya no existe: nada de identificadores internos');
{
  bookmarks({ a: { anchor: 'art-no-existe', ts: Date.now() - 5 * 864e5 } });
  const { root, limpia } = materia('tec');
  await esperar();
  const txt = root.querySelector('.es-donde').textContent;
  ok(txt === 'Bloque 2, Tema I. Lo dejaste hace 5 d\u00edas.', 'E6b texto: ' + txt);
  ok(!root.querySelector('.es-cinta').textContent, 'E6b la cinta se queda sin numero');
  limpia();
  localStorage._d.clear();
}

seccion('E6c \u00b7 descartar no pierde el foco');
{
  let foco = null;
  const antes = window.HTMLElement.prototype.focus;
  window.HTMLElement.prototype.focus = function(){ foco = this; };
  bookmarks({ a: { anchor: 'art-a-x', ts: Date.now() - 2 * 864e5 }, c: { anchor: 'art-c-x', ts: Date.now() - 9 * 864e5 } });
  const { root, limpia } = materia('tec');
  await esperar();
  click(root.querySelector('.es-descartar'));
  ok(foco && foco.isConnected && foco === root.querySelector('.es-seguir .es-seguir-btn') && foco.getAttribute('href') === '#/tema/c/art-c-x', 'E6c con otro marcapaginas, el foco va a su \u00abSeguir leyendo\u00bb');
  foco = null;
  click(root.querySelector('.es-descartar'));
  ok(foco && foco === root.querySelector('#hubSearchBtn'), 'E6c sin mas marcapaginas, el foco va al buscador');
  await esperar();
  limpia();
  window.HTMLElement.prototype.focus = antes;
  localStorage._d.clear();
}

seccion('E7 · la hoja con la descripción (táctil)');
{
  const { root, limpia } = materia('tec');
  const hoja = root.querySelector('.es-hoja');
  ok(hoja.hidden, 'E7 cerrada de inicio');
  click(root.querySelector('[data-tema="c"] .es-info'));
  ok(!hoja.hidden && hoja.textContent.includes('Descripción de c') && hoja.querySelector('a').getAttribute('href') === '#/tema/c', 'E7 el botón la abre con su tema');
  click(hoja.querySelector('.es-hoja-x'));
  ok(hoja.hidden, 'E7 se cierra');
  ok(typeof limpia === 'function', 'E7 la vista devuelve su limpieza');
  limpia();
}

seccion('E8 · hoja de estilos');
{
  const idx = readFileSync(join(AQUI, '../../styles/index.css'), 'utf8');
  ok(idx.includes("@import './estanteria.css'"), 'E8 index.css debe importar estanteria.css');
  const css = readFileSync(join(AQUI, '../../styles/estanteria.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(/prefers-reduced-motion/.test(css) && /:focus-visible/.test(css), 'E8 foco visible y movimiento reducido');
  ok(!/border-radius:\s*999px/.test(css), 'E8 nada con forma de píldora');
  ok(!/https?:\/\//.test(css), 'E8 nada externo');
  const contra = (css.match(/^\.es-contra\{([^}]*)\}/m) || [])[1] || '';
  ok(/(^|;)height:100%/.test(contra) && /overflow:hidden/.test(contra) && !/min-height/.test(contra), 'E8 la contra no puede salirse del librillo');
  ok(/\.es-contra span\{[^}]*line-clamp/.test(css), 'E8 la descripcion de la contra se recorta por lineas');
}

seccion('E9 · verify avisa de los temas sin portada');
{
  const dir = mkdtempSync(join(tmpdir(), 'apuntes-estanteria-'));
  mkdirSync(join(dir, 'src', 'portadas'), { recursive: true });
  const t = (id, extra = '') => `{ id:'${id}', titulo:'T', k:'T', descripcion:'d', materia:'m', ${extra} engine:{ sections:{}, source:{}, labelFor:k=>k, keySplit:'first' }, renderContent(){} }`;
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  writeFileSync(join(dir, 'src', 'registry.js'), `export const TEMAS = [${t('confichero')}, ${t('conpropia', `portada:'<svg></svg>',`)}, ${t('sinnada')}];\n`);
  writeFileSync(join(dir, 'src', 'portadas', 'confichero.svg'), '<svg viewBox="0 0 120 100"></svg>');
  const corre = (main) => {
    writeFileSync(join(dir, 'src', 'main.js'), main);
    const r = spawnSync(process.execPath, [join(AQUI, '../verify.mjs'), join(dir, 'src', 'registry.js')], { cwd: dir, encoding: 'utf8' });
    return r.stdout + r.stderr;
  };
  const con = corre('createApp({ estanteria: { portadas } }, TEMAS);\n');
  ok(/\[sin-portada\]/.test(con) && con.includes('src/portadas/sinnada.svg'), 'E9 debe avisar del tema sin portada y decir dónde ponerla:\n' + con);
  ok(!con.includes('portadas/confichero.svg') && !con.includes('portadas/conpropia.svg'), 'E9 no debe avisar de los que la tienen');
  ok(!/\[sin-portada\]/.test(corre('createApp({ title: "x" }, TEMAS);\n')), 'E9 sin la opción no avisa');
  ok(!/\[sin-portada\]/.test(corre('// estanteria: { portadas: {} }\n/* estanteria: {} */\ncreateApp({}, TEMAS);\n')), 'E9 la opción en un comentario no cuenta');
  /* El main.js que manda la guia: el glob lleva un «/*» dentro de una cadena. */
  const guia = readFileSync(join(AQUI, '../../docs/SKILL-crear-tema.md'), 'utf8').split('### 9.5 ')[1].match(/```js\r?\n([\s\S]*?)```/)[1].replace('/* \u2026 */', '');
  ok(guia.includes('/*.svg'), 'E9 el ejemplo de la guia deberia llevar el glob');
  ok(/\[sin-portada\]/.test(corre(guia + '\n/* Materias */\n')), 'E9 debe avisar con el main.js de la guia (glob antes de createApp)');
  ok(/\[sin-portada\]/.test(corre('const g = ["./a/*.svg", `./b/*.svg`];\ncreateApp({ estanteria: {} }, TEMAS);\n/* fin */\n')), 'E9 debe avisar con /* en comillas dobles o plantilla');
  rmSync(dir, { recursive: true, force: true });
}

console.log(fallos ? `\n${fallos} fallos, ${pasadas} comprobaciones correctas.` : `\nTodo en verde: ${pasadas} comprobaciones.`);
process.exit(fallos ? 1 : 0);
