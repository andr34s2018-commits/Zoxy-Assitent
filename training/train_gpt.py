# Small word-level GPT trained from random weights. Run repeatedly: it resumes from v10.ckpt.npz
# Data: english/*.yml from github.com/gunthercox/chatterbot-corpus (BSD-3)
import sys, glob, re, time, json, os, collections, numpy as np, jax, jax.numpy as jnp, yaml
tok = lambda s: re.findall(r"[a-z0-9']+|[.,!?]|[\U0001F300-\U0001FAFF\u2600-\u27BF]", s.lower())
pairs = []
for f in sorted(glob.glob(sys.argv[1] + "/*.yml")):
    for c in yaml.safe_load(open(f))["conversations"]:
        pairs += [(tok(str(a)), tok(str(b))) for a, b in zip(c, c[1:])]
pairs *= 3  # keep small talk prominent
for d in json.load(open(sys.argv[1] + "/Topical-Chat-master/conversations/train.json")).values():
    turns = [tok(c["message"]) for c in d["content"]]
    pairs += [(a, b) for a, b in zip(turns, turns[1:]) if 1 < len(a) <= 16 and 1 < len(b) <= 16][:2]
pairs = pairs[:11000]
FACE = {"hello": "👋", "hi": "👋", "love": "❤", "good": "😊", "great": "🎉", "thank": "🙏", "music": "🎵", "food": "🍔", "sorry": "😔", "joke": "😂", "yes": "👍", "book": "📚", "computer": "💻", "game": "🎮"}
NEW = """can you code?|yes, i can show simple programs and run javascript.
can you do math?|yes, send me a calculation.
can you draw?|yes, my friend zimages can make pictures.
i am sad|i am sorry to hear that. do you want to talk about it?
i am happy|that is wonderful news!
i am tired|please take a short rest.
i am bored|we can chat, solve math, or draw a picture.
good night|good night, sleep well.
good morning|good morning, have a nice day!
see you later|see you, take care!
what are you doing?|i am chatting with you.
do you speak english?|yes, i speak english.
😊|you look happy today.
😢|oh no, what happened?
❤|sending love back to you.
do you remember me?|yes, i keep our conversation on your phone.
can you run code?|yes, open the terminal and press run.
can you make a website?|write html in the terminal and run it in full screen.
thank you so much|you are very welcome!
how was your day?|my day is good because we are talking.
i have a question|sure, what would you like to ask?
help me study|of course. which topic are you studying?
you are smart|thank you, i am still learning.
you are wrong|sorry about that. can you tell me more?"""
pairs += [(tok(q), tok(a)) for q, a in (line.split("|") for line in NEW.split("\n"))] * 25
for e in json.load(open(sys.argv[1] + "/package/emoji.json")):
    kind, x = e.get("subcategory", ""), (e["name"] or "").lower()
    group = "animal" if kind.startswith("animal") else "plant" if kind.startswith("plant") else "food" if kind.startswith("food") else None
    if group and " " not in x and x:
        for q, a in ((f"what is a {x}?", f"a {x} is a kind of {group}."), (f"do you like the {x}?", f"yes, i like the {x}."), (f"tell me about the {x}.", f"the {x} is a {group} that many people know.")):
            pairs.append((tok(q), tok(a)))
pairs = [(a, b + [next((f for w, f in FACE.items() if w in a or w in b), "🙂")]) for a, b in pairs]
count = collections.Counter(w for a, b in pairs for w in a + b)
vocab = ["<pad>", "<u>", "<bot>", "<end>", "<unk>"] + [w for w, _ in count.most_common(7600)]
ix = {w: i for i, w in enumerate(vocab)}
L, D, H, NL, B = 40, 128, 4, 3, 16
enc = lambda ws: [ix.get(w, 4) for w in ws]
data = np.zeros((len(pairs), L + 1), np.int32)
for n, (a, b) in enumerate(pairs):
    s = ([1] + enc(a)[:18] + [2] + enc(b) + [3])[:L + 1]
    data[n, :len(s)] = s
r = np.random.default_rng(0)
N = lambda *s: jnp.array(r.normal(0, .02, s), jnp.float32)
P = {"E": N(len(vocab), D), "P": N(L, D), "g": jnp.ones(D), "b": jnp.zeros(D)}
for l in range(NL):
    P |= {f"qkv{l}": N(D, 3*D), f"o{l}": N(D, D), f"w{l}": N(D, 4*D), f"c{l}": jnp.zeros(4*D), f"v{l}": N(4*D, D), f"d{l}": jnp.zeros(D),
          f"g{l}": jnp.ones(D), f"b{l}": jnp.zeros(D), f"h{l}": jnp.ones(D), f"e{l}": jnp.zeros(D)}
def ln(x, g, b): return (x - x.mean(-1, keepdims=True)) / jnp.sqrt(x.var(-1, keepdims=True) + 1e-5) * g + b
def loss(P, x):
    inp, y = x[:, :-1], x[:, 1:]
    h = P["E"][inp] + P["P"]
    mask = jnp.tril(jnp.ones((L, L), bool))
    for l in range(NL):
        q, k, v = jnp.split(ln(h, P[f"g{l}"], P[f"b{l}"]) @ P[f"qkv{l}"], 3, -1)
        q, k, v = (a.reshape(len(x), L, H, D//H).transpose(0, 2, 1, 3) for a in (q, k, v))
        att = jax.nn.softmax(jnp.where(mask, q @ k.transpose(0, 1, 3, 2) / (D//H)**.5, -1e9))
        h = h + (att @ v).transpose(0, 2, 1, 3).reshape(len(x), L, D) @ P[f"o{l}"]
        m = jax.nn.relu(ln(h, P[f"h{l}"], P[f"e{l}"]) @ P[f"w{l}"] + P[f"c{l}"])
        h = h + m @ P[f"v{l}"] + P[f"d{l}"]
    lp = jax.nn.log_softmax(ln(h, P["g"], P["b"]) @ P["E"].T)
    w = y > 0
    return -(jnp.take_along_axis(lp, y[..., None], -1)[..., 0] * w).sum() / w.sum()
@jax.jit
def step(P, m, v, t, x):
    l, g = jax.value_and_grad(loss)(P, x)
    m = jax.tree.map(lambda m, g: .9*m + .1*g, m, g)
    v = jax.tree.map(lambda v, g: .99*v + .01*g*g, v, g)
    P = jax.tree.map(lambda p, m, v: p - 1.5e-3 * (m / (1 - .9**t)) / (jnp.sqrt(v / (1 - .99**t)) + 1e-8), P, m, v)
    return P, m, v, l
m = jax.tree.map(jnp.zeros_like, P); v = jax.tree.map(jnp.zeros_like, P); t = 0
fresh = not os.path.exists("v10.ckpt.npz")
if fresh:  # warm start from the previous release, matching words by name
    old = json.load(open("gpt.json")); w = np.fromfile("gpt.bin", np.float32); off = 0
    where = {x: i for i, x in enumerate(old["vocab"])}
    for k, shape in old["shapes"]:
        a = w[off:off + int(np.prod(shape))].reshape(shape); off += a.size
        if k == "E":
            E = np.array(P["E"])
            for i, x in enumerate(vocab):
                if x in where: E[i] = a[where[x]]
            a = E
        P[k] = jnp.array(a)
if not fresh:
    z = np.load("v10.ckpt.npz"); t = int(z["t"])
    P, m, v = ({k: jnp.array(z[p + k]) for k in P} for p in "Pmv")
t0 = time.time()
while time.time() - t0 < 250:
    t += 1
    P, m, v, l = step(P, m, v, t, data[r.integers(0, len(data), B) if t % 7 else (np.arange(B) + t) % len(data)])
np.savez("v10.ckpt.npz", t=t, **{p + k: np.array(d[k]) for p, d in (("P", P), ("m", m), ("v", v)) for k in d})
keys = list(P)
np.concatenate([np.asarray(P[k], np.float32).ravel() for k in keys]).tofile("gpt.bin")
json.dump({"vocab": vocab, "L": L, "D": D, "H": H, "NL": NL, "shapes": [[k, list(P[k].shape)] for k in keys]}, open("gpt.json", "w"), separators=(",", ":"))
print("steps", t, "tokens", t*B*L, "loss", round(float(l), 3), "pairs", len(pairs), "vocab", len(vocab))
