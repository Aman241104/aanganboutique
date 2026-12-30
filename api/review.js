// Vercel serverless function: turns a customer's questionnaire answers into a
// Google review draft. The keys stay server-side (GEMINI_API_KEY, GROQ_API_KEY
// in the Vercel project env) and never reach the client bundle.
// Gemini first; Groq if Gemini errors, times out or hits its free-tier limit.
// Nothing is posted anywhere: the customer edits the draft and submits it on
// Google themselves.

import { buildPrompt, cleanAnswers, followsRules } from './_reviewPrompt.js';

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GROQ_MODEL = 'openai/gpt-oss-120b';
const TIMEOUT_MS = 5000; // replies normally take 1-2s; a hung call should reach the backup quickly

async function post(url, headers, body) {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`${url.split('/')[2]} ${res.status}`);
    return res.json();
}

async function gemini(prompt, key) {
    const data = await post(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
        { 'X-goog-api-key': key },
        {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.9, maxOutputTokens: 400 },
        },
    );
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
}

async function groq(prompt, key) {
    const data = await post(
        'https://api.groq.com/openai/v1/chat/completions',
        { Authorization: `Bearer ${key}` },
        {
            model: GROQ_MODEL,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.9,
            max_tokens: 1200,
            reasoning_effort: 'low', // free tier is 8,000 tokens a minute; thinking used most of it
        },
    );
    return data.choices?.[0]?.message?.content ?? '';
}

// Strip wrapping quotes / "Here's your review:" preambles models sometimes add.
const tidy = (text) =>
    text.trim().replace(/^(here('|’)s|here is)[^:\n]*:\s*/i, '').replace(/^["“]|["”]$/g, '').trim();

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }

    const answers = cleanAnswers(req.body);
    if (!answers) {
        res.status(400).json({ error: 'Please choose at least one option.' });
        return;
    }

    const providers = [
        ['gemini', gemini, process.env.GEMINI_API_KEY],
        ['groq', groq, process.env.GROQ_API_KEY],
    ].filter(([, , key]) => key);

    // One retry per provider if a draft breaks the client's rules; if every try
    // does, the customer still gets the last draft (they edit it anyway).
    let spare = null;
    for (const [name, call, key] of providers) {
        try {
            for (let attempt = 0; attempt < 2; attempt++) {
                const review = tidy(await call(buildPrompt(answers), key));
                if (review.length <= 20) continue;
                spare = { review, provider: name };
                if (followsRules(review, answers)) {
                    res.status(200).json(spare);
                    return;
                }
            }
            console.error(`[review] ${name} gave no draft within the rules`);
        } catch (err) {
            console.error(`[review] ${name} failed:`, err.message);
        }
    }
    if (spare) {
        res.status(200).json(spare);
        return;
    }

    res.status(503).json({ error: 'Our writing assistant is busy right now.' });
}
