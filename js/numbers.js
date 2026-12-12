// Number words 0-100 for every language, built from each language's rules.
//
// numberName(lang, n): the written word, shown on screen (null if we don't have one).
// spokenWord(lang, n): what a stand-in voice should read when the device has no voice for
// the language (null = read the numeral instead, e.g. Greenlandic above 10, see below).
// Languages with a real device voice never use spokenWord: the voice reads the numeral.

const join = (a, b, sep = ' ') => (b ? `${a}${sep}${b}` : a);

const GEN = {
  en(n) {
    const u = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
      'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    const t = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    if (n < 20) return u[n];
    if (n === 100) return 'one hundred';
    return join(t[Math.floor(n / 10)], n % 10 ? u[n % 10] : '', '-');
  },
  de(n) {
    const u = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn',
      'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
    const t = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
    if (n < 20) return u[n];
    if (n === 100) return 'hundert';
    const unit = n % 10;
    if (!unit) return t[n / 10];
    return `${unit === 1 ? 'ein' : u[unit]}und${t[Math.floor(n / 10)]}`;
  },
  es(n) {
    const u = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez',
      'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
      'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis',
      'veintisiete', 'veintiocho', 'veintinueve'];
    const t = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
    if (n < 30) return u[n];
    if (n === 100) return 'cien';
    return join(t[Math.floor(n / 10)], n % 10 ? `y ${u[n % 10]}` : '');
  },
  is(n) {
    const u = ['núll', 'einn', 'tveir', 'þrír', 'fjórir', 'fimm', 'sex', 'sjö', 'átta', 'níu', 'tíu',
      'ellefu', 'tólf', 'þrettán', 'fjórtán', 'fimmtán', 'sextán', 'sautján', 'átján', 'nítján'];
    const t = ['', '', 'tuttugu', 'þrjátíu', 'fjörutíu', 'fimmtíu', 'sextíu', 'sjötíu', 'áttatíu', 'níutíu'];
    if (n < 20) return u[n];
    if (n === 100) return 'hundrað';
    return join(t[Math.floor(n / 10)], n % 10 ? `og ${u[n % 10]}` : '');
  },
  ru(n) {
    const u = ['ноль', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять',
      'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать',
      'восемнадцать', 'девятнадцать'];
    const t = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
    if (n < 20) return u[n];
    if (n === 100) return 'сто';
    return join(t[Math.floor(n / 10)], n % 10 ? u[n % 10] : '');
  },
  mn(n) {
    const u = ['тэг', 'нэг', 'хоёр', 'гурав', 'дөрөв', 'тав', 'зургаа', 'долоо', 'найм', 'ес'];
    const t = ['', 'арав', 'хорь', 'гуч', 'дөч', 'тавь', 'жар', 'дал', 'ная', 'ер']; // on their own
    const ta = ['', 'арван', 'хорин', 'гучин', 'дөчин', 'тавин', 'жаран', 'далан', 'наян', 'ерэн']; // before a unit
    if (n < 10) return u[n];
    if (n === 100) return 'зуу';
    const tens = Math.floor(n / 10), unit = n % 10;
    return unit ? `${ta[tens]} ${u[unit]}` : t[tens];
  },
  ar(n) {
    const u = ['صفر', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة',
      'أحد عشر', 'اثنا عشر'];
    const t = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
    if (n <= 12) return u[n];
    if (n < 20) return `${u[n - 10]} عشر`;
    if (n === 100) return 'مائة';
    const unit = n % 10;
    return unit ? `${u[unit]} و${t[Math.floor(n / 10)]}` : t[n / 10];
  },
  sw(n) {
    const u = ['sifuri', 'moja', 'mbili', 'tatu', 'nne', 'tano', 'sita', 'saba', 'nane', 'tisa'];
    const t = ['', 'kumi', 'ishirini', 'thelathini', 'arobaini', 'hamsini', 'sitini', 'sabini', 'themanini', 'tisini'];
    if (n < 10) return u[n];
    if (n === 100) return 'mia moja';
    return join(t[Math.floor(n / 10)], n % 10 ? `na ${u[n % 10]}` : '');
  },
  zh(n) {
    const u = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    if (n < 10) return u[n];
    if (n === 100) return '一百';
    const tens = Math.floor(n / 10), unit = n % 10;
    return `${tens === 1 ? '' : u[tens]}十${unit ? u[unit] : ''}`;
  },
  ja(n) {
    const u = ['ゼロ', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
    if (n < 10) return u[n];
    if (n === 100) return 'ひゃく';
    const tens = Math.floor(n / 10), unit = n % 10;
    return `${tens === 1 ? '' : u[tens]}じゅう${unit ? u[unit] : ''}`;
  },
  ko(n) {
    const u = ['영', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
    if (n < 10) return u[n];
    if (n === 100) return '백';
    const tens = Math.floor(n / 10), unit = n % 10;
    return `${tens === 1 ? '' : u[tens]}십${unit ? u[unit] : ''}`;
  },
  qu(n) {
    // Southern Quechua. 11-19, 21-29 …: "chunka" + unit with -yuq (after a vowel) / -niyuq (after a consonant).
    const u = ["ch'usaq", 'huk', 'iskay', 'kimsa', 'tawa', 'pichqa', 'suqta', 'qanchis', 'pusaq', 'isqun'];
    if (n < 10) return u[n];
    if (n === 100) return 'pachak';
    const tens = Math.floor(n / 10), unit = n % 10;
    const ten = tens === 1 ? 'chunka' : `${u[tens]} chunka`;
    if (!unit) return ten;
    const w = u[unit];
    return `${ten} ${w}${/[aeiou]$/.test(w) ? 'yuq' : 'niyuq'}`;
  },
  ay(n) {
    // Aymara. Tens: "tunka", "pä tunka" …; a unit after tens takes -ni: tunka mayani (11).
    const u = ["ch'usa", 'maya', 'paya', 'kimsa', 'pusi', 'phisqa', 'suxta', 'paqallqu', 'kimsaqallqu', 'llatunka'];
    const pre = ['', '', 'pä', 'kimsa', 'pusi', 'phisqa', 'suxta', 'paqallqu', 'kimsaqallqu', 'llatunka'];
    if (n < 10) return u[n];
    if (n === 100) return 'pataka';
    const tens = Math.floor(n / 10), unit = n % 10;
    const ten = tens === 1 ? 'tunka' : `${pre[tens]} tunka`;
    return unit ? `${ten} ${u[unit]}ni` : ten;
  },
  kl(n) {
    // Greenlandic number words are used up to about 12; above that people use Danish numbers.
    // We only show words to 10; higher numbers are read as Danish numerals (see spokenWord).
    const u = ['nuulu', 'ataaseq', 'marluk', 'pingasut', 'sisamat', 'tallimat', 'arfinillit',
      'arfineq-marluk', 'arfineq-pingasut', 'qulingiluat', 'qulit'];
    return n <= 10 ? u[n] : null;
  },
};

export function numberName(lang, n) {
  const g = GEN[lang];
  return g ? g(n) : null;
}

// For stand-in voices: Icelandic letters a Scandinavian/German voice can't say get a nearby spelling.
export function spokenWord(lang, n) {
  if (lang === 'kl' && n > 10) return null; // read the numeral, in Danish
  const w = numberName(lang, n);
  if (w == null) return null;
  return lang === 'is' ? w.replace(/þ/g, 'th').replace(/Þ/g, 'Th').replace(/ð/g, 'd') : w;
}
