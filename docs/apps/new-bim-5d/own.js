/* New BIM 5D · the user's own AI model for the assistant.
   Claude, OpenAI, OpenRouter, or a model running on the user's computer (Ollama, LM Studio). The browser calls the
   provider directly: the address, model name and key are kept in this browser only, never sent to us. The model gets
   the same functions as Plumb (tools.json) and the assistant carries out the calls it returns. */

const KEY = '5d:own';

// url: where requests go; model: a default the user can change; key: the provider needs an API key
export const PROVIDERS = {
  anthropic: { label: 'Claude (Anthropic)', url: 'https://api.anthropic.com/v1/messages', model: 'claude-haiku-5-5', key: true },
  openai: { label: 'OpenAI', url: 'https://api.openai.com/v1/chat/completions', model: '', key: true },
  openrouter: { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1/chat/completions', model: '', key: true },
  ollama: { label: 'Ollama', url: 'http://localhost:11434/v1/chat/completions', model: '', key: false, local: true },
  lmstudio: { label: 'LM Studio', url: 'http://localhost:1234/v1/chat/completions', model: '', key: false, local: true },
};

export function get() {
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); return c && PROVIDERS[c.provider] && c.model ? c : null; } catch (e) { return null; }
}
export function save(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* private mode */ } }
export function forget() { try { localStorage.removeItem(KEY); } catch (e) { /* */ } }
export const name = (c) => (c ? c.model : '');

const SYSTEM = 'You are the assistant of New BIM 5D, a construction app (3D model, 4D schedule, 5D budget) that runs in the user\'s browser. ' +
  'Do what the user asks by calling the functions; call several when the request has several steps. Pass the names of elements, ' +
  'activities, items and levels as the user wrote them. If no function fits, answer in one or two short sentences, in the user\'s language.';

const errText = async (r) => {
  let m = ''; try { const j = await r.json(); m = (j.error && (j.error.message || j.error)) || j.message || ''; } catch (e) { /* */ }
  return `${r.status}${m ? ': ' + m : ''}`;
};

/* -> { calls: [{name, args}], text } ; throws with a readable message when the provider refuses or cannot be reached */
export async function ask(c, text, tools) {
  const p = PROVIDERS[c.provider], url = c.url || p.url;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60000);
  try {
    let r;
    if (c.provider === 'anthropic') {
      r = await fetch(url, {
        method: 'POST', signal: ctl.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': c.key || '', 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: c.model, max_tokens: 1024, system: SYSTEM, messages: [{ role: 'user', content: text }],
          tools: tools.map((t) => ({ name: t.function.name, description: t.function.description, input_schema: t.function.parameters })) }),
      });
      if (!r.ok) throw new Error(await errText(r));
      const j = await r.json();
      return { calls: (j.content || []).filter((b) => b.type === 'tool_use').map((b) => ({ name: b.name, args: b.input || {} })),
        text: (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim() };
    }
    const headers = { 'content-type': 'application/json' };
    if (c.key) headers.authorization = 'Bearer ' + c.key;
    r = await fetch(url, {
      method: 'POST', signal: ctl.signal, headers,
      body: JSON.stringify({ model: c.model, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }], tools }),
    });
    if (!r.ok) throw new Error(await errText(r));
    const m = ((await r.json()).choices || [{}])[0].message || {};
    return {
      calls: (m.tool_calls || []).map((t) => { let a = t.function.arguments; try { a = typeof a === 'string' ? JSON.parse(a || '{}') : a || {}; } catch (e) { a = {}; } return { name: t.function.name, args: a }; }),
      text: String(m.content || '').trim(),
    };
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('no answer in 60 s');
    if (e instanceof TypeError) throw new Error(p.local ? `could not reach ${url}. Is ${p.label} running, and does it accept this site (CORS)?` : `could not reach ${url}`);
    throw e;
  } finally { clearTimeout(timer); }
}
