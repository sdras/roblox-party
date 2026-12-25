import { attachVoice } from "./voice.js";
const $ = id => document.getElementById(id);
const DRAFT_KEY = "emily-studio-notebook-drafts-v1";
const REQUEST_KEY = "emily-studio-request-draft-v1";
function readLocal(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function writeLocal(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }

export function initCompanion({ api, showNotice, activateTab, prepareRequest, onWorking, onGameUpdate }) {
  let connection = null, agents = [], modelPresets = {}, ideas = [], activeIdeaId = null, runs = [], pending = false;
  let drafts = readLocal(DRAFT_KEY, {}), lastRunSignature = "", pollTimer, stopped = false, polling = false;
  if (!drafts || typeof drafts !== "object" || Array.isArray(drafts)) drafts = {};
  const handledRuns = new Set();
  const settings = $("agent-settings-dialog");
  const ideaVoice = attachVoice({ button: $("idea-voice"), textarea: $("idea-text"), status: $("idea-voice-status"), help: $("idea-voice-help") });
  const requestVoice = attachVoice({ button: $("request-voice"), textarea: $("agent-prompt"), status: $("request-voice-status"), help: $("request-voice-help") });
  function stopVoice() { ideaVoice.stop(); requestVoice.stop(); }
  const draft = readLocal(REQUEST_KEY, "");
  if (typeof draft === "string") $("agent-prompt").value = draft.slice(0, 6000);
  function count(input, output) { $(output).textContent = `${$(input).value.length.toLocaleString()} / 6,000`; }
  function stashDraft() {
    drafts[activeIdeaId || "new"] = { title: $("idea-title").value, text: $("idea-text").value };
    $("idea-save-status").textContent = writeLocal(DRAFT_KEY, drafts) ? "Draft kept in this browser. Save your idea to keep it with your studio." : "This browser can’t keep drafts. Use Save idea before leaving this page.";
    count("idea-text", "idea-count");
  }
  function openIdea(idea = null) {
    stopVoice(); activeIdeaId = idea?.id || null;
    const value = drafts[activeIdeaId || "new"] || idea || { title: "", text: "" };
    $("idea-title").value = typeof value.title === "string" ? value.title : "";
    $("idea-text").value = typeof value.text === "string" ? value.text : "";
    $("save-idea").textContent = activeIdeaId ? "Save changes to idea" : "Save idea";
    $("idea-save-status").textContent = drafts[activeIdeaId || "new"] ? "Your draft is right where you left it." : activeIdeaId ? "Saved in your notebook." : "A blank page. Start anywhere.";
    count("idea-text", "idea-count");
  }
  function compose(text) {
    stopVoice();
    const previous = $("agent-prompt").value.trim();
    $("agent-prompt").value = previous && previous !== text ? `${previous}\n\n${text}` : text;
    if ($("agent-prompt").value.length > 6000) {
      $("agent-prompt").value = previous; showNotice("Your request is full. Send or shorten it before adding another idea.", { isError: true }); return;
    }
    writeLocal(REQUEST_KEY, $("agent-prompt").value); count("agent-prompt", "request-count");
    activateTab("agent"); $("agent-prompt").focus();
  }
  function button(text, className, callback) {
    const el = document.createElement("button"); el.type = "button"; el.className = className; el.textContent = text; el.addEventListener("click", callback); return el;
  }
  function renderIdeas() {
    const list = $("saved-ideas"); list.replaceChildren();
    if (!ideas.length) { const empty = document.createElement("p"); empty.className = "card-sub"; empty.textContent = "Your first idea belongs here. Write something, or borrow a spark below."; list.append(empty); }
    for (const idea of ideas) {
      const article = document.createElement("article"); article.className = "saved-idea";
      const title = document.createElement("h3"); title.textContent = idea.title;
      const summary = document.createElement("p"); summary.textContent = idea.text.length > 140 ? idea.text.slice(0, 140) + "…" : idea.text;
      const actions = document.createElement("div"); actions.className = "idea-actions";
      const edit = button("Open", "text-button", () => { stashDraft(); openIdea(idea); $("idea-text").focus(); }); edit.setAttribute("aria-label", `Open ${idea.title}`);
      const use = button("Use in game ↗", "text-button", () => compose((drafts[idea.id] || idea).text)); use.setAttribute("aria-label", `Use in game ↗: ${idea.title}`);
      const remove = button("Remove", "text-button remove-idea", async () => {
        remove.disabled = true;
        try { await api(`/api/ideas/${idea.id}`, { method: "DELETE", body: "{}" }); ideas = ideas.filter(item => item.id !== idea.id); delete drafts[idea.id]; writeLocal(DRAFT_KEY, drafts); if (activeIdeaId === idea.id) openIdea(); renderIdeas(); showNotice(`Removed “${idea.title}” from your notebook.`); }
        catch (error) { showNotice(error.message, { isError: true }); remove.disabled = false; }
      }); remove.setAttribute("aria-label", `Remove ${idea.title}`);
      actions.append(edit, use, remove); article.append(title, summary, actions); list.append(article);
    }
  }
  async function saveIdea(event) {
    event.preventDefault();
    if (ideaVoice.active) { $("idea-voice-status").textContent = "Stop listening before saving your idea."; return; }
    const text = $("idea-text").value.trim();
    if (!text) { $("idea-text").setCustomValidity("Write a little about your idea first."); $("idea-text").reportValidity(); return; }
    const submit = $("save-idea"); submit.disabled = true;
    try {
      const body = { title: $("idea-title").value.trim() || "An idea of my own", text };
      const data = await api(activeIdeaId ? `/api/ideas/${activeIdeaId}` : "/api/ideas", { method: activeIdeaId ? "PUT" : "POST", body: JSON.stringify(body) });
      delete drafts[activeIdeaId || "new"]; writeLocal(DRAFT_KEY, drafts);
      ideas = [data.idea, ...ideas.filter(idea => idea.id !== data.idea.id)]; openIdea(data.idea); renderIdeas();
      $("idea-save-status").textContent = "Saved in your notebook. Come back to it anytime.";
    } catch (error) { $("idea-save-status").textContent = error.message; }
    finally { submit.disabled = false; }
  }
  async function remix(title, text) {
    stashDraft();
    try {
      const { idea } = await api("/api/ideas", { method: "POST", body: JSON.stringify({ title, text }) });
      ideas.unshift(idea); openIdea(idea); renderIdeas(); activateTab("sparks"); $("idea-text").focus();
      $("idea-save-status").textContent = "A copy is yours. Change the words and save your version.";
    } catch (error) { showNotice(error.message, { isError: true }); }
  }
  function renderConnection() {
    document.querySelectorAll("[data-agent-name]").forEach(el => { el.textContent = connection ? connection.name : "Choose your agent"; });
    $("disconnect-agent").hidden = !connection;
  }
  function renderModelPresets(selectedModel) {
    const provider = $("api-provider").value;
    const presets = modelPresets[provider] || [];
    const select = $("api-model-preset");
    select.replaceChildren();
    for (const preset of presets) {
      const opt = document.createElement("option");
      opt.value = preset.id;
      opt.textContent = preset.label;
      select.append(opt);
    }
    const customOpt = document.createElement("option");
    customOpt.value = "__custom__";
    customOpt.textContent = "Custom model ID…";
    select.append(customOpt);

    const matching = presets.find(p => p.id === selectedModel);
    if (matching) {
      select.value = matching.id;
      $("api-model").value = matching.id;
    } else if (selectedModel) {
      select.value = "__custom__";
      $("api-model").value = selectedModel;
    } else if (presets.length && provider !== "compatible") {
      select.value = presets[0].id;
      $("api-model").value = presets[0].id;
    } else {
      select.value = "__custom__";
      $("api-model").value = "";
    }
    const showCustomInput = select.value === "__custom__" || provider === "compatible";
    $("api-model-field").hidden = !showCustomInput;
  }
  function updateConnectionFields(event) {
    const mode = document.querySelector('[name="connectionMode"]:checked').value;
    $("cli-settings").hidden = mode !== "cli"; $("api-settings").hidden = mode !== "api";
    const custom = $("cli-provider").value === "custom";
    $("custom-agent-settings").hidden = !custom;
    $("agent-command").required = mode === "cli" && custom;
    $("cli-settings").querySelectorAll("input, select").forEach(el => { el.disabled = mode !== "cli"; });
    $("api-settings").querySelectorAll("input, select").forEach(el => { el.disabled = mode !== "api"; });
    $("custom-agent-settings").querySelectorAll("input").forEach(el => { el.disabled = mode !== "cli" || !custom; });
    const compatible = $("api-provider").value === "compatible";
    $("api-base-url").disabled = mode !== "api" || !compatible;
    $("api-url-field").hidden = !compatible;
    $("api-base-url").required = mode === "api" && compatible;
    $("api-model").required = mode === "api";
    if (event?.target?.id === "api-provider") {
      renderModelPresets("");
    } else if (event?.target?.id === "api-model-preset") {
      const choice = $("api-model-preset").value;
      const isCustom = choice === "__custom__" || compatible;
      $("api-model-field").hidden = !isCustom;
      if (choice !== "__custom__") $("api-model").value = choice;
    } else if ($("api-model-preset").options.length === 0) {
      renderModelPresets($("api-model").value);
    }
    const agent = agents.find(item => item.id === $("cli-provider").value);
    const availability = $("cli-availability"); availability.replaceChildren();
    if (custom) availability.textContent = "Connect a trusted local coding agent that supports headless requests.";
    else if (agent) {
      availability.append(document.createTextNode(agent.installed ? `${agent.name} is installed. Sign in once in a terminal with “${agent.signIn}”. Your first request checks that sign-in.` : `${agent.name} wasn’t found. Install it, sign in with “${agent.signIn}”, and restart this panel. `));
      if (!agent.installed) { const link = document.createElement("a"); link.href = agent.url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = "Setup instructions ↗"; availability.append(link); }
    }
  }
  async function openSettings() {
    stopVoice(); $("agent-connection-status").textContent = ""; $("api-key").value = "";
    if (connection) {
      document.querySelector(`[name="connectionMode"][value="${connection.mode}"]`).checked = true;
      if (connection.mode === "cli") { $("cli-provider").value = connection.provider; $("agent-command").value = connection.command || ""; $("agent-args").value = JSON.stringify(connection.args || []); }
      else { $("api-provider").value = connection.provider; $("api-base-url").value = connection.baseUrl || ""; $("api-key").placeholder = connection.hasKey ? "Saved key — leave blank to keep it" : "API key"; renderModelPresets(connection.model); }
    } else {
      renderModelPresets("");
    }
    updateConnectionFields(); if (!settings.open) settings.showModal();
    try {
      const data = await api("/api/agents");
      connection = data.connection; agents = data.agents; modelPresets = data.modelPresets || {};
      renderConnection();
      renderModelPresets(connection?.mode === "api" && connection.provider === $("api-provider").value ? connection.model : $("api-model").value);
      updateConnectionFields();
    }
    catch (error) { $("agent-connection-status").textContent = error.message; }
  }
  async function connect(event) {
    event.preventDefault();
    const submit = $("connect-agent"); submit.disabled = true;
    try {
      const mode = document.querySelector('[name="connectionMode"]:checked').value;
      let body;
      if (mode === "cli") {
        let args = [];
        if ($("cli-provider").value === "custom") { try { args = JSON.parse($("agent-args").value); } catch { throw new Error('Arguments need a JSON list, such as ["--headless"].'); } }
        body = { mode, provider: $("cli-provider").value, command: $("agent-command").value, args };
      } else body = { mode, provider: $("api-provider").value, model: $("api-model").value, apiKey: $("api-key").value, baseUrl: $("api-base-url").value };
      const data = await api("/api/agents/connection", { method: "PUT", body: JSON.stringify(body) });
      connection = data.connection; $("api-key").value = ""; renderConnection();
      $("agent-connection-status").textContent = mode === "api" ? "Connection saved. Your provider will check the key and model when you send a request." : "Agent selected. It will use its existing sign-in when you send a request.";
    } catch (error) { $("agent-connection-status").textContent = error.message; }
    finally { submit.disabled = false; }
  }
  const labels = { running: "Working on it", succeeded: "Added to your world", answered: "A note from your agent", failed: "Couldn’t finish", cancelled: "Stopped", interrupted: "Interrupted" };
  function renderRuns() {
    const active = runs.find(run => run.status === "running");
    onWorking(Boolean(active) || pending);
    $("send-request").disabled = Boolean(active) || pending;
    $("send-request").textContent = active || pending ? "Working on your change…" : "Send to agent ↗";
    $("cancel-request").hidden = !active;
    const status = $("request-status"); status.hidden = !runs.length;
    if (runs.length) { status.textContent = runs[0].message; status.classList.toggle("is-error", ["failed", "interrupted"].includes(runs[0].status)); }
    const history = $("request-history"); history.replaceChildren();
    if (!runs.length) { const p = document.createElement("p"); p.className = "card-sub"; p.textContent = "A blank page for the things you’ll make together."; history.append(p); }
    for (const run of runs) {
      const article = document.createElement("article"); article.className = "request-entry";
      const meta = document.createElement("p"); meta.className = "request-meta"; meta.textContent = `${run.agentName} · ${labels[run.status] || run.status}`;
      const prompt = document.createElement("p"); prompt.className = "request-user"; prompt.textContent = run.prompt;
      const reply = document.createElement("p"); reply.className = "request-reply"; reply.textContent = run.reply || run.message;
      article.append(meta, prompt, reply);
      if (run.changedFiles?.length) { const files = document.createElement("p"); files.className = "field-help"; files.textContent = `${run.changedFiles.length} game ${run.changedFiles.length === 1 ? "file" : "files"} updated · saved in Time Machine`; article.append(files); }
      if (run.validationErrors?.length) { const details = document.createElement("details"); const summary = document.createElement("summary"); summary.textContent = "Game checks to fix"; const text = document.createElement("pre"); text.textContent = run.validationErrors.join("\n"); details.append(summary, text); article.append(details); }
      if (["failed", "cancelled", "interrupted"].includes(run.status)) article.append(button("Try this request again", "text-button", () => compose(run.prompt)));
      history.append(article);
    }
  }
  async function poll() {
    if (stopped || polling) return;
    polling = true;
    try {
      const data = await api("/api/agent/runs");
      const previousIds = new Map(runs.map(run => [run.id, run.status]));
      runs = data.runs;
      for (const run of runs) {
        if (run.status === "succeeded" && previousIds.get(run.id) === "running" && !handledRuns.has(run.id)) { handledRuns.add(run.id); await onGameUpdate().catch(() => showNotice("Your agent saved the game, but the controls couldn’t refresh. Reload the panel to see the latest settings.", { isError: true })); }
      }
      const signature = JSON.stringify(runs);
      if (signature !== lastRunSignature) { lastRunSignature = signature; renderRuns(); }
    } catch (error) {
      if (runs.some(run => run.status === "running")) { $("request-status").hidden = false; $("request-status").textContent = "Connection interrupted. Your request may still be running; reconnecting…"; }
    } finally { polling = false; if (!stopped) pollTimer = setTimeout(poll, runs.some(run => run.status === "running") ? 1200 : 5000); }
  }
  async function sendRequest(event) {
    event.preventDefault();
    if (pending || runs.some(run => run.status === "running")) return;
    if (requestVoice.active) { $("request-voice-status").textContent = "Stop listening and review your words before sending."; return; }
    if (!connection) { await openSettings(); return; }
    if (!prepareRequest()) return;
    const prompt = $("agent-prompt").value.trim();
    if (!prompt) { $("agent-prompt").setCustomValidity("Describe the change you’d like first."); $("agent-prompt").reportValidity(); return; }
    pending = true; renderRuns();
    try {
      const { run } = await api("/api/agent/runs", { method: "POST", body: JSON.stringify({ prompt }) });
      runs = [run, ...runs]; $("agent-prompt").value = ""; writeLocal(REQUEST_KEY, ""); count("agent-prompt", "request-count");
      clearTimeout(pollTimer); pollTimer = setTimeout(poll, 300);
    } catch (error) { showNotice(error.message, { isError: true }); }
    finally { pending = false; renderRuns(); }
  }
  $("idea-form").addEventListener("submit", saveIdea);
  $("idea-title").addEventListener("input", stashDraft);
  $("idea-text").addEventListener("input", () => { $("idea-text").setCustomValidity(""); stashDraft(); });
  $("new-idea").addEventListener("click", () => { stashDraft(); openIdea(); $("idea-title").focus(); });
  $("use-idea").addEventListener("click", () => { if (ideaVoice.active) { $("idea-voice-status").textContent = "Stop listening before using your idea."; return; } if (!$("idea-text").value.trim()) { $("idea-text").reportValidity(); return; } compose($("idea-text").value.trim()); });
  $("agent-prompt").addEventListener("input", () => { $("agent-prompt").setCustomValidity(""); count("agent-prompt", "request-count"); writeLocal(REQUEST_KEY, $("agent-prompt").value); });
  $("agent-request-form").addEventListener("submit", sendRequest);
  $("agent-connection-form").addEventListener("submit", connect);
  $("agent-connection-form").addEventListener("change", updateConnectionFields);
  $("cancel-request").addEventListener("click", async () => {
    const active = runs.find(run => run.status === "running"); if (!active) return;
    try { await api(`/api/agent/runs/${active.id}/cancel`, { method: "POST", body: "{}" }); $("request-status").textContent = "Stopping your request…"; }
    catch (error) { showNotice(error.message, { isError: true }); }
  });
  $("disconnect-agent").addEventListener("click", async () => {
    try { await api("/api/agents/connection", { method: "DELETE", body: "{}" }); connection = null; $("api-key").value = ""; renderConnection(); $("agent-connection-status").textContent = "Disconnected. The saved API key has been removed."; }
    catch (error) { $("agent-connection-status").textContent = error.message; }
  });
  document.querySelectorAll("[data-agent-settings]").forEach(el => el.addEventListener("click", openSettings));
  $("close-agent-settings").addEventListener("click", () => settings.close());
  settings.addEventListener("close", () => { $("api-key").value = ""; });
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    settings.addEventListener("click", event => {
      if (event.target !== settings) return;
      const rect = settings.getBoundingClientRect();
      const inside = rect.top <= event.clientY && event.clientY <= rect.top + rect.height && rect.left <= event.clientX && event.clientX <= rect.left + rect.width;
      if (!inside) settings.close();
    });
  }
  openIdea(); count("agent-prompt", "request-count");
  Promise.all([api("/api/ideas"), api("/api/agents")]).then(([notebook, data]) => {
    ideas = notebook.ideas; connection = data.connection; agents = data.agents; modelPresets = data.modelPresets || {};
    renderIdeas(); renderConnection(); renderModelPresets(connection?.mode === "api" ? connection.model : ""); updateConnectionFields();
  }).catch(error => { $("saved-ideas").textContent = "Couldn’t load the notebook. Restart the panel server and reload."; showNotice(error.message, { isError: true }); });
  poll();
  window.addEventListener("pagehide", () => { stopped = true; clearTimeout(pollTimer); stopVoice(); });
  return { remix, stopVoice };
}
