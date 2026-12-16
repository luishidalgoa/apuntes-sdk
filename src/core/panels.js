/* Paneles singleton del shell:
   - #infoPanel  (derecha): detalle de una referencia cruzada o etiqueta.
   - #fullTextPanel (izquierda): texto fuente de la sección/apartado.
   - #backBtn: volver al punto anterior tras un salto.
   Toda la resolución de claves se parametriza por el "contexto de tema" activo
   (engine del manifiesto): keySplit ('first'|'last') decide por qué punto se
   parte la clave, y sourceDigitFallback permite mapear un apartado como '1a' al
   párrafo '1' del texto fuente. Cada tema declara su estrategia. */

import { linkify } from './render-tema.js';
import { registerLayer } from './modal-stack.js';
import { anchorId } from '../config.js';
import { listData as ftListData } from './enum-list.js';
import { bindFullTextHighlighting, applyFullTextHighlights } from './highlight.js';

const BREAKPOINT = 1300;

let ctx = null;          // contexto del tema activo (null fuera de vistas de tema)
let refMode = 'panel';
try{ refMode = localStorage.getItem('ce-ref-mode') || 'panel'; }catch(e){}

let panel, panelTitle, panelBody;
let ftPanel, ftTitle, ftBody;
let backBtn;
let activeTag = null;
let lastScrollY = null;
let backBtnTimer = null;

export function setTemaContext(c){ ctx = c; }
export function getRefMode(){ return refMode; }

/* ---------- resolución (pura, reutilizable por el preview del examen) ---------- */
export function splitKey(key, mode){
  const k = String(key);
  const idx = mode === 'last' ? k.lastIndexOf('.') : k.indexOf('.');
  return idx === -1 ? [k, null] : [k.slice(0, idx), k.slice(idx + 1)];
}

export function resolveRef(c, key){
  const [artNum, apN] = splitKey(key, c.keySplit);
  const art = c.sections[artNum];
  if(!art) return null;
  let ap = null;
  if(apN && art.apartados) ap = art.apartados.find(a => String(a.n) === apN) || null;
  return { art, artNum, ap };
}

export function resolveVerbatim(c, key){
  const [artNum, apN] = splitKey(key, c.keySplit);
  const art = c.source[artNum];
  const buscar = (art) => {
    if(!apN) return null;
    let paraKey = apN;
    if(c.sourceDigitFallback){
      const digitMatch = apN.match(/^[0-9]+/);
      paraKey = digitMatch ? digitMatch[0] : apN;
    }
    let para = (art.paragraphs || []).find(p => String(p.n) === paraKey) || null;
    /* Sin `paragraphs` (temas técnicos): el apartado redactado hace de texto. */
    if(!para && !art.paragraphs && art.apartados){
      const ap = art.apartados.find(a => String(a.n) === paraKey);
      if(ap) para = { n: ap.n, text: ap.text };
    }
    return para;
  };
  if(art){
    const para = buscar(art);
    if(!apN || para) return { art, artNum, para: para || null };
  }
  /* Clave entera como respaldo: en los temas sin texto literal aparte (source ===
     sections) una clave con punto («X.1») puede ser una sección, no
     «artículo.apartado». Solo si el apartado no se resuelve: «artículo.apartado»
     manda sobre una sección homónima (igual que resolveRef). */
  if(c.source[key]) return { art: c.source[key], artNum: String(key), para: null };
  if(!art) return null;
  return { art, artNum, para: null };
}

/* Etiquetas especiales de un apartado (genérico). El tema declara en
   engine.specialTags un mapa kind → { pill, text }; el SDK no conoce ninguna
   etiqueta concreta: pill y texto los aporta siempre la app. */
function tagRows(c, ap){
  if(!ap.tags || !c.specialTags) return '';
  return ap.tags.map(kind => {
    const t = c.specialTags[kind];
    if(!t) return '';
    return '<div class="sp-row"><span class="sp-pill ' + kind + '">' + t.pill + '</span>'
      + '<p>' + t.text + (ap.tagNote ? ' <b>' + ap.tagNote + '.</b>' : '') + '</p></div>';
  }).join('');
}

/* `external` admite UN destino (objeto) o VARIOS (lista). Cada destino tiene su
   prefijo (T1-, T3-…): se usa el primero cuyo prefijo case con la clave. */
import { ampliadorasDe, ampliadasDe } from './relations.js';

export function externalsOf(c){ return c && c.external ? [].concat(c.external) : []; }
export function externalFor(c, k){
  return externalsOf(c).find(e => String(k).indexOf(e.prefix) === 0) || null;
}

/* Título legible de una clave de referencia (sección del tema, o externa). */
function titleOfKey(c, k){
  const resolved = resolveRef(c, k);
  if(resolved) return c.labelFor(resolved.artNum) + ' · ' + resolved.art.title;
  const ext = externalFor(c, k);
  if(ext){
    const num = k.slice(ext.prefix.length);
    return ext.label + ' · ' + (ext.map[num.split('.')[0]] || ('artículo ' + num));
  }
  return k;
}

/* Varios destinos en un mismo texto («arts. 9.2, 10, 14 y 49»): un panel con el
   contenido de cada uno, separados. Clave: `multi:K1|K2|…`. */
function multiContent(c, keys){
  const parts = keys.map(sk => buildPanelContent(c, sk));
  return {
    title: parts.length + ' referencias',
    kind: 'ref',
    body: parts.map(p => '<h4 class="rp-h">' + p.title + '</h4>' + p.body).join('<hr class="rp-sep">')
  };
}

/* Badge de relación de una tarjeta. Clave: `rel:in:<k>` (← ampliada por…) o
   `rel:out:<k>` (→ amplía a…). Cada elemento de la lista es una clave normal:
   al pulsarlo abre su propio panel. */
function relContent(c, spec){
  const cut = spec.indexOf(':');
  const entrada = spec.slice(0, cut) === 'in';
  const key = spec.slice(cut + 1);
  const otras = entrada ? ampliadorasDe(c, key) : ampliadasDe(c, key);
  return {
    title: entrada ? 'Ampliada por' : 'Amplía a',
    kind: 'ref',
    body: '<p><b>' + titleOfKey(c, key) + '</b> ' + (entrada ? 'es ampliado por:' : 'amplía a:') + '</p>'
      + '<ul class="rel-list">' + otras.map(k =>
        '<li><button class="ref-tag" data-ref="' + k + '" type="button">' + (entrada ? '← ' : '→ ') + titleOfKey(c, k) + '</button></li>').join('')
      + '</ul>'
  };
}

export function buildPanelContent(c, key){
  const k = String(key);
  if(k.indexOf('multi:') === 0) return multiContent(c, k.slice(6).split('|'));
  if(k.indexOf('rel:') === 0) return relContent(c, k.slice(4));
  /* Referencia a OTRO tema (p.ej. T1-53.2 desde Tema 2): panel con enlace
     de navegación interna (antes abría el archivo del Tema 1 en otra pestaña). */
  const ext = externalFor(c, k);
  if(ext){
    const num = k.slice(ext.prefix.length);
    const dot = num.indexOf('.');
    const artNum = dot === -1 ? num : num.slice(0, dot);
    const apN = dot === -1 ? null : num.slice(dot + 1);
    const title = ext.map[artNum] || ('artículo ' + artNum);
    const anchor = anchorId(artNum, apN);
    return {
      title: num + ' · ' + ext.label,
      kind: 'ext',
      body: '<p><span class="sp-pill">Contenido de ' + ext.label + '</span></p>'
        + '<p><b>' + title + '</b> vive en ' + ext.label + ', no en este tema.</p>'
        + '<p><a class="btn small on" href="#/tema/' + ext.temaId + '/' + anchor + '">→ Abrir en ' + ext.label + '</a></p>'
    };
  }
  const resolved = resolveRef(c, key);
  if(!resolved){
    return { title: 'Fuera de este esquema', kind: 'ref', body: '<p>Este artículo no está cubierto todavía por ningún Tema del temario.</p>' };
  }
  const { art, artNum, ap } = resolved;
  const label = c.labelFor(artNum);
  let title, parts = [], kind = 'ref';
  if(ap){
    title = label + '.' + ap.n + ' · ' + art.title;
    parts.push('<p>' + linkify(ap.text, ap.refs) + '</p>');
    if(ap.tags && c.specialTags){ parts.push(tagRows(c, ap)); kind = 'susp'; }
  } else if(art.apartados){
    title = label + ' · ' + art.title;
    parts.push(art.apartados.map(a => '<p><b>' + a.n + '.</b> ' + linkify(a.text, a.refs) + '</p>').join(''));
  } else {
    title = label + ' · ' + art.title;
    parts.push('<p>' + linkify(art.text, art.refs) + '</p>');
    if(art.tags && c.specialTags){ parts.push(tagRows(c, { tags: art.tags })); kind = 'susp'; }
  }
  return { title, body: parts.join(''), kind };
}

/* Renderiza un párrafo del texto literal: párrafo normal, o intro + lista
   indentada si detecta una enumeración por letras/ordinales. */
function ftParagraph(p){
  const prefix = p.n ? ('<b>' + p.n + '.</b> ') : '';
  const list = ftListData(p.text || '');
  if(list){
    return ((list.intro || prefix) ? '<p class="ft-p">' + prefix + list.intro + '</p>' : '')
      + '<ol class="ft-abc">' + list.items.map(it => '<li><span class="ft-m">' + it.disp + '</span>' + it.text + '</li>').join('') + '</ol>';
  }
  return '<p class="ft-p">' + prefix + p.text + '</p>';
}

export function buildFullTextContent(c, key){
  /* Varios artículos en un mismo panel («Ver el texto literal» de una tarjeta con
     varias claves): cada uno con su título. Clave: `multi:K1|K2|…`. El cuerpo de cada
     artículo va solo dentro de su `[data-ft-key]`, idéntico al de su panel suelto: así
     los subrayados se leen y se guardan bajo la clave del artículo (highlight.js). */
  if(String(key).indexOf('multi:') === 0){
    const keys = String(key).slice(6).split('|');
    return {
      title: keys.map(k => c.labelFor(k)).join(' · '),
      body: keys.map(k => {
        const p = buildFullTextContent(c, k);
        return '<h4 class="ft-h">' + p.title + '</h4><div class="ft-sec" data-ft-key="'
          + String(k).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '">' + p.body + '</div>';
      }).join('')
    };
  }
  const resolved = resolveVerbatim(c, key);
  if(!resolved){
    return { title: 'No disponible', body: '<p class="ft-p">No tengo el texto literal de este artículo cargado en el esquema.</p>' };
  }
  const { art, artNum, para } = resolved;
  const label = c.labelFor(artNum);
  if(para){
    return {
      title: label + (para.n ? ('.' + para.n) : '') + ' · texto literal',
      body: '<span class="ft-tag">Texto literal</span>' + ftParagraph(para)
    };
  }
  return {
    title: label === art.title ? label : label + ' · ' + art.title,
    body: '<span class="ft-tag">Texto literal completo</span>'
      + (art.paragraphs || art.apartados || [{ text: art.text }]).map(ftParagraph).join('')
  };
}

/* ---------- apertura/cierre/posicionamiento ---------- */
function positionPanel(tag){
  if(window.innerWidth <= BREAKPOINT){ panel.style.top = ''; return; }
  const rect = tag.getBoundingClientRect();
  const panelH = panel.offsetHeight || 200;
  let top = rect.top - 10;
  top = Math.min(top, window.innerHeight - panelH - 16);
  top = Math.max(top, 16);
  panel.style.top = top + 'px';
}

export function openPanel(tag, key){
  if(!ctx) return;
  const content = buildPanelContent(ctx, key);
  panelTitle.textContent = content.title;
  panelBody.innerHTML = content.body;
  panel.classList.remove('mode-susp', 'mode-ref', 'mode-ext');
  panel.classList.add(content.kind === 'susp' ? 'mode-susp' : content.kind === 'ext' ? 'mode-ext' : 'mode-ref');
  panel.classList.add('open');
  document.body.classList.add('panel-open');
  if(activeTag) activeTag.classList.remove('active');
  if(tag){ tag.classList.add('active'); activeTag = tag; positionPanel(tag); }
}

export function closePanel(){
  panel.classList.remove('open');
  document.body.classList.remove('panel-open');
  if(activeTag){ activeTag.classList.remove('active'); activeTag = null; }
}

export function openFullText(key){
  if(!ctx) return;
  const content = buildFullTextContent(ctx, key);
  ftTitle.textContent = content.title;
  ftBody.innerHTML = content.body;
  applyFullTextHighlights(ftBody, key);   // reaplica los subrayados guardados de este artículo
  ftPanel.classList.add('open');
  document.body.classList.add('fulltext-open');
}

export function closeFullText(){
  ftPanel.classList.remove('open');
  document.body.classList.remove('fulltext-open');
}

function showBackBtn(){
  backBtn.classList.add('show');
  clearTimeout(backBtnTimer);
  backBtnTimer = setTimeout(() => backBtn.classList.remove('show'), 8000);
}

/* ---------- desarrollo de una tarjeta de lectura (`cuerpo: 'resumen-desarrollo'`) ----------
   Los apartados viven en el `.puntos` de la tarjeta, con `hidden` hasta que se piden. Abrir o
   cerrar es solo quitar o poner ese atributo (el texto no cambia, así que los subrayados
   guardados siguen en su sitio); el estado se refleja en `aria-expanded` de los botones. */
export function setDesarrollo(card, abierto){
  const puntos = card && [...card.children].find(x => x.classList.contains('puntos'));
  if(!puntos || !card.classList.contains('card--lec-desarrollo')) return false;
  puntos.toggleAttribute('hidden', !abierto);
  card.querySelectorAll('.lec-des').forEach(b => {
    b.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    if(!b.closest('.lec-des-fin')){
      const t = abierto ? 'Cerrar el desarrollo' : 'Ver el desarrollo';
      b.setAttribute('aria-label', t); b.setAttribute('title', t);
    }
  });
  return true;
}

/* ---------- salto a un ancla (modo Saltar, deep-links, preview) ---------- */
export function revealAnchor(id, { flash = true, saveReturn = false } = {}){
  // Por id de elemento (art-blocks, apartados, bandas) o, si no, por data-mark-id
  // (las tarjetas usan data-mark-id, no id) — así el Plan de estudio navega a ellas.
  const esc = (window.CSS && CSS.escape) ? CSS.escape(id) : String(id).replace(/["\\]/g, '\\$&');
  const el = document.getElementById(id) || document.querySelector('[data-mark-id="' + esc + '"]');
  if(!el) return false;
  const card = el.closest('.card');
  const det = card ? card.querySelector('.det, .arts-list') : null;
  const wasClosed = card && !card.classList.contains('open');
  /* Vista de lectura. El primer bloque con id de la tarjeta ES la tarjeta para
     quien llega de fuera (buscador, «Ir al tema», marcapáginas de la cabecera):
     se sube el título. Otro destino (un apartado) se centra. */
  const lec = card && card.classList.contains('card--lectura') ? card : null;
  /* Con cuerpo de resumen los apartados están ocultos: un ancla suya lleva a la tarjeta. Con
     desarrollo, toda ancla de dentro (buscador, enlace o referencia a la sección o a un
     apartado, marcapáginas) lo abre; el primer bloque se enseña desde el título y el resto,
     centrado. Llegar a la tarjeta por su `data-mark-id` (índice, rastro) no lo abre. */
  const desarrollo = !!lec && lec.classList.contains('card--lec-desarrollo');
  if(desarrollo && el.closest('.puntos[hidden]')) setDesarrollo(lec, true);
  const tapado = !desarrollo && !!lec && lec.classList.contains('card--lec-resumen') && !!el.closest('.puntos[hidden]');
  const aTarjeta = !!lec && (el === lec || tapado || el === lec.querySelector('.puntos [id]'));
  const destino = aTarjeta ? lec : el;
  if(saveReturn) lastScrollY = window.scrollY;
  const doScroll = () => {
    destino.scrollIntoView({ behavior: 'instant', block: destino === lec ? 'start' : 'center' });
    if(!flash) return;
    const flashEl = destino.closest('.art-block') || destino;
    flashEl.classList.add('flash');
    setTimeout(() => flashEl.classList.remove('flash'), 1700);
  };
  if(wasClosed && det){
    det.classList.add('no-anim');
    card.classList.add('open');
    void det.offsetHeight;
    doScroll();
    setTimeout(() => det.classList.remove('no-anim'), 50);
  } else {
    if(wasClosed) card.classList.add('open');
    doScroll();
  }
  if(saveReturn) showBackBtn();
  return true;
}

function jumpTo(tag, key){
  const k = String(key);
  if(externalFor(ctx, k)){ openPanel(tag, key); return; }
  const resolved = resolveRef(ctx, key);
  if(!resolved){ openPanel(tag, key); return; }
  const { artNum, ap } = resolved;
  const targetId = ap ? anchorId(artNum, ap.n) : anchorId(artNum);
  if(!revealAnchor(targetId, { saveReturn: true })) revealAnchor(anchorId(artNum), { saveReturn: true });
}

/* ---------- toggle segmentado Referencias [Panel | Saltar] (estado global) ----------
   Antes era un botón que ciclaba y había que adivinar el modo; ahora las dos
   opciones son visibles y se elige la que se quiere directamente. */
export function bindRefModeSegment(container, { signal } = {}){
  if(!container) return;
  const btns = [...container.querySelectorAll('.seg-btn')];
  const update = () => btns.forEach(b => b.classList.toggle('on', b.dataset.mode === refMode));
  update();
  btns.forEach(b => b.addEventListener('click', () => {
    if(refMode === b.dataset.mode) return;
    refMode = b.dataset.mode;
    try{ localStorage.setItem('ce-ref-mode', refMode); }catch(e){}
    update();
    if(refMode === 'jump') closePanel();
  }, { signal }));
}

/* ---------- montaje único en el shell ---------- */
export function mountPanels(shell){
  shell.insertAdjacentHTML('beforeend', `
<div id="infoPanel" role="dialog" aria-label="Detalle de la referencia">
  <div class="sp-head">
    <span class="sp-title">Título</span>
    <button class="sp-close" type="button" aria-label="Cerrar">✕</button>
  </div>
  <div class="sp-body"></div>
</div>
<div id="fullTextPanel" role="dialog" aria-label="Texto fuente">
  <div class="sp-head">
    <span class="sp-title">Título</span>
    <button class="sp-close" type="button" aria-label="Cerrar">✕</button>
  </div>
  <div class="sp-body"></div>
</div>
<button id="backBtn" type="button"><span>←</span> Volver</button>`);

  panel = shell.querySelector('#infoPanel');
  panelTitle = panel.querySelector('.sp-title');
  panelBody = panel.querySelector('.sp-body');
  ftPanel = shell.querySelector('#fullTextPanel');
  ftTitle = ftPanel.querySelector('.sp-title');
  ftBody = ftPanel.querySelector('.sp-body');
  bindFullTextHighlighting(ftBody);   // el "texto literal" también es subrayable (persistido)
  backBtn = shell.querySelector('#backBtn');

  panel.querySelector('.sp-close').addEventListener('click', closePanel);
  ftPanel.querySelector('.sp-close').addEventListener('click', closeFullText);
  backBtn.addEventListener('click', () => {
    if(lastScrollY != null) window.scrollTo({ top: lastScrollY, behavior: 'instant' });
    backBtn.classList.remove('show');
  });

  /* Delegación global de clicks (una sola vez; los selectores de T1 y T2 no
     colisionan porque solo hay una vista montada a la vez). */
  document.addEventListener('click', (e) => {
    const des = e.target.closest('.lec-des, .lec-des-ap');
    if(des){
      const card = des.closest('.card');
      if(des.classList.contains('lec-des-ap')){
        revealAnchor(des.getAttribute('data-ir'), { saveReturn: true });
      } else if(card){
        const abre = des.getAttribute('aria-expanded') !== 'true';
        setDesarrollo(card, abre);
        /* al cerrar desde el final, el pie vuelve a quedar a la vista y se lleva el foco
           (el botón pulsado acaba de ocultarse con el desarrollo) */
        if(!abre){
          const pie = [...card.children].find(x => x.classList.contains('lec-pie'));
          if(pie){
            const b = des.closest('.lec-des-fin') && pie.querySelector('.lec-des');
            if(b) b.focus({ preventScroll: true });
            pie.scrollIntoView({ block: 'nearest' });
          }
        }
      }
      e.stopPropagation();
      if(panel.classList.contains('open')) closePanel();
      if(ftPanel.classList.contains('open')) closeFullText();
      return;
    }
    const numEl = e.target.closest('.anum[data-ref], .art-num[data-ref], .art-hd-num[data-ref], .ap-n[data-ref], .lec-lit[data-ref], .lec-ap[data-ref]');
    if(numEl){
      e.stopPropagation();
      openFullText(numEl.getAttribute('data-ref'));
      if(panel.classList.contains('open')) closePanel();
      return;
    }
    const tag = e.target.closest('.ref-tag, .susp-tag, .rel-badge');
    if(tag){
      e.stopPropagation();
      if(ftPanel.classList.contains('open')) closeFullText();
      const key = tag.getAttribute('data-ref');
      if(refMode === 'jump'){ jumpTo(tag, key); return; }
      if(activeTag === tag){ closePanel(); return; }
      openPanel(tag, key);
      return;
    }
    // clicar la paleta de subrayado (vive fuera de los paneles) NO debe cerrarlos
    if(e.target.closest('.hl-palette, #hlPalette')) return;
    if(panel.classList.contains('open') && !panel.contains(e.target)) closePanel();
    if(ftPanel.classList.contains('open') && !ftPanel.contains(e.target)) closeFullText();
  });

  window.addEventListener('resize', () => { if(activeTag) positionPanel(activeTag); });

  registerLayer({ isOpen: () => ftPanel.classList.contains('open'), close: closeFullText, priority: 20 });
  registerLayer({ isOpen: () => panel.classList.contains('open'), close: closePanel, priority: 10 });
}
