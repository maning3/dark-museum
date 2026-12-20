import json
E = []
E.append(("    '<aside id=\"m-panel\" hidden aria-label=\"展品說明\"></aside>';",
"    '<div id=\"m-welcome\" class=\"welcome\" role=\"dialog\" aria-label=\"展廳介紹\" hidden></div>' +\n    '<aside id=\"m-panel\" hidden aria-label=\"展品說明\"></aside>';"))
E.append(("lobby: { label: '大廳', sub: '入口',", "lobby: { intro: '這是你的展廳。三間展室對應三個維度，真實之室把結果放在一起看。走進門就能看展，點畫作會打開說明；用方向鍵或 WASD 移動，點地面也能走過去。', label: '大廳', sub: '入口',"))
E.append(("A: { label: '鏡像之室', sub: '自戀',", "A: { intro: '這間展廳對應「自戀」維度，共 3 件展品：你的分數落在哪裡、你答得最鮮明的一題，以及一個和你整體傾向不太一樣的答案。點畫作看說明與生成依據。分數來自自我報告，不是診斷。', label: '鏡像之室', sub: '自戀',"))
E.append(("B: { label: '操盤者之室', sub: '馬基維利主義',", "B: { intro: '這間展廳對應「馬基維利主義」維度，共 3 件展品：你的分數落在哪裡、你答得最鮮明的一題，以及一個和你整體傾向不太一樣的答案。點畫作看說明與生成依據。分數來自自我報告，不是診斷。', label: '操盤者之室', sub: '馬基維利主義',"))
E.append(("C: { label: '無聲之室', sub: '精神病態相關傾向',", "C: { intro: '這間展廳對應「精神病態相關傾向」維度，共 3 件展品：你的分數落在哪裡、你答得最鮮明的一題，以及一個和你整體傾向不太一樣的答案。這是量表上的傾向分數，不是診斷。', label: '無聲之室', sub: '精神病態相關傾向',"))
E.append(("D: { label: '真實之室', sub: '綜合與矛盾',", "D: { intro: '這間展廳不看單一維度，而是把三條動線放在一起：三條動線的形狀、你的答案裡有沒有互相拉扯的地方，以及這份結果的邊界。', label: '真實之室', sub: '綜合與矛盾',"))
E.append(("  function openPanel(ex) {\n", "  function openPanel(ex) {\n    hideWelcome();\n"))
E.append(("  function setWhere(k) {\n", """  /* 第一次走進某個展廳時，浮出一張這個廳的介紹卡（每個廳只出現一次） */
  var welcome = $('welcome'), seenRoom = {};
  function hideWelcome() { welcome.hidden = true; }
  function showWelcome(k) {
    var r = ROOMS[k]; if (!r.intro) return;
    welcome.innerHTML = '';
    welcome.style.setProperty('--wc', r.css);
    var h = document.createElement('h2'); h.textContent = k === 'lobby' ? '大廳' : '展廳 ' + k + '　' + r.label;
    var s = document.createElement('div'); s.className = 'wsub'; s.textContent = r.sub;
    var p = document.createElement('p'); p.textContent = r.intro;
    var b = document.createElement('button'); b.type = 'button'; b.textContent = '知道了';
    b.addEventListener('click', hideWelcome);
    welcome.appendChild(h); welcome.appendChild(s); welcome.appendChild(p); welcome.appendChild(b);
    welcome.hidden = false;
  }
  function setWhere(k) {
"""))
E.append(("    if (cell !== lastCell) { lastCell = cell; setWhere(cell); }", "    if (cell !== lastCell) { lastCell = cell; setWhere(cell); hideWelcome(); if (!seenRoom[cell]) { seenRoom[cell] = true; showWelcome(cell); } }"))
CSS = ("#museum .sitbtn[hidden] { display: none; }\n",
"""#museum .sitbtn[hidden] { display: none; }
#museum .welcome { position: absolute; left: 50%; top: 148px; transform: translateX(-50%); z-index: 4; width: min(380px, calc(100% - 32px)); background: rgba(19,22,30,.95); border: 1px solid var(--wc, var(--accent)); border-radius: 14px; padding: 16px 18px 14px; box-shadow: 0 14px 44px rgba(0,0,0,.5); }
#museum .welcome[hidden] { display: none; }
#museum .welcome h2 { margin: 0; font-family: var(--serif); font-weight: 600; font-size: 18px; color: var(--wc, var(--ink)); }
#museum .welcome .wsub { font-size: 12px; color: var(--ink-2); letter-spacing: .06em; margin-top: 2px; }
#museum .welcome p { margin: 10px 0 12px; font-size: 14px; line-height: 1.7; }
#museum .welcome button { font: inherit; font-size: 13px; color: var(--ink); background: var(--panel-2); border: 1px solid var(--line); border-radius: 99px; padding: 5px 18px; cursor: pointer; }
#museum .welcome button:hover { border-color: var(--ink-2); }
""")
m = open('museum.js', encoding='utf-8').read()
for a, b in E:
    assert m.count(a) == 1, a[:50]
    m = m.replace(a, b)
open('museum.js', 'w', encoding='utf-8').write(m)
c = open('museum.css', encoding='utf-8').read()
assert c.count(CSS[0]) == 1
open('museum.css', 'w', encoding='utf-8').write(c.replace(*CSS))
json.dump([{"old_text": a, "new_text": b} for a, b in E] + [{"old_text": CSS[0], "new_text": CSS[1]}], open('/tmp/welcome_edits.json', 'w'), ensure_ascii=False)
