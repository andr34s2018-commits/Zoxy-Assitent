# Trains ZoxyAssitent from scratch (random weights, numpy only, no pretrained model)
import numpy as np, json, re, time, sys, os
D, H = 1024, 64
INTENTS = r"""hello;hi;hey;good morning|Hello! I'm ZoxyAssitent. Ask me a basic programming question.
who are you;your name|I'm Zoxy Assistent. My built-in model is ZoxyAssitent, a very small one trained from scratch.
what can you do;help me|I answer basic programming questions and draw simple shapes, like: draw a red heart. For writing code and analyzing files, load a Light or Strong model.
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
MORE = r"""a string|A string is text.\n```python\ns = "hi".upper()\n```
a boolean|A boolean is true or false.
if else;a condition|```python\nif x > 0:\n    print("yes")\nelse:\n    print("no")\n```
a list comprehension|```python\nsquares = [n * n for n in range(5)]\n```
a tuple|A tuple is an ordered collection that cannot change: `t = (1, 2)`.
a closure|A closure is a function that remembers variables from where it was created.
inheritance|A class can reuse another class.\n```python\nclass Puppy(Dog):\n    pass\n```
a stack|A stack is last in, first out (push, pop).
a queue|A queue is first in, first out.
a linked list|A linked list is a chain of nodes, each pointing to the next.
a binary tree|A binary tree has nodes with at most two children.
a regular expression;regex|A regex matches text patterns, e.g. `\d+` matches digits.
reading a file;read a file in python|```python\nwith open("a.txt") as f:\n    text = f.read()\n```
a lambda function;arrow function|```javascript\nconst double = x => x * 2;\n```
git clone;git push|`git clone URL` copies a repo. `git push` uploads your commits.
an http status code;404 error|200 OK, 404 not found, 401 unauthorized, 500 server error.
a database|A database stores data so it can be queried, usually with SQL.
a compiler;interpreter|A compiler translates code before running. An interpreter runs it line by line.
react;a component|```jsx\nfunction Hi({ name }) { return <h1>Hi {name}</h1>; }\n```
sql insert;sql update|```sql\nINSERT INTO users (name) VALUES ('Ana');\nUPDATE users SET name = 'Bo' WHERE id = 1;\n```
unit testing|A unit test checks one piece of code.\n```python\nassert add(2, 2) == 4\n```"""
INTENTS += "\n" + MORE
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

T = ["{}", "what is {}", "explain {}", "how do i use {}", "show me {}", "can you tell me about {}", "{} example", "please {}", "what does {} mean", "i want to learn {}", "how to write {}"]
HELD = ["teach me {}", "give me info on {}"]  # never trained on, used to test
X, Y, TX, TY, A = [], [], [], [], []
for n, line in enumerate(INTENTS.split("\n")):
    keys, ans = line.split("|", 1)
    A.append(ans.replace("\\n", "\n"))
    for k in keys.split(";"):
        for t in T: X.append(feats(t.format(k))); Y.append(n)
        for t in HELD: TX.append(feats(t.format(k))); TY.append(n)
A.append("")
if len(sys.argv) > 1:  # everyday chat goes to the GPT, so teach the classifier to pass it on
    import glob, yaml
    talk = [str(c[0]) for f in sorted(glob.glob(sys.argv[1] + "/*.yml")) for c in yaml.safe_load(open(f))["conversations"]]
    known = {x.tobytes() for x in X}
    OFF = OFF + [t for t in talk[::2] if feats(t).tobytes() not in known]
for o in OFF: X.append(feats(o)); Y.append(len(A) - 1)
r = np.random.default_rng(1)
W1, b1 = r.normal(0, .1, (D, H)), np.zeros(H)
W2, b2 = r.normal(0, .1, (H, len(A))), np.zeros(len(A))
sparse = [(np.nonzero(x)[0], x[np.nonzero(x)[0]].astype(float)) for x in X]
STEPS, t0 = 2_000_000, time.time()
for step, i in enumerate(r.integers(0, len(X), STEPS).tolist()):
    idx, v = sparse[i]; lr = .2 * (1 - step / STEPS) + .002
    h = np.maximum(v @ W1[idx] + b1, 0)
    q = h @ W2 + b2; q = np.exp(q - q.max()); q /= q.sum(); q[Y[i]] -= 1
    dh = (W2 @ q) * (h > 0)
    W2 -= lr * h[:, None] * q; b2 -= lr * q
    W1[idx] -= lr * v[:, None] * dh; b1 -= lr * dh
acc = lambda X, Y: ((np.maximum(np.array(X) @ W1 + b1, 0) @ W2 + b2).argmax(1) == Y).mean()
print(f"steps {STEPS} seconds {time.time()-t0:.0f} answers {len(A)-1} train {acc(X, Y):.3f} unseen phrasing {acc(TX, TY):.3f}")
old = json.load(open("zoxyassitent.json")) if os.path.exists("zoxyassitent.json") else {}
json.dump(old | {"D": D, "A": A, "W": [np.round(p, 4).tolist() for p in (W1, b1, W2, b2)]}, open("zoxyassitent.json", "w"), separators=(",", ":"))
