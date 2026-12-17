/* El atajo del buscador, como se lee en el teclado de cada uno: «⌘ K» en un Mac y «Ctrl K» en
   los demás. Se calcula al pintar. El espacio no se parte, para que no salga en dos líneas. */
export function esMac(){
  const n = globalThis.navigator || {};
  return /mac|iphone|ipad|ipod/i.test((n.userAgentData && n.userAgentData.platform) || n.platform || '');
}
export const atajoBuscar = () => (esMac() ? '⌘' : 'Ctrl') + '\u00a0K';
