import assert from "node:assert/strict";
import test from "node:test";
import { attachVoice } from "../studio-panel/public/voice.js";

function setup(t, supported = true) {
  const previousWindow = globalThis.window, previousDocument = globalThis.document;
  const sessions = [];
  class Recognition {
    constructor() { sessions.push(this); }
    start() { this.onstart?.(); }
    stop() { this.onend?.(); }
  }
  globalThis.window = Object.assign(new EventTarget(), supported ? { SpeechRecognition: Recognition } : {});
  globalThis.document = Object.assign(new EventTarget(), { documentElement: { lang: "en" }, hidden: false });
  t.after(() => { globalThis.window = previousWindow; globalThis.document = previousDocument; });
  const attributes = {};
  const button = Object.assign(new EventTarget(), { textContent: "Speak", setAttribute(name, value) { attributes[name] = value; } });
  const textarea = Object.assign(new EventTarget(), { value: "Typed words.", maxLength: 6000 });
  const status = { textContent: "" }, help = { textContent: "" };
  const voice = attachVoice({ button, textarea, status, help });
  return { button, textarea, status, help, voice, sessions, attributes };
}

test("voice appends final words once, preserves typing, and never submits", async t => {
  const { button, textarea, voice, sessions, attributes } = setup(t);
  let inputs = 0, submits = 0; textarea.addEventListener("input", () => inputs++); textarea.addEventListener("submit", () => submits++);
  button.dispatchEvent(new Event("click"));
  const session = sessions[0]; assert.equal(voice.active, true);
  session.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: "A moon garden" }], { isFinal: false })] });
  assert.equal(textarea.value, "Typed words.");
  const result = { resultIndex: 0, results: [Object.assign([{ transcript: "A moon garden." }], { isFinal: true })] };
  session.onresult(result); session.onresult(result);
  assert.equal(textarea.value, "Typed words. A moon garden."); assert.equal(inputs, 1); assert.equal(submits, 0);
  voice.stop(); assert.equal(voice.active, false); assert.equal(attributes["aria-pressed"], "false");
});

test("microphone denial keeps typing available and gives useful recovery text", t => {
  const { button, textarea, status, voice, sessions } = setup(t);
  button.dispatchEvent(new Event("click")); sessions[0].onerror({ error: "not-allowed" }); sessions[0].onend();
  assert.match(status.textContent, /Microphone access/); assert.equal(voice.active, false); assert.equal(textarea.value, "Typed words.");
});

test("unsupported browsers have an explicit typing and dictation fallback", t => {
  const { button, help, voice } = setup(t, false);
  assert.equal(button.disabled, true); assert.match(help.textContent, /keyboard’s dictation/); assert.equal(voice.active, false);
});

test("voice respects the request length limit and stops when the page is hidden", t => {
  const { button, textarea, status, voice, sessions } = setup(t);
  textarea.maxLength = 15;
  button.dispatchEvent(new Event("click")); sessions[0].onresult({ resultIndex: 0, results: [Object.assign([{ transcript: "too many words" }], { isFinal: true })] });
  assert.equal(textarea.value, "Typed words."); assert.match(status.textContent, /text limit/); assert.equal(voice.active, false);
  button.dispatchEvent(new Event("click")); document.hidden = true; document.dispatchEvent(new Event("visibilitychange")); assert.equal(voice.active, false);
});
