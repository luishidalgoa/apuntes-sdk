/* Motor de render compartido. Ambos modos (bloques de sección desglosados y
   tarjetas curadas data-driven) consumen el "contexto de tema" (ctx) que aporta
   cada manifiesto:
     ctx = { sections, source, labelFor(key), keySplit:'first'|'last',
             sourceDigitFallback, specialTags?, external? } */
import { anchorId, config } from '../config.js';
import { listData } from './enum-list.js';
import { ampliadorasDe, ampliadasDe } from './relations.js';

export function linkify(text, refs){
  if(!refs || !text) return text;
  refs.forEach(r => {
    /* `rs` = varios destinos para el mismo texto: el panel los lista todos. */
    const key = r.rs && r.rs.length > 1 ? 'multi:' + r.rs.join('|') : (r.rs ? r.rs[0] : r.r);
    text = text.replace(r.t, '<button class="ref-tag" data-ref="' + key + '" type="button">→ ' + r.t + '</button>');
  });
  return text;
}

/* ---- Modo bloques: secciones con apartados desglosados y etiquetas ----
   Etiqueta especial (genérica): si el apartado/sección trae `tags` y el tema
   declara `specialTags`, se pinta un chip con icono + label corto. El SDK no
   conoce ninguna etiqueta concreta: icono y label los aporta siempre la app. */
export function specialTagChip(ctx, dataRef, holder){
  if(!holder.tags || !ctx.specialTags) return '';
  const defs = holder.tags.map(k => ctx.specialTags[k]).filter(Boolean);
  if(!defs.length) return '';
  const icon = defs[0].icon || '🏷';
  const labels = defs.map(d => d.chip).filter(Boolean).join(' · ');
  return '<button class="susp-tag" data-ref="' + dataRef + '" type="button" aria-label="Ver etiqueta"><span class="ico">' + icon + '</span>' + labels + '</button>';
}

/* Cuerpo de teoría: si el párrafo lleva una enumeración a) b) c)…, se trocea
   en lista. Tres cuidados que vienen del formato real:
     · Se trocea DESPUÉS de `linkify`, sobre el HTML ya generado. Hacerlo antes
       obligaría a repartir `refs` por ítem, y el marcador nunca cae dentro de
       una etiqueta con el contenido actual.
     · El contenedor pasa de `<span>` a `<div>` cuando hay lista: un `<ul>`
       dentro de un inline es anidamiento inválido y el navegador lo reordena.
       Sin lista se queda en `<span>`, para no cambiar lo que ya funciona.
     · La lista es COMPACTA, distinta de la del panel literal: aquí los ítems
       son resúmenes de una línea, no párrafos de ley. */
function cuerpoApartado(html, cls = 'ap-txt', pre = ''){
  const list = listData(html);
  if(!list) return '<span class="' + cls + '">' + pre + html + '</span>';
  return '<div class="' + cls + '">'
    + (pre || list.intro ? '<span class="ap-intro">' + pre + list.intro + '</span>' : '')
    + '<ol class="ap-abc">'
    + list.items.map(it => '<li><span class="ap-m">' + it.disp + '</span>' + it.text + '</li>').join('')
    + '</ol></div>';
}

export function renderArticleBlock(ctx, num){
  const art = ctx.sections[String(num)];
  if(!art) return '';
  let apsHtml, noAp = false;
  if(art.apartados){
    apsHtml = art.apartados.map(ap =>
      '<div class="apartado" id="' + anchorId(num, ap.n) + '"><button class="ap-n" data-ref="' + num + '.' + ap.n + '" type="button" title="Ver texto literal">' + ap.n + '</button><span class="ap-txt">' + linkify(ap.text, ap.refs) + '</span>' + specialTagChip(ctx, num + '.' + ap.n, ap) + '</div>'
    ).join('');
  } else {
    noAp = true;
    apsHtml = '<div class="apartado">' + cuerpoApartado(linkify(art.text, art.refs)) + specialTagChip(ctx, String(num), art) + '</div>';
  }
  return '<div class="art-block' + (noAp ? ' no-ap' : '') + '" id="' + anchorId(num) + '">'
    + '<div class="art-block-head"><button class="art-num" data-ref="' + num + '" type="button" title="Ver texto literal">' + num + '</button><span class="art-title">' + art.title + '</span></div>'
    + '<div class="apartados">' + apsHtml + '</div>'
    + '</div>';
}

export function renderSectionsInto(root, ctx, sections){
  for(const [containerId, nums] of Object.entries(sections)){
    const el = root.querySelector('#' + containerId);
    if(el) el.innerHTML = nums.map(n => renderArticleBlock(ctx, n)).join('');
  }
}

/* ---- Tema 2 (y temas futuros): tarjetas curadas data-driven ----
   `opts` (opcional, solo lo pasa la variante `texto-unico`):
     · plano: el número no es un botón (no hay texto literal al que llevar);
       se pinta un <span> con las mismas clases y el mismo texto.
     · sinCabecera: la cabecera nº+título se emite con `hidden` (la tarjeta ya
       dice de qué va y solo hay una clave). Sigue en el DOM por los subrayados. */
/* Solo en lectura (`opts.lectura`): atributos para maquetar los apartados cuyo
   «número» es en realidad un rótulo de texto («Los cuatro lenguajes») y que no caben
   en la columna del número. `repetido` = el propio texto ya empieza por ese rótulo,
   así que el número se puede ocultar. No cambia el textContent. */
const plano = (s) => String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
function atributosRotulo(label, cuerpo){
  const t = plano(label);
  if(t.length <= 3 || /^[\d.]+$/.test(t)) return '';
  return ' data-lec-rotulo="' + (plano(cuerpo).toLowerCase().startsWith(t.toLowerCase()) ? 'repetido' : '') + '"';
}

export function renderArtRow(ctx, key, opts){
  const art = ctx.sections[key];
  if(!art) return '';
  const o = opts || {};
  const label = ctx.labelFor(key);
  if(art.apartados){
    /* Cabecera por artículo (nº + título) para que dentro de un rango cada
       artículo se distinga; los apartados cuelgan debajo mostrando solo su nº. */
    const hdNum = o.plano
      ? '<span class="art-hd-num">' + label + '</span>'
      : '<button class="art-hd-num" data-ref="' + key + '" type="button" title="Ver texto literal">' + label + '</button>';
    const head = '<div class="art-hd"' + (o.sinCabecera ? ' hidden' : '')
      + (o.lectura && plano(label) === plano(art.title) ? ' data-lec-rep=""' : '') + '>'
      + hdNum
      + '<span class="art-hd-title">' + art.title + '</span></div>';
    const rows = art.apartados.map(ap => {
      const num = o.plano
        ? '<span class="anum">' + ap.n + '</span>'
        : '<button class="anum" data-ref="' + key + '.' + ap.n + '" type="button" title="Ver texto literal">' + ap.n + '</button>';
      return '<div class="art" id="' + anchorId(key, ap.n) + '"' + (o.lectura ? atributosRotulo(ap.n, ap.text) : '') + '>' + num + cuerpoApartado(linkify(ap.text, ap.refs), 'atxt') + '</div>';
    }).join('');
    return '<div class="art-group" id="' + anchorId(key) + '">' + head + rows + '</div>';
  }
  const num = o.plano
    ? '<span class="anum">' + label + '</span>'
    : '<button class="anum" data-ref="' + key + '" type="button" title="Ver texto literal">' + label + '</button>';
  return '<div class="art" id="' + anchorId(key) + '"' + (o.lectura ? atributosRotulo(label, art.title + '. ' + art.text) : '') + '>' + num + cuerpoApartado(linkify(art.text, art.refs), 'atxt', '<b>' + art.title + '.</b> ') + '</div>';
}

/* Formas de la tarjeta. Vocabulario CERRADO.
     · 'resumen-detalle' (por defecto): resumen visible + botón que despliega el
       «artículo» (pensada para Legislación: resumen → artículo → texto literal).
     · 'texto-unico': el contenido se ve UNA vez (los apartados, a la vista, sin
       botón); del resumen solo se deja la pregunta inicial. Para temas cuyo
       `source` es el mismo texto que `sections`.
     · 'lectura': `texto-unico` más `card--lectura`, `data-nivel` y el prefijo del
       `sig` en `<span class="sig-pref">`. Se maqueta en `styles/lectura.css`
       (capítulo de libro, sin cajas); el texto se ve siempre.
   Se elige con `engine.card.variante` (todo el tema) o `card.variante` (una
   tarjeta; es la vía de escape). Lo que deja de verse NO se borra: se queda en el
   DOM con `hidden`, porque los subrayados guardados son posiciones de carácter
   y dependen de que el texto de la tarjeta no cambie. */
const VARIANTES = ['resumen-detalle', 'texto-unico', 'lectura'];
const RE_CRITQ_ABRE = /^\s*<span\s+class\s*=\s*["'][^"']*\bcrit-q\b[^"']*["'][^>]*>/i;
/* Parte el resumen en [pregunta, resto]. La pregunta es el `<span class="crit-q">`
   inicial, con sus <span> anidados bien cerrados (se cuenta la profundidad en vez
   de cortar en el primer `</span>`). null si no empieza por una pregunta o si no
   cierra. */
function partePregunta(desc){
  const m = RE_CRITQ_ABRE.exec(desc);
  if(!m) return null;
  const re = /<(\/?)span\b[^>]*>/gi;
  re.lastIndex = m[0].length;
  let prof = 1, t;
  while((t = re.exec(desc))){
    prof += t[1] ? -1 : 1;
    if(prof === 0){
      const fin = t.index + t[0].length;
      return [desc.slice(0, fin), desc.slice(fin)];
    }
  }
  return null;
}

/* Cuerpo de la tarjeta en lectura: `engine.card.cuerpo` (todo el tema) o `card.cuerpo`
   (una tarjeta). Vocabulario CERRADO.
     · 'apartados' (por defecto): la lectura de siempre, con los apartados de `sections`.
     · 'resumen': para temas con la ley literal aparte. El cuerpo es el `desc` entero
       (con `extra`), los apartados se quedan en el DOM con `hidden` (subrayados, anclas)
       y al pie van los accesos al texto literal y las referencias que vivían en ellos.
     · 'resumen-desarrollo': como 'resumen', pero también para las tarjetas cuyos apartados SON
       el texto (`source` sin `paragraphs`, p. ej. `source === sections`). Una tarjeta con texto
       literal para todos sus `artNums` se pinta exactamente igual que con 'resumen'; las demás
       llevan al pie «Ver el desarrollo»: el botón despliega ahí mismo los apartados (que se
       pueden cerrar) y, por cada apartado, un acceso que los abre y va a él. */
const CUERPOS = ['apartados', 'resumen', 'resumen-desarrollo'];
const tieneLiteral = (ctx, k) => !!(ctx.source && ctx.source[k] && ctx.source[k].paragraphs);
/* ¿Puede esta tarjeta ir con cuerpo de resumen? '' si puede; si no, el motivo.
   `desarrollo`: la opción 'resumen-desarrollo', que no exige texto literal. */
function sinResumen(ctx, card, desarrollo){
  const d = card.desc == null ? '' : String(card.desc);
  const q = partePregunta(d);
  if(!plano(q ? q[1] : d)) return 'sin-desc';
  if(!desarrollo && !card.artNums.filter(k => ctx.sections[k]).every(k => tieneLiteral(ctx, k))) return 'sin-literal';
  return '';
}
const enAtributo = (s) => String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
  .replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/* Referencias (`.ref-tag`) que hay en un HTML: [clave, texto], en orden. */
function referenciasDe(html){
  const out = [];
  const re = /<button\b([^>]*)>([\s\S]*?)<\/button>/gi;
  let m;
  while((m = re.exec(html))){
    if(!/\bclass\s*=\s*["'][^"']*\bref-tag\b/.test(m[1])) continue;
    const r = /\bdata-ref\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(m[1]);
    if(r) out.push([r[1] != null ? r[1] : r[2], m[2].replace(/<[^>]*>/g, '').replace(/^\s*→\s*/, '').trim()]);
  }
  return out;
}
/* Rótulo de una referencia que pasa al pie. El texto del enlace se escribió para leerse
   dentro de su frase; suelto, un trozo como «y 8», «11.2» o «(76)» no dice a qué lleva:
   esos se rotulan con el destino. Lo que ya se entiende solo se deja como está. */
function rotuloReferencia(ctx, clave, texto){
  if(/^(art\.|artículo)\s*\d/i.test(texto)) return texto;
  if(/\p{L}{2,}/u.test(texto.replace(/(?<!\p{L})(arts?|artículos?|apartados?|letras?|bis|ter)(?!\p{L})/giu, ''))) return texto;
  const numeros = texto.match(/\d+(?:\.\d+)*/g) || [];
  const uno = (k) => {
    if(ctx.sections[k]) return [k, null];
    const i = ctx.keySplit === 'last' ? k.lastIndexOf('.') : k.indexOf('.');
    return i > 0 && ctx.sections[k.slice(0, i)] ? [k.slice(0, i), k.slice(i + 1)] : null;
  };
  const de = (k) => {
    const r = uno(k);
    if(r) return plano(ctx.labelFor(r[0])) + (r[1] != null ? '.' + r[1] : '');
    const ext = (ctx.external ? [].concat(ctx.external) : []).find(e => k.indexOf(e.prefix) === 0);
    return ext ? ext.label + ' · ' + k.slice(ext.prefix.length) : null;
  };
  if(clave.indexOf('multi:') === 0){
    const todos = clave.slice(6).split('|').map(de);
    return todos.every(Boolean) ? todos.join(' · ') : texto;
  }
  let lab = de(clave);
  if(!lab) return texto;
  /* La clave es del artículo entero pero el texto citaba un apartado suyo («arts. 7.2»). */
  const r = uno(clave);
  if(r && r[1] == null && numeros.length === 1){
    const num = (/(\d+)$/.exec(lab) || [])[1];
    if(num && numeros[0].indexOf(num + '.') === 0) lab += numeros[0].slice(num.length);
  }
  return lab;
}
/* Referencias salientes de los apartados ocultos que no estén ya a la vista. */
function refsDelPie(ctx, puntosHtml, visibleHtml){
  const vistas = new Set(referenciasDe(visibleHtml).map(r => r[0]));
  const refs = [];
  for(const [clave, texto] of referenciasDe(puntosHtml)){
    if(vistas.has(clave)) continue;
    vistas.add(clave);
    const rotulo = rotuloReferencia(ctx, clave, texto);
    refs.push('<button type="button" class="ref-tag lec-ref" data-ref="' + clave + '" data-lab="' + enAtributo(rotulo) + '" aria-label="Referencia: ' + enAtributo(rotulo) + '"></button>');
  }
  return refs.length ? '<div class="lec-refs" role="group" aria-label="Referencias" data-lab="Referencias">' + refs.join('') + '</div>' : '';
}
/* Pie de la tarjeta con cuerpo de resumen. Todo botones VACÍOS (el rótulo va por
   `data-lab` y lo pinta el CSS): un nodo de texto aquí contaría para los subrayados. */
function pieResumen(ctx, card, puntosHtml, visibleHtml){
  const claves = card.artNums.filter(k => tieneLiteral(ctx, k));
  const boton = (cls, ref, lab, aria) => '<button type="button" class="' + cls + '" data-ref="' + enAtributo(ref) + '"'
    + (lab != null ? ' data-lab="' + enAtributo(lab) + '"' : '') + ' aria-label="' + enAtributo(aria) + '" title="' + enAtributo(aria) + '"></button>';
  let h = boton('lec-lit', claves.length > 1 ? 'multi:' + claves.join('|') : claves[0], null, 'Ver el texto literal');
  /* Acceso por apartado: los mismos destinos que los números de la lectura normal. */
  const filas = claves.map(k => {
    const aps = (ctx.sections[k] && ctx.sections[k].apartados) || [];
    if(!aps.length || (aps.length < 2 && claves.length < 2)) return '';
    const lab = claves.length > 1 ? ctx.labelFor(k) : 'Por apartado';
    return '<div class="lec-aps" role="group" data-lab="' + enAtributo(lab) + '" aria-label="Texto literal por apartado: ' + enAtributo(ctx.labelFor(k)) + '">'
      + aps.map(ap => boton('lec-ap', k + '.' + ap.n, ap.n, 'Texto literal: ' + ctx.labelFor(k) + ', apartado ' + plano(ap.n))).join('')
      + '</div>';
  }).join('');
  h += filas;
  h += refsDelPie(ctx, puntosHtml, visibleHtml);
  return '<div class="lec-pie">' + h + '</div>';
}

/* Pie de una tarjeta con desarrollo (`cuerpo: 'resumen-desarrollo'` sin texto literal). Botones
   VACÍOS, como en `pieResumen`. `.lec-des` despliega y cierra los apartados (que están en el
   `.puntos` de la propia tarjeta); `.lec-des-ap` los abre y va al apartado (`data-ir` = su id). */
function pieDesarrollo(ctx, card, puntosHtml, visibleHtml){
  const claves = card.artNums.filter(k => ctx.sections[k]);
  const boton = (cls, lab, aria, extra) => '<button type="button" class="' + cls + '"' + (lab != null ? ' data-lab="' + enAtributo(lab) + '"' : '')
    + ' aria-label="' + enAtributo(aria) + '" title="' + enAtributo(aria) + '"' + (extra || '') + '></button>';
  let h = boton('lec-des', null, 'Ver el desarrollo', ' aria-expanded="false"');
  h += claves.map(k => {
    const aps = (ctx.sections[k] && ctx.sections[k].apartados) || [];
    const lab = claves.length > 1 ? ctx.labelFor(k) : 'Por apartado';
    if(!aps.length){
      /* un punto de texto corrido: solo hace falta su acceso si hay varios artículos */
      return claves.length < 2 ? '' : '<div class="lec-aps" role="group" data-lab="' + enAtributo(lab) + '" aria-label="Desarrollo: ' + enAtributo(ctx.labelFor(k)) + '">'
        + boton('lec-des-ap', 'Ver', 'Ir a ' + ctx.labelFor(k) + ' en el desarrollo', ' data-ir="' + enAtributo(anchorId(k)) + '"') + '</div>';
    }
    if(aps.length < 2 && claves.length < 2) return '';
    return '<div class="lec-aps" role="group" data-lab="' + enAtributo(lab) + '" aria-label="Desarrollo por apartado: ' + enAtributo(ctx.labelFor(k)) + '">'
      + aps.map(ap => boton('lec-des-ap', ap.n, 'Ir a ' + ctx.labelFor(k) + ', apartado ' + plano(ap.n) + ', en el desarrollo', ' data-ir="' + enAtributo(anchorId(k, ap.n)) + '"')).join('')
      + '</div>';
  }).join('');
  h += refsDelPie(ctx, puntosHtml, visibleHtml);
  return '<div class="lec-pie">' + h + '</div>';
}

export function renderCard(ctx, card, cls, opts){
  const hasDetail = card.artNums && card.artNums.length;
  const n = hasDetail ? card.artNums.length : 0;
  const discLabel = config().detailLabel
    ? config().detailLabel(n)
    : (n === 1 ? 'Ver el detalle' : 'Ver los ' + n + ' detalles');
  /* Variante pedida. Un valor que no esté en el vocabulario no se aplica y deja
     rastro inerte (como `prioridad`) para que `verify` lo cace. */
  const pedida = card.variante ?? (ctx.card && ctx.card.variante);
  let variante = 'resumen-detalle', varianteInvalida = '';
  if(pedida != null){
    if(VARIANTES.includes(pedida)) variante = pedida;
    else {
      /* Se enseña el valor TAL CUAL lo escribió el autor (escapado), no uno
         saneado que podría coincidir con uno válido («Texto-Unico»). */
      const crudo = typeof pedida === 'string' ? pedida : JSON.stringify(pedida);
      varianteInvalida = ' data-variante-invalida="' + String(crudo).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '"';
    }
  }
  /* Tarjeta de respaldo: si el tema pide texto único pero la tarjeta no tiene
     con qué (sin artNums, o ninguna clave existe), su `desc` es su único texto y
     se pinta con el modelo base. */
  let respaldo = '';
  if(variante === 'texto-unico' || variante === 'lectura'){
    if(!hasDetail) respaldo = 'sin-artnums';
    else if(!card.artNums.some(k => ctx.sections[k])) respaldo = 'sin-secciones';
    if(respaldo) variante = 'resumen-detalle';
  }
  const lectura = variante === 'lectura';
  const unico = variante === 'texto-unico' || lectura;
  let resumen = false, desarrollo = false, rastroCuerpo = '';
  if(lectura){
    const cuerpo = card.cuerpo ?? (ctx.card && ctx.card.cuerpo);
    if(cuerpo != null && !CUERPOS.includes(cuerpo)){
      rastroCuerpo = ' data-cuerpo-invalido="' + enAtributo(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) + '"';
    } else if(cuerpo === 'resumen' || cuerpo === 'resumen-desarrollo'){
      const motivo = sinResumen(ctx, card, cuerpo === 'resumen-desarrollo');
      if(motivo) rastroCuerpo = ' data-cuerpo-respaldo="' + motivo + '"';
      else {
        resumen = true;
        /* 'resumen-desarrollo': la tarjeta con texto literal para todos sus artículos es de
           resumen de siempre; la que no, enseña sus apartados bajo «Ver el desarrollo». */
        desarrollo = cuerpo === 'resumen-desarrollo' && !card.artNums.filter(k => ctx.sections[k]).every(k => tieneLiteral(ctx, k));
      }
    }
  }
  /* Tarjeta de respaldo en un TEMA de lectura: entra en el recorrido (índice, rastro,
     «n de M») y se maqueta sin caja, con su resumen y su contenido tal cual. */
  const respLectura = !!respaldo && pedida === 'lectura' && !!ctx.card && ctx.card.variante === 'lectura';
  /* Rastros inertes para `verify` (fallos sin síntoma): una clave mal escrita en
     `engine.card` (`variant`…) y claves de `artNums` que no existen en `sections`. */
  const cardCfg = ctx.card && typeof ctx.card === 'object' ? ctx.card : {};
  const clavesRaras = Object.keys(cardCfg).filter(k => k !== 'variante' && k !== 'illus' && k !== 'cuerpo')
    .map(k => k.replace(/[^A-Za-z0-9_-]/g, '')).join(' ');
  const ausentes = unico ? card.artNums.filter(k => !ctx.sections[k]).map(k => String(k).replace(/[^A-Za-z0-9_.\-]/g, '')) : [];
  const rastros = (clavesRaras ? ' data-card-clave-desconocida="' + clavesRaras + '"' : '')
    + (ausentes.length ? ' data-variante-claves-ausentes="' + ausentes.join(' ') + '"' : '');
  const filas = unico ? card.artNums.map(k => renderArtRow(ctx, k, {
    plano: !(ctx.source && ctx.source[k] && ctx.source[k].paragraphs),
    sinCabecera: card.artNums.length === 1,
    lectura
  })).join('') : '';
  const detail = unico
    ? '<span class="u-compat" hidden><span class="chev">▸</span> ' + discLabel + '</span>'
      + '<div class="puntos"' + (resumen ? ' hidden' : '') + '><div class="det-inner">' + filas + '</div>'
        + (desarrollo ? '<div class="lec-des-fin"><button type="button" class="lec-des" aria-expanded="false" aria-label="Cerrar el desarrollo" title="Cerrar el desarrollo"></button></div>' : '') + '</div>'
    : (hasDetail
      ? '<button class="disclosure"><span class="chev">▸</span> ' + discLabel + '</button><div class="det"><div class="det-inner">' + card.artNums.map(k => renderArtRow(ctx, k)).join('') + '</div></div>'
      : '');
  /* Identidad de la tarjeta (marcas, prioridad, subrayados). Sale del número de
     artículo o del numeral, no del título, así que renombrar no la rompe. Aun
     así `markId` manda: si un día cambia el numeral de una tarjeta publicada,
     es la única forma de conservar lo que el usuario tenía guardado. */
  const markId = card.markId || (hasDetail ? card.artNums[0] : card.sig);
  /* `prioridad` la declara el AUTOR y vale como defecto de esa tarjeta, no como
     imposición: en cuanto el usuario la toca, manda lo suyo. Nace de temarios
     anotados a mano donde el propio opositor ya decidió qué se salta. */
  const prioOk = ['omitir', 'baja', 'media', 'alta'];
  const prioVal = String(card.prioridad || '').toLowerCase();
  /* Vocabulario CERRADO: se valida en vez de escapar. Un valor inventado no se
     pinta —mejor que salga el defecto que un atributo que nadie interpreta— y
     así tampoco hay nada del autor que llegue crudo al HTML. */
  /* Y si NO lo es, se deja rastro. Sin esto, `prioridad:'omitr'` da exactamente
     el mismo resultado visible que no declarar nada —sale baja y nadie se entera—,
     que es el único modo de fallo que tiene el campo. El atributo es inerte para
     CSS y JS; solo existe para que `verify` pueda cazarlo. */
  const prio = prioOk.includes(prioVal) ? ' data-prio="' + prioVal + '"'
    : (prioVal ? ' data-prio-invalido="' + prioVal.replace(/[^a-z0-9_-]/g, '') + '"' : '');
  /* `desc` y `truco` solo se pintan si existen (antes salía «undefined»). */
  let descHtml = '';
  if(card.desc != null){
    const q = unico ? partePregunta(String(card.desc)) : null;
    if(!unico || resumen) descHtml = '<p class="desc">' + card.desc + '</p>';
    else if(q) descHtml = '<p class="desc">' + q[0] + (q[1] ? '<span class="desc-resto" hidden>' + q[1] + '</span>' : '') + '</p>';
    else descHtml = '<p class="desc" hidden>' + card.desc + '</p>';
  }
  const trucoHtml = card.truco != null
    ? '<p class="truco"><span class="bulb">' + (card.trucoIcon || '💡') + '</span><span>' + card.truco + '</span></p>'
    : '';
  /* `illus` es OPCIONAL (así lo dice el contrato, SKILL-crear-tema §3.3), y
     hasta la v0.12.0 este renglón lo concatenaba sin mirar: una tarjeta sin
     dibujo pintaba la palabra «undefined» en el hueco del dibujo. Sin dibujo no
     hay columna: el texto ocupa el ancho entero. En la variante de texto único
     (y con `engine.card.illus === false`) el dibujo se emite SIEMPRE, con
     `hidden`: algunos llevan texto dentro del SVG y quitarlo descolocaría los
     subrayados guardados. */
  const illusOculto = unico || respaldo || (ctx.card && ctx.card.illus === false);
  const illusHtml = card.illus
    ? '<div class="illus"' + (illusOculto ? ' hidden' : '') + ' aria-hidden="true">' + card.illus + '</div>'
    : '';
  const markIdAttr = String(markId).replace(/"/g, '&quot;');
  /* `card.nivel` fuera de 1-3 no se aplica (se usa el nivel del grupo) y deja rastro para verify. */
  const nivelMal = (lectura || respLectura) && card.nivel != null && ![1, 2, 3].includes(Number(card.nivel));
  const nivelPedido = Number(card.nivel != null && !nivelMal ? card.nivel : (opts && opts.nivel));
  const nivel = nivelPedido === 2 || nivelPedido === 3 ? nivelPedido : 1;
  const sigHtml = lectura || respLectura
    ? String(card.sig).replace(/^([A-Z]+)(?=\d)/, '<span class="sig-pref">$1</span>')
    : card.sig;
  const marca = unico
    ? ' card--unico' + (lectura ? ' card--lectura' : '') + (resumen ? ' card--lec-resumen' : '') + (desarrollo ? ' card--lec-desarrollo' : '') + '" data-mark-id="' + markIdAttr
      + '" data-variante="' + (lectura ? 'lectura' : 'texto-unico') + '"'
      + (lectura ? ' data-nivel="' + nivel + '"' + (nivelMal ? ' data-nivel-invalido=""' : '') : '') + (resumen ? ' data-cuerpo="' + (desarrollo ? 'resumen-desarrollo' : 'resumen') + '"' : '') + rastroCuerpo + prio + rastros
    : (respLectura ? ' card--lectura card--lec-resp' : '') + '" data-mark-id="' + markIdAttr + '"' + prio + rastros + varianteInvalida + (respaldo ? ' data-variante-respaldo="' + respaldo + '"' : '')
      + (respLectura ? ' data-nivel="' + nivel + '"' + (nivelMal ? ' data-nivel-invalido=""' : '') : '');
  return '<div class="node reveal"><div class="card ' + cls + marca + '>'
    + '<div class="card-head"><div class="body">'
    + '<div class="row1"><span class="sig">' + sigHtml + '</span><span class="name">' + card.name + '</span>'
    /* Relaciones (engine.relations): ← si esta tarjeta es AMPLIADA por otras,
       → si ella AMPLÍA a otras (esa salida se deduce del mismo mapa). */
    + (ampliadorasDe(ctx, markId).length
      ? ' <button class="rel-badge rel-in" type="button" data-ref="rel:in:' + markId + '" title="Ampliada por otros artículos">← ' + ampliadorasDe(ctx, markId).length + '</button>'
      : '')
    + (ampliadasDe(ctx, markId).length
      ? ' <button class="rel-badge rel-out" type="button" data-ref="rel:out:' + markId + '" title="Amplía a otros artículos">→ ' + ampliadasDe(ctx, markId).length + '</button>'
      : '')
    + '</div>'
    + descHtml
    + trucoHtml
    + '</div>'
    + illusHtml
    + '</div>'
    + detail
    + (card.extra || '')
    + (desarrollo ? pieDesarrollo(ctx, card, filas, descHtml + trucoHtml + (card.extra || ''))
      : resumen ? pieResumen(ctx, card, filas, descHtml + trucoHtml + (card.extra || '')) : '')
    + '</div></div>';
}

export function renderCardTreesInto(root, ctx, groups){
  const puntos = (c) => (String(c.sig == null ? '' : c.sig).match(/\./g) || []).length;
  for(const g of groups){
    const el = root.querySelector('#' + g.containerId);
    if(!el) continue;
    /* Nivel del título (solo lo usa la vista de lectura): relativo al grupo. */
    const min = g.cards.length ? Math.min(...g.cards.map(puntos)) : 0;
    el.innerHTML = g.cards.map(c => renderCard(ctx, c, g.cls, { nivel: Math.min(3, puntos(c) - min + 1) })).join('');
  }
}

/* ---- Claves estables de tarjeta (temas escritos a mano) ----
   La clave de una tarjeta (`data-mark-id`) es su IDENTIDAD: bajo ella se guardan
   la importancia (marks), la prioridad del plan de estudio, los subrayados y el
   marcapáginas. Derivarla del TÍTULO parece cómodo, pero ata la identidad al
   texto: al renombrar la tarjeta, todo eso queda huérfano bajo la clave vieja y
   la tarjeta aparece virgen. Pasó de verdad («Software de E/S y técnicas» →
   «Técnicas de E/S»).
   Por eso: si la tarjeta DECLARA `data-mark-id` en su HTML, manda. El slug del
   título es solo el valor por defecto para las tarjetas que no lo declaran. */

/* Título limpio de una tarjeta. Quita el numeral de esquema (`.secn`), que se
   inyecta DESPUÉS del render: así la clave no depende de cuándo se llame. */
export function cardTitle(card){
  const el = card.querySelector('.card-head .name, .card-head .label');
  if(!el) return '';
  const c = el.cloneNode(true);
  c.querySelectorAll('.secn').forEach(x => x.remove());
  return (c.textContent || '').replace(/\s+/g, ' ').trim();
}

export const slugify = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/* Da clave y ancla a las tarjetas de un contenido escrito a mano. Por cada
   `.card` que no sea un agrupador estructural (las que anidan otras tarjetas o
   artículos no se marcan: solo pliegan):
     · clave = su `data-mark-id` declarado; si no lo hay, el slug del título
     · ancla = `<anchorPrefix><clave>` en el `.node` que la envuelve, si no tiene
   Idempotente y seguro sobre cualquier tema: las tarjetas de `renderCard` ya
   traen clave y salen intactas. Dos cautelas para no tocar temas que no lo
   piden — ambas contrastadas contra las 254 tarjetas reales de la app:
     · el ancla solo se pone si la clave YA tiene forma de slug. Las claves de
       `renderCard` salen de `sig` y pueden ser cualquier cosa («2015 · ONU»):
       un `id="sec-2015 · ONU"` no es seleccionable.
     · y solo si ese id está libre. Una tarjeta con `artNums:['97']` ya contiene
       un `#sec-97` propio; duplicarlo mandaría los deep-links al sitio erróneo.
   NO desambigua claves repetidas a propósito: dos tarjetas con la misma clave
   comparten marca y prioridad, y eso debe verse (lo caza `apuntes-verify`), no
   taparse con un sufijo que además volvería a ser inestable.

   El ancla usa el `anchorPrefix` de la app, que es UNO para toda ella. Un tema
   cuyas anclas publicadas usen otro prefijo las vería cambiar de nombre en
   silencio, y con ellas los deep-links y marcadores que el usuario tuviera
   guardados. Por eso se puede fijar el prefijo (`anchorPrefix: 'sec-'`) o
   desactivar el ancla entera (`anchor: false`) y seguir usando el helper solo
   para las claves, que es su parte irrenunciable.

   CLAVE Y ANCLA SON DOS IDENTIDADES CON VIDAS DISTINTAS, y en una tarjeta
   renombrada divergen: la clave se congela en el nombre viejo a propósito (es
   la convención que salva las marcas), mientras que el ancla puede querer
   seguir al título actual para que el deep-link diga lo que la tarjeta dice
   hoy. Derivar el ancla de la clave las ata y resucita el nombre viejo.
   Ninguna de las dos opciones es gratis, así que se elige con `anchorFrom`:
     · `'key'` (por defecto) — el ancla NO cambia al renombrar: los deep-links
       y marcadores guardados siguen valiendo, a cambio de arrastrar el nombre
       viejo en la URL.
     · `'title'` — el ancla es legible y va con el título de hoy, pero cada
       renombrado la cambia y deja **sin efecto el marcapáginas** que el usuario
       tuviera en esa tarjeta (se guarda por id de ancla, y al no encontrarlo no
       restaura posición: falla en silencio, como la marca huérfana).
     · una función `(card, key) => id` para lo que no cubran las dos anteriores.
   Y como ninguna regla derivada cubre todos los casos —medido sobre 169 anclas
   reales: derivar de la clave cambia las tarjetas renombradas, y derivar del
   título rompe la que tiene clave propia porque su título es ambiguo («Árbol B+»
   slugifica igual que «Árbol B»)—, la tarjeta puede DECLARAR su ancla con
   `data-anchor-id`, igual que declara su clave. Lo declarado siempre manda.
   Devuelve las claves asignadas, en orden de documento. */
export function assignCardKeys(root, { slugify: slug = slugify, anchor = true, anchorPrefix, anchorFrom = 'key' } = {}){
  const keys = [];
  const usados = new Set([...root.querySelectorAll('[id]')].map(e => e.id));
  const conPrefijo = (base) => anchorPrefix != null ? anchorPrefix + base : anchorId(base);
  const anclaDe = (card, key) => card.getAttribute('data-anchor-id')
    || (typeof anchorFrom === 'function'
      ? anchorFrom(card, key)
      : conPrefijo(anchorFrom === 'title' ? slug(cardTitle(card)) : key));
  root.querySelectorAll('.card').forEach(card => {
    if(card.querySelector('.card, .art-block[id]')) return;   // agrupador: sin clave propia
    const key = card.getAttribute('data-mark-id') || slug(cardTitle(card));
    if(!key) return;
    card.setAttribute('data-mark-id', key);
    const node = card.closest('.node') || card;
    const id = anchor ? anclaDe(card, key) : null;
    /* El ancla solo se pone si es un id usable como selector y está libre: las
       claves de `renderCard` salen de `sig` y pueden ser cualquier cosa
       («2015 · ONU»), y una tarjeta con `artNums` ya trae su propia ancla. */
    if(id && !node.id && /^[A-Za-z][\w-]*$/.test(id) && !usados.has(id)){
      node.id = id; usados.add(id);
    }
    keys.push(key);
  });
  return keys;
}

/* ---- Interacción común de tarjetas (disclosure, repaso, desplegar todo) ---- */
export function bindCardInteractions(root, { signal } = {}){
  root.addEventListener('click', (e) => {
    if(e.target.closest('.mark-btn')) return;   // la estrella de "importante" no despliega/revela
    const d = e.target.closest('.disclosure');
    if(d){ e.stopPropagation(); d.closest('.card').classList.toggle('open'); return; }
    /* En la vista de lectura todo el texto se ve siempre: el repaso (tapar y
       destapar) no se aplica a `.card--lectura`. */
    if(!document.body.classList.contains('repaso')) return;
    const head = e.target.closest('.card-head');
    if(head){
      if(!head.closest('.card--lectura')) head.closest('.card').classList.toggle('revealed');
      return;
    }
    /* Texto único: pulsar el texto difuminado también lo descubre (solo descubre:
       volver a tapar se hace desde la cabecera, para poder seleccionar texto). */
    const p = e.target.closest('.card--unico:not(.card--lectura) > .puntos');
    if(p) p.closest('.card').classList.add('revealed');
  }, { signal });
}

export function bindToggleAll(btn, root, { signal } = {}){
  let allOpen = false;
  btn.addEventListener('click', () => {
    allOpen = !allOpen;
    root.querySelectorAll('.card .disclosure').forEach(d => d.closest('.card').classList.toggle('open', allOpen));
    btn.classList.toggle('on', allOpen);
    btn.lastChild.textContent = allOpen ? ' Plegar todo' : ' Desplegar todo';
  }, { signal });
}

export function bindRepaso(btn, root, { signal } = {}){
  btn.addEventListener('click', () => {
    const on = document.body.classList.toggle('repaso');
    btn.classList.toggle('on', on);
    btn.lastChild.textContent = on ? ' Repaso activo' : ' Activar repaso';
    if(!on) root.querySelectorAll('.card:not(.card--lectura)').forEach(c => c.classList.remove('revealed'));
  }, { signal });
}
