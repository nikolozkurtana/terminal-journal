// Gemini, called straight from this browser with the trader's own key. The key sits in localStorage on its own,
// never in cfg, so it never lands in a backup file, and it goes only to Google, in a header.
const API = 'https://generativelanguage.googleapis.com/v1beta', K = 'gemini-key', M = 'gemini-model';
export const aiKey = () => localStorage.getItem(K) || '';
export function setAiKey(k) {
  if (k) return localStorage.setItem(K, k.trim());
  localStorage.removeItem(K); localStorage.removeItem(M);
}

class AiError extends Error { constructor(msg, code) { super(msg); this.code = code; } }
async function call(path, body) {
  let r;
  try {
    r = await fetch(`${API}/${path}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { 'x-goog-api-key': aiKey(), ...(body ? { 'Content-Type': 'application/json' } : {}) } });
  } catch { throw new AiError('Couldn’t reach Google. Check your connection and try again.', 'net'); }
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  const s = r.status, m = String(j.error?.message || '');
  throw new AiError(s === 401 || s === 403 || /api.?key/i.test(m) ? 'Google refused this key. Check it in AI Studio, then remove it here and paste it again.'
    : s === 429 ? 'Your free Gemini limit is used up for now. Try again in a minute.'
      : s === 404 ? 'That Gemini model isn’t open to your key.'
        : s >= 500 ? 'Gemini is busy right now. Try again in a minute.' : 'Gemini said: ' + m.slice(0, 200), s);
}

// Model names change every few months, so ask which ones this key can use: the newest stable Flash first
// ("gemini-3.6-flash"), then previews and the "-latest" alias.
async function models() {
  const j = await call('models?pageSize=1000');
  const ver = n => +(n.match(/^gemini-(\d+(?:\.\d+)?)/)?.[1] || 0), stable = n => /^gemini-[\d.]+-flash$/.test(n);
  return (j.models || []).filter(x => x.supportedGenerationMethods?.includes('generateContent')).map(x => x.name.replace(/^models\//, ''))
    .filter(n => /^gemini-.*flash/.test(n) && !/lite|image|tts|audio|live|embed/.test(n))
    .sort((a, b) => stable(b) - stable(a) || ver(b) - ver(a));
}

// One JSON answer shaped by `schema`. A model that's missing or out of free quota hands over to the next one.
export async function askJSON(system, text, schema) {
  const list = await models(), last = localStorage.getItem(M);
  if (!list.length) throw new AiError('No Gemini Flash model is open to this key.', 'model');
  let err;
  for (const model of [...new Set([last, ...list])].filter(n => list.includes(n)).slice(0, 3)) {
    try {
      const j = await call(`models/${model}:generateContent`, {
        systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema },
      });
      const out = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
      if (!out) throw new AiError(j.promptFeedback?.blockReason ? 'Gemini declined to answer this one.' : 'Gemini sent back an empty answer. Try again.', 'empty');
      let data;
      try { data = JSON.parse(out.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new AiError('Gemini’s answer came back cut off. Try again.', 'json'); }
      localStorage.setItem(M, model);
      return { data, model };
    } catch (e) {
      err = e;
      if (e.code !== 404 && e.code !== 429) break;
    }
  }
  throw err;
}
