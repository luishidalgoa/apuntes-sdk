/* Vista de materia «Estantería» (opt-in: `appConfig.estanteria = { portadas }`).
   Barra lateral con lo de la materia y, al lado, los temas como librillos sobre
   baldas, una por bloque. La monta materiaView (temario.js) solo si la app
   declara la opción; sin ella no se ejecuta nada de aquí. */
import { bloqueOf } from '../registry.js';
import { esc } from '../core/dom.js';
import { config } from '../config.js';
import { getBookmark, clearBookmark, anchorLabel, relTime } from '../core/bookmark.js';
import { openSearch, SEARCH_ICON } from '../core/search-ui.js';
import { atajoBuscar } from '../core/atajo.js';
import { openExam } from './examen.js';
import { openStudyPlan } from '../core/studyplan.js';

const ICO = (d) => `<svg viewBox="0 0 38 38" aria-hidden="true"><path d="${d}"/></svg>`;
const ICO_PLAN = ICO('M5 8h28v25H5zM5 15h28M12 4v8M26 4v8M11 23l3 3 6-6M24 26h4');
const ICO_EXAMEN = ICO('M8 4h16l6 6v24H8zM24 4v6h6M13 17l2 2 4-4M22 18h4M13 26l2 2 4-4M22 27h4');

/* La portada es marcado de la app (su SVG), se inyecta tal cual. */
function dibujoHtml(t){
  const mapa = (config().estanteria || {}).portadas || {};
  const svg = t.portada || mapa[t.id];
  return svg
    ? `<span class="es-dib" aria-hidden="true">${svg}</span>`
    : `<span class="es-dib es-dib--num" aria-hidden="true">${esc(t.numeral || (t.titulo || '·').slice(0, 1))}</span>`;
}

function grupos(temas){
  if(!temas.some(t => t.bloque)) return [{ label: null, temas }];
  const out = [], porId = new Map();
  temas.forEach(t => {
    const b = bloqueOf(t), key = b ? b.id : ' ';
    let g = porId.get(key);
    if(!g){ g = { label: b ? b.label : null, temas: [] }; porId.set(key, g); out.push(g); }
    g.temas.push(t);
  });
  return out;
}

/* El punto marcado, como lo ve el lector: el número de su tarjeta («2.4»). Solo
   se sabe pintando el tema, así que se hace fuera de pantalla, después del primer
   pintado y solo para los temas con marcapáginas. */
const puntos = new Map();
function puntoDe(t, anchor){
  const clave = t.id + '\n' + anchor;
  if(puntos.has(clave)) return puntos.get(clave);
  let punto = '';
  try {
    const caja = document.createElement('div');
    t.renderContent(caja);
    const el = [...caja.querySelectorAll('[id]')].find(e => e.id === anchor);
    const card = el && el.closest('.card');
    const sig = card && card.querySelector('.card-head .sig, .card-head .secn');
    if(sig){
      punto = sig.textContent;
      const pref = sig.querySelector('.sig-pref');
      if(pref) punto = punto.replace(pref.textContent, '');
      punto = punto.replace(/\s+/g, ' ').trim();
    }
  } catch(e){ /* un tema que no pinta aquí se queda con la etiqueta del ancla */ }
  if(!punto){
    /* Sin número de tarjeta vale la etiqueta del ancla, pero solo si el tema la
       reconoce: si no, anchorLabel devuelve el identificador interno (pasa con
       marcapáginas de antes de reescribir el tema) y es mejor no decir punto. */
    const etiqueta = anchorLabel(t.id, anchor);
    if(etiqueta !== anchor.slice((config().anchorPrefix || '').length)) punto = etiqueta;
  }
  puntos.set(clave, punto);
  return punto;
}

const numeroDe = (t, temas) => t.numeral || String(temas.indexOf(t) + 1);

function libroHtml(t, temas, marcas, ultimo){
  const n = numeroDe(t, temas);
  const aqui = ultimo && ultimo.temaId === t.id;
  return `
        <li class="es-libro${aqui ? ' es-libro--aqui' : ''}" data-tema="${esc(t.id)}" style="--es-c:${esc(t.accent || '')}">
          <a class="es-enlace" href="#/tema/${esc(t.id)}" aria-label="Tema ${esc(n)}. ${esc(t.titulo)}${aqui ? '. Estás aquí' : ''}" aria-describedby="es-d-${esc(t.id)}">
            <span class="es-tapa">
              <span class="es-num"><em>Tema</em> ${esc(n)}</span>
              ${dibujoHtml(t)}
              <span class="es-rotulo"><b>${esc(t.titulo)}</b></span>
              ${marcas[t.id] ? '<span class="es-cinta" aria-hidden="true"></span>' : ''}
            </span>
            <span class="es-titulo">${esc(t.titulo)}</span>
          </a>
          <span class="es-contra"><b>${esc(t.k || t.titulo)}</b><span id="es-d-${esc(t.id)}">${esc(t.descripcion || '')}</span></span>
          ${aqui ? '<span class="es-aqui" aria-hidden="true">Estás aquí</span>' : ''}
          <button class="es-info" type="button" data-info="${esc(t.id)}" aria-haspopup="dialog" aria-label="De qué va: ${esc(t.titulo)}"><i aria-hidden="true">i</i></button>
        </li>`;
}

function seguirHtml(t, temas){
  return `
      <section class="es-seguir" data-tema="${esc(t.id)}" style="--es-c:${esc(t.accent || '')}" aria-label="Seguir donde lo dejaste">
        <span class="es-seguir-tapa es-tapa">${dibujoHtml(t)}</span>
        <div class="es-seguir-txt">
          <p class="es-ante">Seguir donde lo dejaste</p>
          <h2>${esc(t.titulo)}</h2>
          <p class="es-donde"></p>
        </div>
        <a class="es-seguir-btn">Seguir leyendo <span aria-hidden="true">→</span></a>
        <button class="es-descartar" type="button" aria-label="Descartar marcapáginas" title="Descartar">✕</button>
      </section>`;
}

function dondeHtml(t, temas, b, punto){
  const bl = bloqueOf(t);
  const sitio = esc((bl ? bl.label + ', ' : '') + 'Tema ' + numeroDe(t, temas)) + '.';
  const hace = esc(relTime(b.ts));
  if(!punto) return `${sitio} Lo dejaste ${hace}.`;
  const en = /^\d/.test(punto) ? 'en el punto' : 'en';
  return `${sitio} Te quedaste ${en} <strong>${esc(punto)}</strong>, ${hace}.`;
}

/* El texto va en blanco roto sobre el acento del tema, y el acento lo elige la
   app: si no llega a 4,5:1 se oscurece lo justo. */
function asegurarContraste(raiz){
  const lum = (c) => {
    const f = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
    return .2126 * f[0] + .7152 * f[1] + .0722 * f[2];
  };
  const claro = lum([0xF9, 0xF4, 0xEE]);
  raiz.querySelectorAll('.es-libro, .es-seguir').forEach(el => {
    const tapa = el.querySelector('.es-tapa');
    const bg = tapa && getComputedStyle(tapa).backgroundColor;
    const m = bg && bg.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
    if(!m) return;
    let c = [+m[1], +m[2], +m[3]], tocado = false;
    for(let i = 0; i < 40 && (claro + .05) / (lum(c) + .05) < 4.6; i++){
      c = c.map(v => v * .95); tocado = true;
    }
    if(tocado) el.style.setProperty('--es-fondo', 'rgb(' + c.map(Math.round).join(',') + ')');
  });
}

export function mountEstanteria(root, m){
  const temas = m.temas;
  const gs = grupos(temas);
  const conIndice = gs.filter(g => g.label).length > 1;
  const marcas = {};
  let ultimo = null;
  temas.forEach(t => {
    const b = getBookmark(t.id);
    if(!b) return;
    marcas[t.id] = b;
    if(!ultimo || (b.ts || 0) > (ultimo.ts || 0)) ultimo = b;
  });
  const temaUltimo = ultimo && temas.find(t => t.id === ultimo.temaId);
  const cuenta = (g) => `${g.temas.length} tema${g.temas.length === 1 ? '' : 's'}`;

  root.innerHTML = `
    <div class="es-pag">
      <aside class="es-lado">
        <a class="es-volver" href="#/"><span aria-hidden="true">←</span> Materias</a>
        <div class="es-materia">
          <h1>${esc(m.label)}</h1>
          ${m.descripcion ? `<p>${esc(m.descripcion)}</p>` : ''}
        </div>
        <button class="es-buscar" id="hubSearchBtn" type="button" aria-label="Buscar un concepto o un punto del temario">
          ${SEARCH_ICON}<span>Buscar…</span><kbd aria-hidden="true">${atajoBuscar()}</kbd>
        </button>
        <div class="es-acciones">
          <button class="es-accion" id="hubPlanBtn" type="button">
            ${ICO_PLAN}<span><b>Plan de estudio</b><small>Qué toca y en qué orden</small></span>
          </button>
          <a class="es-accion es-accion--ex" href="#" role="button" data-exam data-materia="${esc(m.id)}">
            ${ICO_EXAMEN}<span><b>Exámenes</b><small>Preguntas de esta materia</small></span>
          </a>
        </div>
        ${conIndice ? `<nav class="es-indice" aria-label="Bloques">
          <h2>En la estantería</h2>
          ${gs.map((g, i) => g.label ? `<button type="button" data-balda="${i}">${esc(g.label)} <small>${cuenta(g)}</small></button>` : '').join('')}
        </nav>` : ''}
      </aside>
      <div class="es-main">
        ${temaUltimo ? seguirHtml(temaUltimo, temas) : ''}
        ${gs.map((g) => `
        <section class="es-bloque">
          ${g.label ? `<header><h2 tabindex="-1">${esc(g.label)}</h2><span>${cuenta(g)}</span><i aria-hidden="true"></i></header>` : ''}
          <ul class="es-balda" role="list">${g.temas.map(t => libroHtml(t, temas, marcas, ultimo)).join('')}
          </ul>
        </section>`).join('')}
      </div>
      <div class="es-hoja" hidden>
        <div class="es-hoja-velo" data-cerrar></div>
        <div class="es-hoja-caja" role="dialog" aria-modal="true" aria-labelledby="es-hoja-t">
          <button class="es-hoja-x" type="button" data-cerrar aria-label="Cerrar">✕</button>
          <p class="es-hoja-k"></p>
          <h3 id="es-hoja-t"></h3>
          <p class="es-hoja-d"></p>
          <a class="es-seguir-btn">Abrir el tema <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </div>`;

  asegurarContraste(root);

  const seguir = root.querySelector('.es-seguir');
  if(seguir){
    seguir.querySelector('.es-seguir-btn').setAttribute('href', '#/tema/' + ultimo.temaId + '/' + ultimo.anchor);
    seguir.querySelector('.es-donde').innerHTML = dondeHtml(temaUltimo, temas, ultimo, '');
  }
  /* Los números de punto llegan tras el primer pintado. */
  const espera = Object.keys(marcas).length ? setTimeout(() => {
    for(const t of temas){
      const b = marcas[t.id];
      if(!b) continue;
      const p = puntoDe(t, b.anchor);
      const libro = [...root.querySelectorAll('.es-libro')].find(l => l.getAttribute('data-tema') === t.id);
      const cinta = libro && libro.querySelector('.es-cinta');
      const corto = p.replace(/^Arts?\.\s*/i, '');
      if(cinta && corto.length <= 7) cinta.textContent = corto;
      if(seguir && t === temaUltimo) seguir.querySelector('.es-donde').innerHTML = dondeHtml(t, temas, b, p);
    }
  }, 0) : null;

  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const hoja = root.querySelector('.es-hoja');
  let origen = null;
  function cerrarHoja(){
    if(hoja.hidden) return;
    hoja.hidden = true;
    if(origen && origen.focus) origen.focus();
    origen = null;
  }
  function abrirHoja(t, boton){
    origen = boton;
    hoja.querySelector('.es-hoja-k').textContent = t.k || '';
    hoja.querySelector('h3').textContent = t.titulo;
    hoja.querySelector('.es-hoja-d').textContent = t.descripcion || '';
    hoja.querySelector('.es-seguir-btn').setAttribute('href', '#/tema/' + t.id);
    hoja.hidden = false;
    const x = hoja.querySelector('.es-hoja-x');
    if(x.focus) x.focus();
  }

  root.querySelector('#hubSearchBtn').addEventListener('click', openSearch);
  root.querySelector('#hubPlanBtn').addEventListener('click', openStudyPlan);
  root.querySelector('[data-exam]').addEventListener('click', (e) => {
    e.preventDefault();
    openExam({ materiaId: m.id });
  });
  root.querySelectorAll('[data-balda]').forEach(btn => btn.addEventListener('click', () => {
    const sec = root.querySelectorAll('.es-bloque')[+btn.getAttribute('data-balda')];
    if(!sec) return;
    const quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sec.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
    const h = sec.querySelector('header h2');
    if(h && h.focus) h.focus({ preventScroll: true });
  }));
  root.querySelectorAll('[data-info]').forEach(btn => btn.addEventListener('click', () => {
    const t = temas.find(x => x.id === btn.getAttribute('data-info'));
    if(t) abrirHoja(t, btn);
  }));
  hoja.querySelectorAll('[data-cerrar]').forEach(x => x.addEventListener('click', cerrarHoja));
  document.addEventListener('keydown', (e) => {
    if(hoja.hidden || !root.contains(hoja)) return;
    if(e.key === 'Escape'){ cerrarHoja(); return; }
    if(e.key !== 'Tab') return;
    /* el foco no sale de la hoja mientras está abierta */
    const f = [hoja.querySelector('.es-hoja-x'), hoja.querySelector('.es-seguir-btn')];
    const i = f.indexOf(document.activeElement);
    e.preventDefault();
    f[i === 0 ? 1 : 0].focus();
  }, ac ? { signal: ac.signal } : false);

  let remonte = null;
  const limpiar = () => {
    if(espera !== null) clearTimeout(espera);
    if(ac) ac.abort();
    if(remonte) remonte();
  };
  const descartar = root.querySelector('.es-descartar');
  if(descartar) descartar.addEventListener('click', () => {
    clearBookmark(ultimo.temaId);
    if(espera !== null) clearTimeout(espera);
    if(ac) ac.abort();
    remonte = mountEstanteria(root, m);
    /* el botón pulsado ya no existe: el foco va al siguiente «Seguir leyendo» o,
       si no quedan marcapáginas, al principio de la barra */
    const destino = root.querySelector('.es-seguir .es-seguir-btn') || root.querySelector('#hubSearchBtn');
    if(destino && destino.focus) destino.focus();
  });
  return limpiar;
}
