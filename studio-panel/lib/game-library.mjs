import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getConfigPath } from "../../scripts/lib/paths.mjs";
import { createSnapshot } from "../../scripts/snapshot.mjs";
import { validateProject } from "../../scripts/validate.mjs";
import { inputError, requiredText } from "./companion-store.mjs";
import { createTemplateConfig, GAME_TEMPLATES } from "./game-templates.mjs";

const VALID_TEMPLATE_IDS = new Set(GAME_TEMPLATES.map((t) => t.id));

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function copyDirClean(sourceDir, targetDir) {
  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(targetDir), { recursive: true });
  fs.cpSync(sourceDir, targetDir, { recursive: true });
}

function trySnapshot(label, root) {
  try {
    return createSnapshot(label, { root });
  } catch (err) {
    if (err.message.includes("staged changes outside")) {
      throw inputError(err.message, 409);
    }
    return null;
  }
}

export function createGameLibrary(root, store) {
  const gamesDir = path.join(root, ".studio", "games");
  const srcDir = path.join(root, "src");

  function gameSrcDir(id) {
    return path.join(gamesDir, id, "src");
  }

  function readActiveConfig() {
    return readJson(getConfigPath(root));
  }

  function ensureManifest() {
    let manifest = store.read("games", null);
    if (manifest && Array.isArray(manifest.games) && manifest.games.length > 0 && manifest.activeId) {
      return manifest;
    }

    const activeConfig = readActiveConfig();
    const id = randomUUID();
    const now = new Date().toISOString();
    manifest = {
      activeId: id,
      games: [
        {
          id,
          name: activeConfig.game?.title || "Emily's Party Plaza",
          theme: activeConfig.game?.theme || "candy",
          template: "party-plaza",
          createdAt: now,
          updatedAt: now,
        },
      ],
    };
    copyDirClean(srcDir, gameSrcDir(id));
    store.write("games", manifest);
    return manifest;
  }

  function saveCurrentGameToArchive(manifest) {
    const current = manifest.games.find((g) => g.id === manifest.activeId);
    if (!current) return;
    const cfg = readActiveConfig();
    current.name = cfg.game?.title || current.name;
    current.theme = cfg.game?.theme || current.theme;
    current.updatedAt = new Date().toISOString();
    copyDirClean(srcDir, gameSrcDir(current.id));
  }

  function syncActiveGameMetadata() {
    const manifest = ensureManifest();
    saveCurrentGameToArchive(manifest);
    store.write("games", manifest);
    return manifest;
  }

  function listGames() {
    const manifest = ensureManifest();
    const current = manifest.games.find((g) => g.id === manifest.activeId);
    if (current && fs.existsSync(getConfigPath(root))) {
      const cfg = readActiveConfig();
      const nextName = cfg.game?.title || current.name;
      const nextTheme = cfg.game?.theme || current.theme;
      if (current.name !== nextName || current.theme !== nextTheme) {
        current.name = nextName;
        current.theme = nextTheme;
        current.updatedAt = new Date().toISOString();
        store.write("games", manifest);
      }
    }
    return {
      activeId: manifest.activeId,
      games: manifest.games,
      templates: GAME_TEMPLATES,
    };
  }

  function createGame({ title, template = "party-plaza" } = {}) {
    const cleanTitle = requiredText(title, "Game name", 60);
    if (!VALID_TEMPLATE_IDS.has(template)) {
      throw inputError("Choose one of the starter game templates.");
    }

    const manifest = ensureManifest();
    if (manifest.games.length >= 30) {
      throw inputError("You have 30 saved games already. Remove an old one before creating another.");
    }

    // 1. Safely checkpoint and archive the current game before swapping src/
    trySnapshot(`Before creating game "${cleanTitle}"`, root);
    saveCurrentGameToArchive(manifest);

    // 2. Prepare new game config and copy core PartyKit Luau files
    const newId = randomUUID();
    const newArchiveSrc = gameSrcDir(newId);
    copyDirClean(srcDir, newArchiveSrc);

    const newConfig = createTemplateConfig(template, cleanTitle);
    const availableMinigames = fs.existsSync(path.join(newArchiveSrc, "server", "Minigames"))
      ? fs
          .readdirSync(path.join(newArchiveSrc, "server", "Minigames"))
          .filter((f) => f.endsWith(".luau"))
          .map((f) => f.replace(/\.luau$/, ""))
      : [];
    newConfig.minigames.rotation = newConfig.minigames.rotation.filter((name) =>
      availableMinigames.includes(name)
    );

    fs.writeFileSync(
      path.join(newArchiveSrc, "shared", "GameConfig.json"),
      `${JSON.stringify(newConfig, null, 2)}\n`,
      "utf8"
    );

    // 3. Activate the new game in src/
    copyDirClean(newArchiveSrc, srcDir);
    const validation = validateProject(root);
    if (!validation.ok) {
      // Roll back cleanly if anything unexpected happened
      copyDirClean(gameSrcDir(manifest.activeId), srcDir);
      throw new Error(`Could not create game: ${validation.errors.join(" ")}`);
    }

    const now = new Date().toISOString();
    const entry = {
      id: newId,
      name: cleanTitle,
      theme: newConfig.game.theme,
      template,
      createdAt: now,
      updatedAt: now,
    };
    manifest.games.unshift(entry);
    manifest.activeId = newId;
    store.write("games", manifest);
    trySnapshot(`Created new game: ${cleanTitle}`, root);

    return {
      game: entry,
      activeId: manifest.activeId,
      games: manifest.games,
      config: newConfig,
    };
  }

  function switchGame(id) {
    const manifest = ensureManifest();
    const target = manifest.games.find((g) => g.id === id);
    if (!target) {
      throw inputError("That game was not found in your library.", 404);
    }
    if (manifest.activeId === id) {
      return {
        activeId: manifest.activeId,
        games: manifest.games,
        config: readActiveConfig(),
      };
    }

    const targetSrc = gameSrcDir(id);
    if (!fs.existsSync(targetSrc)) {
      throw inputError("That game's saved files are missing.", 404);
    }

    trySnapshot(`Before switching to "${target.name}"`, root);
    saveCurrentGameToArchive(manifest);

    copyDirClean(targetSrc, srcDir);
    manifest.activeId = id;
    target.updatedAt = new Date().toISOString();
    store.write("games", manifest);
    trySnapshot(`Switched to game: ${target.name}`, root);

    return {
      activeId: manifest.activeId,
      games: manifest.games,
      config: readActiveConfig(),
    };
  }

  function renameGame(id, title) {
    const cleanTitle = requiredText(title, "Game name", 60);
    const manifest = ensureManifest();
    const target = manifest.games.find((g) => g.id === id);
    if (!target) {
      throw inputError("That game was not found in your library.", 404);
    }

    target.name = cleanTitle;
    target.updatedAt = new Date().toISOString();

    if (manifest.activeId === id) {
      const cfg = readActiveConfig();
      cfg.game.title = cleanTitle;
      fs.writeFileSync(getConfigPath(root), `${JSON.stringify(cfg, null, 2)}\n`, "utf8");
      copyDirClean(srcDir, gameSrcDir(id));
      trySnapshot(`Renamed game to "${cleanTitle}"`, root);
    } else {
      const archivedCfgPath = path.join(gameSrcDir(id), "shared", "GameConfig.json");
      if (fs.existsSync(archivedCfgPath)) {
        const cfg = readJson(archivedCfgPath);
        cfg.game.title = cleanTitle;
        fs.writeFileSync(archivedCfgPath, `${JSON.stringify(cfg, null, 2)}\n`, "utf8");
      }
    }

    store.write("games", manifest);
    return {
      game: target,
      activeId: manifest.activeId,
      games: manifest.games,
      config: readActiveConfig(),
    };
  }

  function deleteGame(id) {
    const manifest = ensureManifest();
    const target = manifest.games.find((g) => g.id === id);
    if (!target) {
      throw inputError("That game was not found in your library.", 404);
    }
    if (manifest.games.length <= 1) {
      throw inputError("You need to keep at least one game in your studio.");
    }

    if (manifest.activeId === id) {
      const fallback = manifest.games.find((g) => g.id !== id);
      switchGame(fallback.id);
    }

    const updated = ensureManifest();
    updated.games = updated.games.filter((g) => g.id !== id);
    store.write("games", updated);
    fs.rmSync(path.join(gamesDir, id), { recursive: true, force: true });

    return {
      activeId: updated.activeId,
      games: updated.games,
      config: readActiveConfig(),
    };
  }

  return {
    listGames,
    createGame,
    switchGame,
    renameGame,
    deleteGame,
    syncActiveGameMetadata,
  };
}
