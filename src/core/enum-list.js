/* Detección de enumeraciones a) b) c)… / 1.º 2.º… dentro de un párrafo.

   Vive aparte porque la usan DOS superficies —el panel de texto literal y el
   cuerpo de teoría— y dos heurísticas separadas divergirían: una acabaría
   troceando lo que la otra deja corrido, y el mismo artículo se vería distinto
   según por dónde lo abras. */

/* Remisión interna a una letra («conforme a la letra b) del artículo 17», «las
   letras h) e i)», «a) e i)», «b), c) y k)»): el marcador que va detrás NO abre
   un ítem, aunque encaje en la secuencia. Se mira el texto anterior al marcador. */
const REMISION = /\b(letras?)\s+(?:[a-zñ]\)[\s,]*(?:(?:y|e|o)\s+)?)*$/i;

/* Detecta en `text` una enumeración consecutiva desde el primer marcador y
   devuelve {intro, items}. Genérico: `re` captura (separador)(token) del
   marcador; `isFirst`/`nextOf` definen la secuencia (letras a·b·c… u ordinales
   1·2·3…). `nextOf` devuelve el token siguiente o una lista de tokens admisibles
   (la letra «n» puede ir seguida de «ñ» o de «o»: hay normas con ñ y otras sin ella).
   Guardas: exige empezar en el primer token y ≥2 ítems consecutivos, descarta
   referencias sueltas ("…conforme a la letra a)") y las remisiones internas. */
export function detectRun(text, re, isFirst, nextOf){
  let m; let marks = [];
  re.lastIndex = 0;
  while((m = re.exec(text))){ marks.push({ tok: m[2], at: m.index + m[1].length, after: re.lastIndex, disp: m[0].slice(m[1].length).trim() }); }
  marks = marks.filter(mk => !REMISION.test(text.slice(Math.max(0, mk.at - 80), mk.at)));
  if(marks.length < 2) return null;
  const start = marks.findIndex(x => isFirst(x.tok));
  if(start === -1) return null;
  const seq = [marks[start]];
  for(let i = start + 1; i < marks.length; i++){
    if([].concat(nextOf(seq[seq.length - 1].tok)).includes(marks[i].tok)) seq.push(marks[i]); else break;
  }
  if(seq.length < 2) return null;
  const intro = text.slice(0, seq[0].at);
  if(/\b(letras?|apartados?|párrafos?|numeros?|números?|puntos?|reglas?|incisos?)\s+$/i.test(intro)) return null;
  const items = seq.map((mk, i) => {
    const end = (i + 1 < seq.length) ? seq[i + 1].at : text.length;
    return { disp: mk.disp, text: text.slice(mk.after, end).replace(/^[\s.:,;)–-]+/, '').trim() };
  });
  return { intro: intro.trim(), items };
}

/* Alfabeto español: la ñ va entre la n y la o. */
const LETRAS = 'abcdefghijklmnñopqrstuvwxyz';
const letraSiguiente = (t) => {
  const i = LETRAS.indexOf(t);
  if(i === -1 || i === LETRAS.length - 1) return [];
  return t === 'n' ? ['ñ', 'o'] : [LETRAS[i + 1]];
};

/* Prueba letras a) b) c)… (con ñ) y, si no, ordinales 1.º 2.º… */
export function listData(text){
  return detectRun(text, /(^|[\s(])([a-zñ])\)/g, t => t === 'a', letraSiguiente)
    || detectRun(text, /(^|[\s(])(\d+)\.[ºªo]/g, t => t === '1', t => String(parseInt(t, 10) + 1));
}
