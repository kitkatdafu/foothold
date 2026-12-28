import test from "node:test";
import assert from "node:assert/strict";
import "../extension/patterns.js";
import "../extension/engine.js";
const { split } = globalThis.Foothold;
const mark = (text, english = true) => split(text, english).map((p) => (p.bold ? `[${p.text}]` : p.text)).join("");

test("bolds the first syllable", () => {
  const words = "[read]ing [syl]lable [riv]er [peo]ple [an]other [com]puter [be]ing [some]thing [wa]ter [ver]y [ev]ery";
  assert.equal(mark(words.replace(/[[\]]/g, "")), words);
});
test("bolds one-syllable words to the middle", () => {
  assert.equal(mark("the light stopped a"), "[th]e [lig]ht [stop]ped [a]");
});
test("handles capitals, contractions, accents and numbers", () => {
  assert.equal(mark("Reading"), "[Read]ing");
  assert.equal(mark("couldn\u2019t 2026 4,000"), "[cou]ldn\u2019t 2026 4,000");
  assert.equal(mark("e\u0301e\u0301", false), "[e\u0301]e\u0301");
});
test("leaves joined scripts alone", () => {
  assert.equal(mark("\u0645\u0631\u062d\u0628\u0627", false), "\u0645\u0631\u062d\u0628\u0627");
});
test("never changes the text itself", () => {
  const text = "  Naïve café — “co-operate”, 今天天气非常好 👩‍👩‍👧 don't\n\tstop. Привет, мир! ";
  for (const english of [true, false]) assert.equal(split(text, english).map((p) => p.text).join(""), text);
});
