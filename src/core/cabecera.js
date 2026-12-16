/* Cabecera única de la vista de lectura en escritorio: desde 1100 px (el mismo corte
   que el índice lateral) la barra de navegación (.controls) y la de «dónde estás»
   (.lec-rastro) son UNA barra pegada arriba. No hay marcado nuevo: el rastro se MUEVE
   dentro de .controls, entre el grupo izquierdo y el buscador (mover conserva ids y
   manejadores, y el orden del tabulador es el que se ve), y vuelve a su sitio por
   debajo del corte. Lo demás lo pinta styles/cabecera.css colgando de
   `body.lec-cabecera`. */

const MQ = '(min-width: 1100px)';

/* `opciones` y `volver` los pasa quien monta, cogidos ANTES de mountResponsiveNav: a
   760 px o menos están en la hoja «Más», fuera del nav, y buscándolos aquí saldrían null. */
export function mountCabecera(nav, rastro, { opciones, volver } = {}){
  if(!nav || !rastro || !window.matchMedia) return null;
  const izq = nav.querySelector('.nav-left');
  if(!izq) return null;

  /* Botones que en la cabecera se quedan solo con icono (o con el texto acortado):
     llevan title y aria-label mientras dura, y al salir se deja todo como estaba. */
  const rotulos = [
    [opciones, 'Opciones'],
    [rastro.querySelector('#lecAnterior'), 'Anterior'],
    [rastro.querySelector('#lecSiguiente'), 'Siguiente'],
  ].filter(([el]) => el);
  const nombreVolver = volver ? volver.textContent.replace(/\s+/g, ' ').trim() : '';

  let hueco = null;   // marca el sitio del rastro en la página
  function mover(destino){
    const foco = document.activeElement;
    destino();
    if(foco && foco !== document.activeElement && rastro.contains(foco) && foco.focus) foco.focus({ preventScroll: true });
  }
  function poner(){
    hueco = document.createComment('lec-rastro');
    rastro.parentNode.insertBefore(hueco, rastro);
    mover(() => nav.insertBefore(rastro, izq.nextSibling));
    for(const [el, txt] of rotulos){ el.setAttribute('title', txt); el.setAttribute('aria-label', txt); }
    if(volver) volver.setAttribute('title', nombreVolver);
    document.body.classList.add('lec-cabecera');
  }
  function quitar(){
    mover(() => hueco.parentNode.insertBefore(rastro, hueco));
    hueco.remove();
    hueco = null;
    for(const [el] of rotulos){ el.removeAttribute('title'); el.removeAttribute('aria-label'); }
    if(volver) volver.removeAttribute('title');
    document.body.classList.remove('lec-cabecera');
  }

  const mq = window.matchMedia(MQ);
  const ajustar = () => {
    if(mq.matches === !!hueco) return;
    mq.matches ? poner() : quitar();
  };
  ajustar();
  if(mq.addEventListener) mq.addEventListener('change', ajustar);
  /* respaldo: algunos entornos embebidos no disparan el change de matchMedia */
  window.addEventListener('resize', ajustar);

  function destroy(){
    if(mq.removeEventListener) mq.removeEventListener('change', ajustar);
    window.removeEventListener('resize', ajustar);
    if(hueco) quitar();
  }
  return { destroy };
}
