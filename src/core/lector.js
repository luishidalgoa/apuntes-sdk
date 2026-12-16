/* Lector: la superficie donde se abren el texto literal de un artículo y las
   referencias en modo panel. Es UNA hoja superpuesta (en móvil, a pantalla
   completa) con su propio rastro: seguir una referencia desde dentro apila, y
   Atrás desapila. La página de detrás no se recoloca ni se desplaza.

   Historial: cada nivel abierto es una entrada `history.pushState` con la MISMA
   URL y `{__lector: n}`. Atrás dispara `popstate` sin `hashchange`, así que el
   router por hash no se entera. Al cerrar por cualquier otro medio se retroceden
   esas entradas con `history.go(-n)`: no queda ninguna colgando. Si `pushState`
   no existe o lanza, el lector funciona igual, solo que sin Atrás.

   Subrayados: el cuerpo de cada artículo va dentro de su `[data-ft-key]` y tiene
   el MISMO textContent que el panel de texto literal de versiones anteriores
   (incluida la etiqueta `.ft-tag`, oculta por CSS), porque lo guardado son
   posiciones de carácter. Lo que se añade dentro con texto lleva `data-hl-skip`. */
import { registerLayer } from './modal-stack.js';
import { bindFullTextHighlighting, applyLiteralHighlights, toggleHighlight, isHighlightOn } from './highlight.js';
import { resolveRef, resolveVerbatim, buildPanelContent, buildFullTextContent, externalFor,
         splitKey, ftParagraph, tagRows } from './panels.js';
import { linkify } from './render-tema.js';
import { temaById } from '../registry.js';
import { config, anchorId } from '../config.js';

let ctx = null;            // engine del tema activo
let root, hoja, rastro, atras, accSub, apsMovil, margen, texto, pliego, pie;
let abierto = false;
let pila = [];             // [{ kind:'ft'|'ref', key, scroll, label }]
let empujadas = 0;         // entradas propias en el historial
let origen = null;         // de dónde se abrió, en la página: { label, html, el }
let yDetras = 0;
let hashAlAbrir = '';
let disparador = null;
let viajando = null;       // history.go() propio en curso: qué hacer al llegar
let tViaje = null;
let enCola = null;
let vista = null;          // lo pintado: { partes, label, literal }

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sinHtml = (s) => String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const ICO = {
  lapiz: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4l6 6L10 20H4v-6z"/><path d="M11 7l6 6"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  atras: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'
};

export function setLectorContexto(c){ ctx = c; }
export function lectorAbierto(){ return abierto; }

/* ---------- qué se enseña para una clave ---------- */

/* Destino de una clave externa en el tema que la tiene, si ese tema está cargado. */
function enSuTema(ext, k){
  const t = temaById(ext.temaId);
  if(!t || !t.engine) return null;
  const num = k.slice(ext.prefix.length);
  const candidatas = [num].concat((config().externalPrefixes || []).map(p => p + num));
  for(const kk of candidatas){
    if(resolveRef(t.engine, kk)) return { c: t.engine, k: kk, temaId: t.id, titulo: ext.label };
  }
  return null;
}

/* Ancla, dentro de su tema, del artículo o apartado al que apunta una clave externa. */
function anclaExterna(ext, k){
  const num = k.slice(ext.prefix.length), dot = num.indexOf('.');
  return anchorId(dot === -1 ? num : num.slice(0, dot), dot === -1 ? null : num.slice(dot + 1));
}

/* Parte una apertura en piezas: artículos con texto literal (`lit`) y contenido
   de referencia sin literal (`ref`). Dos claves del mismo artículo se funden. */
export function partesDe(c0, kind, key){
  const k0 = String(key);
  const claves = k0.indexOf('multi:') === 0 ? k0.slice(6).split('|') : [k0];
  const out = [];
  for(const k of claves){
    if(k.indexOf('rel:') === 0){ out.push({ t: 'ref', key: k }); continue; }
    let c = c0, kk = k, temaId = null, etiqueta = null;
    const ext = externalFor(c0, k);
    if(ext && !(kind === 'ft' && resolveVerbatim(c0, k))){
      const d = enSuTema(ext, k);
      const v = d && resolveVerbatim(d.c, d.k);
      if(!v || !v.art.paragraphs){ out.push({ t: 'ref', key: k }); continue; }
      c = d.c; kk = d.k; temaId = d.temaId; etiqueta = ext;
    }
    const v = resolveVerbatim(c, kk);
    const literal = v && (kind === 'ft' || (v.art.paragraphs && resolveRef(c, kk)));
    if(!literal){ out.push({ t: kind === 'ft' ? 'nd' : 'ref', key: k }); continue; }
    let p = out.find(x => x.t === 'lit' && x.c === c && x.artNum === v.artNum);
    if(!p){
      p = { t: 'lit', c, temaId, ext: etiqueta, ancla: etiqueta ? anclaExterna(etiqueta, k) : null, artNum: v.artNum, art: v.art,
            paras: v.art.paragraphs || v.art.apartados || [{ text: v.art.text }], focos: [], claves: [] };
      out.push(p);
    }
    p.claves.push(kk);
    if(v.para){
      let i = p.paras.indexOf(v.para);
      if(i < 0) i = p.paras.findIndex(x => x.n != null && String(x.n) === String(v.para.n));
      if(i >= 0 && !p.focos.some(f => f.i === i)) p.focos.push({ i, ap: splitKey(kk, c.keySplit)[1] });
    }
  }
  return out;
}

/* Cuerpo de un artículo: mismo textContent que `buildFullTextContent(c, artNum).body`. */
export function cuerpoLiteral(p){
  return '<span class="ft-tag">Texto literal completo</span>'
    + p.paras.map((para, i) => '<div class="lx-ap' + (para.n != null && para.n !== '' ? ' lx-con-n' : '') + '" data-ap="' + i + '">' + ftParagraph(para) + '</div>').join('');
}

/* «Tu resumen»: lo redactado en `sections`, solo cuando el tema tiene la ley aparte. */
export function resumenDe(p){
  if(!p.art.paragraphs || p.c.source === p.c.sections) return null;
  const s = p.c.sections[p.artNum];
  if(!s) return null;
  const txt = (t, refs) => p.temaId ? t : linkify(t, refs);
  if(!s.apartados) return s.text ? { titulo: 'Tu resumen', html: '<p>' + txt(s.text, s.refs) + '</p>' } : null;
  let aps = s.apartados, titulo = 'Tu resumen';
  if(p.focos.length){
    const sel = [];
    for(const f of p.focos){
      const exacto = s.apartados.filter(a => String(a.n) === String(f.ap));
      const n = String(p.paras[f.i].n);
      (exacto.length ? exacto : s.apartados.filter(a => String(a.n) === n || (String(a.n).indexOf(n) === 0 && !/\d/.test(String(a.n).charAt(n.length)))))
        .forEach(a => { if(sel.indexOf(a) < 0) sel.push(a); });
    }
    if(sel.length){
      aps = sel;
      titulo = sel.length === 1 ? 'Tu resumen del apartado ' + sinHtml(sel[0].n) : 'Tu resumen de estos apartados';
    }
  }
  if(!aps.length) return null;
  return { titulo, html: aps.map(a => '<p>' + (aps.length > 1 ? '<b>' + a.n + '.</b> ' : '') + txt(a.text, a.refs) + '</p>').join('') };
}

const largo = (lab) => String(lab).replace(/^Art\.\s*/, 'Artículo ');
/* Hay temas cuyo `labelFor` da solo el número («161»): en el lector va con su «Art.». */
function etq(c, k){
  const l = sinHtml(c.labelFor(k));
  return /^\d/.test(l) && c.source[k] && c.source[k].paragraphs ? 'Art. ' + l : l;
}
function etiquetaDe(partes, kind, key){
  if(partes.length === 1){
    const p = partes[0];
    if(p.t === 'lit') return etq(p.c, p.artNum) + (p.focos.length === 1 && p.focos[0].ap != null ? ', apartado ' + p.focos[0].ap : '');
    if(p.t === 'nd') return 'No disponible';
    return sinHtml(buildPanelContent(ctx, p.key).title);
  }
  return partes.map(p => p.t === 'lit' ? etq(p.c, p.artNum) : sinHtml(buildPanelContent(ctx, p.key).title)).join(' · ');
}

/* Artículo anterior o siguiente, solo si existe con su texto literal. */
export function vecinoDe(p, d){
  const m = /^(.*?)(\d+)$/.exec(String(p.artNum));
  if(!m) return null;
  const k = m[1] + (Number(m[2]) + d);
  const art = p.c.source[k];
  if(!art || !art.paragraphs) return null;
  return { key: k, label: etq(p.c, k), titulo: sinHtml(art.title) };
}

/* De dónde viene quien pulsa: la línea de sus apuntes, con la referencia marcada. */
function origenDe(tag, kind){
  if(!tag || kind !== 'ref' || !tag.closest || !ctx) return null;
  const card = tag.closest('.card');
  const nombre = () => {
    const n = card && card.querySelector('.name, .label');
    return n ? sinHtml(n.textContent) : '';
  };
  let el = tag;
  if(tag.classList.contains('lec-ref') && card){
    const dentro = [...card.querySelectorAll('.puntos .ref-tag')].find(b => b.getAttribute('data-ref') === tag.getAttribute('data-ref'));
    if(dentro) el = dentro;
  }
  const bloque = el.classList.contains('rel-badge') || el.classList.contains('lec-ref') ? null : el.closest('.art, .apartado, li, td, .truco, .desc, p');
  let label = nombre();
  if(!bloque) return label ? { label, html: null, el: card } : null;
  const fila = el.closest('.art, .apartado');
  const num = fila && fila.querySelector('.anum, .ap-n');
  if(num){
    const k = num.getAttribute('data-ref');
    if(k){
      const [a, ap] = splitKey(k, ctx.keySplit);
      if(ctx.sections[k]) label = etq(ctx, k);
      else label = etq(ctx, a) + (ap != null ? ', apartado ' + ap : '');
    } else if(!label) label = sinHtml(num.textContent);
  }
  const idx = [...bloque.querySelectorAll('*')].indexOf(el);
  const clon = bloque.cloneNode(true);
  const marca = idx >= 0 ? clon.querySelectorAll('*')[idx] : null;
  if(marca) marca.textContent = '\u0001' + marca.textContent.replace(/^\s*→\s*/, '') + '\u0002';
  clon.querySelectorAll('.anum, .ap-n, .susp-tag, .note-btn, .mark-btn, .note-panel, .bm-tab, [hidden]').forEach(x => x.remove());
  clon.querySelectorAll('.ref-tag').forEach(b => { b.textContent = b.textContent.replace(/^\s*→\s*/, ''); });
  let t = clon.textContent.replace(/\s+/g, ' ').trim();
  const i = t.indexOf('\u0001');
  if(t.length > 300){
    const de = i < 0 ? 0 : Math.max(0, i - 150), a = de + 300;
    t = (de ? '…' : '') + t.slice(de, a) + (a < t.length ? '…' : '');
    if(t.indexOf('\u0001') >= 0 && t.indexOf('\u0002') < 0) t += '\u0002';
  }
  const html = esc(t).replace('\u0001', '<mark>').replace('\u0002', '</mark>');
  return { label: label || 'Tus apuntes', html: t ? html : null, el: bloque };
}

/* ---------- historial ---------- */
function empujar(){
  try {
    window.history.pushState(Object.assign({}, window.history.state || {}, { __lector: pila.length }), '');
    empujadas = pila.length;
  } catch(e){ /* sin historial: se cierra con los botones */ }
}
function viajar(delta, despues){
  viajando = despues || (() => {});
  clearTimeout(tViaje);
  /* Red por si el popstate no llega. Larga a propósito: con la página ocupada puede
     tardar, y dar el viaje por acabado antes de tiempo dejaría pasar otro go(). */
  tViaje = setTimeout(llegar, 4000);
  window.history.go(delta);
}
function llegar(){
  clearTimeout(tViaje);
  const f = viajando; viajando = null;
  if(f) f();
  if(enCola){ const c = enCola; enCola = null; c(); }
}
function alPop(ev){
  const d = (ev.state && ev.state.__lector) || 0;
  if(viajando){ llegar(); return; }
  if(abierto){
    if(d === 0){ empujadas = 0; ocultar(); return; }
    if(d < pila.length){ pila.length = d; empujadas = d; pintar(true); }
    return;
  }
  /* Adelante hacia un nivel ya cerrado, o una recarga con el lector abierto. */
  if(d > 0) window.history.go(-d);
}

/* ---------- abrir, apilar, cerrar ---------- */
export function abrirLector(kind, key, trigger){
  if(!ctx || !root) return;
  if(viajando){ enCola = () => abrirLector(kind, key, trigger); return; }
  const e = { kind, key: String(key), scroll: 0 };
  if(!abierto){
    origen = origenDe(trigger, kind);
    disparador = trigger || null;
    pila = [e];
    empujadas = 0;
    mostrar();
    if(trigger && trigger.classList) trigger.classList.add('active');
  } else {
    pila[pila.length - 1].scroll = texto.scrollTop;
    pila.push(e);
  }
  empujar();
  pintar(false);
}

/* Vuelve al nivel `n` del rastro (1 = el primero abierto). */
function irANivel(n){
  if(viajando || n >= pila.length) return;   // un go() en curso: otro retrocedería de más
  if(n <= 0){ cerrarLector(); return; }
  const fin = () => { if(!abierto) return; pila.length = n; if(empujadas) empujadas = n; pintar(true); };
  if(empujadas === pila.length) viajar(n - pila.length, fin);
  else fin();
}

export function cerrarLector(despues){
  if(!abierto){ if(typeof despues === 'function') despues(); return; }
  if(viajando){ enCola = () => cerrarLector(despues); return; }
  const n = empujadas;
  ocultar();
  empujadas = 0;
  if(n > 0) viajar(-n, typeof despues === 'function' ? despues : null);
  else if(typeof despues === 'function') despues();
}

function volverALaLinea(){
  const o = origen;
  cerrarLector(() => {
    if(!o || !o.el || !o.el.isConnected) return;
    let el = o.el;
    if(!el.getClientRects().length) el = el.closest('.card') || el;
    const r = el.getBoundingClientRect();
    if(r.top < 80 || r.bottom > window.innerHeight - 20) el.scrollIntoView({ behavior: 'instant', block: 'center' });
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1700);
  });
}

function mostrar(){
  abierto = true;
  yDetras = window.scrollY || 0;
  hashAlAbrir = window.location.hash;
  const de = document.documentElement;
  if(window.innerWidth - de.clientWidth > 0) de.style.scrollbarGutter = 'stable';
  de.style.overflow = 'hidden';
  document.body.classList.add('lector-abierto');
  const v = document.getElementById('view');
  if(v) v.inert = true;
  root.hidden = false;
}

function ocultar(){
  if(!abierto) return;
  abierto = false;
  root.hidden = true;
  const de = document.documentElement;
  de.style.overflow = '';
  de.style.scrollbarGutter = '';
  document.body.classList.remove('lector-abierto');
  const v = document.getElementById('view');
  if(v) v.inert = false;
  if(window.location.hash === hashAlAbrir && Math.abs((window.scrollY || 0) - yDetras) > 1) window.scrollTo({ top: yDetras, behavior: 'instant' });
  if(disparador){
    if(disparador.classList) disparador.classList.remove('active');
    if(disparador.isConnected && disparador.focus){ try { disparador.focus({ preventScroll: true }); } catch(e){} }
  }
  disparador = null;
  pila = []; origen = null; vista = null;
  pliego.innerHTML = ''; margen.innerHTML = '';
}

/* ---------- pintar ---------- */
function pintar(restaurar){
  const e = pila[pila.length - 1];
  const partes = partesDe(ctx, e.kind, e.key);
  const label = etiquetaDe(partes, e.kind, e.key);
  e.label = label;
  const literal = partes.filter(p => p.t === 'lit');
  const uno = partes.length === 1 && literal.length === 1 ? literal[0] : null;
  vista = { partes, literal, uno };

  /* texto */
  let h = '';
  if(uno) h += '<div class="lx-fijo" aria-hidden="true"><b>' + esc(largo(etq(uno.c, uno.artNum))) + '</b><i>' + esc(sinHtml(uno.art.title)) + '</i></div>';
  partes.forEach((p, n) => {
    if(p.t === 'lit'){
      const lab = etq(p.c, p.artNum), tit = sinHtml(p.art.title);
      h += '<article class="lx-art" data-parte="' + n + '">'
        + '<p class="lx-norma"><span>Texto literal</span>' + (p.ext ? '<span>' + esc(p.ext.label) + '</span>' : '') + '</p>'
        + '<h2 class="lx-h">' + esc(largo(lab)) + '</h2>'
        + (tit && tit !== lab ? '<p class="lx-rub">' + p.art.title + '</p>' : '')
        + '<div class="ft-sec">' + cuerpoLiteral(p) + '</div>';
      const s = resolveRef(p.c, p.claves[0]);
      const tags = s ? (s.ap && s.ap.tags ? s.ap : (!s.ap && s.art.tags ? s.art : null)) : null;
      if(tags && p.c.specialTags) h += '<div id="infoPanel" class="lx-tags sp-body">' + tagRows(p.c, tags) + '</div>';
      if(p.ext) h += '<p class="lx-ir"><a href="#/tema/' + esc(p.ext.temaId) + '/' + esc(p.ancla) + '">Abrir en ' + esc(p.ext.label) + ' →</a></p>';
      h += '</article>';
    } else if(p.t === 'nd'){
      h += '<article class="lx-art">' + buildFullTextContent(ctx, p.key).body + '</article>';
    } else {
      const cont = buildPanelContent(ctx, p.key);
      h += '<article class="lx-art lx-ref" data-parte="' + n + '"><h2 class="lx-h lx-h-ref">' + cont.title + '</h2>'
        + '<div id="infoPanel" class="sp-body">' + cont.body + '</div></article>';
    }
  });
  pliego.innerHTML = h;

  /* subrayados, focos y «comparar con mi resumen» */
  let primerFoco = null;
  pliego.querySelectorAll('article[data-parte]').forEach(art => {
    const p = partes[Number(art.getAttribute('data-parte'))];
    if(!p || p.t !== 'lit') return;
    const sec = art.querySelector('.ft-sec');
    sec.setAttribute('data-ft-key', p.artNum);
    applyLiteralHighlights(sec, p.artNum, { temaId: p.temaId, resolver: (k) => resolveVerbatim(p.c, k) });
    const aps = sec.querySelectorAll('.lx-ap');
    p.focos.forEach((f, j) => {
      const el = aps[f.i];
      if(!el) return;
      el.classList.add('lx-foco');
      if(!j) el.setAttribute('data-aviso', e.kind === 'ref' ? 'Aquí apunta la referencia' : 'El apartado que has abierto');
      if(!primerFoco) primerFoco = { el, i: f.i };
    });
    const res = resumenDe(p);
    if(res){
      const d = document.createElement('details');
      d.className = 'lx-comparar';
      d.setAttribute('data-hl-skip', '');
      d.innerHTML = '<summary>Comparar con mi resumen</summary><div>' + res.html + '</div>';
      const donde = p.focos.length ? aps[p.focos[0].i] : null;
      if(donde) donde.appendChild(d); else art.appendChild(d);
    }
  });

  /* margen */
  let m = '';
  if(origen && (origen.html || origen.label)){
    m += '<section><h3>Venías leyendo</h3><div class="lx-venias"><div class="lx-venias-a">' + esc(origen.label) + '</div>'
      + (origen.html ? '<p>' + origen.html + '</p>' : '')
      + '<button type="button" class="lx-linea">Volver a esa línea</button></div></section>';
  }
  for(const p of literal){
    const conN = p.paras.map((x, i) => ({ x, i })).filter(o => o.x.n != null && o.x.n !== '');
    if(conN.length < 2) continue;
    m += '<section><h3>Apartados del ' + esc(etq(p.c, p.artNum).replace(/^Art\./, 'art.')) + '</h3><ol class="lx-ind">'
      + conN.map(o => {
        const t = sinHtml(o.x.text), corto = t.length > 48 ? t.slice(0, 46).replace(/\s+\S*$/, '') + '…' : t;
        return '<li><button type="button" data-parte="' + partes.indexOf(p) + '" data-ir-ap="' + o.i + '"' + (p.focos.some(f => f.i === o.i) ? ' class="lx-aqui" aria-current="true"' : '') + '><i>' + esc(sinHtml(o.x.n)) + '</i><span>' + esc(corto) + '</span></button></li>';
      }).join('') + '</ol></section>';
  }
  for(const p of literal){
    const res = resumenDe(p);
    if(res) m += '<section class="lx-res"><h3>' + esc(res.titulo + (literal.length > 1 ? ' · ' + etq(p.c, p.artNum) : '')) + '</h3>' + res.html + '</section>';
  }
  margen.innerHTML = m;
  hoja.classList.toggle('lx-sin-margen', !m);

  /* apartados en móvil */
  let am = '';
  if(uno){
    const conN = uno.paras.map((x, i) => ({ x, i })).filter(o => o.x.n != null && o.x.n !== '');
    if(conN.length > 1) am = '<span class="lx-aps-t">Apartado</span><div class="lx-aps-nums">'
      + conN.map(o => '<button type="button" data-parte="0" data-ir-ap="' + o.i + '"' + (uno.focos.some(f => f.i === o.i) ? ' class="lx-aqui" aria-current="true"' : '') + '>' + esc(sinHtml(o.x.n)) + '</button>').join('') + '</div>';
  }
  apsMovil.innerHTML = am;
  hoja.classList.toggle('lx-con-aps', !!am || literal.length > 0);
  hoja.classList.toggle('lx-literal', literal.length > 0);

  /* rastro */
  const pasos = [{ t: 'Tus apuntes', a: 'cerrar' }];
  if(origen) pasos.push({ t: origen.label, a: 'linea' });
  pila.forEach((x, i) => { if(i < pila.length - 1) pasos.push({ t: x.label, a: 'nivel', n: i + 1 }); });
  rastro.innerHTML = pasos.map(s => '<button type="button" data-paso="' + s.a + '"' + (s.n ? ' data-n="' + s.n + '"' : '') + '>' + esc(s.t) + '</button><s aria-hidden="true">›</s>').join('')
    + '<b aria-current="location">' + esc(label) + '</b>';
  const previo = pila.length > 1 ? pila[pila.length - 2].label : (origen ? origen.label : null);
  atras.innerHTML = ICO.atras + '<span><small>' + (previo ? 'Venías de' : 'Volver a') + '</small><span class="lx-atras-t">' + esc(previo || 'Tus apuntes') + '</span></span>';
  root.setAttribute('aria-label', label);

  /* pie */
  const boton = (cls, v, d) => v
    ? '<button type="button" class="' + cls + '" data-vecino="' + esc(v.key) + '" aria-label="' + (d < 0 ? 'Artículo anterior: ' : 'Artículo siguiente: ') + esc(v.label) + '">'
      + '<span class="lx-fl" aria-hidden="true">' + (d < 0 ? '←' : '→') + '</span><b>' + esc(v.label) + '</b><span class="lx-vt">' + esc(v.titulo) + '</span><b class="lx-vn" aria-hidden="true">' + esc(v.label.replace(/^Art\.\s*/, '')) + '</b></button>'
    : '<span></span>';
  const ant = uno && uno.art.paragraphs ? vecinoDe(uno, -1) : null;
  const sig = uno && uno.art.paragraphs ? vecinoDe(uno, 1) : null;
  pie.innerHTML = boton('lx-ant', ant, -1) + '<button type="button" class="lx-volver">Volver a mis apuntes</button>' + boton('lx-sig', sig, 1);
  if(uno && uno.temaId) pie.querySelectorAll('[data-vecino]').forEach(b => b.setAttribute('data-prefijo', uno.ext.prefix));

  sincronizarSubrayar();

  /* dónde se abre: su inicio, el apartado citado o donde se dejó */
  texto.scrollTop = 0;
  if(restaurar) texto.scrollTop = e.scroll || 0;
  else if(primerFoco && primerFoco.i > 0) llevarA(primerFoco.el);
  try { texto.focus({ preventScroll: true }); } catch(err){}
}

function llevarA(el){
  const fijo = pliego.querySelector('.lx-fijo');
  const tapa = fijo && fijo.offsetParent ? fijo.offsetHeight : 0;
  texto.scrollTop += el.getBoundingClientRect().top - texto.getBoundingClientRect().top - tapa - 14;
}

function sincronizarSubrayar(){
  if(accSub) root.querySelectorAll('.lx-sub').forEach(b => b.setAttribute('aria-pressed', isHighlightOn() ? 'true' : 'false'));
}

/* ¿Puede desplazarse algo entre `t` y la hoja en esa dirección? */
function puedeDesplazar(t, dy){
  for(let n = t && t.nodeType === 3 ? t.parentElement : t; n && n !== root; n = n.parentElement){
    if(n.scrollHeight <= n.clientHeight + 1) continue;
    const o = window.getComputedStyle(n).overflowY;
    if(o !== 'auto' && o !== 'scroll') continue;
    if(dy < 0 ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1) return true;
  }
  return false;
}
function desplazaEnX(t){
  for(let n = t && t.nodeType === 3 ? t.parentElement : t; n && n !== root; n = n.parentElement){
    if(n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(window.getComputedStyle(n).overflowX)) return true;
  }
  return false;
}

/* ---------- montaje único ---------- */
export function mountLector(shell){
  shell.insertAdjacentHTML('beforeend', `
<div id="lector" class="lx" role="dialog" aria-modal="true" aria-label="Lector" hidden>
  <div class="lx-velo"></div>
  <div class="lx-hoja">
    <header class="lx-cab">
      <nav class="lx-rastro" aria-label="Por dónde has venido"></nav>
      <button type="button" class="lx-atras"></button>
      <div class="lx-acc">
        <button type="button" class="lx-sub lx-sub-cab" aria-pressed="false">${ICO.lapiz}<span>Subrayar</span></button>
        <button type="button" class="lx-cerrar">${ICO.x}<span>Cerrar</span><kbd aria-hidden="true">Esc</kbd></button>
      </div>
    </header>
    <nav class="lx-aps-movil" aria-label="Apartados del artículo">
      <div class="lx-aps-lista"></div>
      <button type="button" class="lx-sub" aria-pressed="false">${ICO.lapiz}<span>Subrayar</span></button>
    </nav>
    <div class="lx-cuerpo">
      <aside class="lx-margen"></aside>
      <div class="lx-texto" tabindex="-1"><div id="fullTextPanel" class="lx-pliego"></div></div>
    </div>
    <footer class="lx-pie"></footer>
  </div>
</div>`);
  root = shell.querySelector('#lector');
  hoja = root.querySelector('.lx-hoja');
  rastro = root.querySelector('.lx-rastro');
  atras = root.querySelector('.lx-atras');
  accSub = root.querySelector('.lx-sub');
  apsMovil = root.querySelector('.lx-aps-lista');
  margen = root.querySelector('.lx-margen');
  texto = root.querySelector('.lx-texto');
  pliego = root.querySelector('.lx-pliego');
  pie = root.querySelector('.lx-pie');

  bindFullTextHighlighting(pliego);

  root.addEventListener('click', (ev) => {
    const t = ev.target;
    const tag = t.closest('.ref-tag, .susp-tag, .rel-badge');
    if(tag){ ev.preventDefault(); ev.stopPropagation(); abrirLector('ref', tag.getAttribute('data-ref'), tag); return; }
    const a = t.closest('a[href^="#/"]');
    if(a){
      ev.preventDefault();
      const destino = a.getAttribute('href');
      cerrarLector(() => { window.location.hash = destino; });
      return;
    }
    if(t.closest('.lx-cerrar, .lx-volver')){ cerrarLector(); return; }
    if(t.closest('.lx-sub')){ toggleHighlight(); sincronizarSubrayar(); return; }
    if(t.closest('.lx-linea')){ volverALaLinea(); return; }
    /* El segundo clic de un doble clic cae sobre un rastro ya repintado. */
    if(ev.detail > 1 && t.closest('.lx-atras, [data-paso]')) return;
    if(t.closest('.lx-atras')){ if(pila.length > 1) irANivel(pila.length - 1); else if(origen) volverALaLinea(); else cerrarLector(); return; }
    const paso = t.closest('[data-paso]');
    if(paso){
      const q = paso.getAttribute('data-paso');
      if(q === 'cerrar') cerrarLector();
      else if(q === 'linea') volverALaLinea();
      else irANivel(Number(paso.getAttribute('data-n')));
      return;
    }
    const ap = t.closest('[data-ir-ap]');
    if(ap){
      const art = pliego.querySelector('article[data-parte="' + ap.getAttribute('data-parte') + '"]');
      const el = art && art.querySelector('.lx-ap[data-ap="' + ap.getAttribute('data-ir-ap') + '"]');
      if(!el) return;
      root.querySelectorAll('[data-ir-ap]').forEach(b => {
        const es = b.getAttribute('data-parte') === ap.getAttribute('data-parte') && b.getAttribute('data-ir-ap') === ap.getAttribute('data-ir-ap');
        b.classList.toggle('lx-aqui', es);
        if(es) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
      pliego.querySelectorAll('.lx-foco').forEach(x => { if(x !== el){ x.classList.remove('lx-foco'); x.removeAttribute('data-aviso'); } });
      el.classList.add('lx-foco');
      llevarA(el);
      return;
    }
    const v = t.closest('[data-vecino]');
    if(v){
      if(viajando) return;
      pila[pila.length - 1] = { kind: 'ft', key: (v.getAttribute('data-prefijo') || '') + v.getAttribute('data-vecino'), scroll: 0 };
      if(v.hasAttribute('data-prefijo')) pila[pila.length - 1].kind = 'ref';
      pintar(false);
    }
  });

  /* La rueda y el dedo no salen del lector: si lo que hay debajo del puntero no
     puede desplazarse más en esa dirección, el gesto se para aquí. */
  root.addEventListener('wheel', (ev) => {
    if(ev.ctrlKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    if(!puedeDesplazar(ev.target, ev.deltaY)) ev.preventDefault();
  }, { passive: false });
  let ty = 0, tx = 0;
  root.addEventListener('touchstart', (ev) => {
    if(ev.touches.length === 1){ ty = ev.touches[0].clientY; tx = ev.touches[0].clientX; }
  }, { passive: true });
  root.addEventListener('touchmove', (ev) => {
    if(ev.touches.length !== 1 || !ev.cancelable) return;
    const y = ev.touches[0].clientY, x = ev.touches[0].clientX, dy = ty - y, dx = tx - x;
    ty = y; tx = x;
    if(!dy && !dx) return;
    if(Math.abs(dx) > Math.abs(dy) && desplazaEnX(ev.target)) return;
    if(!puedeDesplazar(ev.target, dy)) ev.preventDefault();
  }, { passive: false });

  /* Con el lector abierto, los atajos de la página (buscar) no actúan. */
  document.addEventListener('keydown', (ev) => {
    if(!abierto) return;
    const k = String(ev.key).toLowerCase();
    if((k === 'k' && (ev.ctrlKey || ev.metaKey)) || k === '/'){ ev.stopPropagation(); if(k === 'k') ev.preventDefault(); }
  }, true);

  /* El foco no sale del lector mientras está abierto. La paleta del subrayador y sus
     ajustes viven fuera de él y forman parte del recorrido cuando están a la vista. */
  document.addEventListener('keydown', (ev) => {
    if(!abierto || ev.key !== 'Tab' || ev.ctrlKey || ev.altKey || ev.metaKey) return;
    const zonas = [root, shell.querySelector('#hlSettings.open'), shell.querySelector('#hlPalette:not([hidden])')].filter(Boolean);
    const lista = zonas.flatMap(z => [...z.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')])
      .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length && window.getComputedStyle(el).visibility !== 'hidden');
    if(!lista.length) return;
    const a = document.activeElement, atrasT = ev.shiftKey;
    let i = lista.indexOf(a);
    if(i >= 0) i = (i + (atrasT ? -1 : 1) + lista.length) % lista.length;
    else if(a && root.contains(a)){
      const sig = lista.findIndex(el => a.compareDocumentPosition(el) & 4);
      i = atrasT ? ((sig < 0 ? lista.length : sig) - 1 + lista.length) % lista.length : Math.max(sig, 0);
    } else i = atrasT ? lista.length - 1 : 0;
    ev.preventDefault();
    lista[i].focus();
  }, true);

  window.addEventListener('popstate', alPop);
  /* Cambio de ruta por fuera del lector: se cierra sin tocar el historial. */
  window.addEventListener('hashchange', () => {
    if(abierto && window.location.hash !== hashAlAbrir){ empujadas = 0; ocultar(); }
  });
  if(typeof MutationObserver !== 'undefined' && document.body){
    new MutationObserver(() => { if(abierto) sincronizarSubrayar(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  try {
    const st = window.history && window.history.state;
    if(st && st.__lector > 0) window.history.go(-st.__lector);
  } catch(e){}

  registerLayer({ isOpen: () => abierto, close: () => cerrarLector(), priority: 22 });   // por encima del modo subrayar (20): «Cerrar Esc» cierra
}
