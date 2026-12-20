"""SD3 自適應測驗引擎（Graded Response Model + EAP）。

校準檔 sd3_calibration.json 由 SD3 公開資料 (n=17,715) 擬合而來。
所有輸入的作答都是「計分方向後」的值（反向題已做 6-x）；
呼叫端用 key_response() 轉換。
"""
import json
import random
import numpy as np

GRID = np.linspace(-4, 4, 161)
PRIOR = np.exp(-GRID ** 2 / 2)
PRIOR = PRIOR / PRIOR.sum()
DIMS = ["M", "N", "P"]


def load_calibration(path):
    return json.load(open(path, encoding="utf-8"))


def key_response(item, raw, reversed_items):
    return 6 - raw if item in reversed_items else raw


def cat_probs(a, b, th=GRID):
    ps = 1 / (1 + np.exp(-a * (th[:, None] - np.asarray(b)[None, :])))
    ps = np.hstack([np.ones((len(th), 1)), ps, np.zeros((len(th), 1))])
    return ps[:, :-1] - ps[:, 1:]


def item_info(a, b, th=GRID):
    """GRM 的 Fisher information，逐 theta。"""
    ps = 1 / (1 + np.exp(-a * (th[:, None] - np.asarray(b)[None, :])))
    ps = np.hstack([np.ones((len(th), 1)), ps, np.zeros((len(th), 1))])
    dps = a * ps * (1 - ps)
    dP = dps[:, :-1] - dps[:, 1:]
    P = np.clip(ps[:, :-1] - ps[:, 1:], 1e-12, None)
    return (dP ** 2 / P).sum(axis=1)


class Bank:
    def __init__(self, cal):
        self.cal = cal
        self.items = cal["items"]
        self.dim_items = {d: [k for k, v in self.items.items() if v["dim"] == d] for d in DIMS}
        self.loglik = {k: np.log(np.clip(cat_probs(v["a"], v["b"]), 1e-9, 1)) for k, v in self.items.items()}
        self.info = {k: item_info(v["a"], v["b"]) for k, v in self.items.items()}
        self.reversed = {k for k, v in self.items.items() if v["reversed"]}
        self.quant = {d: np.array(cal["dims"][d]["theta_quantiles_0_to_100"]) for d in DIMS}

    def percentile(self, d, theta):
        q = self.quant[d]
        return float(np.interp(theta, q, np.arange(101)))


class Session:
    """一位受測者的自適應測驗狀態。"""

    def __init__(self, bank, se_stop=0.45, min_per_dim=3, max_total=27, top_k=1, shuffle=False, rng=None):
        """top_k>1：在資訊量最高的前 k 題裡隨機挑一題（randomesque 曝光控制）；
        shuffle=True：維度輪流的順序隨機。兩者預設關閉，結果完全可重現。"""
        self.bank, self.se_stop, self.min_per_dim, self.max_total = bank, se_stop, min_per_dim, max_total
        self.top_k, self.shuffle = top_k, shuffle
        self.rng = rng if rng is not None else random.Random()
        self.ll = {d: np.zeros(len(GRID)) for d in DIMS}
        self.asked = []          # 已出過的題（含跳過）
        self.answered = {d: 0 for d in DIMS}

    def update(self, item, keyed_response):
        d = self.bank.items[item]["dim"]
        self.asked.append(item)
        if keyed_response is not None:     # None = 受測者跳過
            self.ll[d] += self.bank.loglik[item][:, keyed_response - 1]
            self.answered[d] += 1

    def posterior(self, d):
        lp = self.ll[d] - self.ll[d].max()
        p = np.exp(lp) * PRIOR
        return p / p.sum()

    def estimate(self, d):
        p = self.posterior(d)
        th = float(p @ GRID)
        se = float(np.sqrt(p @ (GRID - th) ** 2))
        return th, se

    def remaining(self, d):
        return [k for k in self.bank.dim_items[d] if k not in self.asked]

    def dim_done(self, d):
        if not self.remaining(d):
            return True
        if self.answered[d] < self.min_per_dim:
            return False
        return self.estimate(d)[1] < self.se_stop

    def done(self):
        if len(self.asked) >= self.max_total:
            return True
        return all(self.dim_done(d) for d in DIMS)

    def next_item(self):
        """先補足每個維度的最低題數；之後挑「SE 最大且未達標」的維度，
        在該維度內選對後驗加權資訊量最大的題。"""
        need = [d for d in DIMS if self.answered[d] < self.min_per_dim and self.remaining(d)]
        if need:
            m = min(self.answered[x] for x in need)
            cands = [x for x in need if self.answered[x] == m]
            d = self.rng.choice(cands) if self.shuffle else cands[0]
        else:
            open_d = [d for d in DIMS if not self.dim_done(d)]
            if not open_d:
                return None
            d = max(open_d, key=lambda x: self.estimate(x)[1])
        p = self.posterior(d)
        ranked = sorted(self.remaining(d), key=lambda k: -float(p @ self.bank.info[k]))
        top = ranked[:max(1, self.top_k)]
        return self.rng.choice(top) if len(top) > 1 else top[0]

    def result(self):
        out = {}
        for d in DIMS:
            th, se = self.estimate(d)
            out[d] = {"theta": th, "se": se, "n": self.answered[d],
                      "pct": self.bank.percentile(d, th),
                      "pct_lo": self.bank.percentile(d, th - se),
                      "pct_hi": self.bank.percentile(d, th + se)}
        return out
