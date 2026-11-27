// Awaaz Saathi setup wizard: creates your .env file automatically.
const readline = require('readline'), fs = require('fs'), crypto = require('crypto');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(r => rl.question(q, a => r(a.trim())));

(async () => {
  console.log('\n=== Awaaz Saathi Setup ===\n');
  let uri = '';
  while (!uri.startsWith('mongodb')) {
    uri = await ask('1) Paste your MongoDB connection string (starts with mongodb+srv://): ');
    if (!uri.startsWith('mongodb')) console.log('   That does not look right. It must start with mongodb+srv://');
  }
  if (!/mongodb\.net\/[^?]/.test(uri)) uri = uri.replace(/mongodb\.net\/?\??/, 'mongodb.net/awaaz?');
  const email = await ask('2) Choose your ADMIN email: ');
  let pass = '';
  while (pass.length < 12) {
    pass = await ask('3) Choose your ADMIN password (12+ characters): ');
    if (pass.length < 12) console.log('   Too short. Use at least 12 characters.');
  }
  const gem = await ask('4) Gemini API key for the AI assistant (press Enter to skip): ');
  const env = [
    'MONGODB_URI=' + uri,
    'JWT_SECRET=' + crypto.randomBytes(48).toString('hex'),
    'ADMIN_EMAIL=' + email,
    'ADMIN_PASSWORD=' + pass,
    'GEMINI_API_KEY=' + gem,
    'GEMINI_MODEL=gemini-2.0-flash',
    'NODE_ENV=development', ''
  ].join('\n');
  fs.writeFileSync('.env', env);
  console.log('\n.env created. Secret key generated automatically.\n');
  rl.close();
})();
