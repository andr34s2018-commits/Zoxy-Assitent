// Keypad for the calculator tool; the maths is done by calculate() in tools.js
import { calculate } from "./tools.js";

const $ = (id) => document.getElementById(id);
const screen = $("sum");
const solve = () => ($("result").textContent = calculate(screen.value) ?? (screen.value.trim() ? "Not a calculation" : ""));

for (const key of ["C", "(", ")", "⌫", "7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "-", "0", ".", "^", "+", "√", "%", "x", "="]) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = key;
  button.onclick = () => {
    if (key === "=") return solve();
    if (key === "C") screen.value = "";
    else if (key === "⌫") screen.value = screen.value.slice(0, -1);
    else screen.value += key === "√" ? "sqrt(" : key === "%" ? "% of " : key;
    $("result").textContent = "";
  };
  $("keys").append(button);
}
screen.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); solve(); } };
$("calc-close").onclick = () => $("calculator").close();

export function openCalculator(expression) {
  if (expression !== undefined) screen.value = expression;
  solve();
  $("calculator").showModal();
}
