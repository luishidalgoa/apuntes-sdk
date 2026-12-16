/* Buscador global (overlay). Genérico del SDK: usa el índice de contenido
   (content-index.js) que recorre la estructura común de temas/puntos, así que
   cualquier app del núcleo (TAI, Legislación…) lo hereda sin tocar contenido.
   Se abre con el botón 🔍 de la barra/hub, con ⌘/Ctrl+K o con «/».
   Si la consulta parece una PREGUNTA en lenguaje natural, ofrece responder con
   IA (mini-RAG: recupera los puntos relevantes y la IA responde citándolos). */
import { registerLayer } from './modal-stack.js';
import { closeExam } from '../views/examen.js';
import { buscar, detalle, warmIndex, indiceListo } from './content-index.js';
import { isQuestion, keyTerms, askTemario } from './search-ask.js';
import { revealAnchor, buscaAlLlegar } from './panels.js';
import { esc } from './dom.js';
import { navigate, parseHash, href } from '../router.js';
import { temaById, materiaOf, hasMaterias } from '../registry.js';

export const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>';

let overlay, input, resultsEl, antesEl, listaEl, estadoEl, activeIdx = -1;
let res = null;            // lo último que devolvió `buscar`
let grupos = [];           // sus resultados, por tema
let abiertos = new Set();  // temas con «Ver más» pulsado
let todosLosTemas = false; // se ha pedido ver también los temas del final
let tal = false;           // buscar lo tecleado sin corregir
let lastQuery = '', citedRefs = [];
let ia = null;             // lo preguntado a la IA: { q, pensando, html }. Sobrevive a repintar la lista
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
        <div class="search-foot"><kbd>↑</kbd><kbd>↓</kbd> moverse · <kbd>↵</kbd> ir · <kbd>Esc</kbd> cerrar · <kbd>⌘K</kbd>/<kbd>/</kbd> abrir</div>
      </div>
    </div>`;
  overlay = wrap.firstElementChild;
  app.appendChild(overlay);
  input = overlay.querySelector('#searchInput');
  resultsEl = overlay.querySelector('#searchResults');
  antesEl = overlay.querySelector('#srAntes');         // avisos y botones: no son opciones de la lista
  listaEl = overlay.querySelector('#srLista');
  estadoEl = overlay.querySelector('#srEstado');

  overlay.querySelector('#searchClose').addEventListener('click', closeSearch);
  overlay.addEventListener('mousedown', (e) => { if(e.target === overlay) closeSearch(); });
  input.addEventListener('input', () => { tal = false; runQuery(input.value); });
  input.addEventListener('keydown', onInputKey);
  resultsEl.addEventListener('mousemove', (e) => {
    const it = e.target.closest('[data-fila]');
    if(it && +it.dataset.fila !== activeIdx){ activeIdx = +it.dataset.fila; paintActive(); }
  });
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

export function openSearch(){
  if(!overlay || !overlay.hidden) return;
  scopeMateria = currentMateria();
  scopeActive = !!scopeMateria;        // dentro de una materia → acota por defecto
  overlay.hidden = false;
  document.body.classList.add('search-open');
  input.value = '';
  tal = false; ia = null;
  runQuery('');
  setTimeout(() => input.focus(), 20);
}
export function closeSearch(){
  if(!overlay || overlay.hidden) return;
  overlay.hidden = true;
  document.body.classList.remove('search-open');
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

const yaListo = () => { if(!overlay.hidden) runQuery(input.value); };
const opciones = () => ({ materiaId: (scopeActive && scopeMateria) ? scopeMateria.id : null, tal });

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
  res = null; grupos = [];
  if(q.trim().length >= 2){
    if(!indiceListo()){
      /* Recién abierta la página. Se prepara cediendo el hilo, para no congelar la ventana. */
      pinta('<div class="sr-empty">Preparando el buscador…</div>');
      estadoEl.textContent = 'Preparando el buscador';
      activeIdx = -1;
      warmIndex(yaListo);
      return;
    }
    res = buscar(q, opciones());
    grupos = porTema(res.resultados);
  }
  render(q);
  activeIdx = grupos.length ? 0 : -1;
  paintActive();
  resultsEl.scrollTop = 0;
}

/* Los resultados, por tema: los temas en el orden de su mejor resultado. Si estás leyendo
   un tema y tiene algo bueno, va el primero. */
function porTema(rs){
  const m = new Map();
  for(const r of rs){ const g = m.get(r.e.temaId); if(g) g.rs.push(r); else m.set(r.e.temaId, { id: r.e.temaId, rs: [r] }); }
  const out = [...m.values()], ruta = parseHash();
  const k = ruta.name === 'tema' ? out.findIndex(g => g.id === ruta.temaId) : -1;
  if(k >= 0 && (k === 0 || out[k].rs[0].b >= rs[0].b * .55)){ const [g] = out.splice(k, 1); g.aqui = true; out.unshift(g); }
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
  if(res.correccion) return `<div class="sr-aviso"><span>«${esc(res.correccion.de)}» no está en el temario. Buscando <b>${esc(res.correccion.a)}</b>.</span>
    <button class="sr-scope-btn" data-tal type="button">Buscar «${esc(res.correccion.de)}» tal cual</button></div>`;
  if(res.resultados.length && res.faltan.length) return `<div class="sr-aviso"><span>Ningún punto tiene todas las palabras. ${res.faltan.length > 1 ? 'Estos no tienen' : 'A estos les falta'} ${comillas(res.faltan)}.</span></div>`;
  if(!res.resultados.length && res.fuera && scopeMateria) return `<div class="sr-empty">En ${esc(scopeMateria.label)} no hay nada para «${esc(q)}».<br>En el resto del temario, sí: ${cuantos(res.fuera, 'resultado', 'resultados')}.
    <div class="sr-fuera"><button class="sr-ask-btn" data-scope="all" type="button">Buscar en todo el temario</button></div></div>`;
  return '';
}

function render(q){
  const scope = scopeChipHtml();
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
    pinta((res.fuera ? '' : scope) + ask + (aviso || `<div class="sr-empty">Sin resultados para «${esc(q)}».</div>`));
    estadoEl.textContent = res.fuera ? 'Nada en esta materia; hay resultados en el resto del temario' : 'Sin resultados';
    return;
  }
  let fila = 0;
  const boton = (mas, texto) => `<button class="sr-mas" id="srFila${fila}" data-fila="${fila++}" data-mas="${esc(mas)}" type="button" role="option" aria-selected="false" tabindex="-1">${texto}</button>`;
  const vistos = todosLosTemas ? grupos : grupos.slice(0, TEMAS_A_LA_VISTA);
  const html = vistos.map((g, gi) => {
    const e = g.rs[0].e;
    const cuantosVer = abiertos.has(g.id) || g.rs.length === POR_TEMA + 1 ? g.rs.length : POR_TEMA;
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
  estadoEl.textContent = cuantos(res.resultados.length, 'resultado', 'resultados') + ' en ' + cuantos(grupos.length, 'tema', 'temas')
    + (res.correccion ? '. Buscando ' + res.correccion.a : '') + (res.faltan.length ? '. Falta ' + res.faltan.join(', ') : '');
}

function itemHtml(e, gi, ri, fila){
  const d = detalle(e, lastQuery, opciones());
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
