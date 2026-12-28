// Finds the part of each word to embolden. Pure text in, pieces out, so the page,
// the popup preview and the tests all share exactly the same behaviour.
(() => {
  if (globalThis.Foothold) return;

  const DEFAULTS = Object.freeze({
    starts: true,
    focus: false,
    lines: 3, // 1 | 3 | 5
  });

  /* ---------- First syllable ---------- */

  // Everyday words that the patterns and rules below get wrong.
  const EXCEPTIONS = new Map(
    `an|y an|ybody an|yone an|ything an|yway an|ywhere ar|ea ar|eas bod|y bod|ies busi|ness busi|nesses cit|y cit|ies
    cop|y ev|er ev|ery ev|erybody ev|eryone ev|erything ev|erywhere heav|y man|y may|be nev|er pit|y pres|ent proc|ess
    rath|er read|y al|ready stead|y stud|y stud|ies stud|ied ver|y vid|eo vid|eos wheth|er wom|an wom|en`
      .split(/\s+/)
      .map((word) => [word.replace("|", ""), word.indexOf("|")])
  );
  // Compounds whose first half ends in a silent e.
  const COMPOUND = /^(some|home|life|time|there|where|here|fore|else|name|side|white)(?=[^aeiouy])/;

  const ONSETS = new Set(
    "bl br ch cl cr dr fl fr gl gr ph pl pr sc sh sk sl sm sn sp st sw th tr tw wh wr str scr spr spl shr thr".split(" ")
  );
  // Neighbouring vowels that belong to different syllables: gi-ant, sci-ence, us-u-al, be-ing.
  const HIATUS = /^(i[aou]|iet|ie[nt]|ua|uou|eo(?!p)|[aeiou]ing)/;

  function vowelGroups(word) {
    const groups = [];
    const masked = word.replace(/^y(?=[aeiou])/, "j").replace(/qu/g, "qw");
    for (const m of masked.matchAll(/[aeiou]+y?|y/g)) groups.push([m.index, m.index + m[0].length]);
    if (groups.length > 1) {
      const lastStart = groups.at(-1)[0];
      const silentE = lastStart === word.length - 1 && word.endsWith("e") && !/[^aeiouy]le$/.test(word);
      const silentEnding = /[^aeiouytd]ed$/.test(word) || (/[^aeiouysxzcg]es$/.test(word) && !/[sc]hes$/.test(word));
      if (silentE || silentEnding) groups.pop();
    }
    return groups;
  }

  // Where the first syllable ends going by spelling alone, or 0 if there is only one.
  function byRule(word, groups) {
    if (!groups.length) return 0;
    const [start, end] = groups[0];
    for (let i = start; i < end - 1; i++) if (HIATUS.test(word.slice(i))) return i + 1;
    if (groups.length < 2) return 0;
    const next = groups[1][0];
    const consonants = next - end;
    if (consonants === 1) return word[end] === "x" ? next : end;
    for (let i = end + (consonants > 2 ? 1 : 0); i < next; i++) {
      const onset = word.slice(i, next);
      if (onset.length > 1 && !ONSETS.has(onset)) continue;
      return consonants === 2 && /^s[^h]/.test(onset) ? end + 1 : i;
    }
    return next - 1;
  }

  let patterns = null;
  let longest = 0;

  function loadPatterns() {
    patterns = new Map();
    for (const pattern of globalThis.FootholdPatterns.trim().split(/\s+/)) {
      const values = [0];
      for (const c of pattern) {
        if (c >= "0" && c <= "9") values[values.length - 1] = Number(c);
        else values.push(0);
      }
      const letters = pattern.replace(/\d/g, "");
      patterns.set(letters, values);
      longest = Math.max(longest, letters.length);
    }
  }

  // Liang's algorithm, as used by TeX. Returns the first break, or 0.
  function byPattern(word) {
    if (!patterns) loadPatterns();
    const padded = `.${word}.`;
    const points = new Array(padded.length + 1).fill(0);
    for (let i = 0; i < padded.length; i++) {
      for (let n = 1; n <= longest && i + n <= padded.length; n++) {
        patterns.get(padded.slice(i, i + n))?.forEach((value, k) => {
          if (value > points[i + k]) points[i + k] = value;
        });
      }
    }
    for (let i = 1; i <= word.length - 2; i++) {
      if (points[i + 1] % 2 && /[aeiouy]/.test(word.slice(0, i))) return i;
    }
    return 0;
  }

  // Length of the first syllable, or 0 for a one-syllable word.
  function firstSyllable(word, english) {
    const groups = vowelGroups(word);
    const rule = byRule(word, groups);
    if (!english) return rule;
    if (EXCEPTIONS.has(word)) return EXCEPTIONS.get(word);
    const compound = COMPOUND.exec(word);
    if (compound) return compound[0].length;
    const pattern = byPattern(word);
    // The patterns are cautious and sometimes skip the first break.
    const skipped = groups.length > 1 && pattern > groups[1][0];
    return !pattern || skipped ? rule : pattern;
  }

  /* ---------- Words ---------- */

  const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
  // Scripts whose letters join or combine are left alone: a weight change mid-word breaks them.
  const SUPPORTED = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{M}'\u2019\u30fc]+$/u;
  const cache = new Map();

  function boldLength(word, english) {
    if (!SUPPORTED.test(word)) return 0;
    const id = (english ? "e" : "o") + word;
    let length = cache.get(id);
    if (length === undefined) {
      length = measure(word, english);
      if (cache.size > 20000) cache.clear();
      cache.set(id, length);
    }
    return length;
  }

  function measure(word, english) {
    const stem = word.split(/['\u2019]/)[0] || word; // couldn't -> couldn
    // One letter per accented letter, so positions still line up.
    const plain = stem.normalize("NFC").toLowerCase().replace(/./gu, (c) => c.normalize("NFD")[0]);
    let length = 0;
    if (plain.length === stem.length && /^[a-z]+$/.test(plain)) length = firstSyllable(plain, english);
    // One syllable: bold to the middle, or most of the page would be bold.
    if (!length) length = Math.ceil(stem.length / 2);
    while (length < word.length && /\p{M}|[\udc00-\udfff]/u.test(word[length])) length++;
    return length;
  }

  // Returns [{ text, bold }], which joined together is exactly the input.
  function split(text, english) {
    const parts = [];
    let plain = "";
    for (const { segment, isWordLike } of segmenter.segment(text)) {
      const length = isWordLike ? boldLength(segment, english) : 0;
      if (length) {
        if (plain) parts.push({ text: plain, bold: false });
        parts.push({ text: segment.slice(0, length), bold: true });
        plain = segment.slice(length);
      } else {
        plain += segment;
      }
    }
    if (plain) parts.push({ text: plain, bold: false });
    return parts;
  }

  globalThis.Foothold = { DEFAULTS, split };
})();
