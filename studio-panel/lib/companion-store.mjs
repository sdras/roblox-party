import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

export function inputError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}
export function requiredText(value, label, max) {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw inputError(`${label} needs between 1 and ${max} characters.`);
  }
  return value.trim();
}
export function createCompanionStore(root) {
  const directory = path.join(root, ".studio");
  function read(name, fallback) {
    const file = path.join(directory, `${name}.json`);
    if (!fs.existsSync(file)) return fallback;
    try { return JSON.parse(fs.readFileSync(file, "utf8")); }
    catch { throw new Error(`Couldn’t read your saved ${name}. Keep .studio/${name}.json and ask for help recovering it.`); }
  }
  function write(name, value) {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const file = path.join(directory, `${name}.json`);
    const temp = `${file}.${randomUUID()}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
    fs.renameSync(temp, file);
    return value;
  }
  return {
    read, write,
    listIdeas: () => read("ideas", []),
    saveIdea(body, id) {
      const ideas = read("ideas", []);
      const title = requiredText(body.title, "Your idea’s title", 80);
      const text = requiredText(body.text, "Your idea", 6000);
      const index = id ? ideas.findIndex(idea => idea.id === id) : -1;
      if (id && index < 0) throw inputError("That idea is no longer in your notebook.", 404);
      if (!id && ideas.length >= 200) throw inputError("Your notebook is full. Remove an old idea to make room.");
      const idea = { id: id || randomUUID(), title, text, updatedAt: new Date().toISOString() };
      if (index >= 0) ideas[index] = idea; else ideas.unshift(idea);
      write("ideas", ideas);
      return idea;
    },
    deleteIdea(id) {
      const ideas = read("ideas", []);
      if (!ideas.some(idea => idea.id === id)) throw inputError("That idea is no longer in your notebook.", 404);
      write("ideas", ideas.filter(idea => idea.id !== id));
    },
  };
}
