/* Exámenes a medias en localStorage, para que sobrevivan a recargar o a cerrar la
   pestaña. Una clave por examen: `apuntes-examen:banco:<materia>` para el banco por
   temas y `apuntes-examen:hoja:<id>` para los oficiales y simulacros.

   Es estado de paso, no trabajo del usuario: se borra al corregir o descartar y NO
   entra en la copia de seguridad (ver backup.js), o restaurar una copia vieja haría
   reaparecer un examen ya terminado. */
export const PREFIJO_EXAMEN = 'apuntes-examen:';
const VERSION = 1;

export const claveBanco = (materiaId) => 'banco:' + (materiaId == null ? '' : materiaId);
export const claveHoja = (examenId) => 'hoja:' + examenId;

/* Huella corta de lo que identifica a una pregunta: si cambia, lo guardado sobre
   ella ya no vale. Dos FNV-1a con semillas distintas. */
export function huella(valor){
  const s = JSON.stringify(valor);
  let a = 0x811c9dc5, b = 0x01000193;
  for(let i = 0; i < s.length; i++){
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995);
  }
  return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
}

function crudoDe(k){
  try { return localStorage.getItem(k); } catch (_) { return null; }
}

/* Escritor del guardado de UN examen abierto. Recuerda lo último que leyó o
   escribió (`visto`), porque el mismo examen puede estar abierto en otra pestaña.
   · `ajeno()`: lo guardado ya no es lo que este escritor vio; otra pestaña ha
     contestado, corregido o descartado. Quien escribe o borra lo pregunta antes y,
     si es así, se pone al día en vez de pisarla.
   · `aceptar()`: ya se ha puesto al día.
   · `guardar(datos)`: escribe. Si no se puede (almacén lleno), se quita lo anterior:
     tras recargar es mejor empezar de cero que encontrarse un estado más viejo que
     el que se dejó.
   · `borrar()`: corregido o descartado. */
export function escritorDe(clave){
  const k = PREFIJO_EXAMEN + clave;
  let visto = crudoDe(k);
  function borrar(){
    try { localStorage.removeItem(k); } catch (_) {}
    visto = null;
  }
  function guardar(datos){
    const s = JSON.stringify({ v: VERSION, ...datos });
    try { localStorage.setItem(k, s); visto = s; }
    catch (_) { borrar(); }
  }
  return {
    guardar, borrar,
    ajeno: () => crudoDe(k) !== visto,
    aceptar(){ visto = crudoDe(k); },
    get visto(){ return visto; }
  };
}

/* Reloj de un segundo que se puede retomar a mitad de segundo: `f` son los
   milisegundos ya gastados del segundo en curso. Sin esto, cada recarga (o cada
   ir y volver de pregunta) regalaría la fracción que llevaba corrida. */
export function relojDe(tic, f = 0){
  let id, desde = Date.now() - f;
  const uno = () => { desde = Date.now(); tic(); };
  if(f) id = setInterval(() => { clearInterval(id); id = setInterval(uno, 1000); uno(); }, 1000 - f);
  else id = setInterval(uno, 1000);
  return {
    parar(){ clearInterval(id); },
    fraccion: () => Math.min(999, Math.max(0, Math.round(Date.now() - desde)))
  };
}
export const fraccionValida = (f) => (Number.isInteger(f) && f > 0 && f < 1000 ? f : 0);

function borrarExamen(clave){
  try { localStorage.removeItem(PREFIJO_EXAMEN + clave); } catch (_) {}
}

/* Devuelve lo que `interpretar` saque de lo guardado, o null. Si no hay nada, es de
   otra versión, está corrupto o `interpretar` lanza, se borra y se empieza de cero. */
export function leerExamen(clave, interpretar){
  let crudo = null;
  try { crudo = localStorage.getItem(PREFIJO_EXAMEN + clave); } catch (_) {}
  if(crudo == null) return null;
  try {
    const d = JSON.parse(crudo);
    if(!d || d.v !== VERSION) throw new Error('versión');
    return interpretar(d);
  } catch (_) {
    borrarExamen(clave);
    return null;
  }
}
