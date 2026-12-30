// node api/_reviewPrompt.test.mjs
import assert from 'node:assert';
import { buildPrompt, cleanAnswers, followsRules, reviewLanguage } from './_reviewPrompt.js';

const s = (...selected) => ({ selected });
assert.equal(cleanAnswers({ language: s('Hindi') }), null, 'a language alone is not a review');
assert.equal(cleanAnswers({ items: s('Free gold') }), null, 'unknown options are dropped');
const looked = cleanAnswers({ items: s('Lehenga'), liked: s('Honest advice') });
const bought = cleanAnswers({ items: s('Lehenga', 'Bought it') });
assert(!followsRules('Got my wedding lehengas here, loved it.', looked));
assert(!followsRules('Shaadi ke liye lehenga liya yahan se.', looked));
assert(followsRules('Wedding ke liye lehengas dekhe, staff mast tha.', looked));
assert(followsRules('Bought a lehenga here, loved it.', bought));
assert(!followsRules('Highly recommend this place.', bought));
assert(!followsRules('word '.repeat(51), bought));
assert.equal(reviewLanguage(['Hindi', 'English']), 'Hinglish');
assert.equal(reviewLanguage(['Hindi', 'Hinglish']), 'Hindi');
assert.equal(reviewLanguage([]), 'English');
assert(!/undefined|null/.test(buildPrompt(cleanAnswers({ occasion: { other: 'baby shower' } }))));
const guj = cleanAnswers({ liked: s('Honest advice'), language: s('Gujarati') });
assert(followsRules('સ્ટાફે સાચી સલાહ આપી, બહુ ગમ્યું.', guj));
assert(!followsRules('Staff e saachi salah aapi.', guj));
assert(!/nothing tapped|What it was for:/.test(buildPrompt(cleanAnswers({ liked: s('Honest advice') }))));
console.log('ok');
