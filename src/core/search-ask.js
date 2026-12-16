/* Buscador con lenguaje natural (mini-RAG). Genérico del SDK: no sabe de la
   asignatura, solo del índice de contenido y del cliente IA.

   Flujo:
   1. La pregunta natural del usuario se limpia (fuera palabras vacías y de
      pregunta) → quedan los TÉRMINOS CLAVE (p. ej. «AVL», «ABB», «árbol»,
      «binario»). Esto es puramente algorítmico: no interpreta gramática, solo se
      queda con las palabras de contenido.
   2. Con esos términos, el buscador RECUPERA los puntos más relevantes del
      temario (los detecta porque están en el índice).
   3. Se le pasan a la IA como CONTEXTO junto con la pregunta; la IA responde de
      forma concisa y CITA el/los punto(s) que la explican (por su número [n]).
      Esos puntos se convierten en botones «Ir a…» (deep-link al punto exacto).

   Sin clave IA (Groq), los pasos 1-2 funcionan igual: se muestran los puntos
   detectados; solo el paso 3 (respuesta redactada) queda deshabilitado. */
import { buscar, detalle, warmIndex } from './content-index.js';
import { isQuestion, keyTerms } from './search-words.js';
import { callGroq } from './ai.js';
import { config } from '../config.js';

/* Qué es una pregunta y qué palabras suyas dicen algo lo decide `search-words.js`, que es
   lo que usa también el buscador; aquí se reexporta para quien ya lo importaba de aquí. */
export { isQuestion, keyTerms };

/* recupera los puntos del temario relevantes para la pregunta. Una pregunta es menos
   estricta que un término: no hace falta que un punto tenga todas las palabras. */
export function retrieve(query, limit = 8){
  return buscar(query, { pregunta: true }).resultados.slice(0, limit).map(r => r.e);
}

/* pregunta a la IA con los puntos recuperados como contexto. Devuelve la
   respuesta redactada y los puntos citados (para los botones «Ir a…»). */
export async function askTemario(query){
  const terms = keyTerms(query);
  await new Promise(listo => warmIndex(listo));      // con el índice a medias faltarían puntos; así, además, no se congela la ventana
  const candidates = retrieve(query, 8);
  if(!candidates.length) return { answer: '', cited: [], candidates: [], terms };

  /* De cada punto, su principio y la frase que responde a lo preguntado, si está más abajo. */
  const ctx = candidates.map((e, i) => {
    const texto = e.text || '', frase = detalle(e, query, { pregunta: true }).fragmento.map(x => x[0]).join('').replace(/^… | …$/g, '');
    return `[${i + 1}] Tema ${e.temaNum}${e.num ? ' · ' + e.num : ''} · ${e.title} — ${texto.slice(0, 240)}${frase && !texto.slice(0, 240).includes(frase) ? ' … ' + frase : ''}`;
  }).join('\n');

  const subject = config().subject || config().title || 'este temario';
  const sys = config().searchAiSystemPrompt || (
    `Eres un asistente de estudio de "${subject}". Responde la pregunta del usuario de forma clara y concisa `
    + '(3-5 frases), en español, basándote SOLO en los puntos del temario que se te dan. No inventes: si la '
    + 'respuesta no está en ellos, dilo. Termina SIEMPRE con una línea «Puntos: [n]» citando el número (o números) '
    + 'del punto o puntos de la lista que mejor explican la respuesta.'
  );
  const user = `Puntos del temario disponibles:\n${ctx}\n\nPregunta: ${query}`;

  const res = await callGroq([{ role: 'system', content: sys }, { role: 'user', content: user }], { max_tokens: 380 });
  const data = await res.json();
  if(!res.ok) throw new Error((data.error && data.error.message) || ('Error ' + res.status + ' al llamar a la IA.'));
  const answer = (data.choices && data.choices[0] && data.choices[0].message.content || '').trim();

  /* puntos citados por la IA ([n]) → entradas del índice */
  const cited = [], seen = new Set();
  (answer.match(/\[(\d{1,2})\]/g) || []).forEach(m => {
    const n = parseInt(m.replace(/\D/g, ''), 10) - 1;
    if(candidates[n] && !seen.has(n)){ seen.add(n); cited.push(candidates[n]); }
  });
  return { answer, cited: cited.length ? cited : candidates.slice(0, 2), candidates, terms };
}
