// ============================================
// Design-token guard — fails when a stylesheet reads a token that no
// stylesheet defines. Runtime values such as --active-index are ignored; only
// the static design-token namespaces are checked.
// ============================================

import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "src");
const EXTENSIONS = new Set([".css", ".vue"]);
const TOKEN_PREFIXES = [
  "--color-",
  "--font-",
  "--radius-",
  "--space-",
  "--motion-",
  "--ease-",
  "--z-",
];

const DEFINITION = /(--[a-zA-Z0-9-]+)\s*:/g;
const USAGE = /var\(\s*(--[a-zA-Z0-9-]+)/g;

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(path));
    } else if (EXTENSIONS.has(extname(entry.name))) {
      files.push(path);
    }
  }
  return files;
}

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "");
}

function isStaticToken(name) {
  return TOKEN_PREFIXES.some((prefix) => name.startsWith(prefix));
}

const definitions = new Map();
const usages = new Map();
const dangerAliases = [];

for (const file of walk(SRC)) {
  const text = stripComments(readFileSync(file, "utf8"));
  const relativePath = relative(ROOT, file);

  for (const match of text.matchAll(DEFINITION)) {
    const name = match[1];
    if (!isStaticToken(name)) continue;
    definitions.set(name, relativePath);
    if (name === "--color-danger") {
      const value = text
        .slice(match.index + match[0].length)
        .split(";")[0]
        .trim();
      dangerAliases.push({ file: relativePath, value });
    }
  }

  for (const match of text.matchAll(USAGE)) {
    const name = match[1];
    if (!isStaticToken(name)) continue;
    const files = usages.get(name) ?? new Set();
    files.add(relativePath);
    usages.set(name, files);
  }
}

const problems = [];

for (const [name, files] of [...usages].toSorted(([a], [b]) => a.localeCompare(b))) {
  if (definitions.has(name)) continue;
  problems.push(`${name} is used in ${[...files].join(", ")} but never defined`);
}

const retiredReds = [...definitions.keys()].filter((name) => name.startsWith("--color-red-"));
if (retiredReds.length > 0) {
  problems.push(
    `retired red tokens are still defined: ${retiredReds.join(", ")}; use --color-negative-* instead`,
  );
}

const danger = dangerAliases[0];
if (!danger) {
  problems.push("--color-danger is missing; alias it to --color-negative");
} else if (danger.value !== "var(--color-negative)") {
  problems.push(
    `--color-danger in ${danger.file} must stay an alias of --color-negative (found ${danger.value})`,
  );
}

if (problems.length > 0) {
  console.error("Design-token check failed:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exitCode = 1;
} else {
  console.log(
    `Design-token check passed: ${definitions.size} tokens defined, ${usages.size} referenced.`,
  );
}
