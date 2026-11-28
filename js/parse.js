'use strict';
/* 文字（LINEのコピー・スクショの読み取り結果・電話メモ）から予定の候補を拾う。
 * 計算はすべてこのファイルの決まりで行う（AIに日付を計算させない）。
 * 「明日」「来週の火曜」は、LINEの日付の見出し（例「11/27(金)」「昨日」）があればその日を基準にする。
 * ブラウザでは window.SchedParse、node では require で使える（検品用）。
 */
(function (root) {
  const WD = '日月火水木金土';
  const z = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const day0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

  const KN = { '〇': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
  function kanjiNum(s) {
    if (s.includes('十')) { const [a, b] = s.split('十'); return (a ? KN[a] : 1) * 10 + (b ? KN[b] : 0); }
    let r = 0; for (const c of s) r = r * 10 + KN[c]; return r;
  }

  const CJK = '぀-ヿ㐀-鿿々〆〜、。！？「」()・';
  function normalize(t) {
    t = String(t || '');
    t = t.replace(/[０-９Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
    t = t.replace(/：/g, ':').replace(/／/g, '/').replace(/[～~]/g, '〜').replace(/[−–—]/g, '-')
      .replace(/（/g, '(').replace(/）/g, ')').replace(/　/g, ' ').replace(/\r/g, '');
    // 読み取りで文字の間に入る空白を消す
    t = t.replace(new RegExp('([' + CJK + '])[ \\t]+(?=[' + CJK + '])', 'g'), '$1');
    t = t.replace(/(\d)[ \t]+(?=[年月日時分曜\/:])/g, '$1').replace(/([年月日時\/:])[ \t]+(?=\d)/g, '$1');
    t = t.replace(/([〇一二三四五六七八九十]+)(?=[月日時])/g, (m, k) => String(kanjiNum(k)));
    return t;
  }

  function inferMD(m, d, base) {
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    let dt = new Date(base.getFullYear(), m - 1, d);
    if (dt.getMonth() !== m - 1) return null;
    if (dt < addDays(base, -60)) dt = new Date(base.getFullYear() + 1, m - 1, d);
    return dt;
  }
  function weekday(pre, ch, base) {
    const t = WD.indexOf(ch), w = base.getDay();
    const idx = x => (x + 6) % 7; // 月曜はじまり
    if (pre === '今週') return addDays(base, idx(t) - idx(w));
    if (pre === '来週') return addDays(base, 7 - idx(w) + idx(t));
    if (pre === '再来週') return addDays(base, 14 - idx(w) + idx(t));
    return addDays(base, (t - w + 7) % 7);
  }

  // 日付の書き方（上から順に試す）
  const DATE_PATTERNS = [
    { re: /(\d{4})[年\/.\-](\d{1,2})[月\/.\-](\d{1,2})日?/, f: m => { const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 ? d : null; }, sure: true },
    { re: /(\d{1,2})月(\d{1,2})日/, f: (m, b) => inferMD(+m[1], +m[2], b), sure: true },
    { re: /(?<![\d\/.:])(\d{1,2})\/(\d{1,2})(?![\d\/])/, f: (m, b) => inferMD(+m[1], +m[2], b), sure: true },
    { re: /(来月|今月)の?(\d{1,2})日/, f: (m, b) => { const k = m[1] === '来月' ? 1 : 0; const d = new Date(b.getFullYear(), b.getMonth() + k, +m[2]); return d.getDate() === +m[2] ? d : null; }, sure: true },
    { re: /(来月|今月)?末/, f: (m, b) => new Date(b.getFullYear(), b.getMonth() + (m[1] === '来月' ? 2 : 1), 0), sure: true, need: /月末/ },
    { re: /(\d{1,2})日後/, f: (m, b) => addDays(b, +m[1]), sure: true },
    { re: /明後日|あさって/, f: (m, b) => addDays(b, 2), sure: true },
    { re: /明日|あした/, f: (m, b) => addDays(b, 1), sure: true },
    { re: /今日|本日|きょう/, f: (m, b) => day0(b), sure: true },
    { re: /(再来週|来週|今週)?の?([月火水木金土日])曜日?/, f: (m, b) => weekday(m[1], m[2], b), sure: true },
    { re: /(?<![\d月\/.])(\d{1,2})日(?=[のにはまで(\s、,]|$)/, f: (m, b) => { let d = new Date(b.getFullYear(), b.getMonth(), +m[1]); if (d.getDate() !== +m[1]) return null; if (d < day0(b)) d = new Date(b.getFullYear(), b.getMonth() + 1, +m[1]); return d; }, sure: false },
  ];

  function findDate(line, base) {
    for (const p of DATE_PATTERNS) {
      if (p.need && !p.need.test(line)) continue;
      const m = line.match(p.re);
      if (!m) continue;
      const d = p.f(m, base);
      if (d) return { date: d, span: [m.index, m.index + m[0].length], sure: p.sure };
    }
    return null;
  }

  const TIME_RE = /(午前|午後|朝|昼|夕方|夕|夜|晩)?(\d{1,2})(?::(\d{2})|時(?:(半)|(\d{1,2})分)?)/g;
  function findTimes(line) {
    const out = [];
    let m; TIME_RE.lastIndex = 0;
    while ((m = TIME_RE.exec(line))) {
      let h = +m[2]; const min = m[3] ? +m[3] : m[4] ? 30 : m[5] ? +m[5] : 0;
      const ap = m[1];
      if ((ap === '午後' || ap === '夕方' || ap === '夕' || ap === '夜' || ap === '晩') && h < 12) h += 12;
      if (ap === '昼' && h < 6) h += 12;
      if (h > 24 || min > 59) continue;
      // 前置きのない「1時〜6時」は仕事の時間として午後に寄せる（夜中の予定はまれ）
      if (!ap && h >= 1 && h <= 5 && !m[3]) h += 12;
      out.push({ hm: z(h % 24) + ':' + z(min), span: [m.index, m.index + m[0].length] });
    }
    if (/正午/.test(line)) { const i = line.indexOf('正午'); out.push({ hm: '12:00', span: [i, i + 2] }); out.sort((a, b) => a.span[0] - b.span[0]); }
    return out;
  }

  // 画面の時計・既読・送った時刻だけの行など、予定ではない行
  function isNoise(line) {
    const s = line.trim();
    if (!s) return true;
    if (/^(既読(\s*\d+)?)?\s*(午前|午後)?\s*\d{1,2}:\d{2}$/.test(s)) return true;
    if (/^既読(\s*\d+)?$/.test(s)) return true;
    if (/^[\d\s%:.,|\-<>●○◯]+$/.test(s) && s.length <= 6) return true;
    if (/メッセージを入力|^Aa$|^トーク$/.test(s)) return true;
    return false;
  }
  // LINEの日付の見出し（その行が日付だけ）
  function headerBase(line, base) {
    const s = line.trim().replace(/\(([月火水木金土日])(曜日?)?\)/g, '').replace(/[月火水木金土日]曜日?$/, '').trim();
    if (s === '昨日') return addDays(base, -1);
    if (s === '今日') return day0(base);
    let m;
    if ((m = s.match(/^(\d{4})[年\/.\-](\d{1,2})[月\/.\-](\d{1,2})日?$/))) return new Date(+m[1], +m[2] - 1, +m[3]);
    if ((m = s.match(/^(\d{1,2})[月\/](\d{1,2})日?$/))) { let d = new Date(base.getFullYear(), +m[1] - 1, +m[2]); if (d > addDays(base, 1)) d = new Date(base.getFullYear() - 1, +m[1] - 1, +m[2]); return d; }
    return null;
  }

  // 日付・時刻のすぐ後ろの「の」「から」「までに」なども一緒に外す
  function grow(line, span, isDate) {
    const rest = line.slice(span[1]);
    const m = rest.match(isDate ? /^\s*(\(([月火水木金土日])(曜日?)?\))?\s*(の|に|は|まで(に|で)?)?/ : /^\s*(から|〜|-)?(で|に|は)?/);
    return [span[0], span[1] + (m ? m[0].length : 0)];
  }
  function cut(line, spans) {
    const arr = line.split('');
    for (const [a, b] of spans) for (let i = a; i < b; i++) arr[i] = ' ';
    return arr.join('');
  }
  function cleanTitle(s) {
    s = s.replace(/\(([月火水木金土日])(曜日?)?\)/g, ' ');
    s = s.replace(/(既読(\s*\d+)?)/g, ' ');
    // 吹き出しのふちを読み違えた記号（対になっていない括弧・！）を外す
    s = s.replace(/[\s!！|]+$/, '').replace(/^[\s|]+/, '');
    for (const [o, c] of ['()', '「」', '『』', '[]']) {
      if (s.startsWith(o) && !s.includes(c)) s = s.slice(1).trim();
      if (s.endsWith(c) && !s.includes(o)) s = s.slice(0, -1).trim();
    }
    s = s.replace(/(で|に)?(よろしく)?お願い(いた)?(します|致します)?(ね|ー)?[。!！]*\s*$/g, '');
    // 会話の言い回し（どうですか・です・ます）を外す
    s = s.replace(/[、,]?\s*(で|は)?(どう|いかが)(です|でしょう)か?[？?]*\s*$/, '');
    s = s.replace(/(です|でした|ます|ました)(ね|よ|ー)*[。!！？?]*\s*$/, '');
    s = s.replace(/[。!！？?]+\s*$/, '');
    s = s.replace(/\s+/g, ' ').trim();
    const EDGE = /^[\sのにはでからより、。,.\-〜:・]+|[\sのにはでからより、。,.\-〜:・]+$/g;
    for (let i = 0; i < 3; i++) s = s.replace(EDGE, '').replace(/^(から|まで|より)|(から|まで|より)$/g, '').trim();
    if (s.length > 40) s = s.slice(0, 40) + '…';
    return s;
  }

  /**
   * text: 文字 / baseDate: 今日（Date） → 候補の配列
   * 候補 = { date:'YYYY-MM-DD', start:'HH:MM'|'', end:'HH:MM'|'', title, kind:'event'|'deadline', dateSure:bool, raw }
   */
  function parseSchedule(text, baseDate) {
    const today = day0(baseDate || new Date());
    let ctx = today;             // 「明日」の基準（LINEの見出しで変わる）
    const lines = normalize(text).split('\n');
    const out = [];
    let last = null, lastDate = null, prevText = '', prevLine = -9, lastLine = -9;
    lines.forEach((raw0, i) => {
      let line = raw0.trim();
      if (isNoise(line)) return;
      const hb = headerBase(line, today);
      if (hb) { ctx = hb; lastDate = null; return; }
      // 行の終わりに付いた「既読 15:32」（送った時刻）を外す
      line = line.replace(/\s*既読(\s*\d+)?\s*(午前|午後)?\s*\d{1,2}:\d{2}\s*$/, '').trim();
      const d = findDate(line, ctx);
      let times = findTimes(line);
      if (d) times = times.filter(t => t.span[1] <= d.span[0] || t.span[0] >= d.span[1]);
      if (!d && !times.length) {
        if (last && !last.title && i - lastLine <= 1) last.title = cleanTitle(line);
        else if (last && i - lastLine <= 1 && last.title.length < 4) last.title = cleanTitle(last.title + ' ' + line);
        prevText = line; prevLine = i; return;
      }
      // 日付のない時刻だけの行は、すぐ上の時刻のない候補に足す
      if (!d && last && !last.start && i - lastLine <= 2) {
        last.start = times[0].hm; if (times[1]) last.end = times[1].hm;
        const t = cleanTitle(cut(line, times.map(x => x.span)));
        if (t && t.length > last.title.length) last.title = t;
        lastLine = i; return;
      }
      const spans = times.map(x => grow(line, x.span, false)); if (d) spans.push(grow(line, d.span, true));
      let title = cleanTitle(cut(line, spans));
      // 名前が残らない時は、すぐ上の行（4文字以上）か、その行そのものを使う
      if (title.length < 2) title = (i - lastLine > 1 || !last) && prevText.length >= 4 && prevLine === i - 1 ? cleanTitle(prevText) : cleanTitle(line);
      const end = times[1] && /〜|-|から/.test(line.slice(times[0].span[1], times[1].span[0])) ? times[1].hm : '';
      const deadline = /締め?切|締切|期限|〆|提出|支払/.test(line) || (/まで/.test(line) && !end);
      const date = d ? d.date : (lastDate || ctx);
      const c = { date: ymd(date), start: times[0] ? times[0].hm : '', end, title, kind: deadline ? 'deadline' : 'event', dateSure: !!(d && d.sure), raw: raw0.trim() };
      out.push(c); last = c; lastDate = date; lastLine = i; prevText = line; prevLine = i;
    });
    // 同じ日・同じ時刻・同じ名前は1つに
    const seen = new Set();
    return out.filter(c => { if (!c.title) c.title = '予定'; const k = c.date + c.start + c.title; if (seen.has(k)) return false; seen.add(k); return true; });
  }

  const api = { parseSchedule, normalize, ymd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SchedParse = api;
})(typeof window !== 'undefined' ? window : globalThis);
