import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateGameConfig } from "./lib/config-validator.mjs";
import { checkToolVersion, runCommand } from "./lib/exec.mjs";
import { getConfigPath, getProjectPath, REPO_ROOT } from "./lib/paths.mjs";

function walkFiles(dir, ext) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, ext));
    } else if (entry.name.endsWith(ext)) {
      results.push(full);
    }
  }
  return results;
}

function stripLuauCommentsAndStrings(source) {
  let out = "";
  let i = 0;
  while (i < source.length) {
    // Long block comment --[=*[ ... ]=*]
    const blockComment = source.slice(i).match(/^--\[(=*)\[/);
    if (blockComment) {
      const closing = `]${blockComment[1]}]`;
      const end = source.indexOf(closing, i + blockComment[0].length);
      i = end === -1 ? source.length : end + closing.length;
      out += " ";
      continue;
    }
    // Single-line comment --
    if (source.startsWith("--", i)) {
      const end = source.indexOf("\n", i + 2);
      i = end === -1 ? source.length : end;
      continue;
    }
    // Long bracket string [=*[ ... ]=*]
    const longStr = source.slice(i).match(/^\[(=*)\[/);
    if (longStr) {
      const closing = `]${longStr[1]}]`;
      const end = source.indexOf(closing, i + longStr[0].length);
      i = end === -1 ? source.length : end + closing.length;
      out += '""';
      continue;
    }
    // Quoted strings "...", '...', or backtick strings `...`
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i += 1;
      while (i < source.length && source[i] !== ch) {
        if (source[i] === "\\") i += 2;
        else i += 1;
      }
      i += 1;
      out += '""';
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

const INLINE_IF_PRECEDERS = new Set([
  "=",
  "(",
  "[",
  "{",
  ",",
  "+",
  "-",
  "*",
  "/",
  "//",
  "%",
  "^",
  "..",
  "==",
  "~=",
  "<",
  ">",
  "<=",
  ">=",
  "return",
  "and",
  "or",
  "not",
]);

export function checkLuauBlockBalance(source) {
  const cleaned = stripLuauCommentsAndStrings(source);
  const tokens =
    cleaned.match(
      /==|~=|<=|>=|\.\.|\/\/|""|\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|[=+\-*/%^<>(){}\[\],;.:]/g
    ) || [];
  let depth = 0;
  // Track open `if` constructs: "block" (needs `end`) or "inline" (Luau if-then-else expression)
  const ifStack = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : null;
    const isFieldAccess = prev === "." || prev === ":";

    if (isFieldAccess) {
      continue;
    }

    if (tok === "function") {
      depth += 1;
    } else if (tok === "do") {
      depth += 1;
    } else if (tok === "if") {
      const topIf = ifStack[ifStack.length - 1];
      const isInline =
        (prev !== null && INLINE_IF_PRECEDERS.has(prev)) ||
        (prev === "then" && topIf === "inline") ||
        (prev === "else" && topIf === "inline") ||
        (prev === "elseif" && topIf === "inline");
      ifStack.push(isInline ? "inline" : "block");
    } else if (tok === "then") {
      const topIf = ifStack[ifStack.length - 1];
      if (topIf === "block") {
        depth += 1;
        // Mark this block-if as counted so any `elseif ... then` does not double-count
        ifStack[ifStack.length - 1] = "block-counted";
      }
    } else if (tok === "else") {
      if (ifStack[ifStack.length - 1] === "inline") {
        ifStack.pop();
      }
    } else if (tok === "repeat") {
      depth += 1;
    } else if (tok === "until") {
      depth -= 1;
    } else if (tok === "end") {
      depth -= 1;
      if (ifStack[ifStack.length - 1] === "block-counted" || ifStack[ifStack.length - 1] === "block") {
        ifStack.pop();
      }
    }
  }

  return depth;
}

export function extractDefinedTags(tagsSource) {
  const tags = new Set();
  const re = /([A-Za-z0-9_]+)\s*=\s*"([A-Za-z0-9_]+)"/g;
  let match;
  while ((match = re.exec(tagsSource)) !== null) {
    tags.add(match[1]);
  }
  return tags;
}

export function validateProject(root = REPO_ROOT) {
  const errors = [];
  const warnings = [];

  // 1. Validate GameConfig.json
  const configPath = getConfigPath(root);
  let config = null;
  if (!fs.existsSync(configPath)) {
    errors.push("Missing src/shared/GameConfig.json.");
  } else {
    try {
      config = JSON.parse(fs.readFileSync(configPath, "utf8"));
      const configCheck = validateGameConfig(config);
      if (!configCheck.valid) {
        for (const err of configCheck.errors) {
          errors.push(`GameConfig.json: ${err}`);
        }
      }
    } catch (err) {
      errors.push(`GameConfig.json is not valid JSON: ${err.message}`);
    }
  }

  // 2. Validate default.project.json paths
  const projectPath = getProjectPath(root);
  if (!fs.existsSync(projectPath)) {
    errors.push("Missing default.project.json.");
  } else {
    try {
      const project = JSON.parse(fs.readFileSync(projectPath, "utf8"));
      const checkTree = (node, trail = "tree") => {
        if (!node || typeof node !== "object") return;
        if (typeof node.$path === "string") {
          const resolved = path.join(root, node.$path);
          if (!fs.existsSync(resolved)) {
            errors.push(`default.project.json (${trail}): $path "${node.$path}" does not exist.`);
          }
        }
        for (const [k, v] of Object.entries(node)) {
          if (!k.startsWith("$") && typeof v === "object") {
            checkTree(v, `${trail}.${k}`);
          }
        }
      };
      checkTree(project.tree);
    } catch (err) {
      errors.push(`default.project.json is not valid JSON: ${err.message}`);
    }
  }

  // 3. Validate Tags.luau & tag references across all .luau files
  const tagsFile = path.join(root, "src", "shared", "Tags.luau");
  const definedTags = fs.existsSync(tagsFile)
    ? extractDefinedTags(fs.readFileSync(tagsFile, "utf8"))
    : new Set();

  const luauFiles = walkFiles(path.join(root, "src"), ".luau");
  if (luauFiles.length === 0) {
    errors.push("No .luau files found in src/.");
  }

  const sharedModules = new Set(
    walkFiles(path.join(root, "src", "shared"), ".luau").map((f) =>
      path.basename(f, ".luau")
    )
  );
  if (fs.existsSync(configPath)) {
    sharedModules.add("GameConfig");
  }

  const minigameDir = path.join(root, "src", "server", "Minigames");
  const availableMinigames = new Set(
    walkFiles(minigameDir, ".luau").map((f) => path.basename(f, ".luau"))
  );

  // Check rotation entries in GameConfig.json exist as modules
  if (config?.minigames?.rotation) {
    for (const mgName of config.minigames.rotation) {
      if (!availableMinigames.has(mgName)) {
        errors.push(
          `GameConfig.json lists minigame "${mgName}" in rotation, but src/server/Minigames/${mgName}.luau does not exist.`
        );
      }
    }
  }

  for (const file of luauFiles) {
    const rel = path.relative(root, file);
    const content = fs.readFileSync(file, "utf8");

    // Check Tags.<Key> references
    const tagRefRe = /\bTags\.([A-Za-z0-9_]+)/g;
    let m;
    while ((m = tagRefRe.exec(content)) !== null) {
      if (!definedTags.has(m[1])) {
        errors.push(`${rel}: references unknown tag Tags.${m[1]} (not in src/shared/Tags.luau).`);
      }
    }

    // Check PartyKit:WaitForChild("<Name>") references
    const pkRefRe = /PartyKit:WaitForChild\("([A-Za-z0-9_]+)"\)/g;
    while ((m = pkRefRe.exec(content)) !== null) {
      if (!sharedModules.has(m[1])) {
        errors.push(`${rel}: requires PartyKit.${m[1]}, which does not exist in src/shared/.`);
      }
    }

    // Check basic parentheses/brace/bracket balance (after stripping comments/strings)
    const stripped = stripLuauCommentsAndStrings(content);
    let parens = 0;
    let braces = 0;
    let brackets = 0;
    for (const ch of stripped) {
      if (ch === "(") parens++;
      else if (ch === ")") parens--;
      else if (ch === "{") braces++;
      else if (ch === "}") braces--;
      else if (ch === "[") brackets++;
      else if (ch === "]") brackets--;
    }
    if (parens !== 0 || braces !== 0 || brackets !== 0) {
      errors.push(`${rel}: unbalanced delimiters (parens=${parens}, braces=${braces}, brackets=${brackets}).`);
    }

    const blockBalance = checkLuauBlockBalance(content);
    if (blockBalance !== 0) {
      errors.push(
        `${rel}: unbalanced Luau blocks (balance=${blockBalance > 0 ? `+${blockBalance} missing 'end'` : `${blockBalance} extra 'end'`}).`
      );
    }
  }

  // 4. Optional external Roblox linters (if Rokit tools are installed)
  const selene = checkToolVersion("selene");
  if (selene.installed) {
    const res = runCommand("selene", ["src"], { cwd: root });
    if (!res.ok) {
      errors.push(`Selene lint issues:\n${res.stdout || res.stderr}`);
    }
  } else {
    warnings.push("Selene not installed yet (run `npm run setup` on Emily's computer to enable full Luau linting).");
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    checkedLuauFiles: luauFiles.length,
    availableMinigames: [...availableMinigames],
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const result = validateProject(REPO_ROOT);

  if (result.ok) {
    console.log(`✅ Validation passed! (${result.checkedLuauFiles} Luau files checked, ${result.availableMinigames.length} minigames ready)`);
  } else {
    console.error("❌ Validation found issues:\n");
    for (const err of result.errors) {
      console.error(`  • ${err}`);
    }
    process.exitCode = 1;
  }

  for (const warn of result.warnings) {
    console.log(`ℹ️  ${warn}`);
  }
}
