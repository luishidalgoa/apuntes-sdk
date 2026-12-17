/* La búsqueda sobre el índice de `content-index.js`.

   Reglas, en orden:
   1. Se buscan palabras ENTERAS (sin tildes; singular, plural y género valen). Nunca trozos.
   2. Fuera las palabras vacías; han de estar TODAS las demás. El nombre del tema, del
      apartado o de la norma puede completar («artículo 59 del EBEP»), pero no hace salir
      un punto por sí solo.
   3. Solo la última palabra, si no se ha acabado de escribir, vale como principio de otra,
      y siempre por debajo de la palabra exacta.
   4. Una palabra que no existe en el temario se prueba como errata, y se dice.
   5. «Tipos de…», «ventajas de…»: lo que solo dice qué se quiere saber ayuda a ordenar, pero
      no se exige, salvo que sea lo único que se busca.
   6. Si ningún punto las tiene todas, se quitan las que menos informan, y se dice cuáles.
      Si lo que queda no dice bastante de lo que se pidió, no hay resultados.

   La puntuación es de tipo BM25F: lo rara que es la palabra, dónde está (número, título,
   negrita, cuerpo, código), lo largo que es el punto, y además lo juntas que van. Encima de
   eso, el sitio: el tema y el apartado que tratan de lo buscado (lo dice su título, o se
   concentra ahí) van delante de donde solo se menciona. Ver `ponSitio`.

   Se enseña lo que pesa; lo demás que también tiene todas las palabras va en `resto`. */
import { palabras, VACIAS, esDePregunta, esGenerica, isQuestion, esPreguntaClara, verbosDe, familiaDe, claveDe, otroGenero, distancia, normalize } from './search-words.js';

/* Pesos por campo: número, título, destacado, cuerpo, código, literal u oculto, suelto, contexto. */
const PESO = [8, 7, 1.8, 1, .6, .7, .5, 0, 0, 0, 0];
const NUM = 0, TITULO = 1, LITERAL = 5, CONTEXTO = 7;     // de CONTEXTO en adelante, todo es contexto
const CERCA = [1, .85, .7, .5];    // lo que vale el contexto: su norma, su apartado, el tema, el de otra norma
const PIDE = .9;               // lo que sube el punto que se titula con lo que se pide («Ventajas de…») de lo buscado
const SITIO = { dice: .35, junto: .6, cerca: .2, propio: 1.2 };     // lo que sube un punto por estar donde se trata lo buscado
const K1 = 2;
const CORTE = .36;             // por debajo de esta parte del primero, es ruido
const MUCHOS = 40;
const MIN_INFO = .5;           // parte de lo pedido que tiene que quedar al aflojar
const MIN_INFO_PREGUNTA = .34;
const PARA_PREGUNTA = 8;       // en una pregunta, cuántos se enseñan si ninguno las tiene juntas
const DE_PROPINA = 3;          // y cuántos se añaden detrás de los que sí

/* ---------- consulta → unidades ---------- */
const esNumCorto = (f) => /^\d{1,2}$/.test(f);

/* ¿Una es el plural de la otra? La clave por sí sola junta de más: «peps» no es «pepe». */
function singularPlural(a, b){
  if(a.length > b.length) [a, b] = [b, a];
  return b === a + 's' || b === a + 'es' || (a.endsWith('z') && b === a.slice(0, -1) + 'ces');
}
/* Ids de una palabra: ella misma, su singular/plural y, con menos peso, el otro género. */
function idsDe(ix, p){
  const out = [], vistos = new Set();
  const mete = (id, w) => { if(id !== undefined && !vistos.has(id)){ vistos.add(id); out.push({ id, w }); } };
  const id = ix.formas.get(p.forma);
  mete(id, 1);
  const clave = (id !== undefined && ix.claveDeForma[id]) || claveDe('', p.forma) || p.clave;
  for(const c of new Set([clave, p.clave])) (ix.claves.get(c) || []).forEach(x => { if(singularPlural(ix.nombres[x], p.forma)) mete(x, .9); });
  const g = otroGenero(clave);
  if(g) (ix.claves.get(g) || []).forEach(x => mete(x, .55));
  return out;
}
const contenido = (s) => palabras(s).filter(p => !VACIAS.has(p.forma));
/* Significados de una sigla: lo de antes del paréntesis y lo de dentro («Language … (lenguaje de …)»). */
function significados(s){
  const [antes, resto = ''] = String(s).split(/[(]/);
  return [antes, resto.replace(/\).*$/, '')].map(x => x.split(/[;:,]/)[0]).map(contenido).filter(ps => ps.length > 1 && ps.length < 9);
}
/* Al revés: significado → siglas. Se calcula una vez. */
function desarrollos(ix){
  if(!ix.desarrollos){
    ix.desarrollos = new Map();
    for(const [sigla, sigs] of ix.glosario) for(const s of sigs) for(const ps of significados(s)){
      const k = ps.map(p => p.clave).join(' '), l = ix.desarrollos.get(k);
      if(!l) ix.desarrollos.set(k, [sigla]); else if(!l.includes(sigla)) l.push(sigla);
    }
  }
  return ix.desarrollos;
}

/* Una unidad es algo que tiene que estar: una palabra, un compuesto («39/2015», «aria-label»,
   «"entre comillas"»), un artículo, o algo tan corto (un dígito, una letra) que solo cuenta
   al lado de otra. Sus `alts` son las formas de cumplirla. */
function unidades(ix, consulta, pregunta, clara){
  let q = String(consulta || '').normalize('NFC');
  const us = [], verbos = clara ? verbosDe(q) : null;
  const frase = (ps, texto, w = 1) => ({ texto, alts: [{ partes: ps.map(p => idsDe(ix, p)), hueco: 0, w }] });

  q = q.replace(/["«“]([^"»”]+)["»”]/g, (_, dentro) => {
    const ps = palabras(dentro);
    if(ps.length) us.push({ ...frase(ps, dentro), orden: _.length });
    return ' ';
  });
  q = q.replace(/(?<![\p{L}\p{N}])(?:arts?|art[ií]culos?)(?!\p{L})\.?\s*(\d{1,4})(?:\s?(bis|ter|qu[aá]ter|quinquies)(?!\p{L}))?(?:\.(\d+))?(?![\d/])/giu, (todo, n, bis, sub) => {
    const k = n + (bis ? normalize(bis) : '');
    const ids = [['§' + k, 1], ['§r' + k, .6]].map(([f, w]) => ({ id: ix.formas.get(f), w })).filter(x => x.id !== undefined);
    us.push({ texto: todo.trim(), alts: ids.length ? [{ ids }] : [], articulo: true, sub: sub ? k + '-' + sub : '' });
    return ' ';
  });

  q = q.replace(/(?<=\d)\s+[x×]\s+(?=\d)/gi, 'x');                     // «32 x 26», «32x26»

  /* Palabras tecleadas. Lo que va pegado sin espacios es un compuesto. */
  const crudas = [];
  const ultimo = /[\p{L}\p{N}]$/u.test(q);
  for(const m of q.matchAll(/\S+/g)){
    const ps = palabras(m[0]);
    if(ps.length) crudas.push({ ps, texto: m[0].replace(/^[¿¡(,;]+|[),;?!.]+$/g, ''), tal: m[0] });
  }
  for(let k = 0; k < crudas.length; k++){
    const c = crudas[k], fin = ultimo && k === crudas.length - 1;
    /* «3 2 1»: números sueltos seguidos son una serie */
    let j = k;
    while(j + 1 < crudas.length && crudas[j].ps.length === 1 && crudas[j + 1].ps.length === 1
      && esNumCorto(crudas[j].ps[0].forma) && esNumCorto(crudas[j + 1].ps[0].forma)) j++;
    if(j > k){
      us.push(frase(crudas.slice(k, j + 1).map(x => x.ps[0]), crudas.slice(k, j + 1).map(x => x.texto).join(' ')));
      k = j; continue;
    }
    if(c.ps.length > 1){
      if(c.ps.every(p => VACIAS.has(p.forma))) continue;
      const u = frase(c.ps, c.texto);
      const junta = ix.formas.get(c.ps.map(p => p.forma).join(''));
      if(junta !== undefined && /^[a-z]+$/.test(ix.nombres[junta])) u.alts.push({ ids: [{ id: junta, w: .9 }] });
      const pelada = c.texto.replace(/[^\p{L}\p{N}]/gu, '');
      sigla(ix, u, pelada);
      if(fin) u.prefijo = { partes: c.ps };
      us.push(u);
      continue;
    }
    const p = c.ps[0], tal = c.tal.slice(p.i, p.f);
    const esSigla = tal !== tal.toLowerCase() && ix.glosario.has(tal) && (tal.length > 1);
    if(VACIAS.has(p.forma) && !(esSigla && tal === tal.toUpperCase())) continue;
    const u = { texto: c.texto || p.forma, forma: p.forma, p, alts: [] };
    if(pregunta && esDePregunta(p.forma)) u.floja = true;
    else if(esGenerica(p.forma)){
      u.generica = true;
      /* «lista enlazada» es el nombre de algo: si el temario lo escribe así, seguido, no es de
         acompañamiento. «Tipos de datos» puede serlo: si así se titula un punto, pesa como las
         demás y lo que no la tiene se deja para «Ver más». */
      const ps = [p];
      for(let j = k + 1; j < crudas.length && ps.length < 5; j++){
        ps.push(...crudas[j].ps);
        if(!crudas[j].ps.every(x => VACIAS.has(x.forma))) break;
      }
      const t = ps.length > 1 && !VACIAS.has(ps[ps.length - 1].forma) ? ps.map(x => idsDe(ix, x)) : null;
      const ps2 = t ? frases(ix, t, 0).p : [];
      if(ps2.length && ps.length === 2) u.generica = false;
      else u.nombre = ps2.some(x => ix.campo[x] === TITULO);
    }
    else if(verbos && verbos.has(p.forma)) u.verbo = true;
    const ids = idsDe(ix, p);
    const signo = p.signo ? ix.formas.get(p.signo) : undefined;
    if(signo !== undefined) u.alts.push({ ids: [{ id: signo, w: 1 }, ...ids.map(x => ({ id: x.id, w: x.w * .25 }))] });
    else {
      const exacta = esSigla ? ix.formas.get('=' + tal) : undefined;
      if(exacta !== undefined) u.alts.push({ ids: [{ id: exacta, w: 1 }] });
      else if(ids.length) u.alts.push({ ids });
      else {
        const m = /^([a-z]{2,})(\d+)$/.exec(p.forma);               // «raid5» → «raid 5»
        if(m) u.alts.push({ partes: [idsDe(ix, { forma: m[1], clave: claveDe(m[1], m[1]) }), idsDe(ix, { forma: m[2], clave: m[2] })], hueco: 0, w: .9 });
        else separada(ix, u);
      }
      sigla(ix, u, tal);
      const fam = u.verbo && familiaDe(p.forma);
      if(fam){
        const otras = fam.raices.flatMap(r => empiezanPor(ix, r).map(x => ({ id: x.id, w: fam.vale(x.n.slice(r.length)) }))).filter(x => x.w && !ids.some(y => y.id === x.id));
        if(otras.length) u.alts.push({ ids: otras });
      }
    }
    if(p.forma.length === 1 || esNumCorto(p.forma)) u.corta = true;
    else if(fin && p.clave && !/^\d+$/.test(p.forma)) u.prefijo = { forma: p.forma };
    u.lugar = k;
    us.push(u);
  }
  /* «quick sort» también es «quicksort», si el temario lo escribe junto */
  for(let k = 0; k + 1 < us.length; k++){
    const a = us[k], b = us[k + 1];
    if(!a.p || !b.p || b.lugar !== a.lugar + 1 || a.corta || b.corta) continue;
    const id = ix.formas.get(a.forma + b.forma);
    if(id !== undefined) for(const u of [a, b]) u.alts.push({ ids: [{ id, w: .9 }] });
  }

  /* El significado de una sigla también la encuentra («real decreto» → «RD»). */
  const simples = us.filter(u => u.p && !u.corta);
  const des = desarrollos(ix);
  for(let a = 0; a < simples.length; a++) for(let n = 2; n < 9 && a + n <= simples.length; n++){
    const gr = simples.slice(a, a + n), l = des.get(gr.map(u => u.p.clave).join(' ')) || [];
    /* En español, la sigla de un plural de dos palabras dobla las letras: BBDD, RRHH, CCAA. Que
       las iniciales coincidan no basta («red híbrida» no es RRHH): el temario tiene que escribir
       esas dos palabras seguidas y en plural, que es lo único que se abrevia así. */
    let doble = n === 2 ? ix.formas.get(gr.map(u => u.forma[0] + u.forma[0]).join('')) : undefined;
    if(doble !== undefined){
      const plural = gr.map(u => idsDe(ix, u.p).filter(x => x.w >= .9 && /[a-z]s$/.test(ix.nombres[x.id])));
      if(gr.some(u => !/^[a-z]{4,}$/.test(u.forma)) || !frases(ix, plural, 2).p.length) doble = undefined;
    }
    if(!l.length && doble === undefined) continue;
    const ids = l.map(s => ix.formas.get('=' + s)).concat(doble).filter(x => x !== undefined).map(id => ({ id, w: .4 }));
    if(ids.length) gr.forEach(u => u.alts.push({ ids, nombra: true }));
  }
  /* Lo corto cuenta si va al lado de lo que tiene al lado en la consulta («RAID 5»). */
  us.forEach((u, k) => {
    if(!u.corta) return;
    u.vecinos = [us[k - 1], us[k + 1]].filter(v => v && !v.corta);
    const a = us[k - 1];                                            // «wpa 2» también es «WPA2»
    const id = a && a.p && /^\d/.test(u.forma) ? ix.formas.get(a.forma + u.forma) : undefined;
    if(id !== undefined){ a.alts.push({ ids: [{ id, w: .9 }] }); u.alts.push({ ids: [{ id, w: .9 }] }); }
  });
  /* Las genéricas no se exigen si queda otra cosa que buscar. */
  const hayOtra = us.some(u => !u.generica && !u.floja && !u.verbo && !u.corta);
  us.forEach(u => {
    if(!u.generica) return;
    if(!hayOtra){ u.generica = u.nombre = false; return; }
    u.prefijo = undefined;
    if(!u.nombre) u.floja = true;
  });
  /* El verbo de una pregunta ayuda, pero no es obligatorio si queda bastante que buscar. */
  if(us.filter(u => !u.verbo && !u.floja && !u.corta).length < 2) us.forEach(u => { u.verbo = false; });
  us.forEach(u => { if(u.verbo) u.prefijo = undefined; });
  /* Repetir una palabra no la hace más importante. */
  const vistas = new Set();
  return us.filter(u => { const k = u.p ? u.p.clave || u.forma : u.texto.toLowerCase(); if(vistas.has(k)) return false; vistas.add(k); return true; });
}
/* «quicksort» no está, pero «Quick Sort» sí: dos palabras del temario que van seguidas. */
function separada(ix, u){
  const f = u.forma;
  if(!/^[a-z]{8,}$/.test(f)) return;                      // con trozos más cortos casa cualquier cosa
  for(let k = 4; k <= f.length - 4; k++){
    const dos = [f.slice(0, k), f.slice(k)];
    if(!dos.every(x => ix.formas.has(x) && !VACIAS.has(x))) continue;
    const partes = dos.map(x => [{ id: ix.formas.get(x), w: 1 }]);
    if(frases(ix, partes, 0).p.length) u.alts.push({ partes, hueco: 0, w: .9 });
  }
}
function sigla(ix, u, tal){
  const ss = ix.siglas.get(normalize(tal));
  if(!ss) return;
  const sigs = ss.includes(tal) ? ix.glosario.get(tal) : ss.flatMap(s => ix.glosario.get(s));
  const primeros = new Set(sigs.map(s => normalize(s).split(/[(;:,]/)[0].trim()));
  const w = primeros.size > 1 ? .2 : .35, des = desarrollos(ix);
  for(const s of sigs.slice(0, 4)) for(const ps of significados(s)){
    u.alts.push({ partes: ps.map(p => idsDe(ix, p)), hueco: 2, w });
    /* Dentro del significado puede ir otra sigla: la «Ley Orgánica de Protección de Datos»
       también se escribe «LO 3/2018 · Protección de datos». */
    for(let a = 0; a < ps.length; a++) for(let n = 2; a + n <= ps.length && n < ps.length; n++){
      const ids = (des.get(ps.slice(a, a + n).map(p => p.clave).join(' ')) || []).map(x => ix.formas.get('=' + x)).filter(x => x !== undefined).map(id => ({ id, w: 1 }));
      if(ids.length) u.alts.push({ partes: [...ps.slice(0, a).map(p => idsDe(ix, p)), ids, ...ps.slice(a + n).map(p => idsDe(ix, p))], hueco: 2, w });
    }
  }
}

/* ---------- apariciones ---------- */
const desde = (a, v) => { let lo = 0, hi = a.length; while(lo < hi){ const m = (lo + hi) >> 1; if(a[m] < v) lo = m + 1; else hi = m; } return lo; };
const trozoEn = (ix, p) => { const k = desde(ix.iniTrozo, p + 1); return k - 1; };
const NADA = new Int32Array(0);
/* (con el índice a medio hacer hay palabras apuntadas después de la foto: aún no están) */
const apariciones = (ix, id) => id + 1 < ix.ini.length ? ix.post.subarray(ix.ini[id], ix.ini[id + 1]) : NADA;

/* Posiciones donde empieza una frase: cada parte tras la anterior, con hasta `hueco`
   palabras en medio, dentro del mismo trozo. */
function frases(ix, partes, hueco){
  if(partes.some(p => !p.length)) return { p: [], n: 1 };
  const listas = partes.map(ids => ids.map(x => apariciones(ix, x.id)));
  const hay = (k, p) => listas[k].some(l => { const j = desde(l, p); return l[j] === p; });
  const out = [];
  let n = 1, varia = false;
  for(const l of listas[0]) for(const p0 of l){
    let p = p0, ok = true;
    const t = partes.length > 1 ? trozoEn(ix, p0) : 0;
    const tope = partes.length > 1 ? (ix.iniTrozo[t + 1] ?? ix.campo.length) : 0;
    for(let k = 1; k < partes.length && ok; k++){
      ok = false;
      for(let s = 1; s <= hueco + 1; s++) if(p + s < tope && hay(k, p + s)){ p += s; ok = true; break; }
    }
    if(ok){ out.push([p0, p - p0 + 1]); if(p - p0 + 1 > n){ varia = out.length > 1; n = p - p0 + 1; } else if(p - p0 + 1 < n) varia = true; }
  }
  if(listas[0].length > 1) out.sort((a, b) => a[0] - b[0]);
  /* `ns`: lo que abarca cada una, si no todas abarcan lo mismo (con huecos en medio, o sin ellos) */
  return { p: out.map(x => x[0]), n, ns: varia ? out.map(x => x[1]) : null };
}

/* De una unidad a sus listas de posiciones: [{ p, w, n }] (n = palabras que abarca). */
function listas(ix, u){
  const out = [];
  for(const a of u.alts){
    if(a.ids) a.ids.forEach(x => out.push({ p: apariciones(ix, x.id), w: x.w, n: 1, id: x.id, nombra: a.nombra }));
    else { const f = frases(ix, a.partes, a.hueco); if(f.p.length) out.push({ p: f.p, w: a.w, n: f.n, ns: f.ns, hueco: a.hueco }); }
  }
  return out.filter(l => l.p.length);
}
function alLado(ix, ls, vecinas){
  return ls.map(l => {
    const ks = Array.from(l.p, (_, k) => k).filter(k => { const p = l.p[k]; return vecinas.some(v => {
      for(let j = desde(v.p, p - 3 - v.n); j < v.p.length && v.p[j] <= p + 3; j++)
        if((v.p[j] > p ? v.p[j] - p : p - v.p[j] - v.n + 1) <= 2 && trozoEn(ix, v.p[j]) === trozoEn(ix, p)) return true;
      return false;
    }); });
    return { ...l, p: ks.map(k => l.p[k]), ns: l.ns ? ks.map(k => l.ns[k]) : null };
  }).filter(l => l.p.length);
}

/* ---------- puntuación ---------- */
function medias(ix){
  if(!ix.medias){
    let a = 0, b = 0;
    const D = ix.docs.length || 1;
    for(let d = 0; d < D; d++){ a += ix.largo[d] || 0; b += ix.largoTit[d] || 0; }
    ix.medias = { cuerpo: a / D || 1, titulo: b / D || 1 };
  }
  return ix.medias;
}
function mide(ix, u){
  const D = ix.docs.length, m = medias(ix);
  const tf = new Float32Array(D), ctx = new Float32Array(D), tit = new Uint8Array(D), art = u.articulo ? new Float32Array(D) : null;
  for(const l of u.listas) for(const p of l.p){
    const d = ix.docDe[p], c = ix.campo[p];
    if(c >= CONTEXTO){ ctx[d] = Math.max(ctx[d], CERCA[c - CONTEXTO]); continue; }
    if(c <= TITULO && (l.w >= .5 || l.nombra)) tit[d] = 1;          // «LO» en el título es «ley orgánica» en el título
    if(c === NUM && u.articulo) art[d] = Math.max(art[d], l.w / (.7 + .1 * Math.min(12, Math.max(3, ix.largoNum[d]))));   // «Art. 14» antes que una lista de diez
    const norma = c === NUM ? .7 + .1 * Math.min(12, ix.largoNum[d]) : c === TITULO ? .6 + .4 * Math.min(4, ix.largoTit[d] / m.titulo) : .5 + .5 * Math.min(5, ix.largo[d] / m.cuerpo);
    tf[d] += l.w * PESO[c] / norma;
  }
  let df = 0;
  for(let d = 0; d < D; d++) if(tf[d]) df++;
  u.tf = tf; u.ctx = ctx; u.tit = tit; u.art = art; u.df = df;
  u.idf = u.floja && !u.generica ? .4 : u.corta ? 1.5 : Math.log(1 + (D - df + .5) / (df + .5)) * (u.floja ? .35 : 1);
}
function prepara(ix, us){
  us.forEach(u => { if(!u.corta || !u.vecinos.length) u.listas = listas(ix, u); });
  us.forEach(u => { if(u.corta && u.vecinos.length) u.listas = alLado(ix, listas(ix, u), u.vecinos.flatMap(v => v.listas || [])); });
  us.forEach(u => mide(ix, u));
  return us;
}

/* Las apariciones de cada unidad dentro de un punto, en orden: [{ p, n, k, w }]. */
function dentroDe(d, us){
  const ev = [];
  us.forEach((u, k) => u.listas.forEach(l => {
    for(let j = desde(l.p, d.posA); j < l.p.length && l.p[j] < d.posB; j++) ev.push({ p: l.p[j], n: l.ns ? l.ns[j] : l.n, k, w: l.w, id: l.id });
  }));
  return ev.sort((a, b) => a.p - b.p);
}
/* Lo juntas que van: la ventana más corta, dentro de un mismo trozo, con todas (o, si no
   hay ninguna, con cuántas). Devuelve { todas, fraccion, apretadas, seguidas }. */
function cercania(ix, d, us){
  const propias = us.filter(u => u.tf[d.i] > 0);
  if(propias.length < 2) return { todas: true, fraccion: 1, apretadas: 0, seguidas: false };
  const ev = dentroDe(d, propias).filter(e => ix.campo[e.p] < CONTEXTO);
  const n = propias.length;
  let mejor = Infinity, max = 1, seguidas = false, a = 0, tr = -1, cuenta = new Array(n).fill(0), hay = 0;
  for(let b = 0; b < ev.length; b++){
    const t = trozoEn(ix, ev[b].p);
    if(t !== tr){ tr = t; a = b; cuenta = new Array(n).fill(0); hay = 0; }
    if(!cuenta[ev[b].k]++) hay++;
    if(hay > max) max = hay;
    while(hay === n){
      const largo = ev[b].p + ev[b].n - ev[a].p;
      if(largo < mejor) mejor = largo;
      if(largo <= n + 3 && ev.slice(a, b + 1).every((e, i, x) => !i || e.k >= x[i - 1].k)) seguidas = true;
      if(!--cuenta[ev[a].k]) hay--;
      a++;
    }
  }
  const todas = mejor < Infinity;
  return { todas, fraccion: todas ? 1 : max / n, apretadas: todas ? Math.min(1, n / Math.max(n, mejor - 1)) : 0, seguidas };
}

const palabrasUtiles = (t) => palabras(t).filter(p => !VACIAS.has(p.forma)).length || 1;
const llana = (s) => palabras(s).map(p => p.forma).join(' ');
function titulos(ix){
  if(!ix.titulos){
    ix.titulos = new Map();
    for(const d of ix.docs) for(const t of new Set([llana(d.title), llana(d.num + ' ' + d.title)])){
      if(!t) continue;
      const l = ix.titulos.get(t); if(l) l.push(d.i); else ix.titulos.set(t, [d.i]);
    }
  }
  return ix.titulos;
}

function puntua(ix, cands, us, consulta){
  const q = llana(consulta), iguales = new Set(cands.ambito.soloPalabras ? [] : titulos(ix).get(q) || []);
  const out = [], firmes = us.filter(u => !u.verbo && !u.floja);       // lo accesorio suma, pero que vaya lejos no resta
  const cuenta = (u) => u.generica && u.floja ? .3 : 1, total = us.reduce((a, u) => a + cuenta(u), 0);
  const pide = loPedido(us);
  for(const i of cands){
    const d = ix.docs[i];
    let s = 0;
    /* Se pide un artículo y es este: que sea de la norma pedida vale más que citarla. Y el punto
       que se titula «Ventajas…» dentro del apartado de lo buscado es de eso, aunque no lo repita. */
    const ctx = us.some(u => u.articulo && u.art[i]) || pide(i) ? 1 : .3;
    for(const u of us){
      const tf = u.tf[i], propio = tf ? tf / (K1 + tf) : 0;
      s += u.idf * (u.ctx[i] && (ctx === 1 || !tf) ? Math.max(propio, ctx * u.ctx[i]) : propio);
    }
    out.push({ e: d, s });
  }
  out.sort((a, b) => b.s - a.s);
  const sitio = us.some(u => u.articulo) ? null : ponSitio(ix, cands, us);
  for(let k = 0; k < out.length; k++){
    const r = out[k], d = r.e;
    const enTit = us.reduce((a, u) => a + u.tit[d.i] * cuenta(u), 0);
    r.enTitulo = enTit > 0 && us.every(u => u.tit[d.i] || u.generica);
    if(firmes.length > 1 && (k < 400 || enTit)){
      r.c = cercania(ix, d, firmes);
      /* Lo que ya dice su contexto, o su título, no tiene por qué ir pegado al resto: el título
         vale para todo el punto. */
      if(!r.c.todas && firmes.some(u => u.tf[d.i] && (u.ctx[d.i] || u.tit[d.i]))) r.c = cercania(ix, d, firmes.filter(u => !u.ctx[d.i] && !u.tit[d.i]));
      r.s *= r.c.todas ? 1 + .6 * r.c.apretadas + (r.c.seguidas ? .25 : 0) : .45 + .4 * r.c.fraccion;
    }
    if(enTit){
      const cubre = enTit / total;
      r.s *= 1 + .25 * cubre + .5 * cubre * Math.min(1, enTit / palabrasUtiles(d.title));
    }
    /* Se pide un artículo: primero, el artículo; y si se dice de qué norma, el de esa norma
       antes que el del mismo número de otra que la cita. */
    for(const u of us) if(u.articulo && u.art[d.i])
      r.s *= 1 + u.art[d.i] * (us.every(v => v === u || v.floja || v.ctx[d.i] || v.tit[d.i]) ? 1 : .25);
    if(d.kind === 'tema' && !r.enTitulo) r.s *= .5;
    if(d.kind === 'band') r.s *= .9;
    r.pide = pide(d.i);
    if(r.pide) r.s *= 1 + PIDE * r.pide;
    /* Se ha escrito su número o su título tal cual: va primero, sin que por eso los demás
       parezcan peores de lo que son (`b` es lo que cuenta para el corte). */
    r.b = r.s;
    if(sitio){ r.propio = r.enTitulo && d.kind === 'card' && sitio.soloEso(d); r.s *= sitio(r); }
    if(d.num && llana(d.num) === q) r.s *= 2.5;
    if(iguales.has(d.i)){ r.s = (r.s + 1) * 3; r.igual = true; }
  }
  /* El apartado se ve, pero detrás del punto suyo que se titula así: ese es el sitio. Se titula
     así el que empieza por lo buscado («Árbol B+»); el que lo lleva de complemento («Dimisión del
     Gobierno», «Designación del delegado de protección de datos») solo lo nombra. */
  const suyo = (r) => r.e.kind === 'card' && (r.igual || r.propio || r.pide || (r.enTitulo && sitio && sitio.empieza(r.e)));
  const enSuTitulo = new Map();
  for(const r of out) if(suyo(r)) for(let p = r.e.padre; p >= 0; p = ix.docs[p].padre) enSuTitulo.set(p, Math.max(enSuTitulo.get(p) || 0, r.s));
  for(const r of out) if(r.e.kind !== 'card' && !r.igual && enSuTitulo.has(r.e.i)) r.s = Math.min(r.s, enSuTitulo.get(r.e.i) * .999);
  /* La puerta de cada tema: el tema o el apartado que se titula con lo buscado sin decir mucho
     más («Protección de datos personales…» para «protección de datos»). Si además guarda buena
     parte de lo que el tema tiene de eso, o casi todos sus puntos lo tienen, va delante de los
     puntos que solo lo nombran. Y la de título más corto, entre los tres primeros de su tema. */
  if(sitio){
    const porTema = new Map();
    for(const r of out){ const l = porTema.get(r.e.temaId); if(l) l.push(r); else porTema.set(r.e.temaId, [r]); }
    const sinCifras = (t) => palabras(t).filter(p => !VACIAS.has(p.forma) && !/^\d+$/.test(p.forma)).length || 1;
    for(const l of porTema.values()){
      const puertas = l.filter(r => r.e.kind !== 'card' && r.enTitulo && 2 * firmes.length >= .5 * sinCifras(r.e.title));
      if(l.length < 3 || !puertas.length) continue;
      const guardan = puertas.filter(r => { const n = sitio.hay(r.e.i); return r.e.kind === 'tema' || n >= .3 * l.length || (n > 1 && n >= .5 * ix.caben[r.e.i] && sitio.empieza(r.e)); });
      if(guardan.length){
        const puerta = guardan.reduce((a, r) => r.s > a.s ? r : a);
        const tope = Math.max(0, ...l.filter(r => r.e.kind === 'card' && !suyo(r)).map(r => r.s));
        if(puerta.s <= tope) puerta.s = tope * 1.001;
        puerta.b = Math.max(puerta.b, ...l.map(r => r.b));
      }
      const puerta = puertas.reduce((a, r) => palabrasUtiles(r.e.title) < palabrasUtiles(a.e.title) ? r : a);
      const segundo = l.filter(r => r !== puerta).sort((a, b) => b.s - a.s)[1].s;
      if(puerta.s < segundo * .999) puerta.s = segundo * .999;
      puerta.b = Math.max(puerta.b, ...l.map(r => r.b));
    }
  }
  /* El sitio de la norma que se busca por su nombre, el primero. */
  const norma = out.find(r => r.e.i === cands.norma);
  if(norma && !norma.igual){
    const tope = Math.max(0, ...out.filter(r => r !== norma && !r.igual).map(r => r.s));
    norma.s = Math.max(norma.s, tope * 1.001, 1);
    norma.b = Math.max(1, ...out.map(r => r.b));
    norma.enTitulo = true;
  }
  for(const i of iguales) if(cands.ambito(i) && !out.some(r => r.e.i === i)) out.push({ e: ix.docs[i], s: 1 + 3 * Math.max(1, ...out.map(r => r.s)), b: 0, enTitulo: true, igual: true });
  return out.sort((a, b) => b.s - a.s || a.e.title.length - b.e.title.length || a.e.orden - b.e.orden);
}

/* «Ventajas de X», «tipos de X»: cuánto es un punto el que cuenta eso de X. Lo es si su título
   lleva la palabra con la que se pide y X está en su título o es de lo que va su apartado. */
function loPedido(us){
  const piden = us.filter(u => u.generica && u.floja), firmes = us.filter(u => !u.floja && !u.verbo);
  if(!piden.length || !firmes.length) return () => 0;
  return (d) => {
    let n = 0, v = 0;
    for(const u of piden) if(u.tit[d]) n++;
    if(!n) return 0;
    for(const u of firmes){ const x = u.tit[d] ? 1 : u.ctx[d]; if(!x) return 0; v += x; }
    return n / piden.length * v / firmes.length;
  };
}
/* ¿Dice el punto, en un mismo párrafo, lo que se pide y algo de lo buscado? */
function loDiceJunto(ix, d, piden, firmes){
  const n = piden.length, porTrozo = new Map();
  for(const e of dentroDe(d, [...piden, ...firmes])){
    if(ix.campo[e.p] >= CONTEXTO) continue;
    const t = trozoEn(ix, e.p);
    porTrozo.set(t, (porTrozo.get(t) || 0) | (e.k < n ? 1 << e.k : 1 << n));
  }
  for(const m of porTrozo.values()) if(m === (1 << n + 1) - 1) return true;
  return false;
}

/* De qué va cada sitio. Un tema (y cada apartado suyo) TRATA de lo buscado si su título lo
   dice, o si lo buscado se concentra en él: muchos de sus puntos lo tienen, y los que lo
   tienen están sobre todo ahí. Devuelve cuánto se sube un punto por estar donde está. No hace
   salir nada: solo ordena lo que ya contiene lo buscado. */
function ponSitio(ix, cands, us){
  const firmes = us.filter(u => !u.floja && !u.verbo && !u.corta && !u.articulo);
  if(!firmes.length || !cands.length) return null;
  const info = firmes.reduce((a, u) => a + u.idf, 0) || 1;
  if(!ix.caben){                                             // cuántos puntos tiene dentro cada sitio
    ix.caben = new Float32Array(ix.docs.length);
    for(const d of ix.docs) for(let p = d.padre; p >= 0; p = ix.docs[p].padre) ix.caben[p]++;
  }
  const hay = new Map();
  for(const i of cands) for(let p = ix.docs[i].padre; p >= 0; p = ix.docs[p].padre) hay.set(p, (hay.get(p) || 0) + 1);
  const vale = new Map();
  const trata = (p) => {
    let v = vale.get(p);
    if(v) return v;
    const dice = firmes.reduce((a, u) => a + (u.tit[p] ? u.idf : 0), 0) / info, n = hay.get(p) || 0;
    const parte = n / cands.length, llena = n / Math.max(4, ix.caben[p]);
    /* Un título que solo habla de eso pesa más que una enumeración donde también sale. */
    const solo = Math.min(1, 2 * firmes.length / palabrasUtiles(ix.docs[p].title));
    v = { dice: dice * dice * (.5 + .5 * solo), junto: n > 1 ? 2 * parte * llena / (parte + llena) : 0 };
    vale.set(p, v);
    return v;
  };
  /* ¿Todas las palabras de su título son de lo buscado? */
  const soloEso = (d) => {
    const ps = new Set();
    for(const e of dentroDe(d, us)) if(ix.campo[e.p] === TITULO) for(let k = 0; k < e.n; k++) ps.add(e.p + k);
    return ps.size >= palabrasUtiles(d.title);
  };
  /* ¿Empieza su título por lo buscado? Lo primero que dice, quitando «el», «qué es», las cifras…
     En una enumeración («Cortes Generales · Tribunal Constitucional», «POO, UML y patrones de
     diseño»), lo primero de alguna de sus partes. */
  const empieza = (d) => {
    let p = d.posA;
    while(p < d.posB && ix.campo[p] !== TITULO) p++;
    const ps = palabras(d.title), evs = dentroDe(d, firmes);
    let abre = true;
    for(let k = 0; k < ps.length && ix.campo[p + k] === TITULO; k++){
      const x = ps[k], antes = k ? d.title.slice(ps[k - 1].f, x.i) : '';
      if(/[·:,;—–(]/.test(antes) || (k && /^[ye]$/.test(ps[k - 1].forma))) abre = true;
      if(!abre || VACIAS.has(x.forma) || esDePregunta(x.forma) || /^\d/.test(x.forma)) continue;
      if(evs.some(e => e.p <= p + k && p + k < e.p + e.n)) return true;
      abre = false;
    }
    return false;
  };
  const sube = (r) => {
    let tema = null, cerca = 0;
    for(let p = r.e.kind === 'tema' ? r.e.i : r.e.padre; p >= 0; p = ix.docs[p].padre){
      const t = trata(p);
      if(ix.docs[p].kind === 'tema') tema = t; else cerca = Math.max(cerca, .7 * t.dice + .3 * t.junto);
    }
    /* Un apartado que se titula así vale por lo que guarda. */
    const propio = r.enTitulo && r.e.kind === 'band' ? trata(r.e.i).junto : 0;
    const v = (tema ? SITIO.dice * tema.dice + SITIO.junto * tema.junto : 0) + SITIO.cerca * cerca + SITIO.propio * propio;
    /* Y un punto que se titula justo eso es un sitio propio, esté en el tema que esté. */
    return 1 + (r.propio ? Math.max(v, SITIO.dice + SITIO.junto) : v);
  };
  return Object.assign(sube, { soloEso, empieza, hay: (p) => hay.get(p) || 0 });
}

/* Corte por relevancia, y un punto mejor que el contenedor que lo anuncia: si dentro de
   una banda (o un tema) hay un punto que responde tan bien, la banda sobra. */
function limpia(rs, corte = CORTE){
  if(!rs.length) return rs;
  const top = rs.reduce((a, r) => Math.max(a, r.b), 0) || 1;
  let quedan = rs.filter(r => r.igual || r.b >= top * corte);
  /* Una palabra muy repartida («derecho») sale en medio temario: solo donde más pesa. */
  for(let c = corte + .08; quedan.length > MUCHOS && c < .8; c += .08) quedan = quedan.filter(r => r.igual || r.b >= top * c);
  const hijos = new Map();
  for(const r of quedan) for(let p = r.e.padre, v = 0; p >= 0 && v < 4; v++){
    const l = hijos.get(p); if(l) l.push(r); else hijos.set(p, [r]);
    const x = rs.porDoc(p); p = x ? x.padre : -1;
  }
  return quedan.filter(r => {
    const hs = hijos.get(r.e.i);
    if(!hs || r.igual) return true;
    return r.enTitulo;                                     // el apartado que se titula como lo buscado se ve
  });
}

/* Orden para una pregunta. Que un punto largo tenga todas sus palabras, cada una por su lado,
   no lo hace la respuesta ni esconde a los demás. Van primero los que las tienen juntas y
   además el verbo; luego, los que no tienen el verbo; detrás, los mejores de los demás. */
function paraPregunta(ix, us, estrictos, sueltos){
  const firmes = us.filter(u => !u.floja && !u.verbo && !u.generica), verbos = us.filter(u => u.verbo);
  const a = [], b = [], resto = [];
  for(const r of estrictos){
    const d = r.e, verbo = verbos.length && verbos.every(u => u.tf[d.i]);
    const juntas = firmes.every(u => u.tit[d.i] || !u.tf[d.i]) || (verbo && verbos.every(u => u.tit[d.i])) || cercania(ix, d, firmes).todas;
    (!juntas ? resto : verbo ? a : b).push(r);
  }
  b.length = Math.min(b.length, Math.max(DE_PROPINA, PARA_PREGUNTA - a.length));
  const ya = new Set([...a, ...b].map(r => r.e.i)), otros = (sueltos.length ? sueltos : resto).filter(r => !ya.has(r.e.i));
  const tope = .5 * Math.max(0, ...otros.map(r => r.b));
  return [...a, ...b, ...otros.filter(r => r.igual || r.b >= tope).slice(0, ya.size ? Math.max(0, Math.min(DE_PROPINA, PARA_PREGUNTA - ya.size)) : PARA_PREGUNTA)];
}

/* ---------- etapas ---------- */
function estrictos(ix, us, ambito){
  const out = [];
  const D = ix.docs.length;
  for(let d = 0; d < D; d++){
    if(!ambito(d)) continue;
    let propia = false, ok = true, heredada = false, deFuera = true;
    for(const u of us){
      /* «Ventajas e inconvenientes», dentro del apartado de lo buscado: es suyo aunque no lo repita. */
      if(u.generica && u.floja && u.tit[d]) propia = true, deFuera = false;
      if(u.floja || u.verbo || u.generica) continue;
      if(u.tf[d]) propia = true; else if(u.ctx[d]) heredada = true; else { ok = false; break; }
      if(!u.ctx[d]) deFuera = false;
    }
    /* Si todo lo pedido es el nombre de la norma o del apartado, se busca eso, no cada uno
       de sus puntos: solo valen los que lo dicen entero. */
    if(ok && propia && !(heredada && deFuera)) out.push(d);
  }
  return out;
}
/* Se busca una norma por su nombre entero («LOPDGDD», «DNI», «documento nacional de
   identidad») y sus artículos no lo repiten: lo llevan de contexto. El sitio es el apartado que
   los guarda, aunque su título la llame de otro modo («LO 3/2018 · Protección de datos
   personales…»). Devuelve ese punto, o -1. */
function sitioDeNorma(ix, consulta, ambito){
  const q = contenido(consulta).map(p => p.clave).join(' ');
  if(!q) return -1;
  if(!ix.normas){                                            // nombre de norma → sus puntos
    ix.normas = new Map();
    const nombres = new Map();
    for(const d of ix.docs){
      if(!d.norma) continue;
      let ns = nombres.get(d.norma);
      if(!ns) nombres.set(d.norma, ns = new Set([contenido(d.norma), ...(ix.glosario.get(d.norma) || []).flatMap(significados)].map(ps => ps.map(p => p.clave).join(' ')).filter(Boolean)));
      for(const n of ns){ const l = ix.normas.get(n); if(l) l.push(d.i); else ix.normas.set(n, [d.i]); }
    }
  }
  const suyos = (ix.normas.get(q) || []).filter(ambito);
  if(suyos.length < 2) return -1;
  const dentro = new Map();
  for(const d of suyos) for(let p = ix.docs[d].padre; p >= 0; p = ix.docs[p].padre) dentro.set(p, (dentro.get(p) || 0) + 1);
  /* el más hondo que los guarda casi todos */
  const hondura = (p) => { let h = 0; for(let x = ix.docs[p].padre; x >= 0; x = ix.docs[x].padre) h++; return h; };
  let mejor = -1, max = -1;
  for(const [p, n] of dentro) if(n >= .8 * suyos.length && ambito(p) && ix.docs[p].kind !== 'tema'){ const h = hondura(p); if(h > max){ max = h; mejor = p; } }
  return mejor;
}
function candidatos(ix, us, ambito, consulta){
  const ids = estrictos(ix, us, ambito), norma = us.some(u => u.articulo) ? -1 : sitioDeNorma(ix, consulta, ambito);
  if(norma >= 0){ if(!ids.includes(norma)) ids.push(norma); ids.norma = norma; }
  return ids;
}
/* Palabras que empiezan por lo tecleado, de la más corta a la más larga. */
function empiezanPor(ix, pre){
  if(!ix.orden) ix.orden = ix.nombres.map((n, id) => ({ n, id })).filter(x => ix.claveDeForma[x.id]).sort((a, b) => a.n < b.n ? -1 : a.n > b.n ? 1 : 0);
  let lo = 0, hi = ix.orden.length;
  while(lo < hi){ const m = (lo + hi) >> 1; if(ix.orden[m].n < pre) lo = m + 1; else hi = m; }
  const out = [];
  while(lo < ix.orden.length && ix.orden[lo].n.startsWith(pre)){ if(ix.orden[lo].n !== pre) out.push(ix.orden[lo]); lo++; }
  return out;
}
const conPrefijo = (ix, pre) => empiezanPor(ix, pre).sort((a, b) => a.n.length - b.n.length).slice(0, 300).map(x => ({ id: x.id, w: .5 }));
function aMedias(ix, us){
  const k = us.findIndex(u => u.prefijo);
  if(k < 0) return null;
  const u = us[k];
  let alt;
  if(u.prefijo.partes){
    const ps = u.prefijo.partes, fin = conPrefijo(ix, ps[ps.length - 1].forma);
    if(!fin.length) return null;
    alt = { partes: [...ps.slice(0, -1).map(p => idsDe(ix, p)), fin], hueco: 0, w: .6 };
  } else {
    const ids = conPrefijo(ix, u.prefijo.forma);
    if(!ids.length) return null;
    alt = { ids };
  }
  const otras = us.map((x, j) => j === k ? { ...x, alts: [...x.alts, alt], completada: true } : { ...x });
  otras.forEach((x, j) => { if(x.vecinos) x.vecinos = x.vecinos.map(v => otras[us.indexOf(v)]).filter(Boolean); });
  return prepara(ix, otras);
}
/* Errata: solo para una palabra de letras que no está en el temario. Las que más se le
   parecen, de la más parecida a la menos y, a igual parecido, primero la más usada. */
function corrige(ix, forma){
  if(!/^[a-z]{5,}$/.test(forma)) return [];               // más corta se parece a demasiadas
  const max = forma.length >= 9 ? 2 : 1, out = [];
  for(let id = 0; id < ix.nombres.length; id++){
    const n = ix.nombres[id];
    if(!ix.claveDeForma[id] || Math.abs(n.length - forma.length) > max || n[0] !== forma[0] || !/^[a-z]+$/.test(n)) continue;
    const d = distancia(forma, n, max);
    if(d > max) continue;
    out.push({ d, veces: ix.ini[id + 1] - ix.ini[id], id });
  }
  return out.sort((a, b) => a.d - b.d || b.veces - a.veces || (ix.nombres[a.id] < ix.nombres[b.id] ? -1 : 1)).slice(0, 6);
}
/* La corrección que casa con el resto de la consulta: «neutralidad tecnologca» es
   «tecnológica», aunque «tecnología» se use más. */
function arregla(ix, q, raras, busca){
  let pruebas = [[]];
  for(const u of raras) pruebas = corrige(ix, u.forma).flatMap(m => pruebas.map(p => [...p, m])).slice(0, 12);
  let suelta = null, fuera = null;
  for(const ms of pruebas){
    if(!ms.length) break;
    const palabra = ms.map(m => escrita(ix, m.id));
    const q2 = raras.reduce((s, u, k) => s.replace(u.texto, palabra[k]), q), r = busca(q2);
    const hallado = { ...r, consulta: q, correccion: { de: raras.map(u => u.texto).join(' '), a: palabra.join(' '), consulta: q2 } };
    if(r.fuera && !fuera) fuera = hallado;
    if(!r.resultados.length || r.faltan.length) continue;
    const c = r.resultados[0].c;
    if(!c || c.todas) return hallado;
    /* cada palabra por su lado: solo si la errata es de una letra y el punto va de eso */
    if(!suelta && ms.every(m => m.d === 1 && r.us.some(u => u.forma === ix.nombres[m.id] && u.tit[r.resultados[0].e.i]))) suelta = hallado;
  }
  return suelta || fuera;
}
/* Cómo se escribe de verdad una palabra del temario (con sus tildes). */
function escrita(ix, id){
  const p = apariciones(ix, id)[0], t = trozoEn(ix, p);
  const w = palabras(ix.texto(t))[p - ix.iniTrozo[t]];
  return w ? ix.texto(t).slice(w.i, w.f).toLowerCase() : ix.nombres[id];
}

const reune = (ids, ambito) => Object.assign(ids, { ambito });
function ordena(ix, ids, us, consulta, ambito, corte){
  const rs = puntua(ix, reune(ids, ambito), us, consulta);
  const nombres = us.filter(u => u.nombre);
  let con = nombres.length ? rs.filter(r => r.igual || nombres.every(u => u.tf[r.e.i])) : rs;
  /* «Tipos de faltas» no es «faltas» a secas: si hay puntos que hablan de tipos al hablar de
     faltas, se enseñan esos y los que se titulan con lo buscado; los demás, con «Ver más». */
  const piden = us.filter(u => u.generica && u.floja && u.df), firmes = us.filter(u => !u.floja && !u.verbo);
  let todos = null;
  if(!nombres.length && piden.length && firmes.length){
    const lo = new Set(rs.filter(r => r.pide || loDiceJunto(ix, r.e, piden, firmes)));
    if(lo.size){ con = rs.filter(r => r.igual || r.enTitulo || lo.has(r)); todos = rs; }
  }
  const buenos = con.length ? con : rs;
  buenos.porDoc = (i) => ix.docs[i];
  const quedan = limpia(buenos, corte);
  quedan.todos = todos || (con.length ? rs.filter(r => con.includes(r) || r.enTitulo) : rs);
  return quedan;
}
/* Los que también tienen todas las palabras y no se han enseñado. */
function elResto(todos, rs){
  const ya = new Set(rs.map(r => r.e.i));
  return todos.filter(r => !ya.has(r.e.i));
}

/* Busca. Opciones: `materiaId` acota a una materia; `tal` no corrige erratas; `pregunta`
   (si no se dice, se deduce) afloja más; `soloPalabras` no mira si la consulta es un título
   tal cual (lo usa `verify` para que su comprobación no sea trivial). Devuelve:
     resultados   [{ e, s }] de mejor a peor, los que merece la pena enseñar de entrada
     resto        los demás que también tienen todas las palabras, de mejor a peor
     faltan       palabras que no tiene ningún punto junto a las demás
     correccion   { de, a, consulta } si se ha buscado otra palabra
     fuera        cuántos hay fuera de la materia, cuando dentro no hay ninguno
     parcial      el índice está a medias: faltan temas por mirar
     provisional  (solo a medias) lo que se da es lo más parecido de momento: puede cambiar
   Con `parcial` (índice a medias) se dan los puntos con todas las palabras. Qué hay fuera de la
   materia se dice en cuanto la materia está leída entera (`ix.materiasEnteras`). Lo demás —qué
   es una errata, a qué le falta una palabra— no se sabe hasta haberlo leído todo: si se pide
   con `deMomento`, se da lo que saldría con lo leído, marcado `provisional`. Que no hay nada
   solo se dice al final. */
export function buscarEn(ix, consulta, { materiaId = null, tal = false, pregunta, soloPalabras = false, parcial = false, deMomento = false } = {}){
  const q = String(consulta || '');
  const preg = pregunta == null ? isQuestion(q) : pregunta;
  const aMedio = parcial && !ix.entero;
  const clave = [q, materiaId || '', tal, preg, soloPalabras, aMedio, aMedio && deMomento].join('\u0001');
  const ya = ix.cache.get(clave);
  if(ya) return ya;
  const r = etapas(ix, q, materiaId, tal, preg, soloPalabras, pregunta === true, aMedio ? (deMomento ? 2 : 1) : 0);
  if(aMedio) r.parcial = true;
  ix.cache.set(clave, r);
  if(ix.cache.size > 12) ix.cache.delete(ix.cache.keys().next().value);
  return r;
}
function etapas(ix, q, materiaId, tal, pregunta, soloPalabras, siempre, aMedio){
  const vacio = { consulta: q, pregunta, resultados: [], resto: [], faltan: [], correccion: null, fuera: 0, us: [] };
  if(normalize(q).length < 2) return vacio;
  const ambito = (d) => !materiaId || ix.docs[d].materiaId === materiaId;
  ambito.soloPalabras = soloPalabras;
  const clara = pregunta && (siempre || esPreguntaClara(q));
  let us = prepara(ix, unidades(ix, q, pregunta, clara));
  if(us.some(u => !u.floja)) us.forEach(u => { if((u.floja || u.generica) && !u.df) u.sobra = true; });
  us = us.filter(u => !u.sobra);
  if(!us.length){
    const rs = ordena(ix, [], [], q, ambito);               // solo palabras vacías: vale si es un título
    return { ...vacio, resultados: rs };
  }
  const hecho = (resultados, extra) => ({ ...vacio, us, resultados, ...extra });

  /* 1 · todas las palabras, enteras */
  let rs = ordena(ix, candidatos(ix, us, ambito, q), us, q, ambito), todos = rs.todos;
  /* 2 · la última, a medio escribir: completa la lista por debajo si hay pocos */
  if(rs.length < 5 && us.some(u => u.prefijo)){
    const us2 = aMedias(ix, us);
    if(us2){
      const mas = ordena(ix, candidatos(ix, us2, ambito, q), us2, q, ambito), ya = new Set(rs.map(r => r.e.i));
      /* con solo dos letras casi todo empieza así: no se añade nada a lo que ya sale */
      const nuevos = rs.length && us.some(u => u.prefijo && u.p && u.forma.length < 3) ? [] : mas.filter(r => !ya.has(r.e.i));
      if(nuevos.length){
        /* «normaliz» no es una palabra del temario, aunque se parezca a «normalize» */
        if(!us.some(u => u.prefijo && u.p && ix.claveDeForma[ix.formas.get(u.forma)])) rs = [];
        const tope = rs.length ? rs[rs.length - 1].s * .99 : Infinity;
        nuevos.forEach(r => { r.s = Math.min(r.s, tope); });
        /* con la palabra exacta encontrada, solo se añaden las que la llevan en el título */
        if(!rs.length) todos = mas.todos;
        rs = rs.length ? [...rs, ...nuevos.filter(r => r.enTitulo).slice(0, 5)] : mas;
        us = us2;
      }
    }
  }
  if(rs.length && clara) rs = paraPregunta(ix, us, rs, (afloja(ix, us, q, ambito, true, true) || { rs }).rs);
  if(rs.length) return hecho(rs, { resto: elResto(todos, rs), faltan: us.filter(u => u.verbo && !rs.some(r => u.tf[r.e.i])).map(u => u.texto) });

  if(aMedio){
    /* La materia ya está leída y no lo tiene; fuera, sí: no hace falta esperar al resto. */
    if(materiaId && ix.materiasEnteras && ix.materiasEnteras.has(materiaId)){
      const todo = etapas(ix, q, null, tal, pregunta, soloPalabras, siempre, 1);
      if(todo.resultados.length) return hecho([], { fuera: todo.resultados.length });
    }
    if(aMedio < 2) return hecho([]);
  }

  /* 3 · errata */
  if(!tal){
    const raras = us.filter(u => u.p && !u.alts.length && !u.corta);
    const r2 = raras.length ? arregla(ix, q, raras, (q2) => etapas(ix, q2 + ' ', materiaId, true, pregunta, false, siempre)) : null;
    if(r2 && r2.resultados.length) return aMedio ? { ...r2, provisional: true } : r2;
    if(r2 && materiaId && !aMedio) return { ...vacio, us, fuera: r2.fuera };
  }
  if(aMedio){
    const r5 = afloja(ix, us, q, ambito, pregunta);
    return r5 ? hecho(r5.rs, { faltan: r5.faltan, provisional: true }) : hecho([]);
  }

  /* 4 · en la materia no está, pero fuera sí */
  let fuera = 0;
  if(materiaId){
    const todo = etapas(ix, q, null, tal, pregunta, soloPalabras, siempre);
    fuera = todo.resultados.length;
    if(fuera && !todo.faltan.length) return hecho([], { fuera });
  }
  /* 5 · aflojar */
  const r5 = afloja(ix, us, q, ambito, pregunta);
  if(r5) return hecho(r5.rs, { faltan: r5.faltan });
  /* 6 · se está escribiendo otra palabra y aún no dice nada: lo que ya había, y se avisa */
  const ultima = us[us.length - 1];
  if(us.length > 1 && ultima.prefijo && ultima.p && ultima.forma.length < 3){
    const r6 = etapas(ix, q.slice(0, q.length - ultima.texto.length), materiaId, true, pregunta, soloPalabras, siempre);
    if(r6.resultados.length) return { ...r6, consulta: q, faltan: [...r6.faltan, ultima.texto] };
  }
  return hecho([], { fuera });
}

/* Ningún punto las tiene todas: el grupo de palabras que más informa y que sí aparece junto. */
function afloja(ix, us, q, ambito, pregunta, todos = false){
  const firmes = us.filter(u => !u.floja && !u.verbo && !u.generica);
  if(firmes.length < 2) return null;
  const rara = Math.log(1 + ix.docs.length);                       // una palabra que no existe es la que más dice
  const peso = (u) => u.corta ? 1.5 : u.df ? u.idf : rara;
  const total = firmes.reduce((a, u) => a + peso(u), 0);
  const minimo = total * (pregunta ? MIN_INFO_PREGUNTA : MIN_INFO);
  const porDoc = [];
  for(let d = 0; d < ix.docs.length; d++){
    if(!ambito(d)) continue;
    let info = 0, propias = 0, masc = 0;
    firmes.forEach((u, k) => {
      if(u.tf[d]){ info += peso(u); propias++; masc |= 1 << k; }
      else if(u.ctx[d]){ info += peso(u) * .5; masc |= 1 << k; }
    });
    const soloFaltaCorto = firmes.every((u, k) => (masc >> k & 1) || u.corta);
    if(info >= minimo && (propias > 1 || (propias && (soloFaltaCorto || (pregunta && info > total * .5))))) porDoc.push({ d, info, masc });
  }
  porDoc.sort((a, b) => b.info - a.info);
  for(const masc of [...new Set(porDoc.map(x => x.masc))].slice(0, 8)){
    const info = porDoc.find(x => x.masc === masc).info;
    const ids = porDoc.filter(x => todos || (pregunta && x.info >= info * .7) || !pregunta && (x.masc & masc) === masc).map(x => x.d);
    const con = pregunta ? us : firmes.filter((u, k) => masc >> k & 1);
    let rs = ordena(ix, ids, con, q, ambito);
    if(!pregunta) rs = rs.filter(r => !r.c || r.c.todas);         // sueltas por un punto largo no dicen nada
    if(rs.length) return { rs, faltan: firmes.filter((u, k) => !(masc >> k & 1)).map(u => u.texto) };
  }
  return null;
}

/* ---------- para enseñar un resultado ---------- */
/* [[texto, ¿buscado?], …] de un trozo del índice, entre los caracteres a y b. */
function pintado(texto, ps, marcadas, a, b){
  const out = [];
  let i = a;
  for(const k of [...marcadas].sort((x, y) => x - y)){
    const p = ps[k];
    if(!p || p.i < i || p.f > b) continue;
    if(p.i > i) out.push([texto.slice(i, p.i), false]);
    out.push([texto.slice(p.i, p.f), true]);
    i = p.f;
  }
  if(i < b) out.push([texto.slice(i, b), false]);
  return out;
}
const LARGO = 170;
/* Desde dónde enseñar: el principio de la frase, o el de una palabra, antes de lo buscado. */
function ventana(t, ps, marcadas){
  if(t.length <= LARGO + 20 || !marcadas.size) return [0, t.length <= LARGO + 20 ? t.length : corteEn(t, LARGO)];
  const is = [...marcadas].map(k => ps[k]).filter(Boolean).map(p => p.i).sort((a, b) => a - b);
  let mejor = is[0], max = 0;
  for(const i of is){ const n = is.filter(x => x >= i && x < i + LARGO - 50).length; if(n > max){ max = n; mejor = i; } }
  let a = 0;
  if(mejor > 45){
    const antes = t.slice(Math.max(0, mejor - 80), mejor);
    const fr = Math.max(antes.lastIndexOf('. '), antes.lastIndexOf('; '), antes.lastIndexOf('· '));
    if(fr >= 0) a = mejor - antes.length + fr + 2;
    else { a = t.indexOf(' ', mejor - 45) + 1; if(a > mejor || a === 0) a = mejor; }
  }
  return [a, t.length - a <= LARGO + 10 ? t.length : corteEn(t, a + LARGO)];
}
const corteEn = (t, n) => { const k = t.lastIndexOf(' ', n); return k > n - 30 ? k : n; };

/* Detalle de un resultado: { ancla, num, titulo, fragmento, literal, parrafo }. `num`, `titulo` y
   `fragmento` son [[texto, buscado]]; `literal` avisa de que esa frase está en el texto
   literal de la norma, no en la tarjeta. `parrafo` es el trozo entero donde está lo buscado
   ('' si está en el título): sirve para abrir el desplegable que lo guarde. */
export function detalleDe(ix, e, consulta, opciones){
  const us = buscarEn(ix, consulta, opciones).us.filter(u => u.listas);
  const porTrozo = new Map();
  for(const ev of dentroDe(e, us)){
    const t = trozoEn(ix, ev.p);
    let x = porTrozo.get(t);
    if(!x) porTrozo.set(t, x = { us: new Set(), marcas: new Set(), ids: [] });
    x.us.add(ev.k);
    for(let j = 0; j < ev.n; j++) x.marcas.add(ev.p - ix.iniTrozo[t] + j);
    if(ev.id !== undefined) x.ids.push([ev.p - ix.iniTrozo[t], ev.id]);
  }
  const ver = (t) => {
    const texto = ix.texto(t), ps = palabras(texto), x = porTrozo.get(t), m = x ? x.marcas : new Set();
    /* «Wi-Fi» encontrado por «wifi»: se señala entero */
    if(x) for(const [k, id] of x.ids){
      const n = ix.nombres[id].replace(/^=/, '').toLowerCase();
      for(let j = k, f = ''; ps[j] && n.startsWith(f + ps[j].forma); j++){ f += ps[j].forma; m.add(j); }
    }
    for(const k of m) if(m.size > 1 && ps[k] && VACIAS.has(ps[k].forma)) m.delete(k);
    return [texto, ps, m];
  };
  let num = [[e.num, false]], titulo = [[e.title, false]], mejor = -1, max = 0, primero = -1;
  for(let t = e.trozoA; t < e.trozoB; t++){
    const tipo = ix.tipoTrozo[t];
    if(tipo === CONTEXTO) continue;
    if(tipo === NUM || tipo === TITULO){
      const [x, ps, m] = ver(t), r = pintado(x, ps, m, 0, x.length);
      if(tipo === TITULO) titulo = r; else if(e.num) num = r;
      continue;
    }
    if(primero < 0) primero = t;
    const x = porTrozo.get(t);
    if(!x) continue;
    let v = 0;
    x.us.forEach(k => { v += us[k].floja ? .1 : us[k].idf; });
    v *= tipo === LITERAL ? .8 : 1;
    if(v > max * 1.0001){ max = v; mejor = t; }
  }
  const t = mejor >= 0 ? mejor : primero;
  let fragmento = [];
  if(t >= 0){
    const [x, ps, m] = ver(t), [a, b] = ventana(x, ps, m);
    fragmento = pintado(x, ps, m, a, b);
    if(a) fragmento.unshift(['… ', false]);
    if(b < x.length) fragmento.push([' …', false]);
  }
  const firmes = us.filter(u => !u.floja && !u.generica);
  const enTitulo = firmes.length > 0 && firmes.every(u => u.tit[e.i] || (u.ctx[e.i] && !u.tf[e.i]));
  let ancla = enTitulo || mejor < 0 ? e.anchor : (ix.anclas[mejor] || e.anchor);
  for(const u of us) if(u.sub && u.tf[e.i])                         // «artículo 14.2»: al apartado 2
    for(let k = e.trozoA; k < e.trozoB; k++) if(ix.anclas[k] && ix.anclas[k].endsWith('-' + u.sub)){ ancla = ix.anclas[k]; break; }
  return { ancla: ancla || null, num, titulo, fragmento, literal: t >= 0 && mejor >= 0 && ix.tipoTrozo[t] === LITERAL,
    parrafo: mejor >= 0 && !enTitulo ? ix.texto(mejor) : '' };
}
