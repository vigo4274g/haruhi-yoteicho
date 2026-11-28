'use strict';
/* はるひ 予定帳（見本）
 * 見本はこの端末の中だけに保存する（localStorage）。本番は保存先を Firebase に差し替える。
 * 見せる範囲：社長＝全部／付き人・社員＝「社長だけ」以外の予定と書類／家族＝「全員に見せる」予定だけ（書類は見えない）
 */
const KEY = 'haruhi_sched_v1';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const z = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayStr = () => ymd(new Date());
const WD = '日月火水木金土';
const yen = n => '¥' + Math.round(n || 0).toLocaleString('ja-JP');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const ROLES = { owner: '社長', staff: '付き人・社員', family: '家族・社外' };
const SHARES = { all: '全員に見せる', staff: '社内だけ（家族には見せない）', private: '社長だけ' };
// 人の色（Macのカレンダーに近い8色）
const PALETTE = [['#e046e6', 'ピンク'], ['#3b82f6', '青'], ['#f08c00', 'オレンジ'], ['#22a35a', '緑'], ['#8b5cf6', '紫'], ['#0ea5a4', '青緑'], ['#e5484d', '赤'], ['#a16207', '茶']];
const SHARE_COLOR = { all: '#30c46b', staff: '#e046e6', private: '#6b8cff' };
const ACT = { add: 'を追加', edit: 'を直しました', del: 'を消しました', import: 'をスクショ・貼り付けから追加', doc: 'を書類から追加' };
const ALARMS = [[0, 'ちょうど'], [10, '10分前'], [30, '30分前'], [60, '1時間前'], [180, '3時間前'], [1440, '前日']];

/* ---------- 保存 ---------- */
function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('この端末に保存できませんでした'); } }
let S; // 起動の所で読み込む（書類の決まりを先に用意するため）

function seed() {
  const t = new Date(), d = n => ymd(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n));
  const s = {
    v: 1,
    members: [
      { id: 'm1', name: '社長', role: 'owner', color: '#e046e6' },
      { id: 'm2', name: '源斗（付き人）', role: 'staff', color: '#3b82f6' },
      { id: 'm3', name: '事務', role: 'staff', color: '#f08c00' },
      { id: 'm4', name: '家族', role: 'family', color: '#22a35a' },
    ],
    viewer: 'm1',
    settings: { company: '株式会社はるひ', address: '', tel: '', regNo: '', bank: '', taxRate: 10, colorBy: 'person' },
    events: [], docs: [], fired: {}, seq: {}, activity: [], seen: {},
  };
  const now = Date.now();
  const ev = (o) => { const e = Object.assign({ id: uid(), end: '', place: '', memo: '', kind: 'event', alarms: [60], share: 'staff', src: 'manual', done: false, who: 'm1', createdBy: 'm1', createdAt: now - 86400000, updatedBy: 'm1', updatedAt: now - 86400000 }, o); s.events.push(e); return e; };
  const act = (e, by, type, minAgo) => s.activity.unshift({ id: uid(), at: now - minAgo * 60000, by, type, evId: e.id, title: e.title, date: e.date, start: e.start || '', share: e.share });
  ev({ date: d(0), start: '14:00', title: '銀行（融資の相談）', place: '本店 2階', alarms: [60, 10] });
  const e1 = ev({ date: d(1), start: '10:00', end: '11:00', title: '荷主さんと打ち合わせ', place: '事務所', src: 'paste', createdBy: 'm2', updatedBy: 'm2', createdAt: now - 3 * 3600000, updatedAt: now - 3 * 3600000 });
  ev({ date: d(3), start: '', title: '車検の書類 提出', kind: 'deadline', alarms: [1440, 0] });
  ev({ date: d(6), start: '19:00', title: '家族で食事', share: 'all', alarms: [180], who: 'm4', createdBy: 'm4', updatedBy: 'm4' });
  const e2 = ev({ date: d(9), start: '13:30', title: '新人ドライバー面接', place: '事務所', src: 'photo', who: 'm3', createdBy: 'm3', updatedBy: 'm3', createdAt: now - 40 * 60000, updatedAt: now - 40 * 60000 });
  act(e1, 'm2', 'import', 180); act(e2, 'm3', 'import', 40);
  s.ui = { tab: 'sched', mode: 'list', month: d(0).slice(0, 7), sel: d(0), docKind: 'invoice' };
  // 書類の見本
  const inv = { id: uid(), kind: 'invoice', no: 'I-' + d(0).slice(0, 7).replace('-', '') + '-001', to: 'サンプル商事', honor: '御中', title: '11月分 配送業務', issued: d(0), due: d(20), items: [{ name: '軽貨物 配送（11月分）', qty: 1, price: 380000 }, { name: '車両待機料', qty: 4, price: 3100 }], note: '', status: 'sent', linkCal: true };
  const quo = { id: uid(), kind: 'quote', no: 'Q-' + d(0).slice(0, 7).replace('-', '') + '-001', to: 'サンプル物産', honor: '御中', title: '年末の臨時便', issued: d(0), due: d(14), items: [{ name: '臨時便 1日（軽バン1台）', qty: 3, price: 25000 }], note: '見積の有効期限は発行日から2週間です。', status: 'draft', linkCal: true };
  s.docs.push(inv, quo);
  s.seq = { ['I' + d(0).slice(0, 7)]: 1, ['Q' + d(0).slice(0, 7)]: 1 };
  syncDocEvent(inv, s); syncDocEvent(quo, s); s.events.forEach(e => delete e._new);
  return s;
}

function migrate(st) {
  st.activity = st.activity || []; st.seen = st.seen || {};
  st.settings.colorBy = st.settings.colorBy || 'person';
  st.members.forEach((m, i) => { if (!m.color) m.color = PALETTE[i % PALETTE.length][0]; });
  const owner = (st.members.find(m => m.role === 'owner') || st.members[0]).id;
  st.events.forEach(e => { if (!e.who) e.who = owner; if (!e.createdBy) { e.createdBy = owner; e.updatedBy = owner; e.createdAt = e.updatedAt = 0; } });
  return st;
}

/* ---------- 誰が足したか・お知らせ ---------- */
const memberById = id => S.members.find(m => m.id === id);
const nameOf = id => (memberById(id) || { name: '（外れた人）' }).name;
const ownerId = () => (S.members.find(m => m.role === 'owner') || S.members[0]).id;
const when = ts => { if (!ts) return ''; const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${z(d.getMinutes())}`; };
function evColor(e) {
  if (S.settings.colorBy === 'share') return SHARE_COLOR[e.share] || SHARE_COLOR.staff;
  const m = memberById(e.who); return (m && m.color) || '#9a9aa0';
}
function stamp(e, isNew) { const now = Date.now(); if (isNew) { e.createdBy = S.viewer; e.createdAt = now; } e.updatedBy = S.viewer; e.updatedAt = now; }
function logAct(type, e) {
  S.activity.unshift({ id: uid(), at: Date.now(), by: S.viewer, type, evId: e.id, title: e.title, date: e.date, start: e.start || '', share: e.share });
  S.activity = S.activity.slice(0, 200);
}
// 自分以外の人が足した・直した・消したもので、自分に見える範囲のもの
function unread() { const since = S.seen[S.viewer] || 0; return S.activity.filter(a => a.by !== S.viewer && a.at > since && visible({ share: a.share })); }
function updateBell() { const n = unread().length, b = $('#bellN'); b.textContent = n > 99 ? '99+' : n; b.hidden = !n; }
function openActivity() {
  const since = S.seen[S.viewer] || 0;
  const list = S.activity.filter(a => visible({ share: a.share })).slice(0, 40);
  openModal(`<div class="mhead"><h2>お知らせ</h2><button class="x" data-close>×</button></div>
    <p class="muted">だれが予定を足したか・直したかが出ます。</p>
    ${list.length ? list.map(a => `<button class="act ${a.by !== S.viewer && a.at > since ? 'new' : ''}" data-act="${a.evId}">
      <i class="who" style="background:${(memberById(a.by) || {}).color || '#999'}"></i>
      <span class="b"><b>${esc(a.by === S.viewer ? 'あなた' : nameOf(a.by))}</b>が「${esc(a.title)}」${ACT[a.type] || ''}
      <span class="muted">${a.date ? dayLabel(a.date) + (a.start ? ' ' + esc(a.start) : '') : ''}</span></span>
      <span class="muted" style="white-space:nowrap">${when(a.at)}</span></button>`).join('') : '<div class="empty">まだお知らせはありません</div>'}`);
  $('[data-close]').onclick = closeModal;
  $$('[data-act]').forEach(b => b.onclick = () => { const e = S.events.find(x => x.id === b.dataset.act); if (e) openEvent(e); else toast('この予定はもう消されています'); });
  S.seen[S.viewer] = Date.now(); save(); updateBell();
}

/* ---------- 権限 ---------- */
const me = () => S.members.find(m => m.id === S.viewer) || S.members[0];
const role = () => me().role;
const canEdit = () => role() !== 'family';
const canDocs = () => role() !== 'family';
function visible(ev) {
  const r = role();
  if (r === 'owner') return true;
  if (r === 'staff') return ev.share !== 'private';
  return ev.share === 'all';
}

/* ---------- 共通 ---------- */
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, 2600); }
function relDay(s) {
  const diff = Math.round((toDate(s) - toDate(todayStr())) / 86400000);
  if (diff === 0) return '今日'; if (diff === 1) return '明日'; if (diff === 2) return 'あさって';
  if (diff < 0) return (-diff) + '日前';
  return diff + '日後';
}
const dayLabel = s => { const d = toDate(s); return `${d.getMonth() + 1}月${d.getDate()}日（${WD[d.getDay()]}）`; };
function openModal(html) { $('#modalBody').innerHTML = html; const m = $('#modal'); if (!m.open) m.showModal(); $('#modalBody').scrollTop = 0; }
function closeModal() { $('#modal').close(); }
function loadScriptOnce(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.dataset.src = src;
    s.onload = res; s.onerror = () => { s.remove(); rej(new Error('load ' + src)); };
    document.head.appendChild(s);
  });
}

/* ---------- 画面の切り替え ---------- */
function render() {
  const tabs = $$('#tabs button');
  tabs.forEach(b => { b.hidden = (b.dataset.tab === 'import' && !canEdit()) || (b.dataset.tab === 'docs' && !canDocs()); });
  if ((S.ui.tab === 'import' && !canEdit()) || (S.ui.tab === 'docs' && !canDocs())) S.ui.tab = 'sched';
  tabs.forEach(b => b.classList.toggle('on', b.dataset.tab === S.ui.tab));
  updateBell();
  $('#viewer').innerHTML = S.members.map(m => `<option value="${m.id}" ${m.id === S.viewer ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
  ({ sched: renderSched, import: renderImport, docs: renderDocs, share: renderShare })[S.ui.tab]();
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.ui.tab = b.dataset.tab; save(); render(); window.scrollTo(0, 0); });
$('#viewer').addEventListener('change', e => { S.viewer = e.target.value; save(); render(); const n = unread().length; toast(`「${me().name}」から見た画面です` + (n ? `（新しいお知らせ ${n}件）` : '')); });
$('#bell').addEventListener('click', openActivity);

/* ---------- 予定 ---------- */
const sortEv = (a, b) => (a.date + (a.start || '99')).localeCompare(b.date + (b.start || '99'));
function evRow(ev) {
  const t = ev.start ? ev.start : (ev.kind === 'deadline' ? '期限' : '終日');
  const srcTag = { photo: '<span class="tag">📷 スクショから</span>', paste: '<span class="tag">📋 貼り付けから</span>', doc: '<span class="tag">🧾 書類から</span>' }[ev.src] || '';
  const shareTag = ev.share === 'all' ? '<span class="tag green">全員</span>' : ev.share === 'private' ? '<span class="tag amber">社長だけ</span>' : '';
  const al = ev.alarms && ev.alarms.length ? `<span class="tag">⏰ ${ev.alarms.map(a => (ALARMS.find(x => x[0] === a) || [0, a + '分前'])[1]).join('・')}</span>` : '';
  const by = ev.createdBy && ev.createdBy !== ev.who ? `<span class="tag">✎ ${esc(nameOf(ev.createdBy))}が追加</span>` : '';
  const whoTag = `<span class="tag"><i class="dotc" style="background:${evColor(ev)}"></i>${esc(nameOf(ev.who))}</span>`;
  return `<button class="ev ${ev.kind === 'deadline' ? 'deadline' : ''}" data-ev="${ev.id}" style="${ev.kind === 'deadline' ? '' : `border-left:4px solid ${evColor(ev)};`}${ev.done ? 'opacity:.5' : ''}">
    <div class="t">${esc(t)}</div>
    <div class="b"><div class="ti">${ev.done ? '✅ ' : ''}${esc(ev.title)}${ev.end ? `<span class="muted">（〜${esc(ev.end)}）</span>` : ''}</div>
    <div class="meta">${whoTag}${ev.place ? '📍' + esc(ev.place) + ' ' : ''}${shareTag}${srcTag}${by}${al}</div></div></button>`;
}
function renderSched() {
  const v = $('#view');
  const list = S.events.filter(visible).sort(sortEv);
  const seg = `<div class="seg"><button data-mode="list" class="${S.ui.mode === 'list' ? 'on' : ''}">これから</button><button data-mode="month" class="${S.ui.mode === 'month' ? 'on' : ''}">月で見る</button></div>`;
  let body = '';
  if (S.ui.mode === 'list') {
    const t = todayStr();
    const overdue = list.filter(e => e.kind === 'deadline' && e.date < t && !e.done);
    const up = list.filter(e => e.date >= t);
    if (overdue.length) body += `<div class="day" style="color:var(--red)">⚠ 期限を過ぎたもの</div>` + overdue.map(evRow).join('');
    let cur = '';
    for (const e of up) {
      if (e.date !== cur) { cur = e.date; body += `<div class="day">${dayLabel(e.date)}<span class="rel">${relDay(e.date)}</span></div>`; }
      body += evRow(e);
    }
    if (!up.length && !overdue.length) body += `<div class="empty">これからの予定はありません。<br>「取り込み」でスクショを送ると予定が入ります。</div>`;
  } else {
    body += monthHTML(list);
    const day = list.filter(e => e.date === S.ui.sel);
    body += `<div class="day">${dayLabel(S.ui.sel)}<span class="rel">${relDay(S.ui.sel)}</span></div>` + (day.length ? day.map(evRow).join('') : `<div class="empty">この日の予定はありません</div>`);
  }
  v.innerHTML = `<h2>${role() === 'family' ? '共有されている予定' : '予定'}</h2>${seg}${body}` +
    (canEdit() ? `<button class="btn fab" id="addEv">＋ 手で入れる</button>` : `<div class="note">家族の画面では、「全員に見せる」になっている予定だけが見えます。書類は見えません。</div>`);
  $$('.seg button', v).forEach(b => b.onclick = () => { S.ui.mode = b.dataset.mode; save(); renderSched(); });
  $$('[data-ev]', v).forEach(b => b.onclick = ev => { ev.stopPropagation(); openEvent(S.events.find(e => e.id === b.dataset.ev)); });
  $$('[data-day]', v).forEach(b => b.onclick = () => { S.ui.sel = b.dataset.day; save(); renderSched(); });
  $$('[data-mv]', v).forEach(b => b.onclick = () => {
    if (b.dataset.mv === '0') { S.ui.month = todayStr().slice(0, 7); S.ui.sel = todayStr(); }
    else { const [y, m] = S.ui.month.split('-').map(Number); S.ui.month = ymd(new Date(y, m - 1 + (+b.dataset.mv), 1)).slice(0, 7); }
    save(); renderSched();
  });
  v.classList.toggle('wide', S.ui.mode === 'month');
  const add = $('#addEv'); if (add) add.onclick = () => openEvent(null, { date: S.ui.mode === 'month' ? S.ui.sel : todayStr() });
}
// 凡例に出す人（家族の画面では、全員に見せる予定を持つ人だけ）
function visibleMember(m) { return role() !== 'family' || S.events.some(e => e.who === m.id && visible(e)); }
function monthHTML(list) {
  // Macのカレンダー風：濃い地・日付は右上・予定は色の棒＋名前＋時刻・終日は塗りの帯・期限は○
  const [y, m] = S.ui.month.split('-').map(Number);
  const first = new Date(y, m - 1, 1), start = new Date(y, m - 1, 1 - first.getDay());
  const byDay = {}; list.forEach(e => (byDay[e.date] = byDay[e.date] || []).push(e));
  const MAX = window.innerWidth < 600 ? 3 : 4;
  const hm = t => t ? (+t.slice(0, 2)) + ':' + t.slice(3) : '';
  const chip = e => {
    if (e.kind === 'deadline') return `<span class="mc-ev todo ${e.done ? 'done' : ''}" data-ev="${e.id}"><i class="ring"></i><span class="nm">${esc(e.title)}</span></span>`;
    if (!e.start) return `<span class="mc-ev allday" style="--c:${evColor(e)}" data-ev="${e.id}"><span class="nm">${esc(e.title)}</span></span>`;
    return `<span class="mc-ev timed" style="--c:${evColor(e)}" data-ev="${e.id}"><i class="bar"></i><span class="nm">${esc(e.title)}</span><span class="tm">${hm(e.start)}</span></span>`;
  };
  // 並び：終日 → 時刻順 → 期限
  const order = e => e.kind === 'deadline' ? 2 : e.start ? 1 : 0;
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), s = ymd(d);
    const evs = (byDay[s] || []).slice().sort((a, b2) => order(a) - order(b2) || (a.start || '').localeCompare(b2.start || ''));
    const isToday = s === todayStr();
    const label = d.getDate() === 1 ? `${d.getMonth() + 1}月1日` : `${d.getDate()}日`;
    const num = isToday ? `<span class="mc-today">${d.getDate()}</span><span class="mc-nichi">日</span>` : label;
    const shown = evs.length > MAX ? evs.slice(0, MAX - 1) : evs;
    const more = evs.length - shown.length;
    cells += `<div class="mc-cell ${d.getMonth() !== m - 1 ? 'out' : ''} ${s === S.ui.sel ? 'sel' : ''} ${i % 7 === 6 ? 'last' : ''} ${i >= 35 ? 'bottom' : ''}" data-day="${s}" role="button" tabindex="0" aria-label="${dayLabel(s)}">
      <div class="mc-date">${num}</div>${shown.map(chip).join('')}${more ? `<div class="mc-more">＋<span class="mc-more-l">その他</span>${more}件</div>` : ''}</div>`;
  }
  return `<div class="mcal">
    <div class="mc-head"><div class="mc-title">${y}年${m}月</div>
      <div class="mc-nav"><button data-mv="-1" aria-label="前の月">‹</button><button data-mv="0" class="pill">今日</button><button data-mv="1" aria-label="次の月">›</button></div></div>
    <div class="mc-legend">${S.settings.colorBy === 'share'
      ? [['all', '全員'], ['staff', '社内だけ'], ['private', '社長だけ']].map(([k, l]) => `<span><i style="background:${SHARE_COLOR[k]}"></i>${l}</span>`).join('')
      : S.members.filter(m => visibleMember(m)).map(m => `<span><i style="background:${m.color}"></i>${esc(m.name)}</span>`).join('')}<span><i class="ring"></i>期限</span></div>
    <div class="mc-week">${WD.split('').map(w => `<div>${w}</div>`).join('')}</div>
    <div class="mc-grid">${cells}</div></div>`;
}
function alarmChips(sel) {
  return `<div class="chips">${ALARMS.map(([v, l]) => `<label><input type="checkbox" name="al" value="${v}" ${sel.includes(v) ? 'checked' : ''}>${l}</label>`).join('')}</div>`;
}
function openEvent(ev, preset) {
  const isNew = !ev;
  const e = ev || Object.assign({ id: uid(), date: todayStr(), start: '', end: '', title: '', place: '', memo: '', kind: 'event', alarms: [60], share: 'staff', src: 'manual', done: false, who: ownerId() }, preset || {});
  if (!canEdit()) {
    openModal(`<div class="mhead"><h2>${esc(e.title)}</h2><button class="x" data-close>×</button></div>
      <p>${dayLabel(e.date)} ${esc(e.start || '終日')}${e.end ? '〜' + esc(e.end) : ''}</p><p class="muted">${esc(nameOf(e.who))}の予定・${esc(nameOf(e.createdBy))}が追加</p>${e.place ? `<p>📍 ${esc(e.place)}</p>` : ''}${e.memo ? `<p class="muted" style="white-space:pre-wrap">${esc(e.memo)}</p>` : ''}
      <div class="actions"><button class="btn ghost" id="icsOne">📅 自分のカレンダーに入れる</button></div>`);
    $('[data-close]').onclick = closeModal; $('#icsOne').onclick = () => downloadICS([e], e.title);
    return;
  }
  openModal(`<div class="mhead"><h2>${isNew ? '予定を入れる' : '予定を直す'}</h2><button class="x" data-close>×</button></div>
    ${isNew ? '' : `<p class="muted">✎ ${esc(nameOf(e.createdBy))}が追加 ${when(e.createdAt)}${e.updatedAt && e.updatedAt !== e.createdAt ? `／最後に直した人：${esc(nameOf(e.updatedBy))} ${when(e.updatedAt)}` : ''}</p>`}
    <label class="f"><span>なにをする</span><input type="text" id="fTitle" value="${esc(e.title)}" placeholder="例：荷主さんと打ち合わせ"></label>
    <div class="g2"><label class="f"><span>日にち</span><input type="date" id="fDate" value="${esc(e.date)}"></label>
    <label class="f"><span>種類</span><select class="in" id="fKind"><option value="event">予定</option><option value="deadline" ${e.kind === 'deadline' ? 'selected' : ''}>期限（〆切・支払い）</option></select></label></div>
    <div class="g2"><label class="f"><span>始まり（空なら終日）</span><input type="time" id="fStart" value="${esc(e.start)}"></label>
    <label class="f"><span>終わり</span><input type="time" id="fEnd" value="${esc(e.end)}"></label></div>
    <label class="f"><span>場所</span><input type="text" id="fPlace" value="${esc(e.place)}"></label>
    <label class="f"><span>お知らせ（アラーム）</span>${alarmChips(e.alarms || [])}</label>
    <label class="f"><span>だれの予定（色）</span><select class="in" id="fWho">${S.members.map(m => `<option value="${m.id}" ${e.who === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
    <label class="f"><span>だれに見せる</span><select class="in" id="fShare">${Object.entries(SHARES).map(([k, l]) => `<option value="${k}" ${e.share === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="f"><span>メモ</span><textarea id="fMemo" style="min-height:70px">${esc(e.memo)}</textarea></label>
    ${!isNew && e.kind === 'deadline' ? `<label class="chips"><label><input type="checkbox" id="fDone" ${e.done ? 'checked' : ''}>済んだ</label></label>` : ''}
    <div class="actions"><button class="btn" id="fSave">保存する</button></div>
    <div class="actions"><button class="btn ghost" id="fIcs">📅 iPhoneのカレンダーにも入れる</button>${isNew ? '' : '<button class="btn danger" id="fDel">消す</button>'}</div>
    <p class="muted">iPhoneのカレンダーに入れると、アプリを閉じていてもiPhoneがお知らせを鳴らします。</p>`);
  const read = () => Object.assign(e, {
    title: $('#fTitle').value.trim() || '予定', date: $('#fDate').value || todayStr(), kind: $('#fKind').value,
    start: $('#fStart').value, end: $('#fEnd').value, place: $('#fPlace').value.trim(), memo: $('#fMemo').value,
    alarms: $$('input[name=al]:checked').map(x => +x.value), share: $('#fShare').value, who: $('#fWho').value, done: $('#fDone') ? $('#fDone').checked : e.done,
  });
  $('[data-close]').onclick = closeModal;
  let added = false;
  const keep = () => { read(); stamp(e, isNew && !added); logAct(isNew && !added ? 'add' : 'edit', e); if (isNew && !added) { S.events.push(e); added = true; } save(); };
  $('#fSave').onclick = () => { keep(); closeModal(); render(); toast('保存しました'); };
  $('#fIcs').onclick = () => { keep(); downloadICS([e], e.title); render(); };
  const del = $('#fDel'); if (del) del.onclick = () => { if (!confirm('この予定を消しますか？')) return; S.events = S.events.filter(x => x.id !== e.id); logAct('del', e); save(); closeModal(); render(); toast('消しました'); };
}

/* ---------- iPhoneのカレンダー（.ics）---------- */
function icsDate(dateStr, hm) {
  const [y, m, d] = dateStr.split('-').map(Number); const [h, mi] = hm.split(':').map(Number);
  const u = new Date(y, m - 1, d, h, mi);
  return u.getUTCFullYear() + z(u.getUTCMonth() + 1) + z(u.getUTCDate()) + 'T' + z(u.getUTCHours()) + z(u.getUTCMinutes()) + '00Z';
}
const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
function buildICS(evs) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//VIGO System//haruhi-yoteicho//JA', 'CALSCALE:GREGORIAN'];
  const stamp = icsDate(todayStr(), new Date().toTimeString().slice(0, 5));
  for (const e of evs) {
    L.push('BEGIN:VEVENT', 'UID:' + e.id + '@haruhi-yoteicho', 'DTSTAMP:' + stamp);
    if (e.start) {
      L.push('DTSTART:' + icsDate(e.date, e.start));
      const endHm = e.end || (() => { const [h, m] = e.start.split(':').map(Number); return z(Math.min(23, h + 1)) + ':' + z(m); })();
      L.push('DTEND:' + icsDate(e.date, endHm));
    } else {
      const d = toDate(e.date), n = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      L.push('DTSTART;VALUE=DATE:' + e.date.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + ymd(n).replace(/-/g, ''));
    }
    L.push('SUMMARY:' + icsEsc((e.kind === 'deadline' ? '【期限】' : '') + e.title));
    if (e.place) L.push('LOCATION:' + icsEsc(e.place));
    if (e.memo) L.push('DESCRIPTION:' + icsEsc(e.memo));
    for (const a of e.alarms || []) {
      // 終日の予定は、その日の朝9時を基準にする
      const min = e.start ? a : a - 9 * 60;
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(e.title), 'TRIGGER:' + (min >= 0 ? '-' : '') + 'PT' + Math.abs(min) + 'M', 'END:VALARM');
    }
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}
function downloadICS(evs, name) {
  const blob = new Blob([buildICS(evs)], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (name || '予定').slice(0, 30) + '.ics';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('カレンダーのファイルを作りました。開くとiPhoneのカレンダーに入ります');
}

/* ---------- アラーム（アプリを開いている間）---------- */
function startAt(e) { const d = toDate(e.date); const [h, m] = (e.start || '09:00').split(':').map(Number); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m); }
function checkAlarms() {
  const now = Date.now(); let fired = null;
  for (const e of S.events) {
    if (!visible(e) || e.done) continue;
    for (const a of e.alarms || []) {
      const k = e.id + '|' + a + '|' + e.date + (e.start || '');
      if (S.fired[k]) continue;
      const tr = startAt(e).getTime() - a * 60000;
      if (tr <= now) { S.fired[k] = 1; if (now - tr < 6 * 3600000) fired = { e, a }; }
    }
  }
  if (fired) {
    save();
    const { e, a } = fired;
    const lbl = (ALARMS.find(x => x[0] === a) || [0, a + '分前'])[1];
    const msg = `⏰ ${lbl}：${e.start ? e.start + ' ' : ''}${e.title}`;
    const bar = $('#alarmBar'); bar.innerHTML = `<span>${esc(msg)}</span><button class="btn ghost sm" id="alarmOk">わかった</button>`; bar.hidden = false;
    $('#alarmOk').onclick = () => { bar.hidden = true; };
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('はるひ 予定帳', { body: msg, icon: 'icon-192.png' }); } catch { }
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
}

/* ---------- 取り込み（スクショ・貼り付け）---------- */
let IMP = { text: '', cands: [], base: '', busy: false, thumbs: [], src: 'paste' };
function renderImport() {
  const v = $('#view');
  IMP.base = IMP.base || todayStr();
  v.innerHTML = `<h2>取り込み</h2>
    <p class="muted">LINEのスクショ・電話のメモの写真を選ぶと、日にちと時刻を探して予定の候補を出します。<b>読み取りはこのスマホの中だけ</b>で、写真はどこにも送りません。</p>
    <label class="btn big" for="pick">📷 スクショ・写真を選ぶ</label>
    <input type="file" id="pick" accept="image/*" multiple hidden>
    <div class="thumbs">${IMP.thumbs.map(u => `<img src="${u}" alt="">`).join('')}</div>
    <div id="ocrState" class="muted" ${IMP.busy ? '' : 'hidden'}></div><div class="progress" id="ocrBar" ${IMP.busy ? '' : 'hidden'}><i></i></div>
    <h3>📋 文字を貼る（いちばん確実）</h3>
    <p class="muted">LINEの吹き出しを長押し →「コピー」→ ここに貼ってください。写真から読んだ文字もここに出ます（間違いはここで直せます）。</p>
    <textarea id="impText" placeholder="例：明日10時から打ち合わせお願いします">${esc(IMP.text)}</textarea>
    <details class="muted" style="margin:6px 0"><summary>「明日」「来週」の基準の日（ふだんは今日）</summary><input type="date" id="impBase" value="${esc(IMP.base)}" style="margin-top:6px"></details>
    <button class="btn big ghost" id="impFind">この文字から予定を探す</button>
    <div id="cands"></div>`;
  $('#pick').onchange = ev => runOCR([...ev.target.files]);
  $('#impText').oninput = ev => { IMP.text = ev.target.value; };
  $('#impBase').onchange = ev => { IMP.base = ev.target.value || todayStr(); };
  $('#impFind').onclick = () => { IMP.text = $('#impText').value; if (!IMP.thumbs.length) IMP.src = 'paste'; findCands(); };
  renderCands();
}
function findCands() {
  const c = SchedParse.parseSchedule(IMP.text, toDate(IMP.base || todayStr()));
  IMP.cands = c.map(x => Object.assign(x, { on: true, alarms: x.kind === 'deadline' ? [1440, 0] : (x.start ? [60] : [1440]) }));
  renderCands();
  const el = $('#cands'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function renderCands() {
  const el = $('#cands'); if (!el) return;
  if (!IMP.cands.length) {
    el.innerHTML = IMP.text && IMP.searched ? `<div class="empty">日にちや時刻が見つかりませんでした。<br>上の文字を直すか、手で入れてください。<br><br><button class="btn ghost" id="manualFromText">手で入れる</button></div>` : '';
    const b = $('#manualFromText'); if (b) b.onclick = () => openEvent(null, { memo: IMP.text, src: IMP.src });
    return;
  }
  el.innerHTML = `<h3>見つかった予定（${IMP.cands.length}件）</h3><p class="muted">中身を確かめて、入れるものに✔を付けてください。</p>` +
    IMP.cands.map((c, i) => `<div class="cand ${c.on ? '' : 'off'}" data-i="${i}">
      <input type="checkbox" data-k="on" ${c.on ? 'checked' : ''} aria-label="入れる">
      <div>
        <input type="text" data-k="title" value="${esc(c.title)}" style="margin-bottom:6px">
        <div class="g"><input type="date" data-k="date" value="${c.date}"><select class="in" data-k="kind"><option value="event">予定</option><option value="deadline" ${c.kind === 'deadline' ? 'selected' : ''}>期限</option></select>
        <label class="muted" style="font-size:11px">始まり<input type="time" data-k="start" value="${c.start}"></label><label class="muted" style="font-size:11px">終わり<input type="time" data-k="end" value="${c.end}"></label></div>
        <div style="margin-top:6px">${c.dateSure ? '' : '<span class="tag amber">⚠ 日にちは推測です。確かめてください</span>'}${c.start ? '' : '<span class="tag">時刻なし＝終日</span>'}</div>
      </div>
      <div class="raw">元の文：${esc(c.raw)}</div></div>`).join('') +
    `<label class="f"><span>だれの予定（まとめて）</span><select class="in" id="cWho">${S.members.map(m => `<option value="${m.id}" ${m.id === ownerId() ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
     <label class="f"><span>だれに見せる（まとめて）</span><select class="in" id="cShare">${Object.entries(SHARES).map(([k, l]) => `<option value="${k}" ${k === 'staff' ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
     <button class="btn big" id="cAdd">✔を付けた ${IMP.cands.filter(c => c.on).length}件 を予定に入れる</button>
     <p class="muted">お知らせは、予定＝1時間前、期限＝前日と当日に自動で付きます（あとで直せます）。</p>`;
  $$('.cand', el).forEach(card => {
    const c = IMP.cands[+card.dataset.i];
    $$('[data-k]', card).forEach(inp => inp.onchange = () => {
      const k = inp.dataset.k; c[k] = inp.type === 'checkbox' ? inp.checked : inp.value;
      if (k === 'on' || k === 'kind') renderCands();
    });
  });
  $('#cAdd').onclick = () => {
    const share = $('#cShare').value, who = $('#cWho').value; const pick = IMP.cands.filter(c => c.on);
    if (!pick.length) return toast('✔が付いていません');
    pick.forEach(c => { const e = { id: uid(), date: c.date, start: c.start, end: c.end, title: c.title || '予定', place: '', memo: '元の文：' + c.raw, kind: c.kind, alarms: c.kind === 'deadline' ? [1440, 0] : (c.start ? [60] : [1440]), share, who, src: IMP.src, done: false }; stamp(e, true); S.events.push(e); logAct('import', e); });
    save();
    const first = pick.map(c => c.date).sort()[0];
    IMP = { text: '', cands: [], base: '', busy: false, thumbs: [], src: 'paste' };
    S.ui.tab = 'sched'; S.ui.mode = 'month'; S.ui.month = first.slice(0, 7); S.ui.sel = first; save(); render();
    toast(`${pick.length}件 入れました`);
  };
}
// 「探す」を押したあとかどうか（何も見つからない時の案内用）
const _find = findCands; findCands = function () { IMP.searched = true; _find(); };

/* 写真から文字を読む（Tesseract.js・このスマホの中だけ） */
const TESS_DIR = 'vendor/tesseract/';
let tessWorkerP = null;
function ocrWorker(onStatus) {
  if (!tessWorkerP) {
    tessWorkerP = (async () => {
      await loadScriptOnce(TESS_DIR + 'tesseract.min.js');
      const base = new URL(TESS_DIR, location.href).href;
      return Tesseract.createWorker('jpn', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base + 'lang', gzip: false, logger: m => onStatus && onStatus(m) });
    })().catch(e => { tessWorkerP = null; throw e; });
  }
  return tessWorkerP;
}
// スクショを読みやすく：幅を1300px前後にそろえ、「場所ごとの白黒」にする
// （まわりよりはっきり暗い所＝ふつうの文字、はっきり明るい所＝灰色の帯の白い文字を黒に。吹き出しのふちは差が小さいので消える）
async function ocrPrepare(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(2, 1300 / img.width);
  const c = document.createElement('canvas');
  const W = c.width = Math.round(img.width * k), H = c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H), px = d.data;
  const gray = new Float32Array(W * H); let sum = 0;
  for (let i = 0, j = 0; i < px.length; i += 4, j++) { const y = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000; gray[j] = y; sum += y; }
  if (sum / gray.length < 110) for (let j = 0; j < gray.length; j++) gray[j] = 255 - gray[j];
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += gray[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
  const r = Math.max(10, Math.round(W / 40));
  for (let y = 0, j = 0; y < H; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < W; x++, j++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
      const mean = (I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const v = (gray[j] < mean * 0.7 || gray[j] > mean * 1.45) ? 0 : 255; const q = j * 4; px[q] = px[q + 1] = px[q + 2] = v;
    }
  }
  g.putImageData(d, 0, 0);
  return c;
}
async function ocrFile(file, onStatus) {
  const w = await ocrWorker(onStatus);
  await w.setParameters({ tessedit_pageseg_mode: '4', preserve_interword_spaces: '1' });
  const { data } = await w.recognize(await ocrPrepare(file));
  return data.text;
}
async function runOCR(files) {
  if (!files.length) return;
  IMP.busy = true; IMP.src = 'photo';
  IMP.thumbs = files.map(f => URL.createObjectURL(f));
  renderImport();
  const st = $('#ocrState'), bar = $('#ocrBar i');
  const texts = [];
  try {
    for (let i = 0; i < files.length; i++) {
      const label = files.length > 1 ? `（${i + 1}/${files.length}枚目）` : '';
      st.textContent = '読み取りの準備をしています' + label + '（初回だけ少し時間がかかります）';
      texts.push(await ocrFile(files[i], m => {
        if (m.status === 'recognizing text') { st.textContent = '文字を読んでいます' + label; bar.style.width = Math.round(((i + (m.progress || 0)) / files.length) * 100) + '%'; }
      }));
    }
    IMP.text = texts.join('\n');
    st.textContent = '読み終わりました。下の文字を確かめてください。';
  } catch (e) {
    st.textContent = '読み取りに失敗しました。文字を貼る方法をお使いください。'; console.error(e);
  }
  IMP.busy = false; bar.style.width = '100%';
  $('#impText').value = IMP.text;
  findCands();
}

/* ---------- 書類（見積書・請求書）---------- */
const DOCK = { quote: '見積書', invoice: '請求書' };
const STATUS = {
  quote: { draft: '下書き', sent: '提出済み', won: '受注', lost: '見送り' },
  invoice: { draft: '下書き', sent: '送付済み', paid: '入金済み' },
};
function calc(doc) {
  const sub = doc.items.reduce((a, it) => a + (+it.qty || 0) * (+it.price || 0), 0);
  const tax = Math.floor(sub * (S.settings.taxRate || 10) / 100);
  return { sub, tax, total: sub + tax };
}
function syncDocEvent(doc, st = S) {
  let ev = st.events.find(e => e.docId === doc.id);
  if (!doc.linkCal || !doc.due) { if (ev) st.events = st.events.filter(e => e !== ev); return; }
  const total = (() => { const sub = doc.items.reduce((a, it) => a + (+it.qty || 0) * (+it.price || 0), 0); return sub + Math.floor(sub * ((st.settings && st.settings.taxRate) || 10) / 100); })();
  const title = doc.kind === 'invoice' ? `【入金の期限】${doc.to} ${yen(total)}` : `【見積の期限】${doc.to} ${doc.title}`;
  if (!ev) { const by = st.viewer || 'm1', now = Date.now(); ev = { id: uid(), docId: doc.id, start: '', end: '', place: '', alarms: [1440, 0], share: 'staff', src: 'doc', kind: 'deadline', who: (st.members.find(m => m.role === 'owner') || st.members[0]).id, createdBy: by, createdAt: now, updatedBy: by, updatedAt: now, _new: true }; st.events.push(ev); }
  Object.assign(ev, { date: doc.due, title, memo: `${DOCK[doc.kind]} ${doc.no}`, done: doc.status === 'paid' || doc.status === 'won' || doc.status === 'lost' });
}
function nextNo(kind, issued) {
  const p = kind === 'quote' ? 'Q' : 'I', ym = (issued || todayStr()).slice(0, 7);
  const k = p + ym; S.seq[k] = (S.seq[k] || 0) + 1;
  return `${p}-${ym.replace('-', '')}-${z(S.seq[k]).padStart(3, '0')}`;
}
function renderDocs() {
  const v = $('#view'), k = S.ui.docKind;
  const docs = S.docs.filter(d => d.kind === k).sort((a, b) => b.issued.localeCompare(a.issued) || b.no.localeCompare(a.no));
  const stTag = d => { const l = STATUS[d.kind][d.status]; const cls = d.status === 'paid' || d.status === 'won' ? 'green' : d.status === 'draft' ? '' : d.status === 'lost' ? '' : 'amber'; return `<span class="tag ${cls}">${l}</span>`; };
  const late = d => d.kind === 'invoice' && d.status === 'sent' && d.due && d.due < todayStr();
  v.innerHTML = `<h2>書類</h2>
    <div class="seg"><button data-k="invoice" class="${k === 'invoice' ? 'on' : ''}">請求書</button><button data-k="quote" class="${k === 'quote' ? 'on' : ''}">見積書</button></div>
    ${docs.length ? docs.map(d => `<button class="doc" data-doc="${d.id}"><div><div><b>${esc(d.to)}</b> ${esc(d.honor)}</div><div class="muted">${esc(d.title)}</div>
      <div class="muted">${esc(d.no)}・${k === 'invoice' ? '入金の期限' : '有効期限'} ${d.due ? dayLabel(d.due) : '—'} ${late(d) ? '<span class="tag red">期限すぎ</span>' : ''}</div></div>
      <div style="text-align:right"><div class="amt">${yen(calc(d).total)}</div>${stTag(d)}</div></button>`).join('') : `<div class="empty">まだ${DOCK[k]}はありません</div>`}
    <button class="btn fab" id="newDoc">＋ ${DOCK[k]}を作る</button>`;
  $$('.seg button', v).forEach(b => b.onclick = () => { S.ui.docKind = b.dataset.k; save(); renderDocs(); });
  $$('[data-doc]', v).forEach(b => b.onclick = () => openDoc(S.docs.find(d => d.id === b.dataset.doc)));
  $('#newDoc').onclick = () => openDoc(null, k);
}
function openDoc(doc, kind, prefill) {
  const isNew = !doc;
  const t = new Date();
  const d = doc ? JSON.parse(JSON.stringify(doc)) : {
    id: uid(), kind, no: '', to: '', honor: '御中', title: '', issued: todayStr(),
    due: kind === 'invoice' ? ymd(new Date(t.getFullYear(), t.getMonth() + 2, 0)) : ymd(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 14)),
    items: [{ name: '', qty: 1, price: 0 }], note: '', status: 'draft', linkCal: true,
  };
  if (prefill) Object.assign(d, JSON.parse(JSON.stringify(prefill)));
  const itemsHTML = () => d.items.map((it, i) => `<tr data-i="${i}"><td style="width:48%"><input data-f="name" value="${esc(it.name)}" placeholder="品名・内容"></td><td style="width:14%"><input data-f="qty" type="number" inputmode="decimal" value="${esc(it.qty)}"></td><td style="width:26%"><input data-f="price" type="number" inputmode="numeric" value="${esc(it.price)}"></td><td><button class="x" data-rm="${i}" aria-label="行を消す">×</button></td></tr>`).join('');
  const sumHTML = () => { const c = calc(d); return `小計 ${yen(c.sub)}　消費税（${S.settings.taxRate}%）${yen(c.tax)}<br><b>合計 ${yen(c.total)}</b>`; };
  openModal(`<div class="mhead"><h2>${DOCK[d.kind]}${isNew ? 'を作る' : ''}</h2><button class="x" data-close>×</button></div>
    ${d.no ? `<p class="muted">番号 ${esc(d.no)}</p>` : '<p class="muted">番号は保存の時に自動で付きます</p>'}
    <div class="g2"><label class="f"><span>宛先</span><input type="text" id="dTo" value="${esc(d.to)}" placeholder="例：〇〇株式会社"></label>
    <label class="f"><span>敬称</span><select class="in" id="dHonor"><option ${d.honor === '御中' ? 'selected' : ''}>御中</option><option ${d.honor === '様' ? 'selected' : ''}>様</option></select></label></div>
    <label class="f"><span>件名</span><input type="text" id="dTitle" value="${esc(d.title)}" placeholder="例：12月分 配送業務"></label>
    <div class="g2"><label class="f"><span>発行日</span><input type="date" id="dIssued" value="${esc(d.issued)}"></label>
    <label class="f"><span>${d.kind === 'invoice' ? '入金の期限' : '有効期限'}</span><input type="date" id="dDue" value="${esc(d.due)}"></label></div>
    <h3>明細</h3>
    <table class="items"><tr class="muted"><td>品名</td><td>数量</td><td>単価</td><td></td></tr><tbody id="dItems">${itemsHTML()}</tbody></table>
    <button class="btn ghost sm" id="dAddRow" style="margin-top:6px">＋ 行を足す</button>
    <div class="sum" id="dSum">${sumHTML()}</div>
    <label class="f"><span>備考</span><textarea id="dNote" style="min-height:60px">${esc(d.note)}</textarea></label>
    <div class="g2"><label class="f"><span>状態</span><select class="in" id="dStatus">${Object.entries(STATUS[d.kind]).map(([k, l]) => `<option value="${k}" ${d.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="f"><span>カレンダー</span><label class="chips"><label><input type="checkbox" id="dCal" ${d.linkCal ? 'checked' : ''}>期限を予定に入れる</label></label></label></div>
    <div class="actions"><button class="btn" id="dSave">保存する</button><button class="btn ghost" id="dPdf">PDFを作る</button></div>
    <div class="actions">${d.kind === 'quote' && !isNew ? '<button class="btn ghost" id="dToInv">この見積から請求書を作る</button>' : ''}${isNew ? '' : '<button class="btn danger" id="dDel">消す</button>'}</div>
    ${!S.settings.address || !S.settings.regNo ? '<p class="note">発行元の住所・登録番号（T…）・振込先がまだ空です。「共有」タブの下で入れると書類に出ます。</p>' : ''}`);
  const bindItems = () => {
    $$('#dItems tr').forEach(tr => { const it = d.items[+tr.dataset.i]; $$('[data-f]', tr).forEach(inp => inp.oninput = () => { it[inp.dataset.f] = inp.dataset.f === 'name' ? inp.value : +inp.value; $('#dSum').innerHTML = sumHTML(); }); });
    $$('[data-rm]').forEach(b => b.onclick = () => { d.items.splice(+b.dataset.rm, 1); if (!d.items.length) d.items.push({ name: '', qty: 1, price: 0 }); $('#dItems').innerHTML = itemsHTML(); bindItems(); $('#dSum').innerHTML = sumHTML(); });
  };
  bindItems();
  $('#dAddRow').onclick = () => { d.items.push({ name: '', qty: 1, price: 0 }); $('#dItems').innerHTML = itemsHTML(); bindItems(); };
  const read = () => Object.assign(d, { to: $('#dTo').value.trim(), honor: $('#dHonor').value, title: $('#dTitle').value.trim(), issued: $('#dIssued').value || todayStr(), due: $('#dDue').value, note: $('#dNote').value, status: $('#dStatus').value, linkCal: $('#dCal').checked });
  const commit = () => {
    read();
    if (!d.to) { toast('宛先を入れてください'); return false; }
    if (!d.no) d.no = nextNo(d.kind, d.issued);
    d.items = d.items.filter(it => it.name || it.price);
    if (!d.items.length) d.items.push({ name: '', qty: 1, price: 0 });
    const i = S.docs.findIndex(x => x.id === d.id); if (i >= 0) S.docs[i] = d; else S.docs.push(d);
    syncDocEvent(d); const de = S.events.find(x => x.docId === d.id); if (de) { const nw = !!de._new; delete de._new; stamp(de, nw); logAct(nw ? 'doc' : 'edit', de); } save(); return true;
  };
  $('[data-close]').onclick = closeModal;
  $('#dSave').onclick = () => { if (!commit()) return; closeModal(); render(); toast(d.linkCal && d.due ? '保存しました。期限を予定に入れました' : '保存しました'); };
  $('#dPdf').onclick = async () => { if (!commit()) return; render(); await makePDF(d); };
  const del = $('#dDel'); if (del) del.onclick = () => { if (!confirm('この書類を消しますか？（期限の予定も消えます）')) return; S.docs = S.docs.filter(x => x.id !== d.id); S.events = S.events.filter(e => e.docId !== d.id); save(); closeModal(); render(); toast('消しました'); };
  const toInv = $('#dToInv'); if (toInv) toInv.onclick = () => { read(); openDoc(null, 'invoice', { to: d.to, honor: d.honor, title: d.title, items: d.items, note: '' }); };
}

function paperHTML(d) {
  const c = calc(d), s = S.settings;
  const rows = d.items.map(it => `<tr><td>${esc(it.name)}</td><td class="n">${esc(it.qty)}</td><td class="n">${yen(it.price)}</td><td class="n">${yen((+it.qty || 0) * (+it.price || 0))}</td></tr>`).join('');
  const pad = Math.max(0, 8 - d.items.length);
  return `<div class="paper"><h1>${DOCK[d.kind].split('').join('')}</h1>
    <div class="pr"><div><div class="to">${esc(d.to)} ${esc(d.honor)}</div><p style="margin-top:14px">件名：${esc(d.title)}</p>
      <p>${d.kind === 'invoice' ? '下記のとおりご請求申し上げます。' : '下記のとおりお見積り申し上げます。'}</p>
      <div class="total">${d.kind === 'invoice' ? 'ご請求金額' : 'お見積金額'}　${yen(c.total)}（税込）</div></div>
      <div style="text-align:right;font-size:12px"><div>番号：${esc(d.no)}</div><div>発行日：${esc(d.issued.replace(/-/g, '/'))}</div>
      <div style="margin-top:14px;font-size:14px;font-weight:600">${esc(s.company)}</div>${s.address ? `<div>${esc(s.address)}</div>` : ''}${s.tel ? `<div>TEL ${esc(s.tel)}</div>` : ''}${s.regNo ? `<div>登録番号 ${esc(s.regNo)}</div>` : ''}</div></div>
    <table><tr><th>品名</th><th style="width:70px">数量</th><th style="width:120px">単価</th><th style="width:130px">金額</th></tr>${rows}${'<tr><td>&nbsp;</td><td></td><td></td><td></td></tr>'.repeat(pad)}
      <tr><td colspan="3" class="n">小計</td><td class="n">${yen(c.sub)}</td></tr>
      <tr><td colspan="3" class="n">消費税（${s.taxRate}%対象）</td><td class="n">${yen(c.tax)}</td></tr>
      <tr><td colspan="3" class="n"><b>合計</b></td><td class="n"><b>${yen(c.total)}</b></td></tr></table>
    <p style="margin-top:12px">${d.kind === 'invoice' ? 'お支払い期限' : '有効期限'}：${d.due ? esc(d.due.replace(/-/g, '/')) : '—'}</p>
    ${d.kind === 'invoice' && s.bank ? `<div class="box">お振込先：${esc(s.bank)}</div>` : ''}
    ${d.note ? `<div class="box">備考：${esc(d.note)}</div>` : ''}</div>`;
}
async function makePDF(d) {
  toast('PDFを作っています…');
  try {
    await loadScriptOnce('vendor/html2canvas.min.js'); await loadScriptOnce('vendor/jspdf.umd.min.js');
    const stage = $('#pdfStage'); stage.innerHTML = paperHTML(d);
    const canvas = await html2canvas(stage.firstElementChild, { scale: 2, backgroundColor: '#ffffff' });
    const { jsPDF } = window.jspdf; const pdf = new jsPDF('p', 'mm', 'a4');
    const W = 210, H = 297, imgH = canvas.height * W / canvas.width;
    let y = 0;
    while (y < imgH - 0.5) { if (y) pdf.addPage(); pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, -y, W, imgH); y += H; }
    pdf.save(`${DOCK[d.kind]}_${d.no}_${d.to}.pdf`);
    stage.innerHTML = '';
    toast('PDFを作りました');
  } catch (e) { console.error(e); toast('PDFを作れませんでした'); }
}

/* ---------- 共有・設定 ---------- */
function renderShare() {
  const v = $('#view'), owner = role() === 'owner', s = S.settings;
  v.innerHTML = `<h2>共有</h2>
    <p class="muted">予定を見られる人と、見える範囲です。${owner ? '' : '（人の追加と変更は社長だけができます）'}</p>
    <h3>カレンダーの色分け</h3>
    <div class="seg"><button data-cb="person" class="${s.colorBy !== 'share' ? 'on' : ''}">だれの予定か（人ごと）</button><button data-cb="share" class="${s.colorBy === 'share' ? 'on' : ''}">見せる範囲</button></div>
    <h3>共有している人</h3>
    ${S.members.map(m => `<div class="mem"><div style="display:flex;gap:10px;align-items:center"><i class="swatch" style="background:${m.color}"></i><div><b>${esc(m.name)}</b><div class="muted">${ROLES[m.role]}</div>
      ${owner ? `<div class="pal">${PALETTE.map(([c, l]) => `<button data-col="${m.id}" data-c="${c}" style="background:${c}" class="${m.color === c ? 'on' : ''}" aria-label="${l}"></button>`).join('')}</div>` : ''}</div></div>
      ${owner && m.role !== 'owner' ? `<div class="row"><select class="in" data-role="${m.id}" style="width:auto">${Object.entries(ROLES).filter(([k]) => k !== 'owner').map(([k, l]) => `<option value="${k}" ${m.role === k ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="x" data-rmm="${m.id}" aria-label="外す">×</button></div>` : ''}</div>`).join('')}
    ${owner ? `<div class="row" style="margin-top:8px"><input type="text" id="mName" placeholder="名前（例：経理の山田さん）" style="flex:1"><select class="in" id="mRole" style="width:auto"><option value="staff">付き人・社員</option><option value="family">家族・社外</option></select><button class="btn" id="mAdd">足す</button></div>` : ''}
    <table class="role-table"><tr><th></th><th>社長</th><th>付き人・社員</th><th>家族・社外</th></tr>
      <tr><td>「全員に見せる」予定</td><td>見る・直す</td><td>見る・直す</td><td>見るだけ</td></tr>
      <tr><td>「社内だけ」の予定</td><td>見る・直す</td><td>見る・直す</td><td>—</td></tr>
      <tr><td>「社長だけ」の予定</td><td>見る・直す</td><td>—</td><td>—</td></tr>
      <tr><td>取り込み（スクショ）</td><td>○</td><td>○</td><td>—</td></tr>
      <tr><td>見積書・請求書</td><td>○</td><td>○</td><td>—</td></tr></table>
    <div class="note">見本では、いちばん上の「見ている人」を切り替えると、その人の画面を確かめられます。本番では人ごとにログインして、自分の分だけが見えます。</div>
    <h3>お知らせ</h3>
    <p class="muted">アプリを開いている間は、時間になると画面の上に出ます。閉じていても鳴らしたい予定は、予定の画面の「iPhoneのカレンダーにも入れる」を押してください。</p>
    <div class="row"><button class="btn ghost" id="nPerm">このスマホの通知を許可する</button><button class="btn ghost" id="icsAll">これからの予定を全部カレンダーへ</button></div>
    ${owner ? `<h3>書類の発行元</h3>
    <label class="f"><span>会社名</span><input type="text" id="sCompany" value="${esc(s.company)}"></label>
    <label class="f"><span>住所</span><input type="text" id="sAddress" value="${esc(s.address)}"></label>
    <div class="g2"><label class="f"><span>電話</span><input type="tel" id="sTel" value="${esc(s.tel)}"></label>
    <label class="f"><span>登録番号（インボイス）</span><input type="text" id="sReg" value="${esc(s.regNo)}" placeholder="T から始まる13桁"></label></div>
    <label class="f"><span>振込先</span><input type="text" id="sBank" value="${esc(s.bank)}" placeholder="例：〇〇銀行 〇〇支店 普通 1234567 カ）ハルヒ"></label>
    <button class="btn" id="sSave">発行元を保存</button>
    <h3>見本のデータ</h3>
    <div class="row"><button class="btn ghost" id="reseed">見本の予定を入れ直す</button><button class="btn danger" id="wipe">全部消す</button></div>` : ''}`;
  $$('[data-cb]', v).forEach(b => b.onclick = () => { S.settings.colorBy = b.dataset.cb; save(); renderShare(); toast(b.dataset.cb === 'share' ? '見せる範囲で色分けします' : '人ごとに色分けします'); });
  $$('[data-col]', v).forEach(b => b.onclick = () => { memberById(b.dataset.col).color = b.dataset.c; save(); renderShare(); });
  $$('[data-role]', v).forEach(sel => sel.onchange = () => { S.members.find(m => m.id === sel.dataset.role).role = sel.value; save(); toast('変えました'); });
  $$('[data-rmm]', v).forEach(b => b.onclick = () => { if (!confirm('この人を共有から外しますか？')) return; S.members = S.members.filter(m => m.id !== b.dataset.rmm); save(); render(); });
  const add = $('#mAdd'); if (add) add.onclick = () => { const n = $('#mName').value.trim(); if (!n) return toast('名前を入れてください'); S.members.push({ id: uid(), name: n, role: $('#mRole').value, color: PALETTE[S.members.length % PALETTE.length][0] }); save(); render(); toast(`${n} さんを足しました`); };
  $('#nPerm').onclick = async () => {
    if (!('Notification' in window)) return toast('このブラウザは通知に対応していません。ホーム画面に追加すると使えます');
    const r = await Notification.requestPermission(); toast(r === 'granted' ? '通知を許可しました' : '通知は許可されていません');
  };
  $('#icsAll').onclick = () => { const evs = S.events.filter(e => visible(e) && e.date >= todayStr() && !e.done); if (!evs.length) return toast('これからの予定がありません'); downloadICS(evs, 'はるひ予定帳_' + todayStr()); };
  const ss = $('#sSave'); if (ss) ss.onclick = () => { Object.assign(S.settings, { company: $('#sCompany').value.trim(), address: $('#sAddress').value.trim(), tel: $('#sTel').value.trim(), regNo: $('#sReg').value.trim(), bank: $('#sBank').value.trim() }); save(); toast('保存しました'); };
  const rs = $('#reseed'); if (rs) rs.onclick = () => { if (!confirm('今のデータを消して、見本の予定を入れ直しますか？')) return; S = seed(); save(); render(); toast('見本を入れ直しました'); };
  const wp = $('#wipe'); if (wp) wp.onclick = () => { if (!confirm('予定と書類を全部消しますか？（元に戻せません）')) return; S.events = []; S.docs = []; S.fired = {}; save(); render(); toast('全部消しました'); };
}

/* ---------- 起動 ---------- */
S = migrate(load() || seed());
S.ui = S.ui || { tab: 'sched', mode: 'list', month: todayStr().slice(0, 7), sel: todayStr(), docKind: 'invoice' };
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
render();
setTimeout(checkAlarms, 1500);
setInterval(checkAlarms, 20000);
// 検品用
window.__app = { get S() { return S; }, ocrFile, buildICS, paperHTML, calc };
