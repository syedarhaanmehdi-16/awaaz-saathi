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

let onSchemes = null;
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
    if (!d.schemes.length) { out.append(mk('p', 'No matching scheme right now. A volunteer can check other options.', 'muted')); if (onSchemes) { const f = onSchemes; onSchemes = null; f(d.schemes); } return; }
    d.schemes.forEach(s => {
      const c = mk('div', '', 'card'); c.append(mk('h3', '✅ ' + s.id), mk('p', 'Documents needed:'));
      const ul = document.createElement('ul'); s.docs.forEach(x => ul.append(mk('li', x))); c.append(ul);
      if (/^https:\/\//.test(s.url || '')) { const a = mk('a', 'Apply on the official portal ↗'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; c.append(a); }
      out.append(c);
    });
    if (onSchemes) { const f = onSchemes; onSchemes = null; f(d.schemes); }
  } catch (err) { out.replaceChildren(mk('p', err.message, 'err')); }
});

// ----- Talk to fill: the app asks each question aloud, listens, reads back, then fills the form -----
if ($('#form')) {
  const SRC = window.SpeechRecognition || window.webkitSpeechRecognition;
  const talk = mk('button', '🎤 Talk to fill the form', 'btn'); talk.type = 'button';
  const box = mk('p', 'Voice assistant v3 ready. Tap the button, allow the microphone, and answer by voice.', 'card');
  $('#form').before(talk, box);
  const show = t => { box.textContent = t; };
  const Q = {
    en: { name: 'What is your name?', age: 'How old are you?', income: 'What is your family yearly income in rupees?',
      land: 'Do you own farm land? Say yes or no.', student: 'Are you a student? Say yes or no.', female: 'Are you a woman? Say yes or no.',
      widow: 'Are you a widow? Say yes or no.', again: 'Sorry, I did not understand. Please say it again.', back: 'You said:',
      ok: 'Is this correct? Say yes or no.', redo: 'Okay, let us start again.', done: 'Thank you. Checking your schemes now.', fail: 'I could not understand. Please type your answers.' },
    hi: { name: 'आपका नाम क्या है?', age: 'आपकी उम्र कितनी है?', income: 'आपके परिवार की सालाना आमदनी कितने रुपये है?',
      land: 'क्या आपके पास खेती की ज़मीन है? हाँ या नहीं बोलिए।', student: 'क्या आप विद्यार्थी हैं? हाँ या नहीं बोलिए।', female: 'क्या आप महिला हैं? हाँ या नहीं बोलिए।',
      widow: 'क्या आप विधवा हैं? हाँ या नहीं बोलिए।', again: 'माफ़ कीजिए, समझ नहीं आया। कृपया दोबारा बोलिए।', back: 'आपने कहा:',
      ok: 'क्या यह सही है? हाँ या नहीं बोलिए।', redo: 'ठीक है, फिर से शुरू करते हैं।', done: 'धन्यवाद। अब आपकी योजनाएँ देखते हैं।', fail: 'समझ नहीं पाया। कृपया लिखकर बताइए।' },
    te: { name: 'మీ పేరు ఏమిటి?', age: 'మీ వయసు ఎంత?', income: 'మీ కుటుంబ వార్షిక ఆదాయం ఎన్ని రూపాయలు?',
      land: 'మీకు వ్యవసాయ భూమి ఉందా? అవును లేదా కాదు అని చెప్పండి.', student: 'మీరు విద్యార్థా? అవును లేదా కాదు అని చెప్పండి.', female: 'మీరు మహిళా? అవును లేదా కాదు అని చెప్పండి.',
      widow: 'మీరు వితంతువా? అవును లేదా కాదు అని చెప్పండి.', again: 'క్షమించండి, అర్థం కాలేదు. దయచేసి మళ్ళీ చెప్పండి.', back: 'మీరు చెప్పింది:',
      ok: 'ఇది సరైనదేనా? అవును లేదా కాదు అని చెప్పండి.', redo: 'సరే, మళ్ళీ మొదలుపెడదాం.', done: 'ధన్యవాదాలు. ఇప్పుడు మీ పథకాలు చూద్దాం.', fail: 'అర్థం కాలేదు. దయచేసి టైప్ చేయండి.' }
  };
  const YES = ['yes', 'yeah', 'yep', 'haan', 'han', 'ha', 'avunu', 'avnu', 'ok', 'okay', 'हाँ', 'हां', 'जी', 'అవును', 'ఔను'];
  const NO = ['no', 'nahi', 'nahin', 'ledu', 'kaadu', 'kadu', 'नहीं', 'नही', 'లేదు', 'కాదు'];
  const words = t => t.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const yn = t => { const w = words(t); if (w.some(x => NO.includes(x))) return false; if (w.some(x => YES.includes(x))) return true; return null; };
  const numOf = t => {
    const l = t.toLowerCase().replace(/,/g, ''), m = l.match(/\d+(\.\d+)?/); if (!m) return null;
    let v = +m[0];
    if (/lakh|lac|लाख|లక్ష/.test(l)) v *= 100000; else if (/thousand|hazar|hazaar|हज़ार|हजार|వేల|వెయ్యి/.test(l)) v *= 1000;
    return Math.round(v);
  };
  const beep = () => { try { const c = new AudioContext(), o = c.createOscillator(); o.connect(c.destination); o.frequency.value = 880; o.start(); setTimeout(() => { o.stop(); c.close(); }, 160); } catch {} };
  const speakOne = (t, lg, v) => new Promise(res => {
    const u = new SpeechSynthesisUtterance(t); u.lang = v ? v.lang : CODES[lg]; if (v) u.voice = v;
    let done = false; const fin = () => { if (!done) { done = true; res(); } };
    u.onend = fin; u.onerror = fin; setTimeout(fin, 4000 + t.length * 120);
    speechSynthesis.speak(u);
  });
  const say = async (t, lg) => {
    if (!window.speechSynthesis) return;
    const v = voiceFor(lg);
    if (!v && speechSynthesis.getVoices().length) return;   // no voice for this language on this device: text stays on screen
    speechSynthesis.cancel(); await new Promise(r => setTimeout(r, 120));
    for (const part of t.match(/[^.!?।]+[.!?।]?/g) || [t]) { if (part.trim()) await speakOne(part.trim(), lg, v); }
  };
  const hear = lg => new Promise(res => {
    if (window.speechSynthesis && speechSynthesis.getVoices().length && !voiceFor(lg)) beep();
    const r = new SRC(); r.lang = CODES[lg]; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = e => res(e.results[0][0].transcript); r.onerror = () => res(null); r.onend = () => res(null); r.start();
  });
  const steps = [
    ['name', t => (t.trim().length > 1 ? t.trim() : null)],
    ['age', t => { const n = numOf(t); return n >= 1 && n <= 120 ? n : null; }],
    ['income', t => { const n = numOf(t); return n !== null && n <= 1e8 ? n : null; }],
    ['land', yn], ['student', yn], ['female', yn], ['widow', yn]
  ];
  const R = {
    en: { found: 'I found {n} schemes for you.', num: 'Number', none: 'Sorry, I could not find a matching scheme right now.',
      askdocs: 'Do you want to hear the documents needed? Say yes or no.', which: 'Say the number of the scheme, or say all.',
      docsfor: 'Documents for {name}:', more: 'Do you want documents for another scheme? Say yes or no.',
      bye: 'Thank you. Take these documents to your nearest Mee Seva or CSC office. The official portal link is on your screen.' },
    hi: { found: 'मुझे आपके लिए {n} योजनाएँ मिलीं।', num: 'नंबर', none: 'माफ़ कीजिए, अभी कोई योजना नहीं मिली।',
      askdocs: 'क्या आप ज़रूरी दस्तावेज़ सुनना चाहते हैं? हाँ या नहीं बोलिए।', which: 'योजना का नंबर बोलिए, या सब बोलिए।',
      docsfor: '{name} के लिए दस्तावेज़:', more: 'क्या किसी और योजना के दस्तावेज़ सुनना चाहते हैं? हाँ या नहीं बोलिए।',
      bye: 'धन्यवाद। ये दस्तावेज़ लेकर अपने नज़दीकी मी सेवा या सीएससी केंद्र जाइए। सरकारी पोर्टल का लिंक आपकी स्क्रीन पर है।' },
    te: { found: 'మీకు {n} పథకాలు దొరికాయి.', num: 'నంబర్', none: 'క్షమించండి, ప్రస్తుతం సరిపోయే పథకం దొరకలేదు.',
      askdocs: 'అవసరమైన పత్రాలు వినాలనుకుంటున్నారా? అవును లేదా కాదు అని చెప్పండి.', which: 'పథకం నంబర్ చెప్పండి, లేదా అన్నీ అని చెప్పండి.',
      docsfor: '{name} కోసం పత్రాలు:', more: 'మరొక పథకం పత్రాలు వినాలనుకుంటున్నారా? అవును లేదా కాదు అని చెప్పండి.',
      bye: 'ధన్యవాదాలు. ఈ పత్రాలతో మీ దగ్గరి మీ సేవ లేదా సీఎస్‌సీ కేంద్రానికి వెళ్ళండి. అధికారిక పోర్టల్ లింక్ మీ స్క్రీన్‌పై ఉంది.' }
  };
  const NAMES = {
    'Old Age Pension': { hi: 'वृद्धावस्था पेंशन', te: 'వృద్ధాప్య పింఛన్' }, 'Widow Pension': { hi: 'विधवा पेंशन', te: 'వితంతు పింఛన్' },
    'Farmer Income Support': { hi: 'किसान आय सहायता', te: 'రైతు ఆదాయ సహాయం' }, 'Student Scholarship': { hi: 'विद्यार्थी छात्रवृत्ति', te: 'విద్యార్థి స్కాలర్‌షిప్' },
    'Food Security Ration Card': { hi: 'खाद्य सुरक्षा राशन कार्ड', te: 'ఆహార భద్రత రేషన్ కార్డు' }
  };
  const DOCS = {
    'Old Age Pension': { hi: 'उम्र का प्रमाण, आय प्रमाण पत्र, फोटो, और बैंक पासबुक', te: 'వయసు రుజువు, ఆదాయ ధృవపత్రం, ఫోటో, మరియు బ్యాంక్ పాస్‌బుక్' },
    'Widow Pension': { hi: 'पति का मृत्यु प्रमाण पत्र, आधार कार्ड, आय प्रमाण पत्र, और बैंक पासबुक', te: 'భర్త మరణ ధృవపత్రం, ఆధార్ కార్డు, ఆదాయ ధృవపత్రం, మరియు బ్యాంక్ పాస్‌బుక్' },
    'Farmer Income Support': { hi: 'ज़मीन के रिकॉर्ड, आधार कार्ड, और बैंक पासबुक', te: 'భూమి రికార్డులు, ఆధార్ కార్డు, మరియు బ్యాంక్ పాస్‌బుక్' },
    'Student Scholarship': { hi: 'बोनाफाइड सर्टिफिकेट, आय प्रमाण पत्र, मार्कशीट, और बैंक पासबुक', te: 'బోనఫైడ్ సర్టిఫికెట్, ఆదాయ ధృవపత్రం, మార్క్‌షీట్, మరియు బ్యాంక్ పాస్‌బుక్' },
    'Food Security Ration Card': { hi: 'परिवार के सभी सदस्यों का आधार, पते का प्रमाण, आय प्रमाण पत्र, और फोटो', te: 'కుటుంబ సభ్యులందరి ఆధార్, చిరునామా రుజువు, ఆదాయ ధృవపత్రం, మరియు ఫోటోలు' }
  };
  const NUMW = { 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'ek': 1, 'do': 2, 'teen': 3, 'char': 4, 'chaar': 4, 'paanch': 5, 'panch': 5,
    'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'ఒకటి': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5 };
  const ALL = ['all', 'sab', 'sabhi', 'सब', 'सभी', 'అన్నీ', 'అన్ని'];
  const pickNum = t => { for (const x of words(t)) { if (Object.hasOwn(NUMW, x)) return NUMW[x]; if (/^\d+$/.test(x)) return +x; } return null; };
  const nameOf = (s, lg) => (NAMES[s.id] && NAMES[s.id][lg]) || s.id;
  const docsText = (s, lg) => (DOCS[s.id] && DOCS[s.id][lg]) || s.docs.join(', ');
  const afterResults = async (schemes, lg) => {
    const r = R[lg] || R.en;
    if (!schemes.length) { show(r.none); await say(r.none, lg); return; }
    let t = r.found.replace('{n}', schemes.length);
    schemes.forEach((s, i) => { t += ' ' + r.num + ' ' + (i + 1) + ': ' + nameOf(s, lg) + '.'; });
    show(t); await say(t, lg);
    show(r.askdocs); await say(r.askdocs, lg);
    let heard = await hear(lg);
    while (heard && yn(heard) === true) {
      let idx = schemes.length === 1 ? [0] : null;
      for (let i = 0; i < 2 && !idx; i++) {
        show(r.which); await say(r.which, lg);
        const h = await hear(lg); if (!h) continue;
        if (words(h).some(x => ALL.includes(x))) idx = schemes.map((_, j) => j);
        else { const n = pickNum(h); if (n && n <= schemes.length) idx = [n - 1]; }
      }
      if (!idx) break;
      for (const j of idx) { const d = r.docsfor.replace('{name}', nameOf(schemes[j], lg)) + ' ' + docsText(schemes[j], lg) + '.'; show(d); await say(d, lg); }
      show(r.more); await say(r.more, lg); heard = await hear(lg);
    }
    show(r.bye); await say(r.bye, lg);
  };
  let busy = false;
  const run = async () => {
    if (!SRC) return show('Voice input needs Chrome or Edge. Please type instead.');
    const lg = lang(), q = Q[lg] || Q.en, got = {};
    for (const [k, parse] of steps) {
      if (k === 'widow' && !got.female) { got.widow = false; continue; }
      let val = null;
      for (let i = 0; i < 2 && val === null; i++) {
        show('🔊 ' + q[k]); await say(q[k], lg);
        show('🎤 Listening…'); const heard = await hear(lg);
        if (heard) { show('Heard: ' + heard); val = parse(heard); }
        if (val === null && i === 0) { show(q.again); await say(q.again, lg); }
      }
      if (val === null) { show(q.fail); await say(q.fail, lg); return; }
      got[k] = val;
    }
    const summary = q.back + ' ' + got.name + ', ' + got.age + ', ₹' + got.income;
    show(summary); await say(summary, lg); show(q.ok); await say(q.ok, lg);
    const heard = await hear(lg);
    if (!heard || yn(heard) !== true) { show(q.redo); await say(q.redo, lg); return run(); }
    $('#name').value = got.name; $('#age').value = got.age; $('#income').value = got.income;
    ['land', 'student', 'female', 'widow'].forEach(k => { $('#' + k).value = got[k] ? '1' : '0'; });
    show(q.done); await say(q.done, lg);
    const waiting = new Promise(res => { onSchemes = res; });
    $('#form').requestSubmit();
    const list = await Promise.race([waiting, new Promise(r => setTimeout(() => r(null), 15000))]);
    onSchemes = null;
    if (list) await afterResults(list, lg); else show('Could not load your schemes. Please press Find my schemes.');
  };
  talk.addEventListener('click', async () => { if (busy) return; busy = true; try { await run(); } catch (e) { show('Error: ' + e.message); } finally { busy = false; } });
}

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
