'use strict';

// Accept explicit task verbs only. A capability question or a negated
// request must never become an instruction to perform the opposite action.
function romance(line) {
  const mark = line.match(/^ {0,3}(?:(?:[-*+]|\d{1,9}[.)]) +(?:\[[ xX]\] +)?)?/)[0];
  const body = line.slice(mark.length);
  if (/[\r\n]/.test(line) || /^(?:puede[n]?|podría[n]?) +/iu.test(body)) return line;
  const fr = /^(?:s['’]il (?:te|vous) pla[iî]t,? +)?(?:(?:peux-tu|pourrais-tu|pouvez-vous|pourriez-vous|tu peux|vous pouvez|veuillez) +(?:s['’]il (?:te|vous) pla[iî]t +)?|merci (?:de +|d['’]))(analyser|ajouter|améliorer|calculer|classer|comparer|corriger|créer|décrire|développer|donner|écrire|énumérer|expliquer|extraire|faire|fournir|générer|identifier|lister|mettre|modifier|préparer|présenter|proposer|rédiger|reformuler|résumer|réécrire|tester|traduire|trier|vérifier) +/iu;
  const es = /^(?:por favor,? +)?¿?(?:puedes|puede|podrías|podría|podrían|pueden) +(?:por favor +)?(analizar|añadir|calcular|clasificar|comparar|comprobar|corregir|crear|dar|describir|desarrollar|enumerar|escribir|explicar|extraer|generar|hacer|identificar|listar|mejorar|modificar|ordenar|preparar|presentar|proponer|redactar|reescribir|resumir|revisar|traducir|verificar) +/iu;
  const match = body.match(fr) || body.match(es);
  if (!match) return line;
  const verb = match[1];
  const rest = body.slice(match[0].length);
  if (!rest || /^[\s?!.,:;]/.test(rest)) return line;
  // Only strip a single outer question mark. Preserve punctuation in
  // nested questions, code, URLs and multi-sentence requests.
  if (/[¿?]/.test(rest) && !/^[^¿?]*\?$/.test(rest)) return line;
  if (body.includes('¿') && !rest.endsWith('?')) return line;
  if (rest.endsWith('?') && /:\/\/|[.!] +/.test(rest)) return line;
  const tail = rest.endsWith('?') ? rest.slice(0, -1).trimEnd() : rest;
  return mark + verb[0].toUpperCase() + verb.slice(1) + ' ' + tail;
}

if (typeof module !== 'undefined' && module.exports) module.exports = romance;
