// Program builder for Rishta Radio — hosted by "AI Pandit".
//
// Assembles a looping Hindi playlist (radio-rishta/program.json):
//
//   ident → गyaan → [segue] → … → राशिफल-intro → 12 राशि → sign-off
//           (evergreen authored wisdom)          (fresh daily love horoscope)
//
// Only the rashifal is generated daily (one batched Groq call, cached per day);
// the gyaan is authored and merely rotated, so the station is cheap and robust.
//
// Env:
//   RADIO_GYAAN   how many gyaan segments per program; default 5 (clamped 3–10)

const store = require('./store');
const tts = require('./tts');
const {
  GYAAN_TOPICS, RASHIS,
  gyaanSpoken, sanitize, pick,
  BUMPERS, RASHIFAL_INTRO, generateRashifal,
} = require('./script');

const N_GYAAN = Math.max(3, Math.min(10, parseInt(process.env.RADIO_GYAAN || '5', 10)));
const LINES_BLOB = store.PREFIX + 'lines.json';
const STATION = 'Rishta Radio';
const TAGLINE = 'रिश्ते, प्यार और राशिफल · AI Pandit के साथ · चौबीसों घंटे, हिंदी में';

function dayInfo() {
  const now = new Date();
  const daySeed = Math.floor(now.getTime() / 86400000);
  let dayLabel = '';
  try {
    dayLabel = now.toLocaleDateString('hi-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  } catch (e) { dayLabel = now.toISOString().slice(0, 10); }
  return { now, daySeed, dayLabel };
}

// Rotate a deterministic window of `count` topics through the list, one step/day.
function rotateGyaan(topics, count, daySeed) {
  const n = topics.length;
  if (!n) return [];
  const start = Math.abs((daySeed * count) % n);
  const out = [];
  for (let i = 0; i < Math.min(count, n); i++) out.push(topics[(start + i) % n]);
  return out;
}

async function loadLines() {
  const j = await store.readJson(LINES_BLOB);
  return (j && typeof j === 'object') ? j : {};
}

// Today's rashifal map, cached per day in lines.json (key `rashifal:<daySeed>`).
async function rashifalForDay(lines, daySeed, dayLabel, log) {
  const key = 'rashifal:' + daySeed;
  const hit = lines[key];
  if (hit && hit.map && typeof hit.map === 'object') {
    log('rashifal: cache hit for ' + dayLabel);
    return hit.map;
  }
  log('rashifal: generating for ' + dayLabel);
  const map = await generateRashifal({ daySeed, dayLabel });
  lines[key] = { map, ts: Date.now() };
  return map;
}

// Build + persist the full program. Returns the manifest.
async function buildProgram(opts = {}) {
  const log = opts.log || (() => {});
  const { daySeed, dayLabel } = dayInfo();
  const lines = await loadLines();
  const segments = [];

  // Opening station ident.
  segments.push(await voiceSeg('ident', pick(BUMPERS.ident, daySeed), { title: STATION }));

  // Block 1 — रिश्ता ज्ञान (authored, rotated daily).
  const gyaan = rotateGyaan(GYAAN_TOPICS, N_GYAAN, daySeed);
  for (let i = 0; i < gyaan.length; i++) {
    if (i > 0 && i % 2 === 0) {
      segments.push(await voiceSeg('segue', pick(BUMPERS.segue, daySeed + i), { title: STATION }));
    }
    const t = gyaan[i];
    const seg = await voiceSeg('story', gyaanSpoken(t, daySeed + i), {
      cat: 'gyaan',
      title: t.title,
      titleHi: t.title,
      source: 'AI Pandit · रिश्ता ज्ञान',
      beat: 'रिश्ता ज्ञान',
    });
    log(`  gyaan [${i + 1}/${gyaan.length}] ${seg.cached ? 'cached' : 'synth '} ${Math.round(seg.durationMs / 1000)}s · ${t.title}`);
    segments.push(seg);
  }

  // Block 2 — आज का प्रेम राशिफल (the only daily-fresh, LLM-written part).
  segments.push(await voiceSeg('segue', pick(RASHIFAL_INTRO, daySeed), { title: STATION }));
  const rmap = await rashifalForDay(lines, daySeed, dayLabel, log);
  for (let i = 0; i < RASHIS.length; i++) {
    const r = RASHIS[i];
    const body = sanitize(rmap[r.key] || '');
    const spoken = sanitize(`${r.hi} राशि। ${body}`);
    const seg = await voiceSeg('story', spoken, {
      cat: 'rashifal',
      title: r.en,
      titleHi: r.hi + ' राशि',
      source: 'आज का प्रेम राशिफल · ' + dayLabel,
      beat: r.en,
    });
    log(`  rashi [${i + 1}/${RASHIS.length}] ${seg.cached ? 'cached' : 'synth '} ${Math.round(seg.durationMs / 1000)}s · ${r.hi}`);
    segments.push(seg);
  }

  // Sign-off, then the player loops back to the ident.
  segments.push(await voiceSeg('signoff', pick(BUMPERS.signoff, daySeed), { title: STATION }));

  // Persist the rashifal cache, pruned to just today (drop older days).
  const keep = {};
  const todayKey = 'rashifal:' + daySeed;
  if (lines[todayKey]) keep[todayKey] = lines[todayKey];
  try { await store.writeJson(LINES_BLOB, keep); } catch (e) { log('lines cache write skipped: ' + e.message); }

  const program = {
    station: STATION,
    tagline: TAGLINE,
    voice: tts.VOICE_DEFAULT,
    updatedAt: new Date().toISOString(),
    source: 'authored gyaan + daily love rashifal (AI Pandit)',
    newsUpdatedAt: dayLabel,
    count: segments.length,
    totalDurationMs: segments.reduce((a, s) => a + (s.durationMs || 0), 0),
    segments,
  };
  await store.writeProgram(program);
  log(`program written: ${segments.length} segments · ${Math.round(program.totalDurationMs / 1000)}s total`);
  return program;
}

// Synthesise one segment and shape its manifest entry.
async function voiceSeg(kind, text, meta = {}) {
  const out = await tts.speak(text);
  return {
    id: out.name,
    kind,
    cat: meta.cat || null,
    title: meta.title || '',
    titleHi: meta.titleHi || '',
    source: meta.source || '',
    link: meta.link || '',
    beat: meta.beat || '',
    text,
    audio: out.audio,
    durationMs: out.durationMs,
    cached: out.cached,
  };
}

module.exports = { buildProgram, rotateGyaan, dayInfo, N_GYAAN };
