/* Palabras del buscador: cómo se parte un texto en palabras, cuándo dos palabras son
   la misma (tildes, singular y plural) y cuáles no dicen nada por sí solas.
   Sin DOM y sin saber de la asignatura: lo usan el índice, la búsqueda y `verify`. */

export function normalize(s){
  return (s || '').toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}
export const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

/* Minúsculas y sin tildes. El camino rápido evita `normalize` en el texto sin tildes. */
const sinTildes = (s) => /^[\x00-\x7f]*$/.test(s) ? s : s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/* Forma singular aproximada, para que «recursos» y «recurso» sean la misma palabra.
   Se mira la palabra CON sus tildes: «interés» y «país» acaban en -s y son singulares.
   No es un lematizador: solo quita el plural, la -e final que deja («redes» → «red»)
   y junta z/c («veces» → «vez»). */
export function claveDe(conTildes, forma){
  if(forma.length < 4 || /[^a-z]/.test(forma)) return forma;
  let k = forma;
  if(/[^ius]s$/.test(k) && !/[áéíóú]s$/.test(conTildes)) k = k.slice(0, -1);
  if(k.length > 3 && k.endsWith('e')) k = k.slice(0, -1);
  return k.endsWith('z') ? k.slice(0, -1) + 'c' : k;
}
/* La misma palabra en el otro género («funcionario» ↔ «funcionaria»), o ''. */
export function otroGenero(k){
  if(k.length < 5) return '';
  if(/(or|ol)a$/.test(k)) return k.slice(0, -1);
  if(/(or|ol)$/.test(k)) return k + 'a';
  if(k.endsWith('o')) return k.slice(0, -1) + 'a';
  if(k.endsWith('a')) return k.slice(0, -1) + 'o';
  return '';
}

/* Los operadores de código también se buscan: cuentan como una palabra si van enteros. */
const OPERADOR = '===|!==|==|!=|<=|>=|&&|\\|\\||=>|->|<>|\\?\\?|\\+\\+|\\+=|-=|\\*=|/=|<<|>>';
/* Una palabra es una tirada de letras, cifras y tildes sueltas; un operador, dos signos o más.
   Se mira carácter a carácter en una tabla: al indexar pasa por aquí todo el temario, y con una
   expresión regular tardaba el triple. 1 = de palabra, 2 = de operador, 3 = otra cosa. */
const TIPO = new Uint8Array(65536);
const tipoDe = (c) => TIPO[c] || (TIPO[c] = /[\p{L}\p{N}\p{M}]/u.test(String.fromCharCode(c)) ? 1 : c < 128 && '=!<>&|?+*/%-'.includes(String.fromCharCode(c)) ? 2 : 3);
/* Letras de fuera del plano básico (𝑛): van en dos mitades, y cuentan como una letra. */
const alta = (t, i) => { const c = t.codePointAt(i); return c > 65535 && /[\p{L}\p{N}\p{M}]/u.test(String.fromCodePoint(c)); };
const ES_OPERADOR = new RegExp('^(?:' + OPERADOR + ')$');
export const esOperador = (forma) => ES_OPERADOR.test(forma);
/* «n²» se teclea «n2» o «n^2»: es la misma palabra. */
const EXPONENTE = /(?<=\p{L})[⁰¹²³⁴⁵⁶⁷⁸⁹]+/u;
const LETRA = /\p{L}/u;
const ALFANUM = /[\p{L}\p{N}]/u;

/* Parte `texto` en palabras. Devuelve [{ i, f, forma, clave, signo }]:
     i, f    dónde empieza y acaba en el texto original
     forma   minúsculas y sin tildes («Árboles» → «arboles»)
     clave   su singular aproximado («arbol»); vacía en los operadores («===»)
     (`sabidas`, opcional, es un Map donde recordar lo ya calculado: al indexar, casi todas
     las palabras se repiten.)
     signo   la palabra con el símbolo que lleva pegado, si cambia lo que es:
             «:hover», «@media», «.net», «<div», «--color». En «C#» y «C++» el símbolo
             es parte del nombre y va en la propia `forma`: «C» no es «C#». */
export function palabras(texto, sabidas){
  let t = String(texto || '');
  if(t.includes('×')) t = t.replace(/×/g, 'x');
  const out = [], n = t.length;
  for(let sig = 0; sig < n;){
    const i = sig, c0 = t.charCodeAt(i);
    const ti = TIPO[c0] || tipoDe(c0);
    let f = i + 1;
    if(ti === 3 && !(c0 >= 0xd800 && c0 < 0xdc00 && alta(t, i))){ sig = f; continue; }
    if(ti === 2){
      while(f < n && tipoDe(t.charCodeAt(f)) === 2) f++;
      sig = f;
      if(f - i > 1 && ES_OPERADOR.test(t.slice(i, f))) out.push({ i, f, forma: t.slice(i, f), clave: '', signo: '' });
      continue;
    }
    if(ti === 3) f++;
    while(f < n){
      const c = t.charCodeAt(f), k = TIPO[c] || tipoDe(c);
      if(k === 1) f++; else if(k === 3 && c >= 0xd800 && c < 0xdc00 && alta(t, f)) f += 2; else break;
    }
    sig = f;
    const w = t.slice(i, f);
    /* «32x26» son tres palabras, como «32 × 26» */
    const medida = c0 < 58 && c0 > 48 && w.length > 2 && /^([1-9]\d*)[xX](\d+)$/.exec(w);
    if(medida){
      let j = i;
      for(const x of [medida[1], 'x', medida[2]]){ out.push({ i: j, f: j + x.length, forma: x, clave: x, signo: '' }); j += x.length; }
      continue;
    }
    let ya = sabidas && sabidas.get(w);
    if(!ya){
      let min = w.toLowerCase();
      if(EXPONENTE.test(min)) min = min.replace(EXPONENTE, (s) => s.normalize('NFKD'));
      const fo = sinTildes(min);
      ya = { forma: fo, clave: claveDe(min, fo) };
      if(sabidas) sabidas.set(f - i < 13 ? w : w.split('').join(''), ya);     // copia: ver `copia` en content-index.js
    }
    let forma = ya.forma, clave = ya.clave;       // si siguen siendo estas, se devuelve también `ya`
    let signo = '';
    if(forma.length <= 2 && LETRA.test(forma)){
      const s = t[f] === '#' ? '#' : (t[f] === '+' && t[f + 1] === '+' ? '++' : '');
      if(s && !ALFANUM.test(t[f + s.length] || ' ')){ forma += s; f += s.length; clave = claveDe(t.slice(i, f).toLowerCase(), forma); sig = f; }
    }
    if(t[f] === '^' && /\p{L}$/u.test(w)){
      const e = /^\^(\d+)/.exec(t.slice(f, f + 5));
      if(e){ forma += e[1]; clave = forma; f += e[0].length; sig = f; }
    }
    const a = i ? t[i - 1] : '';
    if(a && a !== ' ' && ':@.#$<&/-'.includes(a) && LETRA.test(w[0])){
      const b = i > 1 ? t[i - 2] : '';
      if(a === ':' || a === '@' || a === '$' || a === '<' || a === '&') signo = a + forma;
      else if((a === '.' || a === '#') && !ALFANUM.test(b)) signo = a + forma;
      else if(a === '/' && b === '<') signo = '<' + forma;
      else if(a === '-' && b === '-') signo = '--' + forma;
    }
    out.push({ i, f, forma, clave, signo, ya: forma === ya.forma ? ya : null });
  }
  return out;
}

/* Palabras pegadas por un guion o siglas con puntos: su versión junta («Wi-Fi» → «wifi»,
   «CC.AA.» → «ccaa»). Devuelve [{ k, n, junta }]: empieza en la palabra k y abarca n. */
export function juntas(texto, ps){
  const out = [];
  if(!/\p{L}[-.]\p{L}/u.test(texto)) return out;         // casi nunca lo hay: ni se mira palabra a palabra
  for(let k = 0; k < ps.length - 1; k++){
    let j = k, sep = '';
    while(j + 1 < ps.length && ps[j + 1].i === ps[j].f + 1 && /^[a-z]+$/.test(ps[j].forma) && /^[a-z]+$/.test(ps[j + 1].forma)){
      const c = texto[ps[j].f];
      if((c !== '-' && c !== '.') || (sep && c !== sep)) break;
      if(c === '.' && (ps[j].forma.length > 2 || ps[j + 1].forma.length > 2)) break;
      sep = c; j++;
    }
    if(j > k && j - k < 5){ out.push({ k, n: j - k + 1, junta: ps.slice(k, j + 1).map(p => p.forma).join('') }); k = j; }
  }
  return out;
}

/* Artículos que nombra un texto: «Art. 14», «arts. 9–15», «artículos 10 y 11», «47 bis».
   Devuelve [{ i, n, rango }]: posición del número en el texto, el artículo («47bis») y
   si sale de un rango (el 12 de «9–15» está, pero no se nombra). */
const RE_ARTS = /(?<![\p{L}\p{N}])(?:arts?|art[ií]culos?)(?![\p{L}])\.?\s*(?=\d)((?:\d+(?:\.\d+)*(?:\s?(?:bis|ter|qu[aá]ter|quinquies)(?!\p{L}))?(?:\s*(?:,|;|-|–|—|(?:y|e|o|a|al)\s)\s*(?=\d))?)+)/giu;
export function articulos(texto){
  const out = [];
  if(!/art/i.test(texto)) return out;
  RE_ARTS.lastIndex = 0;
  let m;
  while((m = RE_ARTS.exec(texto))){
    const base = m.index + m[0].length - m[1].length;
    const re = /(\d+)((?:\.\d+)*)(?:\s?(bis|ter|qu[aá]ter|quinquies)(?!\p{L}))?(\s*(?:-|–|—|al?\s)\s*(?=\d))?/giu;
    let x, desde = null;
    while((x = re.exec(m[1]))){
      const n = +x[1], i = base + x.index;
      if(x[1].length > 4) { desde = null; continue; }
      out.push({ i, n: x[1] + (x[3] ? normalize(x[3]) : ''), rango: false });
      if(desde && n > desde.n && n - desde.n <= 80)
        for(let k = desde.n + 1; k < n; k++) out.push({ i: desde.i, n: String(k), rango: true });
      /* «18.2–3» son apartados del 18, no un rango de artículos */
      desde = x[4] && !x[2] ? { n, i } : null;
    }
  }
  return out;
}

/* Palabras vacías: no dicen de qué se habla. Sin tildes. */
export const VACIAS = new Set((
  'a al algun alguna algunas alguno algunos ante antes aqui asi aun aunque bajo bien cada casi como con contra cual cuales cuando '
  + 'cuanta cuantas cuanto cuantos cuya cuyas cuyo cuyos de del desde donde dos e el ella ellas ello ellos en entonces entre era eran es esa '
  + 'esas ese eso esos esta estan estar estas este esto estos fue fueron ha han hasta hay la las le les lo los mas me mi mis mucho muchos muy nada ni no '
  + 'nos nuestra nuestro o os otra otras otro otros para pero poco por porque pues que quien quienes se segun ser si sin sino sobre solo son su sus tal '
  + 'tambien tan te tiene tienen toda todas todo todos tu tus u un una unas uno unos y ya yo'
).split(' '));
/* En una pregunta, además, lo que solo sirve para preguntar. */
const DE_PREGUNTA = new Set((
  'caracteristica caracteristicas principal principales tipo tipos convierte convertir hace hacen hacer haces hago hacia forma parte define definicion '
  + 'significa significado sirve sirven funcion funciona diferencia diferencias ejemplo ejemplos cosa cosas dan da puede pueden puedo puedes debe deben '
  + 'usa usan usar utiliza existe existen hago quiere decir llama llaman ocurre pasa'
).split(' '));

/* Palabras con las que se pide algo de otra cosa: «tipos de X», «ventajas de X», «ejemplo de X».
   Dicen qué se quiere saber, no de qué: el punto que lo cuenta puede no llevarlas. Ayudan a
   ordenar, pero solo se exigen si son lo único que se busca. */
const GENERICAS = new Set((
  'tipo tipos concepto conceptos definicion definiciones ejemplo ejemplos diferencia diferencias caracteristica caracteristicas ventaja ventajas '
  + 'desventaja desventajas inconveniente inconvenientes lista listas listado clasificacion significado resumen explicacion funcionamiento '
  + 'comparacion comparativa finalidad utilidad'
).split(' '));
export const esGenerica = (forma) => GENERICAS.has(forma);

const QWORDS = /(^|\s)(qu[eé]|cu[aá]l(?:es)?|c[oó]mo|por\s*qu[eé]|d[oó]nde|cu[aá]ndo|cu[aá]nt[oa]s?|qui[eé]n(?:es)?|para\s*qu[eé])(\s|$|\?)/i;

/* ¿parece una pregunta en lenguaje natural (y no solo un término)? */
export function isQuestion(q){
  const t = (q || '').trim();
  if(!t) return false;
  return t.endsWith('?') || QWORDS.test(t) || t.split(/\s+/).length >= 5;
}

/* ¿Se pregunta de verdad? Una consulta larga sin «qué», «cómo»… puede ser una frase del temario. */
export const esPreguntaClara = (q) => /[¿?]/.test(q || '') || QWORDS.test((q || '').trim());

/* Verbos de una pregunta: lo que va tras «cuánto», «quién», «cómo se», «si no»… («cuánto DURA
   el mandato») y los infinitivos tras «en», «para», «a»… («cuánto tarda en CADUCAR»). El punto que responde puede decirlo con otra palabra, o no decirlo. */
export function verbosDe(q){
  const ws = normalize(q).match(/[a-z]+/g) || [], out = new Set();
  let abre = false, antes = '';
  for(const w of ws){
    if(/^(?:quien|quienes|cuanto|cuando|como|donde|se|si|no|me|puede|pueden|puedo|debe|deben|tengo|hay)$/.test(w)) abre = true;
    else { if(abre && w.length > 3 && !VACIAS.has(w) && RE_VERBO.test(w)) out.add(w); abre = false; }
    if(/^(?:en|para|a|de|que)$/.test(antes) && /^[a-z]{3,}[aei]r$/.test(w)) out.add(w);
    antes = w;
  }
  return out;
}
const RE_VERBO = /(?:[aei]r|[ae]n?|[aei]mos|[ai]do)$/;
/* Palabras de la misma familia que un verbo: «caducar» → «caducidad», «elige» → «elegir».
   Devuelve sus raíces (con el cambio de vocal) y una función que dice cuánto vale lo que va
   detrás: más si es el mismo verbo, menos si es un derivado, 0 si no es de la familia. */
export function familiaDe(verbo){
  const raiz = verbo.replace(RE_VERBO, ''), otra = raiz.replace(/(ie|ue|i)([^aeiou]+)$/, (_, v, c) => (v === 'ue' ? 'o' : 'e') + c);
  return { raices: [...new Set([raiz, otra])].filter(r => r.length > 3), vale: (fin) => {
    return /^(?:[aei]r|[ae]n?|[ai]d[oa]s?|[aie]ndo)$/.test(fin) ? .7 : /^(?:[ai]cion(?:es)?|idad|[ai]miento)$/.test(fin) ? .4 : 0;
  } };
}

/* términos de contenido de la pregunta (fuera palabras vacías). Conserva
   acrónimos cortos (AVL, ABB, GPT, DMA…) de 2+ letras/dígitos. */
export function keyTerms(q){
  const seen = new Set();
  return normalize(q).split(/[^a-z0-9]+/).filter(t => {
    if(t.length < 2 || VACIAS.has(t) || DE_PREGUNTA.has(t)) return false;
    if(t.length < 3 && !/[a-z]{2,}/.test(t)) return false;   // descarta ruido de 1 dígito
    if(seen.has(t)) return false;
    seen.add(t); return true;
  });
}
export const esDePregunta = (forma) => DE_PREGUNTA.has(forma);

/* Distancia de edición (con letras cambiadas de sitio), cortada en `max`. */
export function distancia(a, b, max){
  if(Math.abs(a.length - b.length) > max) return max + 1;
  let p2 = null, p1 = Array.from({ length: b.length + 1 }, (_, j) => j);
  for(let i = 1; i <= a.length; i++){
    const fila = [i];
    let min = i;
    for(let j = 1; j <= b.length; j++){
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(p1[j] + 1, fila[j - 1] + 1, p1[j - 1] + c);
      if(i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      fila.push(v);
      if(v < min) min = v;
    }
    if(min > max) return max + 1;
    p2 = p1; p1 = fila;
  }
  return p1[b.length];
}
