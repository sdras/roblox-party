import { initCompanion } from "./companion.js";
const $ = (id) => document.getElementById(id);
const THEMES = [
  { id: "candy", label: "Candy", swatches: ["#FF6BD6", "#5CE1E6", "#FFF0FA"] },
  { id: "space", label: "Cosmic", swatches: ["#9B72FF", "#5CE1E6", "#261E4A"] },
  { id: "forest", label: "Forest", swatches: ["#45D483", "#FFE066", "#E6FAEA"] },
  { id: "sunset", label: "Sunset", swatches: ["#FF7E5F", "#FEB47B", "#FFF3E4"] },
  { id: "neon", label: "Neon", swatches: ["#FF4FD8", "#00F5D4", "#1F1A3B"] },
];
const SPARKS = [
  ["A secret place", "The moon garden", "Build a quiet moon garden beyond the plaza, with pale flowers, dark stone paths, and a glowing portal. Add a hidden star for curious players to find."],
  ["A little companion", "A ghost called Moth", "Add a small, friendly floating ghost pet named Moth to the shop for 30 Stars. Give it a soft lavender glow and a gentle bobbing movement."],
  ["A new minigame", "Midnight stepping stones", "Create a party minigame where players hop between moonlit stepping stones before they fade. Keep it friendly and give everyone a small reward for trying."],
  ["Someone to meet", "The keeper of secrets", "Add a character named Wren near the welcome arch. Give them a plum-colored outfit and three mysterious but friendly hints about places to explore."],
  ["A different feeling", "An evening among the stars", "Switch my world to the Cosmic Space theme at 21:00, with lower gravity for floaty jumps. Rename the currency Moonstones. Save a checkpoint before changing anything."],
  ["A blank page", "What if we…", "Suggest three imaginative ideas for my Roblox world. I like moonlight, secret gardens, and things that are a little unusual. Keep them easy to play, and let me choose before building."],
];
const SECTIONS = {
  knobs: ["Your world", "A few small changes. A whole new feeling."],
  games: ["My games", "Make as many Roblox worlds as you imagine, and switch anytime."],
  agent: ["Make a change", "Tell your agent what you imagine. Make it real together."],
  world: ["Characters & shop", "Fill your world with people, places, and little discoveries."],
  timemachine: ["Time Machine", "Try something new. Keep a way back."],
  sparks: ["Idea notebook", "Every good world starts with a little what if."],
};
let companion = null;
let agentWorking = false;
let sessionToken = null;
let currentConfig = null;
let currentStatus = null;
let currentGames = { activeId: null, games: [], templates: [] };
let dirty = false;
let busy = false;
let pendingRestore = null;
let pendingRenameGameId = null;
let pendingDeleteGameId = null;
let editingNpcId = null;
let editingBounceId = null;
let editingShopId = null;
let formBaseline = "";
let statusPollTimer = null;
let setupPollTimer = null;

// Single polite live region for accessible error announcement on blur/change
const errorAnnouncer = document.createElement("div");
errorAnnouncer.setAttribute("aria-live", "polite");
errorAnnouncer.className = "visually-hidden";
document.body.append(errorAnnouncer);
let announceTimer = null;

function linkError(el, shown) {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter(id => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
  else el.removeAttribute("aria-describedby");
}

function syncFieldAria(el, announce = false) {
  if (!el.matches?.("input, select, textarea") || !el.dataset.error) return;
  const invalid = el.matches(":user-invalid") || el.classList.contains("user-invalid-fallback");
  el.setAttribute("aria-invalid", invalid ? "true" : "false");
  linkError(el, invalid);
  if (invalid && announce) {
    const errorEl = $(el.dataset.error);
    if (errorEl) {
      const label = el.labels?.[0]?.textContent?.trim();
      clearTimeout(announceTimer);
      errorAnnouncer.textContent = "";
      announceTimer = setTimeout(() => {
        errorAnnouncer.textContent = `${label ? `${label}: ` : ""}${errorEl.textContent.trim()}`;
      }, 400);
    }
  }
}

function attachLightDismissFallback(dialog) {
  if ("closedBy" in HTMLDialogElement.prototype || !dialog) return;
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) dialog.close();
  });
}

async function api(url, options = {}) {
  const mutating = options.method && !["GET", "HEAD"].includes(options.method);
  if (mutating && !sessionToken) {
    const session = await fetch("/api/session");
    if (!session.ok) throw new Error("Restart the panel server, then reload to use the new features.");
    sessionToken = (await session.json()).csrfToken;
  }
  const res = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...(mutating ? { "X-Studio-Token": sessionToken } : {}), ...options.headers } });
  if (res.status === 403) sessionToken = null;
  const data = await res.json();
  if (!res.ok) throw new Error(data.errors?.join(" ") || data.error || "Something went wrong. Please try again.");
  return data;
}
function showNotice(message, { isError = false } = {}) {
  const notice = $("inline-status");
  notice.textContent = message;
  notice.classList.toggle("is-error", isError);
  notice.hidden = false;
}
function formSignature() {
  return JSON.stringify([...$("knobs-form").querySelectorAll("input")].map(el => [el.id || el.name || el.value, el.type === "checkbox" || el.type === "radio" ? el.checked : el.value]));
}
function updateDirty() {
  dirty = Boolean(currentConfig) && formSignature() !== formBaseline;
  $("save-state").textContent = dirty ? "You have unsaved changes" : "All changes saved";
  $("save-state-icon").textContent = dirty ? "○" : "✓";
  $("save-detail").textContent = dirty ? "Save when it feels like you." : "Your world is saved on this computer.";
  $("btn-discard").hidden = !dirty;
  $("btn-save").disabled = busy || agentWorking || !currentConfig || !dirty;
}
function setBusy(value) {
  busy = value;
  document.querySelectorAll("#knobs-form input, #knobs-form button, #panel-world input, #panel-world select, #panel-world button, #panel-games input, #panel-games button, #snapshot-form input, #snapshot-form button, #btn-rojo-toggle, #btn-rojo-build, .snapshot-item button").forEach(el => { el.disabled = value || agentWorking; });
  $("knobs-form").setAttribute("aria-busy", String(value));
  if (currentConfig) updateDirty();
  updateUndoButton();
}
async function runAction(action) {
  if (busy || agentWorking || !currentConfig) return;
  setBusy(true);
  try { await action(); }
  catch (error) { showNotice(error.message, { isError: true }); }
  finally { setBusy(false); }
}
function formatClock(value) {
  const minutes = Math.round(Number(value) * 60);
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
function updateSlider(input) {
  const key = input.id.replace("range-", "");
  $("out-" + key).textContent = key === "clock" ? formatClock(input.value) : input.value;
  input.style.setProperty("--range-fill", `${(Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min)) * 100}%`);
  if (key === "clock") input.setAttribute("aria-valuetext", formatClock(input.value));
}

// Places newly added NPCs or Bounce Pads safely inside the current plaza bounds in neat rows
function nextPlazaPosition(existingCount, kind) {
  const hubSize = Number(currentConfig?.world?.hub?.size) || 84;
  const maxCoord = Math.max(8, Math.floor(hubSize / 2) - 8);
  const spacing = kind === "bounce" ? 11 : 7;
  const cols = Math.max(2, Math.floor((maxCoord * 2) / spacing));
  const col = existingCount % cols;
  const row = Math.floor(existingCount / cols);
  const x = Math.round(-maxCoord + 4 + col * spacing);
  const baseZ = kind === "bounce" ? 16 : 12;
  const z = Math.min(maxCoord, Math.max(-maxCoord, Math.round(baseZ + (kind === "bounce" ? -1 : 1) * row * spacing)));
  return [Math.max(-maxCoord, Math.min(maxCoord, x)), kind === "bounce" ? 1.5 : 4, z];
}

function renderStatus(status) {
  const wasRunning = currentStatus?.rojoRunning;
  currentStatus = status;
  const sync = $("pill-rojo");
  sync.textContent = status.rojoRunning ? "Live sync is running" : status.rojoInstalled ? "Live sync is off" : "Live sync needs setup";
  sync.className = `pill ${status.rojoRunning ? "pill-ok" : "pill-warn"}`;
  $("btn-rojo-toggle").textContent = status.rojoRunning ? "Stop live sync" : status.rojoInstalled ? "Start live sync" : "Set up live sync";
  $("pill-studio").textContent = status.studioInstalled ? "Roblox Studio is installed" : "Roblox Studio not found";
  $("pill-studio").className = `pill ${status.studioInstalled ? "pill-ok" : "pill-warn"}`;
  $("pill-saves").textContent = `${status.snapshotCount} recent saved ${status.snapshotCount === 1 ? "version" : "versions"}`;

  // Update setup dialog checklist pills too
  $("setup-pill-studio").textContent = status.studioInstalled ? "Roblox Studio found" : "Roblox Studio not detected yet";
  $("setup-pill-studio").className = `pill ${status.studioInstalled ? "pill-ok" : "pill-warn"}`;
  $("setup-pill-rojo").textContent = status.rojoInstalled ? `Live sync tools ready (${status.rojoVersion || "Rojo"})` : "Live sync tools not installed yet";
  $("setup-pill-rojo").className = `pill ${status.rojoInstalled ? "pill-ok" : "pill-warn"}`;
  $("setup-pill-rbxl").textContent = status.rbxlExists ? "roblox-party.rbxl is ready to open" : "Studio file not built yet";
  $("setup-pill-rbxl").className = `pill ${status.rbxlExists ? "pill-ok" : "pill-warn"}`;

  // Live Rojo sync activity log
  const logs = status.rojoLogs || [];
  $("rojo-logs-box").hidden = logs.length === 0;
  if (logs.length) {
    $("rojo-logs-output").textContent = logs.join("\n");
  }
  if (wasRunning && !status.rojoRunning) {
    showNotice("Live sync stopped. Check Sync activity log if you didn’t stop it yourself.", { isError: true });
  }
  scheduleStatusPoll();
}

function scheduleStatusPoll() {
  clearTimeout(statusPollTimer);
  if (document.hidden) return;
  const delay = currentStatus?.rojoRunning ? 5000 : 20000;
  statusPollTimer = setTimeout(async () => {
    try {
      renderStatus(await api("/api/status"));
    } catch {
      // Quietly retry on next interval
      scheduleStatusPoll();
    }
  }, delay);
}

function renderSummary() {
  $("header-title").textContent = currentConfig.game.title;
  $("world-theme-label").textContent = `${THEMES.find(t => t.id === currentConfig.game.theme)?.label || currentConfig.game.theme} palette`;
  const count = currentConfig.world.npcs?.length || 0;
  $("world-count-label").textContent = `${count} ${count === 1 ? "character" : "characters"} · ${currentConfig.shop.length} shop rewards`;
}
function renderThemes(activeTheme) {
  $("theme-grid").replaceChildren(...THEMES.map(theme => {
    const label = document.createElement("label");
    label.className = "theme-card";
    const radio = document.createElement("input");
    radio.type = "radio"; radio.name = "theme"; radio.value = theme.id; radio.checked = activeTheme === theme.id; radio.className = "theme-radio";
    const swatches = document.createElement("span");
    swatches.className = "theme-swatches"; swatches.setAttribute("aria-hidden", "true");
    for (const color of theme.swatches) {
      const dot = document.createElement("span"); dot.className = "swatch"; dot.style.setProperty("--swatch-color", color); swatches.append(dot);
    }
    const text = document.createElement("span"); text.textContent = theme.label;
    label.append(radio, swatches, text); return label;
  }));
}
function renderKnobs(config) {
  const values = {
    "input-title": config.game.title,
    "input-welcome": config.world.hub.welcomeSign || "",
    "input-currency-name": config.currency.name,
    "input-currency-emoji": config.currency.emoji || "⭐",
    "range-walk": config.player.walkSpeed,
    "range-jump": config.player.jumpPower,
    "range-gravity": config.game.gravity,
    "range-clock": config.game.clockTime,
    "input-starter-coins": config.player.starterCurrency,
    "input-trail-color": config.player.trailColor,
    "input-mg-intermission": config.minigames.intermissionSeconds,
    "input-mg-duration": config.minigames.roundSeconds,
  };
  for (const [id, value] of Object.entries(values)) $(id).value = value;
  $("input-trail-enabled").checked = config.player.trailEnabled;
  $("input-mg-enabled").checked = config.minigames.enabled;
  renderThemes(config.game.theme);
  const available = [...new Set([...config.minigames.rotation, ...(currentStatus?.availableMinigames || ["StarShower", "ColorDrop"])])];
  $("minigame-list").replaceChildren(...available.map(name => {
    const label = document.createElement("label"); label.className = "checkbox-pill";
    const input = document.createElement("input"); input.type = "checkbox"; input.name = "minigame"; input.value = name; input.checked = config.minigames.rotation.includes(name);
    const span = document.createElement("span"); span.textContent = name.replace(/([a-z])([A-Z])/g, "$1 $2");
    label.append(input, span); return label;
  }));
  document.querySelectorAll('input[type="range"]').forEach(updateSlider);
  $("knobs-form").querySelectorAll("input").forEach(el => { el.classList.remove("user-invalid-fallback"); el.setAttribute("aria-invalid", "false"); linkError(el, false); });
  formBaseline = formSignature(); updateDirty();
}
function readKnobs() {
  const next = structuredClone(currentConfig);
  next.game.title = $("input-title").value.trim();
  next.world.hub.welcomeSign = $("input-welcome").value.trim();
  next.game.theme = document.querySelector('input[name="theme"]:checked').value;
  next.currency.name = $("input-currency-name").value.trim();
  next.currency.emoji = $("input-currency-emoji").value.trim() || "⭐";
  next.player.walkSpeed = Number($("range-walk").value);
  next.player.jumpPower = Number($("range-jump").value);
  next.game.gravity = Number($("range-gravity").value);
  next.game.clockTime = Number($("range-clock").value);
  next.player.starterCurrency = Number($("input-starter-coins").value);
  next.player.trailColor = $("input-trail-color").value;
  next.player.trailEnabled = $("input-trail-enabled").checked;
  next.minigames.enabled = $("input-mg-enabled").checked;
  next.minigames.intermissionSeconds = Number($("input-mg-intermission").value);
  next.minigames.roundSeconds = Number($("input-mg-duration").value);
  next.minigames.rotation = [...document.querySelectorAll('#minigame-list input:checked')].map(el => el.value);
  return next;
}

function resetNpcEdit() {
  editingNpcId = null;
  $("npc-form-heading").textContent = "Create a character";
  $("npc-submit-btn").textContent = "+ Add character & save";
  $("npc-cancel-edit").hidden = true;
  $("add-npc-form").reset();
}
function resetBounceEdit() {
  editingBounceId = null;
  $("bounce-form-heading").textContent = "Create a bounce pad";
  $("bounce-submit-btn").textContent = "+ Add bounce pad & save";
  $("bounce-cancel-edit").hidden = true;
  $("add-bounce-form").reset();
}
function resetShopEdit() {
  editingShopId = null;
  $("shop-form-heading").textContent = "Create a shop reward";
  $("shop-submit-btn").textContent = "+ Add reward & save";
  $("shop-cancel-edit").hidden = true;
  $("add-shop-form").reset();
}

function renderItems(containerId, items, describe, { onEdit, onRemove }) {
  const container = $(containerId);
  container.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("p"); empty.className = "card-sub"; empty.textContent = "A blank canvas. Add your first one below."; container.append(empty);
  }
  for (const item of items) {
    const row = document.createElement("div"); row.className = "item-row";
    const meta = document.createElement("div"); meta.className = "item-meta";
    const color = document.createElement("span"); color.className = "swatch"; color.style.setProperty("--swatch-color", item.color || item.shirtColor || "#AD98B7"); color.setAttribute("aria-hidden", "true");
    const text = document.createElement("div");
    const title = document.createElement("div"); title.className = "item-title"; title.textContent = item.name || item.id;
    const sub = document.createElement("div"); sub.className = "item-sub"; sub.textContent = describe(item);
    text.append(title, sub); meta.append(color, text);

    const actions = document.createElement("div"); actions.className = "item-actions";
    const editBtn = document.createElement("button"); editBtn.type = "button"; editBtn.className = "btn btn-secondary btn-sm"; editBtn.textContent = "Edit"; editBtn.setAttribute("aria-label", `Edit ${item.name || item.id}`);
    editBtn.addEventListener("click", () => onEdit(item));

    const removeBtn = document.createElement("button"); removeBtn.type = "button"; removeBtn.className = "btn btn-danger btn-sm"; removeBtn.textContent = "Remove"; removeBtn.setAttribute("aria-label", `Remove ${item.name || item.id}`);
    removeBtn.addEventListener("click", () => runAction(async () => {
      const next = structuredClone(currentConfig); onRemove(next, item.id);
      await saveConfig(next, `Removed ${item.name || item.id}`);
    }));
    actions.append(editBtn, removeBtn);
    row.append(meta, actions); container.append(row);
  }
}
function renderWorldAndShop() {
  renderItems("npc-list", currentConfig.world.npcs || [], npc => npc.lines?.[0] || "", {
    onEdit(npc) {
      editingNpcId = npc.id;
      $("npc-form-heading").textContent = `Edit ${npc.name}`;
      $("npc-submit-btn").textContent = "Save character";
      $("npc-cancel-edit").hidden = false;
      $("npc-name").value = npc.name || "";
      $("npc-color").value = npc.shirtColor || "#AD98B7";
      $("npc-line").value = npc.lines?.[0] || "";
      $("npc-name").focus();
    },
    onRemove(next, id) {
      if (editingNpcId === id) resetNpcEdit();
      next.world.npcs = next.world.npcs.filter(item => item.id !== id);
    },
  });
  renderItems("bounce-list", currentConfig.world.bouncePads || [], pad => `Bounce power ${pad.power}`, {
    onEdit(pad) {
      editingBounceId = pad.id;
      $("bounce-form-heading").textContent = `Edit ${pad.name || pad.id}`;
      $("bounce-submit-btn").textContent = "Save bounce pad";
      $("bounce-cancel-edit").hidden = false;
      $("bounce-name").value = pad.name || "";
      $("bounce-power").value = pad.power ?? 115;
      $("bounce-color").value = pad.color || "#9CB5AD";
      $("bounce-name").focus();
    },
    onRemove(next, id) {
      if (editingBounceId === id) resetBounceEdit();
      next.world.bouncePads = next.world.bouncePads.filter(item => item.id !== id);
    },
  });
  renderItems("shop-list", currentConfig.shop, item => `${({ pet: "Companion", trail: "Trail", speed: "Speed boost", jump: "Jump boost" })[item.type] || item.type} · ${item.price} ${currentConfig.currency.name}`, {
    onEdit(item) {
      editingShopId = item.id;
      $("shop-form-heading").textContent = `Edit ${item.name}`;
      $("shop-submit-btn").textContent = "Save reward";
      $("shop-cancel-edit").hidden = false;
      $("shop-name").value = item.name || "";
      $("shop-type").value = item.type || "pet";
      $("shop-price").value = item.price ?? 25;
      $("shop-color").value = item.color || "#D4C2A0";
      $("shop-desc").value = item.description || "";
      $("shop-name").focus();
    },
    onRemove(next, id) {
      if (editingShopId === id) resetShopEdit();
      next.shop = next.shop.filter(item => item.id !== id);
    },
  });
}

function renderGames() {
  const list = $("games-list");
  list.replaceChildren();
  const { activeId, games, templates } = currentGames;

  for (const game of games) {
    const row = document.createElement("div"); row.className = "item-row";
    const meta = document.createElement("div"); meta.className = "item-meta";
    const themeInfo = THEMES.find(t => t.id === game.theme);
    const swatch = document.createElement("span"); swatch.className = "swatch"; swatch.style.setProperty("--swatch-color", themeInfo?.swatches?.[0] || "#c4acd2"); swatch.setAttribute("aria-hidden", "true");
    const text = document.createElement("div");
    const title = document.createElement("div"); title.className = "item-title"; title.textContent = game.name;
    const sub = document.createElement("div"); sub.className = "item-sub";
    sub.textContent = `${themeInfo?.label || game.theme} palette${game.updatedAt ? ` · Updated ${new Date(game.updatedAt).toLocaleDateString()}` : ""}`;
    text.append(title, sub); meta.append(swatch, text);

    const actions = document.createElement("div"); actions.className = "item-actions";
    if (game.id === activeId) {
      const badge = document.createElement("span"); badge.className = "game-active-badge"; badge.textContent = "Active";
      actions.append(badge);
    } else {
      const openBtn = document.createElement("button"); openBtn.type = "button"; openBtn.className = "btn btn-primary btn-sm"; openBtn.textContent = "Open";
      openBtn.addEventListener("click", () => {
        if (dirty) { showNotice("Save or discard your unsaved settings in Your world before switching games.", { isError: true }); activateTab("knobs"); return; }
        runAction(async () => {
          const res = await api(`/api/games/${game.id}/activate`, { method: "POST", body: "{}" });
          currentGames = { ...currentGames, activeId: res.activeId, games: res.games };
          currentConfig = res.config;
          resetNpcEdit(); resetBounceEdit(); resetShopEdit();
          renderGames(); renderSummary(); renderKnobs(currentConfig); renderWorldAndShop();
          await refreshMetadata();
          showNotice(`Switched to “${game.name}”. Press Stop and Play in Roblox Studio to try it!`);
        });
      });
      actions.append(openBtn);
    }

    const renameBtn = document.createElement("button"); renameBtn.type = "button"; renameBtn.className = "btn btn-secondary btn-sm"; renameBtn.textContent = "Rename";
    renameBtn.addEventListener("click", () => {
      pendingRenameGameId = game.id;
      $("rename-game-input").value = game.name;
      $("rename-game-input").setAttribute("aria-invalid", "false");
      $("rename-game-input").classList.remove("user-invalid-fallback");
      linkError($("rename-game-input"), false);
      $("rename-game-dialog").showModal();
    });
    actions.append(renameBtn);

    if (games.length > 1) {
      const delBtn = document.createElement("button"); delBtn.type = "button"; delBtn.className = "btn btn-danger btn-sm"; delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => {
        pendingDeleteGameId = game.id;
        $("delete-game-desc").textContent = `Remove “${game.name}” from your game library?`;
        $("delete-game-dialog").showModal();
      });
      actions.append(delBtn);
    }

    row.append(meta, actions);
    list.append(row);
  }

  const grid = $("template-grid");
  if (templates.length && grid.children.length === 0) {
    grid.replaceChildren(...templates.map((tpl, idx) => {
      const label = document.createElement("label"); label.className = "template-card";
      const radio = document.createElement("input"); radio.type = "radio"; radio.name = "gameTemplate"; radio.value = tpl.id; radio.checked = idx === 0; radio.className = "theme-radio";
      const badge = document.createElement("span"); badge.className = "template-badge"; badge.textContent = tpl.badge;
      const name = document.createElement("strong"); name.textContent = tpl.name;
      const desc = document.createElement("small"); desc.textContent = tpl.tagline;
      label.append(radio, badge, name, desc);
      return label;
    }));
  }
}

let lastSnapshotCount = 0;
function updateUndoButton() {
  const undoBtn = $("btn-undo-last");
  if (undoBtn) undoBtn.disabled = busy || agentWorking || lastSnapshotCount < 2;
}

function renderSnapshots(snapshots) {
  lastSnapshotCount = snapshots.length;
  updateUndoButton();
  const list = $("snapshot-list"); list.replaceChildren();
  if (!snapshots.length) { const li = document.createElement("li"); li.className = "snapshot-item"; li.textContent = "Your story starts here. Save your first checkpoint above."; list.append(li); }
  snapshots.forEach((snap, index) => {
    const li = document.createElement("li"); li.className = "snapshot-item";
    const info = document.createElement("div");
    const title = document.createElement("div"); title.className = "item-title"; title.textContent = snap.label;
    const sub = document.createElement("div"); sub.className = "item-sub";
    sub.textContent = `${snap.timestamp ? new Date(snap.timestamp).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : ""}${index === 0 ? " · Latest version" : ""}`;
    info.append(title, sub); li.append(info);
    if (index > 0) {
      const button = document.createElement("button"); button.type = "button"; button.className = "btn btn-secondary btn-sm"; button.textContent = "Restore"; button.setAttribute("aria-label", `Restore ${snap.label}`);
      button.addEventListener("click", () => {
        pendingRestore = snap.hash;
        $("restore-dialog-desc").textContent = `Return to “${snap.label}”? Your saved game files will be backed up first.${dirty ? " Your unsaved world settings in this panel will be discarded." : ""}`;
        $("restore-dialog").showModal();
      }); li.append(button);
    }
    list.append(li);
  });
}
function renderSparks() {
  for (const [category, title, prompt] of SPARKS) {
    const card = document.createElement("article"); card.className = "card spark-card";
    const top = document.createElement("div");
    const tag = document.createElement("span"); tag.className = "spark-tag"; tag.textContent = category;
    const heading = document.createElement("h3"); heading.textContent = title;
    const quote = document.createElement("p"); quote.className = "spark-quote"; quote.textContent = prompt;
    top.append(tag, heading, quote);
    const copy = document.createElement("button"); copy.type = "button"; copy.className = "btn btn-secondary"; copy.textContent = "Make it mine ↗";
    copy.addEventListener("click", async () => {
      copy.disabled = true;
      try { await companion?.remix(title, prompt); }
      finally { copy.disabled = false; }
    });
    card.append(top, copy); $("sparks-grid").append(card);
  }
}
async function refreshMetadata() {
  const [status, data, gamesData] = await Promise.all([api("/api/status"), api("/api/snapshots"), api("/api/games")]);
  currentGames = gamesData;
  renderStatus(status); renderSnapshots(data.snapshots); renderGames();
}
async function refreshAll() {
  const [status, cfg, snaps, gamesData] = await Promise.all([api("/api/status"), api("/api/config"), api("/api/snapshots"), api("/api/games")]);
  currentConfig = cfg.config; currentGames = gamesData;
  renderStatus(status); renderSummary(); renderKnobs(currentConfig); renderWorldAndShop(); renderSnapshots(snaps.snapshots); renderGames();
}
async function saveConfig(next, label, { resetKnobs = false } = {}) {
  const data = await api("/api/config", { method: "PUT", body: JSON.stringify({ config: next, saveLabel: label }) });
  currentConfig = data.config;
  renderSummary(); renderWorldAndShop();
  if (resetKnobs) renderKnobs(currentConfig);
  let metadataFailed = false;
  try { await refreshMetadata(); } catch { metadataFailed = true; }
  const savedMessage = currentStatus?.rojoRunning
    ? "Saved. Live sync is running; connect Rojo in Studio, then stop and Play to see your changes."
    : "Saved on this computer. Start live sync and connect Rojo in Studio when you’re ready to play.";
  showNotice(savedMessage + (metadataFailed ? " Connection status couldn’t refresh." : ""));
}

async function pollSetupStatus() {
  clearTimeout(setupPollTimer);
  try {
    const data = await api("/api/setup/status");
    const logEl = $("setup-log-output");
    if (data.logs?.length) {
      logEl.hidden = false;
      logEl.textContent = data.logs.join("\n");
      logEl.scrollTop = logEl.scrollHeight;
    }
    $("btn-run-setup").disabled = data.running;
    $("btn-run-setup").textContent = data.running ? "Installing Roblox tools…" : "Install Roblox tools & build game";
    if (data.running) {
      setupPollTimer = setTimeout(pollSetupStatus, 1000);
    } else if (data.finishedAt) {
      await refreshMetadata();
    }
  } catch {
    $("btn-run-setup").disabled = false;
  }
}

function activateTab(key, focus = false) {
  companion?.stopVoice();
  if (!SECTIONS[key]) key = "knobs";
  document.querySelectorAll('[role="tab"]').forEach(tab => {
    const active = tab.id === `tab-${key}`;
    tab.setAttribute("aria-selected", String(active)); tab.tabIndex = active ? 0 : -1; tab.classList.toggle("is-active", active); $(tab.getAttribute("aria-controls")).hidden = !active;
    if (active && focus) tab.focus();
  });
  $("page-title").textContent = SECTIONS[key][0]; $("current-section").textContent = SECTIONS[key][0]; $("page-description").textContent = SECTIONS[key][1];
}
function initTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const compact = matchMedia("(width < 850px)");
  const orientation = () => document.querySelector('[role="tablist"]').setAttribute("aria-orientation", compact.matches ? "horizontal" : "vertical");
  compact.addEventListener("change", orientation); orientation();
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(tab.id.replace("tab-", "")));
    tab.addEventListener("keydown", event => {
      const next = compact.matches ? "ArrowRight" : "ArrowDown";
      const prev = compact.matches ? "ArrowLeft" : "ArrowUp";
      let target;
      if (event.key === next) target = (index + 1) % tabs.length;
      if (event.key === prev) target = (index - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") target = 0;
      if (event.key === "End") target = tabs.length - 1;
      if (target === undefined) return;
      event.preventDefault(); activateTab(tabs[target].id.replace("tab-", ""), true);
    });
  });
  document.querySelectorAll("[data-go-tab]").forEach(button => button.addEventListener("click", () => activateTab(button.dataset.goTab, true)));
}
function validateForm(form) {
  form.querySelectorAll("input[required][type='text']").forEach(input => { input.value = input.value.trim(); });
  const valid = form.checkValidity();
  let firstInvalid = null;
  form.querySelectorAll("input, select, textarea").forEach(el => {
    const invalid = !el.validity.valid;
    if (invalid && !firstInvalid) firstInvalid = el;
    el.classList.toggle("user-invalid-fallback", invalid); el.setAttribute("aria-invalid", String(invalid));
    linkError(el, invalid);
  });
  if (!valid && firstInvalid) firstInvalid.focus();
  return valid;
}
function wireForm(id, action) {
  $(id).addEventListener("submit", event => {
    event.preventDefault();
    if (busy || agentWorking || !currentConfig || !validateForm(event.target)) return;
    runAction(() => action(event.target));
  });
}
function initForms() {
  // Initialize aria-invalid="false" on all fields so AT doesn't announce premature invalid states
  document.querySelectorAll("input, select, textarea").forEach(el => {
    if (!el.hasAttribute("aria-invalid")) el.setAttribute("aria-invalid", "false");
  });
  document.addEventListener("blur", event => syncFieldAria(event.target, true), true);
  document.addEventListener("change", event => syncFieldAria(event.target, true), true);

  $("knobs-form").addEventListener("input", event => { if (event.target.type === "range") updateSlider(event.target); updateDirty(); });
  $("knobs-form").addEventListener("change", updateDirty);
  document.addEventListener("input", event => {
    const input = event.target;
    if (input.matches("input, textarea") && input.validity.valid) {
      input.classList.remove("user-invalid-fallback");
      input.setAttribute("aria-invalid", "false");
      linkError(input, false);
    }
  });
  $("btn-discard").addEventListener("click", () => { renderKnobs(currentConfig); showNotice("Back to your saved world settings."); });
  wireForm("knobs-form", async () => {
    const next = readKnobs();
    if (next.minigames.enabled && !next.minigames.rotation.length) { showNotice("Choose at least one minigame, or turn automatic minigames off.", { isError: true }); $("minigame-list").querySelector("input")?.focus(); return; }
    await saveConfig(next, "Updated world settings", { resetKnobs: true });
  });

  $("npc-cancel-edit").addEventListener("click", resetNpcEdit);
  wireForm("add-npc-form", async () => {
    const next = structuredClone(currentConfig);
    next.world.npcs ||= [];
    const name = $("npc-name").value.trim();
    const shirtColor = $("npc-color").value;
    const line = $("npc-line").value.trim();
    if (editingNpcId) {
      const existing = next.world.npcs.find(n => n.id === editingNpcId);
      if (existing) {
        existing.name = name;
        existing.shirtColor = shirtColor;
        existing.lines = [line, ...(existing.lines?.slice(1) || [])];
      }
      await saveConfig(next, `Updated character ${name}`);
      resetNpcEdit();
    } else {
      next.world.npcs.push({ id: `npc-${crypto.randomUUID()}`, name, position: nextPlazaPosition(next.world.npcs.length, "npc"), shirtColor, accentColor: "#D4C2A0", lines: [line] });
      await saveConfig(next, `Added character ${name}`);
      resetNpcEdit();
    }
  });

  $("bounce-cancel-edit").addEventListener("click", resetBounceEdit);
  wireForm("add-bounce-form", async () => {
    const next = structuredClone(currentConfig); next.world.bouncePads ||= [];
    const name = $("bounce-name").value.trim();
    const color = $("bounce-color").value;
    const power = Number($("bounce-power").value);
    if (editingBounceId) {
      const existing = next.world.bouncePads.find(p => p.id === editingBounceId);
      if (existing) { existing.name = name; existing.color = color; existing.power = power; }
      await saveConfig(next, `Updated bounce pad ${name}`);
      resetBounceEdit();
    } else {
      next.world.bouncePads.push({ id: `bounce-${crypto.randomUUID()}`, name, position: nextPlazaPosition(next.world.bouncePads.length, "bounce"), size: [8, 1.5, 8], color, power });
      await saveConfig(next, `Added bounce pad ${name}`);
      resetBounceEdit();
    }
  });

  $("shop-cancel-edit").addEventListener("click", resetShopEdit);
  wireForm("add-shop-form", async () => {
    const next = structuredClone(currentConfig); const type = $("shop-type").value; const name = $("shop-name").value.trim();
    const price = Number($("shop-price").value);
    const color = $("shop-color").value;
    const description = $("shop-desc").value.trim() || `A ${type} for your adventures.`;
    if (editingShopId) {
      const existing = next.shop.find(i => i.id === editingShopId);
      if (existing) {
        existing.name = name; existing.type = type; existing.price = price; existing.color = color; existing.description = description;
        if (type === "speed" && !existing.bonus) existing.bonus = 14;
        if (type === "jump" && !existing.bonus) existing.bonus = 24;
        if (type === "pet" && !existing.shape) existing.shape = "ball";
      }
      await saveConfig(next, `Updated shop reward ${name}`);
      resetShopEdit();
    } else {
      const item = { id: `${type}-${crypto.randomUUID()}`, name, type, price, color, description };
      if (type === "speed") item.bonus = 14;
      if (type === "jump") item.bonus = 24;
      if (type === "pet") item.shape = "ball";
      next.shop.push(item); await saveConfig(next, `Added shop reward ${name}`);
      resetShopEdit();
    }
  });

  wireForm("create-game-form", async form => {
    if (dirty) { showNotice("Save or discard your unsaved settings in Your world before creating a new game.", { isError: true }); activateTab("knobs"); return; }
    const title = $("new-game-title").value.trim();
    const template = document.querySelector('input[name="gameTemplate"]:checked')?.value || "party-plaza";
    const res = await api("/api/games", { method: "POST", body: JSON.stringify({ title, template }) });
    currentGames = { ...currentGames, activeId: res.activeId, games: res.games };
    currentConfig = res.config;
    form.reset();
    resetNpcEdit(); resetBounceEdit(); resetShopEdit();
    renderGames(); renderSummary(); renderKnobs(currentConfig); renderWorldAndShop();
    await refreshMetadata();
    showNotice(`Created “${title}”! Switch to Your world to tweak it, or press Stop & Play in Roblox Studio.`);
  });

  $("rename-game-form").addEventListener("submit", event => {
    event.preventDefault();
    if (!pendingRenameGameId || !validateForm(event.target)) return;
    const targetId = pendingRenameGameId;
    const title = $("rename-game-input").value.trim();
    $("rename-game-dialog").close();
    pendingRenameGameId = null;
    runAction(async () => {
      const res = await api(`/api/games/${targetId}`, { method: "PUT", body: JSON.stringify({ title }) });
      currentGames = { ...currentGames, activeId: res.activeId, games: res.games };
      currentConfig = res.config;
      renderGames(); renderSummary(); if (!dirty) renderKnobs(currentConfig);
      await refreshMetadata();
      showNotice(`Renamed game to “${title}”.`);
    });
  });
  $("cancel-rename-game").addEventListener("click", () => { pendingRenameGameId = null; $("rename-game-dialog").close(); });

  $("delete-game-dialog").addEventListener("close", () => {
    const confirmed = $("delete-game-dialog").returnValue === "confirm"; $("delete-game-dialog").returnValue = "";
    const targetId = pendingDeleteGameId; pendingDeleteGameId = null;
    if (!confirmed || !targetId) return;
    runAction(async () => {
      const res = await api(`/api/games/${targetId}`, { method: "DELETE", body: "{}" });
      currentGames = { ...currentGames, activeId: res.activeId, games: res.games };
      currentConfig = res.config;
      renderGames(); renderSummary(); renderKnobs(currentConfig); renderWorldAndShop();
      await refreshMetadata();
      showNotice("Removed that game from your library.");
    });
  });

  wireForm("snapshot-form", async form => {
    if (dirty) { showNotice("Save or discard your world settings before making a checkpoint. Your draft is still waiting in Your world.", { isError: true }); return; }
    const label = $("snapshot-label").value.trim();
    await api("/api/snapshots", { method: "POST", body: JSON.stringify({ label }) }); form.reset();
    showNotice(`Saved checkpoint “${label}”.`);
    try { await refreshMetadata(); } catch { showNotice(`Saved checkpoint “${label}”. Reload to refresh the version list.`); }
  });

  $("btn-undo-last").addEventListener("click", () => {
    if (dirty) { showNotice("Save or discard your unsaved settings in Your world before undoing.", { isError: true }); return; }
    runAction(async () => {
      const res = await api("/api/snapshots/undo", { method: "POST", body: "{}" });
      currentConfig = res.config; renderKnobs(currentConfig); renderWorldAndShop(); renderSummary();
      showNotice(`Undid last change — back to “${res.result.targetLabel}”.`);
      await refreshMetadata();
    });
  });

  $("btn-run-setup").addEventListener("click", async () => {
    $("btn-run-setup").disabled = true;
    $("setup-log-output").hidden = false;
    $("setup-log-output").textContent = "Starting guided setup…";
    try {
      await api("/api/setup/run", { method: "POST", body: JSON.stringify({ installRokit: true }) });
      pollSetupStatus();
    } catch (error) {
      $("setup-log-output").textContent = error.message;
      $("btn-run-setup").disabled = false;
    }
  });

  $("toggle-peek").addEventListener("change", event => document.body.classList.toggle("show-peek", event.target.checked));
  $("btn-setup-guide").addEventListener("click", () => { $("setup-dialog").showModal(); pollSetupStatus(); });
  document.querySelectorAll('[data-open-guide]').forEach(button => button.addEventListener("click", () => { $("setup-dialog").showModal(); pollSetupStatus(); }));
  $("btn-rojo-toggle").addEventListener("click", () => {
    if (!currentStatus?.rojoInstalled) { $("setup-dialog").showModal(); pollSetupStatus(); return; }
    runAction(async () => {
      await api(currentStatus.rojoRunning ? "/api/rojo/stop" : "/api/rojo/start", { method: "POST" });
      renderStatus(await api("/api/status"));
      showNotice(currentStatus.rojoRunning ? "Live sync started. In Roblox Studio, choose Plugins → Rojo → Connect." : "Live sync stopped. Your saved world is still here.");
    });
  });
  $("btn-rojo-build").addEventListener("click", () => runAction(async () => {
    if (dirty) { showNotice("Save your world changes before building a Studio file.", { isError: true }); return; }
    if (!currentStatus?.rojoInstalled) { $("setup-dialog").showModal(); pollSetupStatus(); return; }
    const result = await api("/api/rojo/build", { method: "POST" }); showNotice(result.message);
    await refreshMetadata();
  }));
  $("restore-dialog").addEventListener("close", () => {
    const confirmed = $("restore-dialog").returnValue === "confirm"; $("restore-dialog").returnValue = "";
    const hash = pendingRestore; pendingRestore = null;
    if (!confirmed || !hash) return;
    runAction(async () => {
      const result = await api("/api/snapshots/restore", { method: "POST", body: JSON.stringify({ hash }) });
      currentConfig = result.config; renderKnobs(currentConfig); renderWorldAndShop(); renderSummary();
      showNotice("Your saved version is restored. Press Stop, then Play in Studio to try it.");
      try { await refreshMetadata(); } catch { showNotice("Your saved version is restored. Reload to refresh the version list."); }
    });
  });

  // Safari light-dismiss fallback for all closedby="any" dialogs
  for (const dialogId of ["setup-dialog", "rename-game-dialog", "delete-game-dialog"]) {
    attachLightDismissFallback($(dialogId));
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && currentConfig) {
      api("/api/status").then(renderStatus).catch(() => {});
    }
  });
  window.addEventListener("beforeunload", event => { if (dirty) { event.preventDefault(); event.returnValue = ""; } });
}
initTabs(); initForms(); renderSparks(); setBusy(true);
refreshAll().then(() => setBusy(false)).catch(error => {
  showNotice(`Couldn’t load your world. Check that the panel server is running, then reload. ${error.message}`, { isError: true });
  $("save-state").textContent = "Couldn’t load your settings";
});

companion = initCompanion({
  api, showNotice, activateTab,
  prepareRequest() {
    if (busy || !currentConfig) { showNotice("Wait for your world to finish loading or saving, then send your request.", { isError: true }); return false; }
    if (dirty) { showNotice("Save or discard your world settings before asking your agent to make a change.", { isError: true }); activateTab("knobs"); $("btn-save").focus(); return false; }
    return true;
  },
  onWorking(value) { agentWorking = value; setBusy(busy); },
  async onGameUpdate() {
    const { config } = await api("/api/config"); currentConfig = config;
    if (!dirty) renderKnobs(config);
    renderSummary(); renderWorldAndShop(); await refreshMetadata();
  },
});
