// A small first line of defence against abusive text, checked before it is saved.
// It covers clear slurs, sexual solicitation and threats in English. It will miss
// things, so people can also report and block (see routes/safety.js).
// Only whole words match, so names like "Scunthorpe" or "Dickson" are fine.
const BLOCKED = [
  // Slurs
  'n[i1]gg(?:er|a)s?', 'k[i1]kes?', 'f[a4]gg?[o0]ts?', 'tr[a4]nn(?:y|ies)', 'ch[i1]nks?', 'k[a4]ff[i1]rs?',
  // Sexual abuse and solicitation
  'c[u\\*]nts?', 'wh[o0]res?', 'sluts?', 'blow ?jobs?', 'send (?:me )?nudes?', 'child ?porn', 'porn(?:o|hub)?',
  'rape (?:you|her|him|them)', '(?:have|want) sex with (?:me|you)',
  // Strong insults aimed at someone
  'f[u\\*]ck(?:ing)? (?:you|off|u)', 'motherf[u\\*]ckers?', 'bitch(?:es)?',
  // Threats
  '(?:kill|murder|shoot|stab) (?:you|u|her|him|them|your (?:family|kids|wife|husband))', 'kill yourself', 'kys',
];
const PATTERN = new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${BLOCKED.join('|')})(?=$|[^\\p{L}\\p{N}])`, 'iu');

/** True when the text contains language that is not allowed on HandyMan. */
export function findObjectionable(text) {
  if (typeof text !== 'string') return false;
  return PATTERN.test(text.normalize('NFKC').replace(/\s+/g, ' '));
}
