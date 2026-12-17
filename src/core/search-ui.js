/* Buscador global (overlay). Genérico del SDK: usa el índice de contenido
   (content-index.js) que recorre la estructura común de temas/puntos, así que
   cualquier app del núcleo (TAI, Legislación…) lo hereda sin tocar contenido.
   Se abre con el botón 🔍 de la barra/hub, con ⌘/Ctrl+K o con «/».
   Si el índice aún se está haciendo, busca en los temas ya leídos y la lista se completa sola:
   lo que el usuario ha marcado o desplazado no se mueve (ver `completa`).
   Si la consulta parece una PREGUNTA en lenguaje natural, ofrece responder con
   IA (mini-RAG: recupera los puntos relevantes y la IA responde citándolos). */
import { registerLayer } from './modal-stack.js';
import { closeExam } from '../views/examen.js';
import { buscar, detalle, warmIndex, temasLeidos, sinPrisa, enfoca } from './content-index.js';
import { atajoBuscar } from './atajo.js';
import { isQuestion, keyTerms, askTemario } from './search-ask.js';
import { revealAnchor, buscaAlLlegar } from './panels.js';
import { esc } from './dom.js';
import { navigate, parseHash, href } from '../router.js';
import { temaById, materiaOf, hasMaterias } from '../registry.js';

export const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>';

let overlay, input, resultsEl, antesEl, listaEl, estadoEl, sigueEl, activeIdx = -1;
let res = null;            // lo último que devolvió `buscar`
let grupos = [];           // sus resultados, por tema: { id, rs, buenos (cuántos se enseñan de entrada), vistos }
let detalles = new Map();  // de esta búsqueda: punto → adónde lleva y qué frase enseña
let tocado = false;        // el usuario ya se ha movido por la lista: no se le reordena
let pintado = 0, costo = 0; // cuándo se pintó por última vez y lo que costó
let abiertos = new Set();  // temas con «Ver más» pulsado
let todosLosTemas = false; // se ha pedido ver también los temas del final
let tal = false;           // buscar lo tecleado sin corregir
let lastQuery = '', citedRefs = [];
let ia = null;             // lo preguntado a la IA: { q, pensando, html }. Sobrevive a repintar la lista
let temasVistos = 0;
const POR_TEMA = 3, TEMAS_A_LA_VISTA = 6;
/* Contexto de materia: si abres el buscador DENTRO de una materia (su hub o un
   tema suyo), la búsqueda se acota a ella; un chip permite ampliar a todo el
   temario. Fuera de las materias, contexto global. */
let scopeMateria = null;   // { id, label } o null
let scopeActive = true;    // acotar a scopeMateria (el chip lo alterna)

function currentMateria(){
  if(!hasMaterias()) return null;
  const r = parseHash();
  if(r.name === 'materia' && r.materiaId) return materiaOf({ materia: r.materiaId });
  if(r.name === 'tema' && r.temaId){ const t = temaById(r.temaId); return t ? materiaOf(t) : null; }
  return null;
}

export function mountSearch(app){
  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div id="searchOverlay" class="search-overlay" role="dialog" aria-modal="true" aria-label="Buscador del temario" hidden>
      <div class="search-box">
        <div class="search-top">
          <span class="search-ico">${SEARCH_ICON}</span>
          <input id="searchInput" class="search-input" type="text" autocomplete="off" autocapitalize="off"
                 spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="srLista"
                 aria-label="Buscar en el temario"
                 placeholder="Busca un concepto, un punto, o pregunta (p. ej. ¿qué hace único a un AVL?)">
          <button class="search-esc" id="searchClose" type="button" aria-label="Cerrar">Esc</button>
        </div>
        <div class="sr-estado" id="srEstado" role="status" aria-live="polite"></div>
        <div class="search-results" id="searchResults"><div id="srAntes"></div><div id="srLista" role="listbox" aria-label="Resultados"></div></div>
        <div class="sr-sigue" id="srSigue" hidden>Buscando también en los demás temas…</div>
        <div class="search-foot"><kbd>↑</kbd><kbd>↓</kbd> moverse · <kbd>↵</kbd> ir · <kbd>Esc</kbd> cerrar<span class="sf-abrir"> · <kbd>${atajoBuscar()}</kbd> o <kbd>/</kbd> abrir</span></div>
      </div>
    </div>`;
  overlay = wrap.firstElementChild;
  app.appendChild(overlay);
  input = overlay.querySelector('#searchInput');
  resultsEl = overlay.querySelector('#searchResults');
  antesEl = overlay.querySelector('#srAntes');         // avisos y botones: no son opciones de la lista
  listaEl = overlay.querySelector('#srLista');
  estadoEl = overlay.querySelector('#srEstado');
  sigueEl = overlay.querySelector('#srSigue');
  enfoca(() => { const r = parseHash(), m = currentMateria(); return { temaId: r.name === 'tema' ? r.temaId : null, materiaId: m ? m.id : null }; });

  overlay.querySelector('#searchClose').addEventListener('click', closeSearch);
  overlay.addEventListener('mousedown', (e) => { if(e.target === overlay) closeSearch(); });
  input.addEventListener('input', () => { tal = false; runQuery(input.value); });
  input.addEventListener('keydown', onInputKey);
  resultsEl.addEventListener('mousemove', (e) => {
    if(e.movementX === 0 && e.movementY === 0) return;     // es la lista la que se ha movido bajo el ratón
    const it = e.target.closest('[data-fila]');
    if(it){ tocado = true; if(+it.dataset.fila !== activeIdx){ activeIdx = +it.dataset.fila; paintActive(); } }
  });
  resultsEl.addEventListener('scroll', () => { if(resultsEl.scrollTop > 0) tocado = true; }, { passive: true });
  resultsEl.addEventListener('click', (e) => {
    const scopeBtn = e.target.closest('[data-scope]');
    if(scopeBtn){ scopeActive = scopeBtn.dataset.scope === 'mat'; runQuery(input.value); input.focus(); return; }
    if(e.target.closest('[data-ask]')){ doAsk(lastQuery); return; }
    const ref = e.target.closest('[data-goref]');
    if(ref){ gotoRef(+ref.dataset.goref); return; }
    if(e.target.closest('[data-tal]')){ tal = true; runQuery(input.value); input.focus(); return; }
    const mas = e.target.closest('[data-mas]');
    if(mas){ verMas(mas.dataset.mas, +mas.dataset.fila); return; }
    const it = e.target.closest('.sr-item');
    if(it) goto(grupos[+it.dataset.g].rs[+it.dataset.r].e);
  });

  registerLayer({ isOpen: () => !overlay.hidden, close: closeSearch, priority: 60, sobreElExamen: true });

  document.addEventListener('keydown', (e) => {
    if((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)){ e.preventDefault(); toggleSearch(); return; }
    if(e.key === '/' && overlay.hidden && !isTyping(e.target)){ e.preventDefault(); openSearch(); }
  });

  /* Precalentar el índice en tiempo de inactividad, INCREMENTAL. */
  const warm = () => { try { warmIndex(); } catch(e){} };
  if('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 3000 });
  else setTimeout(warm, 1500);
}

function isTyping(el){ return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable); }

/* Con el buscador abierto la página de debajo no se desplaza. Se hace con el estilo del propio
   `body`, no con una clase: cambiarle una clase obliga al navegador a repasar el estilo de todo
   el tema, que en uno largo y un equipo lento son segundos antes de ver la ventana (y otros
   tantos al cerrarla). Y se guarda el hueco de la barra de desplazamiento, para que nada cambie
   de ancho ni se recoloque. */
let paginaAntes = null;
function fijaPagina(si){
  const b = document.body.style;
  if(si){
    if(paginaAntes) return;
    const barra = window.innerWidth - document.documentElement.clientWidth;
    paginaAntes = [b.overflow, b.paddingRight];
    b.overflow = 'hidden';
    if(barra > 0) b.paddingRight = barra + 'px';
  } else if(!si && paginaAntes){
    [b.overflow, b.paddingRight] = paginaAntes;
    paginaAntes = null;
  }
}
export function openSearch(){
  if(!overlay || !overlay.hidden) return;
  scopeMateria = currentMateria();
  scopeActive = !!scopeMateria;        // dentro de una materia → acota por defecto
  overlay.hidden = false;
  fijaPagina(true);
  input.value = '';
  tal = false; ia = null;
  runQuery('');
  input.focus();      // ya, y no dentro de un rato: en un equipo lento se perdería lo primero que se teclea
}
export function closeSearch(){
  if(!overlay || overlay.hidden) return;
  overlay.hidden = true;
  sinPrisa(alAcabar);
  fijaPagina(false);
}
export function toggleSearch(){ overlay && overlay.hidden ? openSearch() : closeSearch(); }

function onInputKey(e){
  if(e.key === 'ArrowDown'){ e.preventDefault(); move(1); }
  else if(e.key === 'ArrowUp'){ e.preventDefault(); move(-1); }
  else if(e.key === 'Enter'){ e.preventDefault(); const f = filas()[activeIdx]; if(f) f.click(); }
}
/* Lo que se recorre con las flechas: los resultados y los «Ver más». */
const filas = () => [...resultsEl.querySelectorAll('[data-fila]')];
function move(d){
  const n = filas().length;
  if(!n) return;
  tocado = true;
  activeIdx = (activeIdx + d + n) % n;
  paintActive(true);
}
function paintActive(scroll){
  filas().forEach((it, i) => {
    const on = i === activeIdx;
    it.classList.toggle('on', on);
    it.setAttribute('aria-selected', on ? 'true' : 'false');
    if(on){
      input.setAttribute('aria-activedescendant', it.id);
      if(scroll){
        /* el primero de un tema enseña también su cabecera */
        const cab = it.previousElementSibling;
        if(cab && cab.classList.contains('sr-cab')) cab.scrollIntoView({ block: 'nearest' });
        it.scrollIntoView({ block: 'nearest' });
      }
    }
  });
  if(activeIdx < 0) input.removeAttribute('aria-activedescendant');
}
function verMas(cual, fila){
  tocado = true;
  if(cual === '*') todosLosTemas = true; else abiertos.add(cual);
  render(lastQuery);
  activeIdx = Math.min(fila, filas().length - 1);      // el primero de los que acaban de aparecer
  paintActive(true);
  input.focus();
}
function goto(e){
  if(!e) return;
  const d = detalle(e, lastQuery, opciones()), r = { name: 'tema', temaId: e.temaId, anchor: d.ancla };
  buscaAlLlegar(d.ancla, d.parrafo);
  closeSearch();
  const aqui = location.hash === href(r);
  closeExam(() => {                                    // con el examen abierto, antes se retira su entrada de historial
    if(!aqui) navigate(r);
    else if(r.anchor) revealAnchor(r.anchor);          // ya estabas en esa dirección: el router no se entera
    if(!r.anchor) window.scrollTo(0, 0);
  });
}
function gotoRef(i){ goto(citedRefs[i]); }

const opciones = () => ({ materiaId: (scopeActive && scopeMateria) ? scopeMateria.id : null, tal, parcial: true });
const ahora = () => (globalThis.performance ? performance.now() : Date.now());

/* El índice avanza: se completa la lista, sin pasarse el rato repintando. */
const alAcabar = () => completa();
function alAvanzar(){
  if(!grupos.length || ahora() - pintado > Math.max(1200, costo * 10)) completa();
}
function completa(){
  if(overlay.hidden || !res || !res.parcial) return;
  const t = ahora(), antes = grupos, fila = filas()[activeIdx];
  const r = fila && fila.dataset.r !== undefined ? grupos[+fila.dataset.g].rs[+fila.dataset.r].e : null;
  const mas = fila && fila.dataset.mas;
  const era = deQue(res);
  res = buscar(lastQuery, opciones());
  if(!res.parcial && !grupos.length) return runQuery(input.value);
  grupos = porTema(res);
  /* Lo que se enseñaba era lo más parecido de momento y ya no es eso lo que sale: se empieza de nuevo. */
  if(deQue(res) !== era){ tocado = false; abiertos = new Set(); todosLosTemas = false; detalles = new Map(); }
  if(!tocado || !antes.length){
    temasVistos = 0;                                     // sin tocar, la lista es la de ahora: no arrastra temas de antes
    render(lastQuery);
    activeIdx = grupos.length ? 0 : -1;
    paintActive();
  } else {
    /* Lo que ya se veía se queda donde estaba y en su orden; lo nuevo va detrás: a la vista
       hasta llenar el cupo de temas y, al acabar, también los tres mejores si han llegado tarde. */
    const nuevos = new Map(grupos.map(g => [g.id, g]));
    const mejores = new Set(res.parcial ? [] : grupos.slice(0, 3).filter(g => g.buenos).map(g => g.id));
    grupos = antes.slice(0, temasVistos).map(g => {
      const n = nuevos.get(g.id), ya = new Set(g.rs.map(x => x.e));
      nuevos.delete(g.id);
      return n ? { ...g, rs: [...g.rs, ...n.rs.filter(x => !ya.has(x.e))] } : g;
    }).concat([...nuevos.values()]);
    const llegan = [...nuevos.values()].filter(g => g.buenos);
    temasVistos += Math.max(0, Math.min(llegan.length, TEMAS_A_LA_VISTA - temasVistos), llegan.filter(g => mejores.has(g.id)).length);
    const guia = fila && aLaVista(fila) ? fila : filas().find(aLaVista), y = guia ? guia.getBoundingClientRect().top : 0;
    const quien = (f) => f.dataset.mas !== undefined ? f.dataset.mas : grupos[+f.dataset.g].rs[+f.dataset.r].e;
    const cual = guia ? quien(guia) : null, arriba = resultsEl.scrollTop;
    render(lastQuery);
    const fs = filas();
    activeIdx = fs.findIndex(f => mas !== undefined && !r ? f.dataset.mas === mas : quien(f) === r);
    paintActive();
    resultsEl.scrollTop = arriba;
    const sigue = guia && fs.find(f => quien(f) === cual);
    const d = sigue ? sigue.getBoundingClientRect().top - y : 0;
    if(d) resultsEl.scrollTop = arriba + d;
  }
  pintado = ahora(); costo = pintado - t;
}
/* De qué son los resultados: de lo buscado, de una corrección o de quitar palabras. */
const deQue = (x) => x ? [x.correccion ? x.correccion.a : '', x.faltan.join(' '), x.fuera ? 1 : 0].join('\u0001') : '';
const aLaVista = (f) => { const a = f.getBoundingClientRect(), b = resultsEl.getBoundingClientRect(); return a.bottom > b.top && a.top < b.bottom; };

/* Pinta: lo que va antes de la lista y la lista. */
function pinta(antes, lista = ''){
  antesEl.innerHTML = antes;
  listaEl.innerHTML = lista;
  input.setAttribute('aria-expanded', lista ? 'true' : 'false');
}

function runQuery(q){
  lastQuery = q;
  if(ia && ia.q !== q) ia = null;
  abiertos = new Set(); todosLosTemas = false;
  res = null; grupos = []; detalles = new Map(); tocado = false; temasVistos = 0;
  if(q.trim().length >= 2){
    const t = ahora();
    res = buscar(q, opciones());
    grupos = porTema(res);
    /* Recién abierta la página: lo que falte por leer se lee cediendo el hilo, y la lista se completa. */
    if(res.parcial) warmIndex(alAcabar, alAvanzar);
    pintado = ahora(); costo = pintado - t;
  }
  render(q);
  activeIdx = grupos.length ? 0 : -1;
  paintActive();
  resultsEl.scrollTop = 0;
}

/* Los resultados, por tema: los temas en el orden de su mejor resultado. Si estás leyendo
   un tema y tiene algo bueno, va el primero. Lo que también tiene las palabras pero pesa poco
   (`resto`) va detrás, y solo se ve con «Ver más». */
function porTema({ resultados: rs, resto }){
  const m = new Map();
  const mete = (r, bueno) => {
    let g = m.get(r.e.temaId);
    if(!g) m.set(r.e.temaId, g = { id: r.e.temaId, rs: [], buenos: 0 });
    g.rs.push(r);
    if(bueno) g.buenos++;
  };
  rs.forEach(r => mete(r, true));
  resto.forEach(r => mete(r, false));
  const out = [...m.values()], ruta = parseHash();
  const k = ruta.name === 'tema' ? out.findIndex(g => g.id === ruta.temaId) : -1;
  if(k >= 0 && out[k].buenos && (k === 0 || out[k].rs[0].b >= rs[0].b * .55)){ const [g] = out.splice(k, 1); g.aqui = true; out.unshift(g); }
  return out;
}

/* Chip de ámbito: solo aparece si hay contexto de materia. Permite alternar
   entre "solo esta materia" y "todo el temario". */
function scopeChipHtml(){
  if(!scopeMateria) return '';
  return scopeActive
    ? `<div class="sr-scope">Buscando en <b>${esc(scopeMateria.label)}</b><button class="sr-scope-btn" data-scope="all" type="button">Buscar en todo el temario</button></div>`
    : `<div class="sr-scope">Buscando en <b>todo el temario</b><button class="sr-scope-btn" data-scope="mat" type="button">Solo ${esc(scopeMateria.label)}</button></div>`;
}

/* [[texto, ¿buscado?], …] → HTML con lo buscado resaltado */
const resalta = (partes) => partes.map(([t, si]) => si ? '<mark>' + esc(t) + '</mark>' : esc(t)).join('');
const comillas = (l) => l.map(x => '«' + esc(x) + '»').join(l.length > 2 ? ', ' : ' ni ');
const cuantos = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);

function askBarHtml(q){
  const terms = keyTerms(q).slice(0, 6);
  const chips = terms.map(t => `<span class="sr-ask-term">${esc(t)}</span>`).join('');
  return `<div class="sr-ask">
      <div class="sr-ask-l"><span class="sr-ask-spark">✨</span><span class="sr-ask-txt">Parece una pregunta.${terms.length ? ' Detecté: ' + chips : ''}</span></div>
      <button class="sr-ask-btn" data-ask type="button"${ia && ia.pensando ? ' disabled' : ''}>${ia && ia.pensando ? 'Pensando…' : 'Responder con IA'}</button>
    </div>
    <div class="sr-answer-slot" id="srAnswer" role="status">${ia ? ia.html : ''}</div>`;
}

function answerHtml(answer, cited){
  const clean = (answer || '')
    .replace(/\n?\s*Puntos?\s*:.*$/i, '')     // quita la línea "Puntos: [n]" (ya la mostramos como botones)
    .replace(/\s*\[\d{1,2}\]/g, '')            // quita los marcadores [n] del texto
    .trim();
  citedRefs = cited || [];
  const refs = citedRefs.map((e, i) =>
    `<button class="sr-ref" data-goref="${i}" type="button"><span class="sr-badge">T${esc(e.temaNum)}</span>${e.num ? `<span class="sr-num">${esc(e.num)}</span>` : ''}<span class="sr-ref-t">${esc(e.title)}</span><span class="sr-go">↵</span></button>`
  ).join('');
  return `<div class="sr-answer">
      <div class="sr-answer-h">✨ Respuesta</div>
      <div class="sr-answer-body">${esc(clean).replace(/\n/g, '<br>')}</div>
      ${refs ? `<div class="sr-answer-refs"><span class="sr-refs-l">Ir a la explicación:</span>${refs}</div>` : ''}
    </div>`;
}

async function doAsk(q){
  if((ia && ia.pensando) || !q || q.trim().length < 2) return;
  const esta = ia = { q, pensando: true, html: '<div class="sr-answer sr-answer-loading">✨ Pensando…</div>' };
  pintaRespuesta();
  let html;
  try{
    const { answer, cited } = await askTemario(q);
    if(ia !== esta) return;                              // ya se está buscando otra cosa
    html = answer ? answerHtml(answer, cited)
      : '<div class="sr-answer sr-answer-err">No encontré nada en el temario para esa pregunta.</div>';
  }catch(err){
    html = `<div class="sr-answer sr-answer-err">La IA no está disponible ahora mismo (${esc(err.message)}). Mientras, tienes abajo los puntos detectados del temario.</div>`;
  }
  if(ia !== esta) return;
  esta.pensando = false; esta.html = html;
  pintaRespuesta();
}
function pintaRespuesta(){
  const slot = antesEl.querySelector('#srAnswer'), btn = antesEl.querySelector('[data-ask]');
  if(slot) slot.innerHTML = ia.html;
  if(btn){ btn.disabled = ia.pensando; btn.textContent = ia.pensando ? 'Pensando…' : 'Responder con IA'; }
}

/* Lo que hay que saber antes de leer los resultados: si se ha corregido una errata, si falta
   alguna palabra o si lo buscado solo está fuera de la materia. */
function avisoHtml(q){
  /* A medias, lo que se da es lo más parecido de momento: se dice así, sin darlo por perdido. */
  if(res.correccion) return `<div class="sr-aviso"><span>${res.parcial ? `«${esc(res.correccion.de)}» no aparece de momento. Mientras se lee el resto, se busca` : `«${esc(res.correccion.de)}» no está en el temario. Buscando`} <b>${esc(res.correccion.a)}</b>.</span>
    <button class="sr-scope-btn" data-tal type="button">Buscar «${esc(res.correccion.de)}» tal cual</button></div>`;
  if(res.resultados.length && res.faltan.length) return `<div class="sr-aviso"><span>${res.parcial ? 'De momento, ningún punto' : 'Ningún punto'} tiene todas las palabras. ${res.faltan.length > 1 ? 'Estos no tienen' : 'A estos les falta'} ${comillas(res.faltan)}.</span></div>`;
  if(!res.resultados.length && res.fuera && scopeMateria) return `<div class="sr-empty">En ${esc(scopeMateria.label)} no hay nada para «${esc(q)}».<br>En el resto del temario, sí${res.parcial ? '' : ': ' + cuantos(res.fuera, 'resultado', 'resultados')}.
    <div class="sr-fuera"><button class="sr-ask-btn" data-scope="all" type="button">Buscar en todo el temario</button></div></div>`;
  return '';
}

function render(q){
  const scope = scopeChipHtml();
  sigueEl.hidden = !(res && res.parcial && (grupos.length || res.fuera));
  if(!res){
    pinta(scope + '<div class="sr-empty">Escribe al menos 2 letras. Busca por <b>concepto</b> (Dijkstra, montículo), por <b>número de punto</b> (4.3.1), por <b>artículo</b> (art. 14), o haz una <b>pregunta</b> y deja que la IA te lleve al punto.</div>');
    estadoEl.textContent = '';
    return;
  }
  const ask = isQuestion(q) ? askBarHtml(q) : '';
  const aviso = avisoHtml(q);
  if(!grupos.length){
    if(!res.us.length){                                  // solo «de», «la»…: aún no hay nada que buscar
      pinta(scope + `<div class="sr-empty">Sigue escribiendo: «${esc(q.trim())}» no basta para buscar.</div>`);
      estadoEl.textContent = '';
      return;
    }
    if(res.parcial && !res.fuera){
      pinta(scope + ask + `<div class="sr-empty">Buscando en el temario… ${temasLeidos().join(' de ')} temas.</div>`);
      estadoEl.textContent = 'Buscando en el temario';
      return;
    }
    pinta((res.fuera ? '' : scope) + ask + (aviso || `<div class="sr-empty">Sin resultados para «${esc(q)}».</div>`));
    estadoEl.textContent = res.fuera ? 'Nada en esta materia; hay resultados en el resto del temario' : 'Sin resultados';
    return;
  }
  let fila = 0;
  const boton = (mas, texto) => `<button class="sr-mas" id="srFila${fila}" data-fila="${fila++}" data-mas="${esc(mas)}" type="button" role="option" aria-selected="false" tabindex="-1">${texto}</button>`;
  const conBuenos = grupos.filter(g => g.buenos).length;
  const vistos = todosLosTemas ? grupos : grupos.slice(0, Math.max(temasVistos, Math.min(conBuenos, TEMAS_A_LA_VISTA)));
  temasVistos = vistos.length;
  const html = vistos.map((g, gi) => {
    const e = g.rs[0].e;
    const deEntrada = g.buenos === POR_TEMA + 1 && g.rs.length === g.buenos ? g.buenos : Math.min(POR_TEMA, g.buenos || g.rs.length);
    const cuantosVer = g.vistos = abiertos.has(g.id) ? g.rs.length : Math.max(g.vistos || 0, deEntrada);
    const items = g.rs.slice(0, cuantosVer).map((r, ri) => itemHtml(r.e, gi, ri, fila++)).join('');
    const faltan = g.rs.length - cuantosVer;
    return `<div class="sr-grupo" role="group" aria-labelledby="srCab${gi}">
      <div class="sr-cab" id="srCab${gi}"><span class="sr-badge">T${esc(e.temaNum)}</span><span class="sr-cab-t">${g.aqui ? 'En este tema' : esc(e.temaTitulo || e.temaK || '')}</span>${
        e.bloque && !g.aqui ? `<span class="sr-cab-b">${esc(e.bloque)}</span>` : ''}</div>
      ${items}${faltan > 0 ? boton(g.id, `Ver ${faltan} más de este tema`) : ''}
    </div>`;
  }).join('');
  const temasMas = grupos.length - vistos.length;
  pinta(scope + ask + aviso, html + (temasMas > 0 ? boton('*', `Ver ${cuantos(temasMas, 'tema más', 'temas más')}`) : ''));
  if(res.parcial){ estadoEl.textContent = 'Ya hay resultados. Buscando también en los demás temas'; return; }
  estadoEl.textContent = cuantos(res.resultados.length, 'resultado', 'resultados') + ' en ' + cuantos(new Set(res.resultados.map(r => r.e.temaId)).size, 'tema', 'temas')
    + (res.resto.length ? ', y ' + res.resto.length + ' más con «Ver más»' : '')
    + (res.correccion ? '. Buscando ' + res.correccion.a : '') + (res.faltan.length ? '. Falta ' + res.faltan.join(', ') : '');
}

function itemHtml(e, gi, ri, fila){
  const d = detalles.get(e) || detalle(e, lastQuery, opciones());
  detalles.set(e, d);                                  // al completarse la lista, la frase no cambia
  /* La cabecera ya dice el tema: aquí, solo dónde está dentro de él. */
  const ruta = String(e.path || '').split(' › ');
  const dentro = ruta.slice(ruta.indexOf('Tema ' + e.temaNum) + 1).join(' › ');
  const frase = resalta(d.fragmento);
  return `<button class="sr-item" id="srFila${fila}" data-fila="${fila}" data-g="${gi}" data-r="${ri}" type="button" role="option" aria-selected="false" tabindex="-1">
      ${e.num ? `<span class="sr-num">${resalta(d.num)}</span>` : '<span class="sr-num sr-num-none" aria-hidden="true">·</span>'}
      <span class="sr-main">
        <span class="sr-title">${resalta(d.titulo)}</span>
        ${e.kind === 'tema' ? '<span class="sr-path">El tema entero</span>' : dentro ? `<span class="sr-path">${esc(dentro)}</span>` : ''}
        ${frase ? `<span class="sr-snip">${d.literal ? '<span class="sr-lit">En el texto literal:</span> ' : ''}${frase}</span>` : ''}
      </span>
      <span class="sr-go" aria-hidden="true">↵</span>
    </button>`;
}
