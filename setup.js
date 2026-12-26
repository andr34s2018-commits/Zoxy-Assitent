// The Setup tab: package installs for Python and JavaScript, compiler choice for the rest
export const ONLINE = { rust: "Rust", c: "C", "c++": "C++", java: "Java", go: "Go", php: "PHP", ruby: "Ruby", "c#": "C#" };
const KEY = "zoxy-setup";
export const config = { pip: [], npm: [], compiler: {}, flags: {} };
try { Object.assign(config, JSON.parse(localStorage.getItem(KEY))); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(config)); } catch {} };

let list;
export async function compilers(lang) {
  list ??= await (await fetch("https://wandbox.org/api/list.json", { signal: AbortSignal.timeout(20000) })).json();
  return list.filter((c) => c.language === ONLINE[lang]).map((c) => c.name);
}

const HELP = `PYTHON  pip / pip3 / python -m pip:
  pip install NAME...   pip uninstall NAME   pip list   pip freeze   pip show NAME
  pip install pygame    then run your pygame code: it opens full screen
JAVASCRIPT  npm, yarn, pnpm, bun:
  npm install NAME...   npm uninstall NAME   npm list   yarn add NAME
RUST  popular crates need no install: write "use rand;" and Run
COMPILERS (${Object.keys(ONLINE).join(", ")}):
  compilers LANG   use LANG COMPILER   flags LANG OPTIONS   reset LANG
OTHER  version   clear   help
Not possible here: apt, pkg, brew, gem, composer, go get, maven.`;

// install(tool, names) is supplied by the terminal, which owns the workers
export async function command(line, install) {
  let words = line.trim().split(/\s+/);
  if (/^(python3?|py)$/.test(words[0]) && words[1] === "-m") words = words.slice(2);
  let [tool = "", action = "", ...rest] = words;
  if (tool === "pip3") tool = "pip";
  if (["yarn", "pnpm", "bun"].includes(tool)) tool = "npm";
  if (tool === "npm") action = { i: "install", add: "install", remove: "uninstall", rm: "uninstall", ls: "list" }[action] ?? action;
  if (tool === "pip" || tool === "npm") {
    const installed = config[tool];
    if (action === "list" || action === "freeze") return installed.join("\n") || "Nothing installed yet.";
    if (rest.includes("-r")) return "Requirement files cannot be read. List the package names instead.";
    const names = rest.filter((n) => !n.startsWith("-") && /^(@[\w.-]+\/)?[\w.-]+([=<>@~^!][\w.<>=~^*-]*)?$/.test(n))
      .map((n) => (tool === "pip" && n.toLowerCase() === "pygame" ? "pygame-ce" : n));
    if (!names.length) return `Usage: ${tool} install NAME`;
    if (action === "show") return names.map((n) => `${n}: ${installed.includes(n) ? "installed" : "not installed"}`).join("\n");
    if (action === "uninstall") {
      config[tool] = installed.filter((n) => !names.includes(n));
      save();
      return `Removed ${names.join(", ")}`;
    }
    if (action !== "install") return HELP;
    const result = await install(tool, names);
    if (result !== "ok") return result;
    config[tool] = [...new Set([...installed, ...names])];
    save();
    return `Successfully installed ${names.join(" ")}`;
  }
  if (tool === "cargo") return "Nothing to install: write `use rand;` (or another popular crate) and press Run.";
  if (["apt", "apt-get", "pkg", "brew", "gem", "composer", "go", "mvn", "gradle"].includes(tool)) return `${tool} is not available: this is not a full Linux system.`;
  if (tool === "version" || tool === "--version") return "Python: Pyodide 314.0.8 on this device\nJavaScript: this device's WebView\nOthers: type compilers LANG";
  const lang = action?.toLowerCase();
  if (["compilers", "use", "flags", "reset"].includes(tool)) {
    if (!(lang in ONLINE)) return `Choose a language: ${Object.keys(ONLINE).join(", ")}`;
    if (tool === "compilers") return (await compilers(lang)).join("\n");
    if (tool === "use") {
      if (!(await compilers(lang)).includes(rest[0])) return `Unknown compiler. Type: compilers ${lang}`;
      config.compiler[lang] = rest[0];
    } else if (tool === "flags") config.flags[lang] = rest.join("\n");
    else { delete config.compiler[lang]; delete config.flags[lang]; }
    save();
    return "Saved.";
  }
  return HELP;
}
