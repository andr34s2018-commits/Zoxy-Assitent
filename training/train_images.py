# Trains the image part of ZoxyAssitent from scratch on procedurally drawn pictures
import numpy as np, json
def cat(x, y):
    ears = (y > .2) & (y < .85 - 2.2 * abs(abs(x) - .4))
    return (x*x + (y + .1)**2 < .36) | ears
SHAPES = {
 "circle": lambda x, y: x*x + y*y < .5,
 "square": lambda x, y: np.maximum(abs(x), abs(y)) < .65,
 "triangle": lambda x, y: (y > -.6) & (abs(x) < (.7 - y) * .55),
 "diamond": lambda x, y: abs(x) + abs(y) < .8,
 "heart": lambda x, y: ((1.4*x)**2 + (1.4*y)**2 - 1)**3 < (1.4*x)**2 * (1.4*y)**3,
 "star": lambda x, y: np.hypot(x, y) < .5 + .3*np.cos(5*(np.arctan2(y, x) - np.pi/2)),
 "ring": lambda x, y: abs(x*x + y*y - .42) < .18,
 "cross": lambda x, y: ((abs(x) < .25) & (abs(y) < .75)) | ((abs(y) < .25) & (abs(x) < .75)),
 "moon": lambda x, y: (x*x + y*y < .55) & ((x - .35)**2 + (y - .15)**2 > .35),
 "house": lambda x, y: ((abs(x) < .5) & (y > -.7) & (y < .1)) | ((y >= .1) & (abs(x) < (.75 - y) * 1.05)),
 "tree": lambda x, y: ((abs(x) < .13) & (y > -.8) & (y < -.3)) | ((y >= -.3) & (abs(x) < (.8 - y) * .55)),
 "flower": lambda x, y: np.hypot(x, y) < .45 + .35*abs(np.cos(3*np.arctan2(y, x))),
 "cat": cat,
}
F, N = [1, 2, 3, 4, 6], len(SHAPES)
def feats(x, y, k, s):
    cols = [x, y] + [f(np.pi * q * a) for a in (x, y) for q in F for f in (np.sin, np.cos)]
    return np.column_stack(cols + [np.eye(N)[k], s]).astype(np.float32)
r = np.random.default_rng(2)
sizes = [2 + 4*len(F) + N + 1, 96, 96, 96, 1]
P = []
for a, b in zip(sizes, sizes[1:]):
    P += [(r.normal(0, 1, (a, b)) * np.sqrt(2 / a)).astype(np.float32), np.zeros(b, np.float32)]
m = [0*p for p in P]; v = [0*p for p in P]
def forward(X):
    hs = [X]
    for i in (0, 2, 4): hs.append(np.maximum(hs[-1] @ P[i] + P[i+1], 0))
    return hs, 1 / (1 + np.exp(-np.clip(hs[-1] @ P[6] + P[7], -30, 30)))
STEPS, B = 12000, 1024
for t in range(1, STEPS + 1):
    x, y = r.uniform(-1, 1, (2, B)); k = r.integers(0, N, B); s = r.uniform(.7, 1, B)
    truth = np.zeros((B, 1), np.float32)
    for n, f in enumerate(SHAPES.values()):
        sel = k == n; truth[sel, 0] = f(x[sel] / s[sel], y[sel] / s[sel])
    hs, out = forward(feats(x, y, k, s))
    d = (out - truth) / B
    G = [None]*8
    for i in (6, 4, 2, 0):
        G[i] = hs[i//2].T @ d; G[i+1] = d.sum(0)
        if i: d = d @ P[i].T * (hs[i//2] > 0)
    lr = .01 * (1 - t / STEPS) + .0003
    for j, g in enumerate(G):
        m[j] = .9*m[j] + .1*g; v[j] = .999*v[j] + .001*g*g
        P[j] -= lr * (m[j] / (1 - .9**t)) / (np.sqrt(v[j] / (1 - .999**t)) + 1e-8)
g = np.linspace(-1, 1, 96); x, y = (a.ravel() for a in np.meshgrid(g, g)); s = np.full(x.size, .9)
ious = []
for n, f in enumerate(SHAPES.values()):
    a = forward(feats(x, y, np.full(x.size, n), s))[1][:, 0] > .5; b = f(x/s, y/s)
    ious.append((a & b).sum() / (a | b).sum())
print("steps", STEPS, "pixel samples", STEPS*B, "mean IoU", round(float(np.mean(ious)), 3), "worst", round(float(min(ious)), 3))
model = json.load(open("zoxyassitent.json"))
model["img"] = {"shapes": list(SHAPES), "F": F, "W": [np.round(p, 4).tolist() for p in P]}
json.dump(model, open("zoxyassitent.json", "w"), separators=(",", ":"))
