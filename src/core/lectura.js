/* Vista de lectura: el interruptor «Tapar las respuestas» y su estado.
   Reutiliza el repaso que ya existe (body.repaso + .revealed en la tarjeta).
   Todo lo que lleva texto real vive FUERA de #temaContent. */
export function esLectura(tema){
  const c = tema && tema.engine && tema.engine.card;
  return !!(c && c.variante === 'lectura');
}

export function mountLectura(root, tema, { signal } = {}){
  const content = root.querySelector('#temaContent');
  const sw = root.querySelector('#lecSwitch');
  const navBtn = root.querySelector('#lecTaparBtn');
  const estado = root.querySelector('#lecEstado');
  const viejo = root.querySelector('#toggleRepaso');
  if(viejo) viejo.hidden = true;   // en lectura manda el interruptor
  const cards = () => [...content.querySelectorAll('.card--lectura')];
  const tapando = () => document.body.classList.contains('repaso');

  /* La tarjeta que se está leyendo: la primera que aún asoma bajo la barra. */
  function actual(){
    for(const c of cards()) if(c.getBoundingClientRect().bottom > 90) return c;
    return null;
  }
  function pintar(){
    const on = tapando();
    if(sw) sw.setAttribute('aria-checked', on ? 'true' : 'false');
    if(navBtn){ navBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); navBtn.classList.toggle('on', on); }
    if(!estado) return;
    if(!on){ estado.textContent = 'Ahora se lee todo seguido.'; return; }
    const todas = cards(), quedan = todas.filter(c => !c.classList.contains('revealed')).length;
    estado.textContent = quedan
      ? 'Quedan ' + quedan + ' de ' + todas.length + ' por destapar.'
      : 'Destapadas las ' + todas.length + '.';
  }
  /* Al tapar o destapar todo, la página cambia mucho de alto: se conserva el
     punto de lectura recolocando el scroll lo que se haya movido la tarjeta. */
  function setTapar(on){
    const ref = actual();
    const antes = ref ? ref.getBoundingClientRect().top : 0;
    document.body.classList.toggle('repaso', on);
    if(ref) window.scrollBy(0, ref.getBoundingClientRect().top - antes);
    pintar();
  }
  if(sw) sw.addEventListener('click', () => setTapar(!tapando()), { signal });
  if(navBtn) navBtn.addEventListener('click', () => setTapar(!tapando()), { signal });
  /* Tras cualquier clic (destapar, un salto a un ancla) se repinta el recuento.
     Con retardo: el clic que destapa lo atiende otro oyente. */
  root.addEventListener('click', () => setTimeout(pintar, 0), { signal });
  /* Saltos que destapan sin clic dentro de la vista (buscador, examen): los avisa revealAnchor. */
  document.addEventListener('lec:cambio', pintar, { signal });
  pintar();
  return { pintar, setTapar };
}
