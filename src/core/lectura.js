/* Vista de lectura: el panel lateral (progreso e índice) y la barra de «dónde
   estás» con Anterior y Siguiente. Todo el texto se ve siempre.
   Progreso: el usuario marca dónde EMPIEZA y dónde TERMINA de estudiar el tema (el
   tramo) y el marcapáginas es el «voy por aquí»; el progreso es la posición del
   marcador dentro del tramo.
   Todo lo que lleva texto real vive FUERA de #temaContent: dentro, lo único que
   se añade son botones vacíos (los rótulos van por aria-label, title y CSS). */
import { revealAnchor } from './panels.js';
import { bookmarkAnchor, BOOKMARK_EVENTO, BOOKMARKS_KEY } from './bookmark.js';

export function esLectura(tema){
  const c = tema && tema.engine && tema.engine.card;
  return !!(c && c.variante === 'lectura');
}

/* Tramo de estudio: { "<temaId>": { ini: "<markId>", fin: "<markId>" } } (los dos son
   opcionales). Va a localStorage como el resto y entra solo en la copia de seguridad. */
const CLAVE_TRAMO = 'apuntes-tramo';
function leerTramo(){ try { return JSON.parse(localStorage.getItem(CLAVE_TRAMO) || '{}') || {}; } catch(e){ return {}; } }
function guardarT(todo){ try { localStorage.setItem(CLAVE_TRAMO, JSON.stringify(todo)); } catch(e){} }
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const texto = (el) => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
const plural = (n, uno, varios) => n === 1 ? '1 ' + uno : n + ' ' + varios;
const raf = (f) => (window.requestAnimationFrame ? window.requestAnimationFrame(f) : setTimeout(f, 16));

/* Número del epígrafe sin las letras del prefijo («PR4.2.2» → «4.2.2»), salvo que la
   app lo enseñe (`.sig-pref{display:inline}`) o que en el tema haya números que sin
   prefijo se confunden (`conPrefijo`): entonces va entero. */
function numeroDe(tarjeta, conPrefijo){
  const sig = texto(tarjeta.querySelector('.sig'));
  const pref = tarjeta.querySelector('.sig-pref');
  if(!pref) return sig;
  if(conPrefijo) return sig;
  const sin = sig.slice(texto(pref).length);
  const cs = window.getComputedStyle ? window.getComputedStyle(pref) : null;
  return cs && cs.display && cs.display !== 'none' ? sig : sin;
}

/* Las teclas J y K no deben saltar con una capa abierta encima de la lectura. */
function capaAbierta(){
  if(document.body.classList.contains('search-open') || document.body.classList.contains('nav-sheet-open') || document.body.classList.contains('lector-abierto')) return true;
  const buscador = document.getElementById('searchOverlay');
  if(buscador && !buscador.hidden) return true;
  if(!window.getComputedStyle) return false;
  return ['examOverlay', 'gamesOverlay', 'planOverlay', 'refPreviewOverlay'].some((id) => {
    const el = document.getElementById(id);
    return !!el && window.getComputedStyle(el).display !== 'none';
  });
}

export function mountLectura(root, tema, { signal } = {}){
  const content = root.querySelector('#temaContent');
  const wrap = root.querySelector('.wrap');
  const lateral = root.querySelector('#lecIndice');
  const pop = root.querySelector('#lecIndicePop');
  const barra = root.querySelector('#lecRastro');
  const viejo = root.querySelector('#toggleRepaso');
  if(viejo) viejo.hidden = true;   // en lectura todo se ve siempre: no hay repaso que tapar

  /* ---- Estructura: partes, bloques y puntos, en el orden de la página ---- */
  const piezas = [...content.querySelectorAll('.apartado-head, .band, .card--lectura')];
  const tarjetas = [], info = [], bandas = [], despues = [];
  {
    let parte = null, banda = null, sec = null;
    for(const p of piezas){
      if(p.matches('.apartado-head')){ parte = p; banda = null; sec = null; }
      else if(p.matches('.band')){ banda = p; sec = null; bandas.push({ el: p, cards: [] }); }
      else {
        const nivel = p.getAttribute('data-nivel');
        info.push({ el: p, parte, banda, sec: nivel === '1' ? null : sec });
        if(nivel === '1') sec = p;
        tarjetas.push(p);
        if(banda) bandas[bandas.length - 1].cards.push(p);
      }
    }
    /* Para cada pieza, el punto que toca leer: ella misma si es un punto; si es
       una parte o un bloque, el primer punto que viene detrás. */
    let sig = tarjetas.length - 1, k = tarjetas.length - 1;
    for(let i = piezas.length - 1; i >= 0; i--){
      if(piezas[i].matches('.card--lectura')){ sig = k; k--; }
      despues[i] = Math.max(sig, 0);
    }
  }
  const total = tarjetas.length;
  /* Basta con que un número, sin su prefijo, sea de dos puntos distintos («HT1.2» y
     «CS1.2») para que TODOS vayan con prefijo: mezclados, «De AW1.1 a 13.2» no dice
     de qué parte es el 13.2. */
  let conPrefijo = false;
  {
    const vistos = new Map();
    for(const c of tarjetas){
      const sig = texto(c.querySelector('.sig')), pref = c.querySelector('.sig-pref');
      const sin = pref ? sig.slice(texto(pref).length) : sig;
      if(vistos.has(sin) && vistos.get(sin) !== sig){ conPrefijo = true; break; }
      vistos.set(sin, sig);
    }
  }
  const numero = (c) => numeroDe(c, conPrefijo);
  /* Identificadores cortos dentro de una tabla: no se parten (lo aplica el CSS). Solo
     un atributo, y también en las tablas que un widget pinte después. */
  const marcarCodigos = () => {
    content.querySelectorAll('.card--lectura table code:not([data-lec-corto])').forEach((el) => {
      const t = el.textContent.trim();
      if(t && t.length <= 12 && !/\s/.test(t) && !el.closest('caption')) el.setAttribute('data-lec-corto', '');
    });
  };
  marcarCodigos();
  if(typeof MutationObserver !== 'undefined'){
    let enCola = false;
    const vigiaCodigos = new MutationObserver(() => {
      if(enCola) return;
      enCola = true;
      raf(() => { enCola = false; marcarCodigos(); });
    });
    vigiaCodigos.observe(content, { childList: true, subtree: true });
    if(signal) signal.addEventListener('abort', () => vigiaCodigos.disconnect());
  }
  /* Acento por bloque: tres colores en rotación para orientarse (lo pinta el CSS).
     Solo atributos: ni texto ni id cambian. */
  bandas.forEach((b, i) => {
    const k = String(i % 3);
    b.el.setAttribute('data-bloque', k);
    /* «1·2», «3.4·3.5»: un número largo necesita otro cuerpo de letra en móvil */
    if(texto(b.el.querySelector('.rom')).length > 2) b.el.setAttribute('data-lec-largo', '');
    const arbol = b.el.nextElementSibling;
    if(arbol && arbol.classList.contains('tree')) arbol.setAttribute('data-bloque', k);
    b.cards.forEach((c) => c.setAttribute('data-bloque', k));
  });
  const bandaPorEl = new Map(bandas.map((b) => [b.el, b]));

  /* ---- Medidas ---- */
  /* Lo que tapan las barras fijas de arriba (la de navegación y la de rastro,
     que va debajo): por debajo de esto se está leyendo. Se mide del DOM. */
  const tope = () => {
    const r = barra && barra.getBoundingClientRect();
    return r && r.bottom ? r.bottom : 90;
  };
  /* Línea de lectura: un punto es «el actual» en cuanto su título ha subido hasta
     ella, no solo cuando ya ha pasado bajo la barra. Se sitúa a un tercio del
     espacio visible bajo las barras: lo que se está leyendo es lo que ocupa el
     centro de la pantalla, no el borde. Anterior, Siguiente, J y K parten de aquí. */
  const lineaLectura = () => {
    const t = tope(), alto = window.innerHeight || 800;
    return t + Math.max(alto - t, 0) * 0.33;
  };
  /* La tarjeta que se está leyendo: la primera que aún asoma bajo la barra. */
  function actualVisible(){
    const t = tope();
    for(const c of tarjetas) if(c.getBoundingClientRect().bottom > t) return c;
    return null;
  }

  /* ---- Tramo de estudio: dónde empiezo y dónde termino ---- */
  const posDe = new Map(tarjetas.map((c, i) => [c.getAttribute('data-mark-id'), i]));
  const idxDe = (id) => (id != null && posDe.has(id) ? posDe.get(id) : -1);
  let aviso = '';

  /* El tramo guardado, validado contra la página: un punto que ya no existe se
     descarta y, si el inicio quedara después del final, manda el inicio. */
  function tramoGuardado(){
    const mio = Object.assign({}, leerTramo()[tema.id] || {});
    if(idxDe(mio.ini) < 0) delete mio.ini;
    if(idxDe(mio.fin) < 0) delete mio.fin;
    if(mio.ini != null && mio.fin != null && idxDe(mio.ini) > idxDe(mio.fin)) delete mio.fin;
    return mio;
  }
  function guardarTramo(mio){
    const todo = leerTramo();
    if(mio.ini != null || mio.fin != null){
      todo[tema.id] = {};
      if(mio.ini != null) todo[tema.id].ini = mio.ini;
      if(mio.fin != null) todo[tema.id].fin = mio.fin;
    } else delete todo[tema.id];
    guardarT(todo);
  }
  /* Pulsar el botón de un punto lo fija como inicio o final; pulsarlo en el punto
     que ya lo es lo quita. Inicio y final se validan en el orden del tema: si el
     nuevo deja al otro al revés, el otro se quita y se avisa. */
  function fijar(tipo, id){
    const mio = tramoGuardado();
    aviso = '';
    if(mio[tipo] === id) delete mio[tipo];
    else {
      mio[tipo] = id;
      const otro = tipo === 'ini' ? 'fin' : 'ini';
      if(mio[otro] != null && (tipo === 'ini' ? idxDe(id) > idxDe(mio.fin) : idxDe(id) < idxDe(mio.ini))){
        delete mio[otro];
        aviso = tipo === 'ini' ? 'Se ha quitado el final, que quedaba antes del inicio.' : 'Se ha quitado el inicio, que quedaba después del final.';
      }
    }
    guardarTramo(mio);
    pintar();
  }
  function quitarTramo(){ aviso = ''; guardarTramo({}); pintar(); }

  /* ---- El marcapáginas es el «voy por aquí» ---- */
  /* Punto de lectura donde está el marcador: el de la tarjeta que contiene el ancla
     o, si cae en una parte o un bloque, el último punto anterior (-1 = aún antes del
     primero). null si no hay marcador o su ancla no está en este tema. */
  function marcadorK(){
    const ancla = bookmarkAnchor(tema.id);
    if(!ancla) return null;
    const esc = (window.CSS && window.CSS.escape) ? window.CSS.escape(ancla) : String(ancla).replace(/["\\]/g, '\\$&');
    const el = document.getElementById(ancla) || content.querySelector('[data-mark-id="' + esc + '"]');
    if(!el || !content.contains(el)) return null;
    const c = el.closest('.card--lectura');
    if(c) return { k: tarjetas.indexOf(c) };
    let ultima = -1;
    for(const p of piezas){
      if(!(p === el || p.contains(el) || (p.compareDocumentPosition(el) & 4))) break;
      if(p.matches('.card--lectura')) ultima = tarjetas.indexOf(p);
    }
    return { k: ultima };
  }

  /* Todo lo que se pinta sale de aquí: el tramo (a..b, todo el tema si no hay), el
     marcador y cuántos puntos del tramo van hasta él. */
  function estadoProgreso(){
    const t = tramoGuardado();
    const i = idxDe(t.ini), f = idxDe(t.fin);
    const a = i >= 0 ? i : 0, b = f >= 0 ? f : total - 1;
    const n = Math.max(b - a + 1, 0);
    const m = marcadorK();
    const k = m ? Math.min(Math.max(m.k - a + 1, 0), n) : 0;
    return { i, f, hayTramo: i >= 0 || f >= 0, a, b, n, m, k };
  }

  /* Progreso: panel, cabecera del desplegable «Índice» y, en compacto, la barra de rastro. */
  let ultimoHtml = null;
  function pintarProgreso(E){
    const num = (k) => numero(tarjetas[k]);
    const tramoTxt = !E.hayTramo ? 'Todo el tema'
      : (E.i >= 0 && E.f >= 0
        ? (E.i === E.f ? 'Solo ' + num(E.i) : 'De ' + num(E.i) + ' a ' + num(E.f))
        : (E.i >= 0 ? 'Desde ' + num(E.i) + ' hasta el final' : 'Del principio a ' + num(E.f)));
    const p = E.n ? E.k / E.n : 0;
    let vas;
    if(!E.m) vas = '<p class="lec-prog-guia">Coloca el marcador donde vayas.</p>'
      + '<button type="button" class="lec-prog-acc" data-acc="marcador">Colocar el marcador</button>';
    else {
      const donde = E.m.k < 0 ? 'el principio del tema' : num(E.m.k);
      vas = '<p class="lec-prog-vas">Vas por <b>' + esc(donde) + '</b>'
        + (E.hayTramo && E.m.k >= 0 && E.m.k < E.a ? ', antes del tramo' : (E.hayTramo && E.m.k > E.b ? ', después del tramo' : '')) + '</p>';
    }
    const html = '<p class="lec-prog-t">Tu progreso</p>'
      + '<p class="lec-prog-tramo">' + esc(tramoTxt) + '</p>'
      + '<p class="lec-prog-cifra"><b>' + E.k + '</b> de ' + (E.n === 1 ? '1 punto' : E.n + ' puntos') + '</p>'
      + '<div class="lec-prog-barra" role="progressbar" aria-label="Puntos del tramo hasta tu marcador" aria-valuemin="0" aria-valuemax="' + E.n
      + '" aria-valuenow="' + E.k + '" style="--p:' + p.toFixed(4) + '"><i></i></div>'
      + vas
      + (E.hayTramo
        ? '<button type="button" class="lec-prog-acc" data-acc="quitar">Quitar tramo</button>'
        : '<p class="lec-prog-guia">Marca dónde empiezas y dónde terminas con los botones de cada punto.</p>')
      + (aviso ? '<p class="lec-prog-aviso">' + esc(aviso) + '</p>' : '');
    if(html !== ultimoHtml){
      ultimoHtml = html;
      root.querySelectorAll('.lec-prog').forEach((el) => { el.innerHTML = html; });
    }
    const rp = root.querySelector('#lecRP');
    if(rp){
      rp.textContent = E.k + '/' + E.n;
      rp.setAttribute('data-rot', E.hayTramo ? 'tramo' : 'leídos');
      rp.setAttribute('title', 'Puntos del tramo hasta tu marcador');
    }
    if(barra) barra.style.setProperty('--p', p.toFixed(4));
  }

  /* Los botones de cada punto reflejan si ese punto es el inicio o el final. */
  const ROTULO = { ini: ['Empiezo a estudiar aquí', 'Quitar el inicio del tramo'], fin: ['Termino de estudiar aquí', 'Quitar el final del tramo'] };
  function pintarBotones(E){
    for(const caja of [content, lateral, pop]){
      if(!caja) continue;
      caja.querySelectorAll('.lec-t').forEach((b) => {
        const li = b.closest('li.lec-i-ep'), c = li ? tarjetas[Number(li.getAttribute('data-k'))] : b.closest('.card');
        const tipo = b.getAttribute('data-t');
        const es = !!c && tarjetas.indexOf(c) === (tipo === 'ini' ? E.i : E.f);
        b.setAttribute('aria-pressed', es ? 'true' : 'false');
        const r = ROTULO[tipo][es ? 1 : 0];
        b.setAttribute('aria-label', r); b.setAttribute('title', r);
      });
    }
  }

  function pintar(){
    if(signal && signal.aborted) return;   // vista ya desmontada
    const E = estadoProgreso();
    pintarProgreso(E);
    pintarBotones(E);
    if(indice) indice.reflejar(E);
  }

  /* Botones VACÍOS en la fila del título de cada punto, junto a los de prioridad y
     nota (el rótulo va por aria-label y title; el icono, por CSS). */
  for(const c of tarjetas){
    const fila = c.querySelector('.row1');
    if(!fila) continue;
    fila.insertAdjacentHTML('beforeend',
      '<span class="lec-tramo" role="group" aria-label="Tramo de estudio">'
      + '<button type="button" class="lec-t lec-t-ini" data-t="ini" aria-pressed="false" aria-label="Empiezo a estudiar aquí" title="Empiezo a estudiar aquí"></button>'
      + '<button type="button" class="lec-t lec-t-fin" data-t="fin" aria-pressed="false" aria-label="Termino de estudiar aquí" title="Termino de estudiar aquí"></button></span>');
  }
  /* Puntos «omitir»: plegados a su título (lo hace el CSS por `data-mark-level`). El
     usuario los abre con su botón o tocando la fila; al volver a omitir uno, se pliega. */
  const rotularOmit = (c) => {
    const b = c.querySelector('.lec-omit');
    if(!b) return;
    const abierta = c.classList.contains('lec-abierta');
    const r = abierta ? 'Plegar este punto' : 'Abrir este punto';
    b.setAttribute('aria-expanded', abierta ? 'true' : 'false');
    b.setAttribute('aria-label', r); b.setAttribute('title', r);
  };
  for(const c of tarjetas){
    const fila = c.querySelector('.row1');
    if(!fila) continue;
    fila.insertAdjacentHTML('beforeend', '<button type="button" class="lec-omit"></button>');
    rotularOmit(c);
  }
  content.addEventListener('click', (e) => {
    const c = e.target.closest('.card--lectura[data-mark-level="-1"]');
    if(!c) return;
    const boton = e.target.closest('.lec-omit');
    if(!boton){
      if(c.classList.contains('lec-abierta') || document.body.classList.contains('bookmark-placing')) return;
      if(e.target.closest('button, a, [data-ref], abbr, input, textarea, .note-panel, .bm-tab')) return;
    }
    c.classList.toggle('lec-abierta');
    rotularOmit(c);
  }, { signal });
  if(typeof MutationObserver !== 'undefined'){
    const vigiaOmit = new MutationObserver((cambios) => {
      for(const m of cambios){
        const c = m.target;
        if(!c.classList || !c.classList.contains('card--lectura')) continue;
        if(m.attributeName === 'data-mark-level' && c.classList.contains('lec-abierta')) c.classList.remove('lec-abierta');
        rotularOmit(c);
      }
    });
    for(const c of tarjetas) vigiaOmit.observe(c, { attributes: true, attributeFilter: ['data-mark-level', 'class'] });
    if(signal) signal.addEventListener('abort', () => vigiaOmit.disconnect());
  }
  content.addEventListener('click', (e) => {
    const b = e.target.closest('.lec-t');
    if(!b) return;
    e.stopPropagation();
    fijar(b.getAttribute('data-t'), b.closest('.card').getAttribute('data-mark-id'));
  }, { signal });

  /* Acciones del bloque de progreso («Quitar tramo», «Colocar el marcador») y botones
     de las filas del índice. En el desplegable, quitar o marcar un punto no lo cierra
     (las que no lo cierran paran aquí el clic); colocar el marcador sí. */
  function accionesDe(caja, { retiene } = {}){
    if(!caja) return;
    caja.addEventListener('click', (e) => {
      const acc = e.target.closest('[data-acc]');
      const t = e.target.closest('.lec-t');
      if(!acc && !t) return;
      if(t){
        const li = t.closest('li.lec-i-ep');
        if(li) fijar(t.getAttribute('data-t'), tarjetas[Number(li.getAttribute('data-k'))].getAttribute('data-mark-id'));
        if(retiene) e.stopPropagation();
        return;
      }
      const que = acc.getAttribute('data-acc');
      if(que === 'quitar'){ quitarTramo(); if(retiene) e.stopPropagation(); }
      else if(que === 'marcador'){ const bm = root.querySelector('#bookmarkBtn'); if(bm) bm.click(); }
    }, { signal });
  }
  accionesDe(root.querySelector('#lecPanel'));
  accionesDe(pop, { retiene: true });

  /* El marcador y el tramo cambian desde fuera (el botón del marcapáginas, otra pestaña). */
  document.addEventListener(BOOKMARK_EVENTO, () => pintar(), { signal });
  window.addEventListener('storage', (e) => {
    if(e.key && e.key !== CLAVE_TRAMO && e.key !== BOOKMARKS_KEY) return;
    aviso = '';
    pintar();
  }, { signal });

  /* ---- Dónde estás ---- */
  let ultimo = -1;
  let pedido = -1;   // punto al que se acaba de saltar (el final de la página no deja subirlo del todo)
  function indiceActual(){
    if(!total) return -1;
    const limite = lineaLectura();
    let cur = -1;
    for(let i = 0; i < piezas.length; i++){
      if(piezas[i].getBoundingClientRect().top <= limite) cur = i; else break;
    }
    let k = cur < 0 ? 0 : despues[cur];
    /* Al final de la página el último punto no llega a la línea de lectura: si ya
       se ve su título y no se puede bajar más, es el que se está leyendo. */
    const raiz = document.documentElement;
    if(raiz && raiz.scrollHeight > 0 && (window.scrollY || 0) + (window.innerHeight || 0) >= raiz.scrollHeight - 2){
      const ult = tarjetas[total - 1].getBoundingClientRect();
      if(ult.top < (window.innerHeight || 800)) k = total - 1;
    }
    /* Tras un salto, el punto pedido manda mientras su título siga bajo la barra
       y a la vista (un punto corto dejaría al siguiente colarse en la línea de
       lectura, y el final de la página no deja subirlo del todo). */
    if(pedido >= 0 && pedido !== k){
      const r = tarjetas[pedido].getBoundingClientRect();
      if(r.top >= tope() - 8 && r.top < (window.innerHeight || 800)) k = pedido; else pedido = -1;
    }
    return k;
  }
  function seguir(){
    const k = indiceActual();
    if(k === ultimo) return;
    ultimo = k;
    if(rastro) rastro.pintar(k);
    if(indice) indice.marcar(k);
  }
  /* La barra pegada arriba tapa también la franja que queda entre ella y el menú
     flotante (el CSS la cubre solo mientras está pegada). */
  function pegar(){
    if(!barra || !window.getComputedStyle) return;
    const arriba = parseFloat(window.getComputedStyle(barra).top);
    if(arriba > 0 && barra.getBoundingClientRect().top <= arriba + 1) barra.setAttribute('data-pegada', '');
    else barra.removeAttribute('data-pegada');
  }
  let pendiente = false;
  const alMover = () => {
    if(pendiente) return;
    pendiente = true;
    raf(() => { pendiente = false; pegar(); seguir(); });
  };
  window.addEventListener('scroll', alMover, { passive: true, signal });
  window.addEventListener('resize', () => { ultimo = -1; alMover(); }, { passive: true, signal });
  /* Quien rueda o toca la pantalla manda: el salto pedido deja de pesar. */
  window.addEventListener('wheel', () => { pedido = -1; }, { passive: true, signal });
  window.addEventListener('touchmove', () => { pedido = -1; }, { passive: true, signal });

  function irAPunto(i){
    if(i < 0 || i >= total) return;
    pedido = i;
    revealAnchor(tarjetas[i].getAttribute('data-mark-id'), { flash: false });
    ultimo = -1; seguir();
  }
  function irAElemento(id){
    const el = id && document.getElementById(id);
    if(el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
    pedido = -1;
    alMover();
  }
  function paso(d){
    const k = ultimo < 0 ? indiceActual() : ultimo;
    const i = Math.min(Math.max(k + d, 0), total - 1);
    if(i !== k) irAPunto(i);
  }

  /* ---- Barra de rastro: tramos enlazados y Anterior / «n de M» / Siguiente ---- */
  function montarRastro(){
    const migas = barra && barra.querySelector('#lecMigas');
    if(!barra || !migas || !total) return null;
    const ant = barra.querySelector('#lecAnterior'), sigB = barra.querySelector('#lecSiguiente');
    const donde = barra.querySelector('#lecDonde');
    const ruta = (a) => '#/tema/' + tema.id + '/' + a;
    function pintarK(k){
      const f = info[k], c = f.el;
      barra.setAttribute('data-bloque', c.getAttribute('data-bloque') || '0');
      let h = '';
      if(f.parte && f.parte.id){
        const t = esc(texto(f.parte.querySelector('h2')));
        h += '<li><a href="' + esc(ruta(f.parte.id)) + '" data-ir="' + esc(f.parte.id) + '" title="' + t + '">' + t + '</a></li>';
      }
      if(f.banda && f.banda.id) h += '<li><a href="' + esc(ruta(f.banda.id)) + '" data-ir="' + esc(f.banda.id) + '">Bloque ' + esc(texto(f.banda.querySelector('.rom'))) + '</a></li>';
      if(f.sec) h += '<li><a href="' + esc(ruta(f.sec.getAttribute('data-mark-id'))) + '" data-mark="' + esc(f.sec.getAttribute('data-mark-id')) + '">Sección ' + esc(numero(f.sec)) + '</a></li>';
      const nombre = texto(c.querySelector('.name'));
      h += '<li class="lec-aqui" aria-current="location" title="' + esc(numero(c) + ' ' + nombre) + '"><span class="n">' + esc(numero(c)) + '</span> ' + esc(nombre) + '</li>';
      migas.innerHTML = h;
      if(donde) donde.textContent = (k + 1) + ' de ' + total;
      if(ant) ant.disabled = k <= 0;
      if(sigB) sigB.disabled = k >= total - 1;
    }
    barra.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-mark], a[data-ir]');
      if(a){
        e.preventDefault();
        if(a.hasAttribute('data-mark')) revealAnchor(a.getAttribute('data-mark'), { flash: false });
        else irAElemento(a.getAttribute('data-ir'));
        return;
      }
      if(e.target.closest('#lecAnterior')) paso(-1);
      else if(e.target.closest('#lecSiguiente')) paso(1);
    }, { signal });
    return { pintar: pintarK };
  }

  /* ---- Índice: partes, bloques y puntos; se pinta dos veces (panel y desplegable) ---- */
  function montarIndice(){
    if(!lateral || !pop || !wrap || !bandas.length) return null;
    const ruta = (a) => '#/tema/' + tema.id + '/' + a;
    let h = '<p class="lec-ind-t">Índice</p><ol class="lec-ind">', abierta = false, kk = 0;
    const cerrar = () => { if(abierta){ h += '</ol></li>'; abierta = false; } };
    for(const p of piezas){
      if(p.matches('.apartado-head')){
        cerrar();
        h += '<li class="lec-i-parte" data-parte="' + esc(p.id) + '"><a href="' + esc(ruta(p.id)) + '" data-ir="' + esc(p.id) + '"><span class="t">' + esc(texto(p.querySelector('h2'))) + '</span></a></li>';
      } else if(p.matches('.band')){
        cerrar();
        h += '<li class="lec-i-banda" data-banda="' + esc(p.id) + '" data-bloque="' + esc(p.getAttribute('data-bloque') || '0') + '"><a class="parte" href="' + esc(ruta(p.id)) + '" data-ir="' + esc(p.id) + '">'
          + '<span class="num">' + esc(texto(p.querySelector('.rom'))) + '</span>'
          + '<span class="nom">' + esc(texto(p.querySelector('h2'))) + '</span></a>'
          + '<p class="cuenta"><span class="ct">' + plural(bandaPorEl.get(p).cards.length, 'punto', 'puntos') + '</span><span class="bx"></span></p>'
          + '<div class="bp" aria-hidden="true"><i></i></div><ol class="sus-puntos">';
        abierta = true;
      } else {
        const id = p.getAttribute('data-mark-id');
        h += '<li class="lec-i-ep" data-k="' + (kk++) + '"><a href="' + esc(ruta(id)) + '" data-mark="' + esc(id) + '"><span class="m"></span>'
          + '<span class="tx"><span class="n">' + esc(numero(p)) + '</span><span class="t">' + esc(texto(p.querySelector('.name'))) + '</span></span></a>'
          + '<span class="lec-i-acc">'
          + '<button type="button" class="lec-t lec-t-ini" data-t="ini" aria-pressed="false" aria-label="Empiezo a estudiar aquí" title="Empiezo a estudiar aquí"></button>'
          + '<button type="button" class="lec-t lec-t-fin" data-t="fin" aria-pressed="false" aria-label="Termino de estudiar aquí" title="Termino de estudiar aquí"></button></span></li>';
      }
    }
    cerrar();
    h += '</ol>';
    const copias = [lateral, pop];
    for(const caja of copias) caja.innerHTML = h;
    pop.insertAdjacentHTML('afterbegin', '<div class="lec-prog lec-prog-pop" aria-label="Tu progreso"></div>');
    wrap.classList.add('lec-con-indice');

    /* Un punto se abre por su data-mark-id, sin pasar por la dirección: el
       router no descodifica el ancla y un markId puede llevar caracteres que el
       navegador cambia. */
    for(const caja of copias) caja.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-mark], a[data-ir]');
      if(!a) return;
      e.preventDefault();
      if(a.hasAttribute('data-mark')){
        pedido = tarjetas.findIndex((c) => c.getAttribute('data-mark-id') === a.getAttribute('data-mark'));
        revealAnchor(a.getAttribute('data-mark'), { flash: false });
        ultimo = -1; seguir();
      } else irAElemento(a.getAttribute('data-ir'));
    }, { signal });

    /* «Dónde estás»: el bloque del punto actual se abre y su punto va en negrita. */
    let bandaVista = null;
    function marcar(k){
      const f = info[k];
      const id = f ? f.el.getAttribute('data-mark-id') : null;
      for(const caja of copias){
        caja.querySelectorAll('a[aria-current]').forEach((a) => a.removeAttribute('aria-current'));
        caja.querySelectorAll('.actual').forEach((li) => li.classList.remove('actual'));
        if(!f) continue;
        const a = [...caja.querySelectorAll('a[data-mark]')].find((x) => x.getAttribute('data-mark') === id);
        if(a) a.setAttribute('aria-current', 'true');
        const bid = f.banda && f.banda.id, pid = f.parte && f.parte.id;
        caja.querySelectorAll('li[data-banda], li[data-parte]').forEach((li) => {
          if((bid && li.getAttribute('data-banda') === bid) || (pid && li.getAttribute('data-parte') === pid)) li.classList.add('actual');
        });
      }
      /* En el panel fijo, que lo actual quede a la vista sin mover la página.
         Al cambiar de bloque, su cabecera (número y título) se coloca arriba del
         todo, entera; dentro del bloque solo se mueve lo justo para ver el punto. */
      const a = lateral.querySelector('a[aria-current]');
      if(a && lateral.offsetParent !== null && lateral.scrollHeight > lateral.clientHeight){
        const li = a.closest('li[data-banda]');
        const pr = lateral.getBoundingClientRect(), ar = a.getBoundingClientRect();
        const aire = 14;
        if(li && li !== bandaVista){
          /* Si el bloque abre una parte, se arrastra también el rótulo de la parte;
             y el primero de todos deja el panel en su sitio, con «Índice» arriba. */
          const ant = li.previousElementSibling;
          const meta = ant && ant.matches('li[data-parte]') ? ant : li;
          if(!meta.previousElementSibling) lateral.scrollTop = 0;
          else lateral.scrollTop += meta.getBoundingClientRect().top - pr.top - aire;
        } else if(ar.top < pr.top + aire || ar.bottom > pr.bottom - aire){
          lateral.scrollTop += ar.top < pr.top + aire ? ar.top - pr.top - aire : ar.bottom - pr.bottom + aire;
        }
        bandaVista = li;
      }
    }
    /* El tramo y el marcador, en el índice: dentro del tramo normal, fuera atenuado;
       un cuadrado por punto (lleno = ya pasado hasta el marcador); el punto del
       marcador lleva su marca; y cada bloque cuenta cuántos del tramo lleva. */
    function reflejar(E){
      const dentro = (k) => k >= E.a && k <= E.b;
      const mk = E.m ? E.m.k : -2;
      for(const caja of copias){
        const ol = caja.querySelector('ol.lec-ind');
        if(ol){ if(E.hayTramo || E.m) ol.setAttribute('data-prog', '1'); else ol.removeAttribute('data-prog'); }
        caja.querySelectorAll('li.lec-i-ep').forEach((li) => {
          const k = Number(li.getAttribute('data-k')), c = tarjetas[k], a = li.querySelector('a[data-mark]');
          if(!c || !a) return;
          if(E.hayTramo) li.setAttribute('data-tramo', dentro(k) ? 'dentro' : 'fuera'); else li.removeAttribute('data-tramo');
          a.setAttribute('data-est', !dentro(k) ? '' : (k <= mk ? 'hecho' : 'falta'));
          if(k === E.i) li.setAttribute('data-ini', ''); else li.removeAttribute('data-ini');
          if(k === E.f) li.setAttribute('data-fin', ''); else li.removeAttribute('data-fin');
          if(k === mk) li.setAttribute('data-aqui', ''); else li.removeAttribute('data-aqui');
          /* la prioridad que se puso con el botón de las barras, como marca fina en el índice */
          const nivel = c.getAttribute('data-mark-level');
          if(nivel) a.setAttribute('data-prio', nivel); else a.removeAttribute('data-prio');
        });
        caja.querySelectorAll('li[data-banda]').forEach((li) => {
          const b = bandas.find((x) => x.el.id === li.getAttribute('data-banda'));
          const bx = li.querySelector('.cuenta .bx');
          if(!b || !bx) return;
          const ks = b.cards.map((c) => tarjetas.indexOf(c)).filter(dentro);
          const hechos = ks.filter((k) => k <= mk).length;
          if(E.hayTramo && !ks.length) li.setAttribute('data-tramo', 'fuera'); else li.removeAttribute('data-tramo');
          bx.textContent = E.hayTramo ? (ks.length ? hechos + '/' + ks.length + ' del tramo' : '') : (E.m ? hechos + '/' + ks.length + ' leídos' : '');
          if(bx.textContent) li.setAttribute('data-pb', ''); else li.removeAttribute('data-pb');
          li.style.setProperty('--p', ks.length ? (hechos / ks.length).toFixed(4) : '0');
        });
      }
    }
    return { marcar, reflejar };
  }

  const rastro = montarRastro();
  const indice = montarIndice();
  /* La prioridad cambia desde fuera (marks.js): el índice la sigue. */
  if(indice && typeof MutationObserver !== 'undefined'){
    const vigia = new MutationObserver(() => pintar());
    vigia.observe(content, { attributes: true, attributeFilter: ['data-mark-level'], subtree: true });
    if(signal) signal.addEventListener('abort', () => vigia.disconnect());
  }

  /* Teclado: J siguiente, K anterior (como en un lector de texto). */
  document.addEventListener('keydown', (e) => {
    if(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const k = String(e.key).toLowerCase();
    if(k !== 'j' && k !== 'k') return;
    const t = e.target;
    if(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if(capaAbierta()) return;
    e.preventDefault();
    paso(k === 'j' ? 1 : -1);
  }, { signal });

  pintar();
  pegar();
  seguir();
  return { pintar };
}
