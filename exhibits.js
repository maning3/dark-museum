// 展品生成器：把測驗作答轉成展品清單。展品說明（desc）是依分數區間、答題型態與各題主題組合的固定文案，不使用 LLM。
// ev（依據）仍保留在資料裡供測試與報告使用，展廳的說明面板不顯示。
(function (root) {
  const DIM_ROOM = { N: 'A', M: 'B', P: 'C' };
  const DIM_NAME = { N: '自戀', M: '馬基維利主義', P: '精神病態相關傾向' };
  const ROOM_ORDER = ['A', 'B', 'C'];
  const DIM_OF_ROOM = { A: 'N', B: 'M', C: 'P' };
  // 兩題相對於預期的偏離差距達此值才算「方向相反」；在 400 位真實受測者上約 27% 會出現（2.0 時 84%，太常見）
  const PAIR_GAP = 3.5;
  const WALLS = ['far', 'left', 'right'];
  const KIND = { A: 'mirror', B: 'chess', C: 'void', D: 'split' };

  const BAND_QUOTE = {
    N: { low: '在這幾題裡，你比多數人更不願意站在鏡子前。', mid: '你對「被看見」這件事的態度，和多數人差不多。', high: '在這幾題裡，你比多數人更自在地承認自己想被看見。' },
    M: { low: '你比多數人更不傾向把人際關係當成需要經營的棋局。', mid: '你對「留一手、看時機」這類想法的接受程度，和多數人差不多。', high: '你比多數人更認同「事情要先算過再做」這類策略性的想法。' },
    P: { low: '你比多數人更避開冒險、報復和踩線的想法。', mid: '你對冒險、報復這類想法的認同程度，和多數人差不多。', high: '你比多數人更認同直接、強硬或冒險的說法。' }
  };
  const SCORE_TITLE = { N: '鏡前的位置', M: '棋盤上的位置', P: '邊界的位置' };
  const ASK = {
    score: { N: '你希望被看見的方式，是你自己選的，還是別人期待的？', M: '留一手，讓你多得到了什麼，又少了什麼？', P: '你的邊界是誰決定的？' },
    strong: '朋友如果替你填這一題，他會選同一個答案嗎？',
    surprise: '這題的答案，和你其他的答案不太一樣。你覺得是為什麼？',
    shape: '三項裡你最想多知道哪一項？為什麼？',
    pair: '這兩個答案同時為真，你會怎麼解釋？',
    edge: '如果下次再做一次，你覺得哪一項最可能變？'
  };

  function band(p) { return p < 35 ? 'low' : p > 65 ? 'high' : 'mid'; }
  function hash(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return (h % 97) + 1; }
  function gridIndex(theta) { return Math.max(0, Math.min(160, Math.round((theta + 4) / 0.05))); }
  const rawOf = (bank, item, keyed) => (bank.items[item].reversed ? 6 - keyed : keyed);

  // 每題相對於 theta 估計的預期作答與意外程度（計分方向）
  function itemStats(bank, sess, d, log) {
    const th = sess.estimate(d).theta, gi = gridIndex(th);
    return log.filter(l => bank.items[l.item].dim === d && l.keyed != null).map(l => {
      const ll = bank.loglik[l.item][gi];
      const p = ll.map(Math.exp);
      const sum = p.reduce((a, b) => a + b, 0);
      let e = 0; p.forEach((v, k) => (e += (k + 1) * v / sum));
      return { item: l.item, raw: l.raw, keyed: l.keyed, expected: e, resid: l.keyed - e, surprise: -ll[l.keyed - 1], a: bank.items[l.item].a };
    });
  }

  /* ---------- 展品說明：展品反映的內在狀態，以及你可能是怎樣的人 ---------- */
  // 每題：主題、偏高（較有該傾向）時的意思、偏低時的意思。計分方向，已處理反向題。不引用原句。
  const ITEM_TXT = {
    M1: ['守住祕密', '你習慣把真正重要的事留在心裡，信任需要時間才會交出去', '你不太把祕密當成需要防守的東西，願意讓人看見你的底牌'],
    M2: ['用技巧達成目的', '你欣賞聰明繞路的解法，覺得把事情「辦成」本身就是一種本事', '你寧可走直路，用巧勁擺佈別人會讓你不自在'],
    M3: ['把關鍵的人拉到身邊', '你很清楚「誰站在你這邊」會改變結果，會花心思經營重要的關係', '你不太刻意拉攏誰，比較相信事情本身會說話'],
    M4: ['為了日後，先不撕破臉', '你傾向把關係留著，今天忍住衝突，是為了明天還有路可走', '你不太為了日後的用處而忍住衝突，該說的會當面說'],
    M5: ['在心裡存一份保險', '你會默默記住別人的弱點與把柄，像是替自己留一份保險', '你不喜歡把別人的事情當成籌碼收著'],
    M6: ['等對的時機再回擊', '被傷害時，你不急著反應，而是記著、等著，挑對的時機', '受了委屈，你不太會把帳記到以後再算'],
    M7: ['有些事不必讓別人知道', '你認為資訊要看對象給，不是每個人都需要知道全部', '你傾向坦白，覺得隱瞞比說出來更累'],
    M8: ['讓計畫對自己有利', '你做計畫時會先確認自己站在有利的位置', '你願意讓利，不一定要確保自己是得益的一方'],
    M9: ['看透人性的可塑', '你對人性看得很透，覺得多數人都有可以被推動的地方', '你相信多數人有自己的主見，不那麼容易被擺佈'],
    N1: ['走在前面', '你常被推到前面，自己也習慣站在帶頭的位置', '你不太把自己放在領頭的位置，更自在於並肩或幕後'],
    N2: ['站在目光中央', '成為焦點時你並不退縮，甚至樂在其中', '被所有人看著，會讓你想躲開'],
    N3: ['你在人群中的分量', '你感覺得到自己的存在感，少了你，氣氛就不一樣', '你不認為團體的熱鬧需要靠你撐起來'],
    N4: ['知道自己特別', '你對自己的獨特有清楚的感覺，別人的回饋也一再證實它', '你不太把自己看成特別的那一個'],
    N5: ['靠近有分量的人', '靠近有分量的人會讓你興奮，也讓你覺得自己站在對的位置', '頭銜和名氣不太吸引你，你更在意相處起來舒不舒服'],
    N6: ['收下讚美', '被稱讚時你能大方收下，覺得那是你應得的', '被稱讚時你會不好意思，想把焦點推開'],
    N7: ['被當成耀眼的人', '你曾被看作像名人一樣耀眼，這也成了你認識自己的一部分', '你的光芒比較安靜，不常被拿來和耀眼的人相比'],
    N8: ['不只是普通人', '你不覺得自己只是普通人，心裡有一個「我不一樣」的位置', '你很自在地把自己當成普通人'],
    N9: ['堅持應得的尊重', '你很在意被怎麼對待，該有的尊重你會堅持要到', '你對別人怎麼對待你比較寬鬆，不會為了面子硬爭'],
    P1: ['對權力的反抗', '面對比你有權力的人，你不太吞得下去，會想討回來', '面對權威時，你不太會想以牙還牙'],
    P2: ['靠近危險', '危險的情境對你有吸引力，至少不會讓你退開', '你會主動避開危險，安全感對你很重要'],
    P3: ['又快又狠的回擊', '被冒犯時，你的反應直接而有力，不喜歡拖', '你不覺得回擊需要又快又狠，甚至不太想回擊'],
    P4: ['收不住的時候', '在別人眼中，你有時衝得很快、收不太住', '在別人眼中，你是穩定、收得住的人'],
    P5: ['鋒利的言語', '你知道自己有鋒利的一面，必要時話可以說得很重', '你不太對人刻薄，即使生氣也會留情'],
    P6: ['讓越線的人付出代價', '你不讓別人輕易越線，越線的人會知道代價', '別人惹到你，你多半選擇放下，不會追著讓對方後悔'],
    P7: ['和規則的距離', '你和規則之間的距離比多數人近，不太在意線畫在哪裡', '你一直待在規則之內，這是你的穩定'],
    P8: ['對新鮮與刺激的渴望', '在親密關係上，你對新鮮與刺激的需求比多數人高', '在親密關係上，你更需要熟悉與信任'],
    P9: ['說話的彈性', '為了得到想要的，你的話可以很有彈性', '你不願意為了目的說言不由衷的話']
  };
  const EPI = {
    N: { high: '光照過來的時候，你不會躲。', mid: '你知道什麼時候走進光裡，什麼時候退回來。', low: '你常常把光讓給別人。' },
    M: { high: '你總是先看清棋盤，才落下一步。', mid: '你懂得棋局，但不把每個人都當成棋子。', low: '你寧願攤開手中的牌。' },
    P: { high: '你心裡有一團不肯被馴服的火。', mid: '你有鋒利的一面，但大多時候收在鞘裡。', low: '你習慣待在邊界之內，安靜地守住分寸。' }
  };
  const BAND_DESC = {
    N: { high: '你對自己有一種清楚而明亮的感覺。你願意被看見，也相信自己值得被看見；在人群裡，你通常不是安靜的那一個。這份自信讓你敢站出來、敢爭取。只是當掌聲變少的時候，你可能會比別人更快感到不安——那份需要被確認的心情，值得溫柔地看一看。',
         mid: '你和「被看見」之間保持著平衡：需要的時候可以站上台前，不需要的時候也能自在地退到旁邊。你看重自己，但不需要每一刻都被證明。這種彈性，讓你在不同的場合都站得穩。',
         low: '你傾向把光讓給別人。被注目、被稱讚，常讓你想往後退一步。你的謙遜讓人放心，也讓你更容易看見身邊的人；只是有時候，你可能低估了自己，把本來屬於你的位置也一起讓了出去。' },
    M: { high: '你習慣先看清楚局勢，再決定怎麼走。你懂得留一手、等時機，也明白人與人之間有看不見的交換。這份清醒讓你很少被騙、很少吃虧；但當每段關係都被放上棋盤，你可能也很難完全放心地讓人靠近。',
         mid: '你懂得策略，但不會什麼都算。必要時你會保護自己、看時機說話，平時則願意相信人。你在精明與坦率之間，找到了一個還算舒服的位置。',
         low: '你比較相信直來直往。比起布局，你更願意把話說清楚、把底牌攤開。這讓你的關係單純而真誠；只是在複雜的環境裡，你偶爾可能會發現，自己是最後一個知道規則的人。' },
    P: { high: '你的內在有一股不安分的能量：不喜歡被管、不輕易吞下委屈，遇到刺激時反應又快又直接。這股能量讓你敢冒險、敢對抗；但它也可能在你還沒想清楚之前，就先替你做了決定。',
         mid: '你有自己的鋒利，但大多時候收得住。被冒犯時你會有反應，卻不一定要對方付出代價；面對刺激，你會被吸引，也會停下來想一想。',
         low: '你是重視安全與分寸的人。比起報復或冒險，你更傾向冷靜、退一步，讓事情平息。這份穩定讓身邊的人安心；不過也值得問問自己：有沒有哪些時候，你把應該表達的憤怒也一併收了起來？' }
  };
  const FORM_DESC = [
    '晶簇是從同一塊岩石長出的許多稜角。每一根晶柱朝不同方向生長，長短不一——就像你內在不同的面向，有的鋒利地伸出去，有的還藏在石頭裡。',
    '繩結是一條線和自己反覆交纏的樣子。它不是混亂，而是一種只屬於你的纏繞方式：有些地方繞得特別緊，有些地方卻很鬆。',
    '珊瑚從一根主幹分出許多枝條，每一枝都朝光的方向伸展。它像是你心裡往外延伸的觸角——有的伸得很遠，有的還很短、很試探。',
    '疊石是一塊一塊往上堆起的平衡。每塊石頭大小不同，卻一起撐起整座。它反映的是你如何在不同的傾向之間，維持一種屬於自己的穩定。',
    '螺貝是一圈一圈向上收緊的螺旋，外殼上長出保護自己的棘刺。它像是你的成長方式：一邊往內收，一邊對外豎起防備。',
    '星環是許多傾斜的軌道，繞著同一個核心運行。每一圈的角度都不同——就像你內在的各種力量，用各自的方式繞著同一個「我」轉動。',
    '扭塔一層一層往上疊，同時慢慢轉向。它反映的是你在堆疊自己的過程中，如何一點一點改變方向，卻仍然站得住。',
    '陶瓶的輪廓有寬有窄，是被一雙手慢慢拉出來的形狀。寬的地方是你飽滿、外放的部分，窄的地方是你收斂、安靜的部分。'];
  const PORTRAIT = {
    N: { high: '渴望被看見', mid: '能進能退地面對目光', low: '低調而謙遜' },
    M: { high: '精於觀察與布局', mid: '懂策略卻不算計', low: '坦率直接' },
    P: { high: '不安於規範、敢衝敢擋', mid: '有鋒芒卻收得住', low: '穩定而自制' }
  };
  const GIFT = {
    N: { high: '敢於站出來、為自己爭取的勇氣', mid: '在台前與幕後之間自在切換的彈性', low: '願意把舞台讓給別人的寬厚' },
    M: { high: '看清局勢、不輕易被騙的清醒', mid: '既能保護自己、又願意相信人的分寸', low: '讓人信得過的真誠' },
    P: { high: '面對困難不退縮的膽量', mid: '有脾氣卻懂得收斂的成熟', low: '讓身邊的人安心的穩定' }
  };
  const EDGE = {
    N: { high: '在掌聲之外，也能確信自己的價值', mid: '偶爾也允許自己被好好地看見', low: '把屬於你的位置，留給自己' },
    M: { high: '在某些關係裡放下計算，讓人真正靠近', mid: '分辨哪些時候需要防備、哪些時候可以放心', low: '在複雜的環境裡，替自己多想一步' },
    P: { high: '在衝動做決定之前，多停一拍', mid: '辨認自己的火氣從哪裡來', low: '允許自己表達不滿，而不是全部吞下' }
  };
  function itemSays(id, v) { const t = ITEM_TXT[id]; return v === 3 ? '你在這件事上保持中立，不偏向任何一邊' : v > 3 ? t[1] : t[2]; }
  function strongWord(v) { return v >= 5 || v <= 1 ? '而且非常確定' : ''; }
  // 每題一種畫作母題：0 同心環、1 格子、2 放射、3 波、4 山層、5 星群、6 螺旋、7 碎片
  const MOTIF = { M1: 0, M2: 6, M3: 5, M4: 3, M5: 1, M6: 4, M7: 7, M8: 2, M9: 5,
                  N1: 2, N2: 0, N3: 5, N4: 6, N5: 4, N6: 3, N7: 2, N8: 1, N9: 7,
                  P1: 7, P2: 4, P3: 2, P4: 3, P5: 7, P6: 0, P7: 1, P8: 5, P9: 6 };
  const ART_LINE = {
    clear: '畫裡那一點明亮的光，就是這份確定。',
    odd: '畫裡的圖形大多依著同一種規律排列，只有一個不一樣——那就是這一面。',
    pair: '畫被一道縫分成左右兩半，兩邊各是其中一個聲音。',
    one: '畫的左右兩半互為鏡像，就像你的答案彼此呼應。',
    now: '畫裡的三個光球分別是策略（金）、被看見的渴望（粉）與衝動（青）；越大越亮的，是此刻在你身上最強的力量。' };
  function addArt(out, ctx) {
    const { res, best, z } = ctx, zs = (z || []).map(v => Math.round(v * 100)).join();
    const seedOf = s => { let h = 17; for (let i = 0; i < s.length; i++) h = (h * 131 + s.charCodeAt(i)) >>> 0; return (h % 99991) + 1; };
    const clear = {};
    out.forEach(ex => { if (ex._it && ex.title === '最清晰的一面') clear[ex.room] = MOTIF[ex._it.item]; });
    out.forEach(ex => {
      const it = ex._it;
      if (it && ex.title === '最清晰的一面') ex.art = { role: 'clear', motif: MOTIF[it.item], v: it.keyed, seed: seedOf(it.item + it.keyed + zs) };
      else if (it && ex.title === '意外的一面') {
        let m = MOTIF[it.item]; if (m === clear[ex.room]) m = (m + 3) % 8;
        ex.art = { role: 'odd', motif: m, v: it.keyed, exp: it.expected, seed: seedOf(it.item + it.keyed + 'odd' + zs) };
      } else if (ex.title === '兩種聲音' && best) {
        ex.art = { role: 'pair', d: best.d, a: { motif: MOTIF[best.hi.item], v: best.hi.keyed }, b: { motif: (MOTIF[best.lo.item] === MOTIF[best.hi.item] ? (MOTIF[best.lo.item] + 4) % 8 : MOTIF[best.lo.item]), v: best.lo.keyed }, seed: seedOf(best.hi.item + best.lo.item + zs) };
      } else if (ex.title === '一致的聲音') {
        const top = ['N', 'M', 'P'].sort((a, b) => res[b].pct - res[a].pct)[0];
        ex.art = { role: 'one', motif: (Math.round(res[top].pct / 13) + (z ? Math.abs(Math.round(z[0] * 3)) : 0)) % 8, v: 1 + 4 * res[top].pct / 100, seed: seedOf('one' + zs) };
      } else if (ex.id === 'D-003') {
        ex.art = { role: 'now', pct: { M: res.M.pct, N: res.N.pct, P: res.P.pct }, seed: seedOf('now' + zs) };
      }
      if (ex.art && ex.desc) ex.desc.splice(ex.desc.length > 1 ? 1 : ex.desc.length, 0, ART_LINE[ex.art.role]);
    });
  }
  function addDesc(out, ctx) {
    const { res, formOf, grp, best, DIM_NAME } = ctx;
    const B = d => band(res[d].pct);
    out.forEach(ex => {
      const d = DIM_OF_ROOM[ex.room], n = ex.id.slice(-1);
      if (ex.room !== 'D' && n === '1') {
        const g = grp(d), vals = g.ids.map((k, j) => (g.act[j] > 0 ? g.act[j] : g.ev[j]));
        const mean = vals.reduce((a, b) => a + b, 0) / 9, rel = vals.map(v => v - mean);
        const hi = rel.indexOf(Math.max(...rel)), lo = rel.indexOf(Math.min(...rel));
        const f = formOf[ex.room];
        ex.quote = EPI[d][B(d)];
        ex.desc = (f ? [FORM_DESC[f.fam]] : []).concat([BAND_DESC[d][B(d)],
          Math.max(...rel) - Math.min(...rel) < 0.8
            ? '這件作品的每一個部分長得差不多大：在這個主題上，你的態度相當一致，沒有哪一面特別突出，也沒有哪一面特別壓抑。'
            : '作品裡伸得最遠的，是你「' + ITEM_TXT[g.ids[hi]][0] + '」的那一面——' + ITEM_TXT[g.ids[hi]][1] + '。最收斂的，則是「' + ITEM_TXT[g.ids[lo]][0] + '」——' + ITEM_TXT[g.ids[lo]][2] + '。']);
        if (f) ex.title = ['晶簇', '繩結', '珊瑚', '疊石', '螺貝', '星環', '扭塔', '陶瓶'][f.fam] + '・' + ex.title;
      } else if (ex._it && ex.title === '最鮮明的答案') {
        const it = ex._it, t = ITEM_TXT[it.item];
        ex.title = '最清晰的一面';
        ex.quote = '這是你最確定、最沒有猶豫的地方。';
        const CLEAR_END = {
          N: ['在「被看見」這件事上，你沒有含糊。知道自己想被怎麼看待是一種力量；也不妨留意，這份確定有多少來自你自己，有多少來自別人的眼光。',
              '你很清楚自己不想站到哪裡去。這份篤定讓你不容易被推上不屬於你的位置；偶爾也可以問問自己：那個退後的動作，是選擇，還是習慣？'],
          M: ['在人與人的往來裡，你對這件事早有定見。這份清楚多半是從經驗裡磨出來的——你看過、算過，所以不再猶豫。',
              '面對算計與布局，你的立場很明確。這份不肯妥協的直率，是你在複雜關係裡守住自己的方式。'],
          P: ['在衝突與邊界這件事上，你不拖泥帶水。這種毫不猶豫的直接，讓人一眼就知道你的底線在哪裡。',
              '面對衝動與報復，你的答案毫不動搖。這份篤定的克制，像一道你親手築起、也親手守著的牆。'] };
        ex.desc = ['在「' + DIM_NAME[d] + '」這個主題裡，你回答得最清楚的一題，談的是「' + t[0] + '」。' + (it.keyed > 3 ? '你的答案站在認同的那一端' : it.keyed < 3 ? '你的答案站在不認同的那一端' : '你的答案停在中間') + (strongWord(it.keyed) ? '，' + strongWord(it.keyed) : '') + '：' + itemSays(it.item, it.keyed) + '。',
          it.keyed === 3 ? '在這個主題的每一題，你都停在中間。不急著表態，本身也是一種很清楚的態度。' : CLEAR_END[d][it.keyed > 3 ? 0 : 1]];
      } else if (ex._it && ex.title === '出乎意料的答案') {
        const it = ex._it, t = ITEM_TXT[it.item], up = it.resid > 0;
        ex.title = '意外的一面';
        ex.quote = '每個人心裡，都有一個和自己不太一樣的角落。';
        ex.desc = ['在「' + t[0] + '」這件事上，你的答案和你在這間展廳的其他答案方向不同。' + (up ? '和你其他的答案相比，你在這裡的傾向反而更明顯：' + t[1] : '和你其他的答案相比，你在這裡反而收斂許多：' + t[2]) + '。',
          { N: ['在這件事上，你心裡想被看見的那一面，比平常更清楚地浮了上來。它也許只在特定的人、特定的場合才會出現。',
                '在這件事上，你反而往後退了一步。這可能是你和「被看見」之間，比較柔軟、比較不確定的地方。'],
            M: ['在這件事上，你比平常多留了一手。這可能是某次吃過虧之後，學會保護自己的方式。',
                '在這件事上，你比平常更願意放下計算。這或許是你真正願意相信人的地方。'],
            P: ['在這件事上，你心裡有一股比平常更不肯退讓的勁。它可能只在被逼到某個點時才會冒出來。',
                '在這件事上，你比平常更克制。這個例外，也許牽著某個你很在乎、不想失去的東西。'] }[d][up ? 0 : 1]];
      } else if (ex.id === 'D-001') {
        const dims = ['N', 'M', 'P'], s = dims.slice().sort((a, b) => res[b].pct - res[a].pct), f = formOf.D;
        const flat = res[s[0]].pctLo <= res[s[2]].pctHi;
        ex.quote = '三種力量，塑成同一個你。';
        ex.desc = (f ? [FORM_DESC[f.fam]] : []).concat(['這件作品把三間展廳的力量放在一起：金色是策略與布局，粉色是被看見的渴望，青色是衝動與邊界。',
          (flat ? '在你身上，這三種力量差不多強，沒有哪一種特別壓過其他。' : '在你身上，最鮮明的是「' + DIM_NAME[s[0]] + '」，最安靜的是「' + DIM_NAME[s[2]] + '」。') +
          '綜合起來，你可能是一個' + PORTRAIT.N[B('N')] + '、' + PORTRAIT.M[B('M')] + '，同時' + PORTRAIT.P[B('P')] + '的人。']);
        if (f) ex.title = ['晶簇', '繩結', '珊瑚', '疊石', '螺貝', '星環', '扭塔', '陶瓶'][f.fam] + '・你的整體形狀';
      } else if (ex.title === '兩種聲音' && best) {
        ex.quote = '兩個聲音，都是你。';
        ex.desc = ['在「' + DIM_NAME[best.d] + '」這個主題裡，你心裡似乎有兩個方向不同的聲音。一個聲音說：' + ITEM_TXT[best.hi.item][1] + '；另一個聲音卻說：' + ITEM_TXT[best.lo.item][2] + '。',
          '這種拉扯常常出現在我們還在摸索的地方。也許你在不同的人面前是不同的樣子，也許你正在兩種生活方式之間選擇。兩個聲音都是真的，都值得聽見。'];
      } else if (ex.title === '一致的聲音') {
        ex.quote = '你說話的方向，始終一致。'; ex.ask = '有沒有哪一種人或情境，會讓你給出完全不同的答案？';
        ex.desc = ['你的答案很少互相拉扯。這可能表示你對自己的這些面向想得很清楚，也很一致地認識自己。',
          '一致是一種穩定的力量：別人容易讀懂你，你也比較少和自己打架。不過，偶爾也可以留意那些你不曾問過自己的問題——一致的背後，有時藏著還沒被探索的角落。'];
      } else if (ex.id === 'D-003') {
        const dims = ['N', 'M', 'P'], s = dims.slice().sort((a, b) => res[b].pct - res[a].pct);
        ex.title = '此刻的你';
        ex.quote = '這是此刻的你，不是永遠的你。';
        ex.desc = ['走完這座博物館，你身上最值得珍惜的，可能是' + GIFT[s[0]][B(s[0])] + '，以及' + GIFT[s[2]][B(s[2])] + '。',
          '而你可以慢慢練習的，或許是' + EDGE[s[0]][B(s[0])] + '。',
          '人會改變。下一次走進這裡時，展品也許會長成不同的樣子。'];
      }
    });
  }

  function generate(bank, sess, log, text, nn) {
    const labels = text.scale_labels_zh, zh = k => text.items[k].zh;
    const res = sess.result(), out = [];
    const label = r => labels[r - 1];
    const stats = {};
    const keyedOf = {}; log.forEach(l => { if (l.keyed != null) keyedOf[l.item] = l.keyed; });
    const nAns = Object.keys(keyedOf).length, nUn = 27 - nAns;
    const r1 = v => (Math.round(v * 10) / 10).toFixed(1);
    // 神經網路（遮罩自編碼器）的資料：每個維度 9 題各自的實際作答（0＝沒答）與模型預測的期望值
    const grp = d => { const ids = bank.dimItems[d]; return { d: d, ids: ids, act: ids.map(k => keyedOf[k] || 0), ev: ids.map(k => nn.evOf[k]) }; };
    const nnLines = (ids) => {
      const L = [['ai', '外形由神經網路產生：它用 17,715 位真實受測者的作答訓練過，依你答過的 ' + nAns + ' 題算出一組 6 維座標（' + nn.z.map(r1).join('、') + '），展品的形狀由這組座標決定。相同作答會得到相同展品，作答型態不同，造型種類就不同']];
      const un = ids.filter(k => !keyedOf[k]);
      if (nUn > 0) L.push(['ai', '半透明的部分是模型對你「沒答的題」的推測' + (un.length ? '：' + un.slice(0, 3).map(k => '題號 ' + k + ' 約 ' + r1(nn.evOf[k])).join('；') + (un.length > 3 ? ' 等' : '') + '（1–5 分，計分方向）' : '（這個維度你都答了，沒有半透明的部分）') + '。推測不是你的答案']);
      L.push(['obs', '模型在沒參與訓練的測試資料上，預測「沒答的題」的平均誤差是 0.81 分（IRT 方法 0.85、題目平均 1.04）。誤差仍然不小，推測只供參考']);
      return L;
    };
    const NNK = { N: 'nn_mirror', M: 'nn_strings', P: 'nn_ripple' };
    // 8 種結構不同的造型；同一型態在不同展廳對應不同造型。四件依序挑，若造型已被用過，就改用次接近的型態。
    const FAMS = ['晶簇', '繩結', '珊瑚', '疊石', '螺貝', '星環', '扭塔', '陶瓶'];
    const FAM_DESC = [
      '每一根晶柱是一題：晶柱越長，代表你在這題答得越高',
      '結上的每一顆珠子是一題：珠子越大，代表答得越高；結怎麼纏繞由你的座標決定',
      '每一根枝條是一題：枝條越長越粗，代表答得越高；分叉張開的角度由你的座標決定',
      '每一塊石頭是一題，由下往上疊：石頭越大，代表答得越高；堆疊的歪斜由你的座標決定',
      '螺旋上的每一根棘刺是一題：棘刺越長，代表答得越高；螺旋圈數由你的座標決定',
      '每一圈環是一題：環越粗，代表答得越高；每圈的傾角由你的座標決定',
      '每一層是一題，由下往上：越寬代表答得越高；整座塔扭轉的方向與幅度由你的座標決定',
      '瓶身輪廓就是你的答案：由下往上每一圈是一題，越寬代表答得越高；瓶身的稜角數由你的座標決定'];
    const PERM = { A: [0, 3, 5, 7, 1, 6, 2, 4], B: [6, 1, 4, 2, 7, 0, 3, 5], C: [2, 7, 0, 4, 3, 5, 6, 1], D: [4, 5, 6, 1, 0, 2, 7, 3] };
    const usedFam = {}, formOf = {};
    if (nn && nn.types) [['A', 'N'], ['B', 'M'], ['C', 'P'], ['D', 'Z']].forEach(([room, key]) => {
      const T = nn.types[key], first = T.rank[0];
      let t = T.rank.find(k => !usedFam[PERM[room][k]]); if (t == null) t = first;
      usedFam[PERM[room][t]] = 1;
      formOf[room] = { fam: PERM[room][t], type: t, nearest: first, share: T.share[t], shareNearest: T.share[first], key: key };
    });
    const formLines = (room, d) => {
      const f = formOf[room]; if (!f) return [];
      const pct = s => Math.round(s * 100) + '%';
      const what = f.key === 'Z' ? ' 6 維座標' : '「' + DIM_NAME[d] + '」9 題的作答型態（看哪幾題相對你自己的其他答案偏高或偏低，不看整體高低）';
      const L = [['ai', '造型是「' + FAMS[f.fam] + '」：網路把 14,172 位受測者的' + what + '分成 8 型，你最接近第 ' + (f.nearest + 1) + ' 型（約 ' + pct(f.shareNearest) + ' 的人屬於這型）。8 型在每間展廳各對應一種造型']];
      if (f.type !== f.nearest) L.push(['ai', '第 ' + (f.nearest + 1) + ' 型的造型已經出現在你的另一間展廳，這裡改用次接近的第 ' + (f.type + 1) + ' 型（約 ' + pct(f.share) + '）']);
      L.push(['obs', FAM_DESC[f.fam] + '。實心的部分是你真的答過的題，半透明的是模型對沒答題的推測']);
      return L;
    };
    const ROOM_OF = { N: 'A', M: 'B', P: 'C' };
    ['N', 'M', 'P'].forEach(d => (stats[d] = itemStats(bank, sess, d, log)));

    // ---- A / B / C ----
    ROOM_ORDER.forEach(room => {
      const d = DIM_OF_ROOM[room], r = res[d], st = stats[d], list = [];
      const lo = Math.round(r.pctLo), hi = Math.round(r.pctHi), mid = Math.round(r.pct);
      // 1. 分數展品
      list.push({
        title: SCORE_TITLE[d], quote: BAND_QUOTE[d][band(mid)],
        ev: [['score', DIM_NAME[d] + '在公開樣本中約第 ' + mid + ' 百分位（合理範圍 ' + lo + '–' + hi + '）'],
             ['obs', '這項共答了 ' + r.n + ' 題，估計的標準誤 ' + r.se.toFixed(2)],
             ].concat(nn ? nnLines(bank.dimItems[d]).concat(formOf[room] ? formLines(room, d) : []) : [
               ['score', r.n < 3 ? '展品形狀：這項答題太少，20 個單位全部維持暗灰，不列入判讀'
               : '展品形狀：' + { N: '鏡子外圈 20 根光芒', M: '20 條絲線', P: '20 圈漣漪' }[d] + '，實心亮起前 ' + Math.floor(lo / 5) + ' 個（合理範圍的下限以內），半亮到第 ' + Math.ceil(hi / 5) + ' 個（合理範圍的上限），白色小球標出估計的百分位']]),
        ask: ASK.score[d],
        data: nn ? (formOf[room] ? { kind: 'nn_form', fam: formOf[room].fam, room: room, z: nn.z, groups: [grp(d)] } : { kind: NNK[d], dim: d, pct: mid, lo: lo, hi: hi, n: r.n, z: nn.z, g: grp(d) }) : { kind: { N: 'mirror', M: 'strings', P: 'ripple' }[d], dim: d, pct: mid, lo: lo, hi: hi, n: r.n }
      });
      // 2. 最鮮明的答案：離中立（3）最遠，同分取鑑別力高的題
      const strong = st.slice().sort((x, y) => Math.abs(y.keyed - 3) - Math.abs(x.keyed - 3) || y.a - x.a)[0];
      if (strong) {
        list.push({
          title: '最鮮明的答案', _it: strong,
          quote: '「' + zh(strong.item) + '」你選了「' + label(strong.raw) + '」。',
          ev: [['obs', '題號 ' + strong.item + '：' + label(strong.raw) + '（1–5 分中的 ' + strong.raw + '）'],
               ['obs', '這是你在「' + DIM_NAME[d] + '」答過的 ' + st.length + ' 題裡，離「中立」最遠的一題']],
          ask: ASK.strong
        });
      }
      // 3. 出乎意料的答案：在其他題的答案之下最少見的一題
      const sur = st.filter(x => !strong || x.item !== strong.item).sort((x, y) => y.surprise - x.surprise)[0];
      if (sur) {
        const expRaw = rawOf(bank, sur.item, Math.max(1, Math.min(5, Math.round(sur.expected))));
        list.push({
          title: '出乎意料的答案', _it: sur,
          quote: '「' + zh(sur.item) + '」你選了「' + label(sur.raw) + '」，和你其他答案推算的方向不太一樣。',
          ev: [['obs', '題號 ' + sur.item + '：你選了 ' + sur.raw + '，以你「' + DIM_NAME[d] + '」其他題的答案推算，較可能選 ' + expRaw],
               ['obs', '推算只用到這個維度已答的 ' + st.length + ' 題，題數少時差距可能只是雜訊']],
          ask: ASK.surprise
        });
      }
      list.forEach((ex, i) => out.push(Object.assign(ex, { id: room + '-00' + (i + 1), room, wall: WALLS[i], kind: KIND[room], seed: hash(room + i + ex.title) })));
    });

    // ---- D 真實之室 ----
    const dl = [];
    const dims = ['N', 'M', 'P'];
    const sorted = dims.slice().sort((a, b) => res[b].pct - res[a].pct), top = sorted[0], bot = sorted[2];
    const overlap = res[top].pctLo <= res[bot].pctHi;
    dl.push({
      title: nn ? '你的潛在形狀' : '三條動線的形狀',
      quote: overlap ? '三項之間的差距，小到無法和測量誤差分開。' : '在這三項裡，你的最高點是「' + DIM_NAME[top] + '」，最低點是「' + DIM_NAME[bot] + '」。',
      ev: dims.map(d => ['score', DIM_NAME[d] + '：第 ' + Math.round(res[d].pct) + ' 百分位（' + Math.round(res[d].pctLo) + '–' + Math.round(res[d].pctHi) + '）'])
        .concat(nn ? nnLines(bank.dimItems.M.concat(bank.dimItems.N, bank.dimItems.P)).concat(formOf.D ? formLines('D').concat([['obs', '這件包含全部 27 題，顏色分三組：馬基維利（金）、自戀（粉）、精神病態（青）']]) : []) : [['score', '展品形狀：三根柱子的高度＝百分位，柱頂外的半透明段＝合理範圍，中間的白環是第 50 百分位；答題少於 3 題的維度只顯示暗灰細柱']]),
      ask: ASK.shape,
      data: nn ? { kind: formOf.D ? 'nn_form' : 'nn_bloom', fam: formOf.D && formOf.D.fam, room: 'D', z: nn.z, groups: ['M', 'N', 'P'].map(grp), dims: dims.map(d => ({ d: d, pct: Math.round(res[d].pct), lo: Math.round(res[d].pctLo), hi: Math.round(res[d].pctHi), n: res[d].n })) } : { kind: 'shape', dims: dims.map(d => ({ d: d, pct: Math.round(res[d].pct), lo: Math.round(res[d].pctLo), hi: Math.round(res[d].pctHi), n: res[d].n })) }
    });
    // 同一維度內，一題高於預期、一題低於預期，差距最大的一組
    let best = null, pairs = 0;
    dims.forEach(d => {
      const st = stats[d];
      for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) {
        pairs++;
        const hi = st[i].resid >= st[j].resid ? st[i] : st[j], lo = hi === st[i] ? st[j] : st[i];
        const gap = hi.resid - lo.resid;
        if (hi.resid > 0 && lo.resid < 0 && (!best || gap > best.gap)) best = { gap, hi, lo, d };
      }
    });
    if (best && best.gap >= PAIR_GAP) {
      const ex = it => rawOf(bank, it.item, Math.max(1, Math.min(5, Math.round(it.expected))));
      dl.push({
        title: '兩種聲音',
        quote: '「' + zh(best.hi.item) + '」你選了「' + label(best.hi.raw) + '」；「' + zh(best.lo.item) + '」你選了「' + label(best.lo.raw) + '」。',
        ev: [['obs', '題號 ' + best.hi.item + ' 與 ' + best.lo.item + ' 同屬「' + DIM_NAME[best.d] + '」，通常答案的方向會一致'],
             ['obs', '以你其他題的答案推算，較可能選 ' + ex(best.hi) + ' 和 ' + ex(best.lo) + '（實際選了 ' + best.hi.raw + ' 和 ' + best.lo.raw + '）'],
             ['obs', '這可能是你對題意的理解不同，也可能只是量表的雜訊']],
        ask: ASK.pair
      });
    } else {
      dl.push({
        title: '一致的聲音',
        quote: '在你答過的題目裡，沒有出現明顯方向相反的組合。',
        ev: [['obs', '共檢查同維度題目的 ' + pairs + ' 組，沒有一組的偏離差距達 ' + PAIR_GAP + ' 個選項以上']],
        ask: ASK.pair
      });
    }
    const skipped = log.filter(l => l.keyed == null).length, answered = log.length - skipped;
    dl.push({
      title: '這份結果的邊界',
      quote: '這次共答了 ' + answered + ' 題' + (skipped ? '，跳過 ' + skipped + ' 題' : '') + '。',
      ev: dims.map(d => ['obs', DIM_NAME[d] + '：答 ' + res[d].n + ' 題，標準誤 ' + res[d].se.toFixed(2)])
        .concat([['obs', '百分位比較的對象是公開的英文版網路自願受測者，不是一般人口']]),
      ask: ASK.edge
    });
    if (nn) addDesc(out.concat(dl.map((ex, i) => Object.assign(ex, { id: 'D-00' + (i + 1), room: 'D' }))), { res, formOf, grp, best, DIM_NAME }); if (nn) addArt(out.concat(dl), { res, best, z: nn.z });
    dl.forEach((ex, i) => out.push(Object.assign(ex, { id: 'D-00' + (i + 1), room: 'D', wall: WALLS[i], kind: KIND.D, seed: hash('D' + i + ex.title) })));
    return out;
  }

  const api = { generate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SD3Exhibits = api;
})(typeof window !== 'undefined' ? window : globalThis);
