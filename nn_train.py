"""Masked autoencoder on real SD3 answers (keyed 1-5) -> 6-d latent -> predicts all 27 items.

重現「展品生成網路」的訓練（純 numpy、手寫反向傳播、Adam）。
用法：python3 nn_train.py sd3_clean_keyed.csv [out_dir]
輸出：nn_weights.npz（float 權重）、nn_split.npz、nn_metrics.json。
之後用 export_nn.py（int8 量化 → nn_model.json）給瀏覽器用。

注意：這是把當初在分析環境跑的訓練整理成一支腳本。隨機種子與細節（損失只算在
全部 27 題、批次大小等）以這支腳本為準；重跑的數字會與已嵌入網頁的那一版略有差異，
網頁用的是 nn_weights.npz / nn_model.json 那一版（指標見 nn_metrics.json）。
"""
import sys, json, numpy as np

CSV = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else "."
rng = np.random.default_rng(7)

# ---------- 資料 ----------
raw = np.genfromtxt(CSV, delimiter=",", skip_header=1).astype(int)       # (N,27) 值 1..5
assert raw.shape[1] == 27 and raw.min() == 1 and raw.max() == 5
N = len(raw)
perm = rng.permutation(N)
ntr, nva = int(N * .8), int(N * .1)
tr, va, te = perm[:ntr], perm[ntr:ntr + nva], perm[ntr + nva:]
DIMS = [list(range(0, 9)), list(range(9, 18)), list(range(18, 27))]      # M, N, P


def make_mask(n, rg):
    """CAT 風格遮罩：每個維度至少 3 題、總共 11–22 題被觀察。"""
    m = np.zeros((n, 27), bool)
    for r in range(n):
        for d in DIMS:
            m[r, rg.choice(d, 3, replace=False)] = True
        total = rg.integers(11, 23)
        rest = np.flatnonzero(~m[r])
        extra = max(0, total - 9)
        m[r, rg.choice(rest, min(extra, len(rest)), replace=False)] = True
    return m


def encode_in(x, m):
    oh = np.zeros((len(x), 27, 5))
    oh[np.arange(len(x))[:, None], np.arange(27)[None], x - 1] = 1
    oh *= m[:, :, None]
    return np.concatenate([oh.reshape(len(x), -1), m.astype(float)], 1)  # 27*5+27 = 162


# ---------- 模型 ----------
H1, H2, Z, WD, NOISE = 48, 32, 6, 3e-3, 0.3
dims = [(162, H1), (H1, H2), (H2, Z), (Z, H2), (H2, H1), (H1, 135)]
names = ["W1", "W2", "W3", "V1", "V2", "V3"]
bn = ["b1", "b2", "b3", "c1", "c2", "c3"]
P = {}
for (i, o), w, b in zip(dims, names, bn):
    P[w] = rng.normal(0, np.sqrt(2 / i), (i, o)); P[b] = np.zeros(o)


def forward(X, noise=0.0, cache=False):
    a1 = np.maximum(X @ P["W1"] + P["b1"], 0)
    a2 = np.maximum(a1 @ P["W2"] + P["b2"], 0)
    z = a2 @ P["W3"] + P["b3"]
    zn = z + noise * rng.normal(size=z.shape) if noise else z
    d1 = np.maximum(zn @ P["V1"] + P["c1"], 0)
    d2 = np.maximum(d1 @ P["V2"] + P["c2"], 0)
    lg = (d2 @ P["V3"] + P["c3"]).reshape(len(X), 27, 5)
    lg -= lg.max(2, keepdims=True)
    p = np.exp(lg); p /= p.sum(2, keepdims=True)
    return (p, z, (X, a1, a2, zn, d1, d2)) if cache else (p, z)


def grads(X, y, m):
    p, z, (X0, a1, a2, zn, d1, d2) = forward(X, NOISE, True)
    n = len(X)
    t = np.zeros_like(p); t[np.arange(n)[:, None], np.arange(27)[None], y - 1] = 1
    dl = ((p - t) / (n * 27)).reshape(n, 135)                     # 對全部 27 題做交叉熵（含已觀察題）
    G = {}
    G["V3"] = d2.T @ dl; G["c3"] = dl.sum(0)
    dd2 = (dl @ P["V3"].T) * (d2 > 0)
    G["V2"] = d1.T @ dd2; G["c2"] = dd2.sum(0)
    dd1 = (dd2 @ P["V2"].T) * (d1 > 0)
    G["V1"] = zn.T @ dd1; G["c1"] = dd1.sum(0)
    dz = dd1 @ P["V1"].T
    G["W3"] = a2.T @ dz; G["b3"] = dz.sum(0)
    da2 = (dz @ P["W3"].T) * (a2 > 0)
    G["W2"] = a1.T @ da2; G["b2"] = da2.sum(0)
    da1 = (da2 @ P["W2"].T) * (a1 > 0)
    G["W1"] = X0.T @ da1; G["b1"] = da1.sum(0)
    for w in names: G[w] += WD * P[w]
    return G


def metrics(idx, masks):
    """只在「沒被觀察」的題上算：NLL、MAE（期望值）、準確率（眾數）。"""
    nll = mae = acc = cnt = 0
    for mk in masks:
        x = raw[idx]; m = mk[:len(idx)]
        p, _ = forward(encode_in(x, m))
        u = ~m
        pt = p[np.arange(len(x))[:, None], np.arange(27)[None], x - 1]
        nll += -np.log(pt[u] + 1e-12).sum()
        ev = (p * np.arange(1, 6)).sum(2)
        mae += np.abs(ev - x)[u].sum()
        acc += (p.argmax(2) + 1 == x)[u].sum()
        cnt += u.sum()
    return nll / cnt, mae / cnt, acc / cnt


val_masks = [make_mask(len(va), np.random.default_rng(100 + k)) for k in range(2)]
test_masks = [make_mask(len(te), np.random.default_rng(200 + k)) for k in range(5)]

# ---------- 訓練 ----------
EPOCHS, BS, LR0 = 60, 256, 3e-3
mom = {k: np.zeros_like(v) for k, v in P.items()}; vel = {k: np.zeros_like(v) for k, v in P.items()}
best = (9e9, None, -1); step = 0
for ep in range(EPOCHS):
    lr = LR0 * 0.5 * (1 + np.cos(np.pi * ep / EPOCHS))
    order = rng.permutation(tr)
    for s in range(0, len(order), BS):
        b = order[s:s + BS]
        m = make_mask(len(b), rng)
        G = grads(encode_in(raw[b], m), raw[b], m)
        step += 1
        for k in P:
            mom[k] = .9 * mom[k] + .1 * G[k]; vel[k] = .999 * vel[k] + .001 * G[k] ** 2
            mh = mom[k] / (1 - .9 ** step); vh = vel[k] / (1 - .999 ** step)
            P[k] -= lr * mh / (np.sqrt(vh) + 1e-8)
    v = metrics(va, val_masks)
    if v[0] < best[0]:
        best = (v[0], {k: a.copy() for k, a in P.items()}, ep)
    print(f"epoch {ep:2d} val NLL {v[0]:.4f} MAE {v[1]:.3f} acc {v[2]:.3f}")

P = best[1]
print("best epoch", best[2])

# ---------- 測試集：NN vs 題目邊際分布 ----------
nn_te = metrics(te, test_masks)
marg = np.stack([np.bincount(raw[tr][:, i] - 1, minlength=5) / len(tr) for i in range(27)])
nll = mae = acc = cnt = 0
for mk in test_masks:
    x = raw[te]; u = ~mk
    pt = marg[np.arange(27)[None], x - 1]
    nll += -np.log(pt[u]).sum(); mae += np.abs((marg * np.arange(1, 6)).sum(1)[None] - x)[u].sum()
    acc += (marg.argmax(1)[None] + 1 == x)[u].sum(); cnt += u.sum()
mg_te = (nll / cnt, mae / cnt, acc / cnt)
print("test NN", nn_te, "marginal", mg_te)
print("（IRT 基準是網頁引擎的 GRM，需用 engine.js 的參數另外算，見 nn_metrics.json。）")

np.savez(f"{OUT}/nn_weights_retrain.npz", **P)
np.savez(f"{OUT}/nn_split_retrain.npz", tr=tr, va=va, te=te)
json.dump({"test_NN": nn_te, "test_marginal": mg_te, "best_epoch": best[2],
           "cfg": [H1, H2, Z, WD, NOISE]}, open(f"{OUT}/nn_metrics_retrain.json", "w"), indent=1)
