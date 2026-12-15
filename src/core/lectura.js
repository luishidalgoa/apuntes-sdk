/* Vista de lectura: el panel lateral (interruptor «Tapar las respuestas»,
   estado, progreso e índice), la barra de «dónde estás» con Anterior y
   Siguiente, y «¿Cómo te ha ido?» al pie de cada punto.
   Reutiliza el repaso que ya existe (body.repaso + .revealed en la tarjeta).
   Todo lo que lleva texto real vive FUERA de #temaContent: dentro, lo único que
   se añade son botones vacíos (los rótulos van por CSS). */
import { revealAnchor } from './panels.js';

export function esLectura(tema){
  const c = tema && tema.engine && tema.engine.card;
  return !!(c && c.variante === 'lectura');
}

/* «La sabía / A repasar»: { "<temaId>": { "<markId>": { n: "s"|"r", d: "AAAA-MM-DD" } } } */
const CLAVE = 'apuntes-repaso';
function leer(){ try { return JSON.parse(localStorage.getItem(CLAVE) || '{}') || {}; } catch(e){ return {}; } }
function guardar(todo){ try { localStorage.setItem(CLAVE, JSON.stringify(todo)); } catch(e){} }
function hoy(){
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const texto = (el) => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
const plural = (n, uno, varios) => n === 1 ? '1 ' + uno : n + ' ' + varios;
const raf = (f) => (window.requestAnimationFrame ? window.requestAnimationFrame(f) : setTimeout(f, 16));

/* Número del epígrafe sin las letras del prefijo («PR4.2.2» → «4.2.2»). */
function numeroDe(tarjeta){
  return texto(tarjeta.querySelector('.sig')).slice(texto(tarjeta.querySelector('.sig-pref')).length);
}

/* Las teclas J y K no deben saltar con una capa abierta encima de la lectura. */
function capaAbierta(){
  if(document.body.classList.contains('search-open') || document.body.classList.contains('nav-sheet-open')) return true;
  if(!window.getComputedStyle) return false;
  return ['examOverlay', 'gamesOverlay', 'planOverlay', 'refPreviewOverlay'].some((id) => {
    const el = document.getElementById(id);
    return !!el && window.getComputedStyle(el).display !== 'none';
  });
}

export function mountLectura(root, tema, { signal } = {}){
  const content = root.querySelector('#temaContent');
  const wrap = root.querySelector('.wrap');
  const sw = root.querySelector('#lecSwitch');
  const navBtn = root.querySelector('#lecTaparBtn');
  const estado = root.querySelector('#lecEstado');
  const reinicio = root.querySelector('#lecReinicio');
  const lateral = root.querySelector('#lecIndice');
  const pop = root.querySelector('#lecIndicePop');
  const barra = root.querySelector('#lecRastro');
  const viejo = root.querySelector('#toggleRepaso');
  if(viejo) viejo.hidden = true;   // en lectura manda el interruptor
  const tapando = () => document.body.classList.contains('repaso');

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
  /* Acento por bloque: tres colores en rotación para orientarse (lo pinta el CSS).
     Solo atributos: ni texto ni id cambian. */
  bandas.forEach((b, i) => {
    const k = String(i % 3);
    b.el.setAttribute('data-bloque', k);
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

  /* ---- Estado: quedan, a repasar ---- */
  function cuenta(cs){
    return {
      n: cs.length,
      q: cs.filter((c) => !c.classList.contains('revealed')).length,
      r: cs.filter((c) => c.getAttribute('data-repaso') === 'r').length
    };
  }
  const fraseCuenta = (c, tapa) => (tapa
    ? (c.q ? 'Quedan ' + c.q + ' de ' + c.n + ' por destapar' : (c.n === 1 ? 'Destapado' : 'Destapados los ' + c.n))
    : plural(c.n, 'punto', 'puntos'))
    + (c.r ? ' · ' + c.r + ' a repasar' : '');

  /* Progreso del tema: lo que sabes («La sabía»), lo de hoy y lo que toca repasar.
     Sale en el panel, en la cabecera del desplegable «Índice» y, en compacto, en la
     barra de rastro. «La sabía» y «A repasar» se cuentan de las tarjetas (así se
     sigue cualquier cambio); «hoy» sale de las fechas guardadas. */
  function pintarProgreso(){
    const mio = leer()[tema.id] || {}, dia = hoy();
    const ids = new Set(tarjetas.map((c) => c.getAttribute('data-mark-id')));
    let hoyN = 0;
    for(const id in mio) if(ids.has(id) && mio[id] && mio[id].n === 's' && mio[id].d === dia) hoyN++;
    const hechos = tarjetas.filter((c) => c.getAttribute('data-repaso') === 's').length;
    const repasar = tarjetas.filter((c) => c.getAttribute('data-repaso') === 'r').length;
    const p = total ? hechos / total : 0;
    const html = '<p class="lec-prog-t">Tu progreso</p>'
      + '<p class="lec-prog-cifra"><b>' + hechos + '</b> de ' + total + '</p>'
      + '<div class="lec-prog-barra" role="progressbar" aria-label="Puntos que sabes" aria-valuemin="0" aria-valuemax="' + total
      + '" aria-valuenow="' + hechos + '" style="--p:' + p.toFixed(4) + '"><i></i></div>'
      + '<p class="lec-prog-det">' + (hechos || repasar
        ? '<span>Hoy: ' + hoyN + '</span><span>A repasar: ' + repasar + '</span>'
        : 'Aún no has marcado ningún punto') + '</p>';
    root.querySelectorAll('.lec-prog').forEach((el) => { el.innerHTML = html; });
    const rp = root.querySelector('#lecRP');
    if(rp) rp.textContent = hechos + '/' + total;
    if(barra) barra.style.setProperty('--p', p.toFixed(4));
  }

  function pintar(){
    const on = tapando();
    if(sw) sw.setAttribute('aria-checked', on ? 'true' : 'false');
    if(navBtn){ navBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); navBtn.classList.toggle('on', on); }
    const g = cuenta(tarjetas);
    if(estado) estado.textContent = !on
      ? 'Ahora se lee todo seguido.'
      : (g.q ? 'Quedan ' + g.q + ' de ' + g.n + ' por destapar.' : 'Destapadas las ' + g.n + '.')
        + (g.r ? ' ' + g.r + ' a repasar.' : '');
    /* Recuento de cada bloque: un atributo que pinta `.band::after` (no es texto). */
    for(const b of bandas){
      if(!b.cards.length){ b.el.removeAttribute('data-lec-cuenta'); continue; }
      b.el.setAttribute('data-lec-cuenta', fraseCuenta(cuenta(b.cards), true));
    }
    if(reinicio) reinicio.hidden = !(on && g.q < g.n);
    pintarProgreso();
    if(indice) indice.reflejar(on);
  }

  /* ---- «¿Cómo te ha ido?»: botones VACÍOS al pie de cada punto (rótulos por CSS) ---- */
  function aplicar(c, n){
    if(n) c.setAttribute('data-repaso', n); else c.removeAttribute('data-repaso');
    c.querySelectorAll('.lec-v').forEach((b) => b.setAttribute('aria-pressed', b.getAttribute('data-nota') === n ? 'true' : 'false'));
  }
  const notas = leer()[tema.id] || {};
  for(const c of tarjetas){
    c.insertAdjacentHTML('beforeend',
      '<div class="lec-valora" role="group" aria-label="¿Cómo te ha ido?">'
      + '<button type="button" class="lec-v" data-nota="s" aria-pressed="false" aria-label="La sabía"></button>'
      + '<button type="button" class="lec-v" data-nota="r" aria-pressed="false" aria-label="A repasar"></button>'
      + '<button type="button" class="lec-retapar" aria-label="Volver a tapar la respuesta"></button></div>');
    const g = notas[c.getAttribute('data-mark-id')];
    if(g && g.n) aplicar(c, g.n);
  }
  content.addEventListener('click', (e) => {
    const b = e.target.closest('.lec-v');
    if(b){
      const c = b.closest('.card'), id = c.getAttribute('data-mark-id');
      const n = c.getAttribute('data-repaso') === b.getAttribute('data-nota') ? '' : b.getAttribute('data-nota');
      const todo = leer(); const mio = todo[tema.id] || (todo[tema.id] = {});
      if(n) mio[id] = { n, d: hoy() }; else delete mio[id];
      guardar(todo); aplicar(c, n); pintar();
      return;
    }
    /* Al volver a tapar desde el pie, el punto se encoge: si su título ha quedado
       por encima de la pantalla, se vuelve a él para no perder el sitio. */
    const r = e.target.closest('.lec-retapar');
    if(r){
      const c = r.closest('.card');
      setTimeout(() => {
        if(c.getBoundingClientRect().top < tope()) c.scrollIntoView({ behavior: 'instant', block: 'start' });
      }, 0);
    }
  }, { signal });

  /* ---- Tapar / destapar ---- */
  /* Al tapar o destapar todo, la página cambia mucho de alto: se conserva el
     punto de lectura recolocando el scroll lo que se haya movido la tarjeta. */
  function setTapar(on){
    const ref = actualVisible();
    const antes = ref ? ref.getBoundingClientRect().top : 0;
    document.body.classList.toggle('repaso', on);
    if(ref) window.scrollBy(0, ref.getBoundingClientRect().top - antes);
    pintar();
  }
  if(sw) sw.addEventListener('click', () => setTapar(!tapando()), { signal });
  if(navBtn) navBtn.addEventListener('click', () => setTapar(!tapando()), { signal });
  /* «Empezar de nuevo» vuelve a tapar todo lo destapado. No borra «La sabía / A
     repasar» (eso se cambia punto a punto). */
  if(reinicio) reinicio.addEventListener('click', () => {
    tarjetas.forEach((c) => {
      c.classList.remove('revealed');
      const b = c.querySelector('.lec-destapar');
      if(b){ b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'Destapar la respuesta'); }
    });
    pintar();
  }, { signal });
  /* Tras cualquier clic (destapar, un salto a un ancla) se repinta el recuento.
     Con retardo: el clic que destapa lo atiende otro oyente. */
  root.addEventListener('click', () => setTimeout(pintar, 0), { signal });
  /* Saltos que destapan sin clic dentro de la vista (buscador, examen): los avisa revealAnchor. */
  document.addEventListener('lec:cambio', pintar, { signal });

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
  let pendiente = false;
  const alMover = () => {
    if(pendiente) return;
    pendiente = true;
    raf(() => { pendiente = false; seguir(); });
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
      if(f.parte && f.parte.id) h += '<li><a href="' + esc(ruta(f.parte.id)) + '" data-ir="' + esc(f.parte.id) + '">' + esc(texto(f.parte.querySelector('h2'))) + '</a></li>';
      if(f.banda && f.banda.id) h += '<li><a href="' + esc(ruta(f.banda.id)) + '" data-ir="' + esc(f.banda.id) + '">Bloque ' + esc(texto(f.banda.querySelector('.rom'))) + '</a></li>';
      if(f.sec) h += '<li><a href="' + esc(ruta(f.sec.getAttribute('data-mark-id'))) + '" data-mark="' + esc(f.sec.getAttribute('data-mark-id')) + '">Sección ' + esc(numeroDe(f.sec)) + '</a></li>';
      h += '<li class="lec-aqui" aria-current="location"><span class="n">' + esc(numeroDe(c)) + '</span> ' + esc(texto(c.querySelector('.name'))) + '</li>';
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
    let h = '<p class="lec-ind-t">Índice</p><ol class="lec-ind">', abierta = false;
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
          + '<p class="cuenta"><span class="ct"></span><span class="bx"></span></p>'
          + '<div class="bp" aria-hidden="true"><i></i></div><ol class="sus-puntos">';
        abierta = true;
      } else {
        const id = p.getAttribute('data-mark-id');
        h += '<li class="lec-i-ep"><a href="' + esc(ruta(id)) + '" data-mark="' + esc(id) + '"><span class="m"></span>'
          + '<span class="tx"><span class="n">' + esc(numeroDe(p)) + '</span><span class="t">' + esc(texto(p.querySelector('.name'))) + '</span></span></a></li>';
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
       navegador cambia. Con «Tapar» puesto, ir a un punto NO lo destapa. */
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
    /* «La sabía / A repasar» y lo que queda por destapar también se ven en el índice. */
    function reflejar(tapa){
      for(const caja of copias){
        caja.querySelectorAll('a[data-mark]').forEach((a) => {
          const i = tarjetas.findIndex((c) => c.getAttribute('data-mark-id') === a.getAttribute('data-mark'));
          const c = tarjetas[i];
          if(!c) return;
          a.setAttribute('data-est', c.getAttribute('data-repaso') === 'r' ? 'repasar' : (c.classList.contains('revealed') ? 'destapado' : 'tapado'));
          /* la prioridad que se puso con el botón de las barras, como marca fina en el índice */
          const nivel = c.getAttribute('data-mark-level');
          if(nivel) a.setAttribute('data-prio', nivel); else a.removeAttribute('data-prio');
        });
        caja.querySelectorAll('li[data-banda]').forEach((li) => {
          const b = bandas.find((x) => x.el.id === li.getAttribute('data-banda'));
          const ct = li.querySelector('.cuenta .ct');
          if(b && ct){
            ct.textContent = fraseCuenta(cuenta(b.cards), tapa);
            const sabidos = b.cards.filter((c) => c.getAttribute('data-repaso') === 's').length;
            const bx = li.querySelector('.cuenta .bx');
            if(bx) bx.textContent = sabidos + '/' + b.cards.length + ' sabidos';
            li.style.setProperty('--p', b.cards.length ? (sabidos / b.cards.length).toFixed(4) : '0');
          }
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
    vigia.observe(content, { attributes: true, attributeFilter: ['data-mark-level', 'data-repaso'], subtree: true });
    if(signal) signal.addEventListener('abort', () => vigia.disconnect());
  }

  /* Otra pestaña (o cualquier otro sitio) cambia las notas: se releen y se repinta. */
  window.addEventListener('storage', (e) => {
    if(e.key && e.key !== CLAVE) return;
    const nuevas = leer()[tema.id] || {};
    for(const c of tarjetas){
      const g = nuevas[c.getAttribute('data-mark-id')];
      aplicar(c, g && g.n ? g.n : '');
    }
    pintar();
  }, { signal });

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
  seguir();
  return { pintar, setTapar };
}
