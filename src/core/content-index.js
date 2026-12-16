/* Índice de contenido genérico para el BUSCADOR GLOBAL.

   Todas las apps del SDK pintan sus temas con la misma estructura (bandas `.band`,
   tarjetas `.node`/`.card` con `.name`, artículos `.art-block`, chuletas `.cheat`). Aquí se
   pinta cada tema en un contenedor desmontado y se recorre UNA vez, sin topes: cada punto
   se lleva TODO su texto —resumen, desarrollo, tablas, pies y rótulos de figuras, código y
   el texto literal que ofrezca `engine.source` aunque no esté pintado—. Lo que va suelto
   entre tarjetas es de la banda o del apartado que lo precede.

   Cada trozo de texto guarda su CAMPO (número, título, negritas, cuerpo, código…), que es
   lo que pesa al puntuar, y el ANCLA del apartado más concreto, que es adonde lleva.

   Es 100% agnóstico de la asignatura. Se construye una sola vez y se cachea. La forma es un
   índice inverso en arrays tipados (palabra → posiciones): buscar no recorre textos.
   La búsqueda está en `search-query.js`; las palabras, en `search-words.js`. */
import { allTemas, bloqueOf, materiaOf } from '../registry.js';
import { anchorId, config } from '../config.js';
import { normalize, clean, palabras, juntas, articulos } from './search-words.js';
import { buscarEn, detalleDe } from './search-query.js';

export { normalize };

/* Campos. El orden es el índice de la tabla de pesos de `search-query.js`. Del contexto hay
   varios: la norma del propio punto (la de su clave), su banda y su apartado, el tema, y lo
   que dice todo eso cuando el punto ya tiene norma propia (un artículo del RGPD dentro del
   apartado de la LO 3/2018 no es de la LO 3/2018). */
export const CAMPO = { NUM: 0, TITULO: 1, DESTACADO: 2, CUERPO: 3, CODIGO: 4, LITERAL: 5, SUELTO: 6, CONTEXTO: 7, CONTEXTO_BANDA: 8, CONTEXTO_TEMA: 9, CONTEXTO_AJENO: 10 };
const C = CAMPO;

function temaNumber(t, i){
  const m = String(t.k || '').match(/\b(\d+)\b/);
  return m ? m[1] : String(i + 1);
}

/* ---------- array tipado que crece ---------- */
class Lista {
  constructor(Tipo, n = 4096){ this.a = new Tipo(n); this.n = 0; }
  push(v){
    if(this.n === this.a.length){ const b = new this.a.constructor(this.n * 2); b.set(this.a); this.a = b; }
    this.a[this.n++] = v;
  }
  fin(){ return this.a.slice(0, this.n); }
}

/* Un resultado posible. Los campos públicos son los de siempre; el texto no se guarda
   aparte: se lee de los trozos del índice. */
class Punto {
  #ix;
  constructor(ix, d){ this.#ix = ix; Object.assign(this, d); }
  get text(){
    const { tipoTrozo } = this.#ix, out = [];
    for(let s = this.trozoA; s < this.trozoB; s++)
      if(tipoTrozo[s] !== C.NUM && tipoTrozo[s] !== C.TITULO && tipoTrozo[s] !== C.CONTEXTO) out.push(this.#ix.texto(s));
    return out.join(' ');
  }
}

/* Copia suelta de una cadena. Un recorte (`slice`) o un atributo del DOM mantiene viva la
   cadena de la que sale, que aquí es el HTML entero del tema: varios MB por tema. */
const copia = (s) => s.length < 13 ? s : s.split('').join('');

/* Aparte, para que la función no se quede con todo lo que se usó al construir. */
const lector = (textos) => (t) => textos[t].slice(0, -1);

/* ---------- construcción ---------- */
class Constructor {
  constructor(temas){
    this.sabidas = new Map();         // palabra tal cual → cómo se guarda
    this.formas = new Map();          // palabra → id
    this.nombres = [];                // id → palabra
    this.claves = new Map();          // singular → [ids]
    this.claveDeForma = [];           // id → su singular ('' en las que no son palabras)
    this.ids = new Lista(Int32Array, 1 << 16);
    this.pos = new Lista(Int32Array, 1 << 16);
    this.campo = new Lista(Uint8Array, 1 << 16);
    this.textos = [];                 // texto de cada trozo, con un espacio al final (ver `trozo`)
    this.intern = new Map();          // anclas ya copiadas
    this.anclas = [];                 // ancla de cada trozo
    this.tipoTrozo = [];              // campo base de cada trozo
    this.iniTrozo = new Lista(Int32Array);   // primera posición de cada trozo
    this.docs = [];
    this.glosario = new Map();        // sigla → [significados]
    this.siglas = new Map();          // sigla en minúsculas → [siglas]
    this.glosa(config().glossary);    // todos por adelantado: una sigla de un tema sale en otros
    for(const t of temas) this.glosa(t.glossary);
  }
  id(forma, clave){
    let id = this.formas.get(forma);
    if(id === undefined){
      id = this.nombres.length; forma = copia(forma); clave = clave.length === forma.length ? (clave === forma ? forma : copia(clave)) : copia(clave);
      this.formas.set(forma, id); this.nombres.push(forma); this.claveDeForma.push(clave);
      if(clave){ const l = this.claves.get(clave); if(l) l.push(id); else this.claves.set(clave, [id]); }
    } else if(clave && !this.claveDeForma[id]){
      this.claveDeForma[id] = clave;
      const l = this.claves.get(clave); if(l) l.push(id); else this.claves.set(clave, [id]);
    }
    return id;
  }
  apunta(forma, clave, pos){ this.ids.push(this.id(forma, clave)); this.pos.push(pos); }

  /* `marcas` = [[desde, campo], …] dentro del texto, en orden. */
  trozo({ texto, ancla, campo, marcas }){
    /* El espacio obliga a hacer una cadena nueva: guardar la del DOM tal cual mantendría
       vivo el HTML entero del tema. */
    const t = texto + ' ', ps = palabras(t, this.sabidas);
    if(!ps.length) return;
    this.textos.push(campo === C.CONTEXTO ? ' ' : t);
    let an = this.intern.get(ancla);
    if(an === undefined) this.intern.set(an = copia(ancla || ''), an);
    this.anclas.push(an); this.tipoTrozo.push(campo);
    const p0 = this.campo.n;
    this.iniTrozo.push(p0);
    const arts = campo === C.CONTEXTO ? [] : articulos(t);
    let mk = 0, cp = campo, ka = 0;
    arts.sort((a, b) => a.i - b.i);
    for(let k = 0; k < ps.length; k++){
      const p = ps[k], pos = p0 + k;
      while(marcas && mk < marcas.length && marcas[mk][0] <= p.i) cp = marcas[mk++][1];
      this.campo.push(cp);
      /* Casi todas las palabras se repiten: lo averiguado la primera vez se queda en `ya`. */
      const ya = p.ya;
      if(ya){
        if(ya.id === undefined){ ya.id = this.id(p.forma, p.clave); ya.sigla = this.glosario.has(t.slice(p.i, p.f)); }
        this.ids.push(ya.id); this.pos.push(pos);
      } else this.apunta(p.forma, p.clave, pos);
      if(p.signo) this.apunta(p.signo, '', pos);
      /* Sigla del glosario escrita tal cual («PAGe», no «page»). */
      if(ya ? ya.sigla : p.f - p.i < 14){
        const tal = t.slice(p.i, p.f);
        if(this.glosario.has(tal)) this.apunta('=' + tal, '', pos);
      }
      while(ka < arts.length && arts[ka].i < p.f){
        if(arts[ka].i >= p.i) this.apunta((arts[ka].rango ? '§r' : '§') + arts[ka].n, '', pos);
        ka++;
      }
    }
    for(const j of juntas(t, ps)){
      this.apunta(j.junta, '', p0 + j.k);
      const tal = ps.slice(j.k, j.k + j.n).map(p => t.slice(p.i, p.f)).join('');
      if(this.glosario.has(tal)) this.apunta('=' + tal, '', p0 + j.k);
    }
  }
  punto(d, trozos){
    const trozoA = this.tipoTrozo.length, posA = this.campo.n;
    for(const t of trozos) this.trozo(t);
    this.docs.push({ ...d, anchor: copia(d.anchor), trozoA, trozoB: this.tipoTrozo.length, posA, posB: this.campo.n, i: this.docs.length });
  }
  glosa(g){
    for(const [sigla, sig] of Object.entries(g || {})){
      if(typeof sig !== 'string' || sigla.length < 2) continue;
      for(const s of new Set([sigla, sigla.replace(/[^\p{L}\p{N}]/gu, '')])){
        if(s.length < 2) continue;
        const l = this.glosario.get(s);
        if(!l) this.glosario.set(s, [sig]); else if(!l.includes(sig)) l.push(sig);
        const n = normalize(s), ls = this.siglas.get(n);
        if(!ls) this.siglas.set(n, [s]); else if(!ls.includes(s)) ls.push(s);
      }
    }
  }
  /* Ordena las apariciones por palabra (contando, sin ordenar): `post[ini[id]…ini[id+1]]`
     son las posiciones de la palabra `id`, de menor a mayor. */
  acaba(){
    const n = this.nombres.length, N = this.ids.n;
    const ini = new Int32Array(n + 1);
    for(let k = 0; k < N; k++) ini[this.ids.a[k] + 1]++;
    for(let k = 0; k < n; k++) ini[k + 1] += ini[k];
    const sig = ini.slice(0, n), post = new Int32Array(N);
    for(let k = 0; k < N; k++) post[sig[this.ids.a[k]]++] = this.pos.a[k];
    const ix = {
      formas: this.formas, nombres: this.nombres, claves: this.claves, claveDeForma: this.claveDeForma,
      ini, post, campo: this.campo.fin(), anclas: this.anclas, tipoTrozo: this.tipoTrozo,
      iniTrozo: this.iniTrozo.fin(), glosario: this.glosario, siglas: this.siglas, orden: null, cache: new Map()
    };
    ix.texto = lector(this.textos);
    /* posición → punto, y lo que mide cada punto (para no premiar a los largos) */
    const D = this.docs.length;
    ix.docDe = new Uint16Array(ix.campo.length);
    ix.largo = new Float32Array(D); ix.largoTit = new Float32Array(D); ix.largoNum = new Float32Array(D);
    for(const d of this.docs){
      ix.docDe.fill(d.i, d.posA, d.posB);
      for(let p = d.posA; p < d.posB; p++){
        const c = ix.campo[p];
        if(c === C.TITULO) ix.largoTit[d.i]++; else if(c === C.NUM) ix.largoNum[d.i]++; else if(c < C.CONTEXTO) ix.largo[d.i]++;
      }
    }
    ix.docs = [];
    for(const d of this.docs) ix.docs.push(new Punto(ix, d));
    return ix;
  }
}

/* ---------- del DOM a trozos ---------- */
/* Adornos y mandos del SDK: no son temario. */
const ADORNO = '.chev,.bulb,.mark-btn,.note-btn,.rel-badge,.u-compat,.disclosure,'
  + '.lec-pie,.lec-des-fin,.card--unico > .card-head > .illus[hidden],.card-head > .illus[aria-hidden="true"],'
  /* En texto único el resumen que se queda oculto repite lo que se ve: no se busca. */
  + '.card--unico .desc[hidden],.card--unico .desc-resto[hidden],.card--unico .art-hd[hidden]';
const ES_PUNTO = '.band, .node, .art-block[id], .cheat';
const TITULAR = 'h1,h2,h3,h4,summary,.cheat-title';
const EN_LINEA = new Set(['SPAN', 'B', 'STRONG', 'I', 'EM', 'U', 'A', 'CODE', 'KBD', 'SAMP', 'VAR', 'SMALL', 'SUB', 'SUP', 'MARK', 'ABBR', 'BUTTON',
  'S', 'DEL', 'INS', 'Q', 'CITE', 'DFN', 'TIME', 'LABEL', 'TSPAN', 'FONT', 'TT', 'BDI', 'WBR', 'INPUT', 'OPTION', 'BR', 'IMG']);
const SIN_HUECO = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'A', 'CODE', 'KBD', 'SAMP', 'VAR', 'SUB', 'SUP', 'MARK', 'ABBR', 'S', 'DEL', 'INS', 'Q', 'DFN', 'WBR', 'FONT', 'TT']);
const DESTACA = new Set(['B', 'STRONG', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TH', 'CAPTION', 'SUMMARY', 'DT', 'DFN', 'LEGEND']);

const etiqueta = (el) => (el.tagName || '').toUpperCase();
const clase = (el, c) => (' ' + (el.getAttribute('class') || '') + ' ').includes(' ' + c + ' ');
const NUNCA = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'DEFS', 'MARKER']);
export function esAdorno(el){          // se llama por cada elemento: casi todos se van sin mirar selectores
  if(NUNCA.has(etiqueta(el))) return true;
  return el.hasAttribute('class') && el.matches(ADORNO);
}
/* Rótulos de botones que se repiten por el tema («Siguiente», «Copiar»): son mandos. */
export function mandosRepetidos(box){
  const n = new Map();
  box.querySelectorAll('button').forEach(b => {
    if(b.hasAttribute('data-ref')) return;
    const t = clean(b.textContent);
    if(t) n.set(t, (n.get(t) || 0) + 1);
  });
  return new Set([...n].filter(([t, k]) => k > 2 || !/\p{L}/u.test(t)).map(([t]) => t));
}
const esMando = (b, repetidos) => !b.hasAttribute('data-ref') && repetidos.has(clean(b.textContent));

/* Recoge el texto de un elemento en trozos. Un trozo es un bloque (párrafo, fila de tabla,
   elemento de lista…): lo que se enseña junto. */
class Recogedor {
  constructor(salida, { ancla, repetidos, dentro, adornos }){
    this.salida = salida; this.adornos = adornos; this.anclaBase = ancla || ''; this.repetidos = repetidos;
    this.dentro = dentro || null;       // puntos anidados que se dejan para después
    this.ids = null;                    // Map id → punto, si interesa
    this.buf = ''; this.marcas = []; this.ultimo = -1; this.vistos = new Set();
  }
  corta(){
    const t = this.buf.trimEnd();
    if(t && /[\p{L}\p{N}]/u.test(t)){
      const clave = t + '\u0001' + this.campoTrozo;
      if(!this.vistos.has(clave)){
        this.vistos.add(clave);
        this.salida.push({ texto: t, ancla: this.anclaTrozo || this.anclaBase, campo: this.campoTrozo, marcas: this.marcas.length > 1 ? this.marcas : null });
        if(this.marcas.length === 1) this.salida[this.salida.length - 1].campo = this.marcas[0][1];
      }
    }
    this.buf = ''; this.marcas = []; this.ultimo = -1;
  }
  hueco(){ if(this.buf && !this.buf.endsWith(' ')) this.buf += ' '; }
  pon(s, campo, st){
    let x = s.normalize('NFC').replace(/\s+/g, ' ');
    if(!this.buf){ x = x.trimStart(); if(!x) return; this.anclaTrozo = st.ancla; this.campoTrozo = st.base; }
    else if(this.buf.endsWith(' ') && x[0] === ' ') x = x.slice(1);
    if(!x) return;
    /* tras un hueco puesto por nosotros, la puntuación se pega a lo anterior */
    if(this.pegable && /^[.,;:)\]»%!?…]/.test(x)) this.buf = this.buf.trimEnd();
    this.pegable = false;
    if(campo !== this.ultimo){ this.marcas.push([this.buf.length, campo]); this.ultimo = campo; }
    this.buf += x;
  }
  separa(){ if(this.buf && !/[\s(\[«¿¡]$/.test(this.buf)){ this.buf += ' '; this.pegable = true; } }

  /* st: { ancla, base (campo del trozo), campo (el de este texto), fila, codigo } */
  hijos(el, st){ for(let n = el.firstChild; n; n = n.nextSibling) this.nodo(n, st); }
  nodo(n, st){
    if(n.nodeType === 3){ this.pon(n.nodeValue, st.campo, st); return; }
    if(n.nodeType !== 1 || this.adornos.has(n) || NUNCA.has(etiqueta(n))) return;
    if(this.dentro && n.hasAttribute('class') && n.matches(ES_PUNTO)){ this.corta(); this.dentro.push(n); return; }
    const tag = etiqueta(n), c = n.getAttribute('class');
    const s = { ancla: st.ancla, base: st.base, campo: st.campo, fila: st.fila, codigo: st.codigo, oculto: st.oculto, svg: st.svg };
    if(n.id && !st.svg){ if(!st.oculto) s.ancla = n.id; if(this.ids) this.ids(n.id, st.oculto); }
    /* Apartados que la tarjeta guarda ocultos porque enseña su resumen y la ley va aparte:
       se encuentran, pero pesan menos y llevan a la tarjeta. Con desarrollo se pueden abrir. */
    if(c && clase(n, 'puntos') && n.hasAttribute('hidden') && n.closest('.card--lec-resumen:not(.card--lec-desarrollo)')){
      s.oculto = true; s.campo = s.base = C.LITERAL;
    }
    if(tag === 'SVG' || tag === 'IMG'){ this.figura(n, s, tag); return; }
    if(tag === 'BUTTON'){
      if(esMando(n, this.repetidos)) return;
      if(!n.hasAttribute('data-ref')) s.campo = Math.max(s.campo, C.CODIGO);
    }
    if(tag === 'BR' || tag === 'INPUT'){ this.hueco(); return; }
    if(tag === 'PRE' || tag === 'TEXTAREA'){ s.codigo = true; s.campo = s.base = Math.max(st.base, C.CODIGO); }
    if(s.campo === C.CUERPO && (DESTACA.has(tag) || (c && (clase(n, 'art-hd-title') || clase(n, 'art-title'))))) s.campo = C.DESTACADO;
    if(tag === 'CODE' && !EN_LINEA.has(etiqueta(n.parentElement)) && n.querySelector('span')){ s.codigo = true; s.campo = Math.max(s.campo, C.CODIGO); }
    if(tag === 'TR'){ this.corta(); s.fila = true; this.hijos(n, s); this.corta(); return; }
    if(tag === 'TD' || tag === 'TH'){
      const antes = this.buf.length;
      if(this.buf) this.buf = this.buf.trimEnd() + ' · ';
      const lleno = this.buf.length;
      this.hijos(n, s);
      if(antes && this.buf.length === lleno) this.buf = this.buf.slice(0, antes);
      return;
    }
    if(EN_LINEA.has(tag)){
      if(tag === 'SUP' && /\d$/.test(this.buf) && /^\s*[\d−-]/.test(n.textContent)) this.buf += '^';
      const hueco = !SIN_HUECO.has(tag) && !s.codigo;
      if(hueco) this.separa();
      this.hijos(n, s);
      if(hueco) this.separa();
      return;
    }
    /* bloque */
    if(st.fila || st.codigo){ this.separa(); this.hijos(n, s); this.separa(); return; }
    this.corta(); this.hijos(n, s); this.corta();
  }
  /* Figuras: sus rótulos, y el texto alternativo. Un dibujo es un solo trozo. */
  figura(n, st, tag){
    if(!st.fila) this.corta();
    const s = { ...st, svg: true, campo: Math.max(st.campo, C.CODIGO) };
    s.base = st.fila ? st.base : s.campo;
    const rot = [n.getAttribute(tag === 'IMG' ? 'alt' : 'aria-label')];
    if(tag === 'SVG') n.querySelectorAll('title, desc, text').forEach(t => {
      rot.push([...t.childNodes].map(c => c.textContent).join(t.querySelector && t.querySelector('tspan') ? ' ' : ''));
    });
    const t = rot.map(clean).filter(Boolean).join(' · ');
    if(t){ this.separa(); this.pon(t, s.campo, s); this.separa(); }
    if(!st.fila) this.corta();
  }
}

const sinId = (el) => !el.closest('svg');
const primerId = (el) => el.id || ((([...el.querySelectorAll('[id]')]).find(sinId)) || {}).id || '';

/* Texto de un rótulo corto (número, título) sin los botones que lleve colgados. */
function rotulo(el, quitar){
  if(!el) return '';
  const r = [];
  const w = (n) => {
    if(n.nodeType === 3) r.push(n.nodeValue);
    else if(n.nodeType === 1 && !esAdorno(n) && !(quitar && n.matches(quitar))){
      if(etiqueta(n) === 'BR') r.push(' ');
      for(let h = n.firstChild; h; h = h.nextSibling) w(h);
    }
  };
  w(el);
  return clean(r.join('').normalize('NFC'));
}

/* Indexa UN tema, a trozos: es un generador que cede tras cada punto, para que el
   precalentado pueda parar cuando se le acaba el hueco. */
function* indexaTema(B, tema, ti){
  const num = temaNumber(tema, ti);
  const mat = materiaOf(tema), bl = bloqueOf(tema);
  const blLabel = bl ? bl.label : '';
  const crumb = [mat ? mat.label : '', blLabel].filter(Boolean).map(s => s + ' › ').join('');
  const box = document.createElement('div');
  try { tema.renderContent(box); } catch(e){ return; }   // un tema que falle no rompe el resto
  yield;
  const repetidos = mandosRepetidos(box);
  const adornos = new Set(box.querySelectorAll(ADORNO));      // de una vez: mirarlo elemento a elemento cuesta mucho más

  const comun = { temaId: tema.id, temaNum: num, temaK: tema.k, temaTitulo: tema.titulo || '', bloque: blLabel, materiaId: mat ? mat.id : null };
  const hechos = [];            // { d, trozos } en orden de documento
  const porId = new Map();      // id → punto
  const tapados = new Set();    // ids que no se ven: no sirven de destino
  const crea = (d, trozos, padre) => {
    const x = { d: { ...comun, ...d }, trozos, padre };
    const cab = [];
    if(d.num) cab.push({ texto: d.num, ancla: d.anchor, campo: C.NUM });
    if(d.title) cab.push({ texto: d.title, ancla: d.anchor, campo: C.TITULO });
    trozos.unshift(...cab);
    hechos.push(x);
    return x;
  };
  const base = 'Tema ' + num;
  /* El propio tema: sale cuando se busca el tema, y recoge lo que va antes de la primera banda. */
  const elTema = crea({ kind: 'tema', num: '', title: clean(tema.titulo || tema.k || ''), anchor: '', path: crumb + base },
    [tema.k, tema.descripcion].map(clean).filter(Boolean).map(t => ({ texto: t, ancla: '', campo: C.SUELTO })), null);
  elTema.trozos.unshift({ texto: base, ancla: '', campo: C.NUM });          // «tema 5»
  let apartado = null, banda = null;
  const contenedor = () => banda || apartado || elTema;
  const ruta = () => crumb + base + [apartado, banda].filter(Boolean).map(x => ' › ' + x.d.title).join('');

  const recoge = (el, salida, opc) => {
    const r = new Recogedor(salida, { ancla: opc.ancla, repetidos, dentro: opc.dentro, adornos });
    if(opc.punto) r.ids = (id, oculto) => { if(!porId.has(id)) porId.set(id, opc.punto); if(oculto) tapados.add(id); };
    const st = { ancla: opc.ancla || '', base: opc.campo, campo: opc.campo, fila: false, codigo: false };
    if(opc.hijos) r.hijos(el, st); else r.nodo(el, st);
    r.corta();
    return salida;
  };

  function* procesa(el){
    if(el.nodeType === 3){
      const t = clean(el.nodeValue);
      if(t) contenedor().trozos.push({ texto: t, ancla: contenedor().d.anchor, campo: C.SUELTO });
      return;
    }
    if(el.nodeType !== 1 || adornos.has(el) || NUNCA.has(etiqueta(el))) return;
    const esP = el.matches(ES_PUNTO) || (clase(el, 'card') && !el.closest('.node') && el.querySelector('.name, .label'));
    if(!esP){
      if(el.querySelector(ES_PUNTO) || (el.querySelector('.card .name') && !el.closest('.node'))){
        for(let n = el.firstChild; n; n = n.nextSibling) yield* procesa(n);
        return;
      }
      /* Cabecera de apartado u otro bloque suelto con título e id: es un destino por sí mismo. */
      const tEl = el.id && !el.closest('svg') ? el.querySelector(TITULAR) : null;
      const title = rotulo(tEl);
      if(title){
        const x = crea({ kind: 'band', num: '', title, anchor: el.id, path: crumb + base }, [], contenedor());
        x.suelto = true;
        porId.set(el.id, x);
        tEl.remove();
        recoge(el, x.trozos, { ancla: el.id, campo: C.SUELTO, punto: x });
        if(clase(el, 'apartado-head')){ apartado = x; banda = null; x.padre = elTema; x.esApartado = true; }
      } else {
        const p = contenedor();
        recoge(el, p.trozos, { ancla: p.d.anchor, campo: C.SUELTO, punto: p });
      }
      yield;
      return;
    }
    if(clase(el, 'band')){
      const t = el.querySelector('h1,h2,h3'), n = el.querySelector('.rom'), k = el.querySelector('.k');
      const x = crea({ kind: 'band', num: rotulo(n), title: rotulo(t), anchor: el.id || primerId(el), path: crumb + base }, [], apartado || elTema);
      if(x.d.anchor) porId.set(x.d.anchor, x);
      const kicker = rotulo(k);                        // suele traer la referencia oficial (4.1, «Ley 39/2015»…)
      if(kicker) x.trozos.push({ texto: kicker, ancla: x.d.anchor, campo: C.DESTACADO });
      [t, n, k].forEach(y => y && y.remove());
      recoge(el, x.trozos, { ancla: x.d.anchor, campo: C.SUELTO, punto: x });
      banda = x;
      yield;
      return;
    }
    if(clase(el, 'cheat')){
      /* Chuleta: rejilla de datos sueltos (plazos, cifras, mayorías). UN punto por chuleta, y
         cada casilla con su glosa en el mismo trozo: «3 meses · silencio». */
      const tEl = el.querySelector('h3, h4, .cheat-title');
      const title = rotulo(tEl);
      const anchor = primerId(el);
      const x = title ? crea({ kind: 'card', num: '', title, anchor, path: ruta() }, [], contenedor()) : contenedor();
      if(tEl) tEl.remove();
      const ancla = anchor || x.d.anchor;
      const celdas = [...el.querySelectorAll('.cell')];
      celdas.forEach(c => {
        const t = [...c.children].map(h => rotulo(h)).filter(Boolean).join(' · ') || rotulo(c);
        if(t) x.trozos.push({ texto: t, ancla, campo: title ? C.CUERPO : C.SUELTO });
        c.remove();
      });
      recoge(el, x.trozos, { ancla, campo: title ? C.CUERPO : C.SUELTO, punto: x });
      yield;
      return;
    }
    const art = clase(el, 'art-block');
    const nameEl = el.querySelector(art ? '.art-title' : '.name, .label');   // .label: tarjetas artesanales
    if(!nameEl){                                        // tarjeta sin nombre: su texto es de la banda
      const p = contenedor(), dentro = [];
      recoge(el, p.trozos, { ancla: primerId(el) || p.d.anchor, campo: C.SUELTO, hijos: true, dentro, punto: p });
      for(const h of dentro) yield* procesa(h);
      return;
    }
    const numEl = art ? el.querySelector('.art-num') : (nameEl.querySelector('.secn') || el.querySelector('.sig') || el.querySelector('.anum'));
    let numero = rotulo(numEl), title = rotulo(nameEl, '.secn');
    const m = !numero && title.match(/^(\d+(?:\.\d+)+)\s+(?=\S)/);      // el número escrito dentro del título
    if(m){ numero = m[1]; title = title.slice(m[0].length); }
    const card = el.matches('.card') ? el : el.querySelector('.card');
    const anchor = primerId(el) || (card && card.getAttribute('data-mark-id')) || '';
    const x = crea({ kind: 'card', num: numero, title, anchor, path: ruta() }, [], contenedor());
    if(anchor) porId.set(anchor, x);
    const dentro = [];
    nameEl.remove();
    if(numEl && numEl.parentElement && !numEl.closest('.art, .art-hd')) numEl.remove();
    recoge(el, x.trozos, { ancla: anchor, campo: C.CUERPO, hijos: true, dentro, punto: x });
    yield;
    for(const h of dentro) yield* procesa(h);
  }
  for(const n of [...box.childNodes]) yield* procesa(n);

  /* Texto literal que el tema ofrece en el motor, aunque no esté pintado. */
  const fuente = (tema.engine && tema.engine.source) || {};
  for(const [clave, s] of Object.entries(fuente)){
    if(!s || !Array.isArray(s.paragraphs)) continue;
    const x = porId.get(anchorId(clave));
    if(!x) continue;                                    // sin tarjeta donde leerlo no hay adónde llevar
    (x.claves || (x.claves = [])).push(clave);
    for(const p of s.paragraphs){
      const t = clean([p.n, String(p.text || '').replace(/<(?:br|\/p|\/li|\/div|\/td)[^>]*>/gi, ' ').replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')].filter(Boolean).join(' ').normalize('NFC'));
      const ap = p.n ? anchorId(clave, p.n) : '';
      if(t) x.trozos.push({ texto: t, ancla: ap && porId.get(ap) === x && !tapados.has(ap) ? ap : anchorId(clave), campo: C.LITERAL });
    }
  }
  yield;

  /* Contexto: de qué tema, apartado y norma es cada punto. No hace que un punto salga, pero
     deja pedir «artículo 59 del EBEP» aunque la tarjeta no repita «EBEP». */
  const significados = (t) => (t.match(/[\p{L}\p{N}.]{2,}/gu) || [])
    .flatMap(s => B.glosario.get(s) || B.glosario.get(s.replace(/\./g, '')) || []).map(s => s.split(/[(:;]/)[0]).join(' ');
  /* Un tema con varias normas las nombra todas en su título. Lo que también dice el título de
     un apartado es de ESE apartado: sus vecinos no lo heredan («Ley 4/2023» no es el contexto
     de los artículos de la LO 1/2004 por ir en el mismo tema). */
  const clavesDe = (s) => new Set(palabras(s).map(p => p.clave));
  const deApartado = new Map(hechos.filter(x => x.esApartado).map(x => [x, clavesDe(x.d.title)]));
  const delTema = [tema.titulo, String(tema.k || '').replace(/^Tema\s+\d+\s*·?/, '')].filter(Boolean).join(' · ');
  const heredado = (ap) => {
    const suyo = deApartado.get(ap);
    if(!suyo) return delTema;
    return delTema.split(/\s+/).filter(w => {
      const ps = palabras(w), es = (c) => ps.every(p => c.has(p.clave));
      return !ps.length || es(suyo) || ![...deApartado.values()].some(es);
    }).join(' ');
  };
  const heredados = new Map();
  const vistas = new Set(), guardados = new Map();
  for(const x of hechos){
    /* mismo destino y mismo título: es el mismo punto pintado dos veces */
    const cl = x.d.anchor + '\u0001' + x.d.title;
    if(x.d.kind !== 'tema'){ if(vistas.has(cl)) continue; vistas.add(cl); }
    const ctx = [[], [], []];                          // su norma, su banda y apartado, el tema
    let ap = x;
    while(ap && !ap.esApartado) ap = ap.padre;
    if(!heredados.has(ap)) heredados.set(ap, heredado(ap));
    (x.claves || []).slice(0, 1).forEach(k => ctx[0].push(k.replace(/[\d._-]+/g, ' ')));
    for(let p = x.padre; p && p !== elTema; p = p.padre)
      ctx[1].push(...p.trozos.filter(t => t.campo === C.TITULO || t.campo === C.DESTACADO).map(t => t.texto));
    if(x !== elTema) ctx[2].push(heredados.get(ap));
    let texto = '';
    const marcas = [], normaPropia = !!significados(ctx[0].join(' '));
    ctx.forEach((l, k) => {
      const t = clean(l.filter(Boolean).join(' · '));
      if(!t) return;
      marcas.push([texto.length, k && normaPropia ? C.CONTEXTO_AJENO : C.CONTEXTO + k]);
      texto += clean(t + ' ' + significados(t)) + ' · ';
    });
    if(texto) x.trozos.push({ texto, ancla: '', campo: C.CONTEXTO, marcas });
    x.d.padre = x.padre && guardados.has(x.padre) ? guardados.get(x.padre) : -1;
    guardados.set(x, B.docs.length);
    B.punto(x.d, x.trozos);
    yield;
  }
}

/* ---------- caché y precalentado ---------- */
let INDEX = null;

function entero(){
  if(INDEX) return INDEX;
  const temas = allTemas(), B = new Constructor(temas);
  for(let i = 0; i < temas.length; i++) for(const _ of indexaTema(B, temas[i], i));
  return INDEX = B.acaba();
}
/* Construye (y cachea) el índice completo de forma SÍNCRONA y devuelve sus puntos. Es el
   camino de respaldo: normalmente el índice ya está listo por `warmIndex`. */
export function buildIndex(){ return entero().docs; }

/* Precalentado NO bloqueante: avanza punto a punto, en tramos cortos, y cede el hilo.
   Si una búsqueda dispara `buildIndex` a mitad, este se para (ya hay índice completo).
   Con `alAcabar` hay alguien esperando: va seguido, sin aguardar huecos, pero sigue
   cediendo el hilo entre tramos, y avisa al terminar. */
let calentando = 0, esperando = [];
/* Cede el hilo y sigue: un mensaje, que no tiene la espera mínima de `setTimeout`. */
const enseguida = (fn) => {
  if(typeof MessageChannel === 'undefined'){ setTimeout(fn, 0); return; }
  const c = new MessageChannel();
  c.port1.onmessage = () => { c.port1.close(); fn(); };
  c.port2.postMessage(0);
};
const tranquila = () => ahora() - ultimoGesto > 600;
const enHueco = (fn, sigue) => esperando.length || (sigue && tranquila()) ? enseguida(fn)
  : ('requestIdleCallback' in window) ? requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 32);
const ahora = () => (globalThis.performance ? performance.now() : Date.now());
const TRAMO = 40;                        // ms: por debajo de lo que se nota al pulsar
let ultimoGesto = -1e9;
const gesto = () => { ultimoGesto = ahora(); };
const GESTOS = ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'scroll', 'keydown'];
const vigila = (si) => GESTOS.forEach(g => window[si ? 'addEventListener' : 'removeEventListener'](g, gesto, { passive: true, capture: true }));
const avisa = () => { vigila(false); const l = esperando; esperando = []; l.forEach(fn => fn()); };

export const indiceListo = () => !!INDEX;
export function warmIndex(alAcabar){
  if(INDEX){ if(typeof alAcabar === 'function') alAcabar(); return; }
  if(typeof alAcabar === 'function' && !esperando.includes(alAcabar)) esperando.push(alAcabar);
  if(calentando) return;
  vigila(true);
  const turno = calentando = Math.random() + 1;
  const temas = allTemas(), B = new Constructor(temas);
  let i = 0, gen = null;
  const paso = (hueco) => {
    if(calentando !== turno) return;
    if(INDEX){ calentando = 0; avisa(); return; }
    /* En una página que se repinta sin parar los huecos son de pocos milisegundos y en un equipo
       lento no se acabaría nunca: si nadie la está tocando, se toma un tramo entero. */
    const fin = ahora() + (esperando.length || tranquila() ? TRAMO : hueco && hueco.timeRemaining ? Math.max(4, hueco.timeRemaining() - 4) : 8);
    do {
      if(!gen){
        if(i >= temas.length){ INDEX = B.acaba(); calentando = 0; avisa(); return; }
        gen = indexaTema(B, temas[i], i); i++;
      }
      if(gen.next().done) gen = null;
    } while(ahora() < fin);
    enHueco(paso, true);
  };
  enHueco(paso);
}

export function invalidateIndex(){
  INDEX = null; calentando = 0;
  if(esperando.length) warmIndex();      // alguien lo espera: se vuelve a empezar
}

/* ---------- búsqueda ---------- */
/* Búsqueda completa: `{ resultados:[{ e, s }], … }`. Ver `buscarEn` (search-query.js). */
export function buscar(consulta, opciones){ return buscarEn(entero(), consulta, opciones); }

/* Para un resultado: adónde lleva y qué frase enseñar, con lo buscado señalado. */
export function detalle(e, consulta, opciones){ return detalleDe(entero(), e, consulta, opciones); }

/* Los puntos, de mejor a peor. `scopeMateriaId` (opcional) acota a una materia. */
export function searchContent(query, limit = 30, scopeMateriaId = null){
  return buscar(query, { materiaId: scopeMateriaId }).resultados.slice(0, limit).map(r => r.e);
}

/* Ancla a la que lleva un resultado para lo que se ha buscado: el apartado donde está, o la
   tarjeta si lo buscado es su título. */
export function anclaDeResultado(e, q){
  if(!e) return null;
  return (q && detalle(e, String(q)).ancla) || e.anchor || null;
}
