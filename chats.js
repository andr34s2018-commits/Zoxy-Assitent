// The conversation drawer
import { list, currentId, openChat, renameChat, removeChat, exportText, title } from "./memory.js";
import { download } from "./files.js";

const $ = (id) => document.getElementById(id);

export function initChats({ show, busy, forget }) {
  const make = (label, click, name) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ghost";
    b.textContent = label;
    if (name) b.setAttribute("aria-label", name);
    b.onclick = click;
    return b;
  };
  // The first tap asks, the second one deletes
  const sure = (button, action) => () => {
    if (button.dataset.sure) return action();
    button.dataset.sure = "1";
    button.textContent = "Sure?";
  };
  function draw() {
    $("chats").replaceChildren(...list($("search").value).map((c) => {
      const row = document.createElement("li");
      row.className = c.id === currentId() ? "on" : "";
      const open = make(c.title || "New chat", () => { openChat(c.id); $("drawer").close(); show(); });
      const edit = make("✎", () => {
        const input = document.createElement("input");
        input.value = c.title;
        input.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); input.blur(); } };
        input.onblur = () => { renameChat(c.id, input.value); draw(); show(); };
        open.replaceWith(input);
        input.focus();
      }, "Rename");
      const remove = make("🗑", null, "Delete");
      remove.onclick = sure(remove, () => { removeChat(c.id); draw(); show(); });
      row.append(open, edit, remove);
      return row;
    }));
  }
  $("menu").onclick = () => {
    if (busy()) return;
    $("search").value = "";
    $("wipe").textContent = "Delete all";
    delete $("wipe").dataset.sure;
    draw();
    $("drawer").showModal();
  };
  $("search").oninput = draw;
  $("drawer-close").onclick = () => $("drawer").close();
  // close the drawer before another window opens
  for (const id of ["calc", "shell"]) $(id).addEventListener("click", () => $("drawer").close(), true);
  $("export").onclick = () => download(`${title().replace(/[^\w ]+/g, "").trim() || "chat"}.md`, exportText());
  $("wipe").onclick = sure($("wipe"), () => { forget(); $("drawer").close(); show(); });
}
