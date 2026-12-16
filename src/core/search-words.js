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

const RE_PALABRA = /[\p{L}\p{N}\p{M}]+/gu;
const LETRA = /\p{L}/u;
const ALFANUM = /[\p{L}\p{N}]/u;

/* Parte `texto` en palabras. Devuelve [{ i, f, forma, clave, signo }]:
     i, f    dónde empieza y acaba en el texto original
     forma   minúsculas y sin tildes («Árboles» → «arboles»)
     clave   su singular aproximado («arbol»)
     (`sabidas`, opcional, es un Map donde recordar lo ya calculado: al indexar, casi todas
     las palabras se repiten.)
     signo   la palabra con el símbolo que lleva pegado, si cambia lo que es:
             «:hover», «@media», «.net», «<div», «--color». En «C#» y «C++» el símbolo
             es parte del nombre y va en la propia `forma`: «C» no es «C#». */
export function palabras(texto, sabidas){
  const t = String(texto || '').replace(/×/g, 'x');
  const out = [];
  RE_PALABRA.lastIndex = 0;
  let m;
  while((m = RE_PALABRA.exec(t))){
    const i = m.index;
    let f = i + m[0].length;
    let ya = sabidas && sabidas.get(m[0]);
    if(!ya){
      const min = m[0].toLowerCase(), fo = sinTildes(min);
      ya = { forma: fo, clave: claveDe(min, fo) };
      if(sabidas) sabidas.set(f - i < 13 ? m[0] : m[0].split('').join(''), ya);     // copia: ver `copia` en content-index.js
    }
    let forma = ya.forma, clave = ya.clave;
    let signo = '';
    if(forma.length <= 2 && LETRA.test(forma)){
      const s = t[f] === '#' ? '#' : (t[f] === '+' && t[f + 1] === '+' ? '++' : '');
      if(s && !ALFANUM.test(t[f + s.length] || ' ')){ forma += s; f += s.length; clave = claveDe(t.slice(i, f).toLowerCase(), forma); }
    }
    const a = i ? t[i - 1] : '';
    if(a && ':@.#$<&/-'.includes(a) && LETRA.test(m[0][0])){
      const b = i > 1 ? t[i - 2] : '';
      if(a === ':' || a === '@' || a === '$' || a === '<' || a === '&') signo = a + forma;
      else if((a === '.' || a === '#') && !ALFANUM.test(b)) signo = a + forma;
      else if(a === '/' && b === '<') signo = '<' + forma;
      else if(a === '-' && b === '-') signo = '--' + forma;
    }
    out.push({ i, f, forma, clave, signo });
  }
  return out;
}

/* Palabras pegadas por un guion o siglas con puntos: su versión junta («Wi-Fi» → «wifi»,
   «CC.AA.» → «ccaa»). Devuelve [{ k, n, junta }]: empieza en la palabra k y abarca n. */
export function juntas(texto, ps){
  const out = [];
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

const QWORDS = /(^|\s)(qu[eé]|cu[aá]l(?:es)?|c[oó]mo|por\s*qu[eé]|d[oó]nde|cu[aá]ndo|cu[aá]nt[oa]s?|qui[eé]n(?:es)?|para\s*qu[eé])(\s|$|\?)/i;

/* ¿parece una pregunta en lenguaje natural (y no solo un término)? */
export function isQuestion(q){
  const t = (q || '').trim();
  if(!t) return false;
  return t.endsWith('?') || QWORDS.test(t) || t.split(/\s+/).length >= 5;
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
