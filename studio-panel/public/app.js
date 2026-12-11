const THEMES = [
  { id: "candy", label: "Candy Party", swatches: ["#FF6BD6", "#5CE1E6", "#FFF0FA"] },
  { id: "space", label: "Cosmic Space", swatches: ["#9B72FF", "#5CE1E6", "#261E4A"] },
  { id: "forest", label: "Enchanted Forest", swatches: ["#45D483", "#FFE066", "#E6FAEA"] },
  { id: "sunset", label: "Sunset Beach", swatches: ["#FF7E5F", "#FEB47B", "#FFF3E4"] },
  { id: "neon", label: "Neon Arcade", swatches: ["#FF4FD8", "#00F5D4", "#1F1A3B"] },
];

const PROMPT_SPARKS = [
  {
    category: "🎈 Silly Minigame",
    title: "Floor Is Lava!",
    prompt: "Add a new Floor Is Lava party minigame where glowing safe islands pop up on the plaza and players jump onto them to win bonus Stars!",
  },
  {
    category: "🗺️ Cool World Zone",
    title: "Cotton Candy Sky Castle",
    prompt: "Build a Cotton Candy Sky Castle to the east of the plaza with a glowing pink portal from spawn, a bouncy path, and a giant treasure star on the roof!",
  },
  {
    category: "🐾 Floating Pet",
    title: "Adopt a Sparkle Cat Pet",
    prompt: "Add a Floating Sparkle Cat Buddy to the Party Shop that costs 30 Stars and glows pastel purple!",
  },
  {
    category: "🗣️ Friendly NPC",
    title: "Joke-Telling Wizard",
    prompt: "Add a friendly Wizard NPC named Bramble near the welcome arch who tells three silly jokes when you talk to him!",
  },
  {
    category: "🌌 Remix Vibe",
    title: "Low-Gravity Moon Party",
    prompt: "Switch the world to Cosmic Space theme with starry night sky, floaty low gravity, and rename our currency to Moon Gems 💎!",
  },
  {
    category: "💡 Brainstorm",
    title: "Surprise Me With 3 Ideas",
    prompt: "I'm not sure what to build next! Brainstorm 3 fun ideas for my Roblox game and let me pick one!",
  },
];

let currentConfig = null;
let currentStatus = null;
let pendingRestoreHash = null;

const $ = (id) => document.getElementById(id);

// --- Accessible Notifications (popover="manual" + ariaNotify / live region fallback) ---
const toastRegion = $("toast-region");
const srAnnouncer = $("sr-announcer");
const inlineStatus = $("inline-status");

function isAnyModalOpen() {
  return Boolean(document.querySelector("dialog[open]"));
}

function announceMessage(text) {
  if (typeof document.ariaNotify === "function") {
    document.ariaNotify(text);
  } else if (srAnnouncer) {
    srAnnouncer.textContent = "";
    setTimeout(() => {
      srAnnouncer.textContent = text;
    }, 50);
  }
}

function showNotice(message, { isError = false } = {}) {
  // Always mirror in permanent inline status bar so info is never lost if toast closes
  inlineStatus.textContent = message;
  inlineStatus.classList.toggle("is-error", isError);
  inlineStatus.hidden = false;

  // Do not show background popovers while a modal dialog is open
  if (isAnyModalOpen()) {
    announceMessage(message);
    return;
  }

  announceMessage(message);

  if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
    return;
  }

  const toastId = `toast-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const toast = document.createElement("div");
  toast.id = toastId;
  toast.setAttribute("popover", "manual");
  toast.className = `toast-item${isError ? " is-error" : ""}`;

  const textSpan = document.createElement("span");
  textSpan.textContent = message;

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "toast-close";
  closeBtn.setAttribute("popovertarget", toastId);
  closeBtn.setAttribute("popovertargetaction", "hide");
  closeBtn.setAttribute("aria-label", "Close notification");
  closeBtn.textContent = "✕";

  toast.append(textSpan, closeBtn);
  toastRegion.append(toast);

  const stackOffset = (toastRegion.children.length - 1) * 62;
  toast.style.bottom = `${16 + stackOffset}px`;
  toast.showPopover();

  const removeIfIdle = () => {
    if (!toast.isConnected) return;
    if (toast.contains(document.activeElement)) {
      setTimeout(removeIfIdle, 2000);
      return;
    }
    try {
      toast.hidePopover();
    } catch {
      // ignore
    }
    toast.remove();
  };

  toast.addEventListener("toggle", (e) => {
    if (e.newState === "closed") {
      toast.remove();
    }
  });

  setTimeout(removeIfIdle, 4500);
}

// --- Post-interaction ARIA validation sync (per modern-web-guidance) ---
function initValidationSync() {
  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  };

  const supportsUserInvalid = CSS.supports("selector(:user-invalid)");
  const syncField = (el) => {
    if (!el || !el.matches?.("input, select, textarea")) return;
    const invalid = supportsUserInvalid
      ? el.matches(":user-invalid")
      : el.classList.contains("user-invalid-fallback");
    el.setAttribute("aria-invalid", invalid ? "true" : "false");
    linkError(el, invalid);
  };

  document.querySelectorAll("input, select, textarea").forEach((el) => {
    el.setAttribute("aria-invalid", "false");
  });

  document.addEventListener(
    "blur",
    (e) => {
      if (!supportsUserInvalid && e.target?.checkValidity) {
        e.target.classList.toggle("user-invalid-fallback", !e.target.validity.valid);
      }
      syncField(e.target);
    },
    true
  );

  document.addEventListener("input", (e) => {
    if (!supportsUserInvalid && e.target?.classList?.contains("user-invalid-fallback")) {
      e.target.classList.toggle("user-invalid-fallback", !e.target.validity.valid);
    }
    syncField(e.target);
  });

  document.addEventListener(
    "invalid",
    (e) => {
      if (!supportsUserInvalid && e.target?.classList) {
        e.target.classList.add("user-invalid-fallback");
      }
      syncField(e.target);
    },
    true
  );
}

// --- Dialog light-dismiss fallback for browsers without `closedby` (e.g., Safari) ---
function initDialogLightDismissFallback() {
  if ("closedBy" in HTMLDialogElement.prototype) return;

  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && isOutside(e, dialog)) {
        dialog.close();
      }
    });
  }
}

// --- API helpers ---
async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    const msg = data.errors ? data.errors.join(" ") : data.error || "Something went wrong.";
    throw new Error(msg);
  }
  return data;
}

// --- Rendering ---
function renderStatus(status) {
  currentStatus = status;
  $("header-title").textContent = status.gameTitle || "Emily's Party Plaza";

  const pillRojo = $("pill-rojo");
  if (status.rojoRunning) {
    pillRojo.textContent = "Rojo: Live Syncing!";
    pillRojo.className = "pill pill-ok";
    $("btn-rojo-toggle").textContent = "Stop Live Sync";
  } else if (status.rojoInstalled) {
    pillRojo.textContent = "Rojo: Ready";
    pillRojo.className = "pill pill-warn";
    $("btn-rojo-toggle").textContent = "Start Live Sync";
  } else {
    pillRojo.textContent = "Rojo: Run npm run setup";
    pillRojo.className = "pill pill-warn";
    $("btn-rojo-toggle").textContent = "Start Live Sync";
  }

  const pillStudio = $("pill-studio");
  pillStudio.textContent = status.studioInstalled ? "Roblox Studio: Found" : "Roblox Studio: Not found";
  pillStudio.className = `pill ${status.studioInstalled ? "pill-ok" : "pill-warn"}`;

  $("pill-saves").textContent = `Savepoints: ${status.snapshotCount}`;
}

function renderThemes(activeTheme) {
  const grid = $("theme-grid");
  grid.innerHTML = "";
  for (const theme of THEMES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `theme-card${theme.id === activeTheme ? " is-selected" : ""}`;
    btn.dataset.themeId = theme.id;

    const swatches = document.createElement("span");
    swatches.className = "theme-swatches";
    for (const hex of theme.swatches) {
      const dot = document.createElement("span");
      dot.className = "swatch";
      dot.style.backgroundColor = hex;
      swatches.append(dot);
    }

    const label = document.createElement("span");
    label.textContent = theme.label;

    btn.append(swatches, label);
    btn.addEventListener("click", () => {
      if (!currentConfig) return;
      currentConfig.game.theme = theme.id;
      renderThemes(theme.id);
    });
    grid.append(btn);
  }
}

function renderKnobs(config) {
  $("input-title").value = config.game.title || "";
  $("input-welcome").value = config.world?.hub?.welcomeSign || "";
  renderThemes(config.game.theme || "candy");

  $("input-currency-name").value = config.currency?.name || "Stars";
  $("input-currency-emoji").value = config.currency?.emoji || "⭐";

  $("range-walk").value = config.player.walkSpeed;
  $("out-walk").textContent = String(config.player.walkSpeed);

  $("range-jump").value = config.player.jumpPower;
  $("out-jump").textContent = String(config.player.jumpPower);

  $("range-gravity").value = Math.round(config.game.gravity);
  $("out-gravity").textContent = String(Math.round(config.game.gravity));

  $("range-clock").value = config.game.clockTime;
  $("out-clock").textContent = `${String(config.game.clockTime).padStart(2, "0")}:00`;

  $("input-starter-coins").value = config.player.starterCurrency;
  $("input-trail-color").value = config.player.trailColor || "#FF6BD6";
  $("input-trail-enabled").checked = Boolean(config.player.trailEnabled);

  $("input-mg-enabled").checked = Boolean(config.minigames?.enabled);
  $("input-mg-intermission").value = config.minigames?.intermissionSeconds ?? 18;
  $("input-mg-duration").value = config.minigames?.roundSeconds ?? 25;

  const mgContainer = $("minigame-list");
  mgContainer.innerHTML = "";
  const available = currentStatus?.availableMinigames || ["StarShower", "ColorDrop"];
  const activeSet = new Set(config.minigames?.rotation || []);

  for (const name of available) {
    const label = document.createElement("label");
    label.className = "checkbox-pill";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.value = name;
    cb.checked = activeSet.has(name);
    const span = document.createElement("span");
    span.textContent = name;
    label.append(cb, span);
    mgContainer.append(label);
  }
}

function renderWorldAndShop(config) {
  const npcList = $("npc-list");
  npcList.innerHTML = "";
  for (const npc of config.world.npcs || []) {
    const row = document.createElement("div");
    row.className = "item-row";
    row.innerHTML = `
      <div class="item-meta">
        <span class="swatch" style="background:${npc.shirtColor || "#FF6BD6"}"></span>
        <div>
          <div class="item-title"></div>
          <div class="item-sub"></div>
        </div>
      </div>
      <button type="button" class="btn btn-danger btn-sm">Remove</button>
    `;
    row.querySelector(".item-title").textContent = npc.name;
    row.querySelector(".item-sub").textContent = npc.lines?.[0] || "";
    row.querySelector("button").addEventListener("click", async () => {
      config.world.npcs = config.world.npcs.filter((x) => x.id !== npc.id);
      await saveConfig(`Removed NPC ${npc.name}`);
    });
    npcList.append(row);
  }

  const bounceList = $("bounce-list");
  bounceList.innerHTML = "";
  for (const pad of config.world.bouncePads || []) {
    const row = document.createElement("div");
    row.className = "item-row";
    row.innerHTML = `
      <div class="item-meta">
        <span class="swatch" style="background:${pad.color || "#FF5EC4"}"></span>
        <div>
          <div class="item-title"></div>
          <div class="item-sub"></div>
        </div>
      </div>
      <button type="button" class="btn btn-danger btn-sm">Remove</button>
    `;
    row.querySelector(".item-title").textContent = pad.name || pad.id;
    row.querySelector(".item-sub").textContent = `Power: ${pad.power} • Position: [${pad.position.join(", ")}]`;
    row.querySelector("button").addEventListener("click", async () => {
      config.world.bouncePads = config.world.bouncePads.filter((x) => x.id !== pad.id);
      await saveConfig(`Removed bounce pad ${pad.name || pad.id}`);
    });
    bounceList.append(row);
  }

  const shopList = $("shop-list");
  shopList.innerHTML = "";
  const emoji = config.currency?.emoji || "⭐";
  for (const item of config.shop || []) {
    const row = document.createElement("div");
    row.className = "item-row";
    row.innerHTML = `
      <div class="item-meta">
        <span class="swatch" style="background:${item.color || "#FFE066"}"></span>
        <div>
          <div class="item-title"></div>
          <div class="item-sub"></div>
        </div>
      </div>
      <button type="button" class="btn btn-danger btn-sm">Remove</button>
    `;
    row.querySelector(".item-title").textContent = item.name;
    row.querySelector(".item-sub").textContent = `${item.type.toUpperCase()} • ${emoji} ${item.price}`;
    row.querySelector("button").addEventListener("click", async () => {
      config.shop = config.shop.filter((x) => x.id !== item.id);
      await saveConfig(`Removed shop item ${item.name}`);
    });
    shopList.append(row);
  }
}

function renderSnapshots(snapshots) {
  const list = $("snapshot-list");
  list.innerHTML = "";
  if (!snapshots.length) {
    const li = document.createElement("li");
    li.className = "snapshot-item";
    li.textContent = "No checkpoints yet — save your first checkpoint above!";
    list.append(li);
    return;
  }

  snapshots.forEach((snap, idx) => {
    const li = document.createElement("li");
    li.className = "snapshot-item";

    const info = document.createElement("div");
    const title = document.createElement("div");
    title.className = "item-title";
    title.textContent = `${snap.isSavepoint ? "★ " : ""}${snap.label}`;
    const sub = document.createElement("div");
    sub.className = "item-sub";
    const dateText = snap.timestamp ? new Date(snap.timestamp).toLocaleString() : "";
    sub.textContent = `${snap.shortHash} • ${dateText}${idx === 0 ? " • Current" : ""}`;
    info.append(title, sub);

    li.append(info);
    if (idx > 0) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-secondary btn-sm";
      btn.textContent = "🕰️ Restore";
      btn.addEventListener("click", () => openRestoreDialog(snap));
      li.append(btn);
    }

    list.append(li);
  });
}

function renderSparks() {
  const grid = $("sparks-grid");
  grid.innerHTML = "";
  for (const spark of PROMPT_SPARKS) {
    const card = document.createElement("article");
    card.className = "card spark-card";

    const top = document.createElement("div");
    const badge = document.createElement("span");
    badge.className = "spark-tag";
    badge.textContent = spark.category;
    const heading = document.createElement("h3");
    heading.textContent = spark.title;
    const quote = document.createElement("p");
    quote.className = "spark-quote";
    quote.textContent = `“${spark.prompt}”`;
    top.append(badge, heading, quote);

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn btn-secondary";
    copyBtn.textContent = "📋 Copy Prompt";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(spark.prompt);
        showNotice(`Copied "${spark.title}"! Paste it into your AI helper.`);
      } catch {
        showNotice("Copy failed — select and copy the prompt text directly.", { isError: true });
      }
    });

    card.append(top, copyBtn);
    grid.append(card);
  }
}

// --- Data flow ---
async function refreshAll() {
  const [status, cfgData, snapData] = await Promise.all([
    api("/api/status"),
    api("/api/config"),
    api("/api/snapshots"),
  ]);
  renderStatus(status);
  currentConfig = cfgData.config;
  renderKnobs(currentConfig);
  renderWorldAndShop(currentConfig);
  renderSnapshots(snapData.snapshots);
}

async function saveConfig(saveLabel) {
  try {
    const data = await api("/api/config", {
      method: "PUT",
      body: JSON.stringify({ config: currentConfig, saveLabel }),
    });
    currentConfig = data.config;
    renderKnobs(currentConfig);
    renderWorldAndShop(currentConfig);
    const [status, snapData] = await Promise.all([api("/api/status"), api("/api/snapshots")]);
    renderStatus(status);
    renderSnapshots(snapData.snapshots);
    showNotice("✨ Saved & synced to Roblox! Press Play in Studio to try it!");
  } catch (err) {
    showNotice(err.message, { isError: true });
  }
}

// --- Modal dialogs ---
const restoreDialog = $("restore-dialog");
const setupDialog = $("setup-dialog");

function openRestoreDialog(snap) {
  pendingRestoreHash = snap.hash;
  $("restore-dialog-desc").textContent =
    `Travel back to "${snap.label}" (${snap.shortHash})? Your current world will be automatically backed up first!`;
  restoreDialog.showModal();
}

restoreDialog.addEventListener("close", async () => {
  const choice = restoreDialog.returnValue;
  restoreDialog.returnValue = "";
  const hashToRestore = pendingRestoreHash;
  pendingRestoreHash = null;

  if (choice !== "confirm" || !hashToRestore) return;

  try {
    await api("/api/snapshots/restore", {
      method: "POST",
      body: JSON.stringify({ hash: hashToRestore }),
    });
    await refreshAll();
    showNotice("🕰️ Time Machine restored your checkpoint! Ready to play!");
  } catch (err) {
    showNotice(err.message, { isError: true });
  }
});

// --- Wire up interactions ---
function initTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      for (const other of tabs) {
        const active = other === tab;
        other.setAttribute("aria-selected", String(active));
        other.classList.toggle("is-active", active);
        const panel = $(other.getAttribute("aria-controls"));
        if (panel) panel.hidden = !active;
      }
    });
  });
}

function initFormsAndControls() {
  $("toggle-peek").addEventListener("change", (e) => {
    document.body.classList.toggle("show-peek", e.target.checked);
  });

  $("btn-setup-guide").addEventListener("click", () => {
    setupDialog.showModal();
  });

  $("btn-rojo-toggle").addEventListener("click", async () => {
    try {
      const endpoint = currentStatus?.rojoRunning ? "/api/rojo/stop" : "/api/rojo/start";
      const res = await api(endpoint, { method: "POST" });
      renderStatus(await api("/api/status"));
      showNotice(res.message);
    } catch (err) {
      showNotice(err.message, { isError: true });
    }
  });

  $("btn-rojo-build").addEventListener("click", async () => {
    try {
      const res = await api("/api/rojo/build", { method: "POST" });
      showNotice(res.message);
    } catch (err) {
      showNotice(err.message, { isError: true });
    }
  });

  // Live slider outputs
  $("range-walk").addEventListener("input", (e) => {
    $("out-walk").textContent = e.target.value;
  });
  $("range-jump").addEventListener("input", (e) => {
    $("out-jump").textContent = e.target.value;
  });
  $("range-gravity").addEventListener("input", (e) => {
    $("out-gravity").textContent = e.target.value;
  });
  $("range-clock").addEventListener("input", (e) => {
    $("out-clock").textContent = `${String(e.target.value).padStart(2, "0")}:00`;
  });

  $("knobs-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!e.target.checkValidity()) {
      e.target.reportValidity();
      return;
    }

    currentConfig.game.title = $("input-title").value.trim();
    currentConfig.world.hub.welcomeSign = $("input-welcome").value.trim();
    currentConfig.currency.name = $("input-currency-name").value.trim();
    currentConfig.currency.emoji = $("input-currency-emoji").value.trim() || "⭐";

    currentConfig.player.walkSpeed = Number($("range-walk").value);
    currentConfig.player.jumpPower = Number($("range-jump").value);
    currentConfig.game.gravity = Number($("range-gravity").value);
    currentConfig.game.clockTime = Number($("range-clock").value);
    currentConfig.player.starterCurrency = Number($("input-starter-coins").value) || 0;
    currentConfig.player.trailColor = $("input-trail-color").value;
    currentConfig.player.trailEnabled = $("input-trail-enabled").checked;

    currentConfig.minigames.enabled = $("input-mg-enabled").checked;
    currentConfig.minigames.intermissionSeconds = Number($("input-mg-intermission").value) || 18;
    currentConfig.minigames.roundSeconds = Number($("input-mg-duration").value) || 25;
    currentConfig.minigames.rotation = [
      ...document.querySelectorAll("#minigame-list input:checked"),
    ].map((el) => el.value);

    await saveConfig(`Updated knobs (${currentConfig.game.theme} theme)`);
  });

  $("add-npc-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!e.target.checkValidity()) {
      e.target.reportValidity();
      return;
    }
    const name = $("npc-name").value.trim();
    const line = $("npc-line").value.trim();
    const color = $("npc-color").value;
    const count = (currentConfig.world.npcs || []).length;

    currentConfig.world.npcs.push({
      id: `npc-${Date.now()}`,
      name,
      position: [12 + count * 6, 4, 14],
      shirtColor: color,
      accentColor: "#FFE066",
      lines: [line],
    });
    e.target.reset();
    await saveConfig(`Added NPC ${name}`);
  });

  $("add-bounce-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!e.target.checkValidity()) {
      e.target.reportValidity();
      return;
    }
    const name = $("bounce-name").value.trim();
    const power = Number($("bounce-power").value) || 115;
    const color = $("bounce-color").value;
    const count = (currentConfig.world.bouncePads || []).length;

    currentConfig.world.bouncePads.push({
      id: `bounce-${Date.now()}`,
      name,
      position: [-24 + count * 10, 1.5, 16],
      size: [8, 1.5, 8],
      color,
      power,
    });
    e.target.reset();
    await saveConfig(`Added bounce pad ${name}`);
  });

  $("add-shop-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!e.target.checkValidity()) {
      e.target.reportValidity();
      return;
    }
    const name = $("shop-name").value.trim();
    const type = $("shop-type").value;
    const price = Number($("shop-price").value) || 25;
    const color = $("shop-color").value;
    const description = $("shop-desc").value.trim() || `Fun ${type} unlockable!`;

    const newItem = {
      id: `${type}-${Date.now()}`,
      name,
      description,
      type,
      price,
      color,
    };
    if (type === "speed") newItem.bonus = 14;
    if (type === "jump") newItem.bonus = 24;
    if (type === "pet") newItem.shape = "ball";

    currentConfig.shop.push(newItem);
    e.target.reset();
    await saveConfig(`Added shop item ${name}`);
  });

  $("snapshot-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!e.target.checkValidity()) {
      e.target.reportValidity();
      return;
    }
    const label = $("snapshot-label").value.trim();
    try {
      await api("/api/snapshots", {
        method: "POST",
        body: JSON.stringify({ label }),
      });
      e.target.reset();
      const [status, snapData] = await Promise.all([api("/api/status"), api("/api/snapshots")]);
      renderStatus(status);
      renderSnapshots(snapData.snapshots);
      showNotice(`📸 Saved checkpoint "${label}"!`);
    } catch (err) {
      showNotice(err.message, { isError: true });
    }
  });
}

// Boot
initTabs();
initValidationSync();
initDialogLightDismissFallback();
initFormsAndControls();
renderSparks();
refreshAll().catch((err) => showNotice(`Could not load control panel: ${err.message}`, { isError: true }));
