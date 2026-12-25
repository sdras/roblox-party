// Voice only drafts text. Sending a request always requires the user's Send action.
export function attachVoice({ button, textarea, status, help }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let starting = false;
  let stopped = false;
  const defaultLabel = button.textContent;
  function reset() { starting = false; button.textContent = defaultLabel; button.setAttribute("aria-pressed", "false"); textarea.readOnly = false; }
  function stop() { stopped = true; try { recognition?.stop(); } catch { /* Recognition has not started yet. */ } }
  if (!Recognition) {
    button.disabled = true;
    help.textContent = "Voice input isn’t available in this browser. You can type here or use your keyboard’s dictation button.";
    return { stop, get active() { return starting || Boolean(recognition); } };
  }
  button.addEventListener("click", async () => {
    if (starting || recognition) { stop(); return; }
    starting = true; stopped = false;
    button.textContent = "Stop listening"; button.setAttribute("aria-pressed", "true");
    status.textContent = "Getting the microphone ready…";
    try {
      const session = new Recognition(); recognition = session;
      session.lang = navigator.language || document.documentElement.lang || "en";
      session.continuous = false; session.interimResults = true;
      if ("processLocally" in session && typeof Recognition.available === "function") {
        try { session.processLocally = await Recognition.available({ langs: [session.lang], processLocally: true }) === "available"; } catch { /* Browser speech service remains the fallback. */ }
      }
      if (stopped) { recognition = null; reset(); return; }
      const accepted = new Set();
      session.onstart = () => { starting = false; status.textContent = "Listening. Say your idea, then pause."; };
      session.onresult = event => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal && !accepted.has(i)) {
            accepted.add(i);
            const addition = result[0].transcript.trim();
            const value = textarea.value + (textarea.value && !/\s$/.test(textarea.value) ? " " : "") + addition;
            if (value.length > textarea.maxLength) { status.textContent = "That would exceed the text limit. Shorten your idea and try again."; stop(); return; }
            textarea.value = value; textarea.dispatchEvent(new Event("input", { bubbles: true }));
          } else if (!result.isFinal) interim += result[0].transcript;
        }
        status.textContent = interim || "Words added. You can edit them before sending.";
      };
      session.onerror = event => {
        status.textContent = ({ "not-allowed": "Microphone access wasn’t allowed. Enable it in your browser’s site settings, or type your idea.", "service-not-allowed": "This browser’s speech service is unavailable. Try your keyboard’s dictation or type here.", "audio-capture": "No microphone was found. Connect one or type here.", "no-speech": "I didn’t catch any words. Try again when you’re ready.", network: "The speech service couldn’t connect. You can keep typing.", aborted: "Listening stopped. Your words are still here." })[event.error] || "Voice input couldn’t start. You can still type your idea.";
      };
      session.onend = () => { recognition = null; reset(); if (status.textContent.startsWith("Listening")) status.textContent = "Listening stopped. Review your words before sending."; };
      session.start();
    } catch { recognition = null; reset(); status.textContent = "Voice input couldn’t start in this browser. You can still type here."; }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  window.addEventListener("pagehide", stop);
  return { stop, get active() { return starting || Boolean(recognition); } };
}
