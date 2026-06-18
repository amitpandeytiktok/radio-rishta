// Content writer for Rishta Radio — hosted by "AI Pandit".
//
// Two streams of Hindi audio:
//   1. रिश्ता ज्ञान (gyaan) — evergreen, AUTHORED relationship/matchmaking wisdom.
//      Narrated directly (no LLM), so this half never fails and costs nothing.
//   2. आज का प्रेम राशिफल (rashifal) — the only fresh-daily part. One batched Groq
//      call writes a short love horoscope for all 12 rashis; on any failure each
//      rashi falls back to a clean templated line, so the station never goes silent.

const { groqChat, hasGroq } = require('./groq');

// 12 rashis (Vedic zodiac) — key for prompt/JSON, Hindi name on-air, English for the beat chip.
const RASHIS = [
  { key: 'mesh',      hi: 'मेष',    en: 'Aries' },
  { key: 'vrishabh',  hi: 'वृषभ',   en: 'Taurus' },
  { key: 'mithun',    hi: 'मिथुन',  en: 'Gemini' },
  { key: 'kark',      hi: 'कर्क',   en: 'Cancer' },
  { key: 'simha',     hi: 'सिंह',   en: 'Leo' },
  { key: 'kanya',     hi: 'कन्या',  en: 'Virgo' },
  { key: 'tula',      hi: 'तुला',   en: 'Libra' },
  { key: 'vrishchik', hi: 'वृश्चिक', en: 'Scorpio' },
  { key: 'dhanu',     hi: 'धनु',    en: 'Sagittarius' },
  { key: 'makar',     hi: 'मकर',    en: 'Capricorn' },
  { key: 'kumbh',     hi: 'कुंभ',   en: 'Aquarius' },
  { key: 'meen',      hi: 'मीन',    en: 'Pisces' },
];

// Evergreen authored rishta wisdom. title = on-air headline; text = spoken (2–3 sentences).
const GYAAN_TOPICS = [
  { key: 'soch-milan', title: 'विचारों का मेल', text: 'किसी भी रिश्ते की नींव शक्ल या पैसा नहीं, सोच का मेल है। जब दो लोगों की ज़िंदगी को देखने की नज़र मिलती है, तो छोटी-मोटी असहमतियाँ अपने आप छोटी पड़ जाती हैं।' },
  { key: 'samvaad', title: 'खुलकर बात', text: 'रिश्ते टूटते नहीं, चुप्पी से दूर होते हैं। दिन में थोड़ी देर बिना मोबाइल, बिना टीवी, सिर्फ़ एक-दूसरे से बात — यही आदत सालों तक प्यार को ताज़ा रखती है।' },
  { key: 'vishwas', title: 'भरोसे की डोर', text: 'प्यार दिल से शुरू होता है, पर टिकता भरोसे पर है। जो बात साथी से छुपानी पड़े, वहीं से दरार शुरू होती है — इसलिए सच्चाई को अपने रिश्ते की पहली शर्त बनाइए।' },
  { key: 'dhairya', title: 'धैर्य का फल', text: 'हर रिश्ते में बुरे दिन आते हैं; समझदारी इसमें है कि गुस्से में बड़ा फ़ैसला न लें। एक रात की नींद और एक गहरी साँस अक्सर वो बचा लेती है जो कड़वे शब्द तोड़ देते हैं।' },
  { key: 'guna-milan', title: 'गुण मिलान का सच', text: 'कुंडली का गुण मिलान मार्गदर्शन है, मजबूरी नहीं। छत्तीस में से कितने गुण मिले, इससे ज़्यादा ज़रूरी है कि दोनों परिवार और दोनों दिल कितने मिलते हैं।' },
  { key: 'manglik', title: 'मांगलिक का डर', text: 'मांगलिक होना कोई अभिशाप नहीं। सही समझ, सही सलाह और दो मांगलिक जातकों का मेल — ज्योतिष में इसके कई सरल उपाय बताए गए हैं, इसलिए डर नहीं, जानकारी रखिए।' },
  { key: 'parivaar', title: 'दो परिवारों का मेल', text: 'शादी सिर्फ़ दो लोगों की नहीं, दो परिवारों की होती है। ससुराल को जीतने का रास्ता बहस नहीं, अपनापन है — थोड़ा सम्मान, थोड़ा समय, और रिश्ते अपने आप गहरे हो जाते हैं।' },
  { key: 'paisa', title: 'पैसे की समझ', text: 'प्यार में सबसे कम रोमांटिक पर सबसे ज़रूरी बात है — पैसा। कमाई कम हो या ज़्यादा, अगर खर्च और बचत पर दोनों की समझ एक है, तो आधे झगड़े वहीं ख़त्म हो जाते हैं।' },
  { key: 'samman', title: 'सम्मान सबसे ऊपर', text: 'प्यार घटता-बढ़ता रहता है, पर सम्मान कभी कम नहीं होना चाहिए। साथी की इज़्ज़त दूसरों के सामने भी उतनी ही रखिए जितनी अकेले में — यही परिपक्व रिश्ते की पहचान है।' },
  { key: 'red-flag', title: 'चेतावनी के संकेत', text: 'अगर कोई आपको आपके परिवार और दोस्तों से काटने लगे, हर बात पर नीचा दिखाए, या डर के साये में रखे — ये प्यार नहीं, चेतावनी है। ऐसे संकेतों को नज़रअंदाज़ करना सबसे बड़ी भूल है।' },
  { key: 'green-flag', title: 'अच्छे रिश्ते की पहचान', text: 'जिस रिश्ते में आप खुलकर हँस सकें, अपनी ग़लती मान सकें और सपने बाँट सकें — वो रिश्ता सही है। सच्चा साथी वो है जिसके साथ आप ज़्यादा अच्छे इंसान बनते जाएँ।' },
  { key: 'ego', title: 'अहंकार बनाम रिश्ता', text: 'मैं सही हूँ, ये साबित करने की ज़िद कई घरों को तोड़ चुकी है। कभी-कभी रिश्ता जीतना ज़्यादा ज़रूरी होता है, बहस जीतने से — पहले माफ़ी माँग लेने वाला कमज़ोर नहीं, समझदार होता है।' },
  { key: 'sunna', title: 'सुनने की कला', text: 'हर समस्या का हल नहीं चाहिए होता; कई बार साथी सिर्फ़ सुना जाना चाहता है। सलाह देने से पहले पूरा सुनिए — ध्यान से सुनना भी प्यार जताने का एक तरीका है।' },
  { key: 'samay', title: 'साथ बिताया समय', text: 'महँगे तोहफ़े नहीं, साथ बिताया वक़्त रिश्ते को अमीर बनाता है। हफ़्ते में एक वक़्त सिर्फ़ एक-दूसरे के नाम कर दीजिए — यही छोटी आदत यादों की सबसे बड़ी पूँजी बनती है।' },
  { key: 'maafi', title: 'माफ़ करना सीखें', text: 'जो बीत गया उसे बार-बार गिनाना रिश्ते पर पुराना बोझ लाद देता है। माफ़ करना कमज़ोरी नहीं, दिल को हल्का करने की ताक़त है — और हल्का दिल ही खुलकर प्यार कर पाता है।' },
  { key: 'apekshaa', title: 'उम्मीदों का बोझ', text: 'अनकही उम्मीदें सबसे ज़्यादा चोट पहुँचाती हैं। साथी मन की बात पढ़ ले, ये मान लेना ग़लत है — जो चाहिए वो प्यार से कह दीजिए, अंदाज़ा लगाने में रिश्ते थक जाते हैं।' },
  { key: 'friendship', title: 'दोस्ती वाला प्यार', text: 'जो जोड़ी पहले दोस्त बनती है, वो उम्र भर साथ निभाती है। पति-पत्नी होने के साथ-साथ एक-दूसरे के सबसे अच्छे दोस्त बनिए — फिर हर मुश्किल आसान लगने लगती है।' },
  { key: 'space', title: 'थोड़ी अपनी जगह', text: 'प्यार का मतलब एक-दूसरे का दम घोंटना नहीं। हर इंसान को थोड़ी अपनी जगह, अपने शौक़ और अपने दोस्त चाहिए — भरोसे के साथ दी गई आज़ादी रिश्ते को और मज़बूत करती है।' },
  { key: 'shukriya', title: 'आभार जताइए', text: 'धन्यवाद और माफ़ी, रिश्ते के सबसे सस्ते पर सबसे क़ीमती शब्द हैं। रोज़ की छोटी-छोटी बातों के लिए आभार जताना साथी को बताता है कि उसकी कद्र है।' },
  { key: 'badlaav', title: 'बदलने की उम्मीद मत रखिए', text: 'शादी के बाद इंसान पूरी तरह बदल जाएगा, ये सपना अक्सर टूटता है। साथी को सुधारने की जगह उसे समझिए — स्वीकार करने से जो बदलाव आता है, वो ज़ोर लगाने से नहीं आता।' },
  { key: 'door-rishta', title: 'दूरी में नज़दीकी', text: 'नौकरी या पढ़ाई से अगर दूरी है, तो रोज़ का एक तय वक़्त और थोड़ा सब्र रिश्ते को बचा लेता है। दूरी प्यार नहीं घटाती, बशर्ते भरोसा और बातचीत बनी रहे।' },
  { key: 'doosri-shaadi', title: 'नई शुरुआत', text: 'अगर पहला रिश्ता नहीं चला, तो ज़िंदगी ख़त्म नहीं होती। बीते अनुभव को सबक़ बनाइए, बोझ नहीं — परिपक्वता के साथ चुना गया दूसरा साथी अक्सर ज़्यादा समझदारी से निभता है।' },
  { key: 'krodh', title: 'गुस्से पर काबू', text: 'गुस्सा वो आँधी है जो पल भर में सालों की मेहनत उड़ा देती है। जब गुस्सा आए तो चुप हो जाइए या थोड़ी देर टहल आइए — शांत मन से कही बात ही सही जगह पहुँचती है।' },
  { key: 'samjhauta', title: 'थोड़ा झुकना', text: 'कोई भी रिश्ता बिना झुके नहीं चलता; पर झुकना दोनों तरफ़ से होना चाहिए। जहाँ एक झुके और दूसरा अकड़ा रहे, वहाँ प्यार नहीं, थकान बढ़ती है — समझौता बराबरी का हो।' },
  { key: 'kundali-bharosa', title: 'कुंडली और भरोसा', text: 'कुंडली रास्ता दिखाती है, पर रिश्ता निभाते हैं दो लोग अपने व्यवहार से। ग्रहों से ज़्यादा ताक़त उस प्यार में है जो रोज़ की देखभाल, माफ़ी और साथ से बनता है।' },
];

function clip(s, n) { return String(s || '').slice(0, n); }

// Clean any line so it is safe to feed to TTS.
function sanitize(line) {
  return String(line || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_#>`]+/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^\s*(RJ|Anchor|Pandit|Host|Script)\s*[:\-]\s*/i, '')
    .replace(/^["'“”‘’\s]+|["'“”‘’\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pick(arr, seed) {
  if (!arr.length) return '';
  const i = Math.abs(seed | 0) % arr.length;
  return arr[i];
}

// Light, optional lead-ins so authored gyaan doesn't start identically each time.
const GYAAN_LEAD = [
  '',
  'रिश्तों की एक छोटी सी सीख — ',
  'आज का रिश्ता-ज्ञान — ',
  'एक बात हमेशा याद रखिए — ',
];

function gyaanSpoken(topic, seed) {
  return sanitize(pick(GYAAN_LEAD, seed) + topic.text);
}

// Pre-written station bumpers (no LLM).
const BUMPERS = {
  ident: [
    'आप सुन रहे हैं रिश्ता रेडियो — AI Pandit के साथ, रिश्तों, प्यार और राशिफल का चौबीसों घंटे साथी, हिंदी में।',
    'ये है रिश्ता रेडियो, जहाँ हर रिश्ता थोड़ा और समझदार, थोड़ा और मीठा बनता है। चलिए, शुरू करते हैं।',
    'रिश्ता रेडियो — दिल से दिल तक की बात, रिश्तों की समझ और आज का प्रेम राशिफल, सब एक जगह।',
  ],
  segue: [
    'चलिए, आगे बढ़ते हैं।',
    'सुनते रहिए रिश्ता रेडियो।',
    'और अब, एक और बात दिल के क़रीब की।',
  ],
  signoff: [
    'फ़िलहाल इतना ही — रिश्ता रेडियो पर बने रहिए, हम लौटते हैं और भी रिश्तों की बातों और राशिफल के साथ।',
    'अपने रिश्तों को वक़्त दीजिए, और सुनते रहिए रिश्ता रेडियो — AI Pandit, हमेशा आपके साथ।',
  ],
};

// Spoken intro to the horoscope block.
const RASHIFAL_INTRO = [
  'और अब बारी है आज के प्रेम राशिफल की — सुनिए, सितारे आपके रिश्तों के लिए आज क्या कहते हैं।',
  'चलिए अब चलते हैं सितारों की ओर — ये रहा हर राशि के लिए आज का प्रेम राशिफल।',
  'अब पेश है आज का प्रेम राशिफल — अपनी राशि सुनिए और दिन को थोड़ा और संवारिए।',
];

// Deterministic per-rashi fallback (varied by day) when Groq is unavailable.
const RASHIFAL_FALLBACKS = [
  (hi) => `आज ${hi} राशि वालों के प्रेम जीवन में मिठास रहेगी। दिल की बात कहने का अच्छा दिन है, बस अहंकार को बीच में न आने दें।`,
  (hi) => `आज ${hi} राशि के लिए रिश्तों में धैर्य रखने का दिन है। साथी की भावनाओं को समझें, छोटी बात को बड़ा बनाने से बचें।`,
  (hi) => `आज ${hi} राशि वालों का प्रेम पक्ष मज़बूत है। पुराने रिश्ते में नई गर्माहट आ सकती है, परिवार का सहयोग भी मिलेगा।`,
  (hi) => `आज ${hi} राशि के लिए संवाद ही कुंजी है। मन की बात खुलकर कहें, ग़लतफ़हमी दूर होगी और नज़दीकियाँ बढ़ेंगी।`,
];

function rashifalFallback(rashi, seed) {
  return sanitize(pick(RASHIFAL_FALLBACKS, seed)(rashi.hi));
}

function parseJsonLoose(s) {
  if (!s) return null;
  let t = String(s).replace(/```json/gi, ' ').replace(/```/g, ' ').trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < 0 || b < a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
}

// One batched Groq call → today's love rashifal for all 12 rashis.
// Always resolves to a complete {key: text} map (Groq result or per-rashi fallback).
async function generateRashifal(opts = {}) {
  const daySeed = opts.daySeed || Math.floor(Date.now() / 86400000);
  const dayLabel = opts.dayLabel || '';
  const fb = {};
  RASHIS.forEach((r, i) => { fb[r.key] = rashifalFallback(r, daySeed + i); });
  if (!hasGroq()) return fb;

  const system = [
    'तुम "AI Pandit" हो — रिश्ता रेडियो के ज्योतिषी, जो हर राशि का आज का प्रेम राशिफल बताते हो।',
    'हर राशि के लिए 2 छोटे, गर्मजोशी भरे हिंदी वाक्य लिखो — प्यार, रिश्ते और वैवाहिक जीवन के बारे में।',
    'नियम: सिर्फ़ हिंदी (Devanagari) में लिखो, कोई emoji नहीं, कोई heading नहीं, कोई अंग्रेज़ी अनुवाद नहीं, कोई डर या नकारात्मकता नहीं।',
    'सिर्फ़ एक JSON object लौटाओ जिसकी keys बिल्कुल ये हों: ' + RASHIS.map((r) => r.key).join(', ') + '.',
    'हर value उस राशि का आज का प्रेम राशिफल हो। JSON के अलावा एक भी शब्द मत लिखो।',
  ].join('\n');
  const list = RASHIS.map((r) => `${r.key} = ${r.hi}`).join(', ');
  const user = `आज की तारीख़: ${dayLabel}.\nइन बारह राशियों (${list}) के लिए आज का प्रेम राशिफल JSON में दो।`;

  try {
    const out = await groqChat({
      system, user, max_tokens: 1700, temperature: 0.7,
      model: process.env.GROQ_MODEL_FAST || 'llama-3.1-8b-instant',
    });
    const obj = parseJsonLoose(out);
    if (obj && typeof obj === 'object') {
      const res = {};
      for (const r of RASHIS) {
        const v = sanitize(obj[r.key] || '');
        res[r.key] = (v.length >= 15 && /[\u0900-\u097F]/.test(v)) ? clip(v, 600) : fb[r.key];
      }
      return res;
    }
  } catch (e) {
    console.warn('[script] rashifal fell back:', e.message);
  }
  return fb;
}

module.exports = {
  RASHIS, GYAAN_TOPICS,
  sanitize, pick, clip,
  GYAAN_LEAD, gyaanSpoken,
  BUMPERS, RASHIFAL_INTRO,
  rashifalFallback, generateRashifal, parseJsonLoose,
};
