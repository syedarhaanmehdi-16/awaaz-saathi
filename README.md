# 🎙️ Awaaz Saathi

**A voice-first assistant that helps people in India find and apply for government benefits, in their own language.**

## The pain point
Millions of people miss pensions, scholarships, ration cards and farmer support they qualify for. The forms are long, written in formal language, and built for reading and typing. Elderly people, farmers, daily-wage workers and rural women often depend on middlemen who charge fees or make mistakes.

## The solution
Awaaz Saathi turns paperwork into a spoken conversation:
1. The person chooses their language from **23 Indian languages** (big buttons in each script, plus a 🔊 button that reads the names aloud).
2. The assistant asks simple questions and checks which schemes they qualify for.
3. It shows the **documents needed** and links to the **official government portal** for each scheme.
4. An **AI voice assistant** answers questions by voice, in the chosen language.
5. A **secure admin dashboard** shows applications and basic statistics.

## Impact in India
Target users: elderly people, farmers, daily-wage workers, rural women and first-generation learners. Planned pilot: about 1,000 people in Telangana (Telugu, Hindi, Urdu), then more states and languages.
Success measures: time to first application (days → minutes), fewer form-error rejections, and number of people matched to schemes they did not know about.

## Tech stack
Node.js, Express, MongoDB Atlas (free tier), vanilla JavaScript, browser speech recognition and speech synthesis, Google Gemini (free tier) for the AI assistant.

## Security measures
- Passwords hashed with bcrypt; admin login limited to 5 tries per 15 minutes
- JWT in httpOnly, SameSite=Strict cookies that expire in 2 hours
- Helmet security headers with a strict Content Security Policy, forced HTTPS in production
- Input validation, NoSQL-injection protection, request size limits and rate limits
- Secrets only in `.env` (never committed)
- The app never asks for Aadhaar, bank numbers or OTP

## Run it locally
1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env` and fill in your MongoDB link, a long random `JWT_SECRET`, your admin email and a 12+ character admin password. Add `GEMINI_API_KEY` for the AI assistant.
3. Run `npm install`, then `node server.js`.
4. Open `http://localhost:3000` (admin page: `/admin`).

## Honest limitations
- Eligibility rules are **simplified demo rules**, not official ones.
- The app does not submit forms for the user. It guides them and links to the official portals.
- Spoken replies depend on the voices installed on the user's device.

## How I used Wispr Flow
I used Wispr Flow to speak my Round 1 idea, my prototype prompt and my impact answers, and to dictate my instructions while building this app with an AI coding assistant. Speaking made it faster to explain what I wanted, and it fits the voice-first idea behind Awaaz Saathi.