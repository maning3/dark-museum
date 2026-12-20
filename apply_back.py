import json
E=[]
def ed(o,n): E.append({"old_text":o,"new_text":n})
ed('  <details class="orig"><summary>這題對應的量表原句</summary><div class="en" id="qen"></div></details>\n','')
ed('<span id="hint">可按鍵盤 1–5 作答</span>','<span id="hint">按鍵盤 1–5 作答，Backspace 回上一題</span>')
ed('<div class="skip"><button class="btn ghost" id="skipbtn">這題不想回答</button>','<div class="skip"><span><button class="btn ghost" id="backbtn" type="button" disabled>← 上一題</button> <button class="btn ghost" id="skipbtn">這題不想回答</button></span>')
ed("let sess = null, cur = null, log = [], museum = null, exhibits = [];","let sess = null, cur = null, log = [], snaps = [], museum = null, exhibits = [];")
ed("$('skipbtn').addEventListener('click', () => answer(null));","$('skipbtn').addEventListener('click', () => answer(null));\n$('backbtn').addEventListener('click', back);")
ed("log = []; SHOW('s-quiz'); next(); }","log = []; snaps = []; SHOW('s-quiz'); next(); }")
ed("""  if (!cur) return finish();
  const it = DATA.bank.items[cur];
  const sc = SC[cur];""","""  if (!cur) return finish();
  show(null);
}

function show(prevRaw) {
  const sc = SC[cur];""")
ed("""  $('qen').textContent = it.zh + '\\n' + it.en;
  $('qen').style.whiteSpace = 'pre-line';
  document.querySelector('.orig').open = false;
""","  $('backbtn').disabled = !log.length;\n")
ed("    b.addEventListener('click', () => answer(i + 1));","    if (prevRaw === i + 1) b.style.borderColor = 'var(--gold)';\n    b.addEventListener('click', () => answer(i + 1));")
ed("""  const keyed = raw == null ? null : E.keyResponse(bank, cur, raw);
  sess.update(cur, keyed);""","""  const keyed = raw == null ? null : E.keyResponse(bank, cur, raw);
  const cp = o => { const r = {}; Object.keys(o).forEach(k => r[k] = Array.isArray(o[k]) ? o[k].slice() : o[k]); return r; };
  snaps.push({ item: cur, ll: cp(sess.ll), answered: cp(sess.answered), asked: sess.asked.slice() });
  sess.update(cur, keyed);""")
ed("""document.addEventListener('keydown', e => {
  if ($('s-quiz').classList.contains('hidden') || !cur) return;""","""function back() {
  if (!log.length || !snaps.length) return;
  const s = snaps.pop(), last = log.pop();
  sess.ll = s.ll; sess.answered = s.answered; sess.asked = s.asked;
  cur = s.item;
  show(last.raw);
}

document.addEventListener('keydown', e => {
  if ($('s-quiz').classList.contains('hidden') || !cur) return;
  if (e.key === 'Backspace') { e.preventDefault(); back(); return; }""")
ed("（可在題目下方展開原句）","")
json.dump(E,open('/tmp/back_edits.json','w'),ensure_ascii=False)
t=open('template.html').read()
for e in E:
    assert t.count(e['old_text'])==1,e['old_text'][:50]
    t=t.replace(e['old_text'],e['new_text'])
open('template.html','w').write(t)
print(len(E),'ok')
