'use strict';

// Operate only on a command's opening words. Preserve the rest verbatim,
// including any counts, alternatives, exceptions and formatting instructions.
function english(line) {
  if (!line || /[\r\n`<>]/.test(line)) return line;
  const body = line.replace(/^please +/i, '');
  const rules = [
    [/^(?:give me|provide(?: me with)?|write|create|generate) a list of /i, 'List '],
    [/^(?:give me|provide(?: me with)?|write|create|generate) a (?:bulleted|bullet point|bullet) list of /i, 'List in bullets: '],
    [/^(?:give me|provide(?: me with)?|write|create|generate) a numbered list of /i, 'Numbered list of '],
    [/^(?:give me|provide(?: me with)?|write) a (?:short|brief) summary of /i, 'Briefly summarize '],
    [/^(?:give me|provide(?: me with)?|write) a concise summary of /i, 'Concisely summarize '],
    [/^(?:give me|provide(?: me with)?|write) a summary of /i, 'Summarize '],
    [/^(classify|categorize|label|sort) each of the following (?=as |by |into |according to )/i, '$1 each '],
    [/^(classify|categorize|label|sort) each of the following /i, '$1 each of these '],
    [/^(classify|categorize|label|sort) the following (?=as |by |into |according to )/i, '$1 these '],
    [/^(extract|identify|list|name) all of the /i, '$1 all the '],
    [/^(?:tell me |identify )?which of the following /i, 'Which of these '],
    [/^(?:tell me |identify )which of these /i, 'Which of these '],
    [/^tell me whether (these|those|they) are /i, 'Are $1 '],
    [/^tell me whether (this|that|it|each) is /i, 'Is $1 '],
    [/^tell me whether /i, 'Say whether '],
    [/^from the (passage|text|paragraph|article) provided, /i, 'From the $1, '],
    [/^based on the following (passage|text|paragraph|article), /i, 'From this $1, '],
    [/^(?:given|based on) this (passage|text|paragraph|article) about /i, 'Using this $1 on '],
    [/^given (a|the|this) reference text about /i, 'Using $1 source on '],
    [/^what (?:is|are) the (differences?) between /i, '$1 between '],
    [/^what (?:is|are) the (names?|meaning|definition|purpose|origin|origins|capital|population|plot|history|value|size|height|length|benefits|advantages|disadvantages|pros and cons|types|kinds|significance) of /i, '$1 of '],
    [/^what (?:is|are) the (best|easiest|fastest|cheapest|safest|most effective) (ways?|methods?) to /i, '$1 $2 to '],
    [/^what are some (ways to|examples of|reasons for|benefits of|types of|kinds of) /i, body.includes('?') ? 'Some $1 ' : 'Give some $1 '],
    [/^when is the best time to /i, 'Best time to ']
  ];
  for (const [pattern, replacement] of rules) {
    const match = pattern.exec(body);
    if (!match || match[0].length === body.length) continue;
    const result = body.replace(pattern, replacement);
    if (result.length < line.length) return result[0].toUpperCase() + result.slice(1);
  }
  return line;
}

if (typeof module !== 'undefined') module.exports = english;
