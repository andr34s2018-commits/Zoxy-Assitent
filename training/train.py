# Trains Zoxy Tiny from scratch (random weights, numpy only, no pretrained model)
import numpy as np, json, re
D, H = 1024, 64
INTENTS = r"""hello;hi;hey;good morning|Hello! I'm Zoxy Tiny. Ask me a basic programming question.
who are you;your name|I'm Zoxy Assistent. This is Zoxy Tiny, a very small model trained from scratch.
what can you do;help me|I answer basic programming questions and remember what you teach me. For writing code and analyzing files, load a Light or Strong model.
thanks;thank you|You're welcome!
a variable|A variable is a name for a value.\n```python\nage = 20\n```
a function|A function is reusable code that takes input and returns output.\n```python\ndef add(a, b):\n    return a + b\n```
a loop;for loop;while loop|A loop repeats code.\n```python\nfor i in range(3):\n    print(i)\n```
an array;a list|An array holds ordered values, indexed from 0.\n```javascript\nconst a = [1, 2, 3];\n```
a dictionary;hash map|A dictionary maps keys to values.\n```python\nuser = {"name": "Ana"}\n```
recursion|Recursion is a function calling itself, with a base case to stop.\n```python\ndef fact(n):\n    return 1 if n < 2 else n * fact(n - 1)\n```
a class;object oriented programming;oop|A class is a blueprint for objects.\n```python\nclass Dog:\n    def bark(self):\n        return "Woof"\n```
async await;a promise|async/await waits for slow work without blocking.\n```javascript\nconst data = await (await fetch(url)).json();\n```
git commit|`git add .` then `git commit -m "message"` saves a snapshot.
git branch;git merge|`git switch -c feature` creates a branch. `git merge feature` merges it.
sql select;sql query|```sql\nSELECT name FROM users WHERE age > 18 ORDER BY name;\n```
sql join|A join combines tables.\n```sql\nSELECT * FROM orders o JOIN users u ON u.id = o.user_id;\n```
html|HTML defines page structure.\n```html\n<h1>Title</h1>\n<p>Text</p>\n```
css;flexbox|CSS styles pages. Center with flexbox:\n```css\n.box { display: flex; justify-content: center; align-items: center; }\n```
an api;rest api|An API lets programs talk. REST uses HTTP methods like GET, POST, PUT and DELETE.
json|JSON is a text data format.\n```json\n{"name": "Zoxy", "version": 2}\n```
debugging;fix a bug;my code has an error|Read the error, find the line, reproduce it, then change one thing at a time. A Light or Strong model can inspect your code.
exception;error handling;try catch|```python\ntry:\n    x = int("a")\nexcept ValueError as e:\n    print(e)\n```
a pointer|A pointer stores a memory address.\n```c\nint x = 5; int *p = &x;\n```
big o notation|Big O describes how cost grows with input: O(1), O(log n), O(n), O(n²).
binary search|Binary search halves a sorted list each step: O(log n).
sorting;sort a list|```python\nnums.sort()\n```\n```javascript\nnums.sort((a, b) => a - b);\n```
docker|Docker packages an app with its dependencies into a container.
hello world in python|```python\nprint("Hello, world!")\n```
hello world in javascript|```javascript\nconsole.log("Hello, world!");\n```
hello world in java|```java\nclass Main { public static void main(String[] a) { System.out.println("Hello, world!"); } }\n```
hello world in c++;hello world in cpp|```cpp\n#include <iostream>\nint main() { std::cout << "Hello, world!"; }\n```
hello world in go|```go\npackage main\nimport "fmt"\nfunc main() { fmt.Println("Hello, world!") }\n```
hello world in rust|```rust\nfn main() { println!("Hello, world!"); }\n```
hello world in php|```php\n<?php echo "Hello, world!";\n```
hello world in kotlin|```kotlin\nfun main() = println("Hello, world!")\n```"""
OFF = "what is the weather today|tell me a joke|who won the game|i am hungry|play some music|what time is it|recommend a movie|how old is the earth|buy a new phone|qwerty asdf zxcv|the price of gold|cook fried rice|my cat is sleeping|translate this sentence|book a flight".split("|")

def feats(s):
    s = re.sub(r"[^a-z0-9+#]+", " ", s.lower()).strip()
    p = f" {s} "
    x = np.zeros(D, np.float32)
    for g, w in [("w:" + t, 2) for t in s.split()] + [(p[i:i+3], 1) for i in range(len(p) - 2)]:
        h = 0
        for c in g: h = (h * 31 + ord(c)) & 0xFFFFFFFF
        x[h % D] += w
    return x / (np.linalg.norm(x) or 1)

T = ["{}", "what is {}", "explain {}", "how do i use {}", "show me {}", "can you tell me about {}", "{} example", "please {}"]
X, Y, A = [], [], []
for n, line in enumerate(INTENTS.split("\n")):
    keys, ans = line.split("|", 1)
    A.append(ans.replace("\\n", "\n"))
    for k in keys.split(";"):
        for t in T: X.append(feats(t.format(k))); Y.append(n)
A.append("")  # unknown class
for o in OFF * 6: X.append(feats(o)); Y.append(len(A) - 1)
X, Y = np.array(X), np.array(Y)
r = np.random.default_rng(1)
P = [r.normal(0, .1, (D, H)), np.zeros(H), r.normal(0, .1, (H, len(A))), np.zeros(len(A))]
m = [0 * p for p in P]; v = [0 * p for p in P]
for step in range(1, 601):
    i = r.integers(0, len(X), 64)
    h = np.maximum(X[i] @ P[0] + P[1], 0)
    z = h @ P[2] + P[3]
    q = np.exp(z - z.max(1, keepdims=True)); q /= q.sum(1, keepdims=True)
    q[np.arange(64), Y[i]] -= 1; q /= 64
    dh = q @ P[2].T * (h > 0)
    for k, g in enumerate([X[i].T @ dh, dh.sum(0), h.T @ q, q.sum(0)]):
        m[k] = .9 * m[k] + .1 * g; v[k] = .999 * v[k] + .001 * g * g
        P[k] -= .01 * (m[k] / (1 - .9**step)) / (np.sqrt(v[k] / (1 - .999**step)) + 1e-8)
pred = (np.maximum(X @ P[0] + P[1], 0) @ P[2] + P[3]).argmax(1)
print("train accuracy", (pred == Y).mean())
json.dump({"D": D, "A": A, "W": [np.round(p, 4).tolist() for p in P]}, open("tiny.json", "w"), separators=(",", ":"))
