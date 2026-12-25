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

const HELP = `pip install NAME...     pip uninstall NAME    pip list
npm install NAME...     npm uninstall NAME    npm list
compilers LANG          show compiler versions
use LANG COMPILER       pick a version
flags LANG OPTIONS      compiler options, e.g. flags c++ -std=c++20 -O2
reset LANG              back to the default compiler
Languages: ${Object.keys(ONLINE).join(", ")}
Rust: popular crates work by writing use, without installing. Go, Java or Ruby packages cannot be installed.`;

// install(tool, names) is supplied by the terminal, which owns the workers
export async function command(line, install) {
  const [tool = "", action, ...rest] = line.trim().split(/\s+/);
  if (tool === "pip" || tool === "npm") {
    const names = rest.filter((n) => /^(@[\w.-]+\/)?[\w.-]+([=<>@~^][\w.<>=~^-]*)?$/.test(n));
    if (action === "list") return config[tool].join("\n") || "Nothing installed yet.";
    if (!names.length) return `Usage: ${tool} install NAME`;
    if (action === "uninstall") {
      config[tool] = config[tool].filter((n) => !names.includes(n));
      save();
      return `Removed ${names.join(", ")}`;
    }
    if (action !== "install" && action !== "i") return HELP;
    const result = await install(tool, names);
    if (result === "ok") {
      config[tool] = [...new Set([...config[tool], ...names])];
      save();
      return `Installed ${names.join(", ")}`;
    }
    return result;
  }
  if (tool === "cargo") return "Nothing to install: write `use rand;` (or another popular crate) and press Run. Program input does not work with crates.";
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
