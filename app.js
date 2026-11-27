const $ = s => document.querySelector(s);
const api = async (u, o = {}) => {
  const r = await fetch(u, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...o });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong');
  return d;
};
const mk = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const LANGS = [['en','English'],['hi','हिन्दी'],['te','తెలుగు'],['ta','தமிழ்'],['kn','ಕನ್ನಡ'],['ml','മലയാളം'],['mr','मराठी'],['bn','বাংলা'],
  ['gu','ગુજરાતી'],['pa','ਪੰਜਾਬੀ'],['or','ଓଡ଼ିଆ'],['as','অসমীয়া'],['ur','اردو'],['ne','नेपाली'],['sa','संस्कृतम्'],['kok','कोंकणी'],
  ['mai','मैथिली'],['sd','سنڌي'],['ks','کٲشُر'],['doi','डोगरी'],['mni','ꯃꯩꯇꯩꯂꯣꯟ'],['sat','ᱥᱟᱱᱛᱟᱲᱤ'],['brx','बड़ो']];
const CODES = Object.fromEntries(LANGS.map(([c]) => [c, c + '-IN']));
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const voiceFor = c => (window.speechSynthesis ? speechSynthesis.getVoices() : []).find(v => v.lang.toLowerCase().startsWith(c));
if (window.speechSynthesis) speechSynthesis.getVoices();
const lang = () => ($('#lang') ? $('#lang').value : 'en');

// ----- Language chooser (shown on first visit; farmers/workers can tap or listen) -----
if ($('#lang')) {
  const sel = $('#lang');
  sel.replaceChildren(...LANGS.map(([c, n]) => { const o = mk('option', n); o.value = c; return o; }));
  sel.value = store.get('lang') || 'en';
  sel.addEventListener('change', () => store.set('lang', sel.value));
  const open = () => {
    const ov = mk('div', '', 'ov'), box = mk('div', '', 'ovbox'), grid = mk('div', '', 'lg');
    box.append(mk('h2', 'Choose your language · भाषा चुनिए · భాష ఎంచుకోండి · மொழியைத் தேர்ந்தெடுங்கள்'));
    const hear = mk('button', '🔊 Listen to the language names', 'btn ghost');
    hear.addEventListener('click', () => {
      if (!window.speechSynthesis) return;
      speechSynthesis.cancel();
      LANGS.forEach(([c, n]) => { const v = voiceFor(c); if (!v) return; const u = new SpeechSynthesisUtterance(n); u.voice = v; u.lang = v.lang; speechSynthesis.speak(u); });
    });
    LANGS.forEach(([c, n]) => {
      const b = mk('button', n, 'btn ghost');
      b.addEventListener('click', () => { sel.value = c; store.set('lang', c); speechSynthesis && speechSynthesis.cancel(); ov.remove(); });
      grid.append(b);
    });
    box.append(hear, grid); ov.append(box); document.body.append(ov);
  };
  if (!store.get('lang')) open();
}

// ----- Eligibility checker -----
if ($('#form')) $('#form').addEventListener('submit', async e => {
  e.preventDefault();
  const out = $('#result'); out.replaceChildren(mk('p', 'Checking…', 'muted'));
  try {
    const d = await api('/api/check', { method: 'POST', body: JSON.stringify({
      name: $('#name').value, age: +$('#age').value, income: +$('#income').value, lang: lang(),
      land: $('#land').value === '1', student: $('#student').value === '1',
      female: $('#female').value === '1', widow: $('#widow').value === '1' }) });
    out.replaceChildren();
    if (!d.schemes.length) return out.append(mk('p', 'No matching scheme right now. A volunteer can check other options.', 'muted'));
    d.schemes.forEach(s => {
      const c = mk('div', '', 'card'); c.append(mk('h3', '✅ ' + s.id), mk('p', 'Documents needed:'));
      const ul = document.createElement('ul'); s.docs.forEach(x => ul.append(mk('li', x))); c.append(ul);
      if (/^https:\/\//.test(s.url || '')) { const a = mk('a', 'Apply on the official portal ↗'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; c.append(a); }
      out.append(c);
    });
  } catch (err) { out.replaceChildren(mk('p', err.message, 'err')); }
});

// ----- AI voice assistant -----
if ($('#chat')) {
  const add = (t, c) => { $('#chat').append(mk('div', t, 'm ' + c)); $('#chat').scrollTop = 1e6; };
  const speak = t => { if (!window.speechSynthesis) return; const v = voiceFor(lang()); if (!v && speechSynthesis.getVoices().length) return; const u = new SpeechSynthesisUtterance(t); u.lang = CODES[lang()]; speechSynthesis.cancel(); speechSynthesis.speak(u); };
  add('Namaste! Ask me about pensions, scholarships or ration cards.', 'a');
  const send = async () => {
    const m = $('#msg').value.trim(); if (!m) return; $('#msg').value = ''; add(m, 'u');
    try { const d = await api('/api/chat', { method: 'POST', body: JSON.stringify({ message: m, lang: lang() }) }); add(d.reply, 'a'); speak(d.reply); }
    catch (err) { add(err.message, 'a'); }
  };
  $('#send').addEventListener('click', send);
  $('#msg').addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
  $('#mic').addEventListener('click', () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return add('Voice input needs Chrome or Edge. Please type instead.', 'a');
    const r = new SR(); r.lang = CODES[lang()];
    r.onresult = e => { $('#msg').value = e.results[0][0].transcript; send(); };
    r.start();
  });
}

// ----- Admin dashboard -----
if ($('#lf')) {
  const render = ({ total, list }) => {
    $('#login').classList.add('hide'); $('#dash').classList.remove('hide');
    const counts = {}; list.forEach(a => a.schemes.forEach(s => counts[s] = (counts[s] || 0) + 1));
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    $('#stats').replaceChildren(...[['Applications', total], ['Matched ≥1 scheme', list.filter(a => a.schemes.length).length], ['Top scheme', top ? top[0] : '-']]
      .map(([k, v]) => { const c = mk('div', '', 'card'); c.append(mk('p', k), mk('h3', String(v))); return c; }));
    $('#rows').replaceChildren(...list.map(a => {
      const tr = document.createElement('tr');
      [new Date(a.createdAt).toLocaleString(), a.name, a.age, '₹' + a.income, a.lang, a.schemes.join(', ') || '-'].forEach(v => tr.append(mk('td', String(v))));
      const td = document.createElement('td'), b = mk('button', 'Delete', 'btn ghost');
      b.addEventListener('click', async () => { if (confirm('Delete this record?')) { await api('/api/admin/applications/' + a._id, { method: 'DELETE' }); load(); } });
      td.append(b); tr.append(td); return tr;
    }));
  };
  const load = () => api('/api/admin/data').then(render).catch(() => {});
  $('#lf').addEventListener('submit', async e => {
    e.preventDefault(); $('#lerr').textContent = '';
    try { await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ email: $('#em').value, password: $('#pw').value }) }); $('#pw').value = ''; load(); }
    catch (err) { $('#lerr').textContent = err.message; }
  });
  $('#out').addEventListener('click', async () => { await api('/api/admin/logout', { method: 'POST' }); location.reload(); });
  load();
}
