#!/usr/bin/env node

/*
 * The MCP server starts before the CLI does, and deliberately.
 *
 * An agent spawns the server once per session, and this file's own
 * dependencies — fs-extra and yargs — cost about 70ms to load and are of no
 * use to a JSON-RPC loop. Routing here first takes the server's start-up down
 * to roughly what an empty Node process costs. A top-level `return` is valid
 * in CommonJS, where a module body is already wrapped in a function.
 *
 * Only bare `mcp` is the server. Anything with a word after it — `install`,
 * or a misspelling of it — is the CLI's business and falls through, so that a
 * typo gets an answer instead of silently becoming a server waiting on stdin.
 */
if (process.argv[2] === "mcp" && !process.argv.slice(3).some((arg) => !arg.startsWith("-"))) {
  // From here stdout carries JSON-RPC; nothing else may write to it.
  require("./tools/mcp/server.cjs").main();
  return;
}

const fs = require("fs-extra");
const path = require("path");
const crypto = require("crypto");
const yargs = require("yargs/yargs");
const { hideBin } = require("yargs/helpers");
const ui = require("./tools/ui.cjs");
const native = require("./tools/native.cjs");

// Configuration
const CONFIG = {
  legacyComponents: [
    "Card",
    "Select",
    "SideBar",
    "MultiSelect",
    "Button",
    "DatePicker",
    "Checkbox",
    "DarkMode",
    "Dialog",
    "Input",
    "Modal",
    "Spinner",
    "Toast",
    "Tabs",
    "Uploader",
    "FormRenderer",
    "MaterialInput",
    "TextArea",
    "ContextMenu",
    "Navbar",
    "DataGrid",
    "BreadCrumb",
    "Bargraph",
    "UsePaginatedData",
    "UseUploader",
  ],
  components: [
    "DataGrid",
    "Combobox",
    "DatePicker",
    "Toaster",
    "FileUploader",
    "Dialog",
    "Input",
    "Modal",
    "Textarea",
    "Button",
    "Breadcrumb",
    "Checkbox",
    "Tabs",
    "Spinner",
    "Menu",
    "Tooltip",
    "Popover",
    "Card",
    "Skeleton",
    "NumberInput",
    "RadioGroup",
    "Switch",
    "Accordion",
    "Alert",
    "Avatar",
    "Badge",
    "Progress",
  ],
  // Folder names that are not simply the lowercased component name.
  folders: {
    DataGrid: "data-grid",
    DatePicker: "date-picker",
    FileUploader: "file-uploader",
    NumberInput: "number-input",
    RadioGroup: "radio-group",
  },
  // Define component dependencies
  dependencies: {
    FormRenderer: ["Select", "MultiSelect", "Input", "DatePicker"],
  },
  docs: "https://kit.gramproindia.com/",
};

const { version: PACKAGE_VERSION } = require("./package.json");

const LEGACY_SOURCE_PATH = path.join(__dirname, "source", "legacy-components");
const SOURCE_PATH = path.join(__dirname, "source", "components");

/** The folder name components are copied into, inside the host project. */
const COMPONENT_DIR = "component-lib";

const SKIP_DIRS = new Set([
  "node_modules", ".git", ".next", ".turbo", "dist", "build", "out", "coverage",
]);

/**
 * A previous install, recognised by the barrel every install writes.
 *
 * This is what remembers `--dest`: rather than leaving a config file in
 * someone's project, the components are found where they already are. An
 * ambiguous answer is no answer, so two of them fall through to the default
 * and the author can say which with `--dest`.
 */
const findExistingDest = (platform = "web") => {
  // Each platform's install leaves its own marker: gbs.css on the web, the
  // theme file on native. A monorepo with both finds the one it is adding to.
  const marker = platform === "native" ? native.THEME_FILE : native.CSS_BARREL;
  const found = [];

  const walk = (dir, depth) => {
    if (depth > 3 || found.length > 1) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // Unreadable directory: not somewhere we would have installed.
    }
    if (entries.some((entry) => entry.isFile() && entry.name === marker)) {
      found.push(dir);
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory() && !SKIP_DIRS.has(entry.name) && !entry.name.startsWith(".")) {
        walk(path.join(dir, entry.name), depth + 1);
      }
    }
  };

  walk(process.cwd(), 0);
  return found.length === 1 ? found[0] : null;
};

/**
 * Where to put the components in the project being worked on.
 *
 * `--dest` wins. Otherwise an install already here wins, so a second run
 * lands beside the first wherever its author put it. Failing that the
 * project's own layout decides: a project with `src/` gets `src/`, because
 * dropping a sibling of `src/` at the root is nobody's convention.
 */
const resolveDestPath = (requested, platform = "web") => {
  if (requested) return path.resolve(process.cwd(), requested);

  const existing = findExistingDest(platform);
  if (existing) return existing;

  return fs.existsSync(path.join(process.cwd(), "src"))
    ? path.join(process.cwd(), "src", COMPONENT_DIR)
    : path.join(process.cwd(), COMPONENT_DIR);
};

/**
 * The agent skill. It teaches a coding agent how to use these components, so it
 * belongs at the root of the project being worked on, not in component-lib.
 */
// GRAMPRO_KIT_SKILL_SOURCE is for the CLI's own tests: a fixture .gbs folder.
const SKILL_SOURCE_PATH = process.env.GRAMPRO_KIT_SKILL_SOURCE || path.join(__dirname, ".gbs");
const SKILL_DEST_DIR = ".gbs";
const SKILL_NAME = "gbs-components";

/**
 * Agents we can write a copy of the skill for. Each looks in its own place and
 * none of them reads `.gbs`, which stays the canonical copy either way.
 */
const SKILL_TARGETS = ["claude", "codex", "antigravity"];

/** Codex reads one always-on file the project usually maintains by hand, so we
 *  own a marked block inside it and never touch a line outside. */
const AGENTS_FILE = "AGENTS.md";
const BLOCK_START = "<!-- @grampro/kit:start -->";
const BLOCK_END = "<!-- @grampro/kit:end -->";

/**
 * One skill per platform. A React Native project gets gbs-native; a monorepo
 * can have both. Each has its own AGENTS.md block, so they sit side by side.
 */
const SKILLS = {
  web: {
    platform: "web",
    name: SKILL_NAME,
    blockStart: BLOCK_START,
    blockEnd: BLOCK_END,
    heading: "GramproKit components",
    filesLabel: "React UI files",
    defaultGlobs: "**/src/**/*.tsx",
    pointer: [
      "This project uses GramproKit components (@grampro/kit). They are copied",
      "into the project with their styles, so you own them. Before adding or",
      "changing UI, read `{skill}` and follow it.",
      "",
      "It covers the import rule (components are copied into `component-lib/`, not",
      "imported from a package), the change-handler name each component uses, and",
      "the props that do not exist. Deeper detail is in the `references/` folder",
      "beside it — open the one the task needs.",
    ],
  },
  native: {
    platform: "native",
    name: "gbs-native",
    blockStart: "<!-- @grampro/kit-native:start -->",
    blockEnd: "<!-- @grampro/kit-native:end -->",
    heading: "GramproKit for React Native (beta)",
    filesLabel: "React Native UI files",
    defaultGlobs: "**/app/**/*.tsx, **/src/**/*.tsx",
    pointer: [
      "This project uses GramproKit's React Native edition (@grampro/kit, beta: it",
      "may change between prereleases). Components are copied into the project, so",
      "you own them. Before adding or changing UI, read `{skill}` and follow it.",
      "",
      "It covers the setup (one <KitProvider> at the root), styling with style/styles",
      "and theme tokens rather than className, onPress rather than onClick, and the",
      "mobile-only components. Deeper detail is in the `references/` folder beside",
      "it — open the one the task needs.",
    ],
  },
};

/** Where a skill's SKILL.md and references/ live inside the package. */
const skillSrcDir = (skill) => path.join(SKILL_SOURCE_PATH, "skills", skill.name);

/** Whether a file the skill installer wrote belongs to this skill. */
const belongsToSkill = (file, skill) =>
  file.startsWith(`${SKILL_DEST_DIR}/skills/${skill.name}/`) ||
  file.startsWith(`.claude/skills/${skill.name}/`) ||
  file === `.agents/rules/${skill.name}.md`;

/** Newline, named so long template literals stay readable. */
const NL = String.fromCharCode(10);

/** How this tool is invoked, for the messages it prints. */
const CLI_NAME = "@grampro/kit";

/**
 * Every component imports its shared helpers from `../../shared`, so this
 * folder is installed alongside whatever the user picked. It is not a component
 * and never appears in the component list.
 */
const SHARED_DIR = "shared";
const MANIFEST_FILE = ".install-manifest.json";

/**
 * Tests belong to this repo, not to the projects we install into: they import
 * vitest, which the project has no reason to have, and the shared folder's
 * boundary tests would run against whatever else is in the user's
 * component-lib.
 */
const TESTS_DIR = "__tests__";

const isTestPath = (filePath) => filePath.split(/[\\/]/).includes(TESTS_DIR);

/*
 * A component by any name its folder exports, read from the passports: `add
 * DateTimePicker` installs DatePicker, `add Select` installs Combobox. People,
 * and agents through the MCP server, use the name of the thing they want, not
 * the folder it happens to live in.
 */
let exportIndex = null;
const componentForExport = (name) => {
  if (!exportIndex) {
    exportIndex = new Map();
    for (const component of CONFIG.components) {
      const passport = readJson(path.join(SOURCE_PATH, folderFor(component, true), "passport.json"));
      for (const exported of passport?.identity?.exports || []) {
        if (/^[A-Z][A-Za-z]+$/.test(exported)) exportIndex.set(exported.toLowerCase(), component);
      }
    }
    // Mobile-only components have no passport yet; their index.ts names them.
    for (const entry of native.nativeOnlyComponents()) {
      for (const exported of entry.exports) {
        if (!exportIndex.has(exported.toLowerCase())) exportIndex.set(exported.toLowerCase(), entry.name);
      }
    }
  }
  return exportIndex.get(String(name).toLowerCase()) || null;
};

/** Mobile-only component names: AppBar, Fab, ... (React Native). */
const nativeOnlyNames = () => native.nativeOnlyComponents().map((entry) => entry.name);
const nativeOnlyEntry = (component) =>
  native.nativeOnlyComponents().find((entry) => entry.name === component) || null;

/** Every current component name, either platform. */
const allCurrentComponents = () => [...CONFIG.components, ...nativeOnlyNames()];

/** Whether a current component can be installed on a platform. */
const availableOn = (component, platform) => {
  if (nativeOnlyEntry(component)) return platform === "native";
  if (!CONFIG.components.includes(component)) return false;
  return platform === "native" ? native.hasNative(folderFor(component, true)) : true;
};

const normalizeComponent = (component, availableComponents) =>
  availableComponents.find(
    (available) => available.toLowerCase() === component.toLowerCase(),
  ) ||
  (availableComponents === CONFIG.legacyComponents ? undefined : componentForExport(component));

const getAvailableComponents = (current = false, platform = "web") => {
  if (!current) return CONFIG.legacyComponents;
  return allCurrentComponents().filter((component) => availableOn(component, platform));
};

const getSourcePath = (current = false) => (current ? SOURCE_PATH : LEGACY_SOURCE_PATH);

/** The folder a component lives in, which is not always its lowercased name. */
const folderFor = (component, current = false) =>
  (current && (CONFIG.folders[component] || nativeOnlyEntry(component)?.folder)) ||
  component.toLowerCase();


/*
 * The stylesheet list, written for the project rather than left to it.
 *
 * Component CSS ships unlayered, which is what makes this boring: unlayered
 * rules beat a framework reset on ordinary specificity, so Tailwind v3,
 * Bootstrap and a project with no framework all need nothing beyond importing
 * the file. Tailwind v4 is the exception, because it puts its own utilities in
 * a cascade layer, and an unlayered rule would outrank them - so a v4 project
 * imports this inside Tailwind's `components` layer, after the framework,
 * which is the standard way to place third-party CSS.
 */
/**
 * The stylesheet a project imports globally, in the usual places.
 *
 * Ordered so the framework conventions come first: whichever exists is the
 * file the printed import line is written relative to, so it can be pasted
 * as-is rather than counting `../` by hand.
 */
const GLOBAL_CSS_CANDIDATES = [
  "src/app/globals.css",
  "app/globals.css",
  "src/styles/globals.css",
  "styles/globals.css",
  "src/app/global.css",
  "src/index.css",
  "src/main.css",
  "src/global.css",
];

const findGlobalStylesheet = () =>
  GLOBAL_CSS_CANDIDATES.map((rel) => path.join(process.cwd(), rel)).find((file) =>
    fs.existsSync(file),
  ) ?? null;

/** The folder's path as written from inside `file`, posix-style. */
const relativeFrom = (file, dir) => {
  const rel = path.relative(path.dirname(file), dir).split(path.sep).join("/");
  if (!rel) return ".";
  return rel.startsWith(".") ? rel : "./" + rel;
};

const writeStyleBarrel = async (destPath, current) => {
  if (!current) return null;

  // Whatever is on disk now, not whatever this run happened to install: the
  // barrel has to stay correct across repeated and partial installs.
  const folders = fs
    .readdirSync(destPath, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((folder) => fs.existsSync(path.join(destPath, folder, "styles.css")))
    .sort();

  const fromRoot =
    path.relative(process.cwd(), destPath).split(path.sep).join("/") ||
    path.basename(destPath);
  const globalCss = findGlobalStylesheet();
  const dir = globalCss ? relativeFrom(globalCss, destPath) : fromRoot;
  const lines = [
    "/*",
    " * Generated by @grampro/kit. Rewritten on every install.",
    " *",
    " * Import this once in your global CSS:",
    " *",
    " * With Tailwind v4, import it after the framework and inside its",
    " * components layer:",
    " *",
    ' *   @import "tailwindcss";',
    ' *   @import "' + dir + '/gbs.css" layer(components);',
    " *",
    " * With Tailwind v3, Bootstrap, or no framework, the plain import is all",
    " * you need:",
    " *",
    ' *   @import "' + dir + '/gbs.css";',
    " *",
    " * A component with no styles.css is not listed, which is normal - not",
    " * every component ships CSS.",
    " */",
    ...folders.map((folder) => '@import "./' + folder + '/styles.css";'),
    "",
  ];

  await fs.writeFile(path.join(destPath, "gbs.css"), lines.join(NL));

  // Read the project's own Tailwind major, so the printed line is the one they
  // actually need rather than both of them with a decision attached.
  let tailwindMajor = null;
  try {
    const pkg = readJson(path.join(process.cwd(), "package.json"));
    const range =
      (pkg && pkg.dependencies && pkg.dependencies.tailwindcss) ||
      (pkg && pkg.devDependencies && pkg.devDependencies.tailwindcss) ||
      null;
    const found = range && String(range).match(/(\d+)/);
    if (found) tailwindMajor = Number(found[1]);
  } catch {
    /* No package.json, or unreadable: fall through to showing both. */
  }

  return {
    count: folders.length,
    dir,
    tailwindMajor,
    globalCss: globalCss
      ? path.relative(process.cwd(), globalCss).split(path.sep).join("/")
      : null,
  };
};

/** Printed after an install, so the one manual step is impossible to miss. */
const reportStyleBarrel = (barrel) => {
  if (!barrel) return;
  console.log(
    NL + "Styles: wrote gbs.css, importing " + barrel.count + " stylesheet(s).",
  );
  console.log(
    barrel.globalCss
      ? "Add this to " + barrel.globalCss + ":"
      : "Add this to your global CSS (paths from the project root):",
  );

  if (barrel.tailwindMajor === null) {
    console.log(NL + "  @import \"" + barrel.dir + "/gbs.css\";");
    console.log(
      NL + "  With Tailwind v4, put it after the framework and in its layer:",
    );
    console.log("  @import \"tailwindcss\";");
    console.log(
      "  @import \"" + barrel.dir + "/gbs.css\" layer(components);",
    );
    return;
  }

  if (barrel.tailwindMajor >= 4) {
    console.log(NL + "  @import \"tailwindcss\";");
    console.log(
      "  @import \"" + barrel.dir + "/gbs.css\" layer(components);",
    );
    console.log(
      NL + "  (after the framework, and in its components layer - Tailwind v4" +
        " layers its utilities)",
    );
    return;
  }

  console.log(NL + "  @import \"" + barrel.dir + "/gbs.css\";");
  console.log(NL + "  (Tailwind v" + barrel.tailwindMajor + ": nothing else to do)");
};

const copyCommonFiles = async (destPath) => {
  const commonFiles = [
    { src: ["..", "utils.ts"], dest: "utils.ts" },
    { src: ["..", "globalStyle.ts"], dest: "globalStyle.ts" },
    { src: ["..", "theme.ts"], dest: "theme.ts" },
    { src: ["..", "icon"], dest: "icon" },
  ];

  for (const file of commonFiles) {
    const src = path.join(LEGACY_SOURCE_PATH, ...file.src);
    const dest = path.join(destPath, file.dest);
    await fs.copy(src, dest, { overwrite: true });
    console.log(`${ui.check()} ${file.dest} copied successfully`);
  }
};

/* ------------------------------------------------------------ shared folder */

const sha256 = (filePath) =>
  crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");

/** Every file under a directory, relative to it, with "/" separators. */
const listFiles = (dir, prefix = "") =>
  fs
    .readdirSync(path.join(dir, prefix), { withFileTypes: true })
    .flatMap((entry) => {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.name === MANIFEST_FILE || entry.name === TESTS_DIR) return [];
      return entry.isDirectory() ? listFiles(dir, relative) : [relative];
    });

/** -1, 0 or 1, comparing dotted numeric versions such as "1.2.0". */
const compareVersions = (a, b) => {
  const left = String(a).split(".").map(Number);
  const right = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] || 0) - (right[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
};

const readJson = (filePath, fallback = null) => {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
};

/** Files the manifest says we wrote, whose contents have since changed. */
const locallyEdited = (dest, manifest) =>
  !manifest
    ? []
    : Object.keys(manifest.files).filter((file) => {
        const target = path.join(dest, file);
        return fs.existsSync(target) && manifest.files[file] !== sha256(target);
      });

/**
 * Installs or updates `shared/`.
 *
 * Because components are copied into a project one at a time, a project can end
 * up with components built against different versions of this folder. The rules
 * are that `shared/` only ever moves forward, and that a file the user has
 * edited since we wrote it is never replaced without `--force`.
 */
const installShared = async (destPath, { force = false, platform = "web" } = {}) => {
  // Native projects get a subset: core/, native/ and the one DOM-free hook.
  // Web projects get everything but native/, which imports react-native. Both
  // are staged so the comparison below runs on exactly what is written.
  const staged =
    platform === "native" ? native.stageShared() : native.stageWeb(path.join(SOURCE_PATH, SHARED_DIR));
  try {
    await installSharedFrom(staged || path.join(SOURCE_PATH, SHARED_DIR), destPath, { force, platform });
  } finally {
    if (staged) native.removeStage(staged);
  }
};

const installSharedFrom = async (src, destPath, { force, platform }) => {
  const dest = path.join(destPath, SHARED_DIR);

  if (!fs.existsSync(src)) {
    throw new Error(
      `The shared folder is missing from ${SOURCE_PATH}. Components cannot be installed without it.`,
    );
  }

  const srcVersion =
    (readJson(path.join(src, "version.json"), {}) || {}).version || "0.0.0";
  const manifest = readJson(path.join(dest, MANIFEST_FILE));
  const installedVersion = manifest ? manifest.version : null;
  const edited = locallyEdited(dest, manifest);

  // One folder holds one platform's shared/. Switching it is --force's to do.
  const installedPlatform = manifest ? manifest.platform || "web" : null;
  if (installedPlatform && installedPlatform !== platform && !force) {
    console.error(
      `\n${ui.cross()} ${path.basename(destPath)}/${SHARED_DIR} was installed for ${installedPlatform}, and this is a ${platform} install.`,
    );
    console.error("  Use a separate --dest for each platform, or re-run with --force to switch it.");
    process.exit(1);
  }

  if (installedVersion && !force) {
    const order = compareVersions(installedVersion, srcVersion);

    if (order > 0) {
      console.error(
        `\n${ui.cross()} This project has shared v${installedVersion}, newer than the v${srcVersion} in this installer.`,
      );
      console.error(
        "  Installing it would downgrade the folder and break the components already here.",
      );
      console.error(
        "  Update the CLI, or re-run with --force to overwrite it anyway.",
      );
      process.exit(1);
    }

    // The same version is only "already installed" when it is the same files:
    // a release that changed shared/ without bumping it must still reach the
    // project, or the components it brings import files that are not there.
    const sameFiles = listFiles(src).every(
      (file) => manifest.files[file] === sha256(path.join(src, file)),
    );
    if (order === 0 && sameFiles) {
      console.log(
        edited.length > 0
          ? `${ui.check()} shared v${installedVersion} is already installed (keeping your ${edited.length} edited file(s))`
          : `${ui.check()} shared v${installedVersion} is already installed`,
      );
      return;
    }
  }

  if (edited.length > 0 && !force) {
    console.error(
      `\n${ui.cross()} These files in component-lib/${SHARED_DIR} have local changes:`,
    );
    edited.forEach((file) => console.error(`  - ${file}`));
    console.error(
      "\n  Updating shared/ would replace them. Re-run with --force to do that, or move",
    );
    console.error(
      "  your changes into your own module first: components are yours to edit,",
    );
    console.error("  shared/ is replaced on every update.");
    process.exit(1);
  }

  const files = listFiles(src);
  for (const file of files) {
    await fs.copy(path.join(src, file), path.join(dest, file), {
      overwrite: true,
    });
  }

  // Remove what an older version left behind, but only files we installed and
  // the user has not since changed.
  if (manifest) {
    const removed = Object.keys(manifest.files).filter(
      (file) => !files.includes(file),
    );
    for (const file of removed) {
      const target = path.join(dest, file);
      if (
        fs.existsSync(target) &&
        (force || manifest.files[file] === sha256(target))
      ) {
        await fs.remove(target);
      }
    }
  }

  fs.writeJsonSync(
    path.join(dest, MANIFEST_FILE),
    {
      version: srcVersion,
      ...(platform !== "web" ? { platform } : {}),
      installedAt: new Date().toISOString(),
      files: Object.fromEntries(
        files.map((file) => [file, sha256(path.join(src, file))]),
      ),
    },
    { spaces: 2 },
  );

  const label = platform === "native" ? " (native)" : "";
  console.log(
    installedVersion
      ? `${ui.check()} shared updated ${installedVersion} → ${srcVersion}${label}`
      : `${ui.check()} shared v${srcVersion} installed${label}`,
  );
};

/* --------------------------------------------------------------- the skill */

/** Posix-style path, so manifest keys read the same on every platform. */
const rel = (...parts) => parts.join("/");

/**
 * Removes directories a removal left empty, up to but not including `root`.
 *
 * Only ever removes an empty directory, so a `.claude` folder that also holds
 * the project's own settings survives having our skill taken out of it.
 */
const pruneEmptyDirs = async (root, from) => {
  const stop = path.resolve(root);
  let dir = path.dirname(path.resolve(root, from));

  while (dir !== stop && dir.startsWith(stop)) {
    if (!fs.existsSync(dir) || fs.readdirSync(dir).length > 0) return;
    await fs.remove(dir);
    dir = path.dirname(dir);
  }
};

/** Splits `---` front matter from the body of a markdown document. */
const parseSkillDoc = (file) => {
  const text = fs.readFileSync(file, "utf8").split("\r\n").join(NL);
  const opener = "---" + NL;
  if (!text.startsWith(opener)) return { frontMatter: "", body: text };

  const marker = NL + "---" + NL;
  const close = text.indexOf(marker, opener.length);
  if (close === -1) return { frontMatter: "", body: text };

  return {
    frontMatter: text.slice(opener.length, close),
    body: text.slice(close + marker.length),
  };
};

/** One `key: value` line out of front matter we wrote ourselves. */
const frontMatterField = (frontMatter, key) => {
  const prefix = key + ":";
  const line = frontMatter.split(NL).find((item) => item.startsWith(prefix));
  return line ? line.slice(prefix.length).trim() : "";
};

/**
 * Claude Code: a full skill folder, references included, since it reads files
 * bundled beside SKILL.md. Only the front matter changes — it spells the glob
 * list `paths` where the GBS agent spells it `autoAttach`.
 */
const writeClaudeSkill = async (root, skill = SKILLS.web, paths = null) => {
  const base = rel(".claude", "skills", skill.name);
  const srcDir = skillSrcDir(skill);
  const written = [];

  for (const file of listFiles(srcDir)) {
    const from = path.join(srcDir, file);
    const to = path.join(root, base, file);

    if (file === "SKILL.md") {
      const { frontMatter, body } = parseSkillDoc(from);
      const globs = paths ? JSON.stringify(paths) : frontMatterField(frontMatter, "autoAttach");
      const lines = [
        "---",
        "name: " + (frontMatterField(frontMatter, "name") || skill.name),
        "description: " + frontMatterField(frontMatter, "description"),
      ];
      // Claude Code spells the glob list `paths`; the GBS agent spells it `autoAttach`.
      if (globs) lines.push("paths: " + globs);
      lines.push("---");

      // `body` keeps the blank line that followed the original front matter.
      await fs.outputFile(to, lines.join(NL) + NL + body);
    } else {
      await fs.copy(from, to, { overwrite: true });
    }

    written.push(rel(base, file));
  }

  return written;
};

/**
 * Antigravity: one markdown rule, well inside its 12,000 character limit. Its
 * glob activation is set on the rule in the IDE rather than in the file, so the
 * globs are stated in the text for whoever configures it.
 */
const writeAntigravityRule = async (root, skill = SKILLS.web, paths = null) => {
  const { frontMatter, body } = parseSkillDoc(
    path.join(skillSrcDir(skill), "SKILL.md"),
  );
  const target = rel(".agents", "rules", skill.name + ".md");

  const preamble = [
    "> Applies to " + skill.filesLabel + ": " +
      (paths ? paths.join(", ") : frontMatterField(frontMatter, "autoAttach") || skill.defaultGlobs) +
      ".",
    "> Set that as this rule's glob if you want it attached automatically.",
    "> Deeper reference files live in " +
      rel(SKILL_DEST_DIR, "skills", skill.name, "references") +
      "/.",
    "",
  ].join(NL);

  await fs.outputFile(path.join(root, target), preamble + body);
  return [target];
};

/**
 * Codex: a pointer in AGENTS.md rather than the skill itself, because that file
 * is always in context and the skill is about 10 KB. Everything outside our markers is
 * left exactly as it was. Each skill owns its own marked block.
 */
const writeAgentsPointer = async (root, skill = SKILLS.web) => {
  const file = path.join(root, AGENTS_FILE);
  const skillPath = rel(SKILL_DEST_DIR, "skills", skill.name, "SKILL.md");

  const block = [
    skill.blockStart,
    "",
    "## " + skill.heading,
    "",
    ...skill.pointer.map((line) => line.split("{skill}").join(skillPath)),
    "",
    skill.blockEnd,
  ].join(NL);

  const existing = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  let next;

  if (existing.includes(skill.blockStart) && existing.includes(skill.blockEnd)) {
    next =
      existing.slice(0, existing.indexOf(skill.blockStart)) +
      block +
      existing.slice(existing.indexOf(skill.blockEnd) + skill.blockEnd.length);
  } else if (existing.trim()) {
    next = existing.replace(/\s+$/, "") + NL + NL + block + NL;
  } else {
    next = "# AGENTS.md" + NL + NL + block + NL;
  }

  await fs.outputFile(file, next);
  return existing.includes(skill.blockStart) ? "updated" : "added";
};

/**
 * Installs or updates the skill at the project root.
 *
 * `.gbs/` is always written: it is the canonical copy and the one the GBS agent
 * reads. The other agents each look somewhere else, so they get an adapter
 * generated from the same source rather than a second copy to maintain.
 *
 * Everything we write is tracked by sha256 in one manifest, so a file the user
 * has edited is never replaced without `--force`. AGENTS.md is the exception:
 * the project owns that file, and we only rewrite our own marked block.
 *
 * `platforms` picks the skills: gbs-components for the web, gbs-native for
 * React Native, both for a monorepo. Installing one never touches the other's
 * files or its record in the manifest.
 */
const installSkill = async (
  destRoot,
  { force = false, targets = SKILL_TARGETS, platforms = ["web"], paths } = {},
) => {
  const skills = platforms.map((platform) => SKILLS[platform]).filter(Boolean);

  for (const skill of skills) {
    if (!fs.existsSync(path.join(skillSrcDir(skill), "SKILL.md"))) {
      throw new Error(
        `The ${skill.name} skill is missing from ${path.join(SKILL_SOURCE_PATH, "skills")}. Update the CLI and try again.`,
      );
    }
  }

  const manifestPath = path.join(destRoot, SKILL_DEST_DIR, MANIFEST_FILE);
  const manifest = readJson(manifestPath);
  const installedVersion = manifest ? manifest.version : null;
  const ours = (file) => skills.some((skill) => belongsToSkill(file, skill));
  // Only this run's skills: an edit to the other platform's skill is not in the way.
  const edited = locallyEdited(destRoot, manifest).filter(ours);

  if (edited.length > 0 && !force) {
    console.error(`${NL}${ui.cross()} These skill files have local changes:`);
    edited.forEach((file) => console.error(`  - ${file}`));
    console.error(
      NL +
        "  Updating the skill would replace them. Re-run with --force to do that,",
    );
    console.error(
      "  or move your own guidance into a separate skill folder first.",
    );
    process.exit(1);
  }

  /*
   * Which files the skill attaches to. The defaults match any depth, so
   * apps/web/src and packages/ui/src are covered; a project that wants its
   * own sets them with --paths, and later updates keep them. `[]` (from
   * --paths default) goes back to the skill's own.
   */
  const savedPaths = (manifest && manifest.paths) || {};
  const pathsFor = (skill) => {
    if (paths !== undefined) return paths.length ? paths : null;
    const saved = savedPaths[skill.name];
    return Array.isArray(saved) && saved.length ? saved : null;
  };

  const written = [];
  const agents = [];
  for (const skill of skills) {
    // The canonical copy.
    const srcDir = skillSrcDir(skill);
    for (const file of listFiles(srcDir)) {
      const target = rel(SKILL_DEST_DIR, "skills", skill.name, file);
      await fs.copy(path.join(srcDir, file), path.join(destRoot, target), {
        overwrite: true,
      });
      written.push(target);
    }

    // One adapter per agent that looks somewhere else.
    if (targets.includes("claude")) {
      written.push(...(await writeClaudeSkill(destRoot, skill, pathsFor(skill))));
    }
    if (targets.includes("antigravity")) {
      written.push(...(await writeAntigravityRule(destRoot, skill, pathsFor(skill))));
    }
    if (targets.includes("codex")) {
      agents.push({ skill, result: await writeAgentsPointer(destRoot, skill) });
    }
  }

  // Drop what an older version of these skills left behind, but only files we
  // installed and the user has not since changed.
  if (manifest) {
    const removed = Object.keys(manifest.files).filter(
      (file) => ours(file) && !written.includes(file),
    );
    for (const file of removed) {
      const target = path.join(destRoot, file);
      if (
        fs.existsSync(target) &&
        (force || manifest.files[file] === sha256(target))
      ) {
        await fs.remove(target);
        await pruneEmptyDirs(destRoot, file);
      }
    }
  }

  // The other platform's skill keeps its record.
  const kept = manifest
    ? Object.entries(manifest.files).filter(
        ([file]) => !ours(file) && fs.existsSync(path.join(destRoot, file)),
      )
    : [];
  const keptSkills = ((manifest && manifest.skills) || (manifest ? [SKILL_NAME] : [])).filter(
    (name) => !skills.some((skill) => skill.name === name) &&
      kept.some(([file]) => file.includes(`/${name}/`) || file.endsWith(`/${name}.md`)),
  );

  fs.writeJsonSync(
    manifestPath,
    {
      version: PACKAGE_VERSION,
      installedAt: new Date().toISOString(),
      targets,
      skills: [...keptSkills, ...skills.map((skill) => skill.name)],
      ...(() => {
        const kept = Object.fromEntries(
          Object.entries(savedPaths).filter(([name]) => !skills.some((skill) => skill.name === name)),
        );
        for (const skill of skills) if (pathsFor(skill)) kept[skill.name] = pathsFor(skill);
        return Object.keys(kept).length ? { paths: kept } : {};
      })(),
      // Hashed after writing, because the adapters are generated rather than copied.
      files: Object.fromEntries([
        ...kept,
        ...written.map((file) => [file, sha256(path.join(destRoot, file))]),
      ]),
    },
    { spaces: 2 },
  );

  for (const skill of skills) {
    const label = skill.platform === "native" ? `${skill.name} (React Native, beta)` : skill.name;
    console.log(
      installedVersion
        ? `${ui.check()} skill ${label} updated ${installedVersion} → ${PACKAGE_VERSION}`
        : `${ui.check()} skill ${label} v${PACKAGE_VERSION} installed`,
    );
    console.log(
      `  ${SKILL_DEST_DIR}/skills/${skill.name}/ (canonical, ${listFiles(skillSrcDir(skill)).length} files)`,
    );
    if (targets.includes("claude")) {
      console.log(`  .claude/skills/${skill.name}/ for Claude Code`);
      const attached = pathsFor(skill);
      console.log(
        attached
          ? `    attaches to ${attached.join(", ")} (--paths default to reset)`
          : `    attaches to src/, app/, components/ and ${skill.platform === "native" ? "screens/" : "pages/"} at any depth (--paths to change)`,
      );
    }
    if (targets.includes("antigravity")) {
      console.log(`  .agents/rules/${skill.name}.md for Antigravity`);
    }
    const pointer = agents.find((entry) => entry.skill === skill);
    if (pointer) {
      console.log(`  ${AGENTS_FILE} block ${pointer.result}, for Codex`);
    }
  }
  console.log("  Commit them so the whole team's agents pick this up.");
};

/** `--for claude,codex` picks the adapters; `none` writes only `.gbs/`. */
/**
 * `--paths "apps/web/**\/*.tsx, packages/ui/**\/*.tsx"` as a list. Undefined
 * when not given (keep what was saved), `[]` for "default" (forget it).
 */
const parseSkillPaths = (value) => {
  if (value === undefined || value === null || value === true) return undefined;
  const list = String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (list.length === 1 && list[0].toLowerCase() === "default") return [];
  return list.length ? list : undefined;
};

const parseSkillTargets = (value) => {
  if (value === undefined || value === null || value === "") {
    return SKILL_TARGETS;
  }

  const wanted = String(value)
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  if (wanted.includes("none")) return [];

  const unknown = wanted.filter((item) => !SKILL_TARGETS.includes(item));
  if (unknown.length > 0) {
    console.error(
      `Unknown --for target(s): ${unknown.join(", ")}. Valid: ${SKILL_TARGETS.join(", ")}, none.`,
    );
    process.exit(1);
  }

  return wanted;
};

/* ---------------------------------------------------------------- doctor */

/**
 * Report on the components installed here: what was changed since install,
 * what this version of the kit changes, and which call sites an update would
 * break. Read-only. See tools/doctor/index.cjs.
 */
const runDoctorCommand = ({ only = [], dest: requestedDest, json = false, platform = "web" }) => {
  const dest = resolveDestPath(requestedDest, platform);
  if (!fs.existsSync(dest)) {
    console.error(
      `No ${path.basename(dest)}/ folder here, so there is nothing to check.` +
        `${NL}  Install a component first: npx ${CLI_NAME} add Button`,
    );
    process.exitCode = 1;
    return;
  }

  const { runDoctor } = require("./tools/doctor/index.cjs");
  const { formatReport, toJson } = require("./tools/doctor/format.cjs");
  const report = runDoctor({
    cwd: process.cwd(),
    dest,
    kitRoot: SOURCE_PATH,
    kitVersion: PACKAGE_VERSION,
    only,
    // Mobile-only components live beside the cross-platform ones.
    extraKitRoots: [native.NATIVE_ONLY],
    // The passports describe the web props; comparing a native copy against
    // them would report differences that are only the platform. File level only.
    contracts: platform !== "native",
    contractsNote:
      platform === "native"
        ? "Native install: file-level changes only (passports describe the web props for now)."
        : undefined,
  });

  if (report.rows.length === 0 && report.notInstalled.length === 0) {
    console.log(`No ${CLI_NAME} components found in ${path.relative(process.cwd(), dest) || dest}/.`);
    return;
  }

  const shown = { ...report, dest: `${(path.relative(process.cwd(), dest) || ".").split(path.sep).join("/")}/` };
  console.log(json ? JSON.stringify(toJson(shown), null, 2) : formatReport(shown));
  // A component someone asked about that is not here is the one failure worth an exit code.
  if (report.notInstalled.length) process.exitCode = 1;
};

/* ------------------------------------------------------------- passports */

/**
 * Regenerate or verify passports for the components copied into this project.
 *
 * Reads the consumer's own source, so a modified component gets a passport that
 * describes the modification. `passport.local.json` is read as an overlay and
 * never written.
 */
const runPassport = async ({ check: checkOnly, dest: requestedDest, platform = "web" }) => {
  const dest = resolveDestPath(requestedDest, platform);

  if (!fs.existsSync(dest)) {
    console.error(
      `No ${path.basename(dest)}/ folder here. Install a component first:` +
        `${NL}  npx @grampro/kit add Button`,
    );
    process.exit(1);
  }

  // Passports describe the web contract for now; a native copy has no web view
  // to read. Say so rather than report every component as broken.
  const sharedManifest = readJson(path.join(dest, SHARED_DIR, MANIFEST_FILE));
  if (sharedManifest && sharedManifest.platform === "native") {
    console.log(
      "Passports describe the web props for now, so they are not generated or checked for a" +
        " React Native install (beta). `doctor` reports what changed in your copies.",
    );
    return;
  }

  let passport;
  try {
    passport = require("./tools/passport/index.cjs");
  } catch {
    console.error(
      "Passport tooling is not available in this installation of the CLI.",
    );
    process.exit(1);
  }

  /*
   * Each component is stamped with the kit version it was installed from —
   * its install record, else the passport it shipped with — not with this
   * project's own version. Stamping the project's version made every
   * regenerated passport differ from the shipped one, so `passport --check`
   * failed for components nobody had touched.
   */
  const libraryVersion = (name, dir) =>
    readJson(path.join(dir, ".install-manifest.json"), {})?.version ||
    readJson(path.join(dir, "passport.json"), {})?.source?.libraryVersion ||
    PACKAGE_VERSION;

  const options = {
    libRoot: dest,
    repoRoot: process.cwd(),
    libraryVersion,
    includeLocal: true,
    coverageThreshold: undefined,
    regenerate: `npx ${CLI_NAME} passport`,
  };

  try {
    if (checkOnly) {
      const { report, errors, warnings } = passport.check(options);
      for (const row of report) {
        if (row.problems.length === 0) {
          console.log(`  ${row.component}: OK`);
          continue;
        }
        for (const issue of row.problems) {
          console.log(`  ${issue.level === "error" ? ui.cross(process.stdout) : ui.c.yellow("!")} ${issue.component}: ${issue.message}`);
        }
      }
      console.log(`${NL}${report.length} component(s) · ${errors} error(s) · ${warnings} warning(s)`);
      if (errors > 0) process.exit(1);
      return;
    }

    const { results, written } = passport.generate(options);
    const errors = results.flatMap((r) => r.issues.filter((i) => i.level === "error"));
    for (const issue of errors) console.error(`  ${ui.cross()} ${issue.component}: ${issue.message}`);
    console.log(
      `${NL}${ui.check()} ${results.length} passport(s) regenerated · ${written.length} changed`,
    );
    if (errors.length > 0) process.exit(1);
  } catch (error) {
    if (["ETYPESCRIPT_MISSING", "ETYPESCRIPT_API", "EBADJSON", "EREACT_TYPES"].includes(error.code)) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
};

/** `-a skill` is accepted as well as `--skill`, since both read naturally. */
const isSkillWord = (value) =>
  typeof value === "string" && value.trim().toLowerCase() === "skill";

/** The files a component needs beside it, which differ between the two sets. */
const copySupportFiles = async (destPath, current, options) => {
  if (current) {
    await installShared(destPath, { force: options.force, platform: options.platform || "web" });
    return;
  }
  // The legacy components' common files. The current set uses none of them.
  if (!fs.existsSync(path.join(destPath, "utils.ts"))) {
    await copyCommonFiles(destPath);
  }
};

/* -------------------------------------------------------------- components */

const checkComponentExists = (component, destPath, current = false) => {
  const componentPath = path.join(destPath, folderFor(component, current));
  return fs.existsSync(componentPath);
};

/*
 * Copy one component into the project — unless that would destroy edits.
 *
 * Components are copied in to be edited; that is what owning the code means.
 * Until 2.7.2 this overwrote the folder unconditionally, so running `add` on a
 * component that was already there — by hand, from a script, or by an agent
 * through the MCP server's install_component — silently replaced whatever had
 * been changed in it, and printed a success message while doing so.
 *
 * Now an installed component is compared with the record written when it was
 * installed. Untouched, it is updated. Changed — or installed before there
 * were records, and different from this version — it is left alone unless
 * `--force` is passed, and the user is told what differs and how to see more.
 *
 * Returns "installed", "updated", "unchanged" or "kept".
 */
const copyComponent = async (component, destPath, current = false, { force = false, platform = "web" } = {}) => {
  let stage = null;
  try {
    const folder = folderFor(component, current);
    // On native the files are staged first — native view, no react/ or CSS, the
    // native entry as index.ts — and everything below runs on that stage.
    if (current && platform === "native") {
      const entry = nativeOnlyEntry(component);
      stage = entry ? native.stageNativeOnly(entry) : native.stageCrossPlatform(folder);
      for (const warning of stage.warnings) console.error(`  ${ui.c.yellow("!")} ${warning}`);
    } else if (current) {
      // A web project gets the folder without its native view (react-native imports).
      const web = native.stageWeb(path.join(getSourcePath(current), folder));
      if (web) stage = { dir: web, warnings: [] };
    }
    const componentSrc = stage ? stage.dir : path.join(getSourcePath(current), folder);
    const componentDest = path.join(destPath, folder);

    if (!fs.existsSync(componentSrc)) {
      throw new Error(
        `Component ${component} not found in ${current ? "" : "1.x "}source directory.`,
      );
    }

    let outcome = "installed";
    let previous = null;
    // The 1.x set is unmaintained and keeps its old behaviour.
    if (current && fs.existsSync(componentDest)) {
      const status = doctorBaseline().inspect(componentDest, {
        folder,
        kitDir: componentSrc,
        kitVersion: PACKAGE_VERSION,
      });
      previous = status.installedVersion;

      if (status.destructive && !force) {
        reportKept(component, status);
        process.exitCode = 1;
        return "kept";
      }
      outcome = status.state === "pristine" && status.installedVersion === PACKAGE_VERSION ? "unchanged" : "updated";
    }

    // The whole folder travels, which includes passport.json and
    // passport.manual.json. The passport is part of the component contract,
    // not an add-on — a contract you opt into is not a contract.
    await fs.copy(componentSrc, componentDest, {
      overwrite: true,
      filter: (source) => !isTestPath(path.relative(componentSrc, source)),
    });

    // The record `doctor` and the next `add` compare against.
    if (current) {
      doctorBaseline().writeManifest(componentDest, {
        component,
        version: PACKAGE_VERSION,
        sourceDir: componentSrc,
        platform,
      });
    }

    if (outcome === "updated") {
      console.log(
        previous && previous !== PACKAGE_VERSION
          ? `${ui.check()} Component ${component} updated ${previous} → ${PACKAGE_VERSION}`
          : `${ui.check()} Component ${component} replaced with ${PACKAGE_VERSION}${force ? " (--force)" : ""}`,
      );
    } else if (outcome === "unchanged") {
      console.log(`${ui.check()} Component ${component} already up to date (${PACKAGE_VERSION})`);
    } else {
      console.log(
        `${ui.check()} Component ${component} installed successfully ${
          component === "Grid"
            ? "This Version of Grid will be deprecated soon. Please Install The New Data Grid Component"
            : ""
        }`,
      );
    }
    return outcome;
  } catch (error) {
    console.error(`Error installing component ${component}:`, error.message);
    process.exit(1);
  } finally {
    if (stage) native.removeStage(stage.dir);
  }
};

/* Loaded on first use, so commands that never touch components don't pay for it. */
let baselineModule = null;
const doctorBaseline = () => (baselineModule ??= require("./tools/doctor/baseline.cjs"));

/** Why a component was left alone, and the two ways forward. */
const reportKept = (component, status) => {
  const list = (label, files) =>
    files.length ? `    ${label}: ${files.slice(0, 6).join(", ")}${files.length > 6 ? `, +${files.length - 6} more` : ""}` : null;
  console.error(
    status.state === "unknown"
      ? `${ui.cross()} ${component} was not replaced: it was installed before 2.7.2 and differs from ${PACKAGE_VERSION}, so it may hold your changes.`
      : `${ui.cross()} ${component} was not replaced: it has changes made since it was installed.`,
  );
  for (const line of [list("changed", status.changed), list("deleted", status.missing)].filter(Boolean)) {
    console.error(line);
  }
  console.error(`  See what you changed and what ${PACKAGE_VERSION} changes:  npx ${CLI_NAME} doctor ${component}`);
  console.error(`  Replace it anyway, losing those changes:      npx ${CLI_NAME} add ${component} --force`);
};

const installComponentWithDependencies = async (
  component,
  destPath,
  current = false,
  options = {},
) => {
  // Get dependencies for the component
  const dependencies = CONFIG.dependencies[component] || [];
  const componentsToInstall = new Set([component, ...dependencies]);

  // Check which components need to be installed
  const pendingInstalls = current
    ? Array.from(componentsToInstall)
    : Array.from(componentsToInstall).filter(
        (comp) => !checkComponentExists(comp, destPath, current),
      );

  if (pendingInstalls.length === 0) {
    console.log(
      `${ui.check()} ${component} and all its dependencies are already installed.`,
    );
    return;
  }

  // Install all pending components
  for (const comp of pendingInstalls) {
    await copyComponent(comp, destPath, current, options);
  }

  if (dependencies.length > 0) {
    console.log(`\nInstalled dependencies for ${component}:`);
    dependencies.forEach((dep) => {
      console.log(`- ${dep}`);
    });
  }

  await reportAfterInstall(destPath, current, options);
};

const installMultipleComponents = async (
  components,
  destPath,
  current = false,
  options = {},
) => {
  const allComponentsToInstall = new Set();

  // Collect all components and their dependencies
  components.forEach((component) => {
    const dependencies = CONFIG.dependencies[component] || [];
    allComponentsToInstall.add(component);
    dependencies.forEach((dep) => allComponentsToInstall.add(dep));
  });

  // Filter out already installed components
  const pendingInstalls = current
    ? Array.from(allComponentsToInstall)
    : Array.from(allComponentsToInstall).filter(
        (comp) => !checkComponentExists(comp, destPath, current),
      );

  if (pendingInstalls.length === 0) {
    console.log(
      `${ui.check()} All selected components and their dependencies are already installed.`,
    );
    return;
  }

  console.log(`\nInstalling ${pendingInstalls.length} components...`);

  // Install all pending components
  for (const comp of pendingInstalls) {
    await copyComponent(comp, destPath, current, options);
  }

  // Show dependency information
  const allDependencies = new Set();
  components.forEach((component) => {
    const dependencies = CONFIG.dependencies[component] || [];
    dependencies.forEach((dep) => allDependencies.add(dep));
  });

  if (allDependencies.size > 0) {
    console.log(`\nDependencies installed:`);
    Array.from(allDependencies).forEach((dep) => {
      console.log(`- ${dep}`);
    });
  }

  await reportAfterInstall(destPath, current, options);
};

/**
 * The one manual step after an install: import gbs.css on the web, wrap the
 * app in KitProvider on native (where gbs.theme.ts stands in for the CSS).
 */
const reportAfterInstall = async (destPath, current, options = {}) => {
  if (current && options.platform === "native") {
    const wrote = native.writeThemeFile(destPath);
    for (const line of native.nativeSetupLines(destPath, process.cwd(), wrote)) console.log(line);
    return;
  }
  reportStyleBarrel(await writeStyleBarrel(destPath, current));
  console.log(`\nFor documentation visit: ${CONFIG.docs}`);
};

/*
 * Where each component sits in the docs' navigation, shown beside it in the
 * picker and searchable: typing "overlay" narrows the list to the overlays.
 */
const GROUPS = {
  Inputs: ["Button", "Checkbox", "Combobox", "DatePicker", "FileUploader", "Input", "NumberInput", "RadioGroup", "Switch", "Textarea"],
  Data: ["DataGrid"],
  Overlays: ["Dialog", "Menu", "Modal", "Popover", "Tooltip"],
  Feedback: ["Alert", "Progress", "Skeleton", "Spinner", "Toaster"],
  Display: ["Accordion", "Avatar", "Badge", "Card"],
  Navigation: ["Breadcrumb", "Tabs"],
};
const groupOf = (component) =>
  (nativeOnlyEntry(component) ? "Mobile" : "") ||
  Object.keys(GROUPS).find((group) => GROUPS[group].includes(component)) ||
  "";

/** The one-line purpose a component's passport gives, for the picker's hint line. */
const purposeOf = (component, current) => {
  if (!current) return "";
  const entry = nativeOnlyEntry(component);
  if (entry) return entry.purpose;
  const passport = readJson(path.join(SOURCE_PATH, folderFor(component, true), "passport.json"));
  return (passport && passport.purpose) || "";
};

const interactiveComponentSelector = async (current = false, destPath, platform = "web") => {
  const { multiselect } = require("./tools/prompt.cjs");
  const options = getAvailableComponents(current, platform)
    .map((component) => ({
      value: component,
      tag: current ? groupOf(component) : "",
      hint: purposeOf(component, current),
      note: destPath && checkComponentExists(component, destPath, current) ? "installed" : "",
    }))
    // The docs' order of groups, alphabetical within each.
    .sort((a, b) => {
      const order = [...Object.keys(GROUPS), "Mobile"];
      return order.indexOf(a.tag) - order.indexOf(b.tag) || a.value.localeCompare(b.value);
    });
  const picked = await multiselect({ message: "Which components?", options });
  return picked || [];
};

const parseMultipleComponents = (componentString) => {
  return componentString
    .split(",")
    .map((comp) => comp.trim())
    .filter((comp) => comp.length > 0);
};

/**
 * Known components the platform does not have yet are named and skipped, with
 * a failing exit code, while the rest of the command goes through: DataGrid on
 * native, AppBar on the web.
 */
const dropUnavailable = (components, current, platform) => {
  if (!current) return components;
  return components.filter((component) => {
    if (!allCurrentComponents().includes(component) || availableOn(component, platform)) return true;
    if (platform === "native") {
      console.error(`${ui.cross()} ${component} is not available on native yet. Skipped.`);
    } else {
      console.error(
        `${ui.cross()} ${component} is native only (React Native). Run this in a React Native project, or pass --platform native. Skipped.`,
      );
    }
    process.exitCode = 1;
    return false;
  });
};

const validateComponents = (components, current = false, platform = "web") => {
  const availableComponents = getAvailableComponents(current, platform);
  const invalidComponents = components.filter(
    (comp) => !availableComponents.includes(comp),
  );
  if (invalidComponents.length > 0) {
    if (invalidComponents.some((comp) => comp.toLowerCase() === SHARED_DIR)) {
      console.error(
        "`shared` is not a component: it is installed automatically with any component.",
      );
    }
    console.error(`Invalid components: ${invalidComponents.join(", ")}`);
    console.log(`\nAvailable ${current ? "" : "1.x "}components:`);
    availableComponents.forEach((comp) => console.log(`- ${comp}`));
    if (!current) {
      console.log("\nThe 2.x components, which are the default (drop --legacy):");
      CONFIG.components.forEach((comp) => console.log(`- ${comp}`));
    }
    return false;
  }
  return true;
};

/*
 * The verb-first grammar, and the old flag grammar it replaced.
 *
 * `add`, `list`, `skill` and `passport` are positional commands. The previous
 * flags (`-a Button -beta`, `-skill`, `-passport`) are still accepted and still
 * do the right thing — they just print the new spelling once. Hundreds of
 * projects a week install this; breaking their scripts to tidy an argument
 * parser is not a trade worth making.
 */
const COMMANDS = new Set(["add", "list", "skill", "passport", "mcp", "secret", "design", "doctor"]);

/**
 * Flags that take a separate value, so the token after one is that value and
 * not a component name. `--flag=value` is a single token and needs no entry.
 */
const VALUE_FLAGS = new Set(["--dest", "--for", "--add", "-a", "--platform"]);

/** Reads a verb-first invocation, or null when this is the old flag style. */
const readCommand = (argv) => {
  const [first, ...rest] = argv;
  if (!first || !COMMANDS.has(first)) return null;

  const operands = [];
  for (let i = 0; i < rest.length; i += 1) {
    if (VALUE_FLAGS.has(rest[i])) {
      i += 1;
      continue;
    }
    if (!rest[i].startsWith("-")) operands.push(rest[i]);
  }
  return { command: first, operands };
};

const main = async () => {
  const rawArgs = hideBin(process.argv);
  const parsed = readCommand(rawArgs);

  const args = rawArgs.map((arg) => {
    // The old single-dash spellings, which yargs would otherwise read as a
    // bundle of short flags (`-beta` as -b -e -t -a).
    if (arg === "-beta") return "--beta";
    if (arg === "-skill") return "--skill";
    if (arg === "-passport") return "--passport";
    if (arg === "-legacy") return "--legacy";
    return arg;
  });

  const argv = yargs(args)
    .usage("$0 <command> [options]")
    .option("legacy", {
      describe: "Install from the 1.x component set instead of the current one",
      type: "boolean",
      default: false,
    })
    .option("add", {
      alias: "a",
      describe: "Deprecated. Use: add <Component> [more...]",
      type: "string",
    })
    .option("interactive", {
      alias: "i",
      describe: "Interactive component selection mode",
      type: "boolean",
    })
    .option("list", {
      alias: "l",
      describe: "Deprecated. Use: list",
      type: "boolean",
    })
    .option("beta", {
      describe: "Deprecated and ignored: these components are the default now",
      type: "boolean",
      default: false,
      hidden: true,
    })
    .option("skill", {
      describe: "Deprecated. Use: skill",
      type: "boolean",
      default: false,
    })
    .option("for", {
      describe:
        "With skill or mcp install: which agents (claude, codex, antigravity, cursor, all)",
      type: "string",
    })
    .option("paths", {
      describe:
        'With skill: the files the skill attaches to, comma separated, e.g. "apps/web/**/*.tsx". Kept on update; "default" resets',
      type: "string",
    })
    .option("passport", {
      describe: "Deprecated. Use: passport",
      type: "boolean",
      default: false,
    })
    .option("check", {
      describe: "With passport: verify passports match the source; writes nothing",
      type: "boolean",
      default: false,
    })
    .option("dest", {
      describe: `Where to put the components (default: ${COMPONENT_DIR}/, or src/${COMPONENT_DIR}/ in a project with src/)`,
      type: "string",
    })
    .option("force", {
      describe: "Replace files you have edited locally: a component, shared/ or the skill",
      type: "boolean",
      default: false,
    })
    .option("json", {
      describe: "With doctor: print the report as JSON, for agents and CI",
      type: "boolean",
      default: false,
    })
    .option("platform", {
      describe:
        "web or native (React Native, beta); with skill, also both. Default: native when package.json has react-native or expo",
      type: "string",
    })
    .example("$0 add Button", "Install one component")
    .example("$0 add DataGrid Button Modal", "Install several")
    .example("$0 list", "List available components")
    .example("$0 skill", "Install the agent skill for every supported agent")
    .example("$0 skill --for claude", "Only the Claude Code copy")
    .example("$0 skill --platform both", "Web and React Native skills, for a monorepo")
    .example("$0 passport --check", "Fail if a passport is stale (CI)")
    .example("$0 doctor", "What you changed, what upstream changed, what an update breaks")
    .example("$0 doctor DataGrid --json", "One component, as JSON")
    .example("$0 add Select --legacy", "Install from the 1.x set")
    .example("$0 add Button --dest app/ui", "Choose where they go")
    .example("$0 add Button AppBar --platform native", "React Native (beta); detected from package.json by default")
    .example("$0 mcp", "Serve the catalogue to a coding agent over MCP")
    .example("$0 mcp install", "Register the MCP server with every agent found")
    .example("$0 mcp install --for codex", "Only write the Codex config")
    .example("$0 secret set figma", "Store a Figma token in the OS credential store")
    .example("$0 design ./design.json", "Split a whole-file Figma export into design/")
    .example("$0 add", "Pick components interactively (same as -i)")
    .help().argv;

  /*
   * The 2.x components are what `add` installs. `--legacy` reaches the 1.x set,
   * which is where the old `--beta` flag's meaning went: it used to opt *in* to
   * these, and now there is nothing to opt into.
   */
  const current = !argv.legacy;

  /*
   * Which edition: React Native (beta) or the web. Read from the project, so
   * `npx @grampro/kit@native add Button` in an Expo app needs no flag. Only
   * the commands that copy or report components care.
   */
  // `both` means something only to `skill`, for a monorepo with web and native apps.
  const bothPlatforms = String(argv.platform || "").trim().toLowerCase() === "both";
  const skillCommand = Boolean(argv.skill || (parsed && parsed.command === "skill") || isSkillWord(argv.add));
  if (bothPlatforms && !skillCommand) {
    console.error("--platform both applies to `skill` only. Use web or native.");
    process.exit(1);
  }
  const detected = native.detectPlatform(process.cwd(), bothPlatforms ? undefined : argv.platform);
  if (detected.error) {
    console.error(detected.error);
    process.exit(1);
  }
  const platform = current ? detected.platform : "web";
  if (!current && detected.platform === "native" && argv.platform && !skillCommand) {
    console.error("The 1.x components (--legacy) are web only.");
    process.exit(1);
  }
  const announcePlatform = () => {
    if (current && (platform === "native" || argv.platform)) {
      console.log(
        `Platform: ${platform}${platform === "native" ? " (React Native, beta)" : ""} — ${detected.reason}`,
      );
    }
  };

  if (argv["beta"] === true) {
    console.log(
      "Note: --beta is no longer needed; these components are the default. " +
        "Drop the flag.",
    );
  }

  if (parsed && parsed.command === "mcp") {
    // Bare `mcp` never reaches this far: it is handled at the top of the file,
    // before the CLI's dependencies load. What arrives here is `mcp install`,
    // and anything else is a typo worth naming.
    if (parsed.operands[0] === "install") {
      require("./tools/mcp/install.cjs").main(parsed.operands.slice(1), { for: argv.for });
      return;
    }
    console.log(
      `Did you mean \`${CLI_NAME} mcp\` (run the server) or \`${CLI_NAME} mcp install\` (configure an agent)?`,
    );
    return;
  }

  if (parsed && parsed.command === "secret") {
    await require("./tools/mcp/secret-cli.cjs").main(parsed.operands);
    return;
  }

  if (parsed && parsed.command === "design") {
    const [file, dest] = parsed.operands;
    if (!file) {
      console.log(`Which export? Try: ${CLI_NAME} design ./design.json`);
      console.log("");
      console.log("Save one from Figma first: Grampro Kit -> Export all screens for an agent.");
      return;
    }
    const { splitDesign } = require("./tools/mcp/design.cjs");
    const result = splitDesign(file, dest || "design");
    if (result.error) {
      console.log(result.error);
      process.exitCode = 1;
      return;
    }
    const rel = path.relative(process.cwd(), result.dest) || result.dest;
    console.log(`Wrote ${result.written.length} screen(s) to ${rel}/`);
    for (const screen of result.written) {
      const where = screen.page ? ` (${screen.page})` : "";
      console.log(`  ${screen.file.padEnd(28)} ${screen.name}${where} — ${screen.nodes} nodes`);
    }
    console.log(`  index.json${" ".repeat(18)} the plan: every screen, shared theme`);
    console.log("");
    console.log(
      `Point an agent at it: "read ${rel}/index.json and build these screens`
        + ` with the grampro MCP server".`,
    );
    return;
  }

  if (parsed && parsed.command === "doctor") {
    runDoctorCommand({ only: parsed.operands, dest: argv.dest, json: argv.json, platform });
    return;
  }

  if (parsed) {
    if (parsed.command === "list") argv.list = true;
    if (parsed.command === "skill") argv.skill = true;
    if (parsed.command === "passport") argv.passport = true;
    if (parsed.command === "add") {
      if (parsed.operands.length === 0) {
        // In a terminal, a bare `add` opens the picker; in a script it says what to type.
        if (process.stdin.isTTY && process.stdout.isTTY) argv.interactive = true;
        else {
          console.log(`Which component? Try: ${CLI_NAME} add Button    (or: ${CLI_NAME} list)`);
          return;
        }
      } else {
        argv.add = parsed.operands.join(",");
      }
    }
  } else if (argv.add || argv.list || argv.skill || argv.passport) {
    console.log(`Tip: the shorter form is \`${CLI_NAME} add <Component>\`.`);
  }

  // List components if requested
  if (argv.list) {
    if (current) {
      // Every component, with where it runs. This project's platform is marked.
      announcePlatform();
      const rows = allCurrentComponents().map((comp) => {
        const web = availableOn(comp, "web");
        const mobile = availableOn(comp, "native");
        return { comp, where: web && mobile ? "web · native" : web ? "web only" : "native only", here: availableOn(comp, platform) };
      });
      const width = Math.max(...rows.map((row) => row.comp.length)) + 2;
      console.log(`\nAvailable components (this project: ${platform}):`);
      for (const row of rows) {
        console.log(`- ${row.comp.padEnd(width)}${row.where}${row.here ? "" : "  (not for this project)"}`);
      }
    } else {
      console.log("\nAvailable 1.x components:");
      getAvailableComponents(current).forEach((comp) => {
        const deps = CONFIG.dependencies[comp]
          ? ` (requires: ${CONFIG.dependencies[comp].join(", ")})`
          : "";
        console.log(`- ${comp}${deps}`);
      });
    }
    if (current) {
      console.log(
        `\nEvery component also installs component-lib/${SHARED_DIR}, which they all import.`,
      );
      console.log(
        `${NL}The agent skill installs separately, at the project root, for ${SKILL_TARGETS.join(", ")} and the GBS agent:${NL}  npx @grampro/kit skill`,
      );
    } else {
      console.log("\nThe 2.x components, which are the default (drop --legacy):");
      CONFIG.components.forEach((comp) => console.log(`- ${comp}`));
    }
    return;
  }

  // Interactive mode
  if (argv.interactive) {
    const destPath = resolveDestPath(argv.dest, platform);
    const where = path.relative(process.cwd(), destPath) || ".";
    ui.intro(`GramproKit ${PACKAGE_VERSION}${platform === "native" ? " · React Native (beta)" : ""}`);
    if (!assertPlatformFits(destPath, platform, argv.force)) return;
    let selectedComponents;
    try {
      selectedComponents = await interactiveComponentSelector(current, destPath, platform);
    } catch (error) {
      ui.outro(ui.c.red(error.message));
      process.exitCode = 1;
      return;
    }

    if (selectedComponents.length === 0) {
      ui.outro(ui.c.dim("Nothing installed."));
      return;
    }
    console.log(ui.c.gray(ui.s.bar));
    console.log(`${ui.c.gray(ui.s.bar)}  ${ui.c.dim(`Installing into ${where}/`)}`);
    console.log("");

    await fs.ensureDir(destPath);

    await copySupportFiles(destPath, current, { force: argv.force, platform });

    // Install selected components
    await installMultipleComponents(selectedComponents, destPath, current, { force: argv.force, platform });
    console.log("");
    ui.outro(
      process.exitCode
        ? ui.c.yellow("Done, with the warnings above.")
        : `${ui.c.green("Done.")} Import them from ${ui.c.cyan(`${where}/`)}`,
    );
    return;
  }

  // Passports are regenerated in place against the project's own copied
  // source, so a fork's passport describes the fork.
  if (argv.passport) {
    await runPassport({ check: argv.check, dest: argv.dest, platform });
    return;
  }

  // The skill goes to the project root, not component-lib, so it is handled
  // before anything reaches the component installer.
  if (argv.skill || isSkillWord(argv.add)) {
    // The skill follows the project like `add` does: gbs-native for React Native.
    const skillPlatforms = bothPlatforms ? ["web", "native"] : [detected.platform];
    if (bothPlatforms || detected.platform === "native" || argv.platform) {
      console.log(
        `Platform: ${bothPlatforms ? "web and native" : detected.platform} — ${bothPlatforms ? "--platform" : detected.reason}`,
      );
    }
    await installSkill(process.cwd(), {
      force: argv.force,
      targets: parseSkillTargets(argv.for),
      platforms: skillPlatforms,
      paths: parseSkillPaths(argv.paths),
    });

    // `-a --skill` leaves `add` empty, and `-a skill` names no component.
    if (!argv.add || isSkillWord(argv.add)) return;
  }

  if (!argv.add) {
    console.error(
      "Please specify a component to install using -a/--add, install the agent skill with --skill, use -i/--interactive for interactive mode, or -l/--list to see available components",
    );
    process.exit(1);
  }

  // Parse components (single or multiple)
  const componentInput = argv.add;
  announcePlatform();
  // Names resolve against both platforms, so `add AppBar` on the web is told
  // it is native only rather than that it does not exist.
  const components = dropUnavailable(
    parseMultipleComponents(componentInput).map(
      (component) =>
        normalizeComponent(component, current ? allCurrentComponents() : getAvailableComponents(current)) ||
        component,
    ),
    current,
    platform,
  );

  if (components.length === 0) {
    process.exit(1);
  }

  // Validate all components
  if (!validateComponents(components, current, platform)) {
    process.exit(1);
  }

  const destPath = resolveDestPath(argv.dest, platform);
  if (!assertPlatformFits(destPath, platform, argv.force)) return;
  await fs.ensureDir(destPath);

  const options = { force: argv.force, platform };
  await copySupportFiles(destPath, current, options);

  // Install components
  if (components.length === 1) {
    // Single component installation (existing behavior)
    await installComponentWithDependencies(components[0], destPath, current, options);
  } else {
    // Multiple components installation
    await installMultipleComponents(components, destPath, current, options);
  }
};

/**
 * One folder, one platform. A web install's gbs.css and shared/ do not belong
 * beside native components, and the reverse; --force is the way to switch.
 */
function assertPlatformFits(destPath, platform, force) {
  const other = native.platformConflict(destPath, platform);
  if (!other || force) return true;
  const where = path.relative(process.cwd(), destPath) || ".";
  console.error(
    `${ui.cross()} ${where}/ already holds a ${other} install, and this project is ${platform}.`,
  );
  console.error(
    `  Install into another folder with --dest, or pass --platform ${other} to add to it. --force switches the folder.`,
  );
  process.exitCode = 1;
  return false;
}

main().catch((error) => {
  console.error("Error:", error.message);
  process.exit(1);
});
