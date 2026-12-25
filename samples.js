const PY = `import random
x, bx, by, score = 150, 180, 0, 0

def frame(events):
    global x, bx, by, score
    for e in events:
        if e == "left": x -= 30
        if e == "right": x += 30
        if e.startswith("tap"): x = int(e.split()[1]) - 30
    by += 8
    if by > 440:
        if x <= bx <= x + 60: score += 1
        bx, by = random.randint(20, 340), 0
    print("@clear #102030")
    print(f"@rect {x} 440 60 14 orange")
    print(f"@circle {bx} {by} 10 yellow")
    print(f"@text 12 30 22 white Score {score}")`;
const JS = `let x = 150, bx = 180, by = 0, score = 0;

function frame(events) {
  for (const e of events) {
    if (e === "left") x -= 30;
    if (e === "right") x += 30;
    if (e.startsWith("tap")) x = Number(e.split(" ")[1]) - 30;
  }
  by += 8;
  if (by > 440) {
    if (bx >= x && bx <= x + 60) score++;
    bx = 20 + Math.floor(Math.random() * 320);
    by = 0;
  }
  console.log("@clear #102030");
  console.log("@rect " + x + " 440 60 14 orange");
  console.log("@circle " + bx + " " + by + " 10 yellow");
  console.log("@text 12 30 22 white Score " + score);
}`;
// Compiled languages: all moves so far arrive on stdin, the program prints the current picture
const DRAW = "@clear #102030\\n@circle 300 420 20 yellow\\n@rect %d %d 40 40 orange\\n@text 20 40 20 white Reach the yellow dot\\n";
const C_LOOP = `while (scanf("%31s", m) == 1) {
    if (!strcmp(m, "left")) x -= 40;
    if (!strcmp(m, "right")) x += 40;
    if (!strcmp(m, "up")) y -= 40;
    if (!strcmp(m, "down")) y += 40;
  }`;
export const SAMPLES = {
  python: PY,
  javascript: JS,
  c: `#include <stdio.h>\n#include <string.h>\nint main() {\n  int x = 160, y = 200; char m[32];\n  ${C_LOOP}\n  printf("${DRAW}", x, y);\n}`,
  "c++": `#include <cstdio>\n#include <cstring>\nint main() {\n  int x = 160, y = 200; char m[32];\n  ${C_LOOP}\n  printf("${DRAW}", x, y);\n}`,
  rust: `use std::io::BufRead;\nfn main() {\n    let (mut x, mut y) = (160, 200);\n    for line in std::io::stdin().lock().lines() {\n        match line.unwrap().as_str() {\n            "left" => x -= 40,\n            "right" => x += 40,\n            "up" => y -= 40,\n            "down" => y += 40,\n            _ => {}\n        }\n    }\n    print!("@clear #102030\\n@circle 300 420 20 yellow\\n@rect {} {} 40 40 orange\\n", x, y);\n}`,
  java: `import java.util.*;\nclass Main {\n  public static void main(String[] args) {\n    int x = 160, y = 200;\n    Scanner in = new Scanner(System.in);\n    while (in.hasNextLine()) {\n      String m = in.nextLine();\n      if (m.equals("left")) x -= 40;\n      if (m.equals("right")) x += 40;\n      if (m.equals("up")) y -= 40;\n      if (m.equals("down")) y += 40;\n    }\n    System.out.printf("${DRAW}", x, y);\n  }\n}`,
  go: `package main\nimport "fmt"\nfunc main() {\n\tx, y := 160, 200\n\tvar m string\n\tfor {\n\t\tif _, err := fmt.Scan(&m); err != nil { break }\n\t\tswitch m {\n\t\tcase "left": x -= 40\n\t\tcase "right": x += 40\n\t\tcase "up": y -= 40\n\t\tcase "down": y += 40\n\t\t}\n\t}\n\tfmt.Printf("${DRAW}", x, y)\n}`,
  php: `<?php\n$x = 160; $y = 200;\nwhile (($m = fgets(STDIN)) !== false) {\n  $m = trim($m);\n  if ($m == "left") $x -= 40;\n  if ($m == "right") $x += 40;\n  if ($m == "up") $y -= 40;\n  if ($m == "down") $y += 40;\n}\nprintf("${DRAW}", $x, $y);`,
  ruby: `x, y = 160, 200\n$stdin.each_line do |m|\n  case m.strip\n  when "left" then x -= 40\n  when "right" then x += 40\n  when "up" then y -= 40\n  when "down" then y += 40\n  end\nend\nprintf("${DRAW}", x, y)`,
  "c#": `using System;\nclass P {\n  static void Main() {\n    int x = 160, y = 200; string m;\n    while ((m = Console.ReadLine()) != null) {\n      if (m == "left") x -= 40;\n      if (m == "right") x += 40;\n      if (m == "up") y -= 40;\n      if (m == "down") y += 40;\n    }\n    Console.Write("@clear #102030\\n@circle 300 420 20 yellow\\n@rect {0} {1} 40 40 orange\\n", x, y);\n  }\n}`,
  html: `<canvas id="c" width="300" height="300" style="background:#102030;width:100%"></canvas>\n<script>\nconst g = c.getContext("2d");\nc.onpointerdown = (e) => { g.fillStyle = "orange"; g.fillRect(e.offsetX * 300 / c.clientWidth - 10, e.offsetY * 300 / c.clientHeight - 10, 20, 20); };\n</script>`,
};
