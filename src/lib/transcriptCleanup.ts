/** Free transcript clean-up: built-in rules everywhere, plus Chrome's on-device AI when available. */

const NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, twenty_five: 25, thirty: 30, forty: 40, fifty: 50,
  hundred: 100, seventy_five: 75, one_hundred: 100, one_fifty: 150, two_hundred: 200,
};
const numWord = Object.keys(NUM).filter(k => !k.includes('_')).join('|');

const TERMS: [RegExp, string][] = [
  [/\b(millimet(?:er|re)s?|mils?)\b/gi, 'mm'],
  [/\b(centimet(?:er|re)s?)\b/gi, 'cm'],
  [/\bsquare met(?:er|re)s?\b/gi, 'm²'],
  [/\bcubic met(?:er|re)s?\b/gi, 'm³'],
  [/\blineal met(?:er|re)s?\b/gi, 'lm'],
  [/(\d)\s*met(?:er|re)s?\b/gi, '$1m'],
  [/\bb\s?o\s?q\b|\bbill of quantities\b/gi, 'BOQ'],
  [/\bb\s?q\b/gi, 'BQ'],
  [/\bgst\b/gi, 'GST'],
  [/\bpvc\b/gi, 'PVC'],
  [/\bply wood\b/gi, 'plywood'],
  [/\bgyp rock\b/gi, 'Gyprock'],
  [/\bgal(?:vanised|vanized)? iron\b/gi, 'galvanised iron'],
];

export function tidyTranscript(raw: string): string {
  let t = ` ${raw.trim()} `;
  // filler words
  t = t.replace(/\b(um+|uh+|erm+|er|ah+|hmm+|you know|i mean|like,)\s/gi, ' ');
  // repeated words ("the the")
  t = t.replace(/\b(\w+)(\s+\1\b)+/gi, '$1');
  // "four by two" / "100 by 50" → 4×2 / 100×50
  const n = (w: string) => (/^\d+(\.\d+)?$/.test(w) ? w : String(NUM[w.toLowerCase()] ?? w));
  t = t.replace(new RegExp(`\\b(\\d+(?:\\.\\d+)?|${numWord})\\s+(?:by|x)\\s+(\\d+(?:\\.\\d+)?|${numWord})\\b`, 'gi'), (_, a, b) => `${n(a)}×${n(b)}`);
  // kina amounts: "250 kina" / "kina 250" → K250
  t = t.replace(/\b(\d[\d,]*(?:\.\d+)?)\s*kina\b/gi, 'K$1').replace(/\bkina\s*(\d[\d,]*(?:\.\d+)?)/gi, 'K$1');
  for (const [re, rep] of TERMS) t = t.replace(re, rep);
  t = t.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim();
  // "full stop" / "new line" spoken commands
  t = t.replace(/\s*\b(full stop|period)\b\s*/gi, '. ').replace(/\s*\bcomma\b\s*/gi, ', ').replace(/\s*\bnew line\b\s*/gi, '\n');
  // capitalise sentences, standalone i
  t = t.replace(/\bi\b/g, 'I').replace(/(^|[.!?]\s+|\n)([a-z])/g, (_, p, c) => p + c.toUpperCase());
  if (t && !/[.!?]$/.test(t)) t += '.';
  return t.trim();
}

/** Chrome built-in AI (Prompt API). Returns null when unavailable or on any error. */
async function aiCorrect(text: string): Promise<string | null> {
  const LM = (window as any).LanguageModel;
  if (!LM?.availability || !LM?.create) return null;
  try {
    const status = await LM.availability();
    if (status !== 'available') return null;
    const session = await LM.create({
      initialPrompts: [{ role: 'system', content: 'You fix dictated notes from a construction estimator in Papua New Guinea. Correct spelling, grammar and punctuation only. Keep the meaning, sizes (e.g. 100×50), units (mm, m, m²) and Kina amounts (K) exactly. Reply with the corrected note only.' }],
    });
    const out: string = await Promise.race([
      session.prompt(text),
      new Promise<string>((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000)),
    ]);
    session.destroy?.();
    const clean = (out || '').trim();
    return clean && clean.length < text.length * 2 + 40 ? clean : null;
  } catch {
    return null;
  }
}

export async function correctTranscript(raw: string): Promise<{ text: string; by: 'ai' | 'tidy' }> {
  const tidy = tidyTranscript(raw);
  const ai = await aiCorrect(tidy);
  return ai ? { text: ai, by: 'ai' } : { text: tidy, by: 'tidy' };
}
