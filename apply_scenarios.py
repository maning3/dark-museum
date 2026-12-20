import json
SC = json.load(open('scenarios.json', encoding='utf-8'))
E = []   # (old,new)，同一份也拿去套用到線上版本
E.append((".q{font-family:var(--serif);font-size:24px;line-height:1.55;margin:0 0 6px;min-height:76px}\n.en{font-family:var(--mono);font-size:12.5px;color:var(--mute);margin-bottom:26px}",
".story{font-size:15.5px;line-height:1.85;color:var(--text);background:var(--panel);border-left:3px solid var(--gold);border-radius:6px;padding:14px 16px;margin:0 0 18px;min-height:78px}\n.q{font-family:var(--serif);font-size:21px;line-height:1.55;margin:0 0 14px}\n.orig{margin:0 0 20px;font-size:12.5px;color:var(--mute)}\n.orig summary{cursor:pointer;width:max-content}\n.en{font-family:var(--mono);font-size:12.5px;color:var(--mute);margin-top:6px;line-height:1.6}"))
E.append(("  <p class=\"q\" id=\"qtext\" aria-live=\"polite\"></p>\n  <div class=\"en\" id=\"qen\"></div>\n",
"  <div class=\"story\" id=\"story\"></div>\n  <p class=\"q\" id=\"qtext\" aria-live=\"polite\"></p>\n  <details class=\"orig\"><summary>這題對應的量表原句</summary><div class=\"en\" id=\"qen\"></div></details>\n"))
E.append(("const E = window.SD3Engine;\n", "const SC = " + json.dumps(SC, ensure_ascii=False, separators=(',', ':')) + ";\nconst E = window.SD3Engine;\n"))
E.append(("  $('qtext').textContent = it.zh;\n  $('qen').textContent = it.en;\n",
"  const sc = SC[cur];\n  $('story').textContent = sc.s;\n  $('qtext').textContent = sc.q;\n  $('qen').textContent = it.zh + '\\n' + it.en;\n  $('qen').style.whiteSpace = 'pre-line';\n  document.querySelector('.orig').open = false;\n"))
E.append(("  DATA.bank.scale_labels_zh.forEach((lab, i) => {\n    const b = document.createElement('button');\n    b.className = 'opt'; b.type = 'button';\n    b.innerHTML = '<b>' + (i + 1) + '</b><span>' + lab + '</span>';",
"  sc.o.forEach((lab, i) => {\n    const b = document.createElement('button');\n    b.className = 'opt'; b.type = 'button';\n    b.title = DATA.bank.scale_labels_zh[i];\n    const nb = document.createElement('b'); nb.textContent = i + 1;\n    const sp = document.createElement('span'); sp.textContent = lab;\n    b.appendChild(nb); b.appendChild(sp);"))
E.append(("<li>題目是標準量表的原句翻譯，每題用 1–5 表示同意程度。可以跳過任何不想答的題目。</li>",
"<li>每一題是一個情境故事加一個兩難選擇，選項從「最不像我」排到「最像我」。故事和選項是自編的，計分依據的是它背後對應的標準量表題（可在題目下方展開原句）。可以跳過任何不想答的題目。</li>"))
E.append(("這是一份人格量表（Short Dark Triad，SD3）。", "這是一份以情境故事呈現的人格量表（Short Dark Triad，SD3）。"))
E.append(("<li>你的分數會和公開資料", "<li>情境版的故事與選項沒有經過驗證；分數用的是原量表題的校準參數，所以「選項對應原題作答」是一個假設，結果請當作參考，不要當作精確測量。</li>\n      <li>你的分數會和公開資料"))
t = open('template.html', encoding='utf-8').read()
for a, b in E:
    assert t.count(a) == 1, a[:60]
    t = t.replace(a, b)
open('template.html', 'w', encoding='utf-8').write(t)
json.dump([{"old_text": a, "new_text": b} for a, b in E], open('/tmp/sc_edits.json', 'w'), ensure_ascii=False)
print('ok')
