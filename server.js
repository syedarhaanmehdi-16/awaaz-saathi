require('dotenv').config();
const express = require('express'), helmet = require('helmet'), rateLimit = require('express-rate-limit'),
  mongoose = require('mongoose'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken'),
  cookieParser = require('cookie-parser'), mongoSanitize = require('express-mongo-sanitize'), path = require('path');

const { MONGODB_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, GEMINI_API_KEY } = process.env;
const PROD = process.env.NODE_ENV === 'production';
const DEMO = !MONGODB_URI;   // no keys at all: the app still starts, using in-memory storage
if (!DEMO && (!JWT_SECRET || JWT_SECRET.length < 32)) { console.error('Set a JWT_SECRET (32+ chars) in .env'); process.exit(1); }
const SECRET = JWT_SECRET && JWT_SECRET.length >= 32 ? JWT_SECRET : require('crypto').randomBytes(32).toString('hex');
if (DEMO) console.log('DEMO MODE: no MONGODB_URI found, so data is kept in memory and resets on restart.');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
if (PROD) app.use((q, s, n) => q.secure ? n() : s.redirect(301, 'https://' + q.headers.host + q.url)); // force HTTPS
app.use(helmet({
  contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'"],
    imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"], ...(PROD ? {} : { upgradeInsecureRequests: null }) } },
  hsts: { maxAge: 31536000, includeSubDomains: true }
}));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());
app.use(mongoSanitize());                                   // blocks NoSQL injection
app.use('/api', rateLimit({ windowMs: 60000, limit: 60, standardHeaders: true, legacyHeaders: false }));

// ---------- Database models ----------
const memStore = () => { const rows = []; let n = 0; return {   // tiny in-memory stand-in used in demo mode
  async create(d) { const r = { _id: String(++n), createdAt: new Date(), ...d }; rows.push(r); return r; },
  find() { const q = { sort: () => q, limit: () => q, lean: async () => [...rows].reverse().slice(0, 200) }; return q; },
  async countDocuments() { return rows.length; },
  async deleteOne({ _id }) { const i = rows.findIndex(r => r._id === _id); if (i > -1) rows.splice(i, 1); },
  async findOne({ email }) { return rows.find(r => r.email === email) || null; } }; };
const Admin = DEMO ? memStore() : mongoose.model('Admin', new mongoose.Schema({ email: { type: String, unique: true }, hash: String }));
const Application = DEMO ? memStore() : mongoose.model('Application', new mongoose.Schema({
  name: String, age: Number, income: Number, land: Boolean, student: Boolean, female: Boolean,
  widow: Boolean, lang: String, schemes: [String]
}, { timestamps: true }));

// ---------- Scheme rules (SIMPLIFIED DEMO RULES - replace with official ones) ----------
const SCHEMES = [
  { id: 'Old Age Pension', ok: p => p.age >= 60 && p.income <= 150000, docs: ['Age proof', 'Income certificate', 'Photo', 'Bank passbook'] },
  { id: 'Widow Pension', ok: p => p.female && p.widow && p.income <= 150000, docs: ["Husband's death certificate", 'Aadhaar', 'Income certificate', 'Bank passbook'] },
  { id: 'Farmer Income Support', ok: p => p.land, docs: ['Land records', 'Aadhaar', 'Bank passbook'] },
  { id: 'Student Scholarship', ok: p => p.student && p.income <= 250000, docs: ['Bonafide certificate', 'Income certificate', 'Marksheet', 'Bank passbook'] },
  { id: 'Food Security Ration Card', ok: p => p.income <= 120000, docs: ['Aadhaar of family', 'Address proof', 'Income certificate', 'Photos'] }
];
const URLS = { 'Old Age Pension': 'https://nsap.nic.in', 'Widow Pension': 'https://nsap.nic.in', 'Farmer Income Support': 'https://pmkisan.gov.in',
  'Student Scholarship': 'https://scholarships.gov.in', 'Food Security Ration Card': 'https://nfsa.gov.in' };
const LANG_NAMES = { en: 'English', hi: 'Hindi', te: 'Telugu', ta: 'Tamil', kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', gu: 'Gujarati',
  pa: 'Punjabi', or: 'Odia', as: 'Assamese', ur: 'Urdu', ne: 'Nepali', sa: 'Sanskrit', kok: 'Konkani', mai: 'Maithili', sd: 'Sindhi',
  ks: 'Kashmiri', doi: 'Dogri', mni: 'Manipuri', sat: 'Santali', brx: 'Bodo' };
const h = fn => (q, s) => fn(q, s).catch(() => s.status(500).json({ error: 'Server error' }));
const num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;

// ---------- Public: eligibility check ----------
app.post('/api/check', h(async (req, res) => {
  const b = req.body || {};
  if (typeof b.name !== 'string' || b.name.trim().length < 2 || b.name.length > 60 || !num(b.age, 1, 120) ||
    !num(b.income, 0, 1e8) || ![b.land, b.student, b.female, b.widow].every(v => typeof v === 'boolean'))
    return res.status(400).json({ error: 'Please check your details.' });
  const p = { name: b.name.trim(), age: Math.floor(b.age), income: Math.floor(b.income), land: b.land, student: b.student,
    female: b.female, widow: b.female && b.widow, lang: LANG_NAMES[b.lang] ? b.lang : 'en' };
  const matches = SCHEMES.filter(s => s.ok(p));
  await Application.create({ ...p, schemes: matches.map(s => s.id) });
  res.json({ schemes: matches.map(({ id, docs }) => ({ id, docs, url: URLS[id] })) });
}));

// ---------- Public: AI assistant (Gemini free tier) ----------
const SYSTEM = `You are Awaaz Saathi, a warm, patient assistant helping Indian citizens understand government benefits
(pensions, scholarships, ration cards, farmer support). Use simple everyday words, max 3 short sentences, respectful tone.
Never guess eligibility rules or promise approval; advise visiting the nearest Mee Seva / CSC / Gram Panchayat office to confirm.
Never ask for Aadhaar, bank or OTP details. If unsure, say so and suggest a human volunteer.`;
app.post('/api/chat', rateLimit({ windowMs: 60000, limit: 10 }), h(async (req, res) => {
  const { message, lang } = req.body || {};
  if (typeof message !== 'string' || !message.trim() || message.length > 500) return res.status(400).json({ error: 'Invalid message' });
  if (!GEMINI_API_KEY) return res.json({ reply: 'The AI assistant is not switched on yet. Please use the eligibility checker.' });
  const L = LANG_NAMES[lang] || 'English';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-2.0-flash'}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM + ' Reply in ' + L + '.' }] },
      contents: [{ role: 'user', parts: [{ text: message.trim() }] }], generationConfig: { maxOutputTokens: 250 } })
  });
  const d = await r.json();
  res.json({ reply: d?.candidates?.[0]?.content?.parts?.[0]?.text || 'Sorry, I could not answer. Please try again.' });
}));

// ---------- Admin: secure login (bcrypt + httpOnly JWT cookie + brute-force limit) ----------
const DUMMY = bcrypt.hashSync('dummy-password', 12);
const cookieOpts = { httpOnly: true, secure: PROD, sameSite: 'strict', maxAge: 2 * 3600 * 1000 };
app.post('/api/admin/login', rateLimit({ windowMs: 15 * 60000, limit: 5, message: { error: 'Too many attempts. Try again in 15 minutes.' } }),
  h(async (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'Invalid' });
    const a = await Admin.findOne({ email: email.toLowerCase().trim() });
    const ok = await bcrypt.compare(password, a ? a.hash : DUMMY);   // same timing either way
    if (!a || !ok) return res.status(401).json({ error: 'Wrong email or password' });
    res.cookie('tok', jwt.sign({ id: a._id }, SECRET, { expiresIn: '2h', algorithm: 'HS256' }), cookieOpts).json({ ok: true });
  }));
const auth = (q, s, n) => { try { jwt.verify(q.cookies.tok, SECRET, { algorithms: ['HS256'] }); n(); } catch { s.status(401).json({ error: 'Login required' }); } };
app.post('/api/admin/logout', (q, s) => s.clearCookie('tok').json({ ok: true }));
app.get('/api/admin/data', auth, h(async (q, s) => {
  s.json({ total: await Application.countDocuments(), list: await Application.find().sort({ createdAt: -1 }).limit(200).lean() });
}));
app.delete('/api/admin/applications/:id', auth, h(async (q, s) => {
  if (!DEMO && !mongoose.isValidObjectId(q.params.id)) return s.status(400).json({ error: 'Bad id' });
  await Application.deleteOne({ _id: q.params.id }); s.json({ ok: true });
}));

// ---------- Pages ----------
app.use(express.static(path.join(__dirname, 'public'), { etag: false, setHeaders: r => r.setHeader('Cache-Control', 'no-store') }));
app.get('/admin', (q, s) => s.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.use((err, q, s, n) => s.status(400).json({ error: 'Bad request' }));
app.use((q, s) => s.status(404).send('Not found'));

(DEMO ? Promise.resolve() : mongoose.connect(MONGODB_URI)).then(async () => {
  if (!(await Admin.countDocuments())) {
    let email = ADMIN_EMAIL, pass = ADMIN_PASSWORD;
    if (!email || !pass || pass.length < 12) {
      if (!DEMO) { console.error('Set ADMIN_EMAIL and a 12+ char ADMIN_PASSWORD in .env'); process.exit(1); }
      email = 'admin@demo.local'; pass = require('crypto').randomBytes(9).toString('base64url');
      console.log('DEMO ADMIN LOGIN (changes every start)  email: ' + email + '   password: ' + pass);
    }
    await Admin.create({ email: email.toLowerCase().trim(), hash: await bcrypt.hash(pass, 12) });
    console.log('Admin account created. You can now remove ADMIN_PASSWORD from .env');
  }
  app.listen(process.env.PORT || 3000, () => console.log('Awaaz Saathi running on port ' + (process.env.PORT || 3000)));
}).catch(e => { console.error('Database error:', e.message); process.exit(1); });
