# Trains ZImages from random weights. Usage: python training/train_zimages.py <dir with npm package emoji-datasource-google>
# Pictures: Noto Emoji (Apache 2.0)
import sys, json, time, os, numpy as np, jax, jax.numpy as jnp
from PIL import Image
names, pics = [], []
# two art styles: Noto (Apache 2.0) and Twemoji (CC-BY 4.0)
for style, root, cats in (("google", sys.argv[1] + "/package", ("Animals & Nature", "Food & Drink", "Travel & Places", "Objects", "Activities", "Smileys & Emotion", "People & Body")),
                          ("twitter", sys.argv[1] + "/tw/package", ("Animals & Nature", "Food & Drink", "People & Body"))):
    for e in json.load(open(root + "/emoji.json")):
        title = (e["name"] or e["short_name"]).lower().replace("_", " ")
        if not (e["category"] in cats or (style == "google" and title.endswith("heart"))) or not e["has_img_" + style]: continue
        im = Image.open(f"{root}/img/{style}/64/{e['image']}").convert("RGBA").resize((64, 64))
        bg = Image.new("RGBA", im.size, "white"); bg.alpha_composite(im)
        pics.append(np.asarray(bg.convert("RGB"), np.float32).ravel() / 255)
        names.append(list(dict.fromkeys([s.replace("_", " ") for s in e["short_names"]] + [title])))
Y = jnp.array(np.stack(pics)); n = len(names); r = np.random.default_rng(0)
N = lambda a, b, s: jnp.array(r.normal(0, s, (a, b)), jnp.float32)
P = [N(n, 128, 1), N(128, 640, .09), jnp.zeros(640), N(640, 640, .055), jnp.zeros(640), N(640, 12288, .025), jnp.zeros(12288)]
def net(P, ids):
    h = jax.nn.relu(P[0][ids] @ P[1] + P[2]); h = jax.nn.relu(h @ P[3] + P[4])
    return jax.nn.sigmoid(h @ P[5] + P[6])
@jax.jit
def step(P, m, v, t, ids, lr):
    l, g = jax.value_and_grad(lambda P: jnp.mean((net(P, ids) - Y[ids])**2))(P)
    m = [.9*a + .1*b for a, b in zip(m, g)]; v = [.99*a + .01*b*b for a, b in zip(v, g)]
    return [p - lr * (a / (1 - .9**t)) / (jnp.sqrt(b / (1 - .99**t)) + 1e-8) for p, a, b in zip(P, m, v)], m, v, l
m = [0*p for p in P]; v = [0*p for p in P]
t0, t = time.time(), 0
if os.path.exists("z9.ckpt.npz"):
    z = np.load("z9.ckpt.npz"); t = int(z["t"])
    P, m, v = ([jnp.array(z[f"{k}{i}"]) for i in range(7)] for k in "Pmv")
elif os.path.exists("zimages.ckpt.npz"):  # warm start from the last release
    z = np.load("zimages.ckpt.npz"); E = np.array(P[0])
    where = {x[0]: i for i, x in enumerate(json.load(open("zimages.json"))["names"])}
    for i, x in enumerate(names):
        if x[0] in where: E[i] = z["P0"][where[x[0]]]
    P = [jnp.array(E)] + [jnp.array(z[f"P{i}"]) for i in range(1, 7)]
    m = [0*p for p in P]; v = [0*p for p in P]
order = r.permutation(n)
while time.time() - t0 < 220:
    if (t * 64) % n < 64 or len(order) != n: order = r.permutation(n)
    ids = order[np.arange(t*64, t*64 + 64) % n]; t += 1
    P, m, v, l = step(P, m, v, t, ids, 1.6e-3 * max(.12, 1 - max(0, t - 13865) / 11000))
np.savez("z9.ckpt.npz", t=t, **{f"{k}{i}": np.asarray(a[i]) for k, a in zip("Pmv", (P, m, v)) for i in range(7)})
err = float(np.mean([np.mean((np.asarray(net(P, np.arange(i, min(i+64, n)))) - np.asarray(Y[i:i+64]))**2) for i in range(0, n, 64)]))
shapes, blobs = [], []
for p in P:
    a = np.asarray(p); s = float(np.abs(a).max() / 32767) or 1
    shapes.append([list(a.shape), s]); blobs.append(np.round(a / s).astype(np.int16).ravel())
np.concatenate(blobs).tofile("zimages.bin")
json.dump({"names": names, "shapes": shapes}, open("zimages.json", "w"), separators=(",", ":"))
print("pictures", n, "steps", t, "PSNR", round(-10*np.log10(err), 1))
pick = [next(i for i, k in enumerate(names) if w in k) for w in ("dog", "cat", "tiger", "rose", "palm tree", "apple", "car", "house")]
Image.fromarray((np.asarray(net(P, np.array(pick))).reshape(8, 64, 64, 3).transpose(1, 0, 2, 3).reshape(64, 512, 3) * 255).astype(np.uint8)).resize((1024, 128)).save("/tmp/z.png")
