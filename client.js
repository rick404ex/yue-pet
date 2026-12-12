/* 余额桌宠 · 自动生成，勿手改；源码在 plugin/ui.js + src/ */
window.__ModuleLoader__.load({
  id: '@local/yue-pet',
  factory(require) {
    const React = require('react');
  'use strict';

  /* 复用 HTML 版里已经测试过的核心算法与形象（构建时内联） */
  const Core = (function () {
    const module = { exports: {} };
    /*!
 * 余额桌宠 · 核心逻辑
 * 纯函数，不碰 DOM：余额、流水、早晚高峰、预算节奏、心情。
 * 浏览器里挂到 window.PetCore，Node 里走 module.exports（方便单测）。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PetCore = api;
})(null, function () {
  'use strict';

  const MIN = 60000;
  const DAY = 86400000;
  const STORE_KEY = 'yue-zhuo-chong:v1';

  const CATEGORIES = [
    { id: 'bus', label: '公交', emoji: '🚌', cents: 200 },
    { id: 'metro', label: '地铁', emoji: '🚇', cents: 400 },
    { id: 'breakfast', label: '早餐', emoji: '🥟', cents: 600 },
    { id: 'snack', label: '零食', emoji: '🍪', cents: 500 },
    { id: 'other', label: '其他', emoji: '🧾', cents: 0 }
  ];

  const DEFAULTS = {
    v: 1,
    petName: '小余额',
    budgetCents: 20000,
    lowCents: 2000,
    peaks: { enabled: true, weekdaysOnly: true, morning: [420, 540], evening: [1020, 1140] },
    entries: []
  };

  const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

  /* ---------- 小工具 ---------- */

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const isNum = (n) => typeof n === 'number' && isFinite(n);
  const pad2 = (n) => (n < 10 ? '0' : '') + n;

  function yuan(cents) {
    return (Math.abs(Math.round(cents)) / 100).toFixed(2);
  }

  // ¥12.30 / -¥2.00
  function money(cents) {
    const n = Math.round(cents || 0);
    return (n < 0 ? '-¥' : '¥') + yuan(n);
  }

  // 拆成整数与小数，给大号余额排版用
  function splitMoney(cents) {
    const n = Math.round(cents || 0);
    const abs = Math.abs(n);
    return {
      sign: n < 0 ? '-' : '',
      int: String(Math.floor(abs / 100)),
      dec: '.' + pad2(abs % 100)
    };
  }

  function parseAmount(text) {
    if (text == null) return null;
    const s = String(text).replace(/[¥￥,\s]/g, '').trim();
    if (!/^-?\d+(\.\d{0,2})?$/.test(s)) return null;
    const v = Math.round(parseFloat(s) * 100);
    if (!isNum(v) || v <= 0) return null;
    return v;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function fmtClock(minutes) {
    const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
  }

  function humanMs(ms) {
    if (!isNum(ms) || ms <= 0) return '0 分钟';
    const mins = Math.ceil(ms / MIN);
    if (mins < 1) return '不到 1 分钟';
    if (mins < 60) return mins + ' 分钟';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h < 24) return m ? h + ' 小时 ' + m + ' 分' : h + ' 小时';
    const d = Math.floor(h / 24);
    return d + ' 天 ' + (h % 24) + ' 小时';
  }

  function timeOf(ts) {
    const d = new Date(ts);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function dateOf(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function startOfDay(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function startOfMonth(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    d.setDate(1);
    return d.getTime();
  }

  function startOfWeek(ts) {
    const d = new Date(startOfDay(ts));
    const w = d.getDay(); // 0 周日
    d.setDate(d.getDate() - ((w + 6) % 7));
    return d.getTime();
  }

  function isWeekend(ts) {
    const w = new Date(ts).getDay();
    return w === 0 || w === 6;
  }

  function catOf(id) {
    for (let i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === id) return CATEGORIES[i];
    return CATEGORIES[CATEGORIES.length - 1];
  }

  /* ---------- 高峰 ---------- */

  function normPeaks(p) {
    const raw = p || {};
    const safe = (arr, def) => {
      if (!Array.isArray(arr) || arr.length < 2) return def.slice();
      let a = Math.round(Number(arr[0]));
      let b = Math.round(Number(arr[1]));
      if (!isNum(a) || !isNum(b)) return def.slice();
      a = clamp(a, 0, 1439);
      b = clamp(b, 0, 1440);
      if (b - a < 15) return def.slice();
      return [a, b];
    };
    return {
      enabled: raw.enabled !== false,
      weekdaysOnly: raw.weekdaysOnly !== false,
      morning: safe(raw.morning, [420, 540]),
      evening: safe(raw.evening, [1020, 1140])
    };
  }

  // 某一时刻落在哪个高峰里
  function peakOf(ts, peaksRaw) {
    const p = normPeaks(peaksRaw);
    if (!p.enabled) return null;
    if (p.weekdaysOnly && isWeekend(ts)) return null;
    const d = new Date(ts);
    const mod = d.getHours() * 60 + d.getMinutes();
    if (mod >= p.morning[0] && mod < p.morning[1]) return 'morning';
    if (mod >= p.evening[0] && mod < p.evening[1]) return 'evening';
    return null;
  }

  /**
   * 当前状态 + 下一段高峰倒计时。
   * 返回 { enabled, peaks, active:'morning'|'evening'|null, remainingMs, next:{key,name,startMs,inMs,window} }
   */
  function peakInfo(now, peaksRaw) {
    const peaks = normPeaks(peaksRaw);
    const out = { enabled: peaks.enabled, peaks, active: null, remainingMs: 0, next: null };
    if (!peaks.enabled) return out;

    const names = { morning: '早高峰', evening: '晚高峰' };
    const list = [['morning', peaks.morning], ['evening', peaks.evening]];
    const d = new Date(now);
    const mod = d.getHours() * 60 + d.getMinutes();
    const weekendBlocked = peaks.weekdaysOnly && isWeekend(now);

    if (!weekendBlocked) {
      for (let i = 0; i < list.length; i++) {
        const key = list[i][0];
        const win = list[i][1];
        if (mod >= win[0] && mod < win[1]) {
          out.active = key;
          out.name = names[key];
          out.remainingMs = startOfDay(now) + win[1] * MIN - now;
          out.window = { start: win[0], end: win[1] };
          return out;
        }
      }
    }

    const base = startOfDay(now);
    for (let off = 0; off <= 8; off++) {
      const dayStart = base + off * DAY;
      if (peaks.weekdaysOnly && isWeekend(dayStart)) continue;
      for (let i = 0; i < list.length; i++) {
        const key = list[i][0];
        const win = list[i][1];
        const startMs = dayStart + win[0] * MIN;
        if (startMs <= now) continue;
        out.next = {
          key, name: names[key], startMs,
          inMs: startMs - now,
          window: { start: win[0], end: win[1] },
          dayOffset: off
        };
        return out;
      }
    }
    return out;
  }

  // 给界面用的一句话：标题 + 副标题
  function peakSummary(info) {
    if (!info) return { title: '', sub: '' };
    if (!info.enabled) return { title: '高峰提醒已关闭', sub: '在设置里可以打开' };
    if (info.active) {
      const end = info.window ? fmtClock(info.window.end) : '';
      return {
        title: info.name + '进行中',
        sub: end + ' 结束 · 还有 ' + humanMs(info.remainingMs)
      };
    }
    if (info.next) {
      const n = info.next;
      const when = n.dayOffset === 0 ? '今天' : n.dayOffset === 1 ? '明天' : (n.dayOffset + ' 天后');
      return {
        title: n.name + ' ' + fmtClock(n.window.start) + ' 开始',
        sub: (n.dayOffset === 0 ? '' : when + ' · ') + '还有 ' + humanMs(n.inMs)
      };
    }
    return { title: '暂时没有高峰', sub: '' };
  }

  /* ---------- 金额统计 ---------- */

  function isEntry(e) {
    return !!e && isNum(e.ts) && isNum(e.cents) && (e.kind === 'spend' || e.kind === 'topup' || e.kind === 'adjust');
  }

  function cleanEntry(e) {
    const kind = e.kind;
    let cents = Math.round(Number(e.cents));
    if (kind === 'spend' || kind === 'topup') {
      cents = Math.abs(cents);
      if (cents <= 0) return null;
    } else if (cents === 0) {
      return null;
    }
    return {
      id: String(e.id || ('e' + Math.round(e.ts).toString(36) + Math.random().toString(36).slice(2, 6))),
      ts: Math.round(Number(e.ts)),
      kind,
      cents,
      cat: e.cat ? String(e.cat) : (kind === 'spend' ? 'other' : ''),
      note: e.note ? String(e.note).slice(0, 40) : ''
    };
  }

  function entryDelta(e) {
    if (e.kind === 'topup') return e.cents;
    if (e.kind === 'spend') return -e.cents;
    return e.cents; // adjust 带符号
  }

  function balanceOf(entries) {
    let sum = 0;
    for (let i = 0; i < (entries || []).length; i++) sum += entryDelta(entries[i]);
    return sum;
  }

  function spentBetween(entries, from, to) {
    let sum = 0;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.kind === 'spend' && e.ts >= from && e.ts < to) sum += e.cents;
    }
    return sum;
  }

  function spentToday(entries, now) {
    return spentBetween(entries, startOfDay(now), startOfDay(now) + DAY);
  }

  function spentMonth(entries, now) {
    const from = startOfMonth(now);
    return spentBetween(entries, from, from + 32 * DAY);
  }

  function lastSpend(entries) {
    let best = null;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.kind === 'spend' && (!best || e.ts > best.ts)) best = e;
    }
    return best;
  }

  function rowsWithBalance(entries) {
    const sorted = entries.slice().sort((a, b) => a.ts - b.ts);
    let run = 0;
    const out = [];
    for (let i = 0; i < sorted.length; i++) {
      run += entryDelta(sorted[i]);
      out.push({ entry: sorted[i], after: run });
    }
    return out.reverse(); // 最新在前
  }

  function dayBuckets(entries, now, n) {
    const count = n || 7;
    const base = startOfDay(now);
    const out = [];
    for (let i = count - 1; i >= 0; i--) {
      const from = base - i * DAY;
      out.push({
        from,
        label: WEEK[new Date(from).getDay()],
        date: new Date(from).getDate(),
        cents: spentBetween(entries, from, from + DAY)
      });
    }
    return out;
  }

  function hourBuckets(entries, now, n) {
    const days = n || 7;
    const from = startOfDay(now) - (days - 1) * DAY;
    const out = new Array(24).fill(0);
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.kind !== 'spend' || e.ts < from || e.ts > now) continue;
      out[new Date(e.ts).getHours()] += e.cents;
    }
    return out;
  }

  // 某段时间里、高峰时段到底花了多少
  function peakSpendSince(entries, from, until, peaksRaw) {
    const p = normPeaks(peaksRaw);
    const out = { morning: 0, evening: 0, total: 0 };
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.kind !== 'spend' || e.ts < from || e.ts > until) continue;
      const which = peakOf(e.ts, p);
      if (!which) continue;
      out[which] += e.cents;
      out.total += e.cents;
    }
    return out;
  }

  // 本周高峰时段花了多少
  function peakSpend(entries, now, peaksRaw) {
    const from = startOfWeek(now);
    const p = normPeaks(peaksRaw);
    const out = { morning: 0, evening: 0, total: 0 };
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.kind !== 'spend' || e.ts < from) continue;
      const which = peakOf(e.ts, p);
      if (!which) continue;
      out[which] += e.cents;
      out.total += e.cents;
    }
    return out;
  }

  function avgDaily(entries, now, days) {
    const n = days || 7;
    const from = startOfDay(now) - (n - 1) * DAY;
    const spent = spentBetween(entries, from, now + 1);
    return Math.round(spent / n);
  }

  function pace(state, now) {
    const entries = state.entries || [];
    const spent = spentMonth(entries, now);
    const budget = Math.max(0, Math.round(state.budgetCents || 0));
    const d = new Date(now);
    const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const leftDays = daysInMonth - d.getDate() + 1;
    const remaining = budget - spent;
    return {
      spent,
      budget,
      remaining,
      leftDays,
      ratio: budget > 0 ? clamp(spent / budget, 0, 1) : 0,
      over: budget > 0 && spent > budget,
      dailyAllow: leftDays > 0 ? Math.max(0, Math.round(remaining / leftDays)) : 0
    };
  }

  function statusOf(state, now) {
    const bal = balanceOf(state.entries || []);
    const low = Math.max(0, Math.round(state.lowCents || 0));
    if (bal <= low / 2) return 'danger';
    if (bal <= low) return 'low';
    return 'ok';
  }

  function moodFor(state, now, transient) {
    if (transient === 'happy') return 'happy';
    const h = new Date(now).getHours();
    if (h >= 23 || h < 6) return 'sleep';
    const which = peakOf(now, state.peaks);
    if (which === 'morning') return 'rush';
    if (which === 'evening') return 'tired';
    if (statusOf(state, now) !== 'ok') return 'worried';
    return 'idle';
  }

  /* ---------- 状态读写 ---------- */

  function defaultState() {
    return {
      v: 1,
      petName: DEFAULTS.petName,
      budgetCents: DEFAULTS.budgetCents,
      lowCents: DEFAULTS.lowCents,
      peaks: normPeaks(DEFAULTS.peaks),
      entries: []
    };
  }

  function ensureState(raw) {
    const out = defaultState();
    if (!raw || typeof raw !== 'object') return out;
    if (typeof raw.petName === 'string' && raw.petName.trim()) out.petName = raw.petName.trim().slice(0, 12);
    if (isNum(raw.budgetCents)) out.budgetCents = clamp(Math.round(raw.budgetCents), 0, 99999999);
    if (isNum(raw.lowCents)) out.lowCents = clamp(Math.round(raw.lowCents), 0, 9999999);
    out.peaks = normPeaks(raw.peaks);

    const list = Array.isArray(raw.entries) ? raw.entries : [];
    const seen = {};
    for (let i = 0; i < list.length; i++) {
      const e = isEntry(list[i]) ? cleanEntry(list[i]) : null;
      if (!e || seen[e.id]) continue;
      seen[e.id] = 1;
      out.entries.push(e);
    }
    out.entries.sort((a, b) => a.ts - b.ts);
    return out;
  }

  function newEntry(kind, cents, cat, note, ts) {
    const now = isNum(ts) ? ts : Date.now();
    return cleanEntry({
      id: 'e' + now.toString(36) + Math.random().toString(36).slice(2, 7),
      ts: now,
      kind,
      cents,
      cat,
      note
    });
  }

  function appendEntry(state, entry) {
    const next = ensureState(state);
    const e = cleanEntry(entry);
    if (!e) return next;
    next.entries.push(e);
    next.entries.sort((a, b) => a.ts - b.ts);
    return next;
  }

  function removeEntry(state, id) {
    const next = ensureState(state);
    let removed = null;
    next.entries = next.entries.filter((e) => {
      if (e.id === id) { removed = e; return false; }
      return true;
    });
    return { state: next, removed };
  }

  function patch(state, partial) {
    return ensureState(Object.assign({}, state, partial));
  }

  /* ---------- 存取 ---------- */

  function loadState(storage) {
    try {
      const raw = storage && storage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      return ensureState(JSON.parse(raw));
    } catch (err) {
      return defaultState();
    }
  }

  function saveState(storage, state, extra) {
    try {
      const payload = Object.assign({}, state, extra || {});
      storage.setItem(STORE_KEY, JSON.stringify(payload));
      return true;
    } catch (err) {
      return false;
    }
  }

  return {
    STORE_KEY, DEFAULTS, CATEGORIES, WEEK, DAY, MIN,
    clamp, yuan, money, splitMoney, parseAmount, esc,
    fmtClock, humanMs, timeOf, dateOf,
    startOfDay, startOfMonth, startOfWeek, isWeekend, catOf,
    normPeaks, peakOf, peakInfo, peakSummary,
    balanceOf, entryDelta, spentBetween, spentToday, spentMonth, lastSpend,
    rowsWithBalance, dayBuckets, hourBuckets, peakSpend, peakSpendSince, avgDaily, pace, statusOf, moodFor,
    defaultState, ensureState, newEntry, appendEntry, removeEntry, patch,
    loadState, saveState
  };
});

    return module.exports;
  })();

  const Art = (function () {
    const module = { exports: {} };
    /*!
 * 余额桌宠 · 形象
 * petSvg({ mood, halo }) → 一段独立的 SVG 字符串（无外部依赖，可离线渲染）。
 * mood: idle | rush | tired | worried | sleep | happy
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PetArt = api;
})(null, function () {
  'use strict';

  const INK = '#3A2C20';
  const FUR_A = '#FFFAF0';
  const FUR_B = '#FFE5C2';
  const BODY_A = '#FFEBD2';
  const BODY_B = '#FFD6A8';
  const PINK = '#FFB3C2';
  const CHEEK = '#FFA8B8';

  const HALOS = {
    ok: '#9EE6C6',
    low: '#FFC56E',
    danger: '#FF9C87'
  };

  function defs(halo) {
    return `
  <defs>
    <linearGradient id="yzcFur" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${FUR_A}"/>
      <stop offset="1" stop-color="${FUR_B}"/>
    </linearGradient>
    <linearGradient id="yzcBody" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${BODY_A}"/>
      <stop offset="1" stop-color="${BODY_B}"/>
    </linearGradient>
    <linearGradient id="yzcCard" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#8AE6CB"/>
      <stop offset="1" stop-color="#46BFA3"/>
    </linearGradient>
    <radialGradient id="yzcHalo" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0.42" stop-color="${halo}" stop-opacity="0.40"/>
      <stop offset="0.78" stop-color="${halo}" stop-opacity="0.12"/>
      <stop offset="1" stop-color="${halo}" stop-opacity="0"/>
    </radialGradient>
  </defs>`;
  }

  function eyesOpen() {
    return `
      <g class="eyes">
        <g class="eye">
          <circle cx="102" cy="101" r="7" fill="${INK}"/>
          <circle cx="104.6" cy="98.4" r="2.5" fill="#FFFFFF"/>
          <circle cx="99.6" cy="104" r="1.2" fill="#FFFFFF" opacity="0.7"/>
        </g>
        <g class="eye">
          <circle cx="138" cy="101" r="7" fill="${INK}"/>
          <circle cx="140.6" cy="98.4" r="2.5" fill="#FFFFFF"/>
          <circle cx="135.6" cy="104" r="1.2" fill="#FFFFFF" opacity="0.7"/>
        </g>
      </g>`;
  }

  function eyesHappy() {
    return `
      <g fill="none" stroke="${INK}" stroke-width="4.4" stroke-linecap="round">
        <path d="M95 103 Q102 94 109 103"/>
        <path d="M131 103 Q138 94 145 103"/>
      </g>`;
  }

  function eyesSleep() {
    return `
      <g fill="none" stroke="${INK}" stroke-width="4.4" stroke-linecap="round">
        <path d="M95 100 Q102 108 109 100"/>
        <path d="M131 100 Q138 108 145 100"/>
      </g>`;
  }

  function eyesTired() {
    return `
      <g class="eyes">
        <g class="eye">
          <circle cx="102" cy="102" r="7" fill="${INK}"/>
          <circle cx="104.6" cy="99.6" r="2.2" fill="#FFFFFF"/>
          <path d="M92 96 h20 a3 3 0 0 1 0 8 h-20 a4 4 0 0 1 0 -8 Z" fill="#FFF3E1" opacity="0.97"/>
        </g>
        <g class="eye">
          <circle cx="138" cy="102" r="7" fill="${INK}"/>
          <circle cx="140.6" cy="99.6" r="2.2" fill="#FFFFFF"/>
          <path d="M128 96 h20 a3 3 0 0 1 0 8 h-20 a4 4 0 0 1 0 -8 Z" fill="#FFF3E1" opacity="0.97"/>
        </g>
      </g>`;
  }

  function eyesWorried() {
    return `
      <g class="eyes">
        <ellipse cx="102" cy="101" rx="7" ry="6" fill="${INK}"/>
        <ellipse cx="138" cy="101" rx="7" ry="6" fill="${INK}"/>
        <circle cx="104.4" cy="99" r="2.2" fill="#FFFFFF"/>
        <circle cx="140.4" cy="99" r="2.2" fill="#FFFFFF"/>
      </g>
      <g stroke="${INK}" stroke-width="3.6" stroke-linecap="round" opacity="0.85">
        <path d="M94 90 L110 85"/>
        <path d="M146 90 L130 85"/>
      </g>`;
  }

  function mouth(kind) {
    if (kind === 'smile') {
      return `<path d="M110 116 Q120 128 130 116 Q120 122 110 116 Z" fill="${INK}"/>`;
    }
    if (kind === 'o') {
      return `<ellipse cx="120" cy="119" rx="4" ry="4.6" fill="${INK}"/>`;
    }
    if (kind === 'flat') {
      return `<path d="M112 118 h16" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
    }
    return `<path d="M112 116 Q116 121 120 116 Q124 121 128 116" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  }

  function zzz() {
    return `
      <g fill="#B49C84" font-family="ui-rounded, 'HarmonyOS Sans SC', sans-serif" font-weight="700" class="zzz">
        <text x="196" y="62" font-size="22">z</text>
        <text x="212" y="44" font-size="15">z</text>
      </g>`;
  }

  function sparkles() {
    return `
      <g fill="#FFC46B">
        <path class="spark spark-a" d="M198 74 l2.4 5.6 5.6 2.4 -5.6 2.4 -2.4 5.6 -2.4 -5.6 -5.6 -2.4 5.6 -2.4 Z"/>
        <path class="spark spark-b" d="M46 128 l1.8 4.2 4.2 1.8 -4.2 1.8 -1.8 4.2 -1.8 -4.2 -4.2 -1.8 4.2 -1.8 Z"/>
      </g>
      <g class="speed" stroke="#FFB86B" stroke-width="4" stroke-linecap="round" opacity="0.85">
        <path d="M14 96 h22"/>
        <path d="M8 110 h14"/>
        <path d="M16 124 h20"/>
      </g>`;
  }

  function hearts() {
    return `
      <g class="hearts" fill="#FF8FA3">
        <path class="heart heart-a" transform="translate(186 44) scale(1.15)" d="M0 4 C0 1 4 0 5 3 C6 0 10 1 10 4 C10 7 5 10 5 10 C5 10 0 7 0 4 Z"/>
        <path class="heart heart-b" transform="translate(38 82) scale(0.9)" d="M0 4 C0 1 4 0 5 3 C6 0 10 1 10 4 C10 7 5 10 5 10 C5 10 0 7 0 4 Z"/>
      </g>`;
  }

  function sweat() {
    return `
      <path class="sweat" d="M166 66 C162 74 160 79 166 84 C172 79 170 74 166 66 Z"
            fill="#9FD9F5" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`;
  }

  function petSvg(opts) {
    const o = opts || {};
    const mood = o.mood || 'idle';
    const halo = HALOS[o.status] || HALOS.ok;

    const eyeMap = {
      idle: eyesOpen,
      rush: eyesOpen,
      tired: eyesTired,
      worried: eyesWorried,
      sleep: eyesSleep,
      happy: eyesHappy
    };
    const mouthMap = {
      idle: 'smile', rush: 'smile', tired: 'flat', worried: 'o', sleep: 'sleepy', happy: 'smile'
    };
    const accessory =
      mood === 'rush' ? sparkles() :
      mood === 'happy' ? hearts() :
      mood === 'sleep' ? zzz() :
      mood === 'worried' ? sweat() : '';

    return `
<svg class="pet-svg" viewBox="0 0 240 212" role="img" aria-label="余额桌宠小余额">
  ${defs(halo)}
  <g class="bob">
    <circle class="halo" cx="120" cy="116" r="92" fill="url(#yzcHalo)"/>
    <ellipse cx="120" cy="198" rx="54" ry="9" fill="${INK}" opacity="0.10"/>

    <g stroke="${INK}" stroke-width="5" stroke-linejoin="round" fill="url(#yzcFur)">
      <path d="M74 70 L64 24 L104 52 Z"/>
      <path d="M166 70 L176 24 L136 52 Z"/>
    </g>
    <g fill="${PINK}" opacity="0.92">
      <path d="M80 62 L74 33 L98 51 Z"/>
      <path d="M160 62 L166 33 L142 51 Z"/>
    </g>

    <rect x="76" y="132" width="88" height="64" rx="32" fill="url(#yzcBody)" stroke="${INK}" stroke-width="5"/>

    <ellipse cx="120" cy="100" rx="60" ry="52" fill="url(#yzcFur)" stroke="${INK}" stroke-width="5"/>

    <ellipse cx="76" cy="114" rx="10" ry="6" fill="${CHEEK}" opacity="0.6"/>
    <ellipse cx="164" cy="114" rx="10" ry="6" fill="${CHEEK}" opacity="0.6"/>

    <g stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity="0.28">
      <path d="M72 104 L54 100"/>
      <path d="M72 111 L54 113"/>
      <path d="M168 104 L186 100"/>
      <path d="M168 111 L186 113"/>
    </g>

    ${eyeMap[mood]()}

    <path d="M115 106 Q120 104 125 106 Q122 110 120 111 Q118 110 115 106 Z" fill="#E58A78"/>
    ${mouth(mouthMap[mood])}

    <g transform="rotate(-9 120 174)">
      <rect x="94" y="156" width="52" height="36" rx="7" fill="url(#yzcCard)" stroke="${INK}" stroke-width="4"/>
    </g>
    <g transform="rotate(-9 120 174)" opacity="0.85">
      <rect x="100" y="163" width="40" height="5" rx="2.5" fill="#FFFFFF" opacity="0.7"/>
      <rect x="101" y="173" width="12" height="9" rx="2" fill="#FFD66E" stroke="${INK}" stroke-width="2"/>
      <rect x="119" y="181" width="20" height="3.4" rx="1.7" fill="#FFFFFF" opacity="0.65"/>
    </g>
    <g stroke="${INK}" stroke-width="4" fill="#FFF6E8">
      <ellipse cx="102" cy="188" rx="13" ry="9.5"/>
      <ellipse cx="138" cy="188" rx="13" ry="9.5"/>
    </g>

    ${accessory}
  </g>
</svg>`;
  }

  return { petSvg, HALOS };
});

    return module.exports;
  })();

  const CSS = "/* 余额桌宠 · DSHM 浮层样式（宿主主题变量 + 自有前缀 yp-） */\n\n.yp-root {\n  position: fixed;\n  z-index: 40;\n  display: flex;\n  flex-direction: column;\n  align-items: flex-end;\n  gap: 8px;\n  pointer-events: none;\n  font-family: inherit;\n  font-size: 13px;\n  line-height: 1.45;\n  color: var(--dsw-alias-label-primary, #1c1c1e);\n  -webkit-tap-highlight-color: transparent;\n}\n\n.yp-root *,\n.yp-root *::before,\n.yp-root *::after { box-sizing: border-box; }\n\n.yp-card {\n  pointer-events: auto;\n  width: min(296px, calc(100vw - 16px));\n  max-height: min(64vh, 470px);\n  overflow-y: auto;\n  overscroll-behavior: contain;\n  padding: 12px;\n  border-radius: 16px;\n  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .1));\n  background: var(--dsw-alias-bg-overlay, #ffffff);\n  box-shadow: 0 20px 48px -20px rgba(0, 0, 0, .42), 0 2px 8px -4px rgba(0, 0, 0, .18);\n  animation: yp-in .16s ease-out;\n}\n\n.yp-card::-webkit-scrollbar { width: 5px; }\n.yp-card::-webkit-scrollbar-thumb { background: var(--dsw-alias-border-l2, rgba(0, 0, 0, .2)); border-radius: 99px; }\n\n.yp-head {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  margin: -2px 0 8px;\n  cursor: grab;\n  touch-action: none;\n}\n\n.yp-head:active { cursor: grabbing; }\n\n.yp-dot {\n  width: 7px;\n  height: 7px;\n  border-radius: 50%;\n  background: var(--dsw-alias-state-success-primary, #2e9e6b);\n  flex: none;\n}\n\n.yp-dot[data-status=\"low\"] { background: var(--dsw-alias-state-warn-primary, #d9822b); }\n.yp-dot[data-status=\"danger\"] {\n  background: var(--dsw-alias-state-error-primary, #d64545);\n  animation: yp-pulse 1.6s infinite;\n}\n\n.yp-title {\n  flex: 1;\n  min-width: 0;\n  font-size: 12px;\n  font-weight: 700;\n  letter-spacing: .04em;\n  color: var(--dsw-alias-label-primary, #1c1c1e);\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.yp-headbtns { display: flex; gap: 2px; }\n\n.yp-icon {\n  width: 26px;\n  height: 26px;\n  display: grid;\n  place-items: center;\n  padding: 0;\n  border: 0;\n  border-radius: 8px;\n  background: transparent;\n  color: var(--dsw-alias-label-secondary, #666);\n  font-size: 14px;\n  line-height: 1;\n  cursor: pointer;\n}\n\n.yp-icon:hover { background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, .06)); }\n.yp-icon:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4d6bfe); outline-offset: 1px; }\n\n.yp-bal {\n  display: flex;\n  align-items: baseline;\n  gap: 1px;\n  font-variant-numeric: tabular-nums;\n  letter-spacing: -.02em;\n}\n\n.yp-cur { font-size: 15px; font-weight: 600; color: var(--dsw-alias-label-secondary, #666); }\n.yp-int { font-size: 30px; font-weight: 800; }\n.yp-dec { font-size: 16px; font-weight: 700; color: var(--dsw-alias-label-secondary, #666); }\n\n.yp-bal[data-status=\"low\"] .yp-int,\n.yp-bal[data-status=\"low\"] .yp-dec { color: var(--dsw-alias-state-warn-primary, #d9822b); }\n\n.yp-bal[data-status=\"danger\"] .yp-int,\n.yp-bal[data-status=\"danger\"] .yp-dec { color: var(--dsw-alias-state-error-primary, #d64545); }\n\n.yp-meta {\n  display: flex;\n  justify-content: space-between;\n  gap: 8px;\n  margin-top: 2px;\n  font-size: 10.5px;\n  color: var(--dsw-alias-label-secondary, #666);\n  font-variant-numeric: tabular-nums;\n}\n\n.yp-bar {\n  height: 6px;\n  margin: 7px 0 0;\n  border-radius: 99px;\n  background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, .08));\n  overflow: hidden;\n}\n\n.yp-bar i {\n  display: block;\n  height: 100%;\n  border-radius: 99px;\n  background: linear-gradient(90deg, #ffc083, #ff8a4c);\n  transition: width .45s cubic-bezier(.2, .85, .2, 1);\n}\n\n.yp-bar i[data-over=\"1\"] { background: linear-gradient(90deg, #ff9c8c, #df5449); }\n\n.yp-peak {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  margin-top: 10px;\n  padding: 7px 9px;\n  border-radius: 11px;\n  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .1));\n  background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, .04));\n}\n\n.yp-peak[data-active=\"1\"] {\n  border-color: var(--dsw-alias-state-warn-primary, #d9822b);\n  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d9822b) 12%, transparent);\n}\n\n.yp-peak-ico { font-size: 15px; line-height: 1; }\n.yp-peak-txt { flex: 1; min-width: 0; }\n\n.yp-peak-txt b {\n  display: block;\n  font-size: 11.5px;\n  font-weight: 700;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.yp-peak-txt small {\n  display: block;\n  margin-top: 1px;\n  font-size: 9.5px;\n  color: var(--dsw-alias-label-secondary, #666);\n  font-variant-numeric: tabular-nums;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.yp-peak-spend {\n  text-align: right;\n  font-size: 9px;\n  color: var(--dsw-alias-label-secondary, #666);\n  white-space: nowrap;\n}\n\n.yp-peak-spend b {\n  display: block;\n  font-size: 11.5px;\n  color: var(--dsw-alias-label-primary, #1c1c1e);\n  font-variant-numeric: tabular-nums;\n}\n\n.yp-chips {\n  display: grid;\n  grid-template-columns: repeat(4, 1fr);\n  gap: 5px;\n  margin-top: 9px;\n}\n\n.yp-chip {\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 1px;\n  padding: 6px 2px 5px;\n  border-radius: 10px;\n  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .1));\n  background: transparent;\n  color: var(--dsw-alias-label-primary, #1c1c1e);\n  font-size: 10.5px;\n  line-height: 1.2;\n  cursor: pointer;\n  transition: background .15s, transform .1s;\n}\n\n.yp-chip:hover { background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, .05)); }\n.yp-chip:active { transform: scale(.95); }\n.yp-chip:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4d6bfe); outline-offset: 1px; }\n\n.yp-chip .yp-ico { font-size: 14px; }\n.yp-chip .yp-amt { font-size: 9px; color: var(--dsw-alias-label-secondary, #666); font-variant-numeric: tabular-nums; }\n\n.yp-list { margin-top: 8px; }\n\n.yp-row {\n  display: grid;\n  grid-template-columns: 1fr auto auto 18px;\n  gap: 7px;\n  align-items: center;\n  padding: 5px 3px;\n  border-radius: 8px;\n}\n\n.yp-row:hover { background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, .04)); }\n\n.yp-row .yp-what {\n  min-width: 0;\n  font-size: 11.5px;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.yp-row .yp-what small { color: var(--dsw-alias-label-secondary, #666); font-size: 9.5px; margin-left: 4px; }\n\n.yp-row .yp-time { font-size: 9.5px; color: var(--dsw-alias-label-secondary, #666); font-variant-numeric: tabular-nums; }\n\n.yp-row .yp-money {\n  font-size: 11.5px;\n  font-weight: 700;\n  font-variant-numeric: tabular-nums;\n  text-align: right;\n}\n\n.yp-row .yp-money small {\n  display: block;\n  font-size: 9px;\n  font-weight: 400;\n  color: var(--dsw-alias-label-secondary, #666);\n}\n\n.yp-row .yp-money[data-in=\"1\"] { color: var(--dsw-alias-state-success-primary, #2e9e6b); }\n\n.yp-del {\n  width: 18px;\n  height: 18px;\n  padding: 0;\n  border: 0;\n  border-radius: 5px;\n  background: transparent;\n  color: var(--dsw-alias-label-secondary, #666);\n  font-size: 10px;\n  line-height: 1;\n  opacity: .35;\n  cursor: pointer;\n}\n\n.yp-del:hover { opacity: 1; background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, .06)); }\n\n.yp-empty {\n  padding: 14px 6px;\n  text-align: center;\n  font-size: 10.5px;\n  color: var(--dsw-alias-label-secondary, #666);\n}\n\n.yp-week {\n  display: flex;\n  align-items: flex-end;\n  gap: 3px;\n  height: 24px;\n  margin-top: 8px;\n  padding-top: 6px;\n  border-top: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .08));\n}\n\n.yp-week i {\n  flex: 1;\n  min-height: 2px;\n  border-radius: 2px;\n  background: var(--dsw-alias-border-l2, rgba(0, 0, 0, .18));\n}\n\n.yp-week i[data-today=\"1\"] { background: var(--dsw-alias-brand-primary, #4d6bfe); }\n\n.yp-form {\n  margin-top: 8px;\n  padding: 8px;\n  border-radius: 10px;\n  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .1));\n  background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, .04));\n}\n\n.yp-form .yp-formrow { display: flex; align-items: center; gap: 6px; }\n\n.yp-form input {\n  flex: 1;\n  min-width: 0;\n  padding: 5px 8px;\n  border-radius: 7px;\n  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .12));\n  background: var(--dsw-alias-bg-overlay, #fff);\n  color: inherit;\n  font: inherit;\n  font-size: 12px;\n}\n\n.yp-form input:focus { outline: none; border-color: var(--dsw-alias-brand-primary, #4d6bfe); }\n\n.yp-btn {\n  padding: 5px 9px;\n  border-radius: 7px;\n  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .12));\n  background: transparent;\n  color: inherit;\n  font: inherit;\n  font-size: 10.5px;\n  white-space: nowrap;\n  cursor: pointer;\n}\n\n.yp-btn:hover { background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, .06)); }\n.yp-btn.yp-primary {\n  border-color: transparent;\n  background: var(--dsw-alias-brand-primary, #4d6bfe);\n  color: #fff;\n  font-weight: 600;\n}\n\n.yp-btn.yp-danger { color: var(--dsw-alias-state-error-primary, #d64545); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #d64545) 40%, transparent); }\n\n.yp-note {\n  margin: 8px 0 0;\n  font-size: 9.5px;\n  line-height: 1.6;\n  color: var(--dsw-alias-label-secondary, #666);\n}\n\n.yp-field {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  margin-top: 7px;\n}\n\n.yp-field > label {\n  flex: none;\n  width: 66px;\n  font-size: 10.5px;\n  color: var(--dsw-alias-label-secondary, #666);\n}\n\n.yp-field input {\n  flex: 1;\n  min-width: 0;\n  padding: 5px 7px;\n  border-radius: 7px;\n  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .12));\n  background: transparent;\n  color: inherit;\n  font: inherit;\n  font-size: 11.5px;\n}\n\n.yp-field input:focus { outline: none; border-color: var(--dsw-alias-brand-primary, #4d6bfe); }\n.yp-field input[type=\"time\"] { flex: none; width: 78px; }\n.yp-field .yp-dash { font-size: 10px; color: var(--dsw-alias-label-secondary, #666); }\n\n.yp-switch {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  margin-top: 7px;\n  font-size: 11px;\n}\n\n.yp-switch button {\n  position: relative;\n  width: 34px;\n  height: 20px;\n  flex: none;\n  padding: 0;\n  border: 0;\n  border-radius: 99px;\n  background: var(--dsw-alias-border-l2, rgba(0, 0, 0, .22));\n  cursor: pointer;\n  transition: background .18s;\n}\n\n.yp-switch button::after {\n  content: \"\";\n  position: absolute;\n  top: 2px;\n  left: 2px;\n  width: 16px;\n  height: 16px;\n  border-radius: 50%;\n  background: #fff;\n  box-shadow: 0 1px 3px rgba(0, 0, 0, .3);\n  transition: transform .18s;\n}\n\n.yp-switch button[aria-checked=\"true\"] { background: var(--dsw-alias-state-success-primary, #2e9e6b); }\n.yp-switch button[aria-checked=\"true\"]::after { transform: translateX(14px); }\n.yp-switch button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4d6bfe); outline-offset: 2px; }\n\n.yp-actions { display: flex; gap: 6px; margin-top: 12px; }\n.yp-actions .yp-btn { flex: 1; text-align: center; }\n\n.yp-toast {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  margin-top: 8px;\n  padding: 6px 8px;\n  border-radius: 9px;\n  background: var(--dsw-alias-bg-layer-2, rgba(0, 0, 0, .06));\n  font-size: 10px;\n  color: var(--dsw-alias-label-primary, #1c1c1e);\n  animation: yp-in .16s ease-out;\n}\n\n.yp-toast span { flex: 1; min-width: 0; }\n\n.yp-toast button {\n  padding: 0;\n  border: 0;\n  background: transparent;\n  color: var(--dsw-alias-brand-primary, #4d6bfe);\n  font: inherit;\n  font-weight: 700;\n  cursor: pointer;\n}\n\n.yp-dock { pointer-events: auto; }\n\n.yp-petbtn {\n  position: relative;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 3px;\n  padding: 0;\n  border: 0;\n  background: transparent;\n  cursor: grab;\n  touch-action: none;\n  -webkit-user-select: none;\n  user-select: none;\n}\n\n.yp-petbtn:active { cursor: grabbing; }\n.yp-petbtn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4d6bfe); outline-offset: 4px; border-radius: 12px; }\n\n.yp-pet {\n  position: relative;\n  width: 68px;\n  height: 68px;\n  filter: drop-shadow(0 8px 12px rgba(0, 0, 0, .22));\n  transition: transform .18s ease;\n}\n\n.yp-petbtn:hover .yp-pet { transform: translateY(-2px); }\n\n.yp-pet svg { display: block; width: 100%; height: 100%; overflow: visible; }\n\n.yp-pet svg .bob { animation: yp-bob 3.6s ease-in-out infinite; }\n.yp-pet svg .eye {\n  transform-box: fill-box;\n  transform-origin: center;\n  animation: yp-blink 6.6s infinite;\n}\n\n.yp-pet[data-mood=\"happy\"] svg .bob { animation: yp-hop .55s ease-in-out 3; }\n.yp-pet svg .zzz text { animation: yp-float 3.2s ease-in-out infinite; }\n.yp-pet svg .zzz text:nth-child(2) { animation-delay: .7s; }\n.yp-pet svg .heart { animation: yp-float 1.6s ease-in-out infinite; }\n.yp-pet svg .heart-b { animation-delay: .35s; }\n.yp-pet svg .spark { animation: yp-twinkle 1.8s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }\n.yp-pet svg .spark-b { animation-delay: .5s; }\n.yp-pet svg .speed { animation: yp-dash 1.2s ease-in-out infinite; }\n.yp-pet svg .sweat { animation: yp-drip 2.6s ease-in-out infinite; }\n\n.yp-tag {\n  padding: 1px 8px;\n  border-radius: 99px;\n  border: 1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .1));\n  background: var(--dsw-alias-bg-overlay, #fff);\n  color: var(--dsw-alias-label-primary, #1c1c1e);\n  font-size: 10.5px;\n  font-weight: 700;\n  font-variant-numeric: tabular-nums;\n  box-shadow: 0 2px 6px -2px rgba(0, 0, 0, .25);\n}\n\n.yp-tag[data-status=\"low\"] { color: var(--dsw-alias-state-warn-primary, #d9822b); }\n.yp-tag[data-status=\"danger\"] { color: var(--dsw-alias-state-error-primary, #d64545); }\n\n.yp-badge {\n  position: absolute;\n  top: -2px;\n  right: -2px;\n  min-width: 16px;\n  height: 16px;\n  padding: 0 4px;\n  border-radius: 99px;\n  display: grid;\n  place-items: center;\n  background: var(--dsw-alias-state-warn-primary, #d9822b);\n  color: #fff;\n  font-size: 9px;\n  font-weight: 700;\n  line-height: 1;\n}\n\n@keyframes yp-in {\n  from { opacity: 0; transform: translateY(6px) scale(.98); }\n  to { opacity: 1; transform: none; }\n}\n\n@keyframes yp-bob {\n  0%, 100% { transform: translateY(0); }\n  50% { transform: translateY(-3.5px); }\n}\n\n@keyframes yp-hop {\n  0%, 100% { transform: translateY(0); }\n  40% { transform: translateY(-7px); }\n}\n\n@keyframes yp-blink {\n  0%, 91%, 100% { transform: scaleY(1); }\n  94%, 96% { transform: scaleY(.08); }\n}\n\n@keyframes yp-float {\n  0%, 100% { opacity: .45; transform: translateY(1px); }\n  50% { opacity: 1; transform: translateY(-3px); }\n}\n\n@keyframes yp-twinkle {\n  0%, 100% { opacity: .45; transform: scale(.85); }\n  50% { opacity: 1; transform: scale(1.1); }\n}\n\n@keyframes yp-dash {\n  0%, 100% { transform: translateX(0); opacity: .5; }\n  50% { transform: translateX(-3px); opacity: 1; }\n}\n\n@keyframes yp-drip {\n  0%, 100% { transform: translateY(0); }\n  60% { transform: translateY(2px); }\n}\n\n@keyframes yp-pulse {\n  0%, 100% { opacity: 1; }\n  50% { opacity: .35; }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .yp-root *, .yp-root *::before, .yp-root *::after {\n    animation: none !important;\n    transition: none !important;\n  }\n}\n";

  const h = React.createElement;
  const STORE = 'dshm.yue-pet.v1';
  const NS = 'yue-pet';

  const ZH = {
    app: '余额桌宠',
    today: '今天',
    month: '本月',
    peakWeek: '本周高峰',
    peakOff: '高峰提醒已关闭',
    inProgress: '进行中',
    starts: '开始',
    ends: '结束',
    left: '还有',
    morning: '早高峰',
    evening: '晚高峰',
    catBus: '公交',
    catMetro: '地铁',
    catBreakfast: '早餐',
    catSnack: '零食',
    catOther: '其他',
    topup: '充值',
    adjust: '校准',
    undo: '撤销',
    deleted: '已删除',
    noChange: '余额没变',
    balNow: '余额',
    saved: '已保存',
    badNumber: '填个金额，比如 2 或 4.5',
    badPeak: '结束时间要比开始晚 15 分钟以上',
    peakRange: '早晚高峰',
    weekdaysOnly: '只在工作日',
    peakOn: '高峰提醒',
    calibrate: '现在余额',
    calibrateBtn: '校准',
    budget: '每月预算',
    low: '余额提醒线',
    apply: '保存',
    settings: '设置',
    back: '返回',
    close: '收起',
    amount: '金额',
    note: '备注（可选）',
    save: '记下来',
    cancel: '取消',
    empty: '还没有流水，点上面的按钮记一笔',
    rule: '余额不会自动读取，记一笔或校准一下就行。数据只在本机，换设备前先导出一份备份。',
    exportBackup: '导出备份',
    importBackup: '导入备份',
    exported: '已导出备份文件',
    imported: '备份已恢复',
    exportFail: '这个环境不支持下载文件',
    importFail: '这个文件看不懂',
    clear: '清空流水',
    clearConfirm: '再点一次确认',
    cleared: '流水已清空',
    deleteOne: '删除这笔',
    runway: '还能撑',
    days: '天',
    addOther: '其他',
    hint: '拖住小猫可以移动'
  };

  const EN = {
    app: 'Balance pet',
    today: 'Today',
    month: 'Month',
    peakWeek: 'Peak this week',
    peakOff: 'Peak reminder is off',
    inProgress: 'now',
    starts: 'starts',
    ends: 'ends',
    left: 'in',
    morning: 'Morning peak',
    evening: 'Evening peak',
    catBus: 'Bus',
    catMetro: 'Metro',
    catBreakfast: 'Breakfast',
    catSnack: 'Snack',
    catOther: 'Other',
    topup: 'Top up',
    adjust: 'Adjust',
    undo: 'Undo',
    deleted: 'Deleted',
    noChange: 'Balance unchanged',
    balNow: 'balance',
    saved: 'Saved',
    badNumber: 'Enter an amount, e.g. 2 or 4.5',
    badPeak: 'End must be at least 15 minutes after start',
    peakRange: 'Commute peaks',
    weekdaysOnly: 'Weekdays only',
    peakOn: 'Peak reminder',
    calibrate: 'Current balance',
    calibrateBtn: 'Set',
    budget: 'Monthly budget',
    low: 'Low balance line',
    apply: 'Save',
    settings: 'Settings',
    back: 'Back',
    close: 'Collapse',
    amount: 'Amount',
    note: 'Note (optional)',
    save: 'Add',
    cancel: 'Cancel',
    empty: 'No entries yet. Tap a button above.',
    rule: 'The balance is not read automatically. Data stays on this device — export a backup before switching devices.',
    exportBackup: 'Export',
    importBackup: 'Import',
    exported: 'Backup exported',
    imported: 'Backup restored',
    exportFail: 'Download is unavailable here',
    importFail: 'This file is not a backup',
    clear: 'Clear entries',
    clearConfirm: 'Tap again to confirm',
    cleared: 'Entries cleared',
    deleteOne: 'Delete this entry',
    runway: 'Lasts',
    days: 'days',
    addOther: 'Other',
    hint: 'Drag the pet to move it'
  };

  const CAT_KEY = {
    bus: 'catBus', metro: 'catMetro', breakfast: 'catBreakfast',
    snack: 'catSnack', other: 'catOther'
  };
  const CAT_EMOJI = { bus: '🚌', metro: '🚇', breakfast: '🥟', snack: '🍪', other: '🧾' };
  const QUICK = [
    { id: 'bus', cents: 200 },
    { id: 'metro', cents: 400 },
    { id: 'breakfast', cents: 600 }
  ];

  /* ---------- 存取 ---------- */

  function safeStore() {
    try {
      const s = window.localStorage;
      s.setItem('__yp_probe__', '1');
      s.removeItem('__yp_probe__');
      return s;
    } catch (err) {
      return null;
    }
  }

  const store = safeStore();
  const memory = {};

  function readRaw() {
    try {
      return store ? store.getItem(STORE) : (memory[STORE] || null);
    } catch (err) {
      return null;
    }
  }

  function writeRaw(text) {
    try {
      if (store) store.setItem(STORE, text);
      else memory[STORE] = text;
    } catch (err) { /* 存不进去就只留在内存里 */ }
  }

  function readNumber(v, fallback) {
    return typeof v === 'number' && isFinite(v) ? v : fallback;
  }

  function loadWallet() {
    let raw = null;
    try {
      const text = readRaw();
      if (text) raw = JSON.parse(text);
    } catch (err) {
      raw = null;
    }
    const state = Core.ensureState(raw && raw.state ? raw.state : raw);
    const ui = (raw && raw.ui) || {};
    return {
      state,
      ui: {
        open: !!ui.open,
        view: ui.view === 'settings' ? 'settings' : 'home',
        right: readNumber(ui.right, 16),
        bottom: readNumber(ui.bottom, 96)
      }
    };
  }

  /* ---------- 小工具 ---------- */

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  function parseTarget(text) {
    const s = String(text == null ? '' : text).replace(/[¥￥,\s]/g, '');
    if (!/^-?\d+(\.\d{0,2})?$/.test(s)) return null;
    const v = Math.round(parseFloat(s) * 100);
    return isFinite(v) ? v : null;
  }

  function toMin(value) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(value || '');
    if (!m) return null;
    const h = Number(m[1]);
    const mi = Number(m[2]);
    if (h > 23 || mi > 59) return null;
    return h * 60 + mi;
  }

  /* ---------- 组件 ---------- */

  function createEntry(t) {
    return function YuePetEntry() {
      const initial = React.useMemo(loadWallet, []);
      const [wallet, setWallet] = React.useState(initial);
      const [now, setNow] = React.useState(() => Date.now());
      const [open, setOpen] = React.useState(initial.ui.open);
      const [view, setView] = React.useState(initial.ui.view);
      const [pos, setPos] = React.useState({ right: initial.ui.right, bottom: initial.ui.bottom });
      const [form, setForm] = React.useState(null);
      const [toast, setToast] = React.useState(null);
      const [happyUntil, setHappyUntil] = React.useState(0);
      const [armed, setArmed] = React.useState(false);
      const [dragging, setDragging] = React.useState(false);

      const dragRef = React.useRef(null);
      const toastTimer = React.useRef(null);
      const armTimer = React.useRef(null);
      const inputRef = React.useRef(null);
      const calibRef = React.useRef(null);
      const budgetRef = React.useRef(null);
      const lowRef = React.useRef(null);
      const fileRef = React.useRef(null);

      const state = wallet.state;
      const setState = React.useCallback((fn) => {
        setWallet((w) => ({ ...w, state: fn(w.state) }));
      }, []);

      /* 持久化 */
      React.useEffect(() => {
        const id = window.setTimeout(() => {
          writeRaw(JSON.stringify({
            state,
            ui: { open, view, right: pos.right, bottom: pos.bottom }
          }));
        }, 180);
        return () => window.clearTimeout(id);
      }, [state, open, view, pos.right, pos.bottom]);

      /* 每 15 秒刷新高峰与心情 */
      React.useEffect(() => {
        const id = window.setInterval(() => setNow(Date.now()), 15000);
        return () => window.clearInterval(id);
      }, []);

      React.useEffect(() => () => {
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        if (armTimer.current) window.clearTimeout(armTimer.current);
      }, []);

      /* 窗口变化时把小猫拉回可视区 */
      React.useEffect(() => {
        const onResize = () => setPos((p) => ({
          right: clamp(p.right, 6, Math.max(6, window.innerWidth - 90)),
          bottom: clamp(p.bottom, 6, Math.max(6, window.innerHeight - 90))
        }));
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
      }, []);

      /* Esc 收起 */
      React.useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [open]);

      const balance = Core.balanceOf(state.entries);
      const status = Core.statusOf(state, now);
      const mood = Core.moodFor(state, now, now < happyUntil ? 'happy' : null);
      const info = Core.peakInfo(now, state.peaks);
      const pace = Core.pace(state, now);
      const rows = Core.rowsWithBalance(state.entries).slice(0, 4);
      const todayCents = Core.spentToday(state.entries, now);
      const peakWeek = Core.peakSpend(state.entries, now, state.peaks).total;
      const week = Core.dayBuckets(state.entries, now, 7);
      const weekMax = Math.max(1, ...week.map((d) => d.cents));
      const split = Core.splitMoney(balance);
      const peakActive = info.active;

      function flash(msg, undo) {
        setToast({ msg, undo });
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 5200);
      }

      function happy() {
        setHappyUntil(Date.now() + 1500);
      }

      function addSpend(catId, cents, note) {
        const cat = Core.catOf(catId);
        const entry = Core.newEntry('spend', cents, cat.id, note || '', Date.now());
        setState((s) => Core.appendEntry(s, entry));
        setForm(null);
        happy();
        flash('−' + Core.money(cents) + ' · ' + t('balNow') + ' ' + Core.money(balance - cents),
          () => setState((s) => Core.removeEntry(s, entry.id).state));
      }

      function addTopup(cents) {
        const entry = Core.newEntry('topup', cents, '', t('topup'), Date.now());
        setState((s) => Core.appendEntry(s, entry));
        setForm(null);
        happy();
        flash('+' + Core.money(cents) + ' · ' + t('balNow') + ' ' + Core.money(balance + cents));
      }

      function calibrate(target) {
        const diff = target - balance;
        if (!diff) { flash(t('noChange')); return; }
        setState((s) => Core.appendEntry(s, Core.newEntry('adjust', diff, '', t('adjust'), Date.now())));
        flash(Core.money(target));
      }

      function removeRow(id) {
        const res = Core.removeEntry(state, id);
        if (!res.removed) return;
        setState(() => res.state);
        flash(t('deleted') + ' ' + Core.money(Math.abs(Core.entryDelta(res.removed))),
          () => setState((s) => Core.appendEntry(s, res.removed)));
      }

      function submitForm() {
        const cents = Core.parseAmount(form && form.value);
        if (cents === null) { flash(t('badNumber')); return; }
        if (form.mode === 'topup') addTopup(cents);
        else addSpend(form.cat || 'other', cents, form.note || '');
      }

      function setPeakTime(which, index, value) {
        const min = toMin(value);
        if (min === null) return;
        const range = state.peaks[which].slice();
        range[index] = min;
        if (range[1] - range[0] < 15) { flash(t('badPeak')); return; }
        setState((s) => Core.patch(s, { peaks: { ...s.peaks, [which]: range } }));
      }

      function togglePeak(key) {
        setState((s) => Core.patch(s, { peaks: { ...s.peaks, [key]: !s.peaks[key] } }));
      }

      function exportData() {
        try {
          const blob = new Blob([JSON.stringify({
            app: 'yue-pet',
            at: new Date().toISOString(),
            state
          }, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'yue-pet-' + Core.dateOf(Date.now()) + '.json';
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 3000);
          flash(t('exported'));
        } catch (err) {
          flash(t('exportFail'));
        }
      }

      function importFile(file) {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result));
            const raw = parsed && parsed.state ? parsed.state : parsed;
            setState(() => Core.ensureState(raw));
            flash(t('imported'));
          } catch (err) {
            flash(t('importFail'));
          }
        };
        reader.onerror = () => flash(t('importFail'));
        reader.readAsText(file);
      }

      function clearAll() {
        if (!armed) {
          setArmed(true);
          if (armTimer.current) window.clearTimeout(armTimer.current);
          armTimer.current = window.setTimeout(() => setArmed(false), 4200);
          return;
        }
        setArmed(false);
        setState((s) => Core.patch(s, { entries: [] }));
        flash(t('cleared'));
      }

      /* 拖拽 / 点击 */
      function onDown(e) {
        if (e.button !== undefined && e.button !== 0) return;
        dragRef.current = {
          x: e.clientX, y: e.clientY,
          right: pos.right, bottom: pos.bottom,
          moved: false
        };
        setDragging(true);
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      }

      function onMove(e) {
        const d = dragRef.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (!d.moved && Math.abs(dx) + Math.abs(dy) > 5) d.moved = true;
        if (!d.moved) return;
        setPos({
          right: clamp(d.right - dx, 6, Math.max(6, window.innerWidth - 90)),
          bottom: clamp(d.bottom - dy, 6, Math.max(6, window.innerHeight - 90))
        });
      }

      function onHeadDown(e) {
        if (e.target && e.target.closest && e.target.closest('button')) return;
        onDown(e);
      }

      function onUp() {
        const d = dragRef.current;
        dragRef.current = null;
        setDragging(false);
        if (!d) return;
        if (!d.moved) {
          setOpen((v) => !v);
          setForm(null);
        }
      }

      function onPetKey(e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setOpen((v) => !v);
        }
      }

      const peakName = peakActive === 'morning' ? t('morning') : peakActive === 'evening' ? t('evening') : '';
      let peakTitle = t('peakOff');
      let peakSub = '';
      if (info.enabled && peakActive) {
        peakTitle = peakName + ' ' + t('inProgress');
        peakSub = Core.fmtClock(info.window.end) + ' ' + t('ends') + ' · ' + t('left') + ' ' + Core.humanMs(info.remainingMs);
      } else if (info.enabled && info.next) {
        peakTitle = (info.next.key === 'morning' ? t('morning') : t('evening')) + ' ' +
          Core.fmtClock(info.next.window.start) + ' ' + t('starts');
        peakSub = t('left') + ' ' + Core.humanMs(info.next.inMs);
      }

      const catLabel = (id) => t(CAT_KEY[id] || 'catOther');
      const entryLabel = (entry) => {
        if (entry.kind === 'topup') return t('topup');
        if (entry.kind === 'adjust') return t('adjust');
        return catLabel(entry.cat);
      };

      const petHtml = React.useMemo(
        () => Art.petSvg({ mood, status }),
        [mood, status]
      );

      /* ---------- 头部 ---------- */
      const head = h('div', {
        className: 'yp-head',
        onPointerDown: onHeadDown,
        onPointerMove: onMove,
        onPointerUp: onUp,
        onPointerCancel: onUp
      },
        h('span', { className: 'yp-dot', 'data-status': status }),
        h('span', { className: 'yp-title' }, view === 'settings' ? t('settings') : t('app')),
        h('span', { className: 'yp-headbtns' },
          view === 'settings'
            ? h('button', { className: 'yp-icon', type: 'button', title: t('back'), onClick: () => setView('home') }, '←')
            : h('button', { className: 'yp-icon', type: 'button', title: t('settings'), onClick: () => setView('settings') }, '⚙'),
          h('button', { className: 'yp-icon', type: 'button', title: t('close'), onClick: () => setOpen(false) }, '✕')
        )
      );

      /* ---------- 首页 ---------- */
      const chips = QUICK.map((q) => h('button', {
        key: q.id,
        className: 'yp-chip',
        type: 'button',
        onClick: () => addSpend(q.id, q.cents, '')
      },
        h('span', { className: 'yp-ico' }, CAT_EMOJI[q.id]),
        h('span', {}, catLabel(q.id)),
        h('span', { className: 'yp-amt' }, '−' + Core.yuan(q.cents))
      )).concat([
        h('button', {
          key: 'other',
          className: 'yp-chip',
          type: 'button',
          onClick: () => setForm({ mode: 'spend', cat: 'other', value: '' })
        },
          h('span', { className: 'yp-ico' }, '＋'),
          h('span', {}, t('addOther')),
          h('span', { className: 'yp-amt' }, '−')
        )
      ]);

      const list = rows.length
        ? h('div', { className: 'yp-list' }, rows.map(({ entry, after }) => h('div', { key: entry.id, className: 'yp-row' },
          h('span', { className: 'yp-what' }, entryLabel(entry),
            entry.note ? h('small', {}, entry.note) : null),
          h('span', { className: 'yp-time' }, Core.timeOf(entry.ts)),
          h('span', { className: 'yp-money', 'data-in': Core.entryDelta(entry) > 0 ? '1' : '0' },
            (Core.entryDelta(entry) > 0 ? '+' : '−') + Core.yuan(Math.abs(Core.entryDelta(entry))),
            h('small', {}, '余 ' + Core.money(after))
          ),
          h('button', {
            className: 'yp-del', type: 'button', title: t('deleteOne'),
            onClick: () => removeRow(entry.id)
          }, '✕')
        )))
        : h('div', { className: 'yp-empty' }, t('empty'));

      const formEl = form ? h('div', { className: 'yp-form' },
        h('div', { className: 'yp-formrow' },
          h('input', {
            ref: inputRef,
            inputMode: 'decimal',
            placeholder: '0.00',
            value: form.value,
            autoFocus: true,
            onChange: (e) => setForm({ ...form, value: e.target.value }),
            onKeyDown: (e) => { if (e.key === 'Enter') submitForm(); }
          }),
          h('button', { className: 'yp-btn yp-primary', type: 'button', onClick: submitForm }, t('save')),
          h('button', { className: 'yp-btn', type: 'button', onClick: () => setForm(null) }, t('cancel'))
        ),
        form.mode === 'spend'
          ? h('div', { className: 'yp-formrow', style: { marginTop: '6px', flexWrap: 'wrap' } },
              ['bus', 'metro', 'breakfast', 'snack', 'other'].map((id) => h('button', {
                key: id,
                type: 'button',
                className: 'yp-btn',
                style: form.cat === id ? { borderColor: 'var(--dsw-alias-brand-primary, #4d6bfe)', color: 'var(--dsw-alias-brand-primary, #4d6bfe)' } : null,
                onClick: () => setForm({ ...form, cat: id })
              }, CAT_EMOJI[id] + ' ' + catLabel(id)))
            )
          : null
      ) : null;

      const home = h('div', { className: 'yp-body' },
        h('div', { style: { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '8px' } },
          h('div', { className: 'yp-bal', 'data-status': status },
            h('span', { className: 'yp-cur' }, (split.sign ? '-' : '') + '¥'),
            h('span', { className: 'yp-int' }, split.int),
            h('span', { className: 'yp-dec' }, split.dec)
          ),
          h('button', {
            className: 'yp-btn', type: 'button',
            onClick: () => setForm({ mode: 'topup', cat: '', value: '' })
          }, '＋' + t('topup'))
        ),
        h('div', { className: 'yp-meta' },
          h('span', {}, t('today') + ' ' + Core.money(todayCents)),
          h('span', {}, t('month') + ' ' + Core.money(pace.spent) + ' / ' + Core.money(pace.budget))
        ),
        h('div', { className: 'yp-bar' },
          h('i', { style: { width: Math.round(pace.ratio * 1000) / 10 + '%' }, 'data-over': pace.over ? '1' : '0' })
        ),
        h('div', { className: 'yp-peak', 'data-active': peakActive ? '1' : '0' },
          h('span', { className: 'yp-peak-ico' }, peakActive === 'morning' ? '🌅' : peakActive === 'evening' ? '🌇' : '🚉'),
          h('div', { className: 'yp-peak-txt' },
            h('b', {}, peakTitle),
            h('small', {}, peakSub)
          ),
          h('span', { className: 'yp-peak-spend' },
            h('span', {}, t('peakWeek')),
            h('b', {}, Core.money(peakWeek))
          )
        ),
        h('div', { className: 'yp-chips' }, chips),
        formEl,
        list,
        h('div', { className: 'yp-week' }, week.map((d) => h('i', {
          key: d.from,
          style: { height: Math.max(2, Math.round(d.cents / weekMax * 18)) + 'px' },
          'data-today': Core.dateOf(d.from) === Core.dateOf(now) ? '1' : '0',
          title: Core.dateOf(d.from) + ' ' + Core.money(d.cents)
        })))
      );

      /* ---------- 设置 ---------- */
      const settings = h('div', { className: 'yp-body' },
        h('div', { className: 'yp-field' },
          h('label', {}, t('calibrate')),
          h('input', { ref: calibRef, inputMode: 'decimal', defaultValue: Core.yuan(balance) }),
          h('button', {
            className: 'yp-btn', type: 'button',
            onClick: () => {
              const v = parseTarget(calibRef.current && calibRef.current.value);
              if (v === null) { flash(t('badNumber')); return; }
              calibrate(v);
            }
          }, t('calibrateBtn'))
        ),
        h('div', { className: 'yp-field' },
          h('label', {}, t('budget')),
          h('input', { ref: budgetRef, inputMode: 'decimal', defaultValue: Core.yuan(state.budgetCents) }),
          h('button', {
            className: 'yp-btn', type: 'button',
            onClick: () => {
              const v = parseTarget(budgetRef.current && budgetRef.current.value);
              if (v === null || v < 0) { flash(t('badNumber')); return; }
              setState((s) => Core.patch(s, { budgetCents: v }));
              flash(t('saved'));
            }
          }, t('apply'))
        ),
        h('div', { className: 'yp-field' },
          h('label', {}, t('low')),
          h('input', { ref: lowRef, inputMode: 'decimal', defaultValue: Core.yuan(state.lowCents) }),
          h('button', {
            className: 'yp-btn', type: 'button',
            onClick: () => {
              const v = parseTarget(lowRef.current && lowRef.current.value);
              if (v === null || v < 0) { flash(t('badNumber')); return; }
              setState((s) => Core.patch(s, { lowCents: v }));
              flash(t('saved'));
            }
          }, t('apply'))
        ),
        h('div', { className: 'yp-field' },
          h('label', {}, t('morning')),
          h('input', { type: 'time', defaultValue: Core.fmtClock(state.peaks.morning[0]), onChange: (e) => setPeakTime('morning', 0, e.target.value) }),
          h('span', { className: 'yp-dash' }, '—'),
          h('input', { type: 'time', defaultValue: Core.fmtClock(state.peaks.morning[1]), onChange: (e) => setPeakTime('morning', 1, e.target.value) })
        ),
        h('div', { className: 'yp-field' },
          h('label', {}, t('evening')),
          h('input', { type: 'time', defaultValue: Core.fmtClock(state.peaks.evening[0]), onChange: (e) => setPeakTime('evening', 0, e.target.value) }),
          h('span', { className: 'yp-dash' }, '—'),
          h('input', { type: 'time', defaultValue: Core.fmtClock(state.peaks.evening[1]), onChange: (e) => setPeakTime('evening', 1, e.target.value) })
        ),
        h('div', { className: 'yp-switch' },
          h('span', {}, t('peakOn')),
          h('button', {
            type: 'button', role: 'switch', 'aria-checked': state.peaks.enabled ? 'true' : 'false',
            onClick: () => togglePeak('enabled')
          })
        ),
        h('div', { className: 'yp-switch' },
          h('span', {}, t('weekdaysOnly')),
          h('button', {
            type: 'button', role: 'switch', 'aria-checked': state.peaks.weekdaysOnly ? 'true' : 'false',
            onClick: () => togglePeak('weekdaysOnly')
          })
        ),
        h('div', { className: 'yp-actions' },
          h('button', { className: 'yp-btn', type: 'button', onClick: exportData }, t('exportBackup')),
          h('button', {
            className: 'yp-btn', type: 'button',
            onClick: () => { if (fileRef.current) fileRef.current.click(); }
          }, t('importBackup')),
          h('input', {
            type: 'file',
            accept: 'application/json,.json',
            ref: fileRef,
            style: { display: 'none' },
            onChange: (e) => {
              const file = e.target.files && e.target.files[0];
              if (file) importFile(file);
              e.target.value = '';
            }
          })
        ),
        h('div', { className: 'yp-actions' },
          h('button', {
            className: 'yp-btn' + (armed ? ' yp-danger' : ''), type: 'button',
            onClick: clearAll
          }, armed ? t('clearConfirm') : t('clear'))
        ),
        h('p', { className: 'yp-note' }, t('rule'))
      );

      return h('div', {
        className: 'yp-root',
        style: { right: pos.right + 'px', bottom: pos.bottom + 'px' }
      },
        h('style', { dangerouslySetInnerHTML: { __html: CSS } }),
        open ? h('section', { className: 'yp-card', 'aria-label': t('app'), 'data-dragging': dragging ? '1' : '0' },
          head,
          view === 'settings' ? settings : home,
          toast ? h('div', { className: 'yp-toast' },
            h('span', {}, toast.msg),
            toast.undo ? h('button', { type: 'button', onClick: () => { toast.undo(); setToast(null); } }, t('undo')) : null
          ) : null
        ) : null,
        h('div', { className: 'yp-dock' },
          h('button', {
            className: 'yp-petbtn',
            type: 'button',
            'aria-expanded': open ? 'true' : 'false',
            'aria-label': t('app'),
            title: t('hint'),
            onPointerDown: onDown,
            onPointerMove: onMove,
            onPointerUp: onUp,
            onPointerCancel: onUp,
            onKeyDown: onPetKey
          },
            h('span', {
              className: 'yp-pet',
              'data-mood': mood,
              dangerouslySetInnerHTML: { __html: petHtml }
            }),
            peakActive
              ? h('span', { className: 'yp-badge' }, peakActive === 'morning' ? '早' : '晚')
              : null,
            h('span', { className: 'yp-tag', 'data-status': status }, Core.money(balance))
          )
        )
      );
    };
  }

  return {
    inject: ['slots'],
    apply(ctx) {
      let t = (key) => ZH[key] || key;
      const locale = ctx.get('locale');
      if (locale && typeof locale.register === 'function' && typeof locale.bind === 'function') {
        try {
          ctx.effect(() => locale.register(NS, 'zh-CN', ZH), 'yue-pet zh-CN');
          ctx.effect(() => locale.register(NS, 'en-US', EN), 'yue-pet en-US');
          t = locale.bind(NS);
        } catch (err) {
          t = (key) => ZH[key] || key;
        }
      }

      const Entry = createEntry(t);
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'yue-pet',
        order: 30,
        label: () => t('app')
      }, Entry));
    }
  };

  }
});
