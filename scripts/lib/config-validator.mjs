export const VALID_THEMES = ["candy", "space", "forest", "sunset", "neon"];
export const VALID_SHOP_TYPES = ["trail", "speed", "jump", "pet"];
export const VALID_MOTIONS = ["static", "moving", "spinning"];

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

function isNumberInRange(value, min, max) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function isVec3(value) {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((n) => typeof n === "number" && Number.isFinite(n))
  );
}

function isHexColor(value) {
  return typeof value === "string" && HEX_RE.test(value);
}

export function validateGameConfig(config) {
  const errors = [];

  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return { valid: false, errors: ["GameConfig.json must be a JSON object."] };
  }

  // game
  if (!config.game || typeof config.game !== "object") {
    errors.push("Missing 'game' section.");
  } else {
    if (typeof config.game.title !== "string" || config.game.title.trim().length === 0) {
      errors.push("game.title must be a non-empty name for the game.");
    }
    if (!VALID_THEMES.includes(config.game.theme)) {
      errors.push(`game.theme must be one of: ${VALID_THEMES.join(", ")}.`);
    }
    if (!isNumberInRange(config.game.clockTime, 0, 24)) {
      errors.push("game.clockTime must be a number between 0 and 24.");
    }
    if (!isNumberInRange(config.game.gravity, 20, 400)) {
      errors.push("game.gravity must be a number between 20 and 400.");
    }
  }

  // player
  if (!config.player || typeof config.player !== "object") {
    errors.push("Missing 'player' section.");
  } else {
    if (!isNumberInRange(config.player.walkSpeed, 8, 80)) {
      errors.push("player.walkSpeed must be between 8 and 80.");
    }
    if (!isNumberInRange(config.player.jumpPower, 20, 200)) {
      errors.push("player.jumpPower must be between 20 and 200.");
    }
    if (!isNumberInRange(config.player.starterCurrency, 0, 100000)) {
      errors.push("player.starterCurrency must be between 0 and 100000.");
    }
    if (typeof config.player.trailEnabled !== "boolean") {
      errors.push("player.trailEnabled must be true or false.");
    }
    if (!isHexColor(config.player.trailColor)) {
      errors.push("player.trailColor must be a 6-digit hex color like #FF6BD6.");
    }
  }

  // currency
  if (!config.currency || typeof config.currency !== "object") {
    errors.push("Missing 'currency' section.");
  } else {
    if (typeof config.currency.name !== "string" || config.currency.name.trim().length === 0) {
      errors.push("currency.name must be a non-empty word like 'Stars'.");
    }
  }

  // world
  if (!config.world || typeof config.world !== "object") {
    errors.push("Missing 'world' section.");
  } else {
    const hub = config.world.hub;
    if (!hub || typeof hub !== "object") {
      errors.push("Missing 'world.hub' section.");
    } else {
      if (!isNumberInRange(hub.size, 30, 300)) {
        errors.push("world.hub.size must be between 30 and 300.");
      }
      if (!isHexColor(hub.floorColor)) {
        errors.push("world.hub.floorColor must be a hex color like #FFF0FA.");
      }
      if (!isHexColor(hub.accentColor)) {
        errors.push("world.hub.accentColor must be a hex color like #FF6BD6.");
      }
    }

    const checkListIds = (list, label, extraCheck) => {
      if (list === undefined) return;
      if (!Array.isArray(list)) {
        errors.push(`world.${label} must be a list.`);
        return;
      }
      const seen = new Set();
      list.forEach((item, i) => {
        if (!item || typeof item !== "object") {
          errors.push(`world.${label}[${i}] must be an object.`);
          return;
        }
        if (typeof item.id !== "string" || item.id.trim().length === 0) {
          errors.push(`world.${label}[${i}] needs a non-empty 'id'.`);
        } else if (seen.has(item.id)) {
          errors.push(`Duplicate id '${item.id}' in world.${label}.`);
        } else {
          seen.add(item.id);
        }
        if (!isVec3(item.position)) {
          errors.push(`world.${label}[${i}].position must be [x, y, z] numbers.`);
        }
        if (item.color !== undefined && !isHexColor(item.color)) {
          errors.push(`world.${label}[${i}].color must be a hex color like #FF6BD6.`);
        }
        if (extraCheck) extraCheck(item, i);
      });
    };

    checkListIds(config.world.platforms, "platforms", (item, i) => {
      if (!isVec3(item.size)) {
        errors.push(`world.platforms[${i}].size must be [x, y, z] numbers.`);
      }
      if (item.motion !== undefined && !VALID_MOTIONS.includes(item.motion)) {
        errors.push(`world.platforms[${i}].motion must be one of: ${VALID_MOTIONS.join(", ")}.`);
      }
      if (item.moveOffset !== undefined && !isVec3(item.moveOffset)) {
        errors.push(`world.platforms[${i}].moveOffset must be [x, y, z] numbers.`);
      }
      if (item.moveSpeed !== undefined && !isNumberInRange(item.moveSpeed, 0.1, 20)) {
        errors.push(`world.platforms[${i}].moveSpeed must be between 0.1 and 20.`);
      }
      if (item.spinSpeed !== undefined && !isNumberInRange(item.spinSpeed, -20, 20)) {
        errors.push(`world.platforms[${i}].spinSpeed must be between -20 and 20.`);
      }
    });

    checkListIds(config.world.bouncePads, "bouncePads", (item, i) => {
      if (!isNumberInRange(item.power, 20, 260)) {
        errors.push(`world.bouncePads[${i}].power must be between 20 and 260.`);
      }
      if (item.size !== undefined && !isVec3(item.size)) {
        errors.push(`world.bouncePads[${i}].size must be [x, y, z] numbers.`);
      }
    });

    checkListIds(config.world.speedPads, "speedPads", (item, i) => {
      if (!isNumberInRange(item.boostSpeed, 16, 120)) {
        errors.push(`world.speedPads[${i}].boostSpeed must be between 16 and 120.`);
      }
      if (item.duration !== undefined && !isNumberInRange(item.duration, 0.5, 60)) {
        errors.push(`world.speedPads[${i}].duration must be between 0.5 and 60.`);
      }
      if (item.size !== undefined && !isVec3(item.size)) {
        errors.push(`world.speedPads[${i}].size must be [x, y, z] numbers.`);
      }
    });

    checkListIds(config.world.collectibles, "collectibles", (item, i) => {
      if (!isNumberInRange(item.value, 1, 1000)) {
        errors.push(`world.collectibles[${i}].value must be between 1 and 1000.`);
      }
      if (item.respawnSeconds !== undefined && !isNumberInRange(item.respawnSeconds, 0.5, 300)) {
        errors.push(`world.collectibles[${i}].respawnSeconds must be between 0.5 and 300.`);
      }
    });

    checkListIds(config.world.checkpoints, "checkpoints", (item, i) => {
      if (!isNumberInRange(item.order, 1, 999)) {
        errors.push(`world.checkpoints[${i}].order must be a positive number.`);
      }
    });

    checkListIds(config.world.portals, "portals", (item, i) => {
      if (!isVec3(item.targetPosition)) {
        errors.push(`world.portals[${i}].targetPosition must be [x, y, z] numbers.`);
      }
    });

    checkListIds(config.world.npcs, "npcs", (item, i) => {
      if (typeof item.name !== "string" || item.name.trim().length === 0) {
        errors.push(`world.npcs[${i}].name must be a non-empty name.`);
      }
      if (
        !Array.isArray(item.lines) ||
        item.lines.length === 0 ||
        item.lines.some((line) => typeof line !== "string" || line.trim().length === 0)
      ) {
        errors.push(`world.npcs[${i}].lines must contain at least one non-empty line of dialog.`);
      }
      if (item.shirtColor !== undefined && !isHexColor(item.shirtColor)) {
        errors.push(`world.npcs[${i}].shirtColor must be a hex color.`);
      }
      if (item.accentColor !== undefined && !isHexColor(item.accentColor)) {
        errors.push(`world.npcs[${i}].accentColor must be a hex color.`);
      }
    });
  }

  // shop
  if (!Array.isArray(config.shop)) {
    errors.push("shop must be a list of items.");
  } else {
    const seenShop = new Set();
    config.shop.forEach((item, i) => {
      if (!item || typeof item !== "object") {
        errors.push(`shop[${i}] must be an object.`);
        return;
      }
      if (typeof item.id !== "string" || item.id.trim().length === 0) {
        errors.push(`shop[${i}] needs a non-empty 'id'.`);
      } else if (seenShop.has(item.id)) {
        errors.push(`Duplicate shop item id '${item.id}'.`);
      } else {
        seenShop.add(item.id);
      }
      if (typeof item.name !== "string" || item.name.trim().length === 0) {
        errors.push(`shop[${i}].name must be non-empty.`);
      }
      if (!VALID_SHOP_TYPES.includes(item.type)) {
        errors.push(`shop[${i}].type must be one of: ${VALID_SHOP_TYPES.join(", ")}.`);
      }
      if (!isNumberInRange(item.price, 0, 100000)) {
        errors.push(`shop[${i}].price must be between 0 and 100000.`);
      }
      if (!isHexColor(item.color)) {
        errors.push(`shop[${i}].color must be a hex color like #FF6BD6.`);
      }
      if (item.secondaryColor !== undefined && !isHexColor(item.secondaryColor)) {
        errors.push(`shop[${i}].secondaryColor must be a hex color.`);
      }
      if (item.bonus !== undefined && !isNumberInRange(item.bonus, 1, 200)) {
        errors.push(`shop[${i}].bonus must be between 1 and 200.`);
      }
      if (item.shape !== undefined && (typeof item.shape !== "string" || item.shape.trim().length === 0)) {
        errors.push(`shop[${i}].shape must be a non-empty string.`);
      }
    });
  }

  // minigames
  if (!config.minigames || typeof config.minigames !== "object") {
    errors.push("Missing 'minigames' section.");
  } else {
    if (typeof config.minigames.enabled !== "boolean") {
      errors.push("minigames.enabled must be true or false.");
    }
    if (!isNumberInRange(config.minigames.intermissionSeconds, 3, 300)) {
      errors.push("minigames.intermissionSeconds must be between 3 and 300.");
    }
    if (!isNumberInRange(config.minigames.roundSeconds, 5, 300)) {
      errors.push("minigames.roundSeconds must be between 5 and 300.");
    }
    if (!Array.isArray(config.minigames.rotation)) {
      errors.push("minigames.rotation must be a list of minigame names.");
    }
    if (
      config.minigames.winReward !== undefined &&
      !isNumberInRange(config.minigames.winReward, 0, 10000)
    ) {
      errors.push("minigames.winReward must be between 0 and 10000.");
    }
    if (
      config.minigames.participationReward !== undefined &&
      !isNumberInRange(config.minigames.participationReward, 0, 10000)
    ) {
      errors.push("minigames.participationReward must be between 0 and 10000.");
    }
  }

  return { valid: errors.length === 0, errors };
}
