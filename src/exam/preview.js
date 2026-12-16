/* "Ver en el temario" del examen: el modal renderiza la sección DIRECTAMENTE
   desde los datos del tema dueño, con resolución cross-tema vía externalPrefixes
   (p.ej. una clave con prefijo cuyo contenido vive en otro tema) y degradación
   clara para secciones fuera del temario. */
import { allTemas } from '../registry.js';
import { config, anchorId } from '../config.js';
import { splitKey, buildPanelContent } from '../core/panels.js';
import { registerLayer } from '../core/modal-stack.js';

let overlay, titleEl, bodyEl, gotoBtn;
let currentTarget = null;

/* Referencias de una pregunta, SIEMPRE como lista.

   Una pregunta puede resolverse con mas de un punto del temario, y es lo normal
   en cuanto el enunciado tiene distractores: uno da la correcta y otros son los
   que permiten descartar. Declarar solo el primero deja fuera justo la mitad del
   razonamiento.

   Formatos admitidos, del mas corto al mas explicito:
     articulo:  '53'                                   ← una sola, como hasta hoy
     articulos: ['53.2', '30.2']                       ← varias, heredan `temaId`
     articulos: [{ ref:'53.2', nota:'da la correcta' },
                 { ref:'30.2', temaId:'leg-tema1' }]   ← con su tema o su nota

   `nota` importa mas de lo que parece: cuatro botones iguales obligan a abrirlos
   todos para saber cual responde y cuales descartan, que es volver a una lista
   sin criterio. Es opcional, pero con varias referencias casi siempre merece la
   pena. */
export function questionRefs(q){
  const lista = Array.isArray(q.articulos) && q.articulos.length
    ? q.articulos
    : (q.articulo ? [q.articulo] : []);
  return lista.map(x => (x && typeof x === 'object')
    ? { ref: String(x.ref != null ? x.ref : x.articulo || ''), temaId: x.temaId || q.temaId || '', nota: x.nota || '' }
    : { ref: String(x), temaId: q.temaId || '', nota: '' })
    .filter(r => r.ref);
}

/* Rotulo legible de una referencia. Una clave con prefijo («LODP-9») ya se lee
   como cita; anteponerle «art.» da «art. LODP-9», que no lo dice nadie. */
export function refLabel(ref){
  const r = String(ref || '');
  return /^[A-Za-zÁÉÍÓÚÑ][A-Za-z0-9ÁÉÍÓÚÑ]*-/.test(r) ? r : ('art. ' + r);
}

/* Busca qué tema puede resolver una referencia. Acepta la pregunta entera (usa
   su primera referencia) o una referencia ya normalizada de `questionRefs`. */
export function resolveQuestionRef(qOrRef){
  const r = (qOrRef && qOrRef.ref !== undefined)
    ? qOrRef
    : (questionRefs(qOrRef || {})[0] || null);
  if(!r) return null;
  const q = { temaId: r.temaId };
  const key = String(r.ref);
  /* PRIMERO el tema de la propia pregunta. Sin esto gana el primero del registro,
     y con claves planas («37») dos materias distintas la reclaman: el art. 37 de
     la Constitucion y el 37 de la Ley de Transparencia. El fallo no se parece a
     un fallo — se abre un panel correcto, con un articulo real, que no es el de
     la pregunta. La pregunta ya sabe de quien es; solo habia que preguntarselo. */
  if(q.temaId){
    const propio = allTemas().find(t => t.id === q.temaId);
    if(propio){
      const [base] = splitKey(key, propio.engine.keySplit);
      if(propio.engine.sections[base]) return { tema: propio, key };
    }
  }
  for(const t of allTemas()){
    const [base] = splitKey(key, t.engine.keySplit);
    if(t.engine.sections[base]) return { tema: t, key };
  }
  /* claves con prefijo de otro tema cuya sección vive en un tema con claves
     sin prefijo (p.ej. CE-62 → '62' del Tema 1). Los prefijos los declara la app. */
  for(const prefix of (config().externalPrefixes || [])){
    if(key.indexOf(prefix) === 0){
      const plain = key.slice(prefix.length);
      for(const t of allTemas()){
        const [base] = splitKey(plain, t.engine.keySplit);
        if(t.engine.sections[base]) return { tema: t, key: plain };
      }
    }
  }
  return null;
}

function anchorFor(tema, key){
  const [base, ap] = splitKey(key, tema.engine.keySplit);
  return anchorId(base, ap);
}

/* `i` elige cual de las referencias se abre (por defecto la primera). */
export function openRefPreview(q, i){
  const refs = questionRefs(q);
  const r = refs[i || 0] || refs[0] || null;
  const resolved = r ? resolveQuestionRef(r) : null;
  if(resolved){
    const { tema, key } = resolved;
    const content = buildPanelContent(tema.engine, key);
    const crossNote = (q.temaId && q.temaId !== tema.id)
      ? '<p><span class="sp-pill">Contenido de ' + tema.titulo + '</span></p>' : '';
    /* La nota dice QUE PAPEL juega esta referencia en la pregunta —da la
       correcta, descarta un distractor—, que es lo que no se deduce de abrir el
       articulo: el texto legal es el mismo sirva para lo que sirva. */
    const nota = (r && r.nota) ? '<p class="sp-nota">' + r.nota + '</p>' : '';
    titleEl.textContent = content.title;
    bodyEl.innerHTML = crossNote + nota + content.body;
    currentTarget = '#/tema/' + tema.id + '/' + anchorFor(tema, key);
    gotoBtn.style.display = '';
    gotoBtn.setAttribute('href', currentTarget);
  } else {
    titleEl.textContent = ((r && r.ref) ? r.ref + ' · ' : '') + 'fuera del temario actual';
    bodyEl.innerHTML =
      '<p><span class="sp-pill">Fuera del esquema</span></p>'
      + '<p>Este contenido todavía no está desarrollado en ningún Tema del temario.</p>'
      + (q.explicacion ? ('<p><b>Explicación de la pregunta:</b> ' + q.explicacion + '</p>') : '');
    currentTarget = null;
    gotoBtn.style.display = 'none';
  }
  overlay.classList.add('open');
}

let cardEl = null;
export function closeRefPreview(){
  if(!overlay) return;
  overlay.classList.remove('open');
  if(cardEl){ cardEl.style.transform = ''; }
  bodyEl.innerHTML = '';
}

export function mountRefPreview(shell){
  shell.insertAdjacentHTML('beforeend', `
<div id="refPreviewOverlay" role="dialog" aria-label="Vista previa del temario">
  <div class="ref-preview-card">
    <button class="ref-preview-grip" type="button" aria-label="Arrastra para ajustar o cerrar"></button>
    <div class="ref-preview-head">
      <span class="ref-preview-title" id="refPreviewTitle">Vista previa</span>
      <a class="btn small" id="refPreviewGoto" href="#/">Ir al tema →</a>
      <button class="ref-preview-close" type="button" aria-label="Cerrar">✕</button>
    </div>
    <div class="ref-preview-body" id="refPreviewBody"></div>
  </div>
</div>`);
  overlay = shell.querySelector('#refPreviewOverlay');
  cardEl = overlay.querySelector('.ref-preview-card');
  titleEl = overlay.querySelector('#refPreviewTitle');
  bodyEl = overlay.querySelector('#refPreviewBody');
  gotoBtn = overlay.querySelector('#refPreviewGoto');
  overlay.querySelector('.ref-preview-close').addEventListener('click', closeRefPreview);
  overlay.addEventListener('click', (e) => { if(e.target === overlay) closeRefPreview(); });
  gotoBtn.addEventListener('click', () => closeRefPreview());
  registerLayer({ isOpen: () => overlay.classList.contains('open'), close: closeRefPreview, priority: 40, sobreElExamen: true });
  installSheetDrag(overlay.querySelector('.ref-preview-grip'), cardEl);
}

/* Arrastre del bottom-sheet (solo móvil): tirar del "grip" y soltar tras un
   desplazamiento vertical (en cualquier sentido) suficiente CIERRA la hoja;
   si no, vuelve a su sitio. Feedback en vivo siguiendo el dedo. En escritorio el
   grip está oculto (drawer lateral) y esto no interfiere. Pointer Events con
   captura → el gesto sigue aunque el dedo salga de la barra. */
function installSheetDrag(grip, card){
  if(!grip) return;
  let startY = 0, dy = 0, dragging = false;
  const onDown = (e) => {
    dragging = true; startY = e.clientY; dy = 0;
    card.style.transition = 'none';
    try{ grip.setPointerCapture(e.pointerId); }catch(_){}
  };
  const onMove = (e) => {
    if(!dragging) return;
    dy = e.clientY - startY;
    // abajo: sigue al dedo 1:1; arriba: resistencia (no debe crecer, solo asomar)
    const shown = dy >= 0 ? dy : -Math.min(48, Math.log1p(-dy) * 20);
    card.style.transform = 'translateY(' + shown + 'px)';
  };
  const onUp = (e) => {
    if(!dragging) return;
    dragging = false;
    card.style.transition = '';
    try{ grip.releasePointerCapture(e.pointerId); }catch(_){}
    if(Math.abs(dy) > 90){ closeRefPreview(); }   // desplazamiento claro → cerrar
    else { card.style.transform = ''; }           // insuficiente → vuelve a su sitio
  };
  grip.addEventListener('pointerdown', onDown);
  grip.addEventListener('pointermove', onMove);
  grip.addEventListener('pointerup', onUp);
  grip.addEventListener('pointercancel', onUp);
  grip.addEventListener('click', (e) => e.preventDefault());
}
