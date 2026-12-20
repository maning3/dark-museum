"""把引擎、校準檔、題庫嵌進 template.html，輸出單檔 app.html。"""
import json, sys
from pathlib import Path

d = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent
cal = json.loads((d / "sd3_calibration.json").read_text(encoding="utf-8"))
# 只保留前端需要的欄位，並把浮點縮短
def r(x): return round(x, 5)
slim = {
    "items": {k: {"dim": v["dim"], "a": r(v["a"]), "b": [r(b) for b in v["b"]], "reversed": v["reversed"]} for k, v in cal["items"].items()},
    "dims": {k: {"theta_quantiles_0_to_100": [r(q) for q in v["theta_quantiles_0_to_100"]]} for k, v in cal["dims"].items()},
}
bank = json.loads((d / "bank.json").read_text(encoding="utf-8"))
data = {"cal": slim, "bank": bank}
html = (d / "template.html").read_text(encoding="utf-8")
html = html.replace("__MUSEUMCSS__", (d / "museum.css").read_text(encoding="utf-8"))
html = html.replace("__ENGINE__", (d / "engine.js").read_text(encoding="utf-8"))
html = html.replace("__NNJS__", (d / "nn.js").read_text(encoding="utf-8"))
_m = json.loads((d / "nn_model.json").read_text(encoding="utf-8"))
_m["types"] = json.loads((d / "nn_types.json").read_text(encoding="utf-8"))   # 答題型態（k-means 中心，見 README）
html = html.replace("__NNMODEL__", json.dumps(_m, separators=(",", ":")))
html = html.replace("__EXHIBITS__", (d / "exhibits.js").read_text(encoding="utf-8"))
html = html.replace("__MUSEUMJS__", (d / "museum.js").read_text(encoding="utf-8"))
html = html.replace("__DATA__", json.dumps(data, ensure_ascii=False, separators=(",", ":")))
(d / "app.html").write_text(html, encoding="utf-8")
(d / "index.html").write_text(html, encoding="utf-8")   # GitHub Pages 用的首頁
print("app.html", len(html), "bytes")
