/* Examen como OVERLAY (SPA): abre encima de la vista actual sin cambiar de ruta,
   así al cerrar vuelves EXACTAMENTE donde ibas. Banco de preguntas acotado por
   MATERIA cuando se abre desde una materia (o un tema suyo); global desde la
   portada. Reanuda donde lo dejaste mientras no cambie la materia ("Nuevo
   examen" reinicia). Temporizador opcional, asistente IA y vista previa del
   temario (drawer/sheet) sin salir del examen.

   Historial, como en el lector (core/lector.js): abrirlo es una entrada
   `history.pushState` con la MISMA URL y `{__examen: 1}`, así que Atrás lo cierra
   sin que el router se entere. Al cerrarlo por cualquier otro medio se retrocede
   esa entrada. Con el buscador o la vista previa encima, Atrás los cierra a ellos.
   Si la ruta cambia por fuera con el examen abierto, la entrada se queda en medio
   y se salta en la dirección en que se llegue. */
import { allTemas, temasOfMateria, bloqueOf, hasBloques, materiaOf, hasMaterias } from '../registry.js';
import { config } from '../config.js';
import { renderAiPanel } from '../exam/ai.js';
import { openRefPreview, closeRefPreview, questionRefs, refLabel, resolveQuestionRef } from '../exam/preview.js';
import { markLevel, precargarDeclaradas, NIVEL_OMITIR, TEMA_MARK_KEY } from '../core/marks.js';
import { anchorId } from '../config.js';
import { registerLayer, capaSobreElExamen } from '../core/modal-stack.js';
import { examenesPorTipo, normalizarExamen } from '../core/examen-oficial.js';
import { claveBanco, huella, escritorDe, leerExamen, relojDe, fraccionValida } from '../core/examen-guardado.js';

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const EXAM_TIME_LIMIT = 45;

/* "Apartado" = sección del examen DENTRO de un tema (cada PDF de teoría). Es el
   nivel inferior a Materia › Bloque › Tema. Retrocompatible: si un tema/pregunta
   aún usa el nombre antiguo (`bloques`/`bloque`) se acepta igual.
   OJO: no confundir con el "bloque" que AGRUPA temas (bloqueOf). */
const apartadosDe = (t) => t.apartados || t.bloques || [];
const apartadoDe  = (q) => (q.apartado != null ? q.apartado : q.bloque);

let overlay = null, sheet = null, examBody = null, titleEl = null;
let examState = null;
let examTimer = null, examTimerSt = null;   // el reloj en marcha y la pregunta que cronometra
let QUESTIONS = [];
let incluirOmitidas = false;   // por defecto, lo marcado «omitir» no cae
let TEMA_GROUPS = [];   // [{ id, label, apartados:[...] }] — solo apartados con preguntas
let currentScope;       // materiaId (string) | null (global) | undefined (nunca abierto)
/* Exámenes a medias de OTROS ámbitos: abrir el examen desde otra materia no tira el
   que estaba en curso; se retoma al volver a su materia. */
const aparcados = new Map();

function clearExamTimer(){
  if(!examTimer) return;
  examTimerSt.f = examTimer.fraccion();
  examTimer.parar();
  examTimer = examTimerSt = null;
}
/* Apunta y guarda la fracción de segundo que lleva corrida (se cierra el examen o
   se va la página). */
function guardarReloj(){
  if(!examTimer || !examState || !examState.escritor || examState.escritor.ajeno()) return;
  examTimerSt.f = examTimer.fraccion();
  guardarEnCurso();
}
/* Pone en marcha el reloj de la pregunta a la vista, si le toca y no corre ya. Se
   llama al pintarla y al reabrir el examen, que al cerrarse lo paró. */
function arrancarReloj(){
  if(examTimer || !examState || !examState.timed || examState.terminado) return;
  const index = examState.index, st = examState.qstate[index];
  const bar = examBody.querySelector('#examTimerBar');
  const numEl = examBody.querySelector('#examTimerN');
  if(!st || st.answered || !bar || !numEl) return;
  const pintar = (s) => {
    numEl.textContent = s + 's';
    bar.style.width = (s / EXAM_TIME_LIMIT * 100) + '%';
    if(s <= 10) bar.classList.add('low');
  };
  if(st.rest) pintar(st.rest);   // otra pestaña ha podido gastarle tiempo estando cerrado
  examTimerSt = st;
  examTimer = relojDe(() => {
    const e = examState.escritor;
    let otro = null;
    if(e.ajeno()){
      otro = recuperarEnCurso(currentScope);
      if(!otro || sinReloj(otro) !== sinReloj(examState)){ alDia(); return; }
      e.aceptar();
    }
    let remaining = (st.rest || EXAM_TIME_LIMIT) - 1;
    const suyo = otro && otro.qstate[index].rest;
    if(suyo && suyo < remaining) remaining = suyo;
    st.rest = remaining;
    st.f = 0;
    if(remaining > 0) guardarEnCurso();
    pintar(remaining);
    if(remaining <= 0){ clearExamTimer(); onExamAnswer(-1); }
  }, st.f || 0);
}

/* El examen en curso se guarda en cada cambio para retomarlo tras recargar. De cada
   pregunta va su huella; de cada pregunta vista, el orden de sus opciones, lo
   contestado y los segundos que le quedan. Aciertos y fallos se recalculan. */
const huellaDe = (q) => huella([q.temaId, apartadoDe(q), q.pregunta, q.respuestas, q.correcta]);
function guardarEnCurso(){
  if(!examState || examState.terminado) return;
  if(!examState.huellas) examState.huellas = examState.pool.map(huellaDe);
  if(!examState.escritor) examState.escritor = escritorDe(claveBanco(currentScope));
  examState.escritor.guardar({
    t: examState.timed, i: examState.index, q: examState.huellas,
    s: examState.qstate.map(st => st ? { p: st.perm, u: st.answered ? st.userIdx : null, r: st.rest, f: st.f || undefined } : null)
  });
}
function descartarEnCurso(){
  /* Si otra pestaña ha empezado otro examen en esta materia, no es nuestro. */
  const e = examState && examState.escritor;
  if(!e || !e.ajeno()) escritorDe(claveBanco(currentScope)).borrar();
  examState = null;
}
/* Antes de tocar un examen a medias: si otra pestaña lo ha cambiado, terminado o
   descartado, se muestra lo suyo y lo que se iba a hacer aquí no se hace. Devuelve
   true si se puede seguir. */
function alDia(){
  if(!examState || examState.terminado || !examState.escritor || !examState.escritor.ajeno()) return true;
  const otro = recuperarEnCurso(currentScope);
  if(otro && sinReloj(otro) === sinReloj(examState)){   // solo ha corrido su reloj: manda el más gastado
    examState.qstate.forEach((st, k) => {
      const suyo = st && otro.qstate[k];
      if(suyo && suyo.rest && !(st.rest <= suyo.rest)){ st.rest = suyo.rest; st.f = suyo.f; }
    });
    examState.escritor.aceptar();
    return true;
  }
  clearExamTimer();
  examState = otro;
  if(examState) renderExamQuestion(); else showExamSetup(null);
  examBody.scrollTop = 0;
  syncNewBtn();
  return false;
}
/* Todo lo de un examen menos el reloj: dos pestañas con la misma pregunta
   cronometrada solo se diferencian en eso. */
const sinReloj = (e) => JSON.stringify([e.index, e.timed, e.huellas || e.pool.map(huellaDe),
  Array.from(e.qstate, st => st ? [st.perm, st.answered ? st.userIdx : null] : null)]);
/* Lo guardado del ámbito actual, contra el banco ya cargado. Si falta o ha cambiado
   alguna de sus preguntas, no se retoma nada. */
function recuperarEnCurso(materiaId){
  return leerExamen(claveBanco(materiaId), (d) => {
    const mal = () => { throw new Error('examen guardado no válido'); };
    if(!Array.isArray(d.q) || !Array.isArray(d.s) || d.s.length > d.q.length
      || !Number.isInteger(d.i) || d.i < 0 || d.i >= d.q.length) mal();
    const porHuella = new Map(QUESTIONS.map(q => [huellaDe(q), q]));
    const pool = d.q.map(h => porHuella.get(h) || mal());
    const estado = { pool, index: d.i, score: 0, wrongList: [], timed: d.t === true, qstate: [], terminado: false };
    d.s.forEach((x, k) => {
      if(x == null) return;
      const q = pool[k], n = q.respuestas.length;
      if(!Array.isArray(x.p) || x.p.length !== n || new Set(x.p).size !== n
        || !x.p.every(j => Number.isInteger(j) && j >= 0 && j < n)) mal();
      const answered = x.u != null;
      if(answered && !(Number.isInteger(x.u) && x.u >= -1 && x.u < n)) mal();
      const st = { perm: x.p, opts: x.p.map(j => q.respuestas[j]), answered, userIdx: answered ? x.u : null };
      if(Number.isInteger(x.r) && x.r > 0 && x.r <= EXAM_TIME_LIMIT) st.rest = x.r;
      st.f = fraccionValida(x.f);
      estado.qstate[k] = st;
      if(!answered) return;
      if(x.u === st.opts.indexOf(q.correcta)) estado.score++;
      else estado.wrongList.push(q);
    });
    estado.escritor = escritorDe(claveBanco(materiaId));
    return estado;
  });
}

/* ¿Esta pregunta cuelga de algo que has marcado para OMITIR?

   No hay un campo que ate una pregunta a un bloque marcable, así que se usa lo
   que sí existe: su referencia al temario, resuelta con el mismo resolutor que
   pinta «Ver en el temario». De ahí salen las claves candidatas —la clave tal
   cual, su artículo base y las anclas— y basta que UNA esté marcada.

   Medido sobre el contenido real, esto ata entre el 90 % y el 96 % de las
   preguntas con referencia en cada tema. Las que no atan simplemente NO se
   excluyen: ante la duda, la pregunta cae. Es la dirección segura del error —
   estudiar de más molesta; que desaparezca sin saber por qué, no.

   Una pregunta SIN `articulo` solo se excluye si su tema entero está omitido. */
const baseDe = (k) => { const i = String(k).indexOf('.'); return i === -1 ? String(k) : String(k).slice(0, i); };
function esOmitida(q){
  const tema = q.temaId;
  if(!tema) return false;
  if(markLevel(tema, TEMA_MARK_KEY) === NIVEL_OMITIR) return true;
  for(const r of questionRefs(q)){
    const res = resolveQuestionRef(r);
    const destino = res ? res.tema.id : tema;
    const key = res ? String(res.key) : String(r.ref);
    const base = baseDe(key);
    const cands = [key, base, anchorId(base), anchorId(base, key === base ? null : key.slice(base.length + 1))];
    if(cands.some(c => c && markLevel(destino, c) === NIVEL_OMITIR)) return true;
  }
  return false;
}

/* Agrega las preguntas del ámbito (una materia o todo) y sus grupos de temas. */
function buildScope(materiaId){
  const temas = materiaId ? temasOfMateria(materiaId) : allTemas();
  QUESTIONS = temas.flatMap(t => t.questions.map(q => ({ ...q, temaId: t.id })));
  /* Antes de contar nada: el banco se abre desde la portada, donde puede que no
     se haya visitado ningún tema y el registro de prioridades declaradas esté
     vacío. */
  precargarDeclaradas(temas);
  TEMA_GROUPS = temas.map(t => {
    const num = (String(t.k || '').match(/Tema\s+(\d+)/i) || [])[1];
    return { id: t.id, label: num ? ('Tema ' + num + ' · ' + t.titulo) : (t.titulo || t.id),
      materia: materiaOf(t),
      bloque: bloqueOf(t),
      apartados: apartadosDe(t).filter(b => QUESTIONS.some(q => apartadoDe(q) === b)) };
  }).filter(g => g.apartados.length);
}

/* initialTema: al abrir desde un tema, se preseleccionan solo sus apartados. */
function showExamSetup(initialTema){
  clearExamTimer();
  const esc = s => String(s).replace(/"/g, '&quot;');
  const countApartado = (b) => QUESTIONS.filter(q => apartadoDe(q) === b).length;
  const countTema = (g) => g.apartados.reduce((s, b) => s + countApartado(b), 0);
  const hasInitial = initialTema && TEMA_GROUPS.some(g => g.id === initialTema);
  const total = QUESTIONS.length;
  const nOmitidas = QUESTIONS.filter(esOmitida).length;

  let idx = 0;
  const temaGroupHtml = (g) => {
    const on = !hasInitial || g.id === initialTema;
    const rows = g.apartados.map(b => {
      const id = 'exb' + (idx++);
      return '<div class="exam-apartado-row"><input type="checkbox" class="exam-apartado-cb" id="' + id + '" data-tema="' + esc(g.id) + '" data-apartado="' + esc(b) + '"' + (on ? ' checked' : '') + '/>'
        + '<label for="' + id + '">' + b + '</label><span class="exam-tema-count">' + countApartado(b) + '</span></div>';
    }).join('');
    return '<div class="exam-tema-group" data-tema="' + esc(g.id) + '">'
      + '<div class="exam-tema-row exam-tema-head">'
      +   '<input type="checkbox" class="exam-tema-cb" data-tema="' + esc(g.id) + '"' + (on ? ' checked' : '') + '/>'
      +   '<label>' + g.label + '</label>'
      +   '<span class="exam-tema-count">' + countTema(g) + '</span>'
      +   '<button class="exam-tema-toggle" type="button" aria-expanded="false" aria-label="Ver apartados del tema">▸</button>'
      + '</div>'
      + '<div class="exam-apartados" hidden>' + rows + '</div>'
      + '</div>';
  };

  /* Agrupación por la capa ACTIVA: MATERIA (si la app tiene materias) o BLOQUE.
     Cuando el examen está ACOTADO a una sola materia, no tiene sentido repetir
     su cabecera: se listan los temas directamente. */
  const scopedToMateria = currentScope != null;
  const useGroups = !scopedToMateria && (hasMaterias() || hasBloques());
  const grupoDe = (g) => hasMaterias() ? g.materia : g.bloque;
  let groupsHtml;
  if(useGroups){
    const blocks = []; const byId = new Map();
    TEMA_GROUPS.forEach(g => {
      const gr = grupoDe(g);
      const key = gr ? gr.id : ' ';
      let bg = byId.get(key);
      if(!bg){ bg = { id: gr ? gr.id : null, label: gr ? gr.label : null, temas: [] }; byId.set(key, bg); blocks.push(bg); }
      bg.temas.push(g);
    });
    groupsHtml = blocks.map(bg => {
      const inner = bg.temas.map(temaGroupHtml).join('');
      if(!bg.label) return inner;
      const on = !hasInitial || bg.temas.some(g => g.id === initialTema);
      const cnt = bg.temas.reduce((s, g) => s + countTema(g), 0);
      return '<div class="exam-bloque-group" data-bloque-id="' + esc(bg.id) + '">'
        + '<div class="exam-tema-row exam-bloque-head">'
        +   '<input type="checkbox" class="exam-bloqueg-cb" data-bloque-id="' + esc(bg.id) + '"' + (on ? ' checked' : '') + '/>'
        +   '<label>' + bg.label + '</label>'
        +   '<span class="exam-tema-count">' + cnt + '</span>'
        + '</div>'
        + inner
        + '</div>';
    }).join('');
  } else {
    groupsHtml = TEMA_GROUPS.map(temaGroupHtml).join('');
  }
  /* Los números de cada apartado dicen CUÁNTAS TIENE ese apartado —describen el
     banco y por eso no se mueven—. Pero «Todas (N)» dice cuántas van a CAER, así
     que ahí sí descuenta lo omitido: es el único número que promete algo. */
  const enAmbito = (q) => !hasInitial || q.temaId === initialTema;
  const selCount = QUESTIONS.filter(q => enAmbito(q) && (incluirOmitidas || !esOmitida(q))).length;

  /* Convocatorias oficiales DENTRO del modal: la decisión «banco por temas o
     examen real» se toma aquí, que es donde ya estás, y no en una pantalla
     intermedia. Elegir una es lo único que navega —un examen oficial dura dos
     horas y necesita ruta propia para compartirse y retomarse—, así que el
     modal se cierra al saltar. */
  /* Un solo botón, no la lista: el modal es para configurar el banco por temas.
     Enumerar aquí las convocatorias competía con eso y crecerá con cada examen
     nuevo — la lista con sus fichas tiene su propia vista. */
  /* El recuento se dice por separado porque no son lo mismo: llamar
     «convocatorias» a un simulacro le presta una autoridad que no tiene. */
  const nReales = examenesPorTipo('oficial').length;
  const nSimulados = examenesPorTipo('simulacro').length;
  const cuenta = [
    nReales ? nReales + (nReales === 1 ? ' convocatoria' : ' convocatorias') : '',
    nSimulados ? nSimulados + (nSimulados === 1 ? ' simulacro' : ' simulacros') : ''
  ].filter(Boolean).join(' y ');
  const oficialesHtml = (nReales + nSimulados)
    ? '<p class="exam-setup-label">¿O un examen completo, de principio a fin?</p>'
      + '<div class="opts"><button class="btn" id="examVerOficiales" type="button">'
      + 'Ver ' + cuenta + ' →</button></div>'
    : '';

  examBody.innerHTML =
    '<div class="exam-setup">'
    + '<p class="exam-setup-label">¿De qué temas quieres examinarte?</p>'
    + '<div class="exam-temas">'
    + '<div class="exam-tema-row exam-tema-all"><input type="checkbox" id="examTemaAll"' + (!hasInitial ? ' checked' : '') + '/><label for="examTemaAll">Todos los temas</label><span class="exam-tema-count">' + total + '</span></div>'
    + groupsHtml
    + '</div>'
    + '<p class="exam-setup-warn" id="examSetupWarn" style="display:none">Selecciona al menos un apartado.</p>'
    /* La casilla solo aparece si hay algo omitido: ofrecer «incluir las omitidas»
       cuando no has omitido ninguna es un control que no hace nada y que hay que
       leer igual. */
    + (nOmitidas
      ? '<div class="exam-omit-row"><input type="checkbox" id="examIncOmit"' + (incluirOmitidas ? ' checked' : '') + '/>'
        + '<label for="examIncOmit">Incluir las ' + nOmitidas + ' de lo que marcaste para omitir</label></div>'
      : '')
    + '<p class="exam-setup-label">¿Con temporizador?</p>'
    + '<div class="opts exam-time-opts"><button class="btn" data-timed="0">Sin temporizador</button><button class="btn" data-timed="1">⏱ Con temporizador (45s/pregunta)</button></div>'
    + '<p class="exam-setup-label">¿Cuántas preguntas?</p>'
    + '<div class="opts"><button class="btn" data-n="10">10</button><button class="btn" data-n="20">20</button><button class="btn" data-n="0">Todas (<span id="examPoolCount">' + selCount + '</span>)</button></div>'
    + oficialesHtml
    + '</div>';

  const verOfi = examBody.querySelector('#examVerOficiales');
  if(verOfi) verOfi.addEventListener('click', () => irA('#/examenes'));

  const allCb = examBody.querySelector('#examTemaAll');
  const temaCbs = [...examBody.querySelectorAll('.exam-tema-cb')];
  const apartadoCbs = [...examBody.querySelectorAll('.exam-apartado-cb')];
  const bloquegCbs = [...examBody.querySelectorAll('.exam-bloqueg-cb')];
  const poolCountEl = examBody.querySelector('#examPoolCount');
  const incOmit = examBody.querySelector('#examIncOmit');
  if(incOmit) incOmit.addEventListener('change', () => { incluirOmitidas = incOmit.checked; updatePoolCount(); });
  const warnEl = examBody.querySelector('#examSetupWarn');
  let timedChoice = false;

  const seleccionados = () => apartadoCbs.filter(c => c.checked).map(c => c.getAttribute('data-apartado'));
  const apartadosOf = (id) => apartadoCbs.filter(c => c.getAttribute('data-tema') === id);
  const bloqueGOf = (temaId) => { const g = TEMA_GROUPS.find(x => x.id === temaId); const gr = g && grupoDe(g); return gr ? gr.id : null; };
  const temaIdsOfBloqueG = (bid) => TEMA_GROUPS.filter(g => { const gr = grupoDe(g); return (gr ? gr.id : null) === bid; }).map(g => g.id);
  const temaCbsOfBloqueG = (bid) => { const ids = temaIdsOfBloqueG(bid); return temaCbs.filter(c => ids.includes(c.getAttribute('data-tema'))); };
  const apartadoCbsOfBloqueG = (bid) => { const ids = temaIdsOfBloqueG(bid); return apartadoCbs.filter(c => ids.includes(c.getAttribute('data-tema'))); };
  function syncBloqueG(bid){
    if(bid == null) return;
    const bg = bloquegCbs.find(c => c.getAttribute('data-bloque-id') === bid);
    if(!bg) return;
    const cbs = apartadoCbsOfBloqueG(bid), on = cbs.filter(c => c.checked).length;
    bg.checked = on === cbs.length; bg.indeterminate = on > 0 && on < cbs.length;
  }
  function syncTema(id){
    const cbs = apartadosOf(id), t = temaCbs.find(c => c.getAttribute('data-tema') === id);
    const on = cbs.filter(c => c.checked).length;
    t.checked = on === cbs.length; t.indeterminate = on > 0 && on < cbs.length;
    syncBloqueG(bloqueGOf(id));
  }
  function syncAll(){
    const on = apartadoCbs.filter(c => c.checked).length;
    allCb.checked = on === apartadoCbs.length; allCb.indeterminate = on > 0 && on < apartadoCbs.length;
  }
  function updatePoolCount(){ const sel = seleccionados();
    poolCountEl.textContent = QUESTIONS.filter(q => sel.includes(apartadoDe(q)) && (incluirOmitidas || !esOmitida(q))).length; }

  TEMA_GROUPS.forEach(g => syncTema(g.id)); syncAll();
  allCb.addEventListener('change', () => {
    apartadoCbs.forEach(c => c.checked = allCb.checked);
    temaCbs.forEach(c => { c.checked = allCb.checked; c.indeterminate = false; });
    bloquegCbs.forEach(c => { c.checked = allCb.checked; c.indeterminate = false; });
    updatePoolCount();
  });
  bloquegCbs.forEach(bg => bg.addEventListener('change', () => {
    const bid = bg.getAttribute('data-bloque-id');
    apartadoCbsOfBloqueG(bid).forEach(c => c.checked = bg.checked);
    temaCbsOfBloqueG(bid).forEach(c => { c.checked = bg.checked; c.indeterminate = false; });
    bg.indeterminate = false; syncAll(); updatePoolCount();
  }));
  temaCbs.forEach(t => t.addEventListener('change', () => {
    apartadosOf(t.getAttribute('data-tema')).forEach(c => c.checked = t.checked);
    t.indeterminate = false; syncBloqueG(bloqueGOf(t.getAttribute('data-tema'))); syncAll(); updatePoolCount();
  }));
  apartadoCbs.forEach(c => c.addEventListener('change', () => { syncTema(c.getAttribute('data-tema')); syncAll(); updatePoolCount(); }));
  examBody.querySelectorAll('.exam-tema-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const box = btn.closest('.exam-tema-group').querySelector('.exam-apartados');
      const open = box.hidden; box.hidden = !open;
      btn.setAttribute('aria-expanded', String(open)); btn.classList.toggle('open', open);
    });
  });

  const timeBtns = [...examBody.querySelectorAll('.exam-time-opts button')];
  timeBtns[0].classList.add('on');
  timeBtns.forEach(b => b.addEventListener('click', () => {
    timeBtns.forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    timedChoice = b.getAttribute('data-timed') === '1';
  }));
  examBody.querySelectorAll('.exam-setup > .opts:not(.exam-time-opts) button').forEach(b => {
    b.addEventListener('click', () => {
      const sel = seleccionados();
      if(!sel.length){ warnEl.style.display = 'block'; return; }
      startExam(parseInt(b.getAttribute('data-n'), 10) || null, sel, timedChoice);
    });
  });
  syncNewBtn();
}

function shuffled(arr){
  const a = arr.slice();
  for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function startExam(n, apartados, timed){
  /* Otra pestaña puede haber empezado uno mientras esta estaba en la configuración. */
  examState = recuperarEnCurso(currentScope);
  if(examState){ renderExamQuestion(); examBody.scrollTop = 0; syncNewBtn(); return; }
  let pool = QUESTIONS.filter(q => apartados.includes(apartadoDe(q)) && (incluirOmitidas || !esOmitida(q)));
  pool = shuffled(pool);
  if(n) pool = pool.slice(0, n);
  examState = { pool, index: 0, score: 0, wrongList: [], timed: !!timed, qstate: [], terminado: false };
  renderExamQuestion();
  examBody.scrollTop = 0;
  syncNewBtn();
}

/* Renderiza la pregunta `index`. Si YA se respondió (se navegó atrás a revisar),
   la re-pinta en su estado respondido (marcas + feedback, opciones bloqueadas)
   con el MISMO orden barajado que se guardó en qstate — así al volver no cambia. */
function renderExamQuestion(){
  clearExamTimer();
  const { pool, index } = examState;
  const q = pool[index];
  let st = examState.qstate[index];
  if(!st){
    const perm = shuffled(q.respuestas.map((_, i) => i));
    st = { perm, opts: perm.map(i => q.respuestas[i]), answered: false, userIdx: null };
    examState.qstate[index] = st;
  }
  guardarEnCurso();
  const timed = examState.timed && !st.answered;   // solo se cronometra lo aún sin responder
  const resta = st.rest || EXAM_TIME_LIMIT;        // una pregunta retomada no recupera su tiempo
  examBody.innerHTML =
    '<div class="exam-progress"><span>Pregunta ' + (index + 1) + ' de ' + pool.length + ' · ' + apartadoDe(q) + '</span><span>Aciertos: ' + examState.score + '</span></div>'
    + (timed ? '<div class="exam-timer"><div class="exam-timer-track"><div class="exam-timer-fill' + (resta <= 10 ? ' low' : '') + '" id="examTimerBar"' + (resta < EXAM_TIME_LIMIT ? ' style="width:' + (resta / EXAM_TIME_LIMIT * 100) + '%"' : '') + '></div></div><span class="exam-timer-n" id="examTimerN">' + resta + 's</span></div>' : '')
    + '<div class="exam-q">' + q.pregunta + '</div>'
    + '<div class="exam-opts">' + st.opts.map((r, i) => '<button class="exam-opt" data-i="' + i + '">' + r + '</button>').join('') + '</div>'
    + '<div class="exam-feedback" style="display:none"></div>'
    + '<div class="exam-navrow' + (st.answered ? ' exam-navrow-fija' : '') + '">'
    +   (index > 0 ? '<button class="btn small" type="button" id="examPrevBtn">← Anterior</button>' : '<span></span>')
    +   (st.answered ? '<button class="btn small on" type="button" id="examNextBtn">' + (index + 1 < pool.length ? 'Siguiente →' : 'Ver resultado') + '</button>' : '<span></span>')
    + '</div>';
  const prevBtn = examBody.querySelector('#examPrevBtn');
  if(prevBtn) prevBtn.addEventListener('click', prevExamQuestion);
  const nextBtn = examBody.querySelector('#examNextBtn');
  if(nextBtn) nextBtn.addEventListener('click', nextExamQuestion);

  if(st.answered){
    paintAnswered(st, q);
  } else {
    examBody.querySelectorAll('.exam-opt').forEach(btn => {
      btn.addEventListener('click', () => onExamAnswer(parseInt(btn.getAttribute('data-i'), 10)));
    });
    arrancarReloj();
  }
}

/* Marca opciones (correcta/elegida) y muestra el feedback de una pregunta ya
   respondida. Se usa tanto al responder como al volver a revisarla. */
function paintAnswered(st, q){
  const correctIndex = st.opts.indexOf(q.correcta);
  examBody.querySelectorAll('.exam-opt').forEach((btn, idx) => {
    btn.disabled = true;
    if(idx === correctIndex) btn.classList.add('correct');
    else if(idx === st.userIdx) btn.classList.add('incorrect');
  });
  const isCorrect = st.userIdx === correctIndex;
  const fb = examBody.querySelector('.exam-feedback');
  fb.style.display = 'block';
  fb.innerHTML =
    '<p class="exam-result ' + (isCorrect ? 'ok' : 'bad') + '">' + (st.userIdx === -1 ? '⏱ Tiempo agotado' : (isCorrect ? '✓ Correcto' : '✗ Incorrecto')) + '</p>'
    + (q.explicacion ? '<p class="exam-explain">' + q.explicacion + '</p>' : '')
    + '<div class="exam-actions">'
    /* Un boton POR REFERENCIA y rotulado con ella. Con una sola se lee igual que
       antes; con varias, el rotulo generico obligaria a abrirlas todas para
       saber cual es cual. */
    + questionRefs(q).map((r, i) => '<button class="btn small" type="button" data-ref-i="' + i + '"'
        + (r.nota ? ' title="' + String(r.nota).replace(/"/g, '&quot;') + '"' : '') + '>→ '
        + (questionRefs(q).length > 1 ? refLabel(r.ref) : 'Ver en el temario') + '</button>').join('')
    + '<button class="btn small" id="examAskBtn">💬 Preguntar dudas</button>'
    + '</div><div class="exam-ai" id="examAi" style="display:none"></div>';
  fb.querySelectorAll('[data-ref-i]').forEach(b =>
    b.addEventListener('click', () => openRefPreview(q, parseInt(b.getAttribute('data-ref-i'), 10))));
  const userAnswer = st.userIdx === -1 ? null : st.opts[st.userIdx];
  fb.querySelector('#examAskBtn').addEventListener('click', () => {
    const aiBox = fb.querySelector('#examAi');
    const willShow = aiBox.style.display === 'none';
    aiBox.style.display = willShow ? 'block' : 'none';
    if(willShow && !aiBox.dataset.rendered){ renderAiPanel(aiBox, q, userAnswer); aiBox.dataset.rendered = '1'; }
  });
}

function onExamAnswer(i){
  if(!alDia()) return;
  clearExamTimer();
  const { pool, index } = examState;
  const q = pool[index];
  const st = examState.qstate[index];
  if(st.answered) return;                       // no re-puntuar al revisar
  st.answered = true; st.userIdx = i;
  if(i === st.opts.indexOf(q.correcta)) examState.score++;
  else examState.wrongList.push(q);
  renderExamQuestion();                          // re-pinta en estado respondido
}

function prevExamQuestion(){
  if(!alDia()) return;
  if(examState.index > 0){ examState.index--; renderExamQuestion(); examBody.scrollTop = 0; }
}

function nextExamQuestion(){
  if(!alDia()) return;
  examState.index++;
  if(examState.index >= examState.pool.length) renderExamResults();
  else renderExamQuestion();
  examBody.scrollTop = 0;
}

function renderExamResults(){
  clearExamTimer();
  examState.terminado = true;
  if(examState.escritor) examState.escritor.borrar();
  const { score, pool, wrongList } = examState;
  examBody.innerHTML =
    '<div class="exam-results">'
    + '<p class="exam-score">' + score + ' / ' + pool.length + ' correctas</p>'
    + (wrongList.length
        ? '<p class="exam-wrong-head">Para repasar:</p><ul class="exam-wrong-list">' + wrongList.map((q, wi) =>
            '<li>' + q.pregunta + ' → <b>' + q.correcta + '</b>' + questionRefs(q).map((r, ri) => ' <button class="btn small" type="button" data-wrong-idx="' + wi + '" data-ref-i="' + ri + '">→ ' + refLabel(r.ref) + '</button>').join('') + '</li>'
          ).join('') + '</ul>'
        : '<p>¡Sin fallos!</p>')
    + '<div class="exam-results-actions">'
    + (pool.length ? '<button class="btn" id="examReviewBtn" type="button">← Revisar preguntas</button>' : '')
    + '<button class="btn on" id="examRestartBtn" type="button">Repetir examen</button></div></div>';
  examBody.querySelector('#examRestartBtn').addEventListener('click', () => { descartarEnCurso(); showExamSetup(null); });
  const reviewBtn = examBody.querySelector('#examReviewBtn');
  if(reviewBtn) reviewBtn.addEventListener('click', () => { examState.index = examState.pool.length - 1; renderExamQuestion(); });
  examBody.querySelectorAll('[data-wrong-idx]').forEach(btn => {
    btn.addEventListener('click', () => openRefPreview(
      wrongList[parseInt(btn.getAttribute('data-wrong-idx'), 10)],
      parseInt(btn.getAttribute('data-ref-i') || '0', 10)));
  });
}

/* «Nuevo examen» con un examen a medias pide confirmación ahí mismo: un clic sin
   querer no puede tirar lo contestado. */
function quitarConfirmacion(){
  const c = overlay && overlay.querySelector('.exam-confirm');
  if(c) c.remove();
}
function nuevoExamen(){
  if(!alDia()) return;
  const hechas = examState && !examState.terminado ? examState.qstate.filter(s => s && s.answered).length : 0;
  if(!hechas){ clearExamTimer(); descartarEnCurso(); showExamSetup(null); return; }
  if(overlay.querySelector('.exam-confirm')) return;
  const total = examState.pool.length;
  const caja = document.createElement('div');
  caja.className = 'exam-confirm';
  caja.setAttribute('role', 'alertdialog');
  caja.setAttribute('aria-label', 'Empezar otro examen');
  caja.innerHTML = '<p>Llevas <b>' + hechas + ' de ' + total + '</b> ' + (hechas === 1 ? 'contestada' : 'contestadas') + '. Si empiezas otro examen, este se pierde.</p>'
    + '<div><button class="btn small on" type="button" data-conf="seguir">Seguir con este</button>'
    + '<button class="btn small" type="button" data-conf="tirar">Empezar otro</button></div>';
  const desde = Date.now();
  caja.addEventListener('click', (e) => {
    const b = e.target.closest('[data-conf]');
    if(!b) return;
    if(b.getAttribute('data-conf') === 'tirar' && (e.detail > 1 || Date.now() - desde < 700)) return;   // un doble clic no tira el examen
    quitarConfirmacion();
    if(b.getAttribute('data-conf') === 'tirar' && alDia()){ clearExamTimer(); descartarEnCurso(); showExamSetup(null); }
  });
  sheet.insertBefore(caja, examBody);
  caja.querySelector('[data-conf="seguir"]').focus();
}

/* "Nuevo examen" solo tiene sentido cuando hay un examen/resultado en curso. */
function syncNewBtn(){
  quitarConfirmacion();
  if(!overlay) return;
  const btn = overlay.querySelector('#examNewBtn');
  if(btn) btn.hidden = !examState;
}

/* ---------- historial ---------- */
let empujada = false;              // hay una entrada nuestra por encima de la página
let hashAlAbrir = '', yDetras = 0;
let hashVisto = '';                // hash antes del popstate en curso: dice de qué lado se llega
let viajando = null, tViaje = null;   // history.go(±1) propio en curso: qué hacer al llegar
let enCola = null;                    // lo pedido mientras tanto
let clicPendiente = null;             // lo pulsado mientras tanto
let enfocadoAntes = null;

const estaAbierto = () => !!overlay && overlay.classList.contains('open');
function empujar(){
  empujada = false;
  try {
    window.history.pushState(Object.assign({}, window.history.state || {}, { __examen: 1 }), '');
    empujada = true;
  } catch(e){ /* sin historial: se cierra con los botones */ }
}
function viajar(despues, delta = -1){
  viajando = despues || (() => {});
  clearTimeout(tViaje);
  tViaje = setTimeout(llegar, 4000);   // red por si el popstate no llega
  window.history.go(delta);
}
function llegar(){
  clearTimeout(tViaje);
  const f = viajando; viajando = null;
  if(f) f();
  if(enCola){ const c = enCola; enCola = null; c(); }
  if(clicPendiente && !viajando){
    const el = clicPendiente; clicPendiente = null;
    if(el.isConnected && el.click) el.click();
  }
}
/* Con un go() propio sin resolver, lo que se pulse espera a que llegue: un enlace
   seguido ahora apilaría su página y el go() retrocedería sobre ella. */
function alPulsarEnViaje(e){
  if(!viajando || e.button > 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const t = e.target;
  clicPendiente = (t.closest && t.closest('a, button, label, summary, input')) || t;
}
function alPop(ev){
  const marca = ev.state && ev.state.__examen;
  const desdeAbajo = location.hash === hashVisto;
  hashVisto = location.hash;
  if(viajando){ llegar(); return; }
  if(estaAbierto()){
    if(empujada && !marca){
      const capa = location.hash === hashAlAbrir && capaSobreElExamen();
      if(capa){ capa.close(); viajar(null, 1); return; }
      empujada = false; ocultar();
    }
    return;
  }
  if(!marca) return;
  /* Entrada de un examen ya cerrado. Si se llega desde otra ruta es que tiene una
     página por delante (la ruta cambió con el examen abierto): se apunta con un 2,
     para que Adelante la cruce hacia esa página en vez de rebotar. */
  if(desdeAbajo && marca === 2){ viajar(null, 1); return; }
  if(!desdeAbajo){
    try { window.history.replaceState(Object.assign({}, ev.state, { __examen: 2 }), ''); } catch(e){}
  }
  viajar();
}
/* Salir del examen hacia una ruta: primero se retira su entrada, luego se navega. */
function irA(destino){
  closeExam(() => {
    if(location.hash === destino) window.dispatchEvent(new window.Event('hashchange'));
    else location.hash = destino;
  });
}
function alPulsarEnlace(e){
  if(!estaAbierto() || e.defaultPrevented || e.button > 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const a = e.target && e.target.closest && e.target.closest('a[href^="#/"]');
  if(!a || !a.closest('#examOverlay, #refPreviewOverlay') || (a.target && a.target !== '_self')) return;
  e.preventDefault();
  closeRefPreview();
  irA(a.getAttribute('href'));
}

/* ---------- overlay: montaje, apertura (con ámbito) y cierre ---------- */
export function mountExamOverlay(shell){
  shell.insertAdjacentHTML('beforeend', `
<div id="examOverlay" role="dialog" aria-modal="true" aria-label="Examen">
  <div class="exam-sheet">
    <button class="exam-sheet-grip" type="button" aria-label="Arrastra para cerrar"></button>
    <div class="exam-sheet-head">
      <span class="exam-sheet-title" id="examSheetTitle">Examen</span>
      <button class="btn small exam-new" type="button" id="examNewBtn" hidden>Nuevo examen</button>
      <button class="exam-sheet-close" type="button" aria-label="Cerrar examen">✕</button>
    </div>
    <div class="exam-body" id="examBody"></div>
  </div>
</div>`);
  overlay = shell.querySelector('#examOverlay');
  sheet = overlay.querySelector('.exam-sheet');
  examBody = overlay.querySelector('#examBody');
  titleEl = overlay.querySelector('#examSheetTitle');
  overlay.querySelector('.exam-sheet-close').addEventListener('click', () => closeExam());
  overlay.addEventListener('click', (e) => { if(e.target === overlay) closeExam(); });
  empujada = false; viajando = enCola = clicPendiente = enfocadoAntes = null;
  hashVisto = location.hash;
  document.addEventListener('click', alPulsarEnViaje, true);
  document.addEventListener('click', alPulsarEnlace, true);
  if(window.addEventListener){
    window.addEventListener('popstate', alPop);
    /* Cambio de ruta por fuera del examen: se cierra sin tocar el historial. */
    window.addEventListener('hashchange', () => {
      hashVisto = location.hash;
      if(estaAbierto() && location.hash !== hashAlAbrir){ empujada = false; ocultar(); }
    });
  }
  try {
    const st = window.history && window.history.state;
    if(st && st.__examen) viajar();   // recarga con el examen abierto
  } catch(e){}
  overlay.querySelector('#examNewBtn').addEventListener('click', nuevoExamen);
  installSheetDrag(overlay.querySelector('.exam-sheet-grip'), sheet);
  /* La página se va: se apunta la fracción de segundo que llevaba corrida. */
  if(window.addEventListener) window.addEventListener('pagehide', guardarReloj);
  registerLayer({ isOpen: estaAbierto, close: () => closeExam(), priority: 30 });
}

/* context: { materiaId?, temaId? }. Reanuda si la materia no cambia y hay
   examen en curso; si cambia el ámbito (o es la 1ª vez), arranca en setup. */
export function openExam(context = {}){
  if(!overlay) return;
  if(viajando){ enCola = () => openExam(context); return; }
  const estaba = estaAbierto();
  const materiaId = context.materiaId || null;
  if(currentScope === undefined || materiaId !== currentScope){
    if(currentScope !== undefined){
      if(examState && !examState.terminado) aparcados.set(currentScope, examState);
      else aparcados.delete(currentScope);
    }
    buildScope(materiaId);
    currentScope = materiaId;
    examState = aparcados.get(materiaId) || recuperarEnCurso(materiaId);
    aparcados.delete(materiaId);
    if(examState){ if(alDia()){ renderExamQuestion(); examBody.scrollTop = 0; } }
    else showExamSetup(context.temaId || null);
  } else if(!examState){
    examState = recuperarEnCurso(materiaId);   // lo ha podido empezar otra pestaña
    if(examState){ renderExamQuestion(); examBody.scrollTop = 0; }
    else showExamSetup(context.temaId || null);
  } else if(alDia()) arrancarReloj();   // closeExam lo paró; el cuerpo se conserva
  const mat = materiaId ? materiaOf({ materia: materiaId }) : null;
  titleEl.textContent = mat ? ('Examen · ' + mat.label) : 'Examen';
  syncNewBtn();
  sheet.style.transform = '';
  overlay.classList.add('open');
  if(!estaba){
    /* La página de detrás no se usa con el examen delante, tampoco con el teclado. */
    enfocadoAntes = document.activeElement;
    const v = document.getElementById('view');
    if(v) v.inert = true;
    hashAlAbrir = location.hash;
    yDetras = window.scrollY || 0;
    empujar();
  }
}

function ocultar(){
  guardarReloj();
  clearExamTimer();   // pausa el temporizador mientras está oculto
  if(!estaAbierto()) return;
  overlay.classList.remove('open');
  sheet.style.transform = '';
  closeRefPreview();
  const v = document.getElementById('view');
  if(v) v.inert = false;
  if(location.hash === hashAlAbrir){
    if(Math.abs((window.scrollY || 0) - yDetras) > 1) window.scrollTo({ top: yDetras, behavior: 'instant' });
    const el = enfocadoAntes;
    if(el && el.isConnected && el.focus){ try { el.focus({ preventScroll: true }); } catch(e){} }
  }
  enfocadoAntes = null;
}

/* `despues` (opcional) se ejecuta con el examen ya cerrado y su entrada de historial retirada. */
export function closeExam(despues){
  const f = typeof despues === 'function' ? despues : null;
  if(viajando){ enCola = estaAbierto() ? () => closeExam(f) : f; return; }
  if(!estaAbierto()){ if(f) f(); return; }
  const volver = empujada;
  empujada = false;
  ocultar();
  if(volver) viajar(f);
  else if(f) f();
}

/* Bottom-sheet arrastrable en móvil (en escritorio el grip está oculto): tirar
   del grip y soltar tras un desplazamiento vertical claro cierra; si no, vuelve. */
function installSheetDrag(grip, card){
  if(!grip) return;
  let startY = 0, dy = 0, dragging = false;
  const onDown = (e) => { dragging = true; startY = e.clientY; dy = 0; card.style.transition = 'none'; try{ grip.setPointerCapture(e.pointerId); }catch(_){ } };
  const onMove = (e) => {
    if(!dragging) return;
    dy = e.clientY - startY;
    const shown = dy >= 0 ? dy : -Math.min(48, Math.log1p(-dy) * 20);
    card.style.transform = 'translateY(' + shown + 'px)';
  };
  const onUp = (e) => {
    if(!dragging) return;
    dragging = false;
    card.style.transition = '';
    try{ grip.releasePointerCapture(e.pointerId); }catch(_){ }
    if(Math.abs(dy) > 90){ closeExam(); }
    else { card.style.transform = ''; }
  };
  grip.addEventListener('pointerdown', onDown);
  grip.addEventListener('pointermove', onMove);
  grip.addEventListener('pointerup', onUp);
  grip.addEventListener('pointercancel', onUp);
  grip.addEventListener('click', (e) => e.preventDefault());
}
