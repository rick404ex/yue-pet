  'use strict';

  /* 复用 HTML 版里已经测试过的核心算法与形象（构建时内联） */
  const Core = (function () {
    const module = { exports: {} };
    /*__CORE__*/
    return module.exports;
  })();

  const Art = (function () {
    const module = { exports: {} };
    /*__ART__*/
    return module.exports;
  })();

  const CSS = __CSS__;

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
