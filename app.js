/* التركيبات — daily install log. Static page, all data local (IndexedDB), no server. */
(function () {
  'use strict';

  var LS = 'installs.local.v1';         // fallback key if IndexedDB is unavailable
  var DB_NAME = 'knet-local';           // IndexedDB database
  var DB_STORE = 'kv';
  var DB_KEY = 'installs';
  var BK_DAYS = 7;                      // remind for a backup after this many days
  var TZ = 'Asia/Kuwait';
  var DEMO = new URLSearchParams(location.search).has('demo');
  var BUILD = 'build 2027-01-02 09:12:02 · نسخة محلية';

  var KINDS = [
    { key: 'new',     label: 'تراكيب جديدة', short: 'تراكيب' },
    { key: 'volt',    label: 'فولت',          short: 'فولت' },
    { key: 'approve', label: 'أبروف',         short: 'أبروف' },
    { key: 'remove',  label: 'ريموفال',       short: 'ريموفال' }
  ];

  var STATES = [
    { key: 'done',  label: 'تم الإنجاز' },
    { key: 'wip',   label: 'قيد العمل' },
    { key: 'wait',  label: 'في الانتظار' },
    { key: 'cancel', label: 'كنسل' }
  ];

  var CANCEL_REASONS = ['الشركة رفضت', 'اتلغى الطلب', 'مفيش جهاز', 'مش شغلنا', 'العميل مش موجود'];

  var SOURCES = [
    { key: 'knet', label: 'إيميل KNET' },
    { key: 'nbk',  label: 'بورتال NBK' }
  ];

  // order matters: the top of the list is what he looks at first when following up
  var FIELDS = [
    { key: 'source',       label: 'المصدر',          type: 'source' },
    { key: 'faultNo',      label: 'رقم الفولت',      type: 'text' },
    { key: 'issue',        label: 'نوع المشكلة',     type: 'text' },
    { key: 'opStatus',     label: 'حالة العملية',    type: 'text' },
    { key: 'status',       label: 'الحالة',          type: 'text' },
    { key: 'phones',       label: 'التليفونات',      type: 'phones' },
    { key: 'caller',       label: 'اسم المتصل',      type: 'text' },
    { key: 'ref',          label: 'المرجع',          type: 'text' },
    { key: 'terminal',     label: 'رقم الجهاز',     type: 'text' },
    { key: 'merchantNo',   label: 'رقم التاجر',      type: 'text' },
    { key: 'bank',         label: 'البنك الراعي',    type: 'text' },
    { key: 'terminalType', label: 'نوع الجهاز',     type: 'text' },
    { key: 'maintenance',  label: 'شركة الصيانة',    type: 'text' },
    { key: 'technician',   label: 'الفني',           type: 'text' },
    { key: 'lang',         label: 'اللغة',           type: 'text' },
    { key: 'place',        label: 'مكان التاجر',     type: 'text' },
    { key: 'terminalLoc',  label: 'مكان الجهاز',    type: 'text' },
    { key: 'action',       label: 'الإجراء المتخذ',  type: 'text' },
    { key: 'engineer',     label: 'المهندس',         type: 'text' },
    { key: 'by',           label: 'تم بواسطة',       type: 'text' },
    { key: 'at',           label: 'الوقت',           type: 'time' }
  ];

  var S = {
    lastBackup: 0,
    bkSnooze: false,
    restore: null,
    items: [],
    updateTime: '',
    status: 'boot',      // boot | login | loading | ready | error
    error: '',
    notice: '',
    sheet: null,         // {mode:'add'|'edit'|'newday', date, kind, id}
    confirmDel: null,
    pending: null,       // items waiting to be imported from the link
    linkAdd: null,       // كارت جاي من لينك ?add= مستني تأكيد
    impPrev: null,       // مراجعة الاستيراد قبل الحفظ
    mergeAsk: null,      // {iso, cards, groups, names} waiting for his yes
    mergeUndo: null,     // {at, n, items} pre-merge cards, for the undo button
    filter: 'all',       // all | knet | nbk
    tab: 'all',          // all | wait | new | volt | approve | remove | cal
    calDate: todayISO(),
    openId: null,
    selOn: false,
    sel: {},
    bulkText: '',
    openChildId: null,
    achOpen: {},
    voltCopy: null,    // {src:id, terms:'...'} فولت تاني بنفس بيانات كارت موجود
    proofs: {},        // id الكارت → مصغّر دليل التسليم (الصورة الكاملة بتتقري وقت الفتح بس)
    proofTarget: '',
    proofView: null,
    proofFull: null,
    proofBusy: '',
    viewDate: '',
    q: '',
    report: false,
    repDate: '',
    repOpenId: null,
    importOpen: false,
    importText: '',
    repPick: false,
    repSel: {},
    elseOpen: false,
    wedit: false,
    weditId: null,
    wform: null,
    wdel: null,
    areaEdit: false,
    areaDraft: null,
    areas: {},
    shifts: {},        // weeks that have a shift (Fri+Sat)
    settings: {},      // {managerPhone}
    undoStack: [],     // آخر الحركات
    redoStack: [],     // اللي اترجع بالتراجع
    undoBar: null,
    dueHide: '',
    month: null,
    dayRep: null,
    deferAllAsk: false,
    doneOpen: {},
    weekly: null,      // ملخص الأسبوع جاهز ومستني يتفتح
    wsum: null,        // صفحة ملخص الأسبوع المفتوحة (تاريخ الأحد)
    sessions: [],      // [{start: ms, end: ms|null}] work periods         // {'2026-12-13': 'shuwaikh'|'rai'|'outside'}        // {date:true} achievements section expanded
    draft: {},
    shareKey: ''      // آخر لينك مشاركة اتفتح (share_target)
  };

  /* ---------- helpers ---------- */

  function esc(s) {
    return latinDigits(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function todayISO() {
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    return p;
  }

  function shiftISO(iso, days) {
    var a = iso.split('-').map(Number);
    var d = new Date(Date.UTC(a[0], a[1] - 1, a[2], 12));
    d.setUTCDate(d.getUTCDate() + days);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  function fmtDay(iso) {
    var a = String(iso).split('-').map(Number);
    if (a.length !== 3 || !a[0]) return String(iso || '');
    var d = new Date(Date.UTC(a[0], a[1] - 1, a[2], 12));
    try {
      return new Intl.DateTimeFormat('ar-KW-u-nu-latn', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
      }).format(d);
    } catch (e) {
      return a[2] + '/' + a[1] + '/' + a[0];
    }
  }

  // اسم اليوم كامل مع التاريخ: «الخميس 17 ديسمبر 2026»
  function fmtDayLong(iso) {
    return String(fmtDay(iso) || '').replace(/[\u060C,]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // الجمعة = يوم الفولتات: ليه شكل ولون مختلف
  function isFridayISO(iso) {
    var a = String(iso || '').split('-').map(Number);
    if (a.length !== 3 || !a[0]) return false;
    return new Date(Date.UTC(a[0], a[1] - 1, a[2], 12)).getUTCDay() === 5;
  }

  function relLabel(iso) {
    var t = todayISO();
    if (iso === t) return 'اليوم';
    if (iso === shiftISO(t, -1)) return 'أمس';
    return '';
  }

  function countLabel(n) {
    if (!n) return 'مفيش مهام';
    if (n === 1) return 'مهمة واحدة';
    if (n === 2) return 'مهمتين';
    if (n <= 10) return n + ' مهام';
    return n + ' مهمة';
  }

  var OUT_KINDS = [
    { k: 'noreply', label: 'اتصلت ومردش', log: 'اتصلت ومردش' },
    { k: 'off',     label: 'الهاتف مغلق', log: 'اتصلت — الهاتف مغلق' },
    { k: 'loc',     label: 'كلمته وبعت اللوكيشن', log: 'كلمته وبعت اللوكيشن' }
  ];
  function cardsLabel(n) {
    n = Number(n) || 0;
    if (!n) return 'مفيش كروت';
    if (n === 1) return 'كارت واحد';
    if (n === 2) return 'كارتین';
    if (n <= 10) return arDigits(n) + ' كروت';
    return arDigits(n) + ' كارت';
  }
  // أرقام لاتينية في كل التطبيق (الاسم قديم وبيستخدم في كل مكان)
  function arDigits(n) {
    return String(n == null ? 0 : n);
  }

  // أي رقم عربي-هندي جاي من نص محفوظ (ملاحظات/لوج) بيتحول لاتيني وقت العرض
  function latinDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); });
  }

  // 2027-01-03 -> 3 يناير 2027
  var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function arDate(iso) {
    var a = String(iso || '').split('-').map(Number);
    if (!a[0] || !a[1] || !a[2]) return String(iso || '');
    return arDigits(a[2]) + ' ' + AR_MONTHS[a[1] - 1] + ' ' + a[0];
  }
  function contactOf(it, k) {
    var o = it && it[k];
    return { n: Number(o && o.n) || 0, last: Number(o && o.last) || 0 };
  }
  // سطر «التواصل» بيتحسب من آخر حاجة اتعملت فعلاً: نتيجة المكالمة أو الاتصال أو الواتساب.
  // مستحيل يقول «مكلمتوش» وفوقه نتيجة بتقول إنه كلّمه، والتاريخ واحد (آخر تواصل) مش اتنين.
  function contactLine(it) {
    var calls = contactOf(it, 'calls'), wa = contactOf(it, 'wa');
    var om = (it && it.out) || {};
    var lastK = '', lastAt = 0;
    OUT_KINDS.forEach(function (o) {
      var c = om[o.k] || {};
      var n = Number(c.n) || 0, at = Number(c.last) || 0;
      if (n && at && at > lastAt) { lastAt = at; lastK = o.k; }
    });
    var spoke = lastK === 'loc' ? 'كلمته' : lastK === 'off' ? 'الهاتف مغلق' :
                lastK === 'noreply' ? 'مردش' : (calls.n ? 'اتصال' : 'مكلمتوش');
    var last = Math.max(lastAt, calls.last || 0, wa.last || 0);
    var parts = [spoke, wa.n ? 'واتساب' : 'مبعتتوش واتساب'];
    var clock = last ? fmtClock(last) : '';
    if (clock) parts.push('آخر مرة ' + clock);
    // «بعت اللوكيشن» بتظهر لما تكون دي آخر نتيجة اتعملت، مش تاريخ قديم
    if (lastK === 'loc') parts.push('بعت اللوكيشن');
    return parts;
  }

  // ملاحظة صغيرة على الكارت لما يتواصل واتساب: «واتساب ٦:٤٩ م»
  function logWhatsApp(id) {
    var it = S.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    var list = logList(it).slice();
    var lastL = list[list.length - 1];
    if (lastL && String(lastL.text || '').indexOf('واتساب') === 0 && Date.now() - Number(lastL.at || 0) < 60000) return;
    list.push({ id: uid(), at: Date.now(), text: 'واتساب ' + fmtClock(Date.now()) });
    updateItem(id, { logs: list }).then(function () { render(); }).catch(function () {});
  }

  function bumpContact(id, k) {
    var it = S.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    var key = (k === 'call') ? 'calls' : k;   // زر التليفون اسمه call والعدّاد اسمه calls
    var patch = {};
    patch[key] = { n: contactOf(it, key).n + 1, last: Date.now() };
    updateItem(id, patch);
  }

  function kindLabel(k) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].key === k) return KINDS[i].label;
    return 'فولت';
  }

  function sourceLabel(v) {
    for (var i = 0; i < SOURCES.length; i++) if (SOURCES[i].key === v) return SOURCES[i].label;
    return '';
  }

  function sourceKey(v) {
    var t = String(v || '').trim();
    if (!t) return '';
    if (/knet|ايميل|إيميل/i.test(t)) return 'knet';
    if (/nbk|بورتال|بوابة|portal/i.test(t)) return 'nbk';
    return t;
  }

  function guessKind(obj) {
    var op = String((obj && obj.opStatus) || '').toUpperCase();
    var iss = String((obj && obj.issue) || '').toUpperCase();
    if (/APPROVED/.test(op) || /APPROVED/.test(iss)) return 'approve';
    if (/NEW FAULT/.test(iss)) return 'volt';
    return '';
  }

  var AREAS = [
    { key: 'shuwaikh', label: 'الشويخ' },
    { key: 'rai', label: 'الري' },
    { key: 'outside', label: 'بره الشويخ' },
    { key: 'all', label: 'شامل' }
  ];

  // «بره الري» اتسمت «بره الشويخ» — بنقرا الاسمين القديم والجديد
  var AREA_ALIASES = {
    'shuwaikh': 'shuwaikh', 'الشويخ': 'shuwaikh',
    'rai': 'rai', 'الري': 'rai',
    'outside': 'outside', 'بره الري': 'outside', 'بره الشويخ': 'outside',
    'bara-rai': 'outside', 'bara-shuwaikh': 'outside',
    'all': 'all', 'شامل': 'all', 'كل المناطق': 'all'
  };
  function normAreaKey(v) {
    var s = String(v == null ? '' : v).trim();
    return AREA_ALIASES[s] || s;
  }
  function normAreasMap(m) {
    var out = {};
    if (!m || typeof m !== 'object') return out;
    Object.keys(m).forEach(function (k) {
      var v = normAreaKey(m[k]);
      if (v) out[k] = v;
    });
    return out;
  }
  function normRot(r) {
    if (!r || typeof r !== 'object') return null;
    var o = Object.assign({}, r);
    if (typeof o.startArea === 'string' && o.startArea && !/^\d+$/.test(o.startArea)) {
      var k = normAreaKey(o.startArea), idx = -1;
      AREAS.forEach(function (a, n2) { if (a.key === k || a.label === o.startArea) idx = n2; });
      if (idx >= 0) o.startArea = idx;
    }
    return o;
  }

  function isoOf(d) {
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }

  function weekStart(iso) {
    var a = String(iso || todayISO()).split('-').map(Number);
    var d = new Date(Date.UTC(a[0], a[1] - 1, a[2]));
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return isoOf(d);
  }

  function weekRange(iso) {
    var a = weekStart(iso).split('-').map(Number);
    var s0 = new Date(Date.UTC(a[0], a[1] - 1, a[2]));
    var e0 = new Date(Date.UTC(a[0], a[1] - 1, a[2] + 6));
    var mon = function (d) {
      try { return new Intl.DateTimeFormat('ar-KW-u-nu-latn', { month: 'long', timeZone: 'UTC' }).format(d); }
      catch (e) { return ''; }
    };
    var yr = e0.getUTCFullYear();
    if (s0.getUTCMonth() === e0.getUTCMonth()) {
      return s0.getUTCDate() + ' – ' + e0.getUTCDate() + ' ' + mon(s0) + ' ' + yr;
    }
    return s0.getUTCDate() + ' ' + mon(s0) + ' – ' + e0.getUTCDate() + ' ' + mon(e0) + ' ' + yr;
  }

  // المنطقة مربوطة بالتاريخ: يوم بعينه لو اتحدد، وإلا منطقة الأسبوع
  function areaOf(iso) {
    var d = String(iso || '').slice(0, 10);
    var day = S.areaDays && S.areaDays[d];
    if (day) return day;
    return S.areas[weekStart(d || todayISO())] || '';
  }

  function areaLabel(k) {
    var a = AREAS.filter(function (x) { return x.key === k; })[0];
    return a ? a.label : '';
  }

  // سطر منطقة الأسبوع في الهيدر — نفس اختيار المستخدم في كارت «الشغل الأسبوع ده في أي منطقة؟»
  function weekAreaHeadText(iso) {
    var l = areaLabel(areaOf(iso || todayISO()));
    return l ? 'أسبوع ' + l : 'حدد منطقة الأسبوع';
  }


  /* ---------- الموظفين وتوزيع الأسابيع بالأسماء ---------- */
  var ROT_STAFF_SEED = [
    { id: 's1', name: 'محمد حسين', mode: 'rot', anchor: '2026-12-20', a0: 'rai', area: '', st: 'on', back: '', me: 1 },
    { id: 's2', name: 'سالم', mode: 'rot', anchor: '2026-12-20', a0: 'outside', area: '', st: 'on', back: '', me: 0 },
    { id: 's3', name: 'جعفر', mode: 'fix', anchor: '', a0: '', area: 'shuwaikh', st: 'on', back: '', me: 0 },
    { id: 's4', name: 'لافي', mode: 'fix', anchor: '', a0: '', area: 'shuwaikh', st: 'on', back: '', me: 0 },
    { id: 's5', name: 'فيصل', mode: 'fix', anchor: '', a0: '', area: 'shuwaikh', st: 'on', back: '', me: 0 },
    { id: 's6', name: 'محمد عطيه', mode: 'fix', anchor: '', a0: '', area: 'shuwaikh', st: 'leave', back: '2027-01-03', me: 0 }
  ];
  // ترتيب دورة المناطق: الري → بره الشويخ → الشويخ → الري
  var ROT_ORDER = ['rai', 'outside', 'shuwaikh'];
  var AREA_KEYS = ['shuwaikh', 'rai', 'outside'];

  function rotStaff() {
    S.rot = S.rot || {};
    if (!Array.isArray(S.rot.staff) || !S.rot.staff.length) {
      S.rot.staff = ROT_STAFF_SEED.map(function (x) { return Object.assign({}, x); });
    }
    S.rot.staff.forEach(function (p, i) {
      if (!p || typeof p !== 'object') { p = {}; S.rot.staff[i] = p; }
      p.id = p.id || ('s' + (i + 1));
      p.name = String(p.name == null ? '' : p.name);
      p.area = normAreaKey(p.area);
      if (AREA_KEYS.indexOf(p.area) < 0) p.area = '';
      p.a0 = normAreaKey(p.a0);
      if (AREA_KEYS.indexOf(p.a0) < 0) p.a0 = '';
      p.mode = p.mode === 'rot' ? 'rot' : 'fix';
      p.anchor = p.anchor ? weekStart(String(p.anchor)) : '';
      if (p.mode === 'rot') {
        if (!p.anchor) p.anchor = weekStart(String((S.rot && S.rot.start) || '2026-12-20'));
        if (!p.a0) p.a0 = 'rai';
      }
      p.st = p.st === 'leave' ? 'leave' : 'on';
      p.back = String(p.back || '');
      p.me = p.me ? 1 : 0;
    });
    return S.rot.staff;
  }

  function rotStaffName(p) { return p.name ? p.name : 'موظف من غير اسم'; }

  // منطقة الموظف في أسبوع معيّن: اللي بيلف بيدور كل ٣ أسابيع، والثابت في منطقته
  function rotAreaOfPerson(p, wk) {
    if (p.mode !== 'rot') return p.area || '';
    var k = rotWeeksBetween(weekStart(p.anchor), weekStart(wk));
    var i0 = ROT_ORDER.indexOf(p.a0);
    if (i0 < 0) i0 = 0;
    var idx = ((i0 + k) % 3 + 3) % 3;
    return ROT_ORDER[idx];
  }

  // متاح في الأسبوع ده؟ الأجازة بتنتهي من أول أسبوع يبدأ في تاريخ الرجوع أو بعده
  function rotAvail(p, wk) {
    if (p.st !== 'leave') return true;
    if (!p.back) return false;
    return weekStart(wk) >= p.back;
  }

  var AR_DAYS = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  function arDayDate(iso) {
    var a = String(iso || '').split('-').map(Number);
    if (!a[0]) return '';
    var d = new Date(Date.UTC(a[0], a[1] - 1, a[2]));
    return AR_DAYS[d.getUTCDay()] + ' ' + arDigits(a[2]) + ' ' + AR_MONTHS[a[1] - 1];
  }
  // السبت بعد الضهر: الأسبوع اللي جاي هو اللي بيتعرض في المقدمة
  function rotLeadNext() {
    var now = new Date();
    return now.getDay() === 6 && now.getHours() >= 12;
  }

  /* ---------- توزيع الأسبوع: بنعرض المؤكد بس، والباقي «غير محدد» ---------- */
  var ROT_WEEK_SEED = {
    '2026-12-13': { shuwaikh: ['محمد حسين', 'سالم', 'جعفر', 'لافي', 'فيصل'] },
    '2026-12-20': { rai: ['محمد حسين'], outside: ['سالم'], shuwaikh: ['جعفر', 'لافي', 'فيصل'] },
    '2026-12-27': { outside: ['محمد حسين'] },
    '2027-01-03': { shuwaikh: ['محمد حسين', 'جعفر', 'لافي', 'فيصل', 'محمد عطيه'] }
  };

  function rotWeeks() {
    S.rot = S.rot || {};
    if (!S.rot.weeks || typeof S.rot.weeks !== 'object') {
      S.rot.weeks = JSON.parse(JSON.stringify(ROT_WEEK_SEED));
    }
    return S.rot.weeks;
  }

  function rotWeekAssign(iso) {
    var wk = weekStart(iso);
    var w = rotWeeks()[wk] || null;
    var out = { wk: wk, rai: null, outside: null, shuwaikh: null, set: !!w };
    if (w) {
      ['rai', 'outside', 'shuwaikh'].forEach(function (k) {
        if (Array.isArray(w[k])) {
          out[k] = w[k].map(function (x) { return String(x).trim(); }).filter(Boolean);
        }
      });
    }
    return out;
  }

  function rotMeName() {
    var st = rotStaff();
    for (var i = 0; i < st.length; i++) if (st[i].me && st[i].name) return st[i].name;
    return '';
  }

  function rotAreaOfName(iso, name) {
    if (!name) return '';
    var a = rotWeekAssign(iso);
    var keys = ['rai', 'outside', 'shuwaikh'];
    for (var i = 0; i < keys.length; i++) {
      if (a[keys[i]] && a[keys[i]].indexOf(name) >= 0) return keys[i];
    }
    return '';
  }

  function rotFor(iso) {
    var wk = weekStart(iso);
    var skipped = !!(S.rot && S.rot.skip && S.rot.skip[wk]);
    var area = rotAreaOfName(wk, rotMeName());
    return { wk: wk, area: area, mine: !!area, skipped: skipped };
  }

  function rotNextMine(iso) {
    var wk = weekStart(iso);
    for (var i = 1; i <= 60; i++) {
      var r = rotFor(shiftISO(wk, 7 * i));
      if (r.mine && !r.skipped) return { r: r, weeks: i };
    }
    return null;
  }

  function rotNames(list, meName) {
    if (!list || !list.length) return '<span class="rot-empty">فاضي</span>';
    return list.map(function (nm) {
      return '<span class="rot-nm' + (nm === meName ? ' me' : '') + '">' + esc(nm) + '</span>';
    }).join('<span class="rot-sep">، </span>');
  }

  function rotRowHtml(iso, cur) {
    var wk = weekStart(iso);
    var a = rotWeekAssign(wk);
    var mine = rotAreaOfName(wk, rotMeName());
    var cls = 'rot-row' + (wk === cur ? ' now' : '') + (mine ? ' mine' : '') + (a.set ? '' : ' unset');
    return '<div class="' + cls + '">' +
      '<span class="rot-w">' + esc(weekRange(iso)) + '</span>' +
      '<span class="rot-a">' + esc(mine ? areaLabel(mine) : (a.set ? '—' : 'غير محدد')) + '</span>' +
      '<span class="rot-p">' + (a.set ? 'متسجل' : 'مش متسجل') + '</span>' +
    '</div>';
  }

  function viewRotation(iso) {
    var cur = weekStart(iso || todayISO());
    var leadNext = rotLeadNext() && cur === weekStart(todayISO());
    var wkLead = leadNext ? shiftISO(cur, 7) : cur;
    var a = rotWeekAssign(wkLead);
    var meName = rotMeName();
    var mineArea = rotAreaOfName(wkLead, meName);
    var mineCur = leadNext ? rotAreaOfName(cur, meName) : '';
    var saved = S.areas[wkLead] || '';
    var staff = rotStaff();
    var off = staff.filter(function (p) { return p.st === 'leave' && !(p.back && weekStart(wkLead) >= p.back); });
    var back = staff.filter(function (p) { return p.st === 'leave' && p.back && weekStart(wkLead) >= p.back; });
    var editing = S.rotWeekEdit === wkLead;
    var collapsed = (S.rotMini !== false) && !editing && !S.rotOpen;

    if (collapsed) {
      var offNow = off.some(function (p) { return rotStaffName(p) === meName; });
      // اختيار «شامل» في منطقة الأسبوع بيظهر في السطر مكان اسم المنطقة
      var dayArea = areaOf(iso || todayISO());
      var shownArea = dayArea || ((saved === 'all') ? 'all' : (mineArea || saved || ''));
      var line = (meName || 'أنا') + ' · ' + (offNow ? 'أجازة' : (shownArea ? areaLabel(shownArea) : 'غير محدد')) + ' · ' + weekRange(wkLead);
      return '<section class="rotbar rot-mini">' +
        '<button class="rotmini" data-act="rot-toggle" type="button">' +
          '<span class="rotmini-dot"></span>' +
          '<span class="rotmini-t">' + esc(line) + '</span>' +
          '<span class="rotmini-c">' + (leadNext ? 'من بكرة' : 'التفاصيل') + ' \u2039</span>' +
        '</button>' +
      '</section>';
    }

    var h = '<section class="rotbar">' +
      '<div class="rot-top">' +
        '<span class="rot-t">' + (leadNext ? 'دور الأسبوع الجاي' : 'دور الأسبوع') + '</span>' +
        '<button class="mini-edit" data-act="rot-toggle" type="button">تصغير</button>' +
        '<button class="mini-edit" data-act="rot-open" type="button">الإعدادات</button>' +
      '</div>' +
      '<div class="rot-d">' + (leadNext ? 'من بكرة الأحد · ' : '') + esc(weekRange(wkLead)) + '</div>';

    if (editing) {
      h += '<div class="rot-edit">' +
        ['rai', 'outside', 'shuwaikh'].map(function (k) {
          var v = (a[k] || []).join('، ');
          return '<div class="rot-er"><span class="rot-3a">' + esc(areaLabel(k)) + '</span>' +
            '<input class="in rot-ein" data-k="' + k + '" type="text" value="' + esc(v) + '" placeholder="أسماء مفصولة بفاصلة — سيبه فاضي لو مش محدد"></div>';
        }).join('') +
        '<div class="rot-b"><button class="rot-save" data-act="rot-week-save" data-week="' + esc(wkLead) + '" type="button">حفظ التوزيع</button>' +
        '<button class="rot-skip-b" data-act="rot-week-clear" data-week="' + esc(wkLead) + '" type="button">مسح الأسبوع</button>' +
        '<button class="rot-skip-b" data-act="rot-week-edit" type="button">إلغاء</button></div>' +
        '<div class="rot-hint">اكتب أسماء الموظفين في كل منطقة. أي منطقة تسيبها فاضية بتظهر «غير محدد».</div>' +
      '</div>';
    } else {
      h += '<div class="rot-3">' +
        ['rai', 'outside', 'shuwaikh'].map(function (k) {
          return '<div class="rot-3r"><span class="rot-3a">' + esc(areaLabel(k)) + '</span><span class="rot-3n">' +
            (a[k] === null ? '<span class="rot-und">غير محدد</span>' : rotNames(a[k], meName)) + '</span></div>';
        }).join('') +
      '</div>' +
      '<button class="mini-edit rot-editb" data-act="rot-week-edit" type="button">تعديل التوزيع</button>';

      if (mineArea) {
        h += '<div class="rot-now">' + (leadNext ? 'من بكرة ' + esc(arDayDate(wkLead)) + ': إنت في ' : 'إنت الأسبوع ده في: ') +
          '<b>' + esc(areaLabel(mineArea)) + '</b>' +
          (saved === mineArea ? ' <span class="rot-done">محفوظ ✓</span>' : '') + '</div>';
        if (saved !== mineArea) {
          h += '<div class="rot-b"><button class="rot-save" data-act="rot-save" data-week="' + esc(wkLead) + '" data-area="' + esc(mineArea) + '" type="button">احفظ المقترح' + (leadNext ? ' للأسبوع الجاي' : '') + '</button></div>';
        }
      } else {
        h += '<div class="rot-now off">' + (a.set ? 'إنت مش متسجل في منطقة الأسبوع ده' : 'التوزيع لسه مش متسجل للأسبوع ده') + '</div>';
      }
    }

    if (leadNext) {
      h += '<div class="rot-next cur">الأسبوع الحالي (' + esc(weekRange(cur)) + '): ' +
        (mineCur ? 'إنت في ' + esc(areaLabel(mineCur)) : 'مش متسجل') + '</div>';
    }
    if (off.length) {
      h += '<div class="rot-next">في أجازة: ' + off.map(function (p) {
        return esc(rotStaffName(p)) + (p.back ? ' (يرجع ' + esc(arDate(p.back)) + ')' : '');
      }).join(' · ') + '</div>';
    }
    if (back.length) {
      h += '<div class="rot-next">رجع من الأجازة: ' + back.map(function (p) { return esc(rotStaffName(p)); }).join(' · ') + '</div>';
    }

    h += '<div class="rot-list">';
    for (var i = -2; i <= 2; i++) h += rotRowHtml(shiftISO(wkLead, 7 * i), wkLead);
    h += '</div>';

    if (S.rotOpen) {
      var c = rotCfg();
      h += '<div class="rot-cfg">' +
        '<div class="rot-cfg-t">الموظفين</div>' +
        '<div class="rot-staff">';
      staff.forEach(function (p, idx) {
        h += '<div class="rot-srow" data-i="' + idx + '">' +
          '<input class="in rot-in rot-sname" type="text" value="' + esc(p.name) + '" placeholder="الاسم">' +
          '<select class="in rot-in rot-sst">' +
            '<option value="on"' + (p.st === 'on' ? ' selected' : '') + '>شغال</option>' +
            '<option value="leave"' + (p.st === 'leave' ? ' selected' : '') + '>أجازة</option>' +
          '</select>' +
          '<input class="in rot-in rot-sback" type="date" value="' + esc(p.back) + '">' +
          '<label class="rot-sme"><input type="checkbox" class="rot-sme-c"' + (p.me ? ' checked' : '') + '> أنا</label>' +
          '<button class="rot-del" data-act="rot-staff-del" data-i="' + idx + '" type="button">حذف</button>' +
        '</div>';
      });
      h += '</div>' +
        '<button class="rot-addp" data-act="rot-staff-add" type="button">+ إضافة موظف</button>' +
        '<div class="rot-cfg-b"><button class="rot-save" data-act="rot-cfg-save" type="button">حفظ الإعدادات</button>' +
        '<button class="rot-skip-b" data-act="rot-open" type="button">إلغاء</button></div>' +
        '<div class="rot-hint">قائمة الموظفين هنا (الأسماء والأجازات)، وتوزيع كل أسبوع بتعدّله من «تعديل التوزيع» في الكارت.</div>' +
      '</div>';
    }
    return h + '</section>';
  }

  function viewAreaBar(iso) {
    var wk = weekStart(iso || todayISO());
    var cur = S.areas[wk] || '';
    var known = Object.prototype.hasOwnProperty.call(S.shifts, wk);
    var curShift = known ? !!S.shifts[wk] : null;
    var editing = !!S.areaEdit || !cur;

    if (!editing) {
      var days0 = shiftDays(wk);
      var h0 = '<section class="areabar mini">' +
        '<div class="mini-row">' +
          '<span class="mini-t">أسبوع ' + esc(areaLabel(cur)) + ' · ' + (curShift ? 'فيه شفت' : 'مفيش شفت') + '</span>' +
          '<button class="mini-edit" data-act="area-edit" type="button">تعديل</button>' +
        '</div>' +
        '<div class="mini-d">' + esc(weekRange(iso)) + '</div>';
      // تنبيه الشفت بقى مثبّت فوق في مركز التنبيهات — مش بيتكرر هنا
      return h0 + '</section>';
    }

    var draftA = S.areaDraft && S.areaDraft.area !== undefined ? S.areaDraft.area : cur;
    var draftS = S.areaDraft && S.areaDraft.shift !== undefined ? S.areaDraft.shift : curShift;
    var prevWk = (function () {
      var a = wk.split('-').map(Number);
      return isoOf(new Date(Date.UTC(a[0], a[1] - 1, a[2] - 7)));
    })();
    var sug = Object.prototype.hasOwnProperty.call(S.shifts, prevWk) ? !S.shifts[prevWk] : false;

    var h = '<section class="areabar' + (cur ? '' : ' ask') + '">' +
      '<div class="area-top">' +
        (cur
          ? '<span class="area-now">أسبوع ' + esc(areaLabel(cur)) + '</span>'
          : '<span class="area-q">الشغل الأسبوع ده في أي منطقة؟</span>') +
        '<span class="area-week">أسبوع ' + esc(weekRange(iso)) + '</span>' +
      '</div>' +
      '<div class="area-btns">';
    var sugKey = rotFor(iso || todayISO()).area;   // منطقة الدور = المقترح
    AREAS.forEach(function (a) {
      var on = draftA === a.key;
      h += '<button class="area-b' + (on ? ' on' : '') + (a.key === sugKey ? ' sug' : '') + '" data-act="area" data-key="' + a.key + '" type="button">' +
        esc(a.label) + (a.key === sugKey && cur !== sugKey ? '<span class="area-sug">المقترح</span>' : '') +
      '</button>';
    });
    h += '</div>';
    h += '<div class="area-shift">' +
      '<div class="area-shift-q">فيه شفت الأسبوع ده؟</div>' +
      '<div class="area-shift-b">' +
        '<button class="area-sb' + (draftS === true ? ' on' : '') + '" data-act="shift-set" data-week="' + esc(wk) + '" data-val="1" type="button">فيه شفت' + (draftS === null && sug ? '<span class="area-sug">مقترح</span>' : '') + '</button>' +
        '<button class="area-sb' + (draftS === false ? ' on' : '') + '" data-act="shift-set" data-week="' + esc(wk) + '" data-val="0" type="button">مفيش' + (draftS === null && !sug ? '<span class="area-sug">مقترح</span>' : '') + '</button>' +
      '</div>' +
    '</div>';
    h += '<div class="area-save">' +
      '<button class="area-save-b" data-act="area-save" type="button">حفظ</button>' +
      (cur ? '<button class="area-cancel" data-act="area-cancel" type="button">إلغاء</button>' : '') +
    '</div>';
    return h + '</section>';
  }

  function shiftCount() {
    var n = 0;
    Object.keys(S.shifts || {}).forEach(function (k) { if (S.shifts[k]) n++; });
    return n;
  }

  function shiftDays(wk) {
    var a = wk.split('-').map(Number);
    var fri = new Date(Date.UTC(a[0], a[1] - 1, a[2] + 5));
    var sat = new Date(Date.UTC(a[0], a[1] - 1, a[2] + 6));
    return [isoOf(fri), isoOf(sat)];
  }

  function shiftBanner() {
    var now = new Date();
    if (now.getDay() !== 4) return '';
    if (now.getHours() < 20) return '';
    var wk = weekStart(todayISO());
    var on = !!S.shifts[wk];
    var nxtWk = isoAddDays(wk, 7);
    var nxtOn = !!(S.shifts && S.shifts[nxtWk]);
    return '<div class="shift-alert' + (on ? ' on' : '') + '">' +
      '<div class="sa-l1">' + (on ? 'بكرة الجمعة — عندك شفت الجمعة والسبت' : 'مفيش شفت الأسبوع ده') + '</div>' +
      '<div class="sa-l2">الأسبوع الجاي: ' +
        (nxtOn ? ('شفت الجمعة والسبت ' + esc(shiftPairText(nxtWk))) : 'راحة <span class="sa-rest">\u{1F604}</span>') +
      '</div>' +
    '</div>';
  }

  function viewShift() {
    var base = weekStart(todayISO());
    var weeks = [];
    for (var i = -1; i <= 5; i++) {
      var a = base.split('-').map(Number);
      var d = new Date(Date.UTC(a[0], a[1] - 1, a[2] + i * 7));
      weeks.push(isoOf(d));
    }
    var h = '<div class="daybar">' +
      '<span class="daybar-t">الشفت (الجمعة والسبت)</span>' +
      '<button class="btn-ghost sm" data-act="shift-close" type="button">رجوع</button>' +
    '</div>';
    weeks.forEach(function (wk) {
      var on = !!S.shifts[wk];
      var days = shiftDays(wk);
      var counts = days.map(function (dd) {
        var n = S.items.filter(function (it) { return it.date === dd; }).length;
        return fmtDayShort(dd) + (n ? ' · ' + n + ' مهام' : '');
      }).join('  /  ');
      h += '<div class="shift-row' + (on ? ' on' : '') + '">' +
        '<div class="shift-l">' +
          '<div class="shift-w">أسبوع ' + esc(weekRange(wk)) + '</div>' +
          '<div class="shift-d">' + esc(counts) + '</div>' +
        '</div>' +
        '<button class="shift-b' + (on ? ' on' : '') + '" data-act="shift-toggle" data-week="' + esc(wk) + '" type="button">' +
          (on ? 'فيه شفت' : 'مفيش شفت') +
        '</button>' +
      '</div>';
    });
    return h;
  }

  // وقت انتهاء العمل في الشركة (آخر وقت نلحق فيه الشركة) — بيتخزن «HH:MM» 24 ساعة
  function normClock(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '';
    var m = /^(\d{1,2})[:.](\d{2})\s*(am|pm|ص|م)?$/i.exec(s);
    if (!m) return '';
    var h = Number(m[1]), mi = Number(m[2]);
    if (isNaN(h) || isNaN(mi) || h > 23 || mi > 59) return '';
    var suf = String(m[3] || '').toLowerCase();
    if (suf === 'pm' || suf === 'م') { if (h < 12) h += 12; }
    else if (suf === 'am' || suf === 'ص') { if (h === 12) h = 0; }
    return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi;
  }
  function clockToMs(hhmm) {
    var m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ''));
    if (!m) return 0;
    var d = new Date();
    d.setHours(Number(m[1]), Number(m[2]), 0, 0);
    return d.getTime();
  }
  function closeAtText(v) { var ms = clockToMs(normClock(v)); return ms ? fmtClock(ms) : ''; }
  function closeAtMs(it) { return clockToMs(normClock(it && it.closeAt)); }
  // فات الموعد أو فاضل عليه أقل من ساعتين والكارت لسه مفتوح
  function closeUrgent(it) {
    var ms = closeAtMs(it);
    if (!ms) return false;
    var st = String((it && it.state) || '');
    if (st === 'done' || st === 'cancel' || st === 'post' || st === 'noans') return false;
    return (ms - Date.now()) < 2 * 3600 * 1000;
  }

  function fmtClock(ms) {
    if (!ms) return '';
    try {
      return new Intl.DateTimeFormat('ar-KW-u-nu-latn', {
        hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kuwait'
      }).format(new Date(Number(ms)));
    } catch (e) { return ''; }
  }

  // «شركة / شركتين / ٣ شركات / ١١ شركة» — بنستخدمها بدل كلمة «بند»
  function coCount(n) { return arPlural(Number(n) || 0, 'شركة واحدة', 'شركتين', 'شركات', 'شركة'); }

  function arPlural(n, one, two, few, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return n + ' ' + few;
    return n + ' ' + many;
  }

  function durText(ms) {
    if (ms == null || ms < 0) return '';
    var m = Math.round(ms / 60000);
    if (m < 60) return m + ' د';
    var h = Math.floor(m / 60), mm = m % 60;
    if (h >= 24) {
      var d = Math.floor(h / 24), hh = h % 24;
      var out = arPlural(d, 'يوم', 'يومين', 'أيام', 'يوم');
      if (hh) out += ' و' + arPlural(hh, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
      if (mm) out += ' و' + mm + ' د';
      return out;
    }
    var hw = arPlural(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
    return hw + (mm ? ' و' + mm + ' د' : '');
  }

  function doneLine(it) {
    if (isTempDone(it)) {
      var st0 = Number(it.stageAt) || Number(it.clockAt) || 0;
      return 'خلص مؤقت ' + (st0 ? fmtClock(st0) : '') + ' · مستني موافقة البنك';
    }
    if ((it.state || '') !== 'done') return '';
    var dn = doneAtOf(it);
    if (!dn) return '';
    var arr = Number(clockBase(it)) || reportTime(it);
    var dur = arr ? durText(dn - arr) : '';
    var doneWord = it.transfer ? 'تم التحويل ' : ((kindOf(it) === 'new' || kindOf(it) === 'approve') ? 'تم التسليم ' : 'تم الإنجاز ');
    return doneWord + fmtClock(dn) + (dur ? ' · خلص في ' + dur : '');
  }

  // timestamps can arrive in ms, in seconds, or as a numeric string (older records)
  function tsMs(v) {
    var n = Number(v) || 0;
    if (!n) return 0;
    if (n > 1e11) return n;
    if (n > 1e9) return n * 1000;
    return 0;
  }

  function doneAtOf(it) {
    if (!it) return 0;
    // updatedAt is NOT a completion time: it changes on every edit, and reading it made an
    // edited card look like it was finished today (so it jumped into today's list)
    return tsMs(it.doneAt) || tsMs(it.completedAt) || tsMs(it.finishedAt) || 0;
  }

  function fmtDayShort(iso) {
    var a = String(iso).split('-').map(Number);
    if (a.length !== 3 || !a[0]) return '';
    var d = new Date(Date.UTC(a[0], a[1] - 1, a[2], 12));
    try {
      return new Intl.DateTimeFormat('ar-KW-u-nu-latn', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
    } catch (e) { return a[2] + '/' + a[1]; }
  }

  function rawKindOf(it) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].key === it.kind) return it.kind;
    return 'volt';
  }

  // how the lists, the day totals and the report read the card: a volt job that reached the
  // bank-approval step counts as أبروف, while it.kind stays 'volt' in storage
  function kindOf(it) {
    var k = rawKindOf(it);
    if (k === 'volt' && String(it.flow || '') === 'appr') return 'approve';
    return k;
  }

  // volt -> need bank approve -> approve, kept in its own field (never in kind)
  var STEPS = [
    { key: '',     label: 'فولت' },
    { key: 'nba',  label: 'نيد بنك أبروف' },
    { key: 'appr', label: 'أبروف' }
  ];

  function stageOf(it) {
    var f = String(it.flow || '');
    if (f === 'nba' || f === 'appr') return f;
    if (it.needsBank && rawKindOf(it) !== 'new') return 'nba';
    return '';
  }

  function bucketOf(it) {
    var k = kindOf(it);
    if (k === 'new' || k === 'remove' || k === 'approve') return k;
    // فولت في مرحلة نيّد بنك أبروف يفضل فولت في العدّادات — قائمة NBA لوحدها للشغل
    return stageOf(it) === 'appr' ? 'approve' : 'volt';
  }

  function setStage(id, to) {
    var it = S.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    if ((stageOf(it) || '') === (to || '')) return;
    var lbl = to === 'nba' ? 'نيد بنك أبروف' : (to === 'appr' ? 'أبروف' : 'فولت');
    var logs = logList(it).concat([{ id: uid(), at: Date.now(), text: 'الحالة: ' + lbl }]);
    updateItem(id, { flow: to, needsBank: (to === 'nba'), stageAt: Date.now(), logs: logs }).then(function () {
      S.notice = 'الحالة بقت: ' + lbl;
      render();
    }).catch(function () {});
  }

  function viewSteps(it) {
    var cur = stageOf(it) || '';
    return '<div class="steps">' +
      STEPS.map(function (s) {
        return '<button class="step' + (cur === s.key ? ' on' : '') + '" data-act="step" data-id="' + esc(it.id) +
          '" data-step="' + s.key + '" type="button">' + esc(s.label) + '</button>';
      }).join('') + '</div>';
  }

  function telHref(list) {
    var n = (list && list[0]) || '';
    return 'tel:' + String(n).replace(/[^\d+]/g, '');
  }

  // سطر الشغل اللي بيتحط تحت اسم الشركة في مسودة واتساب: النوع ورقمه + نوع الجهاز + رقم الجهاز.
  // أي جزء مش متسجل بيتشال بدل ما يطلع ليبل فاضي.
  function waJobLine(it) {
    if (!it) return '';
    var k = kindOf(it), parts = [];
    var num = String(it.faultNo || it.ref || '').trim();
    // نوع العملية في أول سطر: ريموفال / فولت / أبروف / تركيب
    if (k === 'remove') parts.push('ريموفال جهاز' + (num ? ' رقم ' + num : ''));
    else if (k === 'approve') parts.push('أبروف' + (num ? ' رقم ' + num : ''));
    else if (k === 'volt') parts.push('فولت' + (num ? ' رقم ' + num : ''));
    else parts.push((isReplacement(it) ? 'تبديل جهاز' : 'تركيب جديد') + (num ? ' رقم ' + num : ''));
    var tp = String(it.terminalType || '').trim();
    if (tp && tp !== '-') parts.push('نوع الجهاز ' + tp);
    var terms = termList(it);
    if (terms.length) parts.push((terms.length > 1 ? 'أرقام الأجهزة ' : 'رقم الجهاز ') + terms.join(' / '));
    return parts.join(' · ');
  }

  // واتساب على نفس الرقم: الأرقام الكويتية 8 أرقام → 965 قبلها
  var WA_LOC_LINE = 'يرجى إرسال اللوكيشن ومواعيد العمل\nPlease send the location and working hours';
  var WA_DRAFT_TEMPLATE = "https://wa.me/12025550123?text=%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85+%D8%B9%D9%84%D9%8A%D9%83%D9%85%0A%D9%85%D8%B9%D8%A7%D9%83+%D9%85%D8%AD%D9%85%D8%AF+%D8%AD%D8%B3%D9%8A%D9%86+%D9%85%D9%86+%D8%B4%D8%B1%D9%83%D8%A9%0A%D8%A7%D9%84%D9%83%D9%8A+%D9%86%D8%AA%D8%8C+%D8%A3%D8%AA%D8%B5%D9%84%D8%AA+%D8%B9%D9%84%D9%8A%D9%83%0A%D8%A8%D8%AE%D8%B5%D9%88%D8%B5+%D8%AC%D9%87%D8%A7%D8%B2+%D8%A7%D9%84%D9%83%D9%8A+%D9%86%D8%AA%0A%D9%8A%D8%B1%D8%AC%D9%89+%D8%A7%D9%84%D8%AA%D9%88%D8%A7%D8%B5%D9%84+%D9%85%D8%B9%D9%8A%0AIam+from+KNET+Co.%2C+Calling+you+regarding+your+KNET+terminal+Please+contact+me";
  // نص رسالة واتساب القابل للتعديل قبل الإرسال
  function waMsgText(it) {
    var base = '';
    try { base = new URL(WA_DRAFT_TEMPLATE).searchParams.get('text') || ''; } catch (e2) {}
    var parts = [base];
    var nm = it ? dispName(it, '') : '';
    if (nm) parts.push(nm);
    var job = waJobLine(it);
    if (job) parts.push(job);
    parts.push(WA_LOC_LINE);
    return parts.join('\n\n');
  }
  function waTextFor(it, phone) { return waMsgText(it); }
  function waDigits(phone) {
    var d = String(phone || '').replace(/\D/g, '');
    if (d.slice(0, 2) === '00') d = d.slice(2);
    if (/^[1-9]\d{7}$/.test(d)) d = '965' + d;
    return d;
  }
  function legacyCopyText(txt) {
    var ta = document.createElement('textarea');
    ta.value = txt; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    var ok = false;
    try { ta.select(); ta.setSelectionRange(0, txt.length); ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    return ok;
  }
  function copyTextSafe(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(txt).then(function () { return true; }).catch(function () { return legacyCopyText(txt); });
    }
    return Promise.resolve(legacyCopyText(txt));
  }
  function waComposeHtml(it, phone) {
    var txt = (S.waCompose.text !== undefined) ? S.waCompose.text : waTextFor(it, phone);
    return '<div class="wa-sheet">' +
      '<div class="wa-h">نص رسالة واتساب — عدّل اللي تحبه قبل الإرسال</div>' +
      '<textarea class="in wa-ta" id="wa-text" rows="12" dir="auto" spellcheck="false">' + esc(txt) + '</textarea>' +
      '<div class="wa-acts">' +
        '<button class="rep-btn" data-act="wa-copy" data-id="' + esc(it.id) + '" type="button">نسخ النص</button>' +
        '<button class="rep-btn primary" data-act="wa-open" data-id="' + esc(it.id) + '" data-phone="' + esc(phone) + '" type="button">فتح واتساب</button>' +
        '<button class="rep-btn" data-act="wa-close" type="button">إغلاق</button>' +
      '</div>' +
    '</div>';
  }
  function waHref(p, it) {
    var raw = normTerm(p);
    if (!/^\+?[\d().-]+$/.test(raw)) return '';
    var d = raw.replace(/[^0-9]/g, '');
    var explicit = raw[0] === '+' || d.slice(0,2) === '00';
    if (raw[0] !== '+' && d.slice(0,2) === '00') d = d.slice(2);
    if (!explicit && /^[1-9]\d{7}$/.test(d)) d = '965' + d;
    if ((!explicit && !/^965[1-9]\d{7}$/.test(d)) || !/^[1-9]\d{8,14}$/.test(d)) return '';
    // Bind the local card's validated destination to the canonical draft query.
    var link = new URL(WA_DRAFT_TEMPLATE);
    link.pathname = '/' + d;
    link.searchParams.set('text', waMsgText(it));
    return link.href;
  }

  var WA_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20Zm4.5-5.9c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.7.9c-.1.2-.3.2-.5.1a6.5 6.5 0 0 1-3.2-2.8c-.1-.2 0-.4.1-.5l.6-.7c.1-.2.1-.3 0-.5l-.7-1.6c-.1-.3-.3-.3-.5-.3h-.5c-.2 0-.5.1-.7.3-.7.7-.9 1.6-.7 2.6.4 1.7 2.9 4.4 4.9 5.1 1 .3 1.9.2 2.6-.4.2-.2.3-.5.3-.7v-.5c0-.2 0-.3-.1-.4Z"/></svg>';

  // ملف جهة اتصال (.vcf): اسم الشركة عربي، والإنجليزي في اسم الشركة، والأرقام بس
  function vcardNum(p) {
    var raw = normTerm(p);
    if (!/^\+?[\d().\-\s]+$/.test(raw)) return '';
    var d = raw.replace(/[^0-9]/g, '');
    var explicit = raw.charAt(0) === '+' || d.slice(0, 2) === '00';
    if (raw.charAt(0) !== '+' && d.slice(0, 2) === '00') d = d.slice(2);
    if (!explicit && /^[1-9]\d{7}$/.test(d)) d = '965' + d;
    if (!/^[1-9]\d{7,14}$/.test(d)) return '';
    return '+' + d;
  }

  function vcardEsc(v) {
    return String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/[;,]/g, function (c2) { return '\\' + c2; }).replace(/\r?\n/g, ' ');
  }

  function saveContactVcf(it) {
    if (!it) return;
    var ar = arNameOf(it);
    var en = String(it.merchant || '').trim();
    var fn = ar || en;
    if (!fn) { toast('مفيش اسم شركة في الكارت.'); return; }
    var nums = [];
    splitPhones(it.phones || []).forEach(function (p) {
      var v = vcardNum(p);
      if (v && nums.indexOf(v) === -1) nums.push(v);
    });
    if (!nums.length) { toast('مفيش رقم تليفون في الكارت.'); return; }
    var lines = ['BEGIN:VCARD', 'VERSION:3.0', 'N:;' + vcardEsc(fn) + ';;;', 'FN:' + vcardEsc(fn)];
    if (ar && en && en !== ar) lines.push('ORG:' + vcardEsc(en));
    nums.forEach(function (n2) { lines.push('TEL;TYPE=CELL:' + n2); });
    lines.push('END:VCARD');
    var txt = lines.join('\r\n') + '\r\n';
    var blob = new Blob([txt], { type: 'text/vcard;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = (String(fn).replace(/[\\/:*?"<>|]+/g, '').slice(0, 40) || 'contact') + '.vcf';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
    toast('نزل ملف جهة الاتصال — افتحه يضيف الشركة');
  }

  function waBtn(p, it) {
    var href = waHref(p, it);
    if (!href) return '';
    return '<a class="wa" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" aria-label="فتح مسودة واتساب" title="فتح مسودة واتساب"' +
      (it && it.id ? ' data-ct="wa" data-cid="' + esc(it.id) + '"' : '') + '>' + WA_SVG + '</a>';
  }

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function esc_(v) { return esc(v); }

  /* ---------- local store (no server, no login) ---------- */

  var dbP = null;

  function openDb() {
    if (dbP) return dbP;
    dbP = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('no-idb')); return; }
      var r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
      };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error || new Error('idb')); };
    });
    return dbP;
  }

  function idbGet(key) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var g = tx.objectStore(DB_STORE).get(key);
        g.onsuccess = function () { resolve(g.result || null); };
        g.onerror = function () { reject(g.error); };
      });
    });
  }

  function idbSet(key, val) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(val, key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function lsGet() {
    try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; }
  }
  function lsSet(v) {
    try { localStorage.setItem(LS, JSON.stringify(v)); return true; } catch (e) { return false; }
  }

  function payloadNow() {
    return {
      v: 1,
      items: S.items || [],
      areas: S.areas || {},
      shifts: S.shifts || {},
      rot: S.rot || null,
      sessions: S.sessions || [],
      notifs: S.notifs || [],
      savedAt: Date.now(),
      lastBackup: S.lastBackup || 0,
      mergeUndo: S.mergeUndo || null,
      settings: S.settings || {},
      lock: S.lock || null,
      areaDays: S.areaDays || {},
      nbaLog: S.nbaLog || {},
      nbaRolledOn: S.nbaRolledOn || '',
      nbaLastMove: S.nbaLastMove || null,
      undo: (S.undoStack || []).slice(-10),
      redo: (S.redoStack || []).slice(-10)
    };
  }

  function isReplacement(it) { return it && (it.replacement === true || it.replacement === 'true'); }
  function oldReceived(it) { return isReplacement(it) && Number.isFinite(Number(it.oldReceivedAt)) && Number(it.oldReceivedAt) > 0; }
  function replacementBlocked(it) { return isReplacement(it) && !oldReceived(it); }
  function replacementSafe(it) {
    if (isReplacement(it)) {
      if (it.kind !== 'new') it = Object.assign({}, it, { kind:'new' });
      if (!it.returned && replacementBlocked(it) && (it.state === 'done' || it.doneAt)) it = Object.assign({}, it, { state:it.state === 'done' ? '' : it.state, doneAt:0 });
    }
    return it;
  }
  function replacementPrompt(it) {
    S.replacementAsk = { id:it.id };
    render();
  }
  function replacementConfirmHtml() {
    if (!S.replacementAsk) return '';
    var id = S.replacementAsk.id;
    var it = S.items.find(function (x) { return x.id === id; });
    if (!replacementBlocked(it)) return '';
    return '<div class="la-mask"><section class="la rpl-dialog" role="dialog" aria-modal="true" aria-labelledby="rpl-title">' +
      '<div class="rpl-chip">تبديل جهاز</div><div class="la-name" id="rpl-title">استلمت الجهاز القديم؟</div>' +
      '<div class="rpl-name" dir="auto">' + esc(dispName(it)) + '</div>' +
      (oldTermOf(it) ? '<div class="rpl-old">الجهاز القديم: <bdi dir="ltr">' + esc(oldTermOf(it)) + '</bdi></div>' : '') +
      '<p>الكارت ده استبدال — لازم تأكد إن الجهاز القديم رجع لك قبل ما تقفله.</p>' +
      '<div class="la-acts"><button class="rep-btn primary" data-act="replacement-confirm" type="button">استلمت الجهاز القديم</button>' +
      '<button class="rep-btn" data-act="replacement-cancel" type="button">لسه، سيبه مفتوح</button></div></section></div>';
  }

  function storeSave() {
    if (S.items.some(function (it) { return !it.returned && replacementBlocked(it) && it.state === 'done'; })) return Promise.reject(new Error('old-device-receipt-required'));
    if (DEMO) return Promise.resolve(true);
    var p = payloadNow();
    return idbSet(DB_KEY, p).then(function () {
      lsSet(p);
      return true;
    }).catch(function () {
      if (!lsSet(p)) throw new Error('save');
      return true;
    });
  }

  function storeLoad() {
    if (DEMO) return Promise.resolve(null);
    return idbGet(DB_KEY).catch(function () { return null; }).then(function (rec) {
      return rec || lsGet();
    });
  }

  // a card whose day sits later than the day it actually arrived on was pushed forward by an
  // old edit; put it back on its arrival day. The 3h gap keeps a card entered just after
  // midnight (arrival 23:5x the night before) exactly where he put it.
  function fixPushedDates() {
    var n = 0;
    S.items = S.items.map(function (x) {
      // الكارت المترحّل بيوم جديد مقصود: مايترجعش ليوم وصوله تاني
      if (x && (x.carriedFrom || x.deferTo)) return x;
      var arr = Number(x.arrivedAt) || 0;
      if (!arr) return x;
      var arrDay = isoDateKwt(arr);
      var cur = String(x.date || '');
      if (!arrDay || !cur || cur <= arrDay) return x;
      var dayStart = parseKwt(cur, '00:00') || 0;
      if (!dayStart || (dayStart - arr) < 3 * 3600 * 1000) return x;
      n++;
      return Object.assign({}, x, { date: arrDay });
    });
    return n;
  }

  // ملاحظة قديمة بتقول «جهازين» والكارت فيه عدد أجهزة مختلف: النص يتظبط على العدد الحقيقي
  function deviceCountWord(c) {
    return devWord(c);   // نفس صياغة شيبس عدد الأجهزة على الكارت
  }

  function fixDeviceWords() {
    var n = 0;
    S.items = (S.items || []).map(function (x) {
      if (!x) return x;
      var c = termList(x).length;
      if (!c) return x;
      var want = deviceCountWord(c);
      var changed = false;
      var fix = function (txt) {
        return String(txt == null ? '' : txt).replace(/جهازين|جهاز واحد/g, function (m) {
          if (m === want) return m;
          changed = true;
          return want;
        });
      };
      var notes = fix(x.notes);
      var logs = x.logs;
      if (Array.isArray(logs) && logs.length) {
        logs = logs.map(function (l) {
          if (!l || typeof l.text !== 'string') return l;
          var t2 = fix(l.text);
          return t2 === l.text ? l : Object.assign({}, l, { text: t2 });
        });
      }
      if (!changed) return x;
      n++;
      var o = Object.assign({}, x, { notes: notes });
      if (logs) o.logs = logs;
      return o;
    });
    return n;
  }

  // كروت اتعملت من «فولت تاني بنفس البيانات» وطلعت نوعها غلط: تتصلح لفولت مرة واحدة
  function fixVoltCopyKinds() {
    var n = 0;
    S.items = (S.items || []).map(function (x) {
      if (!x || !Array.isArray(x.logs)) return x;
      var fromCopy = x.logs.some(function (l) { return String(l && l.text || '').indexOf('فولت تاني بنفس بيانات') !== -1; });
      if (!fromCopy) return x;
      if (rawKindOf(x) === 'volt' && !isReplacement(x)) return x;
      n++;
      return Object.assign({}, x, {
        kind: 'volt',
        replacement: false,
        flow: '',
        originType: 'volt',
        originDate: String(x.originDate || x.date || ''),
        logs: x.logs.concat([{ id: uid(), at: Date.now(), text: 'اتصلح نوع الكارت: فولت' }])
      });
    });
    return n;
  }

  function migrateStates() {
    var n = fixPushedDates();
    n += fixDeviceWords();
    n += fixVoltCopyKinds();
    n += reconcileDoneDays(S.items);   // يوم الإخلاص بيتختم على الكارت مرة واحدة
    var now = Date.now();
    // تقرير الشهر بقى للمستخدم نفسه — رقم المدير اللي اتخزن بيتشال
    if (S.settings && S.settings.managerPhone) { delete S.settings.managerPhone; n++; }
    // فترات الشغل القديمة {start,end} بقت {leave, arrive, breaks, end}
    S.sessions = (S.sessions || []).map(function (x) {
      if (!x || typeof x !== 'object') return x;
      if (x.leave || x.arrive || x.breaks) return x;
      if (!Number(x.start)) return x;
      return { id: x.id || uid(), leave: 0, arrive: Number(x.start) || 0, breaks: [], end: Number(x.end) || 0 };
    });
    S.items = S.items.map(function (x) {
      // أرقام أجهزة مكررة اتخزنت قبل كده: تتشال مرة واحدة مع الحفاظ على الترتيب
      if (x && Array.isArray(x.terminals) && x.terminals.length) {
        var tl = termList(x);
        if (tl.length && JSON.stringify(tl) !== JSON.stringify(x.terminals)) {
          n++;
          x = Object.assign({}, x, { terminals: tl, terminal: tl[0] });
        }
      }
      // done items with no stored completion time: keep the best guess we have, once,
      // so later edits can never move the card to another day
      if ((x.state === 'done') && !Number(x.doneAt) && !Number(x.completedAt) && !Number(x.finishedAt)) {
        var guess = Number(x.arrivedAt) || Number(x.createdAt) || Number(x.updatedAt) || 0;
        if (guess) { n++; x = Object.assign({}, x, { doneAt: guess }); }
      }
      var st = x.state || '';
      if (st !== 'post' && st !== 'noans') return x;
      var lbl = st === 'post' ? 'مؤجل' : 'لم يرد العميل';
      var logs = normLogs(x, x.arrivedAt || now);
      logs = logs.concat([{ id: uid(), at: now, text: 'كانت حالته: ' + lbl }]);
      n++;
      return Object.assign({}, x, { state: 'wait', logs: logs, defer: '', updatedAt: now });
    });
    return n;
  }

  // كروت قديمة اتسجلت قبل التحديث: نكمّل أصل الكارت ووقت التحويل من سجل الملاحظات
  function originFix(items) {
    var changed = false;
    (items || []).forEach(function (it) {
      if (!it) return;
      if (!Number(it.clockAt) || !Number(it.convertedAt)) {
        var convL = (Array.isArray(it.logs) ? it.logs : []).filter(function (l2) {
          return /اتحوّل من|تحويل إلى أبروف|NBA إلى أبروف/.test(String(l2 && l2.text || ''));
        }).sort(function (a, b) { return (Number(b && b.at) || 0) - (Number(a && a.at) || 0); })[0];
        if (convL && convL.at) {
          if (!Number(it.clockAt)) { it.clockAt = Number(convL.at) || 0; changed = true; }
          if (!Number(it.convertedAt)) { it.convertedAt = Number(convL.at) || 0; changed = true; }
        }
      }
      if (!String(it.originType || '').trim()) { it.originType = kindOf(it); changed = true; }
      if (!String(it.originDate || '').trim()) { it.originDate = String(it.date || ''); changed = true; }
      // كل كارت لازم يكون عليه وقت تسجيل — اللي فاضي بناخد وقت دخوله
      if (!String(it.at || '').trim()) {
        var st0 = Number(it.createdAt) || Number(it.arrivedAt) || 0;
        if (st0) { it.at = hhmm(st0); it.atAuto = true; changed = true; }
      }
    });
    return changed;
  }

  function applyRecord(rec) {
    var items = (rec && Array.isArray(rec.items)) ? rec.items : null;
    S.areas = normAreasMap(rec && rec.areas);
    S.rot = normRot(rec && rec.rot);
    S.shifts = (rec && rec.shifts && typeof rec.shifts === 'object') ? rec.shifts : {};
    S.sessions = (rec && Array.isArray(rec.sessions)) ? rec.sessions : [];
    S.notifs = (rec && Array.isArray(rec.notifs)) ? rec.notifs.filter(function (x) { return x && x.id; }) : [];
    S.lastBackup = (rec && Number(rec.lastBackup)) || 0;
    S.settings = (rec && rec.settings && typeof rec.settings === 'object') ? rec.settings : {};
    S.lock = (rec && rec.lock && typeof rec.lock === 'object') ? rec.lock : null;
    S.nbaLog = (rec && rec.nbaLog && typeof rec.nbaLog === 'object') ? rec.nbaLog : {};
    S.areaDays = (rec && rec.areaDays && typeof rec.areaDays === 'object') ? rec.areaDays : {};
    S.nbaRolledOn = (rec && String(rec.nbaRolledOn || '')) || '';
    S.nbaLastMove = (rec && rec.nbaLastMove && typeof rec.nbaLastMove === 'object') ? rec.nbaLastMove : null;
    if (S.lock && S.lock.on) {
      S.locked = true;
      // لو الصفحة اتعملها تحديث تلقائي من السيرفس وركر في نفس اللحظة، مانقفلش تاني فورًا
      try {
        var ua = Number(sessionStorage.getItem('installs.updatedAt') || 0);
        if (ua && (Date.now() - ua) < 8000) { S.locked = false; sessionStorage.removeItem('installs.updatedAt'); }
      } catch (e) {}
    }
    S.settings.reportEmail = S.settings.reportEmail || 'm.solyman1991@yahoo.com';
    S.undoStack = (rec && Array.isArray(rec.undo)) ? rec.undo.slice(-10) : [];
    S.redoStack = (rec && Array.isArray(rec.redo)) ? rec.redo.slice(-10) : [];
    var mu = (rec && rec.mergeUndo && Array.isArray(rec.mergeUndo.items) && rec.mergeUndo.items.length) ? rec.mergeUndo : null;
    S.mergeUndo = (mu && (!mu.at || (Date.now() - Number(mu.at)) < 86400000)) ? mu : null;
    S.items = (items || []).filter(function (x) { return x && typeof x === 'object'; }).map(replacementSafe);
    // كروت الفولت القديمة اللي اسم الشركة فيها فاضي: نكتبه من نفس بياناتها أو من كارت قديم — من غير تخمين
    var namedNow = 0;
    (S.items || []).forEach(function (it) {
      if (rawKindOf(it) !== 'volt') return;
      if (String(it.merchant || '').trim()) return;
      var nm0 = nameLookup(it);
      if (nm0) { it.merchant = nm0; namedNow++; }
    });
    if (namedNow) storeSave().catch(function () {});
    // ملاحظات جاهزة اتغيّر اسمها: نرحّل النص المحفوظ للاسم الجديد
    var renamed = 0;
    (S.items || []).forEach(function (it) {
      (it.logs || []).forEach(function (l) {
        if (l && NOTE_RENAMES[l.text]) { l.text = NOTE_RENAMES[l.text]; renamed++; }
      });
    });
    if (renamed) storeSave().catch(function () {});
    var orgCh = originFix(S.items);
    if (migrateStates() || orgCh) storeSave().catch(function () {});
  }

  /* ---------- data mutations ---------- */

  function snapNow() {
    return JSON.parse(JSON.stringify({
      at: Date.now(),
      items: S.items || [], areas: S.areas || {}, shifts: S.shifts || {}, sessions: S.sessions || []
    }));
  }

  function applySnap(snap) {
    S.items = (snap.items || []).map(replacementSafe);
    S.areas = snap.areas || {};
    S.shifts = snap.shifts || {};
    S.sessions = snap.sessions || [];
  }

  function pushUndo() {
    try {
      var snap = snapNow();
      S.undoStack = (S.undoStack || []).slice(-9);
      S.undoStack.push(snap);
      S.redoStack = [];                 // أي حركة جديدة بتلغي الإعادة
      S.undoBar = Date.now();
    } catch (e) {}
  }

  function undoLast() {
    if (!S.undoStack || !S.undoStack.length) { S.notice = 'مفيش حركة ترجعها.'; render(); return; }
    var snap = S.undoStack.pop();
    try {
      S.redoStack = (S.redoStack || []).slice(-9);
      S.redoStack.push(snapNow());
    } catch (e) {}
    applySnap(snap);
    S.undoBar = null;
    S.notice = 'رجعت آخر حركة زي ما كانت.';
    render();
    storeSave().catch(function () { S.notice = 'مش عارف أحفظ التراجع.'; render(); });
  }

  function redoLast() {
    if (!S.redoStack || !S.redoStack.length) { S.notice = 'مفيش حاجة تتعدّل.'; render(); return; }
    var snap = S.redoStack.pop();
    try {
      S.undoStack = (S.undoStack || []).slice(-9);
      S.undoStack.push(snapNow());
    } catch (e) {}
    applySnap(snap);
    S.undoBar = null;
    S.notice = 'رجّعت الحركة اللي اتلغت.';
    render();
    storeSave().catch(function () { S.notice = 'مش عارف أحفظ الإعادة.'; render(); });
  }

  // مواعيد التنبيه لكل كارت مفتوح — بتتسلّم لتطبيق الأندرويد عشان ينبه من بره
  function alertSchedule() {
    var out = [];
    (S.items || []).forEach(function (it) {
      if (!it || (it.state || '') === 'cancel') return;
      if (doneAtOf(it)) return;
      var dl = deadlineOf(it);
      if (dl == null) return;
      if (dl < Date.now() - 6 * 3600000) return;
      out.push({
        id: String(it.id),
        at: Number(dl),
        name: String(it.merchant || '').trim() || 'بدون اسم',
        term: (termList(it)[0] || ''),
        kind: kindLabel(kindOf(it)),
        ref: String(it.faultNo || it.ref || '')
      });
    });
    return out;
  }

  function pushAlertsToApp() {
    try {
      if (window.AndroidKNET && window.AndroidKNET.scheduleAlerts) {
        window.AndroidKNET.scheduleAlerts(JSON.stringify(alertSchedule()));
      }
    } catch (e) {}
  }

  function commit(nextItems, opts) {
    if (!(opts && opts.allowReplacementDone) && nextItems.some(function (it) { return replacementBlocked(it) && it.state === 'done'; })) {
      var badRpl = nextItems.filter(function (it) { return replacementBlocked(it) && it.state === 'done'; })[0];
      // بدل التوست المبهم: نفتح بطاقة التأكيد اللي فيها زرار «استلمت الجهاز القديم»
      if (badRpl) S.replacementAsk = { id: badRpl.id };
      toast('لسه مستني تأكيد استلام الجهاز القديم');
      render();
      return Promise.reject(new Error('old-device-receipt-required'));
    }
    var prev = S.items;
    pushUndo();
    reconcileDoneDays(nextItems);   // أي كارت بيتقفل دلوقتي بياخد يومه على طول
    S.items = nextItems;
    render();
    return storeSave().then(function () {
      S.notice = '';
      render();
      pushAlertsToApp();
    }).catch(function (e) {
      S.items = prev;
      S.notice = 'مش عارف أحفظ على الجهاز. المساحة ممكن تكون امتلأت.';
      render();
      throw e;
    });
  }

  function addItems(newItems, opts) {
    var ids = {};
    S.items.forEach(function (x) { if (x.id) ids[x.id] = 1; });
    var add = newItems.filter(function (x) { return x && (!x.id || !ids[x.id]); });
    if (!add.length) return Promise.resolve();
    // كارت جديد بطلب جديد لازم يفضل كارت لوحده — من غير أي دمج
    if (opts && opts.noMerge) return commit(S.items.concat(add));
    // نفس الطلب بنفس الجهاز: يتحدّث الكارت الموجود بدل ما يتكرر جهاز تاني
    var merged = S.items.slice();
    var keep = [];
    add.forEach(function (inc) {
      var incTerms = termList(inc);
      var incRef = String(inc.ref || inc.faultNo || '').trim();
      var hit = null;
      for (var i = 0; i < merged.length; i++) {
        var cur = merged[i];
        if (kindOf(cur) !== kindOf(inc)) continue;
        // نفس اليوم بس: نفس الطلب في يوم تاني = كارت جديد، والكارت القديم بيفضل زي ما هو
        if (String(cur.date || '') !== String(inc.date || '')) continue;
        if (!termList(cur).some(function (t) { return incTerms.indexOf(t) !== -1; })) continue;
        var curRef = String(cur.ref || cur.faultNo || '').trim();
        if (incRef && curRef && incRef !== curRef) continue;
        hit = cur;
        break;
      }
      if (hit) merged[merged.indexOf(hit)] = mergeItemInto(JSON.parse(JSON.stringify(hit)), inc);
      else keep.push(inc);
    });
    return commit(merged.concat(keep));
  }

  function updateItem(id, patch, opts) {
    var before = S.items.filter(function (x) { return x.id === id; })[0];
    var wasDone = !!(before && ((before.state || '') === 'done' || doneAtOf(before)));
    var p = Object.assign({}, patch, { id: id, updatedAt: Date.now() });
    // دخول نيّد بنك أبروف لازم يتسجل وقته عشان إنجازات اليوم تتحسب في يومه الصح
    if (before && p.needsBank === true && !before.needsBank && p.stageAt === undefined) p.stageAt = Date.now();
    return commit(S.items.map(function (x) { return x.id === id ? Object.assign({}, x, p) : x; }), opts).then(function (res) {
      var after = S.items.filter(function (x) { return x.id === id; })[0];
      var nowDone = !!(after && (after.state || '') === 'done');
      if (nowDone && !wasDone) afterFinish(after, 'خلصت');
      return res;
    });
  }

  function deleteItem(id) {
    return commit(S.items.filter(function (x) { return x.id !== id; }));
  }

  /* ---------- إضافة من لينك (?add=base64url) ---------- */
  function cleanNewUrl() {
    try {
      if (/^#new\?/.test(String(location.hash || ''))) history.replaceState(null, '', location.pathname + location.search);
    } catch (e) {}
  }
  function cleanAddUrl() {
    try {
      var u = new URL(location.href);
      u.searchParams.delete('add');
      u.searchParams.delete('note');
      if (/^#(kadd|knote)=/.test(u.hash)) u.hash = '';
      history.replaceState(null, '', u.pathname + (u.search || '') + (u.hash || ''));
    } catch (e) {}
  }

  /* ---------- لينك جاهز يفتح كارت الفولت متعبّى: #new?pf=..&tid=..&bank=.. ---------- */
  function normVoltNo(v) {
    var s2 = String(v == null ? '' : v).trim()
      .replace(/^[\s:：,،;；\-–—|·•*_]+/, '')
      .replace(/[\s:：,،;；|·•*_\-–—]+$/, '')
      .replace(/\s+/g, '');
    // حرف الـI في آخر رقم الفولت بيتقرا «1» في الصور — بنرجّعه I
    if (/^\d{8}1$/.test(s2)) s2 = s2.slice(0, -1) + 'I';
    return s2;
  }
  function readNewLink() {
    var m = String(location.hash || '').match(/^#new\?(.*)$/);
    if (!m) return null;
    var p = {};
    m[1].split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      var k = i < 0 ? kv : kv.slice(0, i);
      var v = i < 0 ? '' : kv.slice(i + 1);
      try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) {}
      if (k) p[k] = v;
    });
    return p;
  }
  // قراءة لينك ملزوق (لينك كامل، أو الجزء اللي بعد #kadd=، أو JSON خام)
  function linkPayloadFromText(txt) {
    var s = String(txt || '').trim();
    if (!s) return null;
    var m = s.match(/(?:k?add)=([A-Za-z0-9_\-+/=]+)/);
    var b64 = m ? m[1] : '';
    if (!b64 && /^[A-Za-z0-9_\-+/=]{40,}$/.test(s) && !/[{}]/.test(s)) b64 = s;
    if (b64) {
      try {
        var t = b64.replace(/-/g, '+').replace(/_/g, '/');
        while (t.length % 4) t += '=';
        var bin = atob(t);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return JSON.parse(new TextDecoder('utf-8').decode(bytes));
      } catch (e) {}
    }
    if (/^[\[{]/.test(s)) {
      try { return JSON.parse(s); } catch (e2) {}
    }
    return null;
  }

  function plRead(quiet) {
    if (!(navigator.clipboard && navigator.clipboard.readText)) {
      if (!quiet) { S.pasteLinkErr = 'المتصفح مش سامح يقرا الحافظة — الزق اللينك في الخانة بإيدك.'; renderSheet(); }
      return;
    }
    navigator.clipboard.readText().then(function (t) {
      var txt = String(t || '').trim();
      if (!txt) {
        if (!quiet) { S.pasteLinkErr = 'الحافظة فاضية — انسخ اللينك الأول وجرب تاني.'; renderSheet(); }
        return;
      }
      S.pasteLinkText = txt;
      S.pasteLinkErr = '';
      renderSheet();
      var e2 = document.getElementById('pltext');
      if (e2) e2.value = txt;
    }).catch(function () {
      if (!quiet) { S.pasteLinkErr = 'المتصفح مش سامح يقرا الحافظة — الزق اللينك في الخانة بإيدك.'; renderSheet(); }
    });
  }

  function viewPasteLink() {
    var txt = S.pasteLinkText || '';
    return '<div class="sheet-bg" data-act="sheet-close"></div>' +
      '<div class="sheet" role="dialog" aria-modal="true">' +
        '<div class="sheet-h"><div class="sheet-t">لصق لينك</div>' +
          '<button class="ico" data-act="sheet-close" type="button" aria-label="إغلاق">✕</button></div>' +
        '<div class="sheet-b">' +
          '<div class="kn-fb-h">الصق اللينك اللي جالك (يبدأ بـ knet-work/#kadd=) أو الـJSON نفسه، وبعدها «اقرا اللينك».</div>' +
          '<textarea class="kn-ta" id="pltext" rows="5" dir="ltr" spellcheck="false" autocomplete="off" placeholder="https://mohmedsolyman2023-del.github.io/knet-work/#kadd=...">' + esc(txt) + '</textarea>' +
          '<div class="pl-acts">' +
            '<button class="rep-btn" data-act="pl-read" type="button">الصق من الحافظة</button>' +
            '<button class="rep-btn primary" data-act="pl-go" type="button">اقرا اللينك</button>' +
          '</div>' +
          '<div class="qk-err" id="pl-err">' + esc(S.pasteLinkErr || '') + '</div>' +
        '</div>' +
      '</div>';
  }

  function applyNewLink() {
    var p = readNewLink();
    if (!p) return false;
    var key = JSON.stringify(p);
    if (S.newLinkKey === key) return false;
    S.newLinkKey = key;
    var k = String(p.t || 'volt').toLowerCase();
    var kind = (k === 'new' || k === 'approve' || k === 'remove') ? k : 'volt';
    var pf = normVoltNo(p.pf || '');
    var tel = cleanPhones(p.tel || '');
    S.quickOpen = true;
    S.knetFallback = false;
    S.quickErr = ''; S.quickErrField = '';
    S.quickDraft = {
      kind: kind, knet: true, fromLink: true, kindEdited: true,
      name: tidyText(p.name || ''),
      nameAr: tidyText(p.namear || ''),
      ref: pf, faultNo: pf,
      terminals: String(p.tid || '').split(/[,\s]+/).filter(Boolean).join(', '),
      bank: tidyText(p.bank || ''),
      merchantNo: tidyText(p.mid || ''),
      issue: tidyText(p.fault || ''),
      caller: tidyText(p.contact || ''),
      phones: tel,
      lang: tidyText(p.lang || ''),
      by: tidyText(p.by || ''),
      place: tidyText(p.place || ''),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) ? String(p.date) : todayISO(),
      at: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(p.at || '')) ? String(p.at) : ''
    };
    S.notice = '';
    if (!S.quickDraft.nameAr && S.quickDraft.name) {
      var sgL = arSuggest({ name: S.quickDraft.name, merchantNo: S.quickDraft.merchantNo, terminals: S.quickDraft.terminals, ref: S.quickDraft.ref });
      if (sgL.ar) { S.quickDraft.nameAr = sgL.ar; S.quickDraft.nameArSuggested = true; }
    }
    cleanNewUrl();
    render();
    return true;
  }
  // لينك جاهز من بيانات كارت موجود
  function voltLinkOf(it) {
    var q = [];
    var add = function (k, v) { v = String(v == null ? '' : v).trim(); if (v) q.push(k + '=' + encodeURIComponent(v)); };
    add('t', kindOf(it));
    add('pf', it.faultNo || it.ref);
    add('mid', it.merchantNo);
    add('tid', termList(it).join(','));
    add('bank', it.bank);
    add('name', it.merchant);
    add('fault', it.issue);
    add('contact', it.caller);
    add('tel', it.contact || (Array.isArray(it.phones) ? it.phones.join(',') : it.phones));
    add('lang', it.lang);
    add('place', it.place);
    add('date', it.date);
    return location.origin + location.pathname + '#new?' + q.join('&');
  }

  // مشاركة من برة (share_target): السيرفس وركر بياخد الـPOST ويحفظ النص في كاش مؤقت،
  // فمفيش أي نص شغل بيظهر في اللينك أو في هيستوري المتصفح — اللينك فيه ?shared=1 بس.
  var SHARE_CACHE = 'knet-share', SHARE_KEY = '/__share';
  function readSharedPayload() {
    if (!('caches' in window)) return Promise.resolve(null);
    return caches.open(SHARE_CACHE).then(function (c) {
      return c.match(SHARE_KEY).then(function (r) {
        if (!r) return null;
        return r.json().then(function (p) {
          return c.delete(SHARE_KEY).then(function () { return p; }).catch(function () { return p; });
        }).catch(function () { return null; });
      });
    }).catch(function () { return null; });
  }

  function applyShareLink(p) {
    if (!p || (!p.text && !p.title)) return false;
    var key = JSON.stringify(p);
    if (S.shareKey === key) return false;
    S.shareKey = key;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
    var txt = String(p.text || '').trim();
    var ttl = String(p.title || '').trim();
    var all = (txt + ' ' + String(p.url || '')).trim();
    var pf = (all.match(/(?:PF-?\d{3,6}|\b\d{8}I\b|\b0\d{5}\b)/) || [''])[0];
    var name = (ttl || txt.split(/\n/)[0] || '').replace(/\s+/g, ' ').trim().slice(0, 70);
    if (name === pf) name = '';
    S.quickOpen = true;
    S.knetFallback = false;
    S.quickErr = ''; S.quickErrField = '';
    S.quickDraft = {
      kind: 'volt', knet: true, fromShare: true,
      name: tidyText(name), nameAr: '',
      ref: normVoltNo(pf), faultNo: normVoltNo(pf),
      terminals: '', bank: '', merchantNo: '', issue: '', caller: '', phones: '',
      lang: '', by: '', place: '',
      notes: txt.slice(0, 400),
      date: todayISO(), at: ''
    };
    S.notice = 'الكارت اتفتح متعبّى من المشاركة — راجعه واحفظه.';
    render();
    return true;
  }

  // تحويل أي payload (من لينك أو JSON ملزوق) لكارت مراجعة
  function linkDraftOf(o) {
    if (Array.isArray(o)) o = o[0];
    if (o && Array.isArray(o.items)) o = o.items[0];
    if (!o || typeof o !== 'object') return null;
    try {
      var k = String(o.kind || '').toLowerCase().trim();
      var kind = '';
      if (k === 'new' || k === 'تركيب' || k === 'تراكيب') kind = 'new';
      else if (k === 'volt' || k === 'فولت') kind = 'volt';
      else if (k === 'approve' || k === 'أبروف' || k === 'approv') kind = 'approve';
      else if (k === 'remove' || k === 'ريموفال') kind = 'remove';
      var d = {
        kind: kind || knetKindOf({ faultType: String(o.issue || ''), opStatus: String(o.opStatus || '') }),
        merchant: String(o.merchant || o.name || '').trim(),
        nameAr: String(o.nameAr || o.name_ar || '').trim(),
        terminal: (function () {
          var t = o.terminals != null ? o.terminals : (o.terminal != null ? o.terminal : o.device);
          if (Array.isArray(t)) return t.map(function (x) { return String(x).trim(); }).filter(Boolean).join(',');
          return String(t == null ? '' : t).trim();
        })(),
        faultNo: String(o.faultNo || o.ref || '').trim(),
        issue: tidyText(o.issue || ''),
        bank: String(o.bank || '').trim(),
        terminalType: String(o.terminalType || '').trim(),
        place: String(o.place || '').trim(),
        merchantNo: String(o.merchantNo || '').trim(),
        date: todayISO(),
        arrivedAt: 0,
        notes: tidyText(o.notes || ''),
        contact: String(o.contact || o.phone || (Array.isArray(o.phones) ? o.phones.join(', ') : (o.phones || ''))).trim(),
        at: normClock(o.at || o.time || ''),
        caller: String(o.caller || o.contactName || '').trim(),
        lang: String(o.lang || o.language || '').trim(),
        by: String(o.by || o.completedBy || '').trim(),
        opStatus: String(o.opStatus || '').trim(),
        status: String(o.status || '').trim(),
        maintenance: String(o.maintenance || '').trim(),
        technician: String(o.technician || '').trim(),
        terminalLoc: String(o.terminalLoc || '').trim(),
        oldTerminal: normTerm(o.oldTerminal || o.oldDevice || o.oldTerminals || ''),
        replacement: o.replacement === true || String(o.replacement || '').toLowerCase() === 'true',
        groupInto: String(o.groupInto || '').trim(),
        closeAt: normClock(o.closeAt || o.close_time || o.closeTime || '')
      };
      // تاريخ الورقة نفسها بيتحفظ في الملاحظات — الكارت بيتسجل بتاريخ يوم الإضافة
      var paperDate = String(o.date || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(paperDate) && paperDate !== d.date) {
        d.notes = tidyText((d.notes ? d.notes + ' · ' : '') + 'تاريخ الورقة: ' + fmtDayShort(paperDate) + ' ' + paperDate.slice(0, 4));
      }
      if (!d.merchant && !d.terminal && !d.faultNo) return null;
      return d;
    } catch (e) { return null; }
  }

  function readLinkAdd() {
    var m = String(location.search || '').match(/[?&]add=([^&#\s]+)/);
    var hm = String(location.hash || '').match(/#(?:kadd|add)=([^&#\s]+)/);
    if (!m && !hm) return null;
    try {
      var b64 = (m ? decodeURIComponent(m[1]) : hm[1]).replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var o = JSON.parse(new TextDecoder('utf-8').decode(bytes));
      if (Array.isArray(o)) o = o[0];
      if (o && Array.isArray(o.items)) o = o.items[0];
      if (!o || typeof o !== 'object') { S.linkErr = true; return null; }
      var d = linkDraftOf(o);
      if (!d) { S.linkErr = true; return null; }
      return d;
    } catch (e) { S.linkErr = true; return null; }
  }

  function linkDupList(d) {
    if (!d) return [];
    var terms = String(d.terminal || '').split(/[,\u060C\/;]+/).map(normTerm).filter(Boolean);
    var fn = String(d.faultNo || '').trim();
    var day = String(d.date || '').trim();
    var out = [];
    if (!terms.length || !fn) return out;
    (S.items || []).forEach(function (it) {
      // نفس اليوم بس: الطلب اللي في يوم تاني مش تكرار، فبيتضاف كارت جديد
      if (day && String(it.date || '') !== day) return;
      var ts = termList(it).map(normTerm);
      var itFn = String(it.faultNo || it.ref || '').trim();
      if (itFn !== fn) return;
      if (ts.some(function (t) { return terms.indexOf(t) >= 0; })) out.push(it);
    });
    return out;
  }

  function linkDupOf(d) {
    var l = linkDupList(d);
    return l.length ? l[0] : null;
  }

  function installRefs(it) {
    return [it.faultNo, it.ref].map(function (r) { return normTerm(r).toLowerCase(); }).filter(Boolean);
  }
  function installPlace(it) { return dayMergeKey({merchant:it.place || it.terminalLoc || ''}); }
  function installMerchantNo(it) { return normTerm(it.merchantNo); }
  function installUnion(item, incoming) {
    return termList({ terminals: termList(item).concat(termList(incoming)) });
  }
  // فرق بين كارت محفوظ واللينك الجاي: الأجهزة + الحقول اللي بتتغيّر
  function installDiff(it, incoming) {
    var out = [];
    var a = termList(it), b = termList(incoming);
    var na = a.map(normTerm), nb = b.map(normTerm);
    var added = b.filter(function (t) { return na.indexOf(normTerm(t)) < 0; });
    var removed = a.filter(function (t) { return nb.indexOf(normTerm(t)) < 0; });
    if (added.length || removed.length) out.push({ k: 'terminals', label: 'أرقام الأجهزة', from: a.join(', '), to: b.join(', ') });
    [['merchantNo', 'رقم التاجر'], ['bank', 'البنك'], ['place', 'المكان'], ['terminalType', 'نوع الجهاز'], ['notes', 'الملاحظات']].forEach(function (f) {
      var cur = String(it[f[0]] == null ? '' : it[f[0]]).trim();
      var inc = String(incoming[f[0]] == null ? '' : incoming[f[0]]).trim();
      if (inc && cur && inc !== cur) out.push({ k: f[0], label: f[1], from: cur, to: inc });
    });
    return out;
  }

  function installationMatches(incoming) {
    var company = dayMergeKey(incoming), terms = termList(incoming).map(normTerm);
    var refs = installRefs(incoming), place = installPlace(incoming), merchantNo = installMerchantNo(incoming);
    if (kindOf(incoming) !== 'new' || !company || !terms.length) return [];
    var groupInto = normTerm(incoming.groupInto).toLowerCase();
    if (groupInto) {
      return S.items.map(function (it) {
        if (rawKindOf(it) !== 'new' || it.state === 'cancel') return null;
        if (installRefs(it).indexOf(groupInto) < 0) return null;
        var gBlocked = (it.state === 'done' || doneAtOf(it)) ? 'الكارت اتسلّم بالفعل' : draftPatch(it) ? 'فيه تعديلات مش متحفظة على الكارت' : '';
        var gUnion = installUnion(it, incoming);
        return { it:it, blocked:gBlocked, denyNew:false, union:gUnion, added:gUnion.length - termList(it).length,
          group:true, newRefs:refs.filter(function (r, i) { return installRefs(it).indexOf(r) < 0 && refs.indexOf(r) === i; }) };
      }).filter(Boolean);
    }
    return S.items.map(function (it) {
      if (rawKindOf(it) !== 'new' || it.state === 'cancel') return null;
      var hasTerm = termList(it).some(function (n) { return terms.indexOf(normTerm(n)) >= 0; });
      var oldRefs = installRefs(it), sameRef = refs.some(function (r) { return oldRefs.indexOf(r) >= 0; });
      var sameDay = it.date === incoming.date, sameName = dayMergeKey(it) === company;
      if (!(sameDay && sameName) && !(hasTerm && sameRef)) return null;
      var oldPlace = installPlace(it), oldNo = installMerchantNo(it);
      var branchConflict = (place && oldPlace && place !== oldPlace) || (merchantNo && oldNo && merchantNo !== oldNo);
      var refConflict = refs.length && oldRefs.length && !sameRef;
      var diff = installDiff(it, incoming);
      var termsChanged = diff.some(function (x) { return x.k === 'terminals'; });
      var blocked = !sameDay ? 'الكارت في يوم تاني' : !sameName ? 'اسم الشركة مختلف' : refConflict ? 'رقم الطلب مختلف' : branchConflict ? 'بيانات الفرع مختلفة' :
        // نفس الطلب والأرقام مختلفة = تصحيح مش تكرار: بنعرض التحديث بدل المنع
        (sameRef && diff.length) ? '' :
        (it.state === 'done' || doneAtOf(it)) ? 'الكارت اتسلّم بالفعل' :
        isReplacement(it) !== isReplacement(incoming) ? 'كارت تبديل مختلف عن نوع الطلب' :
        oldReceived(it) ? 'استلام القديم متسجل بالفعل' : '';
      if (!blocked && draftPatch(it)) blocked = 'فيه تعديلات مش متحفظة على الكارت';
      var dup = (sameRef && hasTerm) || (!branchConflict && !refConflict && sameDay && sameName && (sameRef || hasTerm));
      var union = installUnion(it,incoming);
      var canUpdate = !!((sameRef && termsChanged) || (sameRef && diff.length && blocked === ''));
      return { it:it, blocked:blocked, denyNew:!!dup && !canUpdate, union:union, diff:diff, canUpdate:canUpdate,
        added:union.length-termList(it).length };
    }).filter(Boolean);
  }

  function openInstallationAppend(item, source) {
    var matches = installationMatches(item);
    if (!matches.length) return false;
    S.installAppend = { item:item, source:source, selected:'' };
    render(); return true;
  }

  /* ---------- فولت تاني بنفس بيانات كارت موجود ---------- */
  function voltCopyStart(id) {
    var it = (S.items || []).filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    S.voltCopy = { src: String(id), terms: termList(it).join(', ') };
    render();
  }

  function voltCopyHtml() {
    var st = S.voltCopy;
    if (!st) return '';
    var src = (S.items || []).filter(function (x) { return x.id === st.src; })[0];
    if (!src) return '';
    return '<div class="la-mask vc-mask"><section class="la vc" role="dialog" aria-modal="true" aria-label="فولت تاني بنفس البيانات">' +
      '<div class="la-h">فولت تاني بنفس البيانات</div>' +
      '<div class="la-name" dir="auto">' + esc(src.merchant || 'بدون اسم') + '</div>' +
      (src.nameAr ? '<div class="vc-ar" dir="auto">' + esc(src.nameAr) + '</div>' : '') +
      '<label class="fld vc-fld"><span>رقم الفولت الجديد</span>' +
        '<input class="in" id="vc-num" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="مثال 26009635"></label>' +
      '<label class="fld vc-fld"><span>رقم الجهاز</span>' +
        '<input class="in" id="vc-term" dir="ltr" autocomplete="off" value="' + esc(st.terms) + '"></label>' +
      '<label class="fld vc-fld"><span>نوع المشكلة</span>' +
        '<input class="in" id="vc-issue" autocomplete="off" placeholder="مثال Power Problem" value="' + esc(src.issue || '') + '"></label>' +
      '<div class="ia-note">الباقي بينسخ لوحده: اسم الشركة، رقم التاجر، البنك، المنطقة، التليفون، نوع الجهاز. الكارت الأصلي مش هيتغير.</div>' +
      '<div class="la-acts">' +
        '<button class="rep-btn primary" data-act="volt-copy-go" type="button">اعمل الكارت</button>' +
        '<button class="rep-btn" data-act="volt-copy-cancel" type="button">إلغاء</button>' +
      '</div>' +
    '</section></div>';
  }

  function voltCopyCreate() {
    var st = S.voltCopy;
    if (!st) return;
    var src = (S.items || []).filter(function (x) { return x.id === st.src; })[0];
    var numEl = document.getElementById('vc-num'), termEl = document.getElementById('vc-term');
    var issEl = document.getElementById('vc-issue');
    var num = String(numEl ? numEl.value : '').trim();
    var raw = String(termEl ? termEl.value : '').trim();
    var issue = String(issEl ? issEl.value : '').trim();
    if (!src) { S.voltCopy = null; render(); return; }
    if (!num) { toast('اكتب رقم الفولت الجديد.'); if (numEl) numEl.focus(); return; }
    var low = num.toLowerCase();
    var dup = (S.items || []).filter(function (x) {
      return String(x.faultNo || x.ref || '').trim().toLowerCase() === low;
    })[0];
    if (dup) { toast('فيه كارت بالرقم ' + num + ' بالفعل.'); return; }
    var terms = raw.split(/[,\u060C\s\/]+/).map(normTerm).filter(Boolean);
    var obj = {
      kind: 'volt', date: todayISO(), state: '', needsBank: false, flow: '',
      merchant: src.merchant, nameAr: src.nameAr, merchantNo: src.merchantNo, bank: src.bank,
      place: src.place, terminalLoc: src.terminalLoc, phones: (src.phones || []).slice(),
      terminalType: src.terminalType, maintenance: src.maintenance, technician: src.technician,
      lang: src.lang, source: src.source, caller: src.caller, issue: issue,
      faultNo: num, ref: num, terminals: terms, terminal: terms[0] || '',
      at: hhmm(Date.now()), notes: '',
      logs: [{ id: uid(), at: Date.now(), text: 'فولت تاني بنفس بيانات الكارت ' + (src.faultNo || src.ref || '') }]
    };
    obj.id = uid(); obj.createdAt = Date.now(); obj.clockAt = obj.createdAt;
    obj.originType = 'volt'; obj.originDate = obj.date;
    S.voltCopy = null;
    S.openId = obj.id; S.openChildId = null; S.tab = 'all'; S.q = ''; S.viewDate = '';
    render();
    addItems([obj], { noMerge: true }).then(function () {
      var saved = (S.items || []).filter(function (x) { return x.id === obj.id; })[0];
      render();
      if (!saved) { toast('الكارت ما اتحفظش — جرّب تاني.'); return; }
      toast('اتعمل كارت فولت جديد · ' + num + ' — اتحفظ ✓');
    }).catch(function () { render(); toast('مش عارف أحفظ الكارت — جرّب تاني.'); });
  }

  function installationAppendHtml() {
    var st = S.installAppend;
    if (!st) return '';
    var matches = installationMatches(st.item), selected = matches.find(function (r) { return r.it.id === st.selected && !r.blocked; });
    var canNew = !matches.some(function (r){return r.denyNew;});
    var rows = matches.map(function (r) {
      var it = r.it;
      var meta = [it.place || it.terminalLoc, it.merchantNo && 'تاجر ' + it.merchantNo, (it.faultNo || it.ref) && 'طلب ' + (it.faultNo || it.ref), fmtDayShort(it.date), it.bank].filter(Boolean).join(' · ');
      if (r.group) meta = 'طلب ' + (it.faultNo || it.ref) + ' · ' + termList(it).length + ' أجهزة · ' + (it.merchant || '');
      return '<div class="ia-row' + (selected === r ? ' ia-on' : '') + '">' +
        '<b dir="auto">' + esc(it.merchant || 'بدون اسم') + '</b>' +
        '<span>' + esc(meta || 'الفرع مش مسجل') + '</span>' +
        '<bdi dir="ltr">' + esc(termList(it).join(', ')) + '</bdi>' +
        ((r.diff && r.diff.length) ? '<div class="ia-diff">' + r.diff.map(function (d2) {
          return '<div class="ia-diff-r"><span class="ia-diff-k">' + esc(d2.label) + '</span>' +
            '<span class="ia-diff-v" dir="auto"><s>' + esc(d2.from) + '</s> \u2190 ' + esc(d2.to) + '</span></div>';
        }).join('') + '</div>' : '') +
        (r.canUpdate
          ? '<button class="ip-btn ia-upd" data-act="ia-update" data-id="' + esc(it.id) + '" type="button">تحديث الكارت</button>'
          : (r.blocked ? '<div class="ia-block">' + esc(r.blocked) + '</div>' :
            '<button class="ip-btn' + (selected === r ? ' on' : '') + '" data-act="ia-pick" data-id="' + esc(it.id) + '" type="button">' +
             (selected === r ? 'الكارت المختار' : 'اختار الكارت ده') + '</button>')) + '</div>';
    }).join('');
    return '<div class="la-mask ia-mask"><section class="la" role="dialog" aria-modal="true" aria-label="أضف على تركيب موجود">' +
      '<div class="la-h">إضافة أجهزة للتركيب</div><div class="la-name" dir="auto">' + esc(st.item.merchant) + '</div>' +
      '<div class="ia-note">راجع الفرع ورقم الطلب قبل اختيار الكارت.</div>' +
      '<div class="ia-incoming">الأرقام في الطلب: <bdi dir="ltr">' + esc(termList(st.item).join(', ')) + '</bdi></div>' +
      '<div class="ip-row ia-list">' + rows + '</div>' +
      (selected ? '<div class="ia-note">' + (selected.group
        ? 'الطلب ' + esc(selected.newRefs.join(' / ') || '') + ' هيتسجل في ملاحظات الكارت، والطلب ' + esc(selected.it.faultNo || selected.it.ref || '') + ' بيفضل زي ما هو. بعد الإضافة: ' + selected.union.length + ' أجهزة.'
        : selected.added ? 'بعد الإضافة: ' + selected.union.length + ' أجهزة. الأرقام الموجودة مش هتتكرر.' : 'الأرقام دي موجودة بالفعل. مفيش حاجة جديدة تتحفظ.') + '</div>' : '') +
      (selected && selected.group && selected.added ? '<label class="rpl-option"><input type="checkbox" id="ia-group-ok" data-act="ia-group-ok"' + (st.groupOk ? ' checked' : '') + '>أكد إن الطلب ' + esc(selected.newRefs.join(' / ') || '') + ' يتحفظ كطلب تاني على نفس الكارت</label>' : '') +
      '<div class="la-acts"><button class="rep-btn primary" data-act="ia-add" type="button"' + (selected && selected.added && !st.busy && (!selected.group || st.groupOk) ? '' : ' disabled') + '>ضيف للكارت</button>' +
      '<button class="rep-btn" data-act="ia-back" type="button"' + (st.busy ? ' disabled' : '') + '>رجوع</button></div>' +
      (canNew ? '<button class="ip-btn ia-new" data-act="ia-new" type="button"' + (st.busy ? ' disabled' : '') + '>ده طلب مختلف، احفظ كارت جديد</button>' : '') +
      '</section></div>';
  }

  function finishInstallationAppend(st, it) {
    S.installAppend = null;
    if (st.source === 'link') { S.linkAdd = null; cleanAddUrl(); }
    else { S.quickOpen = false; S.quickDraft = null; clearQuickPhoto(); }
    S.viewDate = it.date === todayISO() ? '' : it.date;
    S.openId = it.id; S.openChildId = null; S.tab = 'all'; S.q = '';
    render(); toast('الكارت فيه دلوقتي ' + devWord(termList(it).length));
  }

  /* ---------- ملاحظات على كروت موجودة (?note=base64url) ---------- */
  function readNoteAdd() {
    var m = String(location.search || '').match(/[?&]note=([^&]+)/);
    var hm = String(location.hash || '').match(/^#knote=(.+)$/);
    if (!m && !hm) return null;
    try {
      var b64 = (m ? decodeURIComponent(m[1]) : hm[1]).replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var o = JSON.parse(new TextDecoder('utf-8').decode(bytes));
      var list = (o && (o.items || o.entries)) || (Array.isArray(o) ? o : []);
      var out = [];
      list.forEach(function (x) {
        if (!x || typeof x !== 'object') return;
        var note = String(x.note || x.notes || '').trim();
        if (!note) return;
        out.push({
          faultNo: String(x.faultNo || x.ref || '').trim(),
          terminal: String(x.terminal || '').trim(),
          merchant: String(x.merchant || '').trim(),
          note: note,
          at: Number(x.at) || 0,
          date: String(x.date || '').slice(0, 10)
        });
      });
      return out.length ? out : null;
    } catch (e) { return null; }
  }

  function noteMatch(it, d) {
    if (!it || !d) return false;
    var terms = termList(it).map(normTerm);
    var dterm = normTerm(d.terminal || '');
    if (dterm && terms.indexOf(dterm) !== -1) return true;
    var ref = String(it.faultNo || it.ref || '').trim().toLowerCase();
    var dref = String(d.faultNo || '').trim().toLowerCase();
    return !!(dref && ref && dref === ref);
  }

  function noteAddHtml() {
    var list = S.noteAdd;
    if (!list || !list.length) return '';
    var rows = list.map(function (d) {
      var hit = (S.items || []).filter(function (it) { return noteMatch(it, d); })[0];
      return '<div class="na-i">' +
        '<div class="na-h"><b dir="auto">' + esc(d.merchant || 'بدون اسم') + '</b>' +
          (d.faultNo ? '<span class="na-r" dir="ltr">' + esc(d.faultNo) + '</span>' : '') +
          (hit ? '<span class="na-ok">الكارت موجود</span>' : '<span class="na-miss">مفيش كارت مطابق</span>') +
        '</div>' +
        '<div class="na-t">' + esc(d.note) + '</div>' +
      '</div>';
    }).join('');
    return '<div class="sheetwrap"><div class="sheet la">' +
      '<div class="la-h">ملاحظات على كروت</div>' +
      '<div class="la-b">' + rows + '</div>' +
      '<div class="la-f">' +
        '<button class="rep-btn primary" data-act="note-save" type="button">سجّل الملاحظات</button>' +
        '<button class="rep-btn" data-act="note-cancel" type="button">إلغاء</button>' +
      '</div>' +
    '</div></div>';
  }

  function linkAddHtml() {
    var d = S.linkAdd;
    if (!d) return '';
    var dupList = linkDupList(d);
    var dup = dupList.length ? dupList[0] : null;
    var install = d.kind === 'new' && installationMatches(Object.assign({}, d, {terminals:d.terminal})).length;
    var kindBtns = KINDS.map(function (k) {
      return '<button class="qk-btn' + (d.kind === k.key ? ' on' : '') + ' k-' + k.key +
        '" data-act="ladd-kind" data-kind="' + k.key + '" type="button">' + esc(k.short || k.label) + '</button>';
    }).join('');
    var row = function (lab, v) {
      return v ? '<div class="la-r"><span>' + esc(lab) + '</span><b' + (/^[\x20-\x7E]/.test(v) ? ' dir="ltr"' : '') + '>' + esc(v) + '</b></div>' : '';
    };
    var when = fmtDay(d.date) + (d.arrivedAt ? ' · ' + fmtClock(d.arrivedAt) : '');
    return '<div class="la-mask">' +
      '<div class="la">' +
        '<div class="la-h">إضافة من لينك</div>' +
        '<div class="la-name" dir="auto">' + esc(dispName(d)) + '</div>' +
        (d.replacement ? '<div class="la-dup">تبديل جهاز — الكارت بيتحفظ كتركيب تبديل، وتأكيد استلام الجهاز القديم قبل التسليم.</div>' : '') +
        (d.groupInto ? '<div class="la-dup">الأجهزة دي بتتضاف على كارت طلب ' + esc(d.groupInto) + ' الموجود.</div>' : '') +
        '<div class="la-kinds">' + kindBtns + '</div>' +
        (install ? '<div class="la-dup">فيه كروت تركيب لازم تراجعها قبل الحفظ.</div>' : dup ? '<div class="la-dup">الكارت ده موجود بالفعل: ' + esc(dup.merchant || '') +
          (dup.faultNo || dup.ref ? ' · ' + esc(dup.faultNo || dup.ref) : '') +
          (dupList.length > 1 ? ' — هيتلموا في كارت واحد (' + dupList.length + ' كارت) وأرقام الأجهزة كلها هتتجمع.' : ' — تقدر تحدّثه بدل ما يتكرر.') +
          '</div>' : '') +
        '<div class="la-rows">' +
          row('رقم الفولت', d.faultNo) + row('رقم الجهاز', d.terminal) + row('رقم التاجر', d.merchantNo) +
          row('البنك', d.bank) + row('نوع الجهاز', d.terminalType) + row('المكان', d.place) +
          row('نوع العطل', d.issue) + row('التاريخ', when) + row('التليفون', d.contact) + row('ملاحظات', d.notes) +
        '</div>' +
        '<div class="la-acts">' +
          '<button class="rep-btn primary" data-act="ladd-save" type="button">' + (install ? 'راجع كروت التركيب' : dup ? 'تحديث' : 'أضف') + '</button>' +
          '<button class="rep-btn" data-act="ladd-cancel" type="button">إلغاء</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* ---------- import from link (#add=base64url) ---------- */

  function readImport() {
    var h = location.hash || '';
    var m = h.match(/^#add=(.+)$/);
    if (!m) return null;
    try {
      var b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var json = JSON.parse(new TextDecoder('utf-8').decode(bytes));
      var today0 = todayISO();
      var list = (json && (json.items || json.entries)) || (Array.isArray(json) ? json : []);
      var out = [];
      list.forEach(function (x) {
        if (!x || typeof x !== 'object') return;
        // الكارت بيتسجل بتاريخ يوم الإضافة، وتاريخ الورقة بيتحفظ في الملاحظات
        var paper0 = String(x.date || (json && json.date) || '').slice(0, 10);
        var row0 = Object.assign({}, x);
        row0.date = today0;
        if (/^\d{4}-\d{2}-\d{2}$/.test(paper0) && paper0 !== today0) {
          row0.notes = tidyText((row0.notes ? String(row0.notes) + ' · ' : '') + 'تاريخ الورقة: ' + fmtDayShort(paper0) + ' ' + paper0.slice(0, 4));
        }
        out.push(normalize(row0, today0));
      });
      return out.length ? mergeParsed(out) : null;
    } catch (e) {
      return null;
    }
  }

  function cleanPhones(v) {
    var out = [];
    splitPhones(v == null ? '' : v).forEach(function (p) {
      var d = String(p)
        .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, function (c) { var n = c.charCodeAt(0); return String(n - (n >= 1776 ? 1776 : 1632)); })
        .replace(/[^\d+]/g, '');
      if (d.indexOf('+') > 0) d = d.replace(/\+/g, '');
      var digits = d.replace(/\D/g, '');
      if (digits.length >= 7 && digits.length <= 15 && /^\+?\d{7,15}$/.test(d)) out.push(d);
    });
    return out.join(', ');
  }

  function splitPhones(v) {
    var out = [];
    var add = function (s2) { s2 = String(s2).trim(); if (s2 && out.indexOf(s2) === -1) out.push(s2); };
    var push = function (str) {
      String(str == null ? '' : str).split(/[,\u060C;\/\n|]+/).forEach(function (part) {
        part = part.trim();
        if (!part) return;
        var bits = part.split(/\s+/).filter(Boolean);
        if (bits.length > 1 && bits.every(function (b) { return /^\+?\d[\d\-]{4,}$/.test(b); })) bits.forEach(add);
        else add(part);
      });
    };
    if (Array.isArray(v)) v.forEach(push); else push(v);
    return out;
  }

  // الأرقام بتتقارن بعد شيل المسافات والعلامات الخفية وتحويل الأرقام العربي/الفارسي للاتيني،
  // عشان نفس الرقم مايتكررش بسبب حرف مستخبي أو مسافة.
  function normTerm(v) {
    return String(v == null ? '' : v)
      .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u061c\ufeff]/g, '')
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/\s+/g, '');
  }

  function termList(x) {
    var arr = [];
    var seen = {};
    var add = function (v) {
      if (v == null) return;
      if (Array.isArray(v)) { v.forEach(add); return; }
      String(v).split(/[,\u060C\/\n;]+/).forEach(function (s2) {
        s2 = String(s2).trim();
        var key = normTerm(s2);
        if (s2 && !seen[key]) { seen[key] = 1; arr.push(s2); }
      });
    };
    if (x && typeof x === 'object') { add(x.terminals); add(x.device); add(x.devices); add(x.terminal); }
    else add(x);
    return arr;
  }

  function normalize(x, date) {
    var it = {
      id: x.id || uid(),
      date: (x.date ? String(x.date) : date) || todayISO(),
      kind: x.kind ? kindOf(x) : (guessKind(x) || 'volt'),
      source: sourceKey(x.source),
      notes: x.notes != null ? String(x.notes) : '',
      state: (x.state === 'done' || x.state === 'wip' || x.state === 'wait') ? x.state : '',
      needsBank: x.needsBank === true || x.needsBank === 'true' || x.needsRuf === true || x.needsRuf === 'true',
      calls: { n: Number(x.calls && x.calls.n) || 0, last: Number(x.calls && x.calls.last) || 0 },
      out: {
        noreply: { n: Number(x.out && x.out.noreply && x.out.noreply.n) || 0, last: Number(x.out && x.out.noreply && x.out.noreply.last) || 0 },
        off: { n: Number(x.out && x.out.off && x.out.off.n) || 0, last: Number(x.out && x.out.off && x.out.off.last) || 0 },
        loc: { n: Number(x.out && x.out.loc && x.out.loc.n) || 0, last: Number(x.out && x.out.loc && x.out.loc.last) || 0 }
      },
      wa: { n: Number(x.wa && x.wa.n) || 0, last: Number(x.wa && x.wa.last) || 0 },
      transfer: x.transfer === true || x.transfer === 'true' || x.transfer === 1 || !!String(x.transferTo || '').trim(),
      transferTo: String(x.transferTo || '').trim(),
      closeAt: normClock(x.closeAt || x.close_at || x.closeTime || ''),
      flow: (x.flow === 'nba' || x.flow === 'appr') ? x.flow : '',
      atManual: x.atManual === true || x.atManual === 'true',
      swapped: x.swapped === true || x.swapped === 'true',
      replacement: isReplacement(x),
      oldTerminal: normTerm(x.oldTerminal || x.oldDevice || x.oldTerminals || '') || oldFromNotes(x),
      oldReceivedAt: oldReceived(x) ? Number(x.oldReceivedAt) : 0,
      defer: x.defer != null ? String(x.defer) : '',
      doneAt: Number(x.doneAt) || 0,
      arrivedAt: Number(x.arrivedAt) || (String(x.at || x.time || '').trim() ? parseKwt(x.date || date, x.at || x.time) : 0) || Number(x.createdAt) || Date.now(),
      merchant: String(x.merchant || x.company || x.name || '').trim(),
      nameAr: String(x.nameAr || x.name_ar || '').trim(),
      createdAt: x.createdAt || Date.now()
    };
    FIELDS.forEach(function (f) {
      if (f.key === 'phones') {
        it.phones = splitPhones(x.phones != null ? x.phones : (x.phone || ''));
      } else {
        it[f.key] = x[f.key] != null ? String(x[f.key]).trim() : '';
      }
    });
    it.logs = normLogs(x, it.arrivedAt || parseKwt(it.date, it.at) || Date.now());
    it.clockAt = Number(x.clockAt) || 0;
    it.convertedAt = Number(x.convertedAt) || 0;
    // أصل الكارت: النوع واليوم اللي دخل بيهم أول مرة — مابيتغيّروش بعد كده
    it.originType = String(x.originType || '').trim() || kindOf(it);
    it.originDate = String(x.originDate || '').slice(0, 10) || String(it.date || '');
    if (!it.clockAt) {
      // كارت اتحوّل قبل التحديث: ناخد وقت التحويل من سجل الملاحظات
      var convL = (it.logs || []).filter(function (l2) {
        return /اتحوّل من|تحويل إلى أبروف|NBA إلى أبروف/.test(String(l2.text || ''));
      }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); })[0];
      if (convL && convL.at) it.clockAt = Number(convL.at) || 0;
      if (convL && convL.at && !it.convertedAt) it.convertedAt = Number(convL.at) || 0;
    }
    it.terminals = termList(x);
    it.terminal = it.terminals[0] || it.terminal || '';
    if (!it.at && x.time) it.at = String(x.time);
    // اسم الشركة بيتكتب لوحده لو الكارت دخل من غير اسم
    if (!it.merchant) {
      var autoNm = nameLookup(it);
      if (autoNm) it.merchant = autoNm;
    }
    var rvIn = x.review;
    it.review = (Array.isArray(rvIn) ? rvIn : (typeof rvIn === 'string' ? String(rvIn).split(',') : []))
      .map(function (k) { return String(k || '').trim(); })
      .filter(function (k, i, arr) { return RV_KEYS.indexOf(k) >= 0 && arr.indexOf(k) === i; });
    return replacementSafe(it);
  }

  /* ---------- render ---------- */

  var app = document.getElementById('app');

  function applyTheme(rr) {
    var t = (rr && rr.kind) ? rr.kind : (S.report ? 'all' : (S.tab || 'all'));
    var ok = { all: 1, new: 1, volt: 1, approve: 1, remove: 1, bank: 1, wait: 1, cancel: 1, cal: 1, shift: 1 };
    if (!ok[t]) t = 'all';
    var cls = 'th-' + (t === 'wait' ? 'all' : (t === 'cancel' ? 'all' : (t === 'cal' ? 'all' : (t === 'shift' ? 'all' : t))));
    document.body.className = cls;
    // تفضيلات الشكل (وضع ليلي / خط أكبر) بتتضاف فوق كلاس الثيم
    var pref = S.settings || {};
    if (pref.dark) document.body.classList.add('dark');
    if (pref.big) document.body.classList.add('big');
  }

  // الكارت اللي بيتفتح يبدأ من فوقه، مش من آخر حاجة فيه
  function scrollOpenedIntoView() {
    setTimeout(function () {
      var el = document.querySelector('.row.open') || document.querySelector('.crow.open');
      if (!el) return;
      var bar = document.querySelector('.bar');
      var off = (bar ? bar.getBoundingClientRect().height : 0) + 8;
      var y = el.getBoundingClientRect().top + window.pageYOffset - off;
      window.scrollTo(0, Math.max(0, y));
    }, 60);
  }

  /* ---------- قفل التطبيق برقم سري (حماية من الفضولي — مش تشفير) ---------- */
  function lockPinNorm(v) {
    return String(v == null ? '' : v)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
      .replace(/[^0-9]/g, '');
  }

  function lockDjb2(txt) {
    var h = 5381;
    for (var j = 0; j < txt.length; j++) h = ((h * 33) ^ txt.charCodeAt(j)) >>> 0;
    return 'djb2-' + h.toString(16);
  }
  function lockSha(txt) {
    if (!(window.crypto && crypto.subtle && crypto.subtle.digest && window.TextEncoder)) return Promise.resolve('');
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt)).then(function (buf) {
      var b = new Uint8Array(buf), out = '';
      for (var i = 0; i < b.length; i++) out += ('0' + b[i].toString(16)).slice(-2);
      return out;
    }).catch(function () { return ''; });
  }
  // كل الاحتمالات: sha256 لو متاح + djb2 دايمًا (القديم كان بيستخدم واحد منهم بس)
  function lockHashesFor(pin) {
    var txt = String((S.lock && S.lock.salt) || '') + '|' + pin;
    var dj = lockDjb2(txt);
    return lockSha(txt).then(function (sh) {
      var out = [dj];
      if (sh) out.unshift(sh);
      return out;
    });
  }
  // الرقم بيتقبل بالشكلين: المطبَّع (أرقام لاتيني) وزي ما اتكتب (لو اتسجل بأرقام عربية)
  function lockArDigits(v) {
    return String(v || '').replace(/[0-9]/g, function (d) { return String.fromCharCode(0x0660 + Number(d)); });
  }
  function lockVariants(pin) {
    var out = [], seen = {};
    var add = function (v) {
      v = String(v == null ? '' : v);
      if (!v || seen[v]) return;
      seen[v] = 1; out.push(v);
    };
    var raw = String(pin == null ? '' : pin);
    var norm = lockPinNorm(raw);                       // أرقام لاتيني، من غير أي علامات
    add(norm);
    add(raw.trim());
    add(raw.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u061c\ufeff]/g, '').trim());  // من غير علامات خفية
    add(norm.replace(/(\d)/g, '$1').replace(/^/, ''));
    if (norm) {
      add(lockArDigits(norm));                          // نفس الرقم بأرقام عربية
      add(raw.trim().replace(/[\s\-]/g, ''));          // من غير مسافات أو شرطات
      // بعض الكيبوردات بتحط علامة اتجاه مخفية مع الرقم — بنجرب وجودها وغيابها
      ['\u200f', '\u200e', '\u200b'].forEach(function (m) {
        add(norm + m);
        add(m + norm);
      });
    }
    return out;
  }
  function lockVerify(pin) {
    var cands = lockVariants(pin);
    if (!cands.length) return Promise.resolve(false);
    var stored = [];
    if (S.lock) {
      if (S.lock.hash) stored.push(String(S.lock.hash));
      if (S.lock.hash2) stored.push(String(S.lock.hash2));
    }
    if (!stored.length) return Promise.resolve(false);
    return cands.reduce(function (chain, c) {
      return chain.then(function (ok) {
        if (ok) return true;
        return lockHashesFor(c).then(function (list) {
          return list.some(function (h) { return h && stored.indexOf(h) >= 0; });
        });
      });
    }, Promise.resolve(false));
  }
  function lockHash(pin) {
    return lockHashesFor(lockPinNorm(pin)).then(function (list) { return list[0]; });
  }

  /* ---------- البصمة (WebAuthn platform authenticator) ---------- */
  function b64uOf(buf) {
    var b = new Uint8Array(buf), out = '';
    for (var i = 0; i < b.length; i++) out += String.fromCharCode(b[i]);
    return btoa(out).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function bufOfB64u(s) {
    var t = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
    while (t.length % 4) t += '=';
    var bin = atob(t), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bioApi() {
    return (window.PublicKeyCredential && navigator.credentials && navigator.credentials.create && navigator.credentials.get) ? true : false;
  }
  function bioCheck() {
    if (!bioApi()) return Promise.resolve(false);
    try {
      if (PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
        return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().then(function (v) { return !!v; }).catch(function () { return false; });
      }
    } catch (e) {}
    return Promise.resolve(false);
  }
  function randBytes(n) {
    var a = new Uint8Array(n);
    try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); }
    return a;
  }

  function bioRp() {
    var h = String(location.hostname || '');
    // rp.id لازم يكون دومين حقيقي — الأي بي أو localhost بيتسيب للمتصفح يحدده
    if (!h || h === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(h) || h.indexOf(':') >= 0) return { name: 'KNET' };
    return { name: 'KNET', id: h };
  }

  // سطر تشخيص بيتعرض تحت الزرار: اسم الخطأ + نصه + أول سطر ستاك + حالة دعم الجهاز
  function bioDiagText(e) {
    var parts = [];
    if (e) {
      parts.push((String((e && e.name) || 'Error')) + ': ' + String((e && e.message) || ''));
      var stk = String((e && e.stack) || '').split('\n')[1];
      if (stk) parts.push(String(stk).trim().slice(0, 140));
    }
    if (typeof S.bioUvpaa !== 'undefined') parts.push('isUVPAA: ' + (S.bioUvpaa === null ? '?' : (S.bioUvpaa ? 'true' : 'false')));
    parts.push('activation: ' + (S.bioAct || 'n/a'));
    parts.push('secure: ' + (window.isSecureContext ? 'yes' : 'no'));
    parts.push('host: ' + String(location.hostname || ''));
    return parts.join(' · ');
  }

  function bioReason(e) {
    var n = String((e && e.name) || '');
    var msg = String((e && e.message) || '');
    // كروم بيرفض WebAuthn على أي موقع شايف شهادته فيها خطأ (اعتراض شبكة/بروكسي/شهادة مش سليمة)
    if (/TLS certificate|certificate error/i.test(msg)) {
      return 'كروم شايف شهادة أمان الموقع فيها مشكلة — جرّب من شبكة تانية (واي فاي أو بيانات) أو أعد تشغيل كروم، والبصمة هتشتغل أول ما الشهادة تبان سليمة.';
    }
    if (!window.isSecureContext) return 'البصمة محتاجة اتصال آمن (https).';
    if (n === 'NotAllowedError' && !bioApi()) return 'المتصفح ده مش بيدعم البصمة.';
    if (n === 'NotAllowedError') return 'البصمة اتلغت أو مافتتحتش — جرّب تاني.';
    if (n === 'InvalidStateError') return 'البصمة متسجلة قبل كده على الجهاز ده.';
    if (n === 'NotSupportedError') return 'الجهاز أو المتصفح مش بيدعم البصمة.';
    if (n === 'SecurityError') return 'البصمة محتاجة اتصال آمن (https).';
    if (n === 'AbortError') return 'البصمة اتقفلت قبل ما تخلص.';
    return 'مقدرتش أفعّل البصمة على الجهاز ده.';
  }

  // إنشاء الـcredential بإعدادات بسيطة وآمنة، مع محاولة تانية بإعدادات أخف لو الأول فشل
  function bioCreate(opts) {
    // نسجّل حالة الـuser activation لحظة النداء — كروم بيرمي NotAllowedError لو النداء برّه الـgesture
    try {
      var ua = navigator.userActivation;
      S.bioAct = ua ? (ua.isActive ? 'active' : 'inactive') : 'n/a';
    } catch (e) { S.bioAct = 'n/a'; }
    return navigator.credentials.create({ publicKey: opts }).then(function (cred) {
      if (!cred || !cred.rawId) throw new Error('no-cred');
      return cred;
    });
  }

  function bioRegister() {
    if (S.bioBusy) return;   // ممنوع نداءين في نفس الوقت — كروم بيرفضهم بـNotAllowedError
    S.bioBusy = true;
    S.bioErrName = '';
    S.bioDiag = '';
    S.bioMsg = '';
    if (!bioApi()) {
      S.bioBusy = false;
      S.bioMsg = 'المتصفح ده مش بيدعم البصمة.';
      toast(S.bioMsg); render(); return;
    }
    if (!window.isSecureContext) {
      S.bioBusy = false;
      S.bioMsg = 'البصمة محتاجة اتصال آمن (https).';
      toast(S.bioMsg); render(); return;
    }
    render();   // يبان «بيحاول…» تحت الزرار
    // الإعدادات الأساسية: rp.id = الدومين بالظبط، challenge عشوائي، ES256 + RS256، 60 ثانية
    var mk = function (uv, resident) {
      return {
        challenge: randBytes(32),
        rp: bioRp(),
        user: { id: randBytes(16), name: 'knet-user', displayName: 'KNET' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: uv, residentKey: resident },
        timeout: 120000,
        attestation: 'none'
      };
    };
    // المحاولة الأولى جوه نفس ضغطة الزرار (مفيش await قبلها عشان الـuser gesture مايضيعش)
    bioCreate(mk('preferred', 'preferred')).catch(function (e) {
      S.bioErrName = String((e && e.name) || 'Error');
      // محاولة تانية أخف: بعض أجهزة أندرويد بترفض residentKey أو UV مطلوب
      if (e && (e.name === 'NotAllowedError' || e.name === 'NotSupportedError' || e.name === 'ConstraintError')) {
        return bioCreate(mk('discouraged', 'discouraged')).catch(function (e2) {
          S.bioErrName = String((e2 && e2.name) || 'Error');
          throw e2;
        });
      }
      throw e;
    }).then(function (cred) {
      S.bioBusy = false;
      S.lock = S.lock || { on: true };
      S.lock.bio = { id: b64uOf(cred.rawId), at: Date.now() };
      S.bioOk = true;
      S.bioMsg = '';
      S.bioDiag = '';
      S.bioErrName = '';
      S.settings = S.settings || {};
      S.settings.bioAskDone = true;   // اتعرض عليه مرة واحدة وخلاص
      storeSave().catch(function () {});
      render();
      toast('البصمة اتفعّلت — تقدر تفتح بيها من الشاشة المقفولة');
    }).catch(function (e) {
      S.bioBusy = false;
      S.bioErrName = String((e && e.name) || 'Error');
      S.bioMsg = bioReason(e) + ' (' + S.bioErrName + ')';
      if (S.bioErrName === 'NotAllowedError') {
        S.bioMsg += ' لو مفيش بصمة مسجّلة على الموبايل: سجّل بصمة من إعدادات الجهاز (الأمان ← البصمة) وارجع جرّب تاني.';
      }
      S.bioDiag = bioDiagText(e);
      render();
      toast('البصمة مافعلتش — شوف سطر التشخيص تحت الزرار.');
    });
  }

  function bioUnlock() {
    if (!bioApi() || !S.lock || !S.lock.bio || !S.lock.bio.id) return;
    if (S.bioBusy) return;
    S.bioBusy = true;
    var challenge = randBytes(32);
    var gp = {
      challenge: challenge,
      allowCredentials: [{ id: bufOfB64u(S.lock.bio.id), type: 'public-key' }],
      userVerification: 'preferred',
      timeout: 60000
    };
    var rpId = bioRp().id;
    if (rpId) gp.rpId = rpId;
    navigator.credentials.get({ publicKey: gp }).then(function (assert) {
      S.bioBusy = false;
      if (!assert) throw new Error('no-assert');
      unlockNow();
    }).catch(function (e) {
      S.bioBusy = false;
      S.bioDiag = bioDiagText(e);
      S.lockMsg = (e && e.name === 'NotAllowedError') ? 'البصمة اتلغت — استخدم الرقم أو جرّب البصمة تاني.' : 'البصمة مافتتحتش — استخدم الرقم.';
      S.lockPinMode = true;
      render();
    });
  }

  function unlockNow() {
    S.lockTries = 0;
    S.bioAutoTried = false;
    S.locked = false;
    S.lockMsg = '';
    S.lockPinMode = false;
    S.hiddenAt = 0;
    render();
  }

  function lockScreenHtml() {
    var msg = S.lockMsg || '';
    if (S.lockForgot) {
      return '<div class="lockscr"><div class="lock-card">' +
        '<div class="lock-ic">\u{1F512}</div>' +
        '<div class="lock-t">نسيت الرقم؟</div>' +
        '<div class="lock-s">اكتب كلمة <b>تأكيد</b> تحت عشان تقدر تلغي القفل. بياناتك هتفضل موجودة زي ما هي — القفل مش تشفير.</div>' +
        '<input class="lock-in" id="lock-word" type="text" autocomplete="off" placeholder="اكتب: تأكيد">' +
        '<div class="lock-err">' + esc(msg) + '</div>' +
        '<button class="rep-btn primary" data-act="lock-reset" type="button">الغِ القفل وافتح</button>' +
        '<button class="rep-btn" data-act="lock-forgot-back" type="button">رجوع</button>' +
      '</div></div>';
    }
    var hasBio = !!(S.lock && S.lock.bio && S.lock.bio.id);
    var pinMode = S.lockPinMode || !hasBio;
    var head = '<div class="lock-ic">\u{1F512}</div>' +
      '<div class="lock-t">التطبيق مقفول</div>';
    // سطر صغير بيقول البصمة إيه بالظبط: متفعلة؟ متفعلتش؟ مش مدعومة؟
    var bioNote = hasBio ? ''
      : (S.bioOk === false ? '<div class="lock-bio-n">البصمة مش متاحة على المتصفح ده — القفل بالرقم.</div>'
        : (S.bioOk ? '<div class="lock-bio-n">البصمة لسه متفعلتش — بعد ما تفتح بالرقم هتلاقي «فعّل البصمة».</div>' : ''));
    if (hasBio && !pinMode) {
      return '<div class="lockscr"><div class="lock-card">' + head +
        '<div class="lock-s">افتح بالبصمة أو بوش الإصبع.</div>' +
        '<div class="lock-err">' + esc(msg) + '</div>' +
        '<button class="rep-btn primary lock-bio" data-act="bio-open" type="button">افتح بالبصمة</button>' +
        '<button class="rep-btn" data-act="lock-pinmode" type="button">استخدم الرقم</button>' +
        bioNote +
        '<button class="rep-btn" data-act="lock-forgot" type="button">نسيت الرقم</button>' +
        '<div class="lock-build">' + esc(BUILD) + '</div>' +
      '</div></div>';
    }
    return '<div class="lockscr"><div class="lock-card">' + head +
      '<div class="lock-s">اكتب الرقم السري عشان تفتح.</div>' +
      '<input class="lock-in" id="lock-pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="••••">' +
      '<div class="lock-err">' + esc(msg) + '</div>' +
      '<button class="rep-btn primary" data-act="lock-open" type="button">افتح</button>' +
      (hasBio ? '<button class="rep-btn" data-act="lock-pinmode" type="button">افتح بالبصمة</button>' : '') +
      '<button class="rep-btn" data-act="lock-forgot" type="button">نسيت الرقم</button>' +
      bioNote +
      '<div class="lock-build">' + esc(BUILD) + '</div>' +
    '</div></div>';
  }

  // بعد ما يفتح بالرقم: عرض واحد لتفعيل البصمة (لو الجهاز بيدعمها ومفيش بصمة مسجلة)
  function bioBarHtml() {
    if (!(S.lock && S.lock.on)) return '';
    if (S.lock.bio && S.lock.bio.id) return '';
    if (S.bioOk === false) return '';
    if (S.settings && S.settings.bioAskDone) return '';
    if (!bioApi()) return '';
    return '<section class="biobar">' +
      '<div class="biobar-t">افتح التطبيق ببصمة إصبعك بدل ما تكتب الرقم كل مرة</div>' +
      '<div class="biobar-b">' +
        '<button class="btn-primary sm" data-act="bio-toggle" type="button">فعّل البصمة</button>' +
        '<button class="btn-ghost sm" data-act="bio-later" type="button">مش دلوقتي</button>' +
      '</div>' +
      (S.bioBusy ? '<div class="biobar-m">بيحاول يفتح البصمة…</div>' : '') +
      (S.bioMsg ? '<div class="biobar-m">' + esc(S.bioMsg) + '</div>' : '') +
      (S.bioDiag ? '<pre class="biobar-d" dir="ltr">' + esc(S.bioDiag) + '</pre>' : '') +
    '</section>';
  }

  function lockSetupHtml() {
    var to = String((S.lock && S.lock.timeout) != null ? S.lock.timeout : 5);
    return '<section class="lock-setup">' +
      '<div class="ls-h">قفل التطبيق</div>' +
      '<div class="ls-s">رقم سري 4 لـ6 أرقام. القفل ده <b>قفل شاشة</b> — بيمنع أي حد يفتح التطبيق، بس <b>مش تشفير</b>: البيانات نفسها على الموبايل زي ما هي ومش مشفّرة.</div>' +
      '<input class="lock-in" id="lock-new" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="الرقم السري">' +
      '<input class="lock-in" id="lock-new2" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="اكتبه تاني">' +
      '<div class="lock-err">' + esc(S.lockMsg || '') + '</div>' +
      '<div class="bkinfo-b">' +
        '<button class="rep-btn primary" data-act="lock-save" type="button">فعّل القفل</button>' +
        '<button class="rep-btn" data-act="lock-cancel" type="button">إلغاء</button>' +
      '</div>' +
      ((S.lock && S.lock.on)
        ? '<div class="ls-bio">' +
            '<button class="rep-btn' + (S.lock.bio ? '' : ' primary') + '" data-act="bio-toggle" type="button">' +
              (S.lock.bio ? 'إلغاء البصمة' : 'تفعيل البصمة') + '</button>' +
            '<div class="ls-bio-n">' + (S.lock.bio
              ? 'البصمة مفعّلة — شاشة القفل هتطلبها الأول، والرقم يبقى احتياطي.'
              : (S.bioOk === false
                  ? 'البصمة مش متاحة على المتصفح أو الجهاز ده — القفل بالرقم شغال عادي.'
                  : 'افتح ببصمة الإصبع أو Face ID بدل الرقم. لو الجهاز مش بيدعمها، القفل بالرقم يفضل زي ما هو.')) + '</div>' +
            (S.bioMsg ? '<div class="biobar-m">' + esc(S.bioMsg) + '</div>' : '') +
            (S.bioDiag ? '<pre class="biobar-d" dir="ltr">' + esc(S.bioDiag) + '</pre>' : '') +
          '</div>'
        : '') +
      '<div class="ls-t">القفل التلقائي: ' +
        ['0', '5', '15', 'off'].map(function (v) {
          var on = to === v;
          var lab = v === '0' ? 'فوري' : v === '5' ? '5 دقايق' : v === '15' ? '15 دقيقة' : 'أبداً';
          return '<button class="ls-tb' + (on ? ' on' : '') + '" data-act="lock-timeout" data-v="' + v + '" type="button">' + lab + '</button>';
        }).join('') +
      '</div>' +
    '</section>';
  }

  function render() {
    var rr = readReportRoute();
    applyTheme(rr);
    try {
      var friIso = (rr && rr.date) ? String(rr.date) : (S.dayRep ? String(S.dayRep) : selDay());
      document.body.classList.toggle('fri-day', isFridayISO(friIso));
    } catch (e) {}
    if (rr && S.status === 'ready') { app.innerHTML = viewReportPage(rr) + shiftReviewHtml() + replacementConfirmHtml(); return; }
    if (S.status === 'boot') { app.innerHTML = '<div class="boot">جاري التحميل…</div>'; return; }
    if (S.status === 'loading') { app.innerHTML = viewShell('<div class="boot">جاري تحميل البيانات…</div>'); return; }
    if (S.status === 'error') { app.innerHTML = viewShell('<div class="errbox">' + esc(S.error) + '</div>'); return; }
    // شاشة القفل بتظهر بس لما القفل يكون متسجل فعلاً والبيانات اتقرت
    if (S.lock && S.lock.on && S.locked && S.status === 'ready') {
      app.innerHTML = lockScreenHtml();
      // لو فيه بصمة متسجلة: نطلبها لوحدها أول ما الشاشة تظهر (مرة واحدة كل قفلة)
      if (!S.bioAutoTried && S.lock.bio && S.lock.bio.id && bioApi()) {
        S.bioAutoTried = true;
        setTimeout(function () { if (S.locked) bioUnlock(); }, 550);
      }
      return;
    }
    app.innerHTML = viewShell(viewBody());
  }

  // ---------- تقويم داخلي (شكل 1): شهر + أسهم + أيام، من غير تقويم المتصفح ----------
  var CAL_MON = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  var CAL_WD = ['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];

  function calPopState(target) {
    var base = todayISO();
    if (target === 'view' && S.viewDate) base = S.viewDate;
    if (target === 'day' && S.dayRep) base = S.dayRep;
    if (target === 'month' && S.month) base = S.month + '-01';
    var p = String(base).split('-').map(Number);
    return { target: target, y: p[0] || 2026, m: (p[1] || 1) - 1 };
  }

  function calPopHtml() {
    var st = S.calPop;
    if (!st) return '';
    var first = new Date(st.y, st.m, 1);
    var startPad = first.getDay();
    var daysIn = new Date(st.y, st.m + 1, 0).getDate();
    var prevDays = new Date(st.y, st.m, 0).getDate();
    var cur = '';
    if (st.target === 'view') cur = S.viewDate || '';
    else if (st.target === 'day') cur = S.dayRep || '';
    var h = '<div class="calpop-mask" data-act="calpop-close">' +
      '<div class="calpop" data-stop="1">' +
        '<div class="calpop-h">' +
          '<button class="calpop-nav" data-act="calpop-next" type="button" aria-label="الشهر اللي بعده">\u2039</button>' +
          '<div class="calpop-t">' + esc(CAL_MON[st.m] + ' ' + st.y) + '</div>' +
          '<button class="calpop-nav" data-act="calpop-prev" type="button" aria-label="الشهر اللي قبله">\u203a</button>' +
        '</div>' +
        '<div class="calpop-grid">' +
          CAL_WD.map(function (w) { return '<span class="calpop-wd">' + esc(w) + '</span>'; }).join('');
    var i;
    for (i = 0; i < startPad; i++) {
      h += '<span class="calpop-d mut">' + (prevDays - startPad + i + 1) + '</span>';
    }
    var today = todayISO();
    for (i = 1; i <= daysIn; i++) {
      var iso = st.y + '-' + (st.m < 9 ? '0' : '') + (st.m + 1) + '-' + (i < 10 ? '0' : '') + i;
      var cls = 'calpop-d';
      if (iso === cur) cls += ' on';
      if (iso === today) cls += ' today';
      h += '<button class="' + cls + '" data-act="calpop-day" data-iso="' + esc(iso) + '" type="button">' + i + '</button>';
    }
    var tail = (7 - ((startPad + daysIn) % 7)) % 7;
    for (i = 1; i <= tail; i++) h += '<span class="calpop-d mut">' + i + '</span>';
    h += '</div>' +
        '<div class="calpop-f">' +
          '<button class="calpop-b" data-act="calpop-today" type="button">النهاردة</button>' +
          '<button class="calpop-b ghost" data-act="calpop-close" type="button">إلغاء</button>' +
        '</div>' +
      '</div>' +
    '</div>';
    return h;
  }

  function viewShell(inner) {
    return '' +
      '<header class="bar">' +
        '<div class="brand">' +
          '<div class="brand-mark knet-mark"><img src="./knet-logo.png" alt="KNET"></div>' +
          '<div>' +
            '<div class="brand-t">KNET</div>' +
            '<div class="brand-s">محمد بيه حسين باشا</div>' +
          '</div>' +
        '</div>' +
        (S.status === 'ready'
          ? '<div class="bar-acts">' +
              '<button class="btn-undo" data-act="undo" type="button"' + ((S.undoStack || []).length ? '' : ' disabled') + '>تراجع</button>' +
              '<button class="btn-redo" data-act="redo" type="button"' + ((S.redoStack || []).length ? '' : ' disabled') + '>إعادة</button>' +
              '<button class="bar-date" data-act="area-edit" type="button" title="اليوم اللي بتبص عليه ومنطقة أسبوعه">' +
                '<b>' + esc(dayLabelDM(activeDayISO()) + ' ' + String(activeDayISO()).slice(0, 4)) + '</b>' +
                '<i>' + esc(weekAreaHeadText(activeDayISO())) + '</i>' +
              '</button>' +
            '</div>'
          : '') +
      '</header>' +
      (S.status === 'ready' ? toolbar() : '') +
      '<main class="wrap">' + (S.status === 'ready' ? actionRow() : '') +
        (S.status === 'ready' ? reportReadyBar() : '') +
        (S.status === 'ready' ? weeklyBar() : '') + inner + '</main>' +
      (S.status === 'ready' ? undoSnack() : '') +
      (S.status === 'ready' ? bulkBar() : '') +
      (S.status === 'ready' ? tabbar() : '') +
      (S.status === 'ready' ? calPopHtml() : '') +
      linkAddHtml() +
      noteAddHtml() +
      voltCopyHtml() +
      proofViewHtml() +
      impPrevHtml() + shiftReviewHtml() + replacementConfirmHtml() + installationAppendHtml();
  }

  // صف الأزرار اللي تحت البحث: استيراد · إضافة سريعة · تحديد — بنفس شكل زرار «نزّل نسخة»
  function actionRow() {
    var dupN = dupRemoved(selDay());
    return '<div class="actrow">' +
      '<button class="act-b act-add' + (S.addMenu ? ' on' : '') + '" data-act="add-menu" type="button" aria-expanded="' + (S.addMenu ? 'true' : 'false') + '">+ إضافة</button>' +
      '<button class="act-b' + (dupN ? ' merge-on' : '') + '" data-act="merge-scan" type="button"' +
        (dupN ? ' title="' + esc(dupN + ' كارت متشابه') + '"' : '') + '>دمج المتشابه</button>' +
      '<button class="act-b" data-act="paste-link" type="button">لصق لينك</button>' +
      '<button class="act-b" data-act="photo-scan" type="button">صوّر الورقة</button>' +
      '<button class="act-b" data-act="backup" type="button">نسخة احتياطية</button>' +
      '<button class="act-b" data-act="lock-edit" type="button">' + ((S.lock && S.lock.on) ? 'قفل التطبيق: شغال' : 'قفل التطبيق') + '</button>' +
      '<button class="act-b' + (S.settings && S.settings.dark ? ' on' : '') + '" data-act="theme-dark" type="button">' + (S.settings && S.settings.dark ? 'الوضع الليلي ✓' : 'الوضع الليلي') + '</button>' +
      '<button class="act-b' + (S.settings && S.settings.big ? ' on' : '') + '" data-act="font-big" type="button">' + (S.settings && S.settings.big ? 'خط أكبر ✓' : 'خط أكبر') + '</button>' +
      '<button class="act-b" data-act="proof-export" type="button">تصدير الصور</button>' +
    '</div>' + (S.addMenu ? addMenuHtml() : '');
  }

  // قائمة «+ إضافة»: الإضافة السريعة · من صورة · استيراد · استيراد نسخة · تحديد
  function addMenuHtml() {
    return '<div class="addmenu" role="menu">' +
      '<button class="addm-i" data-act="quick" type="button">إضافة سريعة</button>' +
      '<label class="addm-i addm-photo">من صورة<input id="kp-file-top" type="file" accept="image/*,application/pdf"></label>' +
      '<button class="addm-i" data-act="paste-link" type="button">لصق لينك</button>' +
      '<button class="addm-i" data-act="import" type="button">استيراد</button>' +
      '<button class="addm-i" data-act="bk-import" type="button">استيراد نسخة</button>' +
      '<button class="addm-i' + (S.selOn ? ' on' : '') + '" data-act="sel-toggle" type="button">' + (S.selOn ? 'إلغاء التحديد' : 'تحديد') + '</button>' +
    '</div>';
  }

  function toolbar() {
    return '<div class="toolbar">' +
      '<div class="tb-r1">' +
        '<div class="q-wrap">' +
          '<input class="search" id="q" type="search" inputmode="search" placeholder="ابحث: شركة / رقم جهاز / PF" value="' + esc(S.q || '') + '">' +
          '<button class="btn-mic" data-act="voice" type="button" aria-label="ابحث بالصوت" title="ابحث بالصوت">' +
            '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2Z"/></svg>' +
          '</button>' +
        '</div>' +
        '<button class="btn-cal" data-act="calpop-open" data-for="view" type="button">' +
          '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M7 2v2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7Zm12 8v9H5v-9h14ZM5 8V6h14v2H5Z"/></svg>' +
          '<span>' + (S.viewDate ? esc(fmtDayShort(S.viewDate)) : 'Calendar') + '</span>' +
        '</button>' +
      '</div>' +
      '<div class="tb-r2">' +
        (window.__bip ? '<button class="btn-rep" data-act="install-app" type="button">تثبيت التطبيق</button>' : '') +
        '<button class="btn-rep" data-act="day-open" type="button">تقرير اليوم</button>' +
        '<button class="btn-rep" data-act="month-open" type="button">تقرير الشهر</button>' +
        '<button class="btn-rep" data-act="wstats" type="button">الإحصائيات</button>' +
      '</div>' +
    '</div>';
  }

  function daysSorted() {
    var map = {};
    S.items.forEach(function (it) {
      var d = it.date || '';
      if (!d) return;
      if (!tabMatch(it)) return;
      if (S.filter !== 'all' && (it.source || '') !== S.filter) return;
      (map[d] = map[d] || []).push(it);
    });
    return Object.keys(map).sort().reverse().map(function (d) {
      var list = map[d].slice().sort(function (a, b) {
        return (a.createdAt || 0) - (b.createdAt || 0) || String(a.at || '').localeCompare(String(b.at || ''));
      });
      return { date: d, items: list };
    });
  }

  function viewBody() {
    var out = '';

    if (DEMO) out += '<div class="demo-bar">دي معاينة (?demo=1) — أي تغيير هنا مش بيتحفظ على جهازك.</div>';
    if (S.notice) out += '<div class="notice">' + esc(S.notice) + '</div>';
    out += bioBarHtml();
    if (S.mergeUndo) out += '<div class="notice merge-undo-bar">' + esc('اتدمج ' + S.mergeUndo.n + ' كارت متشابه') +
      ' <button class="lnk" data-act="merge-undo" type="button">تراجع</button></div>';

    out += '<input type="file" id="bk-file" accept=".json,application/json" hidden>';
    out += '<input type="file" id="kp-file-scan" accept="image/*" capture="environment" hidden>';
    out += '<input type="file" id="proof-file" accept="image/*" hidden>';

    // شريط الترحيل أول حاجة في صفحة اليوم
    if (!S.q && !S.dayRep && !S.month && !S.report && !S.importOpen && !S.quickOpen && !S.restore) out += carryBarHtml() + carryQuietHtml();
    if (!S.q && !S.dayRep && !S.month && !S.report && !S.importOpen && !S.quickOpen && !S.restore) out += autobkBar();
    if (!S.q && !S.dayRep && !S.month && !S.report && !S.importOpen && !S.quickOpen && !S.restore) out += rem22Bar();

    if (S.restore) {
      out += '<div class="imp">' +
        '<div class="imp-t">ملف النسخة فيه ' + coCount(S.restore.items.length) + '</div>' +
        '<div class="imp-l">' +
          '<div class="imp-i">عندك دلوقتي ' + coCount(S.items.length) + '</div>' +
          '<div class="imp-i">راجع الكروت عشان تختار اللي تضيفه أو تحدّثه. استبدال الكل بيرجّع النسخة كاملة بدل بياناتك الحالية.</div>' +
          (S.restore.when ? '<div class="imp-i">الملف متصدّر: ' + esc(S.restore.when) + '</div>' : '') +
        '</div>' +
        '<div class="imp-b">' +
          '<button class="btn-primary sm" data-act="rs-replace" type="button">استبدال الكل</button>' +
          '<button class="btn-ghost sm" data-act="rs-merge" type="button">راجع الكروت</button>' +
          '<button class="btn-ghost sm" data-act="rs-cancel" type="button">إلغاء</button>' +
        '</div>' +
      '</div>';
    } else if (needBackup()) {
      out += '<div class="bkrem">' +
        '<div class="bkrem-t">' + (S.lastBackup ? 'مرّ أسبوع على آخر نسخة احتياطية' : 'معملتش نسخة احتياطية لسه') + '</div>' +
        '<div class="bkrem-s">سفاري بيمسح بيانات الموقع لو مفتحتهوش أسبوع. نزّل نسخة والبيانات تفضل في إيدك. النسخة دي للبيانات بس — الصور لازم تتصدّر لوحدها.</div>' +
        '<div class="bkrem-b">' +
          '<button class="btn-primary sm" data-act="backup" type="button">نزّل نسخة</button>' +
          '<button class="btn-ghost sm" data-act="bk-snooze" type="button">بعدين</button>' +
        '</div>' +
      '</div>';
    }

    if (S.pending && S.pending.length) {
      out += '<div class="imp">' +
        '<div class="imp-t">وصل ' + coCount(S.pending.length) + ' من اللينك</div>' +
        '<div class="imp-l">' + S.pending.slice(0, 4).map(function (x) {
          return '<div class="imp-i">' + esc(x.merchant || kindLabel(x.kind)) + (x.ref ? ' · ' + esc(x.ref) : '') + '</div>';
        }).join('') + (S.pending.length > 4 ? '<div class="imp-i">و' + (S.pending.length - 4) + ' كمان…</div>' : '') + '</div>' +
        '<div class="imp-b">' +
          '<button class="btn-primary sm" data-act="imp-yes" type="button">أضفهم</button>' +
          '<button class="btn-ghost sm" data-act="imp-no" type="button">إلغاء</button>' +
        '</div>' +
      '</div>';
    }

    out += cntHelpHtml();

    if (S.mergeAsk) {
      var ma = S.mergeAsk;
      out += '<div class="imp">' +
        '<div class="imp-t">' + esc('فيه ' + ma.cards + ' كارت بنفس اسم الشركة في اليوم ده') + '</div>' +
        '<div class="imp-l">' +
          '<div class="imp-i">' + esc('هيتلموا في ' + ma.groups + ' كارت — ' + (ma.cards - ma.groups) + ' كارت هيتشال') + '</div>' +
          ma.names.slice(0, 4).map(function (n2) { return '<div class="imp-i">' + esc(n2) + '</div>'; }).join('') +
          (ma.names.length > 4 ? '<div class="imp-i">' + esc('و' + (ma.names.length - 4) + ' كمان…') + '</div>' : '') +
        '</div>' +
        '<div class="imp-b">' +
          '<button class="btn-primary sm" data-act="merge-yes" type="button">دمج</button>' +
          '<button class="btn-ghost sm" data-act="merge-no" type="button">إلغاء</button>' +
        '</div>' +
      '</div>';
    }

    if (S.q && String(S.q).trim()) return out + viewSearch() + viewFoot();
    if (S.wsum) return out + viewWeekly(S.wsum) + viewFoot();
    if (S.dayRep) return out + viewDayReport(S.dayRep) + viewFoot();
    if (S.month) return out + viewMonth() + viewFoot();
    if (S.report) return out + viewReport() + viewFoot();
    if (S.importOpen) out = viewImport() + out;
    if (S.quickOpen) out = viewQuick() + out;
    if (S.tab === 'defer') return out + viewDeferred() + viewFoot();
    if (S.tab === 'cancel') return out + viewCancel() + viewFoot();
    if (S.tab === 'shift') return out + viewShift() + viewFoot();

    if (S.lockEdit) out += lockSetupHtml();
    out += shiftBanner();
    out += viewRotation(S.viewDate || todayISO());
    out += viewAreaBar(S.viewDate || todayISO());
    out += noticeCenterHtml();
    out += autoBackupBanner();
    if (S.tab === 'bank') out += nbaBarHtml();

    if (S.tab === 'all') {
      if (S.viewDate) out += dayBar();
      out += viewTodayLeft();
      out += viewWaitingReply();
      out += viewDayTotal();
      out += viewWorkCard();
      out += viewHome();
      out += viewAchievements();
      return out + viewFoot();
    }

    var isoSel = selDay();
    var days = daysSorted().filter(function (d) { return d.date === isoSel; });
    if (S.viewDate) out += dayBar();

    if (S.items.length) {
      var cancelN = S.items.filter(function (it) { return it.state === 'cancel'; }).length;
      out += '<div class="filters">' +
        [{ key: 'all', label: 'الكل' }].concat(SOURCES).map(function (x) {
          return '<button class="fchip' + (S.filter === x.key ? ' on' : '') + '" data-act="filter" data-src="' + x.key + '" type="button">' + esc(x.label) + '</button>';
        }).join('') +
        '<button class="fchip cancel-chip' + (S.tab === 'cancel' ? ' on' : '') + '" data-act="cancel-list" type="button">قائمة الكنسل' + (cancelN ? ' (' + cancelN + ')' : '') + '</button>' +
        '<button class="fchip shift-chip' + (S.tab === 'shift' ? ' on' : '') + '" data-act="shift-list" type="button">شفت' + (shiftCount() ? ' (' + shiftCount() + ')' : '') + '</button>' +
      '</div>';
    }

    if (!days.length) {
      var tnm = S.tab === 'bank' ? 'NBA'
        : ((KINDS.filter(function (k) { return k.key === S.tab; })[0] || {}).short || '');
      var dayLbl = S.viewDate ? ('يوم ' + fmtDayShort(isoSel)) : 'النهاردة';
      var msg = S.tab === 'wait' ? ('مفيش مهام في الانتظار ' + dayLbl)
        : (S.tab === 'all' ? ('مفيش حاجة ' + dayLbl)
          : (tnm ? ('مفيش ' + tnm + ' ' + dayLbl) : ('مفيش مهام ' + dayLbl)));
      var sub = S.tab === 'all' ? 'اضغط «+ يوم جديد» وأضف أول مهمة.' : 'لو فيه مهام نوعها كده هتظهر هنا.';
      out += '<div class="empty"><div class="empty-t">' + esc(msg) + '</div><div class="empty-s">' + esc(sub) + '</div></div>';
      return out + viewFoot();
    }

    days.forEach(function (d) { out += viewDay(d); });
    out += viewAchievements();
    if (!out.trim()) {
      out += '<div class="empty"><div class="empty-t">مفيش شغل لسه</div><div class="empty-s">كل مهامك خلصت. اضغط «+ يوم جديد» وأضف اللي جاي.</div></div>';
    }
    return out + viewFoot();
  }

  // قايمة التاب = مصدر الحقيقة الوحيد: نفس الدالة اللي بترسم القايمة هي اللي بتعدّ
  function tabItems(tabKey, iso) {
    var keep = S.tab;
    S.tab = tabKey;
    var out;
    try { out = dayItems(iso || selDay()); } finally { S.tab = keep; }
    return out || [];
  }

  // عدّاد التاب = نفس رقم بلوك ملخص اليوم بالظبط (مصدر واحد: daySummaryParts)
  // عدّاد الشريط = الكروت اللي لسه ما خلصتش بس (اللي خلص/اتكنسل/اتحول مش بيتحسبوا)
  function remainTransferN() {
    return (S.items || []).filter(function (it) {
      return it && it.transfer && (it.state || '') !== 'done' && (it.state || '') !== 'cancel';
    }).length;
  }

  function remainNbaN() {
    return (S.items || []).filter(function (it) {
      return it && isNba(it) && (it.state || '') !== 'done' && (it.state || '') !== 'cancel';
    }).length;
  }

  // نفس فلتر التاب لكن على مفتاح محدد — عشان العدّاد يطابق الليستة اللي التاب بيفتحها
  function tabMatchKey(it, key) {
    if (!it) return false;
    if (key === 'cal') return true;
    if (key === 'defer') return isDeferred(it);
    if (key === 'wait') return it.state === 'wait';
    if (key === 'transfer') return !!it.transfer;
    if (key === 'bank') return isNba(it);
    if (key === 'cancel') return it.state === 'cancel';
    if (it.state === 'wait' || it.state === 'post' || it.state === 'noans' || it.state === 'cancel') return false;
    if (key === 'all') return true;
    return kindOf(it) === key && !it.transfer;
  }

  function openCountFor(tabKey) {
    if (tabKey === 'defer') return deferredListFor(selDay()).length;
    // العدّاد = عدد الكروت اللي التاب بيعرضها فعلاً لنفس اليوم
    var dsel = selDay();
    var list = (S.items || []).filter(function (it) {
      if (!it) return false;
      if (String(it.date || '') !== dsel) return false;
      // العدّاد = المتبقي بس: اللي خلص أو اتكنسل مش داخل
      if ((it.state || '') === 'done' || (it.state || '') === 'cancel') return false;
      if (doneAtOf(it)) return false;
      return tabMatchKey(it, tabKey);
    });
    return list.length;
  }

  function bulkCount() {
    var n = 0;
    Object.keys(S.sel || {}).forEach(function (k) { if (S.sel[k]) n++; });
    return n;
  }

  function bulkBar() {
    if (!S.selOn) return '';
    var n = bulkCount();
    return '<div class="bulkbar">' +
      '<div class="bulk-top">' +
        '<span class="bulk-n">' + (n ? 'محدد ' + n : 'اختار شركات من القايمة') + '</span>' +
        '<button class="lnk" data-act="sel-clear" type="button">إلغاء</button>' +
      '</div>' +
      (n ? '<div class="bulk-in-row">' +
        '<input class="in" id="bulk-in" placeholder="الملاحظة اللي تتضاف لكل المحدد…" value="' + esc(S.bulkText || '') + '" autocomplete="off">' +
        '<button class="btn-primary sm" data-act="bulk-add" type="button">أضف للمحدد</button>' +
      '</div>' : '') +
    '</div>';
  }

  function tabbar() {
    var tabs = [{ key: 'all', label: 'الكل' }]
      .concat(KINDS.map(function (k) { return { key: k.key, label: k.short || k.label }; }))
      .concat([{ key: 'transfer', label: 'تحويل' }, { key: 'bank', label: 'NBA' }, { key: 'defer', label: 'مرحّل' }]);
    // «الكل» = مجموع المتبقي في كل الفئات الظاهرة (كارت ممكن يتحسب في نوعه وفي NBA مع بعض)
    var counts = {};
    tabs.forEach(function (t) { counts[t.key] = openCountFor(t.key); });
    var allSum = tabs.filter(function (t) { return t.key !== 'all'; })
      .reduce(function (a, t) { return a + (Number(counts[t.key]) || 0); }, 0);
    return '<nav class="tabbar">' +
      '<button class="tab-help" data-act="cnt-help" type="button" aria-label="معنى العدادات">؟</button>' +
      tabs.map(function (t) {
        var n = (t.key === 'all') ? allSum : counts[t.key];
        var badge = '<span class="tab-n' + (n ? '' : ' zero') + '">' + n + '</span>';
        var alert = (t.key === 'defer' && waitingReplyList().length) ? ' tab-alert' : '';
        // «تحويل» مش نوع مستقل: بيفتح شيت بالكروت اللي اتحوّلت بدل تاب فاضي
        if (t.key === 'transfer') {
          return '<button class="tab t-transfer" type="button" data-act="nums" data-k="transfer" data-day="' + esc(selDay()) + '">' + esc(t.label) + badge + '</button>';
        }
        return '<button class="tab t-' + t.key + alert + (S.tab === t.key ? ' on' : '') + '" data-act="tab" data-tab="' + t.key + '" type="button">' + esc(t.label) + badge + '</button>';
      }).join('') +
    '</nav>';
  }

  function tabMatch(it) {
    if (S.tab === 'cal') return true;
    if (S.tab === 'defer') return isDeferred(it);
    if (S.tab === 'wait') return it.state === 'wait';
    if (S.tab === 'transfer') return !!it.transfer;
    if (S.tab === 'bank') return isNba(it);
    if (S.tab === 'cancel') return it.state === 'cancel';
    if (it.state === 'wait' || it.state === 'post' || it.state === 'noans' || it.state === 'cancel') return false;
    if (S.tab === 'all') return true;
    return kindOf(it) === S.tab && !it.transfer;
  }

  function viewCal() {
    var t = todayISO();
    var quick = [
      { label: 'إمبارح', iso: shiftISO(t, -1) },
      { label: 'النهاردة', iso: t },
      { label: 'بكرة', iso: shiftISO(t, 1) },
      { label: 'بعد بكرة', iso: shiftISO(t, 2) }
    ];
    var h = '<div class="cal">' +
      '<div class="cal-quick">' +
        quick.map(function (q) {
          return '<button class="fchip' + (S.calDate === q.iso ? ' on' : '') + '" data-act="calday" data-iso="' + q.iso + '" type="button">' + esc(q.label) + '</button>';
        }).join('') +
      '</div>' +
      '<label class="cal-date"><span>تاريخ من التقويم</span>' +
        '<input class="in" type="date" name="caldate" value="' + esc(S.calDate) + '">' +
      '</label>' +
    '</div>';

    var items = dayItems(S.calDate);
    var rel = relLabel(S.calDate);
    var calGroups = buildDayGroups(S.calDate).sort(sortGroups);
    h += '<section class="day">' +
      '<div class="day-head">' +
        '<div class="day-l"><div class="day-d">' + esc(fmtDay(S.calDate)) + '</div>' +
          (rel ? '<span class="chip-rel">' + esc(rel) + '</span>' : '') + '</div>' +
        '<div class="day-c">' + countLabel(items.length) + '</div>' +
      '</div>';
    if (!items.length) {
      h += '<div class="grp-empty">مفيش حاجة في اليوم ده.</div>';
    } else {
      h += renderGroupList(calGroups);
    }
    h += '<button class="addrow" data-act="add" data-date="' + esc(S.calDate) + '" data-kind="volt" type="button">+ إضافة</button>';
    h += '</section>';
    return h + viewFoot();
  }

  function notifRow() {
    if (typeof Notification === 'undefined') return '';
    var perm = Notification.permission;
    var on = perm === 'granted' && notifPref();
    var body;
    if (perm === 'denied') body = '<span class="notif-s off">مرفوضة من إعدادات المتصفح — فعّلها من إعدادات الموقع</span>';
    else if (perm === 'granted') body = '<button class="notif-sw' + (on ? ' on' : '') + '" data-act="notif-toggle" type="button">' + (on ? 'شغالة' : 'مقفولة') + '</button>';
    else body = '<button class="notif-sw" data-act="notif-toggle" type="button">شغّلها</button>';
    return '<div class="notif-row"><span class="notif-l">تنبيهات الموبايل</span>' + body + '</div>';
  }

  function viewFoot() {
    return '<footer class="foot">' +
      notifRow() +
      '<span>البيانات محفوظة على جهازك · <span class="build">' + esc(BUILD) + '</span></span>' +
      '<span class="foot-bk">' + (S.lastBackup
        ? 'آخر نسخة: ' + esc(fmtDayShort(isoOf(S.lastBackup)))
        : 'مفيش نسخة احتياطية لسه') + '</span>' +
    '</footer>';
  }

  function isoOf(ms) {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(new Date(Number(ms)));
    } catch (e) { return todayISO(); }
  }

  function parseKwt(dateStr, timeStr) {
    var d = String(dateStr || '');
    var m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return 0;
    var t = String(timeStr || '').match(/^(\d{1,2}):(\d{2})/);
    var hh = t ? Number(t[1]) : 0, mm = t ? Number(t[2]) : 0;
    var ms = Date.parse(m[1] + '-' + m[2] + '-' + m[3] + 'T' +
      String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':00+03:00');
    return isNaN(ms) ? 0 : ms;
  }

  var VOLT_MS = 3 * 60 * 60 * 1000;
  var NEAR_MS = 2 * 60 * 60 * 1000;
  var TZ_OFFSET_MS = 3 * 60 * 60 * 1000; // Kuwait, no DST

  function reportTime(it) {
    if (it.arrivedAt) return Number(it.arrivedAt);
    var pk = parseKwt(it.date, it.at);
    if (pk) return pk;
    if (it.createdAt) return Number(it.createdAt);
    var d = String(it.date || '');
    var parts = d.split('-').map(Number);
    if (parts.length !== 3 || !parts[0]) return null;
    var hh = 0, mm = 0;
    var m = String(it.at || '').match(/^(\d{1,2}):(\d{2})/);
    if (m) { hh = Number(m[1]); mm = Number(m[2]); }
    return Date.UTC(parts[0], parts[1] - 1, parts[2], hh, mm) - TZ_OFFSET_MS;
  }

  function fmtDT(ms) {
    if (!ms) return '';
    try {
      return new Intl.DateTimeFormat('ar-KW-u-nu-latn', {
        day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ
      }).format(new Date(Number(ms)));
    } catch (e) { return ''; }
  }

  function fmtLogTime(ms) {
    if (!ms) return '';
    try {
      var d = new Date(Number(ms));
      var day = new Intl.DateTimeFormat('ar-KW-u-nu-latn', { day: 'numeric', month: 'short', timeZone: TZ }).format(d);
      var hm = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: TZ }).format(d);
      var m = hm.match(/(\d{1,2}):(\d{2})\s*([ap])/i);
      var t = m ? (Number(m[1]) + ':' + m[2] + ' ' + (m[3].toLowerCase() === 'p' ? '\u0645' : '\u0635')) : hm;
      return day + ' \u00b7 ' + t;
    } catch (e) { return ''; }
  }

  function logList(it) {
    if (!it) return [];
    if (Array.isArray(it.logs) && it.logs.length) return it.logs;
    return normLogs(it, it.arrivedAt || Date.now());
  }

  function normLogs(x, baseAt) {
    var out = [];
    if (x && Array.isArray(x.logs)) {
      x.logs.forEach(function (l) {
        if (!l) return;
        var txt = String(l.text != null ? l.text : (l.note || '')).trim();
        if (!txt) return;
        if (typeof NOTE_RENAMES !== 'undefined' && NOTE_RENAMES && NOTE_RENAMES[txt]) txt = NOTE_RENAMES[txt];
        out.push({ id: l.id || uid(), at: Number(l.at) || Number(l.ts) || baseAt || Date.now(), text: txt });
      });
    }
    if (!out.length && x && String(x.notes || '').trim()) {
      out.push({ id: uid(), at: baseAt || Date.now(), text: String(x.notes).trim() });
    }
    out.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    return out;
  }

  function toLocalInput(ms) {
    if (!ms) return '';
    var d = new Date(Number(ms) + TZ_OFFSET_MS);
    return d.toISOString().slice(0, 16);
  }

  function fromLocalInput(str) {
    if (!str) return 0;
    var t = Date.parse(str + ':00Z');
    return isNaN(t) ? 0 : t - TZ_OFFSET_MS;
  }

  function voltRunning(it) {
    var st = eff(it).state || '';
    if (st === 'done' || st === 'wait' || st === 'post' || st === 'noans' || st === 'cancel') return false;
    return reportTime(it) != null;
  }

  // بداية العدّاد: لحظة ما الكارت اتسجل في التطبيق أو لحظة ما اتحوّل لنوع تاني.
  // وقت الإيميل (reportTime) معلومة على الكارت بس، مش هو اللي بيشغّل العدّاد.
  function clockBase(it) {
    var c = Number(it.clockAt) || 0;
    if (c) return c;
    var cr = Number(it.createdAt) || 0;
    if (cr) return cr;
    return reportTime(it);
  }

  // تراكيب: المهلة لحد 10:00 صباح تاني يوم من بداية العدّاد. الباقي: 3 ساعات.
  function deadlineBase(it) {
    var base = clockBase(it);
    if (base == null) return null;
    if (kindOf(it) === 'new') {
      var d = new Date(Number(base) + TZ_OFFSET_MS);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 10, 0, 0) - TZ_OFFSET_MS;
    }
    return Number(base) + VOLT_MS;
  }

  // كارت مترحّل: الميعاد بيفضل بنفس الساعة بس على يوم الترحيل — فمايولّعش تنبيه النهاردة
  function deadlineOf(it) {
    var dl = deadlineBase(it);
    if (dl == null) return null;
    if (!isDeferred(it)) return dl;
    var pd = String(it.deferTo || '').split('-').map(Number);
    if (pd.length !== 3 || !pd[0]) return dl;
    if (kindOf(it) === 'new') return Date.UTC(pd[0], pd[1] - 1, pd[2], 10, 0, 0) - TZ_OFFSET_MS;
    var k = new Date(Number(dl) + TZ_OFFSET_MS);
    return Date.UTC(pd[0], pd[1] - 1, pd[2], k.getUTCHours(), k.getUTCMinutes(), 0) - TZ_OFFSET_MS;
  }

  function dueStage(it) {
    if (!voltRunning(it)) return 0;
    var dl = deadlineOf(it);
    if (dl == null) return 0;
    var left = dl - Date.now();
    if (left <= 0) return 2;
    if (left <= NEAR_MS) return 1;
    return 0;
  }

  function isDanger(it) { return dueStage(it) === 2; }

  function cdText(it) {
    var dl = deadlineOf(it);
    if (dl == null) return '';
    var left = dl - Date.now();
    var over = left <= 0;
    var rest = Math.abs(left);
    var h = Math.floor(rest / 3600000);
    var mm = Math.floor((rest % 3600000) / 60000);
    var hm = h ? h + ' س ' + mm + ' د' : mm + ' د';
    if (over) return 'متأخر ' + hm;
    return 'باقي ' + hm;
  }

  function dueNote(it) {
    var dl = deadlineOf(it);
    if (dl == null) return '';
    if (kindOf(it) === 'new') return 'التركيب لحد ' + fmtDayShort(isoDateKwt(dl)) + ' 10:00 ص';
    return '';
  }

  function dangerSig() {
    return S.items.filter(isDanger).map(function (x) { return x.id; }).sort().join(',');
  }

  function typeOrder(k) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].key === k) return i;
    return 9;
  }

  // ميعاد فات ومحدش لمسه: يطلع بالأحمر في أول القايمة
  function deadlineLate(it) {
    if (!it) return false;
    var st = it.state || '';
    if (st === 'done' || st === 'cancel' || st === 'post' || st === 'noans') return false;
    if (doneAtOf(it)) return false;
    if (it.carriedFrom && String(it.date || '') === todayISO()) return false;
    var dl = deadlineOf(it);
    return dl != null && dl < Date.now();
  }

  function deadlineSoonList() {
    var now = Date.now();
    return (S.items || []).filter(function (it) {
      if (deadlineLate(it)) return false;
      var dl = deadlineOf(it);
      if (dl == null) return false;
      var left = dl - now;
      return left > 0 && left <= 3600000;
    }).sort(function (a, b) { return deadlineOf(a) - deadlineOf(b); });
  }

  function deadlineSoonBar() {
    var soon = deadlineSoonList();
    if (!soon.length) return '';
    return '<section class="vrem dlbar">' +
      '<div class="vrem-t">ميعاد قرب — فاضل أقل من ساعة</div>' +
      '<div class="vrem-d">' + soon.slice(0, 3).map(function (it) {
        return esc(String(it.merchant || '').trim() || 'بدون اسم') + ' · ' + esc(fmtClock(deadlineOf(it)));
      }).join(' — ') + (soon.length > 3 ? ' و' + arDigits(soon.length - 3) + ' كمان' : '') + '</div>' +
      (soon.length === 1 ? alertDoneButton(soon[0].id) : '') +
    '</section>';
  }

  function checkDeadlineHour() {
    var m = notifiedMap(), changed = false, today = todayISO();
    (S.items || []).forEach(function (it) {
      if (deadlineLate(it)) return;
      var dl = deadlineOf(it);
      if (dl == null) return;
      if (isoDateKwt(dl) !== today) return;
      var left = dl - Date.now();
      if (left <= 0 || left > 3600000) return;
      var key = 'dlh|' + it.id + '|' + today;
      if (m[key]) return;
      m[key] = Date.now(); changed = true;
      var who = String(it.merchant || '').trim() || 'بدون اسم';
      var ref = mainRefOf(it);
      var tms2 = termList(it);
      var body = who + (tms2.length ? ' · ترمينال ' + tms2[0] : '') + ' · فاضل ' + durText(left) + ' على الميعاد (' + fmtClock(dl) + ')';
      clearCardNotices(it.id, ['deadline', 'volt']);
      if (notifReady()) {
        var nc1 = pushNotice(left <= 35 * 60000 ? 'باقي لك نص ساعة' : 'باقي لك ساعة', body, 'deadline', key);
        if (nc1) { nc1.cardId = it.id; storeSave().catch(function () {}); }
        notifyNow(left <= 35 * 60000 ? 'باقي لك نص ساعة' : 'باقي لك ساعة', body, key);
      } else {
        buzz();
      }
    });
    if (changed) saveNotified(m);
  }

  function sortItems(a, b) {
    var la = deadlineLate(a) ? 0 : 1, lb = deadlineLate(b) ? 0 : 1;
    if (la !== lb) return la - lb;
    var da = isDanger(a) ? 0 : 1, db = isDanger(b) ? 0 : 1;
    if (da !== db) return da - db;
    var t = String(a.at || '').localeCompare(String(b.at || ''));
    if (t) return t;
    return (a.createdAt || 0) - (b.createdAt || 0);
  }

  function normName(v) {
    return String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  var GENERIC_FIRST = ['شركة', 'شركه', 'مؤسسة', 'مؤسسه', 'مؤسسة.', 'company', 'co', 'co.', 'مطعم', 'مقهى', 'كافيه', 'كافي'];

  function companyWords(name) {
    return String(name || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  }

  function companyIdx(w) {
    return (GENERIC_FIRST.indexOf(normName(w[0])) !== -1 && w.length > 1) ? 1 : 0;
  }

  function companyKey(name) {
    var w = companyWords(name);
    if (!w.length) return '';
    return normName(w[companyIdx(w)]);
  }

  // عدد الكروت زي ما بتظهر في القايمة: طلبات نفس الشركة بتتلم في كارت واحد (سطر لكل طلب)
  // عدد الكروت: كل كارت = ١ حتى لو نفس الشركة، واللي ميتعدش مرتين هو نفس الكارت المكرر
  function cardCount(list) {
    var seen = {}, n = 0;
    (list || []).forEach(function (it) {
      var rk = cardRefKey(it);
      if (seen[rk]) return;
      seen[rk] = 1;
      n++;
    });
    return n;
  }

  // الاسم العربي الأول والإنجليزي جنبه. مفيش تخمين: لو العربي مش موجود يظهر الإنجليزي زي ما هو.
  function arNameOf(it) {
    var v = String((it && it.nameAr) || '').trim();
    if (v) return v;
    var m = /الاسم العربي:\s*([^·\n]+)/.exec(String((it && it.notes) || ''));
    return m ? String(m[1]).trim() : '';
  }

  // رقم الجهاز القديم لو مكتوب في الملاحظة (زي «القديم 26233647» أو «old 26233647»).
  // مفيش تخمين: لازم الرقم نفسه مكتوب في الملاحظة.
  function oldFromNotes(it) {
    var txt = String((it && it.notes) || '');
    if (!txt) return '';
    var re = /(?:الجهاز\s*)?(?:القديم|قديم)|old\s*(?:device|terminal)?/gi, m;
    while ((m = re.exec(txt))) {
      var after = txt.slice(m.index + m[0].length);
      var num = /^[\s:.\-–#]*([0-9]{6,12})(?![0-9])/.exec(after);
      if (!num) continue;
      var cand = num[1];
      if (termList(it).indexOf(cand) >= 0) continue;
      return cand;
    }
    return '';
  }

  function oldTermOf(it) {
    return String((it && it.oldTerminal) || '').trim() || oldFromNotes(it);
  }

  function dispName(it, fallback) {
    var en = String((it && it.merchant) || '').trim();
    var ar = arNameOf(it);
    if (ar && en && ar !== en) return ar + ' | ' + en;
    return ar || en || (fallback || 'بدون اسم');
  }

  // اسم الشركة بيتكتب لوحده: من كارت قديم بنفس رقم التاجر، أو نفس رقم الجهاز، أو نفس رقم الفولت.
  // مفيش تأليف — لو مفيش مصدر في بياناته، الاسم يفضل زي ما هو (فاضي).
  function nameLookup(seed) {
    if (!seed) return '';
    var mid = normTerm(seed.merchantNo);
    var fno = normTerm(seed.faultNo || seed.ref).toUpperCase();
    var ts = termList(seed).map(normTerm).filter(Boolean);
    if (!mid && !fno && !ts.length) return '';
    var best = '', bestAt = -1;
    (S.items || []).forEach(function (x) {
      if (!x || (seed.id && x.id === seed.id)) return;
      var nm = String(x.merchant || '').trim();
      if (!nm) return;
      var hit = (mid && normTerm(x.merchantNo) === mid) ||
                (fno && normTerm(x.faultNo || x.ref).toUpperCase() === fno) ||
                (ts.length && termList(x).map(normTerm).some(function (t) { return ts.indexOf(t) !== -1; }));
      if (!hit) return;
      var at = Number(x.arrivedAt) || Number(x.createdAt) || 0;
      if (at >= bestAt) { bestAt = at; best = nm; }
    });
    return best;
  }

  // رأس الكارت: اسم الشركة مكتوب جوّه الكارت نفسه، فوق كل حاجة
  function cardCoHtml(it) {
    var en = String((it && it.merchant) || '').trim();
    var ar = arNameOf(it);
    var first = ar || en, second = (ar && en && ar !== en) ? en : '';
    var ref = String((it && (it.faultNo || it.ref)) || '').trim();
    return '<div class="card-co">' +
      (ref ? '<div class="card-refrow"><span class="card-ref">' + esc(ref) + '</span></div>' : '') +
      '<div class="card-co-n' + (first ? '' : ' card-co-empty') + '" dir="auto">' + esc(first || 'غير محدد') + '</div>' +
      (second ? '<div class="card-co-e" dir="ltr">' + esc(second) + '</div>' : '') +
      '</div>';
  }

  // شيب صغير: النوع · البنك · الحالة والوقت · رقم الجهاز
  function cardChipsHtml(it) {
    var v = eff(it), st = v.state || '';
    var t = termList(it);
    var out = '<div class="card-chips">' +
      '<span class="cch cch-k k-' + kindOf(it) + '">' + esc(kindLabel(kindOf(it))) + '</span>' +
      (it.bank ? '<span class="cch cch-b">' + esc(String(it.bank)) + '</span>' : '') +
      '<span class="cch cch-s' + (st === 'done' ? ' on' : '') + '">' + esc(st === 'done' ? (doneLine(it) || 'تم الإنجاز') : (st === 'cancel' ? 'كنسل' : 'لسه مفتوح')) + '</span>' +
      (t.length ? '<span class="cch cch-t" dir="ltr">' + esc(t[0]) + (t.length > 1 ? ' +' + (t.length - 1) : '') + '</span>' : '') +
      (it.date ? '<span class="cch cch-d">مسجل ' + esc(fmtDayShort(String(it.date).slice(0, 10))) + '</span>' : '') +
      ((it.carriedFrom || it.deferFrom) ? '<span class="cch cch-c">مرحّل من ' + esc(fmtDayShort(String(it.carriedFrom || it.deferFrom).slice(0, 10))) + '</span>' : '') +
      ((it.review && it.review.length) ? '<button class="cch cch-rv" data-act="rv-clear" data-id="' + esc(it.id) + '" type="button">راجعه</button>' : '') +
      '</div>';
    return out;
  }

  function companyLabel(name) {
    var w = companyWords(name);
    if (!w.length) return '';
    return w[companyIdx(w)];
  }

  function groupKey(it) {
    if (isReplacement(it)) return 'replacement|' + it.id;
    return kindOf(it) + '|' + (companyKey(it.merchant) || ('#' + it.id)) + '|' +
      String(it.faultNo || it.ref || '').trim().toLowerCase();
  }

  function dayItems(iso) {
    return S.items.filter(function (it) {
      if (S.tab === 'transfer') return !!it.transfer && it.state !== 'cancel';
      if (S.tab === 'bank') return isNba(it) && it.state !== 'cancel';
      if (!inDay(it, iso)) return false;
      if (S.filter !== 'all' && (it.source || '') !== S.filter) return false;
      if (S.tab === 'wait') return it.state === 'wait';
      if (S.tab === 'bank') return isNba(it);
      if (S.tab === 'cancel') return it.state === 'cancel';
      if (it.state === 'post' || it.state === 'noans' || it.state === 'cancel') return false;
      if (S.tab === 'cal') return true;
      // الشريط والقايمة بيعرضوا اللي لسه ماخلصش بس (نفس دالة isOpenCard)
      if (!isOpenCard(it)) return false;
      if (isNba(it)) return false;   // مستني البنك: مكانه تاب NBA
      if (S.tab === 'all') return true;
      // النوع بيتحسب على النوع الأصلي: كارت فولت مستني البنك يفضل فولت في تاب فولت
      return kindOf(it) === S.tab && !it.transfer;
    });
  }

  function groupItems(list) {
    var order = [], map = {};
    list.forEach(function (it) {
      var k = groupKey(it);
      if (!map[k]) { map[k] = []; order.push(k); }
      map[k].push(it);
    });
    var out = [];
    order.forEach(function (k) {
      var items = map[k].slice().sort(sortItems);
      if (items.length === 1 && items[0].state === 'wait' && S.tab === 'wait') return;
      out.push({
        key: k,
        items: items,
        grouped: items.length >= 2,
        label: companyLabel(items[0].merchant) || String(items[0].merchant || ''),
        co: companyKey(items[0].merchant) ? (kindOf(items[0]) + '|' + companyKey(items[0].merchant)) : '',
      disp: dispName(items[0])
      });
    });
    return out;
  }

  function buildDayGroups(iso) {
    var list = dayItems(iso);
    if (S.viewDate === iso || S.tab === 'wait' || S.tab === 'bank' || S.tab === 'cancel') return { main: groupItems(list), done: [] };
    var todo = [], done = [];
    list.forEach(function (it) { (it.state === 'done' ? done : todo).push(it); });
    return { main: groupItems(todo), done: groupItems(done) };
  }

  function groupDanger(g) {
    return g.items.some(isDanger);
  }

  function groupTime(g) {
    var t = '';
    g.items.forEach(function (x) { var a = String(x.at || ''); if (a && (!t || a < t)) t = a; });
    return t;
  }

  function aggState(items) {
    var all = function (v) {
      return items.every(function (x) { return (x.state || '') === v; });
    };
    if (all('done')) return 'done';
    if (all('wait')) return 'wait';
    if (items.some(function (x) { return x.state === 'wip'; })) return 'wip';
    return '';
  }

  function sortGroups(a, b) {
    var da = groupDanger(a) ? 0 : 1, db = groupDanger(b) ? 0 : 1;
    if (da !== db) return da - db;
    var ta = groupTime(a), tb = groupTime(b);
    if (ta !== tb) return ta < tb ? -1 : 1;
    return 0;
  }

  // single source of truth for "everything registered on this day":
  // every item whatever its state, counted under its own kind; NBA is a flag, not a bucket.
  function regDayOf(it) {
    var t = Number(it.createdAt) || 0;
    if (t) return isoDateKwt(t);
    return it.date || '';
  }

  function dayTotalParts(iso) {
    var cards = {}, devs = {}, devNo = 0;
    S.items.forEach(function (it) {
      if (!inDay(it, iso)) return;
      var k = kindOf(it);
      // الكارت = شركة واحدة في اليوم، حتى لو ليها أكتر من طلب (سطر لكل طلب جوه الكارت)
      var ck = companyKey(it.merchant) || ('#' + it.id);
      if (!cards[k]) cards[k] = {};
      cards[k][ck] = 1;
      if (k === 'new') {
        // الجهاز القديم في التبديل بيتحسب مع الأجهزة: الرقم القديم جزء من شغل اليوم
        var tl = termList(it);
        var oldT = oldTermOf(it);
        if (oldT) tl = tl.concat([oldT]);
        if (tl.length) { tl.forEach(function (t2) { devs[normTerm(t2)] = 1; }); }
        else devNo++;
      }
    });
    var by = {}, total = 0;
    Object.keys(cards).forEach(function (k) { by[k] = Object.keys(cards[k]).length; total += by[k]; });
    return { by: by, total: total, newDev: Object.keys(devs).length + devNo, cos: by['new'] || 0 };
  }


  // الكروت المفتوحة اللي فاتت على أيام قبل النهاردة (الترحيل) — التحويل مستثنى لأنه بيتعامل في تاب تحويل
  function lateOpenItems() {
    var today = todayISO();
    return S.items.filter(function (it) {
      var d = String(it.date || '');
      if (!d || d >= today) return false;
      if (it.transfer) return false;
      var st = it.state || '';
      if (st === 'done' || st === 'cancel' || st === 'post' || st === 'noans') return false;
      if (doneAtOf(it)) return false;
      var k = kindOf(it);
      return k === 'new' || k === 'volt' || k === 'approve' || k === 'remove';
    });
  }

  /* ---------- ترحيل قايمة NBA لوحدها ١٢ بالليل ---------- */

  // البند المفتوح في NBA بيكمّل معاه لليوم الجديد، والمقفول يفضل بتاريخ اليوم اللي خلص فيه.
  // اليوم اللي سابته القايمة بيتسجل في سجل بالأيام يرجعله في أي وقت.
  function nbaSnapshotLog(today) {
    var log = S.nbaLog || (S.nbaLog = {});
    var byDay = {};
    (S.items || []).forEach(function (it) {
      if (!isNba(it)) return;
      var d = String(it.date || '');
      if (!d || d >= today) return;
      if (!byDay[d]) byDay[d] = [];
      byDay[d].push({
        id: it.id,
        merchant: String(it.merchant || ''),
        faultNo: String(it.faultNo || it.ref || ''),
        terminal: termList(it)[0] || '',
        kind: kindOf(it),
        done: (it.state || '') === 'done'
      });
    });
    Object.keys(byDay).forEach(function (d) {
      log[d] = byDay[d];
      if (log[d].length > 400) log[d] = log[d].slice(-400);
    });
  }

  function nbaAutoCarry(silent) {
    var today = todayISO();
    var moved = [];
    nbaSnapshotLog(today);
    var next = (S.items || []).map(function (it) {
      if (!isNba(it)) return it;
      if ((it.state || '') === 'cancel') return it;
      var d = String(it.date || '');
      if (!d || d >= today) return it;
      // البند اللي خلص بيتقفل ويتسجل بتاريخ اليوم اللي خلص فيه
      if ((it.state || '') === 'done' || doneAtOf(it)) return it;
      moved.push(it);
      return Object.assign({}, it, {
        date: today,
        carriedFrom: String(it.carriedFrom || d),
        carriedAt: Date.now(),
        nbaCarried: Number(it.nbaCarried || 0) + 1
      });
    });
    if (!moved.length) {
      S.nbaRolledOn = today;
      if (!S.nbaLastMove || String(S.nbaLastMove.date || '') !== today) S.nbaLastMove = { date: today, n: 0 };
      return Promise.resolve(0);
    }
    S.items = next;
    S.nbaRolledOn = today;
    S.nbaLastMove = { date: today, n: cardCount(moved) };
    return storeSave().then(function () {
      if (!silent) {
        S.notice = 'قايمة NBA اترحلت لوحدها — ' + arDigits(cardCount(moved)) + ' كارت مفتوح كمّل معاك لليوم الجديد.';
        render();
      }
      return moved.length;
    }).catch(function () { return 0; });
  }

  // الترحيل بيحصل على ١٢ بالليل حتى لو التطبيق مقفول: أول ما يفتح بيحسب اليوم ويظبط
  function nbaDayTick() {
    if (S.nbaRolledOn === todayISO()) return;
    nbaAutoCarry(false);
  }

  function armNbaMidnight() {
    try {
      var now = Date.now();
      var at = parseKwt(shiftISO(isoDateKwt(now), 1), '00:00') + 5000;
      var wait = Math.max(20000, at - now);
      setTimeout(function () {
        nbaDayTick();
        armNbaMidnight();
      }, Math.min(wait, 2147000000));
    } catch (e) {}
  }

  function nbaLogDays() {
    var log = S.nbaLog || {};
    return Object.keys(log).filter(function (d) { return log[d] && log[d].length; }).sort().reverse();
  }

  function nbaBarHtml() {
    if (S.tab !== 'bank') return '';
    var days = nbaLogDays();
    var n = (S.items || []).filter(isNba).length;
    return '<div class="nba-bar">' +
      '<div class="nba-bar-t">قايمة NBA بترحّل لوحدها كل يوم 12 بالليل — المفتوح بيكمّل معاك، والمقفول بيتسجل بتاريخه.</div>' +
      '<div class="nba-bar-b">' +
        '<span class="nba-bar-n">' + esc(arDigits(n) + ' في القايمة') + '</span>' +
        (days.length ? '<button class="mini-edit" data-act="nba-log" type="button">سجل الأيام (' + arDigits(days.length) + ')</button>' : '') +
      '</div>' +
    '</div>';
  }

  function viewNbaLog() {
    var days = nbaLogDays();
    var h = '<div class="sheet-bg" data-act="sheet-close"></div>' +
      '<div class="sheet sheet-nums" role="dialog" aria-modal="true">' +
        '<div class="sheet-h"><div class="sheet-t">سجل قايمة NBA</div>' +
          '<button class="ico" data-act="sheet-close" type="button" aria-label="إغلاق">✕</button></div>' +
        '<div class="nums-meta">كل يوم قايمة NBA بتاعته محفوظة هنا — تقدر ترجع لأي يوم.</div>' +
        '<div class="sheet-b nums-b">';
    if (!days.length) {
      h += '<div class="nums-empty">مفيش أيام في السجل لسه — السجل بيبدأ من أول ترحيل 12 بالليل.</div>';
    } else {
      h += '<div class="nba-log">' + days.map(function (d) {
        var list = S.nbaLog[d] || [];
        var openN = list.filter(function (x) { return !x.done; }).length;
        var on = !!(S.nbaLogOpen && S.nbaLogOpen[d]);
        var hh = '<div class="nba-day">' +
          '<button class="nba-day-h" data-act="nba-log-day" data-day="' + esc(d) + '" type="button">' +
            '<span class="nba-day-d">' + esc(fmtDay(d)) + '</span>' +
            '<span class="nba-day-n">' + esc(cardCount(list)) + (openN ? ' · ' + arDigits(openN) + ' مفتوح' : ' · كله مقفول') + '</span>' +
            '<span class="nba-day-a' + (on ? ' on' : '') + '">‹</span>' +
          '</button>';
        if (on) {
          hh += '<div class="nba-day-b">' + list.map(function (x) {
            var live = (S.items || []).filter(function (it) { return it.id === x.id; })[0];
            return '<button class="nba-row" data-act="' + (live ? 'nba-log-open' : 'nba-log-noop') + '" data-id="' + esc(x.id) + '" type="button">' +
              '<span class="nba-row-co" dir="auto">' + esc(x.merchant || 'غير محدد') + '</span>' +
              '<span class="nba-row-r" dir="ltr">' + esc([x.faultNo, x.terminal].filter(Boolean).join(' · ')) + '</span>' +
              '<span class="stchip ' + (x.done ? 's-done' : 's-bank') + '">' + (x.done ? 'خلص' : 'مفتوح') + '</span>' +
            '</button>';
          }).join('') + '</div>';
        }
        return hh + '</div>';
      }).join('') + '</div>';
    }
    h += '</div></div>';
    return h;
  }

  function lateDaysText(list) {
    var seen = {};
    (list || []).forEach(function (it) { seen[String(it.date || '')] = 1; });
    var days = Object.keys(seen).filter(Boolean).sort();
    var y = isoOf(Date.now() - 86400000);
    if (days.length === 1 && days[0] === y) return 'من أمس';
    if (days.length === 1) return 'من ' + fmtDayShort(days[0]);
    return 'من أيام سابقة';
  }

  // عدد المتأخرات مفصول بالنوع زي ما هو عايزه: تركيب 1 · فولت 1 · أبروف 1 · ريمونال 1 · NBA 1
  function lateCountText(list) {
    var c = { new:0, volt:0, approve:0, remove:0, nba:0 };
    var seen = {};
    (list || []).forEach(function (it) {
      var k = kindOf(it);
      // كارت = ١ حتى لو نفس الشركة؛ اللي ميتعدش مرتين هو نفس الكارت المكرر
      var rk = cardRefKey(it);
      if (!seen[k + '|' + rk]) { seen[k + '|' + rk] = 1; if (c[k] != null) c[k]++; }
      if (isNba(it) && k !== 'new' && !seen['nba|' + rk]) { seen['nba|' + rk] = 1; c.nba++; }
    });
    var parts = [];
    if (c['new']) parts.push('تركيب ' + arDigits(c['new']));
    if (c.volt) parts.push('فولت ' + arDigits(c.volt));
    if (c.approve) parts.push('أبروف ' + arDigits(c.approve));
    if (c.remove) parts.push('ريموفال ' + arDigits(c.remove));
    if (c.nba) parts.push('NBA ' + arDigits(c.nba));
    return parts.join(' · ');
  }

  function lateRowsHtml(list, max) {
    var m = max || 5;
    var rows = (list || []).slice(0, m).map(function (it) {
      var ref = String(it.faultNo || it.ref || '');
      var t0 = termList(it)[0] || '';
      var kk = kindOf(it);
      return '<div class="carry-r">' +
        '<span class="carry-r-co" dir="auto">' + esc(String(it.merchant || '').trim() || 'غير محدد') + '</span>' +
        '<span class="carry-r-meta" dir="ltr">' + esc([ref, t0].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="carry-r-k k-' + esc(kk) + '">' + esc(kindLabel(kk)) + '</span>' +
      '</div>';
    }).join('');
    var rest = (list || []).length - m;
    if (rest > 0) rows += '<div class="carry-more">و' + esc(arDigits(rest)) + ' كمان</div>';
    return rows ? '<div class="carry-list">' + rows + '</div>' : '';
  }

  // كام كارت NBA اترحّل لوحده النهاردة (الترحيل التلقائي بتاع ١٢ بالليل)
  function nbaCarriedTodayN() {
    var m = S.nbaLastMove;
    if (!m || String(m.date || '') !== todayISO()) return 0;
    return Number(m.n) || 0;
  }

  function carryBarHtml() {
    if (S.viewDate && S.viewDate !== todayISO()) return '';
    var late = lateOpenItems(), n = cardCount(late);
    var skipped = String((S.settings || {}).carrySkip || '') === todayISO();
    var nbaN = nbaCarriedTodayN();
    var showAsk = !!n && !skipped;
    if (!showAsk && !nbaN) return '';
    var h = '';
    if (showAsk) {
      h += '<div class="carry-h"><span class="carry-t">فيه ' + esc(arDigits(n)) + ' كارت لسه مفتوح ' + esc(lateDaysText(late)) + '</span></div>' +
        '<div class="carry-n" dir="auto">' + esc(lateCountText(late)) + '</div>' +
        lateRowsHtml(late, 5) +
        '<div class="carry-s">تحب أرقّيهم على النهاردة وتعدّهم من جديد؟ اللي خلص أو اتكنسل أو اتحوّل مش هيتلمس.</div>' +
        '<div class="carry-acts">' +
          '<button class="rep-btn primary" data-act="carry-yes" type="button">ترحيل لليوم</button>' +
          '<button class="rep-btn" data-act="carry-no" type="button">مش دلوقتي</button>' +
        '</div>';
    }
    if (nbaN) {
      h += '<div class="carry-nba">قايمة NBA بترحّل لوحدها ١٢ بالليل — ' + esc(arDigits(nbaN)) + ' كارت كمّل معاك للنهاردة.</div>';
    }
    return '<div class="carry' + (showAsk ? '' : ' carry-thin') + '">' + h + '</div>';
  }

  function carryQuietHtml() {
    if (S.viewDate && S.viewDate !== todayISO()) return '';
    var late = lateOpenItems(), n = cardCount(late);
    if (!n) return '';
    if (String((S.settings || {}).carrySkip || '') !== todayISO()) return '';
    return '<button class="carry-quiet" data-act="carry-open" type="button">مؤجل ' + esc(lateDaysText(late)) + ' (' + esc(arDigits(n)) + ') — ' + esc(lateCountText(late)) + ' · اعرضهم</button>';
  }

  function carryLate() {
    var today = todayISO(), late = lateOpenItems();
    if (!late.length) return Promise.resolve();
    var ids = {};
    late.forEach(function (it) { ids[it.id] = 1; });
    var next = S.items.map(function (it) {
      if (!ids[it.id]) return it;
      var from = String(it.carriedFrom || it.date || '');
      return Object.assign({}, it, {
        date: today,
        carriedFrom: from,
        carriedAt: Date.now(),
        logs: logList(it).concat([{ id: uid(), at: Date.now(), text: 'اترحّل من ' + fmtDayShort(from) }])
      });
    });
    return commit(next).then(function () {
      S.notice = 'اترحّل ' + arDigits(cardCount(late)) + ' كارت على النهاردة.';
      render();
    }).catch(function () {});
  }

  function skipCarry() {
    S.settings = S.settings || {};
    S.settings.carrySkip = todayISO();
    storeSave().catch(function () {});
    render();
  }

  function stateLabel(st) {
    if (st === 'wait') return 'في الانتظار';
    var x = STATES.filter(function (y) { return y.key === st; })[0];
    return x ? x.label : '';
  }

  function stateChip(st, kk) {
    if (!st) return '';
    var lbl = (st === 'done' && (kk === 'new' || kk === 'approve')) ? 'تم التسليم' : stateLabel(st);
    return '<span class="stchip s-' + st + '">' + lbl + '</span>';
  }

  function viewDay(d) {
    var items = d.items.slice().sort(sortItems);
    var groups = buildDayGroups(d.date);
    var todoN = 0;
    groups.main.forEach(function (g) { todoN += g.items.length; });
    var doneN = 0;
    groups.done.forEach(function (g) { doneN += g.items.length; });
    var rel = relLabel(d.date);
    var dsp = daySummaryParts(d.date);
    var sum = dsp.parts.filter(function (p2) { return p2.n; }).map(function (p2) {
      return (p2.key === 'new' ? 'تراكيب جديدة' : p2.label) + ' ' + p2.n;
    }).join(' · ');
    var devTotal = dsp.newDev;
    if (devTotal) sum += (sum ? ' · ' : '') + 'أجهزة التركيب ' + devTotal;
    var nbaN = 0;
    var h = '<section class="day">' +
      '<div class="day-head">' +
        '<div class="day-l"><div class="day-d">' + esc(fmtDay(d.date)) + '</div>' +
          (rel ? '<span class="chip-rel">' + esc(rel) + '</span>' : '') + '</div>' +
        '<div class="day-c">' + (todoN ? countLabel(todoN) : (doneN ? 'خلص كله' : 'مفيش مهام')) + '</div>' +
      '</div>' +
      (sum || nbaN ? '<div class="day-sum">إجمالي اليوم: ' + esc(sum) + (nbaN ? (sum ? ' · ' : '') + 'NBA ' + nbaN : '') + '</div>' : '');

    h += renderGroupList(groups.main.sort(sortGroups), true);

    if (false) {
      var achOn = !!S.achOpen[d.date];
      h += '<div class="ach">' +
        '<button class="ach-h" data-act="achtoggle" data-date="' + esc(d.date) + '" type="button">' +
          '<span class="ach-t">إنجازات اليوم</span>' +
          '<span class="stchip s-cnt">' + esc(countLabel(doneN)) + '</span>' +
          '<span class="ach-arrow' + (achOn ? ' on' : '') + '">' +
            '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M12 15.5 5.5 9l1.4-1.4L12 12.7l5.1-5.1L18.5 9 12 15.5Z"/></svg>' +
          '</span>' +
        '</button>';
      if (achOn) {
        h += '<div class="ach-b">';
        groups.done.sort(sortGroups).forEach(function (g) {
          h += g.grouped ? viewGroupRow({ key: 'ach|' + g.key, items: g.items, grouped: true, label: g.label }) : viewRow(g.items[0]);
        });
        h += '</div>';
      }
      h += '</div>';
    }

    var trDone = [];
    groups.done.forEach(function (g) { g.items.forEach(function (it) { if (it.transfer) trDone.push(it); }); });
    if (trDone.length) {
      h += '<div class="tr-done-h">تم التحويل <span class="stchip s-cnt">' + trDone.length + '</span></div>';
      trDone.sort(sortItems).forEach(function (it) { h += viewRow(it); });
    }
    h += '<button class="addrow" data-act="add" data-date="' + esc(d.date) + '" data-kind="volt" type="button">+ إضافة</button>';
    if (!todoN) {
      var tn = '';
      if (S.tab === 'all') tn = 'حاجة';
      else if (S.tab === 'bank') tn = 'NBA';
      else {
        var kd = KINDS.filter(function (k) { return k.key === S.tab; })[0];
        tn = kd ? (kd.short || kd.label) : 'مهام';
      }
      var em = S.tab === 'all' ? 'مفيش حاجة مفتوحة — خلصت كل حاجة ✓'
        : (S.tab === 'new' ? 'مفيش ' + tn + ' مفتوحة — خلصت كل حاجة ✓' : 'مفيش ' + tn + ' مفتوح — خلصت كل حاجة ✓');
      h += '<div class="day-empty">' + esc(em) + '</div>';
    }
    return h + '</section>';
  }

  var SECTIONS = [
    { key: 'done',  label: 'تم الإنجاز' },
    { key: 'delivered', label: 'تم التسليم' },
    { key: 'bank',  label: 'موافقة البنك (NBA)' },
    { key: 'wait',  label: 'في الانتظار' },
    { key: 'cancel', label: 'كنسل' },
    { key: 'open',  label: 'لم يكتمل' }
  ];

  function sectionOf(it) {
    if (it.state === 'done') {
      if (isNba(it)) return 'bank';
      return kindOf(it) === 'new' ? 'delivered' : 'done';
    }
    if (it.state === 'post') return 'post';
    if (it.state === 'noans') return 'noans';
    if (it.state === 'cancel') return 'cancel';
    if (it.state === 'wait') return 'wait';
    return 'open';
  }

  // the single definition of "this item belongs to that day", used by the block,
  // the day card and the report page: the item's date is that day, OR it was
  // marked done (تم الإنجاز / تم التبديل) on that day.
  function inDay(it, iso) {
    // البند بيخص اليوم اللي متسجل فيه بس: يوم الإنجاز أو آخر تعديل مينقلوهوش ليوم تاني
    return String(it.date || '') === String(iso || '');
  }

  function reportItems(iso) {
    return S.items.filter(function (it) { return inDay(it, iso); })
      .sort(function (a, b) { return String(a.at || '').localeCompare(String(b.at || '')); });
  }

  function reportLine(it) {
    var bits = [it.merchant || 'بدون اسم'];
    var ref = String(it.faultNo || it.ref || '').trim();
    if (ref) bits.push(kindLabel(kindOf(it)) + ' رقم ' + ref);
    if (it.terminal) bits.push('جهاز ' + it.terminal);
    if (it.at) bits.push(it.at);
    var dl = doneLine(it);
    if (dl) bits.push(dl);
    var extra = String(it.defer || '').trim() || String(it.notes || '').trim();
    if (extra) bits.push(extra);
    return bits.join(' · ');
  }

  function repStateLabel(it) {
    var st = it.state || '';
    if (isDeferred(it)) return 'مرحّل';
    if (isNba(it) && kindOf(it) !== 'new') return 'NBA';
    if (st === 'done') return it.transfer ? 'تم التحويل' : ((kindOf(it) === 'new' || kindOf(it) === 'approve') ? 'تم التسليم' : 'تم الإنجاز');
    if (st === 'wait') return 'في الانتظار';
    if (st === 'wip') return 'قيد العمل';
    if (st === 'cancel') return 'كنسل';
    return 'لم يكتمل';
  }

  function repFlatRows(list) {
    var rows = list.slice().sort(function (a, b) {
      return String(a.at || '').localeCompare(String(b.at || ''));
    });
    return rows.map(function (it, i) {
      var t = String(it.at || '').trim();
      var dAt = doneAtOf(it);
      if (dAt && isoDateKwt(dAt) === it.date) t = hhmm(dAt) || t;
      return {
        n: i + 1,
        co: String(it.merchant || '').trim() || 'بدون اسم',
        kind: kindLabel(kindOf(it)),
        state: repStateLabel(it),
        when: fmtDayShort(it.date) + (t ? ' · ' + t : '')
      };
    });
  }

  function reportText(iso) {
    var list = reportItems(iso);
    var by = {}, elsewhere = [];
    list.forEach(function (it) {
      if ((it.state || '') === 'done') {
        var dHere = doneAtOf(it);
        if (!dHere || isoDateKwt(dHere) !== iso) { elsewhere.push(it); return; }
      }
      var k = sectionOf(it); (by[k] = by[k] || []).push(it);
    });
    var counts = SECTIONS.filter(function (x) { return by[x.key] && by[x.key].length; })
      .map(function (x) { return by[x.key].length + ' ' + x.label; }).join(' · ');
    var txt = 'تقرير ' + fmtDay(iso) + '\n';
    txt += (iso === todayISO() ? 'النهاردة: ' : 'اليوم ده: ') + countLabel(list.length) + (counts ? ' — ' + counts : '') + '\n';
    var da = (by.done || []).concat(by.delivered || []).concat(by.bank || []).filter(function (it) { return doneAtOf(it) && reportTime(it); });
    if (da.length) {
      var sm = 0;
      da.forEach(function (it) { sm += (doneAtOf(it) - reportTime(it)); });
      txt += 'متوسط مدة الإنجاز: ' + durText(Math.round(sm / da.length)) + '\n';
    }
    txt += 'ساعات الشغل: ' + hoursText(workMs(iso)) + ' · ' + periodsText(workCount(iso)) + '\n';
    if (list.length) {
      txt += '\nتفاصيل اليوم:\n';
      repFlatRows(list).forEach(function (r) {
        txt += r.n + ') ' + r.co + ' — ' + r.kind + ' · ' + r.state + ' · ' + r.when + '\n';
      });
    }
    SECTIONS.forEach(function (x) {
      var arr = by[x.key] || [];
      if (!arr.length) return;
      txt += '\n' + x.label + ' (' + arr.length + '):\n';
      arr.forEach(function (it) { txt += '• ' + reportLine(it) + '\n'; });
    });
    if (elsewhere.length) {
      txt += '\nمنجز في يوم تاني (' + elsewhere.length + '):\n';
      elsewhere.forEach(function (it) {
        var dAt = doneAtOf(it);
        txt += '• ' + reportLine(it) + (dAt ? ' · خلص ' + fmtDay(isoDateKwt(dAt)) : '') + '\n';
      });
    }
    return txt;
  }

  function pickClockOf(it) {
    var dAt = doneAtOf(it);
    if (dAt) return hhmm(dAt);
    var t = String(it.at || '');
    return /^\d{1,2}:\d{2}/.test(t) ? t : '12:00';
  }

  function selCount() {
    var n = 0;
    Object.keys(S.repSel || {}).forEach(function (k) { if (S.repSel[k]) n++; });
    return n;
  }

  function viewRepBulk() {
    var n = selCount();
    return '<div class="rep-bulk">' +
      '<div class="rep-bulk-h">ظبّط تاريخ الإنجاز' + (n ? ' (' + n + ' محدد)' : '') + '</div>' +
      '<div class="rep-bulk-f">' +
        '<input class="win" type="date" id="bdate" value="' + esc(todayISO()) + '">' +
        '<button class="work-btn sm" data-act="rep-bulk-apply" type="button"' + (n ? '' : ' disabled') + '>ظبّط للمحدد</button>' +
      '</div>' +
      '<div class="rep-bulk-n">' + (n ? 'دوس على أي مهمة تحت عشان تشيلها من التحديد.' : 'دوس على المهام اللي عايز تنقلها للتاريخ ده.') + '</div>' +
    '</div>';
  }

  function viewDoneAtEditor(it, dAt) {
    var dd = dAt ? isoDateKwt(dAt) : todayISO();
    var tt = dAt ? hhmm(dAt) : '';
    return '<div class="rep-datedit">' +
      '<div class="rep-datedit-h">تاريخ الإنجاز' + (dAt ? '' : ' (مش مسجل)') + '</div>' +
      '<div class="rep-datedit-f">' +
        '<input class="win" type="date" id="ddate-' + esc(it.id) + '" value="' + esc(dd) + '">' +
        '<input class="win" type="time" id="dtime-' + esc(it.id) + '" value="' + esc(tt) + '" aria-label="الوقت (اختياري)">' +
      '</div>' +
      '<button class="work-btn sm" data-act="doneat-save" data-id="' + esc(it.id) + '" type="button">حفظ تاريخ الإنجاز</button>' +
      '<div class="rep-datedit-n">لو التاريخ غلط عدّله هنا — التقرير والإنجازات وعدّاد اليوم بيتحسبوا على اليوم الجديد.</div>' +
    '</div>';
  }

  function readReportRoute() {
    var m = String(location.hash || '').match(/^#report=(\d{4}-\d{2}-\d{2})(?:&k=([a-z]+))?/);
    return m ? { date: m[1], kind: m[2] || '' } : null;
  }

  function reportStats(iso) {
    var list = reportItems(iso);
    var n = { total: list.length, done: 0, doneLate: 0, doneOn: 0, wait: 0, open: 0, late: 0 };
    list.forEach(function (it) {
      var st = it.state || '';
      var dl = deadlineOf(it);
      if (st === 'done') {
        var dAt = doneAtOf(it) || Date.now();
        if (dl != null && dAt > dl) { n.doneLate++; n.late++; } else n.doneOn++;
        n.done++;
      } else if (st === 'wait') {
        n.wait++;
        if (dl != null && Date.now() > dl) n.late++;
      } else if (st === 'cancel') {
        // cancelled stays out of the totals
      } else {
        n.open++;
        if (dl != null && Date.now() > dl) n.late++;
      }
    });
    return { list: list, n: n };
  }

  var BUCKETS = [
    { key: 'volt',    label: 'فولت منتهي' },
    { key: 'approve', label: 'أبروف' },
    { key: 'remove',  label: 'ريموفال' },
    { key: 'new',     label: 'تركيب' }
  ];

  // does this card count as work in the day's total?
  // a volt counts once its volt work is finished (تم الإنجاز) or once it is pushed to need-bank-approve;
  // an approved card, a removal and an installation count as handled work.
  function countedWork(it) {
    var b = bucketOf(it);
    if (b === 'volt') return (it.state === 'done') || stageOf(it) === 'nba';
    return true;
  }

  // شغل اليوم: عدّاد لكل نوع، وكل شركة بعدد الأجهزة اللي استلمها (من أرقام الأجهزة مش عدد البنود)
  function dayWork(iso) {
    var list = S.items.filter(function (it) { return inDay(it, iso) && (it.state || '') !== 'cancel'; });
    var by = { volt: 0, approve: 0, remove: 0, new: 0 }, devs = { volt: 0, approve: 0, remove: 0, new: 0 };
    var nba = 0, openN = 0, cos = {}, order = [];
    list.forEach(function (it) {
      var b = bucketOf(it);
      if (b === 'volt' && stageOf(it) === 'nba') nba++;
      if (!countedWork(it)) { openN++; return; }
      var t = termList(it).length || 1;
      by[b] = (by[b] || 0) + 1;
      devs[b] = (devs[b] || 0) + t;
      var ck = dayMergeKey(it) || ('#' + it.id);
      if (!cos[ck]) { cos[ck] = { name: String(it.merchant || '').trim() || 'بدون اسم', jobs: 0, devs: 0 }; order.push(ck); }
      cos[ck].jobs++;
      cos[ck].devs += t;
    });
    var companies = order.map(function (k) { return cos[k]; })
      .sort(function (a, b) { return b.devs - a.devs || a.name.localeCompare(b.name); });
    var totJ = 0, totD = 0;
    companies.forEach(function (c) { totJ += c.jobs; totD += c.devs; });
    return { list: list, by: by, devs: devs, nba: nba, openN: openN, companies: companies, totalJobs: totJ, totalDevs: totD };
  }

  function viewDayWork(iso) {
    var w = dayWork(iso);
    var cells = BUCKETS.map(function (b) {
      return '<span class="wk-i wk-' + b.key + '"><b>' + w.by[b.key] + '</b>' + esc(b.label) +
        '<i>' + w.devs[b.key] + ' جهاز</i></span>';
    }).join('');
    var rows = w.companies.map(function (c) {
      return '<div class="wk-co"><span class="wk-co-n">' + esc(c.name) + '</span>' +
        '<span class="wk-co-d">' + c.devs + ' جهاز</span></div>';
    }).join('');
    return '<section class="daywork" data-wk="' + esc(iso) + '">' +
      '<div class="daywork-h">شغل اليوم' +
        (w.nba ? '<span class="wk-nba">' + w.nba + ' مستني البنك</span>' : '') + '</div>' +
      '<div class="wk-grid">' + cells + '</div>' +
      (rows ? '<div class="wk-cos"><div class="wk-cos-h">الشركات</div>' + rows + '</div>' : '') +
      '<div class="daywork-t">الإجمالي: ' + coCount(w.totalJobs) + ' · ' + w.totalDevs + ' جهاز' +
        (w.openN ? '<span class="wk-open">لسه مفتوح: ' + w.openN + '</span>' : '') + '</div>' +
    '</section>';
  }

  function dayWorkText(iso) {
    var w = dayWork(iso);
    var t = 'شغل اليوم: فولت منتهي ' + w.by.volt + ' · أبروف ' + w.by.approve + ' · ريموفال ' + w.by.remove + ' · تركيب ' + w.by.new + '\n';
    if (w.nba) t += 'منهم ' + w.nba + ' مستني موافقة البنك\n';
    if (w.openN) t += 'لسه مفتوح: ' + w.openN + '\n';
    if (w.companies.length) {
      t += 'الشركات:\n';
      w.companies.forEach(function (c) { t += '• ' + c.name + ' — ' + c.devs + ' جهاز\n'; });
    }
    t += 'الإجمالي: ' + coCount(w.totalJobs) + ' · ' + w.totalDevs + ' جهاز\n';
    return t;
  }

  function splitTrail(s) {
    var str = String(s == null ? '' : s).trim();
    var m = str.match(/^(.*?)[\s\-–_]*([0-9]{6,})$/);
    if (m && m[1] && m[1].trim()) return { name: m[1].trim(), num: m[2] };
    return { name: str, num: '' };
  }

  var KIND_SHORT = { volt: 'فولت', approve: 'أبروف', remove: 'ريموفال', new: 'تراكيب' };
  var KIND_COLOR = { new: '#8A5B93', volt: '#2E7EB8', approve: '#2C7A55', remove: '#B58A3C' };
  var KIND_TINT = { new: '#F3ECF5', volt: '#E9F1F8', approve: '#E6F1EA', remove: '#F8EFDD' };

  function monthKeyNow() {
    var p = todayISO().split('-');
    return p[0] + '-' + p[1];
  }

  function monthLabel(month) {
    var a = String(month || '').split('-').map(Number);
    if (a.length !== 2 || !a[0] || !a[1]) return String(month || '');
    var names = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return (names[a[1] - 1] || '') + ' ' + a[0];
  }

  function statsFor(pred, extra) {
    var list = (S.items || []).filter(function (it) {
      return it && (it.state || '') !== 'cancel' && pred(it);
    });
    if (extra && extra.length) {
      var have = {};
      list.forEach(function (it) { have[it.id] = 1; });
      extra.forEach(function (it) {
        if (it && !have[it.id] && (it.state || '') !== 'cancel') { list.push(it); have[it.id] = 1; }
      });
    }
    var by = { volt: 0, approve: 0, remove: 0, new: 0 }, devs = { volt: 0, approve: 0, remove: 0, new: 0 };
    var cos = {}, order = [], durs = [];
    list.forEach(function (it) {
      if (!countedWork(it)) return;
      var b = bucketOf(it);
      var n = termList(it).length || 1;
      by[b] = (by[b] || 0) + 1;
      devs[b] = (devs[b] || 0) + n;
      var ck = dayMergeKey(it) || ('#' + it.id);
      if (!cos[ck]) { cos[ck] = { name: String(it.merchant || '').trim() || 'بدون اسم', jobs: 0, devs: 0, types: { volt: 0, approve: 0, remove: 0, new: 0 } }; order.push(ck); }
      cos[ck].jobs++;
      cos[ck].devs += n;
      cos[ck].types[b] = (cos[ck].types[b] || 0) + 1;
      if (rawKindOf(it) === 'volt' && (it.state || '') === 'done') {
        var d = doneAtOf(it), a = Number(clockBase(it)) || reportTime(it);
        if (d && a && d > a) durs.push(d - a);
      }
    });
    var companies = order.map(function (k) { return cos[k]; })
      .sort(function (a, b) { return b.devs - a.devs || b.jobs - a.jobs || a.name.localeCompare(b.name); });
    var totJ = 0, totD = 0;
    companies.forEach(function (c) { totJ += c.jobs; totD += c.devs; });
    var avg = durs.length ? durs.reduce(function (a, b) { return a + b; }, 0) / durs.length : 0;
    // عدّاد الكروت: كل كارت = ١، واللي ميتعدش مرتين هو نفس الكارت المكرر (نفس رقم الفولت)
    var cards = { volt: 0, approve: 0, remove: 0, new: 0 }, cardSeen = {}, cardTotal = 0;
    var cardDevs = { volt: 0, approve: 0, remove: 0, new: 0 };
    list.forEach(function (it) {
      var cb = bucketOf(it);
      var n2 = termList(it).length || 1;
      var rk = cardRefKey(it);
      if (!cardSeen['all|' + rk]) { cardSeen['all|' + rk] = 1; cardTotal++; }
      var tk = cb + '|' + rk;
      if (!cardSeen[tk]) { cardSeen[tk] = 1; cards[cb] = (cards[cb] || 0) + 1; }
      cardDevs[cb] += n2;
    });
    return { list: list, by: by, devs: devs, companies: companies, totalJobs: totJ, totalDevs: totD, avg: avg, doneVolt: durs.length,
             cards: cards, cardTotal: cardTotal, cardDevs: cardDevs,
             cardDevTotal: cardDevs.new + cardDevs.volt + cardDevs.approve + cardDevs.remove };
  }

  function monthStats(month) {
    return statsFor(function (it) { return String(it.date || '').slice(0, 7) === month; });
  }

  function dayStats(iso) {
    return statsFor(function (it) { return String(it.date || '') === String(iso || ''); },
      deferredForDay(iso));
  }

  function monthText(month) {
    var s = monthStats(month);
    var t = 'تقرير شهر ' + monthLabel(month) + '\n';
    t += 'تراكيب ' + s.cards.new + ' · فولت ' + s.cards.volt + ' · أبروف ' + s.cards.approve + ' · ريموفال ' + s.cards.remove + '\n';
    t += 'الأجهزة: تراكيب ' + s.devs.new + ' · فولت ' + s.devs.volt + ' · أبروف ' + s.devs.approve + ' · ريموفال ' + s.devs.remove + '\n';
    t += 'الإجمالي: ' + s.cardTotal + ' كارت · ' + s.companies.length + ' شركة · ' + s.totalDevs + ' جهاز\n';
    if (s.avg) t += 'متوسط إغلاق الفولت: ' + durText(Math.round(s.avg)) + ' (' + s.doneVolt + ' فولت)\n';
    if (s.companies.length) {
      t += 'أكتر الشركات:\n';
      s.companies.slice(0, 5).forEach(function (c) { t += '• ' + c.name + ' — ' + c.devs + ' جهاز\n'; });
    }
    return t;
  }

  function cardLines(it) {
    var out = [];
    var terms = termList(it);
    if (terms.length) out.push(['الأجهزة', terms.join('، ')]);
    if (String(it.place || '').trim()) out.push(['الموقع', String(it.place).trim()]);
    var ph = splitPhones(it.phones || []);
    if (ph.length) out.push(['التليفون', ph.join('، ')]);
    var nt = String(it.notes || '').trim();
    if (nt) out.push(['ملاحظات', nt]);
    return out;
  }

  function cardShareText(it) {
    var kk = kindOf(it);
    var ref = mainRefOf(it);
    var t = 'كارت ' + kindLabel(kk) + (ref ? ' رقم ' + ref : '') + '\n';
    t += (String(it.merchant || '').trim() || 'بدون اسم') + '\n';
    cardLines(it).forEach(function (l) { t += l[0] + ': ' + l[1] + '\n'; });
    if (it.at) t += 'الوقت: ' + it.at + '\n';
    return t;
  }

  // صورة الكارت لوحده — من غير باقي بيانات اليوم
  function cardCanvas(it) {
    var W = 1080;
    var rows = cardLines(it);
    var H = 34 + 300 + rows.length * 78 + 130 + 34;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    var F = '"Noto Kufi Arabic","Noto Sans Arabic","Segoe UI",system-ui,Tahoma,sans-serif';
    try { x.direction = 'rtl'; } catch (e) {}
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#f7efdf'; x.fillRect(0, 0, W, H);
    rr(x, 26, 26, W - 52, H - 52, 34); x.fillStyle = '#fffdf9'; x.fill();
    x.strokeStyle = '#d9e4de'; x.lineWidth = 3; x.stroke();
    var kk = kindOf(it);
    var col = KIND_COLOR[kk] || '#0f3d2e';
    var y = 26;
    x.textAlign = 'right'; x.fillStyle = col; x.font = '900 40px ' + F;
    x.fillText(kindLabel(kk), W - 70, y + 76);
    var ref = mainRefOf(it);
    if (ref) { x.fillStyle = '#52625a'; x.font = '800 34px ' + F; x.fillText(ref, W - 70, y + 126); }
    x.fillStyle = '#0f3d2e'; x.font = '900 54px ' + F;
    var nm = String(it.merchant || '').trim() || dispName(it) || 'بدون اسم';
    x.fillText(nm.length > 26 ? nm.slice(0, 26) + '…' : nm, W - 70, y + 208);
    x.strokeStyle = '#D9C48E'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(W - 70 - 300, y + 236); x.lineTo(W - 70, y + 236); x.stroke();
    y += 300;
    rows.forEach(function (l) {
      x.textAlign = 'right'; x.fillStyle = '#8a9a92'; x.font = '800 28px ' + F;
      x.fillText(l[0], W - 70, y + 44);
      x.fillStyle = '#22322b'; x.font = '800 32px ' + F;
      var v = l[1].length > 42 ? l[1].slice(0, 42) + '…' : l[1];
      x.fillText(v, W - 70 - 190, y + 44);
      y += 78;
    });
    x.textAlign = 'center'; x.fillStyle = '#8a9a92'; x.font = '700 26px ' + F;
    x.fillText('KNET · ' + (it.at ? it.at + ' · ' : '') + fmtDayShort(it.date || todayISO()), W / 2, H - 62);
    return c;
  }

  function shareCard(it) {
    if (!it) return;
    var txt = cardShareText(it);
    var name = 'knet-card-' + String(mainRefOf(it) || 'card').replace(/[^0-9A-Za-z\u0600-\u06FF_-]+/g, '') + '.png';
    var c = cardCanvas(it);
    c.toBlob(function (blob) {
      if (!blob) { toast('مش عارف أطلع صورة الكارت.'); return; }
      var file = null;
      try { file = new File([blob], name, { type: 'image/png' }); } catch (e) {}
      var shareOk = false;
      try { shareOk = !!(file && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { shareOk = false; }
      if (shareOk) {
        navigator.share({ files: [file], text: txt }).catch(function () {});
        return;
      }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(function () {});
      toast('نزلت صورة الكارت، والنص اتنسخ');
    }, 'image/png');
  }

  function rr(ctx, x, y, w, h, r) {
    var rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function monthCanvas(month) { return reportCanvas('تقرير شهر ' + monthLabel(month), monthStats(month), monthWorkMs(month)); }
  function dayCanvas(iso) {
    var s = dayStats(iso);
    var c = {};
    for (var k in s) { if (Object.prototype.hasOwnProperty.call(s, k)) c[k] = s[k]; }
    c.devs = s.cardDevs;
    c.totalDevs = s.cardDevTotal;
    return reportCanvas('تقرير يوم ' + fmtDay(iso), c, workMs(iso));
  }

  // اسم قصير للشركة: نشيل الكلمات الوصفية/القانونية ونسيب الجزء المميز،
  // وفيه اسم يدوي بيتكتب من صفحة التقرير وبيكسب على التلقائي.
  // كلمات قانونية/وصفية بتتشال من الاسم القصير (بنسيب الجزء المميز زي Free Zone و JUMBO CENTER)
  var SHORT_STOP = /^(COMPANY|COMPANIES|CO|LTD|LLC|WLL|KSC|KSCC|EST|ESTABLISHMENT|FOR|IN|THE|OF|AND|GENERAL|TRADING|TRADERS|TRADES|CONTRACTING|CONTRACTORS|SERVICES|SERVICE|SUPPLIES|SUPPLY|MARBLE|CARPENTRY|CONSTRUCTION|CARPET|GARAGE|LOGISTICS|FOOD|FOODS|COFFEE|RESTAURANT|MARKET|MARKETS|RETAIL|INDUSTRIES|INDUSTRIAL|INTERNATIONAL|INTL|GROUP)$/i;
  var SHORT_GENERIC = /^(FREE|ZONE|NEW|OLD|AL|EL|THE|GENERAL|CENTER|CENTRE|STAR|GULF|ALPHA|ONE|A|BIG|SMART|FIRST)$/i;
  function autoShortName(name) {
    var full = String(name || '').replace(/[\u060C,;:.\/\\()\[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!full) return '';
    var toks = full.split(' ').filter(Boolean);
    var cut = -1;
    for (var i = 1; i < toks.length; i++) {
      if (SHORT_STOP.test(toks[i])) { cut = i; break; }
    }
    var keep = cut > 0 ? toks.slice(0, cut) : toks.slice();
    while (keep.length > 1 && SHORT_STOP.test(keep[keep.length - 1])) keep.pop();
    // كلمة مكررة ورا بعضها (AMGHARA AMGHARA) تتشال
    keep = keep.filter(function (w, i) { return i === 0 || w.toUpperCase() !== keep[i - 1].toUpperCase(); });
    // ماينفعش الاسم يبقى كلمة واحدة عامة لو فيه كلمة تانية مميزة
    if (keep.length === 1 && toks.length > 1 && SHORT_GENERIC.test(keep[0])) {
      var extra = toks.filter(function (w) { return !SHORT_STOP.test(w) && w.toUpperCase() !== keep[0].toUpperCase(); })[0];
      if (extra) keep.push(extra);
    }
    var out = keep.join(' ').trim() || full;
    if (out.length > 22) out = out.slice(0, 21).trim() + '\u2026';
    return out;
  }
  function coShortKey(name) { return dayMergeKey({ merchant: name }); }
  function shortNameFor(name) {
    var map = (S.settings && S.settings.companyShort) || {};
    var k = coShortKey(name);
    var manual = map[k] || map[String(name || '').trim().toUpperCase()] || '';
    return manual || autoShortName(name);
  }

  function reportCanvas(title, s, workMs2) {
    var W = 1080;
    var cb = s.cards || s.by;
    var ct = (s.cardTotal != null) ? s.cardTotal : s.totalJobs;
    var ORD = [
      { k: 'new', label: 'تراكيب', n: cb.new, d: s.devs.new },
      { k: 'volt', label: 'فولت', n: cb.volt, d: s.devs.volt },
      { k: 'approve', label: 'أبروف', n: cb.approve, d: s.devs.approve },
      { k: 'remove', label: 'ريموفال', n: cb.remove, d: s.devs.remove }
    ];
    var cos = s.companies.slice(0, 14);
    var compH = cos.length ? (44 + cos.length * 76 + 12) : 80;
    var H = 34 + 334 + 226 + 282 + compH + 92 + 34;

    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    var F = '"Noto Kufi Arabic","Noto Sans Arabic","Segoe UI",system-ui,Tahoma,sans-serif';
    try { x.direction = 'rtl'; } catch (e) {}
    x.textBaseline = 'alphabetic';

    x.fillStyle = '#f7efdf'; x.fillRect(0, 0, W, H);
    rr(x, 26, 26, W - 52, H - 52, 34); x.fillStyle = '#fffdf9'; x.fill();
    x.strokeStyle = '#d9e4de'; x.lineWidth = 3; x.stroke();

    var y = 26;
    // ---------- العنوان + الاسم + الإجماليات ----------
    x.textAlign = 'right'; x.fillStyle = '#0f3d2e';
    var tFont = 54;
    x.font = '900 ' + tFont + 'px ' + F;
    while (tFont > 30 && x.measureText(title).width > W - 150) { tFont -= 3; x.font = '900 ' + tFont + 'px ' + F; }
    x.fillText(title, W - 70, y + 92);
    // الاسم بحجم العنوان، بلون دهبي/زيتي مع زخرفة تحته
    var uname = (S.settings && S.settings.userName) || 'محمد حسين سليمان';
    x.font = '800 52px ' + F; x.fillStyle = '#A6822F';
    x.fillText(uname, W - 70, y + 164);
    var nw = x.measureText(uname).width;
    var lx1 = W - 70 - nw, lx2 = W - 70, lmid = (lx1 + lx2) / 2;
    x.strokeStyle = '#D9C48E'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(lx1, y + 190); x.lineTo(lx2, y + 190); x.stroke();
    var dia = function (cx2, cy2, r2) {
      x.beginPath(); x.moveTo(cx2, cy2 - r2); x.lineTo(cx2 + r2, cy2); x.lineTo(cx2, cy2 + r2); x.lineTo(cx2 - r2, cy2); x.closePath();
      x.fillStyle = '#B58A3C'; x.fill();
    };
    dia(lmid, y + 190, 9);
    dia(lx1, y + 190, 5);
    dia(lx2, y + 190, 5);
    x.font = '800 31px ' + F; x.fillStyle = '#52625a'; x.textAlign = 'right';
    var tline = y + 240;
    x.fillText('الإجمالي: ' + ct + ' شركة · ' + s.totalDevs + ' جهاز', W - 70, tline);
    if (workMs2 > 0) {
      tline += 42;
      x.fillText('\u23F0 ساعات العمل: ' + hoursWorkText(workMs2), W - 70, tline);
    }
    tline += 42;
    x.fillText(s.avg ? ('متوسط إغلاق الفولت: ' + durText(Math.round(s.avg)) + ' · ' + s.doneVolt + ' فولت')
                     : 'مفيش فولت متقفل', W - 70, tline);
    y += 334;

    // ---------- الدونت + الليجند ----------
    var dcx = 232, dcy = y + 110, dr = 94;
    var totalN = ORD.reduce(function (a, o) { return a + o.n; }, 0);
    var ang = -Math.PI / 2;
    if (totalN) {
      ORD.forEach(function (o) {
        if (!o.n) return;
        var a2 = (o.n / totalN) * Math.PI * 2;
        x.beginPath(); x.moveTo(dcx, dcy);
        x.arc(dcx, dcy, dr, ang, ang + a2); x.closePath();
        x.fillStyle = KIND_COLOR[o.k]; x.fill();
        ang += a2;
      });
    } else {
      x.beginPath(); x.arc(dcx, dcy, dr, 0, Math.PI * 2); x.fillStyle = '#eef4f1'; x.fill();
    }
    x.beginPath(); x.arc(dcx, dcy, dr * 0.56, 0, Math.PI * 2); x.fillStyle = '#fffdf9'; x.fill();
    x.textAlign = 'center'; x.fillStyle = '#0f3d2e'; x.font = '900 46px ' + F;
    x.fillText(String(ct), dcx, dcy + 4);
    x.font = '800 21px ' + F; x.fillStyle = '#52625a';
    x.fillText(ct === 1 ? 'شركة' : 'شركات', dcx, dcy + 36);

    var ly = dcy - 60;
    ORD.forEach(function (o) {
      x.beginPath(); x.arc(632, ly - 8, 11, 0, Math.PI * 2); x.fillStyle = KIND_COLOR[o.k]; x.fill();
      x.textAlign = 'right'; x.fillStyle = '#0f3d2e'; x.font = '800 27px ' + F;
      x.fillText(o.label, 606, ly);
      var lw = x.measureText(o.label).width;
      x.fillStyle = KIND_COLOR[o.k]; x.font = '900 29px ' + F;
      x.fillText(String(o.n), 606 - lw - 16, ly);
      ly += 40;
    });
    y += 226;

    // ---------- أعمدة الأنواع ----------
    var maxN = 1;
    ORD.forEach(function (o) { if (o.n > maxN) maxN = o.n; });
    x.textAlign = 'center'; x.font = '900 26px ' + F; x.fillStyle = '#8a9a92';
    x.fillText('عدد الشركات', W / 2, y + 18);
    var chartH = 148, barsTop = y + 76, baseY = barsTop + chartH, colW = (W - 200) / 4;
    ORD.forEach(function (o, i) {
      var cx = (W - 100) - colW * i - colW / 2;
      var h = Math.max(6, Math.round(chartH * (o.n / maxN)));
      x.fillStyle = KIND_COLOR[o.k];
      rr(x, cx - 48, baseY - h, 96, h, 16); x.fill();
      x.textAlign = 'center';
      x.fillStyle = KIND_COLOR[o.k]; x.font = '900 34px ' + F;
      x.fillText(String(o.n), cx, baseY - h - 18);
      x.fillStyle = '#0f3d2e'; x.font = '800 25px ' + F;
      x.fillText(o.label + ' ' + o.d + ' جهاز', cx, baseY + 44);
    });
    x.strokeStyle = '#e3ece8'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(70, baseY + 4); x.lineTo(W - 70, baseY + 4); x.stroke();
    y += 282;

    // ---------- أكتر الشركات ----------
    x.textAlign = 'right'; x.fillStyle = '#0f3d2e'; x.font = '900 30px ' + F;
    x.fillText('أكتر الشركات', W - 70, y + 26);
    var cy = y + 72;
    if (!cos.length) {
      x.font = '800 26px ' + F; x.fillStyle = '#8a9a92';
      x.fillText('مفيش شركات', W - 70, cy);
    }
    cos.forEach(function (o) {
      var kinds = ORD.filter(function (b) { return (o.types && o.types[b.k]) > 0; });
      var pn = splitTrail(o.name);
      var full = shortNameFor(pn.name || o.name);
      var nm = full;
      var nameRight = W - 70 - 148, maxW = 470, fs = 27;
      x.textAlign = 'right'; x.fillStyle = '#0f3d2e'; x.font = '900 27px ' + F;
      x.fillText(o.devs + ' جهاز', W - 70, cy);
      x.font = '800 ' + fs + 'px ' + F;
      while (fs > 19 && x.measureText(nm).width > maxW) { fs -= 1; x.font = '800 ' + fs + 'px ' + F; }
      while (nm.length > 4 && x.measureText(nm).width > maxW) nm = nm.slice(0, -1);
      if (nm !== full) nm = nm + '…';
      var nmW = x.measureText(nm).width;
      x.textAlign = 'right';
      x.fillStyle = kinds.length === 1 ? KIND_COLOR[kinds[0].k] : '#0f3d2e';
      var latin = /^[\x20-\x7E]/.test(nm);
      try { x.direction = latin ? 'ltr' : 'rtl'; } catch (e) {}
      x.fillText(nm, nameRight, cy);
      try { x.direction = 'rtl'; } catch (e) {}
      if (pn.num) {
        x.font = '700 18px ' + F; x.fillStyle = '#8a9a92'; x.textAlign = 'right';
        x.fillText('رقم الجهاز ' + pn.num, nameRight, cy + 22);
      }
      // شيبس الأنواع على نفس السطر، شمال الاسم
      var chipRight = nameRight - nmW - 16;
      kinds.forEach(function (b) {
        var t2 = b.label + ' ' + o.types[b.k];
        x.font = '800 20px ' + F;
        var tw = x.measureText(t2).width + 24;
        chipRight -= tw;
        if (chipRight < 90) { chipRight += tw; return; }
        rr(x, chipRight, cy - 23, tw, 27, 13);
        x.fillStyle = (KIND_COLOR[b.k] || '#0f3d2e') + '22'; x.fill();
        x.fillStyle = KIND_COLOR[b.k] || '#0f3d2e';
        x.textAlign = 'center';
        x.fillText(t2, chipRight + tw / 2, cy - 3);
        chipRight -= 8;
      });
      cy += 76;
    });
    y += compH;

    // ---------- KNET ----------
    x.textAlign = 'center'; x.fillStyle = '#0f3d2e'; x.font = '900 44px ' + F;
    x.fillText('KNET', W / 2, y + 50);
    x.font = '800 23px ' + F; x.fillStyle = '#8a9a92';
    x.fillText('سجل الأعمال اليومي', W / 2, y + 82);
    return c;
  }

  // ---------- صورة ملخص اليوم للمشاركة (نفس أرقام الشاشة) ----------
  function daySumRowText(it) {
    var co = String(dispName(it) || it.merchant || '').trim() || 'بدون اسم';
    var ref = String(it.faultNo || it.ref || '').trim();
    var dev = termList(it)[0] || '';
    return co + (ref ? ' · ' + ref : '') + (dev ? ' · ' + dev : '');
  }

  // ---------- نسخة مشفّرة بكلمة سر (للمشاركة أو الحفظ بره الموبايل) ----------
  function encB64(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s);
  }
  function encUnb64(str) {
    var s = atob(String(str || '')), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }
  function encKey(pw, salt, iter) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(String(pw)), { name: 'PBKDF2' }, false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }
  function encMakeBackup(pw) {
    var json = JSON.stringify(backupPayloadNow());
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var iter = 120000;
    return encKey(pw, salt, iter).then(function (key) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(json));
    }).then(function (ct) {
      return JSON.stringify({
        app: 'knet-work', kind: 'knet-backup-enc', v: 1,
        kdf: { alg: 'PBKDF2-SHA256', iter: iter, salt: encB64(salt) },
        iv: encB64(iv), data: encB64(ct),
        exportedAt: new Date().toISOString(), exportedAtKuwait: fmtDT(Date.now()), build: BUILD
      }, null, 2);
    });
  }
  function encReadBackup(obj, pw) {
    var salt = encUnb64(obj.kdf.salt), iv = encUnb64(obj.iv), ct = encUnb64(obj.data);
    return encKey(pw, salt, Number(obj.kdf.iter) || 120000).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
    }).then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); });
  }

  function viewPwAsk() {
    var a = S.pwAsk || {};
    var enc = a.mode !== 'dec';
    var h = '<div class="sheet-bg" data-act="sheet-close"></div>' +
      '<div class="sheet" role="dialog" aria-modal="true">' +
        '<div class="sheet-h"><div class="sheet-t">' + (enc ? 'نسخة بكلمة سر' : 'افتح النسخة المشفّرة') + '</div>' +
          '<button class="ico" data-act="sheet-close" type="button" aria-label="إغلاق">\u2715</button></div>' +
        '<div class="sheet-b pw">' +
          (enc ? '<div class="pw-warn">كلمة السر مش بتتحفظ في التطبيق ولا في أي مكان. لو نسيتها مفيش طريقة ترجّع الملف — النسخة التلقائية العادية (من غير كلمة سر) هي اللي تفضل شغالة.</div>'
               : '<div class="pw-warn">دي نسخة مشفّرة — اكتب كلمة السر اللي اتعملت بيها.</div>') +
          '<input class="in pw-in" id="pw-in" type="password" autocomplete="new-password" placeholder="كلمة السر" />' +
          (enc ? '<input class="in pw-in" id="pw-in2" type="password" autocomplete="new-password" placeholder="تأكيد كلمة السر" />' : '') +
          '<div class="pw-b"><button class="rep-btn primary" data-act="pw-go" type="button">' + (enc ? 'شفّر ونزّل' : 'افتح') + '</button>' +
          '<button class="rep-btn" data-act="sheet-close" type="button">إلغاء</button></div>' +
          '<div class="pw-err" id="pw-err"></div>' +
        '</div>' +
      '</div>';
    return h;
  }

  function pwGo() {
    var a = S.pwAsk || {};
    var el = document.getElementById('pw-in');
    var pw = el ? String(el.value || '') : '';
    var err = function (m) { var e = document.getElementById('pw-err'); if (e) e.textContent = m; };
    if (!pw || pw.length < 4) { err('كلمة السر لازم 4 حروف على الأقل'); return; }
    if (a.mode !== 'dec') {
      var el2 = document.getElementById('pw-in2');
      var pw2 = el2 ? String(el2.value || '') : '';
      if (pw2 !== pw) { err('كلمتين السر مش زي بعض'); return; }
      encMakeBackup(pw).then(function (json) {
        var name = 'knet-backup-enc-' + todayISO() + '.json';
        var ok = downloadBackupJson(json, name);
        S.pwAsk = null;
        toast(ok ? 'نزلت النسخة المشفّرة — من غير كلمة السر مفيش فايدة منها' : 'مش عارف أنزّل النسخة');
        render();
      }).catch(function () { err('مش عارف أشفّر — جرّب تاني'); });
      return;
    }
    encReadBackup(a.obj || {}, pw).then(function (obj) {
      var parsed = parseBackup(obj);
      if (!parsed) { err('الملف مش نسخة صالحة'); return; }
      S.pwAsk = null;
      S.restore = parsed;
      S.notice = '';
      render();
      toast('اتفتحت النسخة المشفّرة');
    }).catch(function () { err('كلمة السر غلط'); });
  }

  function daySummaryCanvas(iso) {
    var dsp = daySummaryParts(iso);
    var types = dsp.parts.filter(function (p) { return !p.status; });
    var stats = dsp.parts.filter(function (p) { return p.status; });
    var leftList = (dsp.lists.open || []).slice(0, 8);
    var deferList = (dsp.lists.defer || []).slice(0, 5);
    var noNote = (dsp.lists.open || []).filter(function (it) { return !logList(it).length; }).slice(0, 5);
    var W = 1080;
    var pad = 40;
    var rowH = 116;
    var listH = function (arr) { return arr.length ? (44 + arr.length * 54 + 10) : 0; };
    var H = 40 + 150 + 190 + types.length * rowH + 72 + listH(leftList) + listH(deferList) + 140;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    var F = '"Noto Kufi Arabic","Noto Sans Arabic","Segoe UI",system-ui,Tahoma,sans-serif';
    try { x.direction = 'rtl'; } catch (e) {}
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#f7efdf'; x.fillRect(0, 0, W, H);
    rr(x, 24, 24, W - 48, H - 48, 34); x.fillStyle = '#fffdf9'; x.fill();
    x.strokeStyle = '#d9e4de'; x.lineWidth = 3; x.stroke();
    var y = 24;
    // العنوان
    x.textAlign = 'right'; x.fillStyle = '#0f3d2e'; x.font = '900 46px ' + F;
    x.fillText('ملخص يوم ' + fmtDayLong(iso), W - 64, y + 74);
    x.font = '800 24px ' + F; x.fillStyle = '#8a9a92';
    x.fillText('محمد بيه حسين · ' + fmtDayShort(iso), W - 64, y + 116);
    y += 150;
    // الإجمالي
    rr(x, 56, y, W - 112, 158, 26); x.fillStyle = '#123a2c'; x.fill();
    x.textAlign = 'right'; x.fillStyle = 'rgba(251,243,223,.85)'; x.font = '900 30px ' + F;
    x.fillText('الإجمالي', W - 90, y + 52);
    x.textAlign = 'left'; x.fillStyle = '#fbf3df'; x.font = '900 74px ' + F;
    x.fillText(String(dsp.grand || 0), 90, y + 100);
    x.textAlign = 'right'; x.font = '800 24px ' + F; x.fillStyle = 'rgba(251,243,223,.9)';
    var comp = dsp.parts.filter(function (p) { return p.n; }).map(function (p) {
      return p.n + ' ' + (p.key === 'new' ? 'تراكيب' : p.label);
    }).join(' · ');
    x.fillText(comp || 'مفيش حاجة متسجلة', W - 90, y + 138);
    y += 190;
    // صفوف الأنواع
    types.forEach(function (p) {
      rr(x, 56, y, W - 112, rowH - 14, 20); x.fillStyle = '#fbfaf5'; x.fill();
      x.strokeStyle = '#e7ddc6'; x.lineWidth = 2; x.stroke();
      x.textAlign = 'right'; x.fillStyle = '#0f3d2e'; x.font = '900 34px ' + F;
      x.fillText(p.label, W - 90, y + 46);
      x.textAlign = 'left'; x.font = '900 44px ' + F;
      x.fillText(String(p.allN || 0), 96, y + 52);
      x.textAlign = 'right'; x.font = '700 23px ' + F; x.fillStyle = '#6b6a5e';
      var line = 'تم إنجاز ' + (p.doneN || 0) + ' · متبقي ' + (p.leftN || 0) + ' · اتكنسل ' + (p.cancelN || 0) + ' · اتحول ' + (p.transferN || 0);
      x.fillText(line, W - 90, y + 82);
      if (p.key === 'new' && p.devs) { x.fillStyle = '#8a6416'; x.fillText(devWord(p.devs), W - 90, y + 106); }
      y += rowH;
    });
    // كنسل / تحويل / ترحيل
    y += 6;
    x.textAlign = 'right'; x.font = '800 26px ' + F; x.fillStyle = '#6b4f16';
    x.fillText(stats.map(function (p) { return p.label + ' ' + (p.n || 0); }).join('   ·   '), W - 90, y + 30);
    y += 72;
    // ليستة حمراء: متبقي + مرحّل
    var drawList = function (title, arr, color) {
      if (!arr.length) return;
      x.textAlign = 'right'; x.font = '900 30px ' + F; x.fillStyle = color;
      x.fillText(title, W - 90, y + 34);
      y += 44;
      arr.forEach(function (it) {
        x.textAlign = 'right'; x.font = '700 24px ' + F; x.fillStyle = '#2a2a26';
        x.fillText(daySumRowText(it), W - 100, y + 32);
        y += 54;
      });
      y += 10;
    };
    drawList('متبقي (' + (dsp.left || 0) + ')', leftList, '#b3261e');
    drawList('مرحّل', deferList, '#b3261e');
    var noNoteN = (dsp.lists.open || []).filter(function (it) { return !logList(it).length; }).length;
    if (noNoteN) {
      x.textAlign = 'right'; x.font = '800 24px ' + F; x.fillStyle = '#8a6416';
      x.fillText('محتاجة ملاحظة: ' + noNoteN + ' كارت', W - 90, y + 26);
      y += 40;
    }
    // الفوتر
    x.textAlign = 'center'; x.fillStyle = '#0f3d2e'; x.font = '900 40px ' + F;
    x.fillText('KNET', W / 2, H - 78);
    x.font = '800 21px ' + F; x.fillStyle = '#8a9a92';
    x.fillText('سجل الأعمال اليومي', W / 2, H - 48);
    return c;
  }

  function shareDaySummary() {
    var iso = selDay();
    var c = daySummaryCanvas(iso);
    shareImage(c, 'knet-day-' + iso + '.png', 'ملخص يوم ' + fmtDayLong(iso));
  }

  function shareImage(c, name, title) {
    var done = function (blob) {
      try {
        var file = new File([blob], name, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: title }).catch(function () {});
          return;
        }
      } catch (e) {}
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      S.notice = 'اتحفظت في التنزيلات.';
      render();
    };
    if (c.toBlob) c.toBlob(done, 'image/png');
  }

  function shareMonthImage(month) {
    shareImage(monthCanvas(month), 'knet-' + month + '.png', 'تقرير ' + monthLabel(month));
  }

  function shareDayImage(iso) {
    shareImage(dayCanvas(iso), 'knet-day-' + iso + '.png', 'تقرير يوم ' + fmtDay(iso));
  }

  function dayReportText(iso) {
    var s = dayStats(iso);
    var t = 'تقرير يوم ' + fmtDay(iso) + '\n';
    if (!s.totalJobs && !s.list.length) return t + 'مفيش حاجة اتسجلت في اليوم ده\n';
    t += 'تراكيب ' + s.cards.new + ' · فولت ' + s.cards.volt + ' · أبروف ' + s.cards.approve + ' · ريموفال ' + s.cards.remove + '\n';
    t += 'الأجهزة: تراكيب ' + s.cardDevs.new + ' · فولت ' + s.cardDevs.volt + ' · أبروف ' + s.cardDevs.approve + ' · ريموفال ' + s.cardDevs.remove + '\n';
    t += 'الإجمالي: ' + s.cardTotal + ' كارت · ' + s.companies.length + ' شركة · ' + s.cardDevTotal + ' جهاز\n';
    if (s.avg) t += 'متوسط إغلاق الفولت: ' + durText(Math.round(s.avg)) + ' (' + s.doneVolt + ' فولت)\n';
    if (s.companies.length) {
      t += 'الشركات:\n';
      s.companies.forEach(function (c) { t += '• ' + c.name + ' — ' + c.devs + ' جهاز\n'; });
    }
    if (deferredLineText(iso)) t += 'مرحّل: ' + deferredLineText(iso) + '\n';
    t += hoursTextLines(iso);
    t += 'الشركات:\n';
    s.list.forEach(function (it) {
      var terms = termList(it);
      t += '• ' + (String(it.merchant || '').trim() || 'بدون اسم') + ' · ' + kindLabel(kindOf(it)) +
        (terms.length ? ' · ' + terms.join('، ') : '') + ' · ' + repStateLabel(it) + '\n';
    });
    return t;
  }

  function dayEmailText(iso) {
    var s = dayStats(iso);
    var t = 'تقرير يوم ' + fmtDay(iso) + '\n';
    if (!s.totalJobs && !s.list.length) return t + 'مفيش حاجة اتسجلت في اليوم ده\n';
    t += 'الإجمالي: ' + s.cardTotal + ' كارت · ' + s.companies.length + ' شركة · ' + s.totalDevs + ' جهاز\n';
    var w = workMs(iso);
    if (w > 0) t += 'ساعات العمل: ' + hoursWorkText(w) + '\n';
    t += s.avg ? ('متوسط إغلاق الفولت: ' + durText(Math.round(s.avg)) + ' · ' + s.doneVolt + ' فولت\n')
               : 'مفيش فولت متقفل\n';
    t += 'تراكيب ' + s.cards.new + ' · فولت ' + s.cards.volt + ' · أبروف ' + s.cards.approve + ' · ريموفال ' + s.cards.remove + '\n';
    t += 'الأجهزة: تراكيب ' + s.devs.new + ' · فولت ' + s.devs.volt + ' · أبروف ' + s.devs.approve + ' · ريموفال ' + s.devs.remove + '\n';
    if (s.companies.length) {
      t += '\nالشركات:\n';
      s.companies.forEach(function (c) { t += '• ' + shortNameFor(c.name) + ' — ' + c.devs + ' جهاز\n'; });
    }
    return t;
  }

  function shiftReviewHtml() {
    var r = S.shiftReview;
    if (!r) return '';
    var stats = dayStats(r.iso);
    var complete = 0, bank = 0, pending = 0, terms = Object.create(null), countedTerms = Object.create(null), countedTermN = 0;
    stats.list.forEach(function (it) {
      termList(it).forEach(function (n) {
        n = normTerm(n); terms[n] = (terms[n] || 0) + 1;
        if (countedWork(it)) { countedTerms[n] = true; countedTermN++; }
      });
      if (stageOf(it) === 'nba') bank++;
      else if (it.state === 'done' || bucketOf(it) === 'approve') complete++;
      else pending++;
    });
    var rows = stats.list.map(function (it) {
      var flags = [];
      if (!String(it.faultNo || it.ref || '').trim()) flags.push('مفيش مرجع');
      if (!String(it.bank || '').trim()) flags.push('مفيش بنك');
      var dup = termList(it).filter(function (n) { return terms[normTerm(n)] > 1; });
      if (dup.length) flags.push('جهاز متكرر: ' + dup.join('، '));
      if (!String(it.notes || '').trim() && !logList(it).some(function (l) { return l.text && !/^الحالة:/.test(l.text); })) flags.push('مفيش ملاحظة');
      if (!flags.length) return '';
      var btn = '<button class="ip-btn" data-act="review-edit" data-id="' + esc(it.id) + '" type="button">عدّل</button>';
      if (r.editId === it.id) {
        var fields = [['مرجع','ref',it.faultNo || it.ref],['البنك','bank',it.bank],['الأجهزة','terminals',termList(it).join(', ')],['ملاحظة','notes',it.notes]];
        btn = '<div class="sr-fields">' + fields.map(function (f) {
          var v = r.draft && Object.prototype.hasOwnProperty.call(r.draft,f[1]) ? r.draft[f[1]] : f[2];
          return '<label>' + f[0] + '<input class="in" data-review-field="' + f[1] + '" value="' + esc(v || '') + '"></label>';
        }).join('') + '<button class="rep-btn primary" data-act="review-save" type="button">احفظ التعديل</button></div>';
      }
      return '<div class="sr-flag"><b dir="auto">' + esc(it.merchant || 'بدون اسم') + '</b><div>' + esc(flags.join(' · ')) + '</div>' + btn + '</div>';
    }).filter(Boolean);
    return '<div class="la-mask"><section class="la sr-card" role="dialog" aria-modal="true" aria-label="مراجعة آخر الشيفت">' +
      '<div class="la-h">مراجعة آخر الشيفت</div><div class="la-name">' + esc(fmtDay(r.iso)) + '</div>' +
      '<div class="sr-tot">إجمالي التقرير: ' + esc(coCount(stats.totalJobs)) + ' · ' + stats.totalDevs + ' جهاز</div>' +
      (Object.keys(countedTerms).length !== countedTermN ? '<div class="sr-clean">أرقام الأجهزة المختلفة في الإجمالي: ' + Object.keys(countedTerms).length + ' · راجع التكرار قبل المشاركة</div>' : '') +
      '<div class="sr-cats"><span>منجز بالكامل <b>' + complete + '</b></span><span>منجز ومستني موافقة البنك <b>' + bank + '</b></span>' +
      (pending ? '<span>لسه مفتوح <b>' + pending + '</b></span>' : '') + '</div>' +
      '<div class="ip-row sr-list">' + (rows.length ? rows.join('') : '<div class="sr-clean">مفيش كروت محتاجة مراجعة</div>') + '</div>' +
      '<div class="la-acts"><button class="rep-btn primary" data-act="review-go" type="button"' + (r.editId ? ' disabled' : '') + '>' + esc(r.label) + '</button>' +
      '<button class="rep-btn" data-act="review-back" type="button">' + (r.editId ? 'إلغاء التعديل' : 'رجوع') + '</button></div></section></div>';
  }

  // عدد الكروت المفتوحة لكل نوع في اليوم — نفس عدّاد التابات بالحرف
  // ---------- ترحيل كارت ليوم شغل تاني ----------
  function isDeferred(it) {
    return !!(it && it.deferTo && String(it.date || '') === String(it.deferTo));
  }

  // الكارت المرحّل اللي خلص خلاص (اتقفل أو اتلغى أو اتحوّل) مبقاش شغل مفتوح
  function deferFinished(it) {
    return !!(it && (it.state === 'done' || it.state === 'cancel' || it.transfer));
  }

  // يوم الترحيل: اليوم اللي الكارت اترحّل فيه. الترحيل بيتحسب على اليوم ده،
  // والكارت نفسه بيظهر جاهز في قائمة اليوم اللي راح له أول ما اليوم يتقلب.
  function deferDayOf(it) {
    if (!it) return '';
    var at = Number(it.deferredAt) || 0;
    if (at) { var d = isoDateKwt(at); if (d) return d; }
    return String(it.deferFrom || it.date || '').slice(0, 10);
  }
  function deferredListFor(iso) {
    var d0 = String(iso || '');
    return deferredList().filter(function (it) { return deferDayOf(it) === d0; });
  }

  function deferredList() {
    return (S.items || []).filter(isDeferred).filter(function (it) { return !deferFinished(it); })
      .sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); });
  }

  function deferredDoneList() {
    return (S.items || []).filter(isDeferred).filter(deferFinished)
      .sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); });
  }

  // قسم «منجز» تحت في تاب مرحّل: اللي كان مرحّل وخلص
  function deferDoneHtml() {
    var done = deferredDoneList();
    if (!done.length) return '';
    var on = !!S.deferDoneOpen;
    var h = '<div class="defer-day defer-done-h"><span class="defer-day-t">منجز</span>' +
      '<span class="defer-day-n">' + cardsLabel(done.length) + '</span></div>';
    // كل المترحّل اللي خلص في مدخل واحد قابل للضغط بدل ما كل كارت يعرض مدة الترحيل
    h += '<button class="defer-done-btn' + (on ? ' on' : '') + '" data-act="defer-done-toggle" type="button">' +
      '<span class="ddb-t">مرحّل</span>' +
      '<span class="ddb-n">' + arDigits(done.length) + '</span>' +
      '<span class="ddb-a">' + (on ? '\u25B4' : '\u25BE') + '</span>' +
    '</button>';
    if (!on) return h;
    h += '<div class="defer-list">';
    done.forEach(function (it) { h += deferRowHtml(it, true); });
    return h + '</div>';
  }

  function deferredForDay(iso) {
    return (S.items || []).filter(function (it) { return it && String(it.deferFrom || '') === String(iso || ''); });
  }

  function deferredLineText(iso) {
    var list = deferredForDay(iso);
    if (!list.length) return '';
    var byDate = {}, order = [];
    list.forEach(function (it) {
      var d = String(it.deferTo || '');
      if (!byDate[d]) { byDate[d] = 0; order.push(d); }
      byDate[d]++;
    });
    return order.map(function (d) { return arDigits(byDate[d]) + ' → ' + fmtDayShort(d); }).join(' · ');
  }

  // ---------- تشجيع بعد كل حركة خلصت ----------
  var PRAISE_LINES = ['عاش يا بطل', 'تمام يا معلم', 'تسلم إيدك', 'كده الشغل مظبوط', 'برافو عليك', 'شغل نضيف', 'الله ينور'];
  var NUDGE_LINES = ['يلا خلص بسرعة', 'كمّل على كده', 'الباقي سهل', 'شد حيلك', 'خلصهم وريّح', 'مش فاضل كتير'];
  var praiseI = 0, nudgeI = 0;

  function openCountsNow() {
    var iso = todayISO();
    var out = { total: 0, new: 0, volt: 0, approve: 0, remove: 0, overdue: 0 };
    var seen = {};
    (S.items || []).forEach(function (it) {
      if (!it || String(it.date || '') !== iso) return;
      if (it.transfer) return;
      if (isDeferred(it)) return;
      var st = it.state || '';
      if (st === 'done' || st === 'cancel' || st === 'post' || st === 'noans') return;
      var k = kindOf(it);
      if (k !== 'new' && k !== 'volt' && k !== 'approve' && k !== 'remove') return;
      var ck = companyKey(it.merchant) || ('#' + it.id);
      var key = k + '|' + ck;
      if (seen[key]) return;
      seen[key] = 1;
      out[k]++;
      out.total++;
      if (deadlineLate(it)) out.overdue++;
    });
    return out;
  }

  function afterFinish(it, verb) {
    if (!it) return;
    var nm = shortNameFor(String(it.merchant || '').trim()) || 'الشركة';
    var praise = PRAISE_LINES[praiseI++ % PRAISE_LINES.length];
    var title = praise + ' — ' + verb + ' ' + nm;
    var c = openCountsNow();
    var body;
    if (!c.total) {
      body = 'خلصت كل حاجة النهاردة 🎉';
    } else {
      var bits = [];
      if (c.new) bits.push('تركيب ' + arDigits(c.new));
      if (c.volt) bits.push('فولت ' + arDigits(c.volt));
      if (c.approve) bits.push('أبروف ' + arDigits(c.approve));
      if (c.remove) bits.push('ريموفال ' + arDigits(c.remove));
      if (c.overdue) bits.push(arDigits(c.overdue) + ' عدّى ميعادهم');
      body = 'لسه ' + bits.join(' · ') + ' — ' + NUDGE_LINES[nudgeI++ % NUDGE_LINES.length];
    }
    notifyUser(title, body, 'done', 'fin|' + it.id + '|' + Date.now());
  }

  function deferCard(it, iso) {
    if (!it) return;
    var wasDef = isDeferred(it);
    // الكارت المرحّل قبل كده بيفضل محتفظ بيومه الأصلي — تغيير اليوم مش بيغيّر «مرحّل من»
    var origin = wasDef ? String(it.deferFrom || it.date || '') : String(it.date || '');
    var oldTo = wasDef ? String(it.deferTo || '') : '';
    if (!iso) iso = shiftISO(wasDef ? (oldTo || origin || todayISO()) : (origin || todayISO()), 1);
    if (iso < todayISO()) { toast('التاريخ ده فات — اختار النهاردة أو بعده.'); return; }
    if (wasDef && iso === origin) { undeferCard(it); return; }
    if (iso === origin) { toast('اختار يوم تاني غير يوم الكارت.'); return; }
    if (wasDef && iso === oldTo) { toast('الكارت مرحّل على اليوم ده بالفعل.'); return; }
    clearDeadlineNotices(it);
    var logText = wasDef
      ? 'الترحيل اتغيّر من ' + fmtDayShort(oldTo) + ' إلى ' + fmtDayShort(iso)
      : 'ترحيل ليوم ' + fmtDayShort(iso);
    var patch = {
      date: iso,
      deferTo: iso,
      deferFrom: origin,
      deferredAt: Date.now(),
      logs: logList(it).concat([{ id: uid(), at: Date.now(), text: logText }])
    };
    updateItem(it.id, patch).then(function () {
      S.openId = null;
      render();
      if (wasDef) {
        toast('الترحيل بقى ' + fmtDayShort(iso) + ' — شوفه في «مرحّل»');
      } else {
        pushNotice('اترحّل ' + (String(it.merchant || '').trim() || 'الكارت'), 'رحّلته ليوم ' + fmtDayShort(iso) + ' — شوفه في «مرحّل»', 'defer');
        toast('اترحّل ليوم ' + fmtDayShort(iso) + ' — شوفه في «مرحّل»');
        afterFinish(it, 'رحّلت');
      }
    }).catch(function () { toast('مش عارف أحفظ الترحيل.'); });
  }

  function undeferCard(it) {
    if (!it || !it.deferFrom) return;
    var back = String(it.deferFrom);
    var patch = {
      date: back,
      deferTo: '',
      deferFrom: '',
      deferredAt: 0,
      logs: logList(it).concat([{ id: uid(), at: Date.now(), text: 'رجّعت الكارت ليوم ' + fmtDayShort(back) }])
    };
    updateItem(it.id, patch).then(function () {
      S.viewDate = back === todayISO() ? '' : back;
      render();
      toast('رجّعت الكارت ليوم ' + fmtDayShort(back));
    }).catch(function () { toast('مش عارف أرجّع الترحيل.'); });
  }

  function openTodayForDefer(iso) {
    var day = iso || todayISO();
    return (S.items || []).filter(function (it) {
      if (!it || String(it.date || '') !== day) return false;
      var st = it.state || '';
      if (st === 'done' || st === 'cancel' || st === 'post' || st === 'noans') return false;
      if (it.transfer) return false;
      var k = kindOf(it);
      return k === 'new' || k === 'volt' || k === 'approve' || k === 'remove';
    });
  }

  function deferAllOpen(iso) {
    var day = iso || todayISO();
    var target = shiftISO(day, 1);
    var list = openTodayForDefer(day);
    if (!list.length) { toast('مفيش كروت مفتوحة تترحّل.'); return; }
    var i = 0;
    var step = function () {
      if (i >= list.length) {
        S.deferAllAsk = null;
        S.viewDate = target === todayISO() ? '' : target;
        render();
        toast('اترحّل ' + arDigits(list.length) + ' كارت ليوم ' + fmtDayShort(target));
        return;
      }
      var it = list[i++];
      var patch = {
        date: target, deferTo: target, deferFrom: day, deferredAt: Date.now(),
        logs: logList(it).concat([{ id: uid(), at: Date.now(), text: 'ترحيل ليوم ' + fmtDayShort(target) }])
      };
      updateItem(it.id, patch).then(step).catch(function () { toast('مش عارف أحفظ الترحيل.'); });
    };
    step();
  }

  // ---------- قائمة الكنسل: مجمّعة باليوم وكل كارت بيفتح ----------
  function cancelListAll() {
    return (S.items || []).filter(function (it) { return it && it.state === 'cancel'; })
      .sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); });
  }

  /* ---------- دليل التسليم: صورة واحدة لكل كارت ملغي، في قاعدة بيانات لوحدها ---------- */
  var PROOF_DB = 'knet-proofs';
  var PROOF_THUMB = 'thumb', PROOF_FULL = 'full';
  var proofDbP = null;

  function openProofDb() {
    if (proofDbP) return proofDbP;
    proofDbP = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('no-idb')); return; }
      var r = indexedDB.open(PROOF_DB, 1);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains(PROOF_THUMB)) db.createObjectStore(PROOF_THUMB);
        if (!db.objectStoreNames.contains(PROOF_FULL)) db.createObjectStore(PROOF_FULL);
      };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error || new Error('idb')); };
    });
    return proofDbP;
  }

  function proofOp(store, mode, fn) {
    return openProofDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(store, mode);
        var req = fn(tx.objectStore(store));
        var out = null;
        if (req) req.onsuccess = function () { out = req.result; };
        tx.oncomplete = function () { resolve(out); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  function proofFullGet(id) { return proofOp(PROOF_FULL, 'readonly', function (st) { return st.get(String(id)); }); }

  function proofPut(id, thumb, full) {
    return proofOp(PROOF_THUMB, 'readwrite', function (st) { return st.put(thumb, String(id)); }).then(function () {
      return proofOp(PROOF_FULL, 'readwrite', function (st) { return st.put(full, String(id)); });
    });
  }

  function proofDel(id) {
    return proofOp(PROOF_THUMB, 'readwrite', function (st) { return st.delete(String(id)); }).then(function () {
      return proofOp(PROOF_FULL, 'readwrite', function (st) { return st.delete(String(id)); });
    });
  }

  // عند الفتح بنقرا المصغّرات بس — الصور الكاملة بتفضل على الجهاز لحد ما تفتحها
  function proofLoadThumbs() {
    return proofOp(PROOF_THUMB, 'readonly', function (st) { return st.getAllKeys(); }).then(function (keys) {
      if (!keys || !keys.length) return 0;
      return proofOp(PROOF_THUMB, 'readonly', function (st) { return st.getAll(); }).then(function (vals) {
        var n = 0;
        (keys || []).forEach(function (k, i) { if (vals && vals[i]) { S.proofs[k] = vals[i]; n++; } });
        return n;
      });
    });
  }

  // الصورة بتتصغّر على الجهاز: أقصى عرض 1200px بجودة 0.7، ومصغّر 320px للقائمة
  function proofShrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width || 0, h = img.naturalHeight || img.height || 0;
          if (!w || !h) throw new Error('empty');
          var mk = function (maxW, q) {
            var sc = Math.min(1, maxW / w);
            var cw = Math.max(1, Math.round(w * sc)), ch = Math.max(1, Math.round(h * sc));
            var cv = document.createElement('canvas');
            cv.width = cw; cv.height = ch;
            var cx = cv.getContext('2d');
            cx.fillStyle = '#fff'; cx.fillRect(0, 0, cw, ch);
            cx.drawImage(img, 0, 0, cw, ch);
            return cv.toDataURL('image/jpeg', q);
          };
          var full = mk(1200, 0.7);
          if (full.length > 1400000) full = mk(1200, 0.55);
          var thumb = mk(320, 0.6);
          URL.revokeObjectURL(url);
          resolve({ thumb: thumb, full: full });
        } catch (e2) { URL.revokeObjectURL(url); reject(e2); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }

  function proofPick(id) {
    S.proofTarget = String(id || '');
    var el = document.getElementById('proof-file');
    if (!el) { toast('مش عارف أفتح اختيار الصورة.'); return; }
    el.value = '';
    el.click();
  }

  function proofTake(file, id) {
    if (!file || !id) return;
    if (!/^image\//.test(String(file.type || ''))) { toast('اختار صورة.'); return; }
    S.proofBusy = String(id);
    render();
    proofShrink(file).then(function (o) {
      return proofPut(id, o.thumb, o.full).then(function () {
        S.proofs[String(id)] = o.thumb;
        S.proofBusy = '';
        render();
        toast('دليل التسليم اتحفظ');
      });
    }).catch(function () {
      S.proofBusy = '';
      render();
      toast('مقدرتش أقرا الصورة دي. جرّب صورة JPEG أو PNG.');
    });
  }

  function dataUrlToBlob(d) {
    var parts = String(d || '').split(',');
    var mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
    var bin = atob(parts[1] || '');
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  // صور الإثبات مش جوه النسخة الاحتياطية — ليها تصدير لوحدها
  function proofExportAll() {
    proofOp(PROOF_FULL, 'readonly', function (st) { return st.getAllKeys(); }).then(function (keys) {
      if (!keys || !keys.length) { toast('مفيش صور محفوظة لسه'); return; }
      return proofOp(PROOF_FULL, 'readonly', function (st) { return st.getAll(); }).then(function (vals) {
        var files = [];
        (vals || []).forEach(function (d, i) {
          if (!d) return;
          try {
            var b = dataUrlToBlob(d);
            var nm = 'knet-photo-' + String(keys[i]).slice(0, 8) + '.jpg';
            files.push(new File([b], nm, { type: 'image/jpeg' }));
          } catch (e) {}
        });
        if (!files.length) { toast('مفيش صور محفوظة لسه'); return; }
        try {
          if (navigator.canShare && navigator.canShare({ files: files })) {
            navigator.share({ files: files, title: 'صور الإثبات — KNET' }).catch(function () {});
            return;
          }
        } catch (e) {}
        files.forEach(function (f, i) {
          setTimeout(function () {
            var url = URL.createObjectURL(f);
            var a = document.createElement('a');
            a.href = url; a.download = f.name;
            document.body.appendChild(a); a.click();
            setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 4000);
          }, i * 700);
        });
        toast('بينزل ' + files.length + ' صورة في التنزيلات');
      });
    }).catch(function () { toast('مش عارف أطلع الصور.'); });
  }

  function proofOpen(id) {
    S.proofView = String(id);
    S.proofFull = null;
    render();
    proofFullGet(id).then(function (v) {
      if (S.proofView !== String(id)) return;
      S.proofFull = v || null;
      render();
    }).catch(function () {});
  }

  function proofRemove(id) {
    proofDel(id).then(function () {
      delete S.proofs[String(id)];
      if (S.proofView === String(id)) { S.proofView = null; S.proofFull = null; }
      render();
      toast('اتشال دليل التسليم');
    }).catch(function () { toast('مش عارف أشيل الصورة.'); });
  }

  function proofViewHtml() {
    var id = S.proofView;
    if (!id) return '';
    var it = (S.items || []).filter(function (x) { return x.id === id; })[0];
    return '<div class="pvm-mask" data-act="proof-close">' +
      '<div class="pvm" data-stop="1">' +
        '<div class="pvm-h">' +
          '<div class="pvm-t">دليل التسليم' + (it ? ' · ' + esc(dispName(it)) : '') + '</div>' +
          '<button class="pvm-x" data-act="proof-close" type="button" aria-label="إغلاق">✕</button>' +
        '</div>' +
        '<div class="pvm-b">' + (S.proofFull
          ? '<img class="pvm-img" src="' + esc(S.proofFull) + '" alt="دليل التسليم">'
          : '<div class="pvm-wait">بجهّز الصورة…</div>') + '</div>' +
        '<div class="pvm-f">' +
          '<button class="rep-btn primary" data-act="proof-pick" data-id="' + esc(id) + '" type="button">استبدال الصورة</button>' +
          '<button class="rep-btn" data-act="proof-del" data-id="' + esc(id) + '" type="button">شيل الصورة</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function viewCancel() {
    var list = cancelListAll();
    var h = '<section class="mrep"><div class="mrep-bar"><div class="mrep-t">قائمة الكنسل</div>' +
      (list.length ? '<div class="mrep-n">' + arDigits(list.length) + '</div>' : '') + '</div>';
    if (!list.length) return h + '<div class="mrep-empty">مفيش كروت ملغية</div></section>';
    var openAll = list.filter(function (it) { return (it.state || '') === 'cancel'; });
    if (openAll.length) {
      if (S.confirmReturnAll) {
        h += '<div class="ret-all-confirm">' +
          '<div class="rac-t">هيعلّم ' + arDigits(openAll.length) + ' كارت «تم إرجاع الجهاز إلى الشركة» ويتقفلوا منجزين.</div>' +
          '<div class="rac-b">' +
            '<button class="rep-btn primary" data-act="cancel-return-all-yes" type="button">أيوة، رجّع الكل</button>' +
            '<button class="rep-btn" data-act="cancel-return-all-no" type="button">لأ</button>' +
          '</div></div>';
      } else {
        h += '<button class="rep-btn ret-all" data-act="cancel-return-all" type="button">رجّع الكل (' + arDigits(openAll.length) + ')</button>';
      }
    }
    var byDay = {}, order = [];
    list.forEach(function (it) {
      var d = String(it.date || '');
      if (!byDay[d]) { byDay[d] = []; order.push(d); }
      byDay[d].push(it);
    });
    order.forEach(function (d) {
      h += '<div class="defer-day"><span class="defer-day-t">' + esc(deferDayHead(d)) + '</span>' +
        '<span class="defer-day-n">' + cardsLabel(byDay[d].length) + '</span></div>';
      h += '<div class="defer-list">';
      byDay[d].forEach(function (it) {
        var ref = String(it.faultNo || it.ref || '').trim();
        var pr = S.proofs[it.id];
        var busy = S.proofBusy === it.id;
        h += '<div class="cancel-row">' +
          '<button class="defer-row k-' + kindOf(it) + '" data-act="cancel-open" data-id="' + esc(it.id) + '" type="button">' +
            '<span class="defer-row-n" dir="auto">' + esc(dispName(it)) + '</span>' +
            (ref ? '<span class="defer-row-r" dir="ltr">' + esc(ref) + '</span>' : '') +
            '<span class="defer-row-w"><span class="defer-row-s">' + esc(kindLabel(kindOf(it))) +
              (isDeferred(it) && it.deferFrom ? ' · مرحّل من ' + esc(fmtDayShort(it.deferFrom)) : '') + '</span></span>' +
          '</button>' +
          '<div class="proof-bar">' +
            (pr
              ? '<button class="proof-thumb" data-act="proof-open" data-id="' + esc(it.id) + '" type="button" aria-label="افتح دليل التسليم">' +
                  '<img src="' + esc(pr) + '" alt="دليل التسليم"></button>' +
                '<button class="rep-btn proof-mini" data-act="proof-pick" data-id="' + esc(it.id) + '" type="button">استبدال الصورة</button>' +
                '<button class="rep-btn proof-mini" data-act="proof-del" data-id="' + esc(it.id) + '" type="button">شيل</button>'
              : '<button class="rep-btn proof-add" data-act="proof-pick" data-id="' + esc(it.id) + '" type="button"' + (busy ? ' disabled' : '') + '>' +
                  (busy ? 'بحفظ الصورة…' : 'دليل التسليم') + '</button>') +
          '</div>' +
          '<button class="rep-btn cancel-returned" data-act="cancel-returned" data-id="' + esc(it.id) + '" type="button">تم إرجاع الجهاز إلى الشركة</button>' +
          (S.openId === it.id ? viewPanel(it) : '') +
        '</div>';
      });
      h += '</div>';
    });
    return h + '</section>';
  }

  function cancelReturnAll() {
    var list = (S.items || []).filter(function (it) { return it && (it.state || '') === 'cancel'; });
    if (!list.length) { S.confirmReturnAll = false; render(); return; }
    var n = 0;
    list.forEach(function (it) {
      var patch = {
        state: 'done',
        returned: true,
        doneAt: Date.now(),
        logs: logList(it).concat([{ id: uid(), at: Date.now(), text: 'تم إرجاع الجهاز إلى الشركة' }])
      };
      updateItem(it.id, patch, { allowReplacementDone: true }).catch(function () {});
      n++;
    });
    S.confirmReturnAll = false;
    S.openId = null;
    render();
    toast('اتعلّم ' + n + ' كارت «تم إرجاع الجهاز إلى الشركة»');
  }

  function cancelReturned(it) {
    if (!it) return;
    var patch = {
      state: 'done',
      returned: true,
      doneAt: Date.now(),
      logs: logList(it).concat([{ id: uid(), at: Date.now(), text: 'تم إرجاع الجهاز إلى الشركة' }])
    };
    updateItem(it.id, patch, { allowReplacementDone: true }).then(function () {
      S.openId = null;
      render();
      pushNotice('تم إرجاع الجهاز إلى الشركة', String(it.merchant || '').trim() || 'الكارت', 'done');
      toast('تم إرجاع الجهاز إلى الشركة — الكارت بقى منجز');
    }).catch(function () { toast('مش عارف أحفظ.'); });
  }

  function deferLabel(it) {
    var t = String(it.deferTo || it.date || '');
    if (t === shiftISO(todayISO(), 1)) return 'مرحّل لغدًا';
    return 'مرحّل ليوم ' + fmtDayShort(t);
  }

  // عنوان يوم الترحيل جوه تاب «مرحّل»
  function deferDayHead(iso) {
    var t = String(iso || '');
    if (t === shiftISO(todayISO(), 1)) return 'غدًا · ' + fmtDayShort(t);
    if (t === todayISO()) return 'النهاردة · ' + fmtDayShort(t);
    return fmtDayShort(t);
  }

  // كارت مرحّل عدّى عليه ٢٤ ساعة ولسه مفتوح = مستني رد
  var DEFER_REMIND_MS = 24 * 60 * 60 * 1000;
  function waitingReplyList() {
    var now = Date.now();
    return (S.items || []).filter(function (it) {
      if (!it || !isDeferred(it) || deferFinished(it)) return false;
      var at = Number(it.deferredAt || 0);
      return at > 0 && (now - at) >= DEFER_REMIND_MS;
    });
  }

  function viewWaitingReply() {
    var list = waitingReplyList();
    if (!list.length) return '';
    var rows = list.slice(0, 6).map(function (it) {
      var ref = String(it.faultNo || it.ref || '').trim();
      return '<button class="defer-row k-' + kindOf(it) + '" data-act="defer-open" data-id="' + esc(it.id) + '" type="button">' +
        '<span class="defer-row-n" dir="auto">' + esc(dispName(it)) + '</span>' +
        (ref ? '<span class="defer-row-r" dir="ltr">' + esc(ref) + '</span>' : '') +
        '<span class="defer-row-w"><span class="defer-row-s">مرحّل من ' + esc(fmtDayShort(it.deferFrom || it.date || '')) +
          ' · ' + esc(deferLabel(it)) + '</span></span>' +
      '</button>';
    }).join('');
    return '<section class="wreply">' +
      '<div class="wreply-h"><span class="wreply-t">مستني ردك</span>' +
        '<span class="wreply-n">' + arDigits(list.length) + '</span></div>' +
      '<div class="wreply-s">كروت مرحّلة من أكتر من ٢٤ ساعة ولسه مفتوحة — لسه مستنية رد.</div>' +
      '<div class="defer-list">' + rows + '</div>' +
      (list.length > 6 ? '<div class="wreply-more">و' + arDigits(list.length - 6) + ' كمان في «مرحّل»</div>' : '') +
      '<button class="lnk wreply-go" data-act="tab" data-tab="defer" type="button">شوف كل المرحّل</button>' +
    '</section>';
  }

  // صورة الكارت: مصغّر دليل التسليم جوه كارت الشركة
  function proofCardHtml(it) {
    if (!it) return '';
    var pr = S.proofs[it.id];
    var busy = S.proofBusy === it.id;
    if (!pr) {
      return '<div class="proof-bar proof-card">' +
        '<button class="rep-btn proof-add" data-act="proof-pick" data-id="' + esc(it.id) + '" type="button"' + (busy ? ' disabled' : '') + '>' +
        (busy ? 'بحفظ الصورة…' : 'صورة من الموقع (اختياري)') + '</button></div>';
    }
    return '<div class="proof-bar proof-card">' +
      '<button class="proof-thumb" data-act="proof-open" data-id="' + esc(it.id) + '" type="button" aria-label="افتح الصورة">' +
        '<img src="' + esc(pr) + '" alt="صورة الكارت"></button>' +
      '<button class="rep-btn proof-mini" data-act="proof-pick" data-id="' + esc(it.id) + '" type="button">استبدال الصورة</button>' +
      '<button class="rep-btn proof-mini" data-act="proof-del" data-id="' + esc(it.id) + '" type="button">شيل</button>' +
    '</div>';
  }

  function weekStatsFor(ws) {
    return statsFor(function (it) { return weekStart(String(it.date || '')) === String(ws || ''); });
  }

  function weekWorkMs(ws) {
    var t = 0;
    for (var i = 0; i < 5; i++) t += workMs(isoAddDays(ws, i));
    return t;
  }

  function weekCanvas(ws) {
    // نفس أرقام صفحة «ملخص الأسبوع» بالظبط — الصورة والملخص مايختلفوش
    var st = weeklyStats(ws);
    var sf = weekStatsFor(ws);
    var a = fmtDayShort(ws), b2 = fmtDayShort(isoAddDays(ws, 4));
    var ma = a.split(' ').slice(1).join(' '), mb = b2.split(' ').slice(1).join(' ');
    var rng = (ma && ma === mb) ? (a.split(' ')[0] + '–' + b2) : (a + ' — ' + b2);
    return reportCanvas('ملخص الأسبوع ' + rng, {
      cards: st.by, cardTotal: st.jobs, totalDevs: st.devsN,
      devs: st.devs, companies: st.companies,
      avg: sf.avg, doneVolt: sf.doneVolt
    }, weekWorkMs(ws));
  }

  function shareWeekImage(ws) {
    var w = ws || weekStartOf(isoDateKwt(Date.now()));
    shareImage(weekCanvas(w), 'knet-week-' + w + '.png', 'ملخص الأسبوع ' + fmtDayShort(w));
  }

  // الأرقام اللي تهم في كارت مرحّل: النوع بيحدد الأهم
  function deferNums(it) {
    var k = kindOf(it);
    var terms = termList(it);
    var volt = String(it.faultNo || it.ref || '').trim();
    var dev = terms[0] || '';
    var more = terms.length > 1 ? '+' + arDigits(terms.length - 1) : '';
    var out = [];
    if (k === 'new') {
      // تراكيب: رقم الجهاز الأول
      if (dev) out.push({ lab: 'جهاز', v: dev, main: true, more: more });
      if (volt) out.push({ lab: 'فولت', v: volt, main: false });
    } else {
      // فولت / أبروف / ريموفال: رقم الفولت الأول وبعده رقم الجهاز
      if (volt) out.push({ lab: 'فولت', v: volt, main: true });
      if (dev) out.push({ lab: 'جهاز', v: dev, main: false, more: more });
    }
    return out;
  }

  function deferRowHtml(it, done) {
    var k = kindOf(it);
    var nums = deferNums(it);
    var sub = done
      ? esc(it.state === 'cancel' ? 'ملغي' : (it.transfer ? 'تحويل' : 'خلص')) + ' · كان مرحّل ليوم ' + esc(fmtDayShort(it.deferTo))
      : (it.deferFrom ? 'مرحّل من ' + esc(fmtDayShort(it.deferFrom)) : esc(deferLabel(it)));
    return '<button class="defer-row k-' + k + (done ? ' defer-done' : '') + '" data-act="defer-open" data-id="' + esc(it.id) + '" type="button">' +
      '<span class="defer-row-top">' +
        '<span class="defer-kind k-' + k + '">' + esc(kindLabel(k)) + '</span>' +
        '<span class="defer-row-n" dir="auto">' + esc(dispName(it)) + '</span>' +
      '</span>' +
      (nums.length
        ? '<span class="defer-nums">' + nums.map(function (n) {
            return '<span class="defer-num' + (n.main ? ' main' : '') + '">' +
              '<i>' + esc(n.lab) + '</i><bdi dir="ltr">' + esc(n.v) + '</bdi>' + (n.more ? '<i class="more">' + esc(n.more) + '</i>' : '') +
            '</span>';
          }).join('') + '</span>'
        : '') +
      '<span class="defer-row-w"><span class="defer-row-s">' + sub + '</span></span>' +
    '</button>';
  }

  function viewDeferred() {
    var dsel = selDay();
    var list = deferredListFor(dsel);
    var h = '<section class="mrep"><div class="mrep-bar"><div class="mrep-t">مرحّل</div>' +
      (list.length ? '<div class="mrep-n">' + arDigits(cardCount(list)) + '</div>' : '') + '</div>';
    if (!list.length) {
      h += '<div class="mrep-empty">' + (deferredDoneList().length ? 'مفيش ترحيل في اليوم ده — اللي اترحّل قبل كده خلص' : 'مفيش ترحيل في اليوم ده') + '</div>';
      return h + deferDoneHtml() + '</section>';
    }
    var byDay = {}, order = [];
    list.forEach(function (it) {
      var d = String(it.deferTo || it.date || '');
      if (!byDay[d]) { byDay[d] = []; order.push(d); }
      byDay[d].push(it);
    });
    order.forEach(function (d) {
      h += '<div class="defer-day"><span class="defer-day-t">' + esc(deferDayHead(d)) + '</span>' +
        '<span class="defer-day-n">' + cardsLabel(byDay[d].length) + '</span></div>';
      h += '<div class="defer-list">';
      byDay[d].forEach(function (it) { h += deferRowHtml(it, false); });
      h += '</div>';
    });
    var openN = openTodayForDefer(todayISO()).length;
    if (openN) {
      h += '<div class="defer-all"><div class="defer-all-n">فيه ' + cardsLabel(openN) + ' مفتوح النهاردة</div>' +
        (S.deferAllAsk
          ? '<div class="defer-all-b"><button class="rep-btn" data-act="defer-all-ok" type="button">متأكد، رحّلهم لبكرة</button>' +
            '<button class="rep-btn" data-act="defer-all-no" type="button">إلغاء</button></div>'
          : '<button class="lnk defer-all-x" data-act="defer-all-ask" type="button">ترحيل كل المفتوح لبكرة</button>') +
      '</div>';
    }
    return h + deferDoneHtml() + '</section>';
  }

  function openKindCounts(iso) {
    var c = { new: 0, volt: 0, approve: 0, remove: 0 }, seen = {};
    (S.items || []).forEach(function (it) {
      if (!it || String(it.date || '') !== String(iso)) return;
      var st = it.state || '';
      if (it.transfer) return;
      if (isNba(it)) return;   // NBA خلص شغل
      if (st === 'done' || st === 'post' || st === 'noans' || st === 'cancel') return;
      var k = kindOf(it);
      if (k !== 'new' && k !== 'volt' && k !== 'approve' && k !== 'remove') return;
      var key = k + '|' + cardRefKey(it);
      if (seen[key]) return;
      seen[key] = 1;
      c[k]++;
    });
    return c;
  }

  function openKindLine(iso) {
    var c = openKindCounts(iso);
    var bits = [];
    if (c.new) bits.push('تراكيب ' + arDigits(c.new));
    if (c.volt) bits.push('فولت ' + arDigits(c.volt));
    if (c.approve) bits.push('أبروف ' + arDigits(c.approve));
    if (c.remove) bits.push('ريموفال ' + arDigits(c.remove));
    return bits.length ? bits.join(' · ') : '';
  }

  // مسار الكارت: فولت ← نيّد بنك أبروف ← أبروف (والتبديل)
  function cardPath(it) {
    var o = originOf(it), kk = kindOf(it);
    var parts = [kindLabel(o.t)];
    var logs = logList(it);
    var hadNba = (it.flow === 'nba') || !!it.needsBank ||
      logs.some(function (l) { return /NBA/.test(String(l && l.text || '')); });
    if (hadNba) parts.push('نيّد بنك أبروف');
    if (kk !== o.t || Number(it.convertedAt)) parts.push(kindLabel(kk));
    if (isReplacement(it)) parts.push('تبديل');
    if (it.swapped) parts.push('اتبدّل');
    var out = [];
    parts.forEach(function (x) { if (!out.length || out[out.length - 1] !== x) out.push(x); });
    return out;
  }

  // سجل أحداث اليوم: تسجيل، تحويل، ترحيل، كنسل، تسليم، تبديل، إرجاع
  function dayEventRows(iso) {
    var rows = [];
    var push = function (it, at, kind, text) {
      var t0 = Number(at) || 0;
      if (!t0) return;
      if (isoDateKwt(t0) !== iso) return;
      rows.push({ at: t0, id: it.id, kind: kind, text: text, it: it });
    };
    (S.items || []).forEach(function (it) {
      var o = originOf(it), kk = kindOf(it), logs = logList(it);
      if (o.d === iso) push(it, Number(it.createdAt) || reportTime(it), 'reg', 'اتسجل ' + kindLabel(o.t));
      var convLog = null;
      logs.forEach(function (l) {
        var tx = String(l && l.text || '');
        if (/^اتحوّل من|^تحويل إلى/.test(tx)) { if (!convLog || Number(l.at) > Number(convLog.at)) convLog = l; }
        else if (/^ترحيل ليوم/.test(tx)) push(it, l.at, 'defer', tx);
        else if (/^تم التبديل/.test(tx)) push(it, l.at, 'swap', tx);
        else if (/^تم الإرجاع/.test(tx)) push(it, l.at, 'return', tx);
      });
      if (Number(it.convertedAt)) push(it, it.convertedAt, 'conv', 'اتحوّل لـ ' + kindLabel(kk));
      if ((it.state || '') === 'cancel') {
        var cl = null;
        logs.forEach(function (l) { if (/كنسل|إلغاء/.test(String(l && l.text || ''))) cl = l; });
        push(it, (cl && cl.at) || Number(it.cancelAt) || Number(it.createdAt), 'cancel', 'اتكنسل');
      }
      var dn = doneAtOf(it);
      if (dn) push(it, dn, 'done', (kk === 'new' ? 'اتسلّم' : 'خلص ' + kindLabel(kk)));
      if (String(it.deferTo || '') === iso && it.deferFrom) push(it, Number(it.deferredAt) || Number(it.createdAt), 'deferin', 'مرحّل من ' + fmtDayShort(it.deferFrom));
    });
    rows.sort(function (a, b) { return b.at - a.at; });
    return rows;
  }

  var EV_META = {
    reg: { label: 'تسجيل', cls: 'ev-reg' },
    conv: { label: 'تحويل', cls: 'ev-conv' },
    defer: { label: 'ترحيل', cls: 'ev-defer' },
    deferin: { label: 'مرحّل', cls: 'ev-defer' },
    cancel: { label: 'كنسل', cls: 'ev-cancel' },
    done: { label: 'تسليم', cls: 'ev-done' },
    swap: { label: 'تبديل', cls: 'ev-swap' },
    return: { label: 'إرجاع', cls: 'ev-return' }
  };

  // تفاصيل الكارت كاملة جوه التقرير
  function repCardDetail(it) {
    if (!it) return '';
    var kk = kindOf(it);
    var rows = [];
    var line = function (k, v) {
      if (!v) return;
      rows.push('<div class="rcd-l"><span>' + esc(k) + '</span><b dir="auto">' + esc(String(v)) + '</b></div>');
    };
    var path = cardPath(it);
    var ref = String(it.faultNo || it.ref || '').trim();
    line('النوع', kindLabel(kk) + (path.length > 1 ? ' (' + path.join(' ← ') + ')' : ''));
    line('رقم الفولت', ref);
    line('الأجهزة', termList(it).join(' · '));
    if (isReplacement(it)) line('الجهاز القديم', oldTermOf(it));
    line('البنك', it.bank);
    line('المكان', it.place);
    line('التليفون', (it.phones || []).join(' · '));
    line('التسجيل', it.createdAt ? fmtDT(Number(it.createdAt)) : '');
    line('وقت الإيميل', reportTime(it) ? fmtDT(reportTime(it)) : '');
    var dl = deadlineOf(it);
    line('الميعاد', dl != null ? fmtDT(dl) : '');
    var dn = doneAtOf(it);
    if (dn) line(kk === 'new' ? 'التسليم' : 'الإغلاق', fmtDT(dn));
    if (it.deferTo) line('مرحّل ليوم', fmtDayShort(it.deferTo) + (it.deferFrom ? ' · من ' + fmtDayShort(it.deferFrom) : ''));
    line('الحالة', repStateLabel(it));
    var lg = logList(it).slice().sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    var logsHtml = lg.length ? '<div class="rcd-logs">' + lg.map(function (l) {
      return '<div class="rcd-log"><span>' + esc(fmtLogTime(l.at)) + '</span>' + esc(String(l.text || '')) + '</div>';
    }).join('') + '</div>' : '';
    return '<div class="rcd">' + rows.join('') + logsHtml +
      '<button class="rep-btn rcd-open" data-act="rep-open" data-id="' + esc(it.id) + '" type="button">افتح الكارت في اليوم</button>' +
    '</div>';
  }

  function dayLogBlockHtml(iso) {
    var rows = dayEventRows(iso);
    if (!rows.length) return '';
    var defRows = rows.filter(function (r) { return r.kind === 'defer'; });
    var h = '<div class="wk-cos evblk"><div class="wk-cos-h">سجل اليوم</div>';
    if (defRows.length) {
      var defNames = [];
      defRows.forEach(function (r) {
        var nm = shortNameFor(String(r.it.merchant || '').trim() || 'بدون اسم');
        if (defNames.indexOf(nm) === -1) defNames.push(nm);
      });
      h += '<div class="evsum"><b>تم ترحيل ' + arDigits(defRows.length) + '</b> · ' + esc(defNames.join(' · ')) + '</div>';
    }
    h += rows.map(function (r) {
      var m = EV_META[r.kind] || { label: 'حدث', cls: 'ev-reg' };
      var path = cardPath(r.it);
      var pathHtml = path.length > 1
        ? '<span class="ev-path">' + path.map(function (x) { return esc(x); }).join(' <b>←</b> ') + '</span>'
        : '';
      var openNow = String(S.repOpenId || '') === String(r.id);
      return '<button class="evrow ' + m.cls + (openNow ? ' on' : '') + '" data-act="rep-card" data-id="' + esc(r.id) + '" type="button">' +
        '<span class="ev-t">' + esc(fmtClock(r.at)) + '</span>' +
        '<span class="ev-b">' +
          '<span class="ev-n" dir="auto">' + esc(shortNameFor(String(r.it.merchant || '').trim() || 'بدون اسم')) + '</span>' +
          '<span class="ev-x"><span class="ev-chip">' + esc(m.label) + '</span>' + esc(r.text) + '</span>' +
          pathHtml +
        '</span>' +
      '</button>' + (openNow ? repCardDetail(r.it) : '');
    }).join('');
    return h + '</div>';
  }

  function viewDayReport(iso) {
    var s = dayStats(iso);
    var dsp = daySummaryParts(iso);
    var dpart = function (k) { return dsp.parts.filter(function (x) { return x.key === k; })[0] || { n: 0, devs: 0 }; };
    var empty = !s.totalJobs && !s.list.length && !dsp.total;
    var cell = function (k, label, n, d) {
      return '<span class="wk-i wk-' + k + '"><b>' + n + '</b>' + esc(label) + '<i>' + d + ' جهاز</i></span>';
    };
    var cosRows = s.companies.slice(0, 5).map(function (c) {
      var kinds = BUCKETS.filter(function (b) { return (c.types && c.types[b.key]) > 0; });
      var pn2 = splitTrail(c.name);
      return '<div class="wk-co wk-co-full">' +
        '<span class="wk-co-n' + (kinds.length === 1 ? ' tc-' + kinds[0].key : '') + '">' + esc(shortNameFor(pn2.name)) +
          '<button class="co-edit" type="button" data-act="co-short" data-name="' + esc(c.name) + '" aria-label="اسم قصير">\u270E</button>' +
          (pn2.num ? '<i class="wk-co-num">رقم الجهاز ' + esc(pn2.num) + '</i>' : '') + '</span>' +
        '<span class="wk-co-chips">' + kinds.map(function (b) {
          return '<span class="co-chip tc-' + b.key + '">' + esc(KIND_SHORT[b.key] || b.label) + ' ' + c.types[b.key] + '</span>';
        }).join('') + '</span>' +
        '<span class="wk-co-d">' + c.devs + ' جهاز</span></div>';
    }).join('');
    var items = s.list.slice().sort(function (a, b) { return String(a.at || '').localeCompare(String(b.at || '')); }).map(function (it) {
      var terms = termList(it);
      var kk = bucketOf(it);
      return '<div class="ditem">' +
        '<span class="ditem-n" dir="auto">' + esc(dispName(it)) + '</span>' +
        '<span class="co-chip tc-' + kk + '">' + esc(KIND_SHORT[kk] || kindLabel(kk)) + '</span>' +
        '<span class="ditem-d" dir="ltr">' + esc(terms.length ? terms.join(' · ') : String(it.faultNo || it.ref || '')) + '</span>' +
        '<span class="ditem-s">' + esc(repStateLabel(it)) + '</span>' +
      '</div>';
    }).join('');

    return '<section class="mrep">' +
      '<div class="mrep-bar">' +
        '<button class="rep-btn back" data-act="day-close" type="button">رجوع</button>' +
        '<div class="mrep-t">تقرير يوم</div>' +
      '</div>' +
      '<button class="mrep-pick mrep-pick-b" data-act="calpop-open" data-for="day" type="button"><span>اليوم</span><b>' + esc(fmtDayShort(iso)) + '</b></button>' +
      '<div class="mrep-month">' + esc(fmtDayLong(iso)) + '</div>' +
      (empty
        ? '<div class="mrep-empty">مفيش حاجة اتسجلت في اليوم ده</div>'
        : '<div class="wk-grid">' + cell('new', 'تراكيب', dpart('new').n, dpart('new').devs || 0) + cell('volt', 'فولت', dpart('volt').n, dpart('volt').devs || 0) +
            cell('approve', 'أبروف', dpart('approve').n, dpart('approve').devs || 0) + cell('remove', 'ريموفال', dpart('remove').n, dpart('remove').devs || 0) + '</div>' +
          '<div class="mrep-tot">الإجمالي: <b>' + dsp.total + '</b> كارت · <b>' + dsp.coAll + '</b> شركة · <b>' + dsp.devTotal + '</b> جهاز</div>' +
          ((dsp.cancel || dsp.transfer || dsp.defer) ? '<div class="mrep-open">كنسل: <b>' + arDigits(dsp.cancel) + '</b> · تحويل: <b>' + arDigits(dsp.transfer) + '</b> · ترحيل: <b>' + arDigits(dsp.defer) + '</b></div>' : '') +
          (openKindLine(iso) ? '<div class="mrep-open">لسه مفتوح: <b>' + esc(openKindLine(iso)) + '</b></div>' : '') +
          (deferredLineText(iso) ? '<div class="mrep-defer">مرحّل: <b>' + esc(deferredLineText(iso)) + '</b></div>' : '') +
          '<div class="mrep-line">' + (s.avg ? 'متوسط إغلاق الفولت: <b>' + esc(durText(Math.round(s.avg))) + '</b> · ' + s.doneVolt + ' فولت' : 'مفيش فولت متقفل اليوم ده') + '</div>' +
          '<div class="mrep-line">إنجازات النهاردة: <b>' + arDigits(achievementsFor(iso).length) + '</b> كارت (خلصوا أو اتحوّلوا في اليوم ده، بأي تاريخ كارت)</div>' +
          hoursBlockHtml(iso) +
          dayLogBlockHtml(iso) +
          (cosRows ? '<div class="wk-cos"><div class="wk-cos-h">الشركات</div>' + cosRows + '</div>' : '') +
          (items ? '<div class="wk-cos"><div class="wk-cos-h">شركات اليوم</div>' + items + '</div>' : '')) +
      '<div class="mrep-acts">' +
        '<button class="rep-btn primary" data-act="day-copy" type="button">نسخ التقرير</button>' +
        '<button class="rep-btn primary" data-act="day-img" type="button">مشاركة كصورة</button>' +
      '</div>' +
    '</section>';
  }

  function viewMonth() {
    var m = S.month || monthKeyNow();
    var s = monthStats(m);
    var cell = function (label, n, d) {
      return '<span class="wk-i"><b>' + n + '</b>' + esc(label) + '<i>' + d + ' جهاز</i></span>';
    };
    return '<section class="mrep">' +
      '<div class="mrep-bar">' +
        '<button class="rep-btn" data-act="month-close" type="button">رجوع</button>' +
        '<div class="mrep-t">تقرير الشهر</div>' +
      '</div>' +
      '<button class="mrep-pick mrep-pick-b" data-act="calpop-open" data-for="month" type="button"><span>الشهر</span><b>' + esc(monthLabel(m)) + '</b></button>' +
      '<div class="mrep-month">' + esc(monthLabel(m)) + '</div>' +
      '<div class="wk-grid">' + cell('تراكيب', s.cards.new, s.devs.new) + cell('فولت', s.cards.volt, s.devs.volt) +
        cell('أبروف', s.cards.approve, s.devs.approve) + cell('ريموفال', s.cards.remove, s.devs.remove) + '</div>' +
      '<div class="mrep-tot">الإجمالي: <b>' + s.cardTotal + '</b> كارت · <b>' + s.companies.length + '</b> شركة · <b>' + s.totalDevs + '</b> جهاز</div>' +
      (s.avg
        ? '<div class="mrep-line">متوسط إغلاق الفولت: <b>' + esc(durText(Math.round(s.avg))) + '</b> · ' + s.doneVolt + ' فولت متقفل</div>'
        : '<div class="mrep-line">مفيش فولت متقفل الشهر ده لسه</div>') +
      (s.companies.length
        ? '<div class="wk-cos"><div class="wk-cos-h">أكتر الشركات</div>' +
            s.companies.slice(0, 5).map(function (c) {
              var kinds = BUCKETS.filter(function (b) { return (c.types && c.types[b.key]) > 0; });
              var pn = splitTrail(c.name);
              return '<div class="wk-co wk-co-full">' +
                '<span class="wk-co-n' + (kinds.length === 1 ? ' tc-' + kinds[0].key : '') + '">' + esc(shortNameFor(pn.name)) +
                  '<button class="co-edit" type="button" data-act="co-short" data-name="' + esc(c.name) + '" aria-label="اسم قصير">\u270E</button>' +
                  (pn.num ? '<i class="wk-co-num">رقم الجهاز ' + esc(pn.num) + '</i>' : '') + '</span>' +
                '<span class="wk-co-chips">' + kinds.map(function (b) {
                  return '<span class="co-chip tc-' + b.key + '">' + esc(KIND_SHORT[b.key] || b.label) + ' ' + c.types[b.key] + '</span>';
                }).join('') + '</span>' +
                '<span class="wk-co-d">' + c.devs + ' جهاز</span></div>';
            }).join('') + '</div>'
        : '') +
      '<div class="mrep-acts">' +
        '<button class="rep-btn primary" data-act="month-copy" type="button">نسخ التقرير</button>' +
        '<button class="rep-btn primary" data-act="month-img" type="button">مشاركة كصورة</button>' +
      '</div>' +
    '</section>';
  }

  function reportSummaryLine(iso, n) {
    var parts = [];
    parts.push(n.doneOn + ' تمّوا في الوقت');
    if (n.doneLate) parts.push(n.doneLate + ' تمّوا بعد الميعاد');
    if (n.wait) parts.push(n.wait + ' في الانتظار');
    if (n.open) parts.push(n.open + ' لسه مفتوحة');
    return 'النهاردة ' + (n.total === 1 ? 'مهمة واحدة' : n.total + ' مهام') + ': ' + parts.join('، ');
  }

  function reportPageText(iso) {
    var st = reportStats(iso);
    var n = st.n;
    var txt = 'تقرير ' + fmtDay(iso) + '\n';
    txt += dayWorkText(iso);
    txt += timeLineText(iso);
    txt += reportSummaryLine(iso, n) + '\n';
    txt += 'الملخص: تم ' + n.done + (n.wait ? ' · في الانتظار ' + n.wait : '') + ' · لم يكتمل ' + n.open +
      ' · اتأخرت ' + n.late + ' · في الوقت ' + n.doneOn + '\n';
    st.list.forEach(function (it, i) {
      txt += '\n' + (i + 1) + ') ' + (String(it.merchant || '').trim() || 'بدون اسم') + '\n';
      txt += 'النوع: ' + kindLabel(kindOf(it)) + ' · الحالة: ' + repStateLabel(it) + '\n';
      var terms = termList(it);
      if (terms.length) txt += 'رقم الجهاز: ' + terms.join('، ') + '\n';
      if (it.faultNo) txt += 'رقم الفولت: ' + it.faultNo + '\n';
      if ((it.phones || []).length) txt += 'التليفونات: ' + it.phones.join('، ') + '\n';
      txt += 'الوقت: ' + (it.at || '') + '\n';
      var lg = logList(it);
      if (lg.length) {
        txt += 'الملاحظات:\n';
        lg.forEach(function (l) { txt += '• ' + fmtLogTime(l.at) + ' — ' + l.text + '\n'; });
      }
    });
    return txt;
  }

  function viewReportPage(r) {
    var iso = r.date;
    var st = reportStats(iso);
    var list = st.list, n = st.n;
    var kindKey = r.kind || 'all';
    var h = '<div class="rpage">' +
      '<header class="rpage-bar">' +
        '<button class="rpage-back" data-act="rep-page-back" type="button">رجوع</button>' +
        '<div class="rpage-t">تقرير ' + esc(fmtDayShort(iso)) + '</div>' +
        '<button class="rpage-share" data-act="rep-page-share" type="button">مشاركة</button>' +
      '</header>' +
      '<div class="rpage-body">' +
        (S.notice ? '<div class="notice">' + esc(S.notice) + '</div>' : '') +
        '<section class="rpage-hero">' +
          '<div class="rpage-d">' + esc(fmtDay(iso)) + '</div>' +
          '<div class="rpage-sum">' + esc(reportSummaryLine(iso, n)) + '</div>' +
          '<div class="rpage-stats">' +
            '<span class="rp-s rp-done"><b>' + n.done + '</b>تم</span>' +
            (n.wait ? '<span class="rp-s rp-wait"><b>' + n.wait + '</b>في الانتظار</span>' : '') +
            '<span class="rp-s rp-open"><b>' + n.open + '</b>لم يكتمل</span>' +
            '<span class="rp-s rp-late"><b>' + n.late + '</b>اتأخرت</span>' +
            '<span class="rp-s rp-ontime"><b>' + n.doneOn + '</b>في الوقت</span>' +
          '</div>' +
        '</section>' +
        viewDayWork(iso) +
        viewTimeLine(iso) +
        '<div class="rpage-mail">إيميل التقرير: <b>' + esc(reportEmail()) + '</b>' +
          '<button class="rpage-mail-e" data-act="rep-email-edit" type="button" aria-label="تغيير الإيميل">\u270E</button></div>' +
        '<div class="rpage-acts">' +
          '<button class="rep-btn primary" data-act="rep-page-email" type="button">إرسال بالإيميل</button>' +
          '<button class="rep-btn" data-act="rep-page-img" type="button">مشاركة كصورة</button>' +
          '<button class="rep-btn" data-act="rep-page-copy" type="button">نسخ النص</button>' +
          '<button class="rep-btn" data-act="rep-page-share" type="button">مشاركة</button>' +
        '</div>';

    if (!list.length) {
      h += '<div class="empty"><div class="empty-t">مفيش مهام في اليوم ده</div><div class="empty-s">اختار يوم تاني من الرئيسية.</div></div>';
    }
    list.forEach(function (it, i) {
      var terms = termList(it);
      var lg = logList(it);
      var dl = deadlineOf(it);
      var dAt = doneAtOf(it);
      var lateTag = '';
      if (dl != null) {
        if (dAt && dAt > dl) lateTag = '<span class="rp-tag rp-tag-late">اتأخر</span>';
        else if (!dAt && Date.now() > dl) lateTag = '<span class="rp-tag rp-tag-late">متأخر</span>';
        else if (dAt) lateTag = '<span class="rp-tag rp-tag-ok">في الوقت</span>';
      }
      h += '<section class="rpage-i k-' + kindOf(it) + '">' +
        '<div class="rpage-i-h">' +
          '<span class="rpage-num">' + (i + 1) + '</span>' +
          '<span class="rpage-co" dir="auto">' + esc(dispName(it)) + '</span>' +
          '<span class="rpage-state s-' + (isNba(it) && kindOf(it) !== 'new' ? 'nba' : (it.state || 'open')) + '">' + esc(repStateLabel(it)) + '</span>' +
        '</div>' +
        '<div class="rpage-rows">' +
          '<div class="rpage-r"><span>النوع</span><span>' + esc(kindLabel(kindOf(it))) + '</span></div>' +
          (terms.length ? '<div class="rpage-r"><span>' + (terms.length > 1 ? 'أرقام الأجهزة' : 'رقم الجهاز') + '</span>' +
            (terms.length > 1
              ? '<span dir="ltr" class="term-list">' + terms.map(function (t2) { return '<span class="term-line">' + esc(t2) + '</span>'; }).join('') + '</span>'
              : '<span dir="ltr">' + esc(terms[0]) + '</span>') + '</div>' : '') +
          (it.faultNo ? '<div class="rpage-r"><span>رقم الفولت</span><span dir="ltr">' + esc(it.faultNo) + '</span></div>' : '') +
          ((it.phones || []).length ? '<div class="rpage-r"><span>التليفونات</span><span class="rpage-tels">' +
            it.phones.map(function (p2) { return '<a class="tel" href="' + esc(telHref([p2])) + '"><span dir="ltr">' + esc(p2) + '</span></a>'; }).join('') +
          '</span></div>' : '') +
          '<div class="rpage-r"><span>الوقت</span><span dir="ltr">' + esc(it.at || '—') + (dAt ? ' · خلص ' + esc(hhmm(dAt)) : '') + '</span></div>' +
          '<div class="rpage-r"><span>الميعاد</span><span>' + (dl != null ? esc(fmtLogTime(dl)) + ' ' + lateTag : '—') + '</span></div>' +
        '</div>' +
        (lg.length ? '<div class="rpage-notes"><div class="rpage-notes-h">الملاحظات (' + lg.length + ')</div>' +
          lg.map(function (l2) {
            return '<div class="rpage-note"><span class="rpage-note-t">' + esc(fmtLogTime(l2.at)) + '</span>' +
              '<span class="rpage-note-x">' + esc(l2.text) + '</span></div>';
          }).join('') + '</div>' : '') +
      '</section>';
    });
    return h + '</div></div>';
  }

  function viewReport() {
    var iso = S.repDate || todayISO();
    var isToday = iso === todayISO();
    var list = reportItems(iso);
    var by = {}, elsewhere = [];
    list.forEach(function (it) {
      if ((it.state || '') === 'done') {
        var dHere = doneAtOf(it);
        if (!dHere || isoDateKwt(dHere) !== iso) { elsewhere.push(it); return; }
      }
      var k = sectionOf(it); (by[k] = by[k] || []).push(it);
    });
    var doneArr = (by.done || []).concat(by.delivered || []).concat(by.bank || []).filter(function (it) { return doneAtOf(it) && reportTime(it); });
    var avg = '';
    if (doneArr.length) {
      var sum = 0;
      doneArr.forEach(function (it) { sum += (doneAtOf(it) - reportTime(it)); });
      avg = durText(Math.round(sum / doneArr.length));
    }
    var rel = relLabel(iso);
    var stats = SECTIONS.filter(function (x) { return by[x.key] && by[x.key].length; })
      .map(function (x) {
        return '<div class="rep-stat rep-' + x.key + '"><b>' + by[x.key].length + '</b><span>' + esc(x.label) + '</span></div>';
      }).join('');
    var h = '<div class="rep-hero">' +
      '<div class="rep-hero-top">' +
        '<span class="rep-hero-t">' + esc(isToday ? 'تقرير اليوم' : 'تقرير ' + fmtDayShort(iso)) + '</span>' +
        (rel ? '<span class="chip-rel">' + esc(rel) + '</span>' : '') +
        '<button class="mini-edit" data-act="rep-pick" type="button">' + (S.repPick ? 'إلغاء التحديد' : 'تحديد') + '</button>' +
        '<button class="mini-edit" data-act="report-close" type="button">رجوع</button>' +
      '</div>' +
      '<div class="rep-daybar">' +
        '<button class="rep-nav" data-act="rep-prev" type="button" aria-label="اليوم اللي قبله">' +
          '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>' +
        '</button>' +
        '<button class="btn-cal rep-cal" data-act="calpop-open" data-for="day" type="button">' +
          '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M7 2v2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7Zm12 8v9H5v-9h14ZM5 8V6h14v2H5Z"/></svg>' +
          '<span>' + esc(fmtDayShort(iso)) + '</span>' +
        '</button>' +
        '<button class="rep-nav" data-act="rep-next" type="button" aria-label="اليوم اللي بعده"' + (isToday ? ' disabled' : '') + '>' +
          '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M15 5l-7 7 7 7"/></svg>' +
        '</button>' +
        (isToday ? '' : '<button class="rep-today" data-act="rep-today" type="button">النهاردة</button>') +
      '</div>' +
      '<div class="rep-hero-d">' + esc(fmtDay(iso)) + '</div>' +
      '<div class="rep-hero-n">' + esc(countLabel(list.length)) + (isToday ? ' النهاردة' : ' في اليوم ده') + '</div>' +
      (stats ? '<div class="rep-stats">' + stats + '</div>' : '') +
      (avg ? '<div class="rep-avg">متوسط مدة الإنجاز: ' + esc(avg) + '</div>' : '') +
      (dayTimeStats(iso).n
        ? viewTimeLine(iso)
        : '<div class="rep-avg">ساعات الشغل: ' + esc(hoursText(workMs(iso))) + ' · ' + esc(periodsText(workCount(iso))) + '</div>') +
    '</div>' +
    viewDayWork(iso) +
    (list.length
      ? '<section class="rep-flat">' +
          '<div class="rep-flat-h">تفاصيل اليوم <span class="stchip s-cnt">' + list.length + '</span></div>' +
          repFlatRows(list).map(function (r) {
            return '<div class="rep-flat-i">' +
              '<span class="rf-n">' + r.n + '</span>' +
              '<span class="rf-b"><span class="rf-co">' + esc(r.co) + '</span>' +
                '<span class="rf-meta">' + esc(r.kind) + ' · ' + esc(r.state) + ' · ' + esc(r.when) + '</span></span>' +
            '</div>';
          }).join('') +
        '</section>'
      : '') +
    (S.repPick ? viewRepBulk() : '') +
    '<div class="rep-acts">' +
      '<button class="rep-btn primary" data-act="report-copy" type="button">نسخ التقرير</button>' +
      '<button class="rep-btn" data-act="report-tg" type="button">ابعته على تلجرام</button>' +
    '</div>';
    if (!list.length) return h + '<div class="empty"><div class="empty-t">مفيش مهام في اليوم ده</div><div class="empty-s">اختار يوم تاني من Calendar.</div></div>';
    SECTIONS.forEach(function (x) {
      var arr = by[x.key] || [];
      if (!arr.length) return;
      h += '<section class="rep-sec rep-' + x.key + '">' +
        '<div class="rep-h">' +
          '<span class="rep-dot"></span>' +
          '<span class="rep-h-t">' + esc(x.label) + '</span>' +
          '<span class="stchip s-cnt">' + arr.length + '</span>' +
        '</div>';
      arr.forEach(function (it) {
        var rf = String(it.faultNo || it.ref || '').trim();
        var open = S.repOpenId === it.id;
        var arrT = reportTime(it);
        var dAt = doneAtOf(it);
        var picked = !!(S.repSel || {})[it.id];
        h += '<div class="rep-i' + (open ? ' open' : '') + (picked ? ' picked' : '') + '">' +
          '<button class="rep-i-b" data-act="' + (S.repPick ? 'rep-sel' : 'rep-toggle') + '" data-id="' + esc(it.id) + '" type="button">' +
            (S.repPick ? '<span class="rep-pickbox">' + (picked ? '✓' : '') + '</span>' : '') +
            '<span class="rep-i-top">' +
              '<span class="rep-i-co" dir="auto">' + esc(dispName(it)) + '</span>' +
              (it.at ? '<span class="rep-i-at">' + esc(it.at) + '</span>' : '') +
            '</span>' +
            '<span class="rep-i-sub">' +
              esc(kindLabel(kindOf(it))) + (rf ? ' رقم ' + esc(rf) : '') +
              (it.terminal ? ' · جهاز ' + esc(it.terminal) : '') +
            '</span>' +
            (doneLine(it) ? '<span class="rep-i-done">' + esc(doneLine(it)) + '</span>' : '') +
            (it.defer ? '<span class="rep-i-note">سبب التأجيل: ' + esc(it.defer) + '</span>' : '') +
            (S.repPick ? '' : '<span class="rep-i-arrow">' + (open ? 'إخفاء التفاصيل' : 'التفاصيل الكاملة') + '</span>') +
          '</button>';
        if (open) {
          h += '<div class="rep-detail">' +
            '<div class="rep-dsum">' +
              '<div class="rep-dsum-r"><span>الحالة</span><b>' + esc((it.state === 'done' && kindOf(it) === 'new') ? 'تم التسليم' : (stateLabel(it.state) || 'لم يكتمل')) + '</b></div>' +
              '<div class="rep-dsum-r"><span>متسجل في</span><b>' + esc(fmtDay(it.date) + (it.at ? ' · ' + it.at : '')) + '</b></div>' +
              (dAt ? '<div class="rep-dsum-r"><span>وقت الإنجاز</span><b>' + esc(fmtDT(dAt)) + '</b></div>' : '') +
              (dAt && arrT ? '<div class="rep-dsum-r"><span>مدة الإنجاز</span><b>' + esc(durText(dAt - arrT)) + '</b></div>' : '') +
              (dAt ? '<div class="rep-dsum-r"><span>يوم الإنجاز</span><b>' + esc(fmtDay(isoDateKwt(dAt))) + '</b></div>' : '') +
            '</div>' +
            (it.state === 'done' ? viewDoneAtEditor(it, dAt) : '') +
            viewKv(it, true) +
          '</div>';
        }
        h += '</div>';
      });
      h += '</section>';
    });
    if (elsewhere.length) {
      h += '<section class="rep-sec rep-else">' +
        '<button class="rep-h rep-else-h" data-act="rep-else" type="button">' +
          '<span class="rep-dot"></span>' +
          '<span class="rep-h-t">متسجلة هنا · خلصت يوم تاني</span>' +
          '<span class="stchip s-cnt">' + elsewhere.length + '</span>' +
          '<span class="rep-else-arrow' + (S.elseOpen ? ' on' : '') + '">' +
            '<svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M12 15.5 5.5 9l1.4-1.4L12 12.7l5.1-5.1L18.5 9 12 15.5Z"/></svg>' +
          '</span>' +
        '</button>' +
        '<div class="rep-else-n">المهام دي متسجلة في اليوم ده، ومحسوبة في تقرير يوم إنجازها — مش في اليوم ده.</div>';
      if (!S.elseOpen) { h += '</section>'; }
      elsewhere.forEach(function (it) {
        if (!S.elseOpen) return;
        var rf = String(it.faultNo || it.ref || '').trim();
        var dAt = doneAtOf(it);
        var op = S.repOpenId === it.id && !S.repPick;
        var pk = !!(S.repSel || {})[it.id];
        h += '<div class="rep-i' + (op ? ' open' : '') + (pk ? ' picked' : '') + '">' +
          '<button class="rep-i-b" data-act="' + (S.repPick ? 'rep-sel' : 'rep-toggle') + '" data-id="' + esc(it.id) + '" type="button">' +
            (S.repPick ? '<span class="rep-pickbox">' + (pk ? '✓' : '') + '</span>' : '') +
            '<span class="rep-i-top">' +
              '<span class="rep-i-co" dir="auto">' + esc(dispName(it)) + '</span>' +
              (it.at ? '<span class="rep-i-at">' + esc(it.at) + '</span>' : '') +
            '</span>' +
            '<span class="rep-i-sub">' + esc(kindLabel(kindOf(it))) + (rf ? ' رقم ' + esc(rf) : '') +
              (it.terminal ? ' · جهاز ' + esc(it.terminal) : '') +
              ' · ' + (dAt ? 'خلص ' + esc(fmtDay(isoDateKwt(dAt))) : 'تاريخ الإنجاز مش مسجل') +
            '</span>' +
            (S.repPick ? '' : '<span class="rep-i-arrow">' + (op ? 'إخفاء التفاصيل' : 'التفاصيل الكاملة') + '</span>') +
          '</button>' +
          (op ? '<div class="rep-detail">' + viewDoneAtEditor(it, dAt) + viewKv(it, true) + '</div>' : '') +
        '</div>';
      });
      if (S.elseOpen) h += '</section>';
    }
    return h;
  }

  function nowHHMM() {
    try {
      return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kuwait' }).format(new Date());
    } catch (e) { return ''; }
  }

  function importKind(type, x) {
    var str = String(type || (x && (x.type || x.kind)) || '');
    if (/volt|فولت/i.test(str)) return 'volt';
    if (/approv|أبروف|ابروف/i.test(str)) return 'approve';
    if (/remove|ريموفال|ريمومال/i.test(str)) return 'remove';
    return 'new';
  }

  function mapImportItem(x, type) {
    var g = function () {
      for (var i = 0; i < arguments.length; i++) {
        var k = arguments[i];
        if (x[k] != null && String(x[k]).trim() !== '') return String(x[k]).trim();
      }
      return '';
    };
    var name = g('name', 'merchant', 'company', 'الاسم', 'الشركة', 'اسم الشركة');
    var nameAr = g('nameAr', 'name_ar', 'arabic', 'الاسم العربي');
    var bank = g('bank', 'البنك');
    var ref = g('ref', 'faultNo', 'رقم الفولت', 'فولت نمبر', 'Volt No', 'Volt Number', 'Volt Ref', 'رقم البلاغ', 'المرجع');
    var device = g('device', 'terminal', 'رقم الجهاز');
    var mid = g('merchantId', 'merchantNo', 'رقم التاجر');
    var addr = g('address', 'place', 'العنوان', 'مكان التاجر');
    var phones = g('phones', 'phone', 'mobile', 'التليفون', 'التليفونات', 'الموبايل');
    var ttype = g('terminalType', 'deviceType', 'نوع الجهاز');
    var sic = g('sic', 'SIC', 'النشاط');
    var comment = g('comment', 'notes', 'ملاحظات', 'تعليق');
    var date = g('date', 'اليوم') || todayISO();
    var at = g('at', 'time', 'الوقت') || nowHHMM();
    var notes = [];
    if (nameAr) notes.push('الاسم العربي: ' + nameAr);
    if (sic) notes.push('SIC: ' + sic);
    if (comment) notes.push(comment);
    return normalize({
      id: uid(),
      date: date,
      at: at,
      kind: importKind(type, x),
      source: g('source', 'المصدر') || 'knet',
      merchant: name,
      faultNo: ref,
      terminal: device,
      terminals: termList(x),
      merchantNo: mid,
      bank: bank,
      place: addr,
      phones: phones,
      terminalType: ttype,
      notes: notes.join(' · '),
      state: ''
    }, date);
  }

  function parseImportText(txt) {
    var raw = String(txt || '');
    var t = raw.replace(/[\u200b-\u200f\ufeff]/g, '').trim();
    if (!t) return { err: 'الخانة فاضية — الصق البلوك أو دوس «الصق».' };
    var out = [];

    // 1) JSON first (accepts a leading stray character before the first brace/bracket)
    var js = t;
    if (!/^[\[{]/.test(js)) {
      var bi = js.search(/[\[{]/);
      if (bi > 0) js = js.slice(bi);
    }
    var j = null;
    try { j = JSON.parse(js); } catch (e) { j = null; }
    if (j && (Array.isArray(j) || Array.isArray(j.items) || Array.isArray(j.entries))) {
      var arr = Array.isArray(j) ? j : (j.items || j.entries || []);
      var type = (!Array.isArray(j) && (j.type || j.kind)) || '';
      arr.forEach(function (x) {
        if (!x || typeof x !== 'object') return;
        var it = mapImportItem(x, type);
        if (it.merchant || it.terminal || it.faultNo || it.merchantNo) out.push(it);
      });
      if (!out.length) return { err: 'البلوك مقروء بس مفيش فيه مهام فيها اسم أو رقم جهاز أو رقم طلب.' };
      return { items: out };
    }
    if (/"items"\s*:/.test(t)) {
      return { err: 'الشكل مش مقروء — البلوك فيه "items" بس الـ JSON نفسه بايظ (غالبًا قوس أو فاصلة ناقصة).' };
    }

    // 2) key: value blocks separated by a blank line
    t.split(/\n\s*\n/).forEach(function (b) {
      var o = {}, any = false;
      b.split('\n').forEach(function (ln) {
        if (/^\s*[\[{]/.test(ln)) return;
        var m = ln.match(/^\s*([^:：]+)[:：]\s*(.+?)\s*$/);
        if (!m) return;
        o[m[1].trim()] = m[2];
        any = true;
      });
      if (!any) return;
      var it = mapImportItem(o, '');
      if (it.merchant || it.terminal || it.faultNo || it.merchantNo) out.push(it);
    });
    if (!out.length) return { err: 'الشكل مش مقروء — استخدم JSON أو سطور «key: value» مفصولة بسطر فاضي.' };
    return { items: out };
  }

  // import merge key: same merchant + same ref, and only when both are there.
  // returns '' when the entry must stand on its own (never merge on a missing key)
  function importKey(it) {
    var m = String(it.merchant || '').trim().replace(/\s+/g, ' ').toLowerCase();
    var r = String(it.ref || it.faultNo || '').trim().replace(/\s+/g, ' ').toLowerCase();
    var mid = String(it.merchantNo || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (!m || !r) return '';
    return m + '|' + r + '|' + mid;
  }

  // fold a second imported entry into the first: one card carrying every device number,
  // earliest date/time of the group, notes joined, nothing already filled overwritten
  function mergeItemInto(cur, it) {
    var logsA = normLogs(cur, cur.arrivedAt || Date.now());
    var logsB = normLogs(it, it.arrivedAt || Date.now());

    var terms = termList(cur);
    termList(it).forEach(function (t) { if (terms.indexOf(t) === -1) terms.push(t); });
    cur.terminals = terms;
    cur.terminal = terms[0] || '';

    var ph = splitPhones(cur.phones);
    splitPhones(it.phones).forEach(function (p) { if (ph.indexOf(p) === -1) ph.push(p); });
    cur.phones = ph;

    var n1 = String(cur.notes || '').trim(), n2 = String(it.notes || '').trim();
    if (n2 && !(n1 && (n1.indexOf(n2) !== -1 || n2.indexOf(n1) !== -1))) cur.notes = n1 ? (n1 + ' · ' + n2) : n2;

    // two different merchant numbers on the same company: keep both, the extra one goes in the notes
    var mnA = String(cur.merchantNo == null ? '' : cur.merchantNo).trim();
    var mnB = String(it.merchantNo == null ? '' : it.merchantNo).trim();
    if (mnA && mnB && mnA !== mnB) {
      var mnTag = 'رقم التاجر: ' + mnB;
      if (String(cur.notes || '').indexOf(mnTag) === -1) {
        cur.notes = String(cur.notes || '').trim() ? (cur.notes + ' · ' + mnTag) : mnTag;
      }
    }

    ['merchantNo', 'bank', 'place', 'terminalType', 'technician', 'maintenance', 'issue',
      'status', 'opStatus', 'caller', 'lang', 'terminalLoc', 'action', 'engineer', 'by',
      'source', 'faultNo', 'ref'].forEach(function (f) {
      if (!String(cur[f] == null ? '' : cur[f]).trim() && String(it[f] == null ? '' : it[f]).trim()) cur[f] = it[f];
    });

    var a = parseKwt(cur.date, cur.at), b = parseKwt(it.date, it.at);
    if (b && (!a || b < a)) {
      cur.date = it.date || cur.date;
      cur.at = it.at || cur.at;
    }
    var ea = Number(cur.arrivedAt) || 0, eb = Number(it.arrivedAt) || 0;
    cur.arrivedAt = (ea && eb) ? Math.min(ea, eb) : (ea || eb || parseKwt(cur.date, cur.at) || Date.now());

    var seen = {}, logs = [];
    logsA.concat(logsB).forEach(function (l) {
      var k = String(l.at || '') + '|' + String(l.text || '');
      if (seen[k]) return;
      seen[k] = 1;
      logs.push(l);
    });
    cur.logs = logs.sort(function (x, y) { return (x.at || 0) - (y.at || 0); });
    return cur;
  }

  function mergeParsed(list) {
    var out = [], idx = {};
    list.forEach(function (it) {
      var k = importKey(it);
      if (!k) { out.push(it); return; }
      if (!idx[k]) { idx[k] = it; out.push(it); return; }
      mergeItemInto(idx[k], it);
    });
    return out;
  }

  /* ---------- merge look-alike cards already in the app (one day) ---------- */

  function dupGroups(iso) {
    var groups = {}, order = [];
    S.items.forEach(function (it) {
      if (!inDay(it, iso) || isReplacement(it)) return;
      var k = dayMergeKey(it);
      if (!k) return;
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(it);
    });
    var out = [];
    order.forEach(function (k) { if (groups[k].length > 1) out.push(groups[k]); });
    return out;
  }

  // look-alike key for «دمج المتشابه»: the company name only — ref and merchant number are ignored
  function dayMergeKey(it) {
    var s = String(it.merchant || '').toLowerCase();
    s = s.replace(/[\u064B-\u0652\u0640\u0670]/g, '');              // tashkeel + tatweel
    s = s.replace(/[\u0623\u0625\u0622]/g, '\u0627')                // أ إ آ -> ا
         .replace(/\u0649/g, '\u064A')                            // ى -> ي
         .replace(/\u0629/g, '\u0647');                           // ة -> ه
    s = s.replace(/['\u2019\u2018`]/g, '');                        // apostrophes join the word
    s = s.replace(/[^\w\u0621-\u064A\u0660-\u0669 ]+/g, ' ');         // other punctuation -> space
    return s.replace(/\s+/g, ' ').trim();
  }

  function dupRemoved(iso) {
    var n = 0;
    dupGroups(iso).forEach(function (g) { n += g.length - 1; });
    return n;
  }

  function doMergeDay(iso) {
    var groups = dupGroups(iso || selDay());
    if (!groups.length) { S.mergeAsk = null; S.notice = 'مفيش كروت متشابهة في اليوم ده.'; render(); return; }
    var snap = [], drop = {}, mergedById = {}, removed = 0;
    groups.forEach(function (g) {
      var sorted = g.slice().sort(function (a, b) {
        return (Number(a.arrivedAt) || parseKwt(a.date, a.at) || 0) - (Number(b.arrivedAt) || parseKwt(b.date, b.at) || 0);
      });
      sorted.forEach(function (x) { snap.push(JSON.parse(JSON.stringify(x))); });
      var base = JSON.parse(JSON.stringify(sorted[0]));
      sorted.slice(1).forEach(function (x) {
        mergeItemInto(base, x);
        drop[x.id] = 1;
        removed++;
      });
      var open = sorted.filter(function (x) { return x.state !== 'done' && x.state !== 'cancel'; })[0];
      if ((base.state === 'done' || base.state === 'cancel') && open) base.state = open.state || '';
      base.updatedAt = Date.now();
      mergedById[base.id] = base;
    });
    var next = S.items.filter(function (it) { return !drop[it.id]; }).map(function (it) { return mergedById[it.id] || it; });
    S.mergeAsk = null;
    S.notice = '';
    S.mergeUndo = { at: Date.now(), n: removed, items: snap };
    commit(next).catch(function () { S.mergeUndo = null; render(); });
  }

  function undoMerge() {
    var u = S.mergeUndo;
    if (!u) return;
    var ids = {};
    u.items.forEach(function (x) { if (x && x.id) ids[x.id] = 1; });
    var next = S.items.filter(function (it) { return !ids[it.id]; })
      .concat(u.items.map(function (x) { return JSON.parse(JSON.stringify(x)); }));
    S.mergeUndo = null;
    commit(next).then(function () { S.notice = 'رجعت الكروت زي ما كانت'; render(); }).catch(function () {});
  }

  /* ---------- مراجعة الاستيراد قبل الحفظ ---------- */
  function importRelation(a, b, file) {
    var at = termList(a).map(normTerm), bt = termList(b).map(normTerm);
    var ar = [a.faultNo, a.ref].map(function (x) { return normTerm(x).toLowerCase(); }).filter(Boolean);
    var br = [b.faultNo, b.ref].map(function (x) { return normTerm(x).toLowerCase(); }).filter(Boolean);
    var sameT = at.some(function (x) { return bt.indexOf(x) >= 0; });
    var sameR = ar.some(function (x) { return br.indexOf(x) >= 0; });
    if ((file && a.id && a.id === b.id) || (sameT && sameR)) return 'exact';
    if (sameT && ar.length && br.length) return 'نفس رقم الجهاز برقم فولت مختلف';
    if (sameR && at.length && bt.length) return 'نفس رقم الفولت بجهاز مختلف';
    return '';
  }

  function buildImportPreview(parsed, file) {
    return parsed.map(function (it, i) {
      var near = '', exact = [];
      S.items.forEach(function (ex) {
        var rel = importRelation(it, ex, file);
        if (rel === 'exact') exact.push(ex);
        else if (rel) near = near || rel;
      });
      var repeat = parsed.slice(0, i).some(function (earlier) { return importRelation(it, earlier, file) === 'exact'; });
      var hit = exact.length === 1 ? exact[0] : null;
      var blocked = repeat || exact.length > 1;
      return { it: it, action: (blocked || hit || near) ? 'skip' : 'add',
        blocked: blocked, dupId: hit ? hit.id : '', dupName: hit ? hit.merchant || '' : '',
        near: repeat ? 'متكرر في نفس الاستيراد' : (exact.length > 1 ? 'أكتر من كارت مطابق، راجعهم في التطبيق' : near) };
    });
  }

  // «؟» جنب شريط العدادات: ٣ سطور بس بتشرح معنى الأرقام — مش بتغيّر أي رقم
  function cntHelpHtml() {
    if (!S.cntHelp) return '';
    return '<div class="la-mask"><section class="la cnth" role="dialog" aria-modal="true" aria-labelledby="cnth-t">' +
      '<div class="cnth-h" id="cnth-t">العدادات</div>' +
      '<div class="cnth-l">' +
        '<div class="cnth-i"><b>المفتوح</b><span>لسه ما خلصش</span></div>' +
        '<div class="cnth-i"><b>خلصوا</b><span>اللي خلص النهاردة</span></div>' +
        '<div class="cnth-i"><b>الإجمالي</b><span>مجموع المفتوح في كل الفئات — مش الكل</span></div>' +
      '</div>' +
      '<div class="la-acts"><button class="rep-btn primary" data-act="cnt-help-close" type="button">تمام</button></div>' +
    '</section></div>';
  }

  function impPrevCounts() {
    var rows = (S.impPrev && S.impPrev.rows) || [];
    var a = 0, u = 0, sk = 0;
    rows.forEach(function (r) { if (r.action === 'add') a++; else if (r.action === 'update') u++; else sk++; });
    return { add: a, upd: u, skip: sk, n: rows.length };
  }

  function impPrevHtml() {
    if (!S.impPrev) return '';
    var rows = S.impPrev.rows || [];
    var c = impPrevCounts();
    var line = '<div class="ip-row">' +
      rows.map(function (r, i) {
        var it = r.it;
        var terms = termList(it);
        var act = r.action;
        var chip = '<span class="ip-t k-' + it.kind + '">' + esc(kindLabel(it.kind)) + '</span>';
        var main = '<div class="ip-main">' + chip + '<b' + (/^[\x20-\x7E]/.test(it.merchant || '') ? ' dir="ltr"' : '') + '>' + esc(it.merchant || 'بدون اسم') + '</b>' +
          '<span class="ip-sub">' + (it.ref || it.faultNo ? 'فولت ' + esc(it.ref || it.faultNo) : '') +
            (terms.length ? (it.ref || it.faultNo ? ' · ' : '') + 'جهاز ' + esc(terms.join(', ')) : '') + '</span>' +
          (r.near ? '<span class="ip-near">⚠ ' + esc(r.near) + '</span>' : '') +
          (r.dupId ? '<span class="ip-dup">موجود بالفعل' + (r.dupName ? ': ' + esc(r.dupName) : '') + '</span>' : '') +
        '</div>';
        var button = function (v, label) {
          return '<button class="ip-btn' + (act === v ? ' on ' + v : '') + '" data-act="imp-row" data-i="' + i + '" data-v="' + v + '" type="button">' + label + '</button>';
        };
        var btns = '<div class="ip-b">' + (r.blocked ? '' : r.dupId ? button('update','تحديث') : button('add','أضف')) + button('skip','تخطي') + '</div>';
        return '<div class="ip-i' + (act === 'skip' ? ' off' : '') + '">' + main + btns + '</div>';
      }).join('') +
    '</div>';
    return '<div class="la-mask">' +
      '<div class="la ip-card">' +
        '<div class="la-h">' + (S.impPrev.file ? 'مراجعة كروت ملف النسخة' : 'مراجعة الاستيراد') + ' · ' + c.n + ' كارت</div>' +
        '<div class="ip-sum">' +
          '<span class="ip-s ip-s-add">' + c.add + ' جديد</span>' +
          '<span class="ip-s ip-s-upd">' + c.upd + ' هيتحدّث</span>' +
          (c.skip ? '<span class="ip-s ip-s-sk">' + c.skip + ' هيتخطى</span>' : '') +
        '</div>' +
        line +
        '<div class="la-acts">' +
          '<button class="rep-btn primary" data-act="imp-run" type="button"' + (c.add + c.upd ? '' : ' disabled') + '>نفّذ (' + (c.add + c.upd) + ')</button>' +
          '<button class="rep-btn" data-act="imp-cancel" type="button">إلغاء</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function importSubmit() {
    var parsed = parseImportText(S.importText || '');
    if (parsed.err) { S.notice = parsed.err; render(); return; }
    var prevRows = buildImportPreview(parsed.items);
    if (!prevRows.length) { S.notice = 'مفيش حاجة تتقرا من النص ده.'; render(); return; }
    S.impPrev = { rows: prevRows };
    S.importOpen = false;
    render();
    return;
  }

  function importRun() {
    var preview = S.impPrev;
    if (!preview) return;
    var next = S.items.slice(), added = 0, updated = 0, conflict = false;
    preview.rows.forEach(function (r) {
      if (r.blocked || r.action === 'skip') return;
      var hits = next.filter(function (ex) { return importRelation(r.it, ex, preview.file) === 'exact'; });
      if (r.action === 'update' && hits.length === 1 && hits[0].id === r.dupId) {
        var old = hits[0];
        var item = mergeItemInto(JSON.parse(JSON.stringify(old)), r.it);
        item.date = old.date; item.at = old.at; item.arrivedAt = old.arrivedAt;
        item.updatedAt = Date.now();
        next[next.indexOf(old)] = item;
        updated++;
      } else if (r.action === 'add' && !hits.length) {
        var newItem = preview.file ? replacementSafe(Object.assign({}, r.it)) : r.it;
        if (!newItem.id || next.some(function (ex) { return ex.id === newItem.id; })) newItem = Object.assign({}, newItem, { id: uid() });
        next.push(newItem); added++;
      } else conflict = true;
    });
    if (conflict) {
      preview.rows = buildImportPreview(preview.rows.map(function (r) { return r.it; }), preview.file);
      toast('الكروت اتغيّرت. راجع الاختيارات تاني قبل الحفظ.'); render(); return;
    }
    if (!added && !updated) return;
    S.impPrev = null;
    var restore = S.restore;
    if (preview.file) S.restore = null;
    commit(next).then(function () { toast('اتضاف ' + added + ' واتحدّث ' + updated); }).catch(function () {
      S.impPrev = preview;
      if (preview.file) S.restore = restore;
      render();
    });
  }

  /* ---------- قراءة صفحة KNET الملصوقة ---------- */
  var KNET_LABELS = [
    ['merchantNameLoc', /^(merchant\s*name\s*(?:and|&)\s*location|name\s*and\s*location)$/i],
    ['faultNo', /^((?:new\s*)?fault\s*(?:no\.?|ref(?:erence)?|number)|new\s*fault|fault\s*number|volt\s*(?:no\.?|number|ref(?:erence)?)|رقم\s*البلاغ|رقم\s*الفولت|فولت\s*نمبر)$/i],
    ['faultDesc', /^(fault|fault\s*description|fault\s*details|وصف\s*العطل)$/i],
    ['dateReported', /^(date\s*reported|date\s*and\s*time|تاريخ\s*البلاغ)$/i],
    ['terminalId', /^(terminal\s*id|رقم\s*الجهاز)$/i],
    ['merchantName', /^(merchant\s*name|اسم\s*التاجر)$/i],
    ['merchantLocation', /^(merchant\s*location|موقع\s*التاجر)$/i],
    ['contactNumber', /^(contact\s*(?:number|no\.?)|tel(?:ephone)?(?:\s*no\.?)?|mobile|رقم\s*الاتصال)$/i],
    ['sponsorBank', /^(sponsor\s*bank|البنك\s*الراعي)$/i],
    ['opStatus', /^(operation\s*status|حالة\s*العملية)$/i],
    ['technician', /^(technician|الفني)$/i],
    ['merchantId', /^(merchant\s*id|رقم\s*التاجر)$/i],
    ['terminalType', /^(terminal\s*type|نوع\s*الجهاز)$/i],
    ['faultType', /^(fault\s*type|نوع\s*العطل)$/i],
    ['spareParts', /^(spare\s*parts|قطع\s*الغيار)$/i],
    ['contactName', /^(contact\s*name|اسم\s*المتصل)$/i],
    ['ignore', /^(from|to|cc|bcc|subject|sent|date|regards|language|action\s*taken|completed\s*by|terminal\s*location|status|maintenance\s*company|email\s*address)$/i]
  ];
  var KNET_RE = /(New\s*Fault|Merchant\s*Name\s*(?:And|&)\s*Location|Date\s*And\s*Time|Completed\s*By|Action\s*Taken|Tel(?:ephone)?|Mobile|Language|From|To|Cc|Bcc|Subject|Sent|Regards|Fault\s*No\.?|Fault\s*Description|Date\s*Reported|Terminal\s*ID|Merchant\s*Name|Merchant\s*Location|Contact\s*Number|Sponsor\s*Bank|Operation\s*Status|Technician|Merchant\s*ID|Terminal\s*Type|Fault\s*Type|Spare\s*Parts|Contact\s*Name|رقم\s*البلاغ|وصف\s*العطل|تاريخ\s*البلاغ|رقم\s*الجهاز|اسم\s*التاجر|موقع\s*التاجر|رقم\s*الاتصال|البنك\s*الراعي|حالة\s*العملية|الفني|رقم\s*التاجر|نوع\s*الجهاز|نوع\s*العطل|قطع\s*الغيار|اسم\s*المتصل|Fault|رقم\s*الفولت|فولت\s*نمبر|Volt\s*No\.?|Volt\s*Number|Volt\s*Ref(?:erence)?)\s*[:：]?\s*/gi;

  function knetKey(label) {
    var lab = String(label || '').replace(/\s+/g, ' ').trim();
    for (var i = 0; i < KNET_LABELS.length; i++) {
      if (KNET_LABELS[i][1].test(lab)) return KNET_LABELS[i][0];
    }
    return '';
  }

  // علامات ترقيم معلقة: «وصف العطل: , Printer Problem» تبقى «وصف العطل: Printer Problem»
  function tidyText(v) {
    var s2 = String(v == null ? '' : v);
    if (!s2) return '';
    s2 = s2.replace(/([:：])\s*[,،;；.]+\s*/g, '$1 ');
    s2 = s2.replace(/(^|\s*·\s*)[,،;；.]+\s*/g, '$1');
    s2 = s2.replace(/\s*[,،;；]+\s*(?=$|\s*·)/g, '');
    s2 = s2.replace(/\s{2,}/g, ' ').replace(/\s*·\s*·\s*/g, ' · ').trim();
    return s2;
  }

  function knetVal(v) {
    var lines = String(v || '').replace(/[\u00a0\u200e\u200f]/g, ' ').replace(/\r/g, '\n').split('\n');
    for (var i = 0; i < lines.length; i++) {
      var s2 = lines[i].replace(/\s+/g, ' ').trim().replace(/^[\s:：,،;；\-–—|·•*_]+/, '').trim();
      if (s2) return s2.replace(/[\s:：,،;；|·•*_\-–—]+$/, '').trim();
    }
    return '';
  }

  function knetDate(v) {
    var s2 = String(v || '');
    var iso = '', at = '';
    var y = s2.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (y) {
      iso = y[1] + '-' + ('0' + y[2]).slice(-2) + '-' + ('0' + y[3]).slice(-2);
    } else {
      var d = s2.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
      if (d) {
        var dd = +d[1], mm = +d[2], yy = +d[3];
        if (yy < 100) yy += 2000;
        if (mm > 12 && dd <= 12) { var tmp = dd; dd = mm; mm = tmp; }
        if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
          iso = yy + '-' + ('0' + mm).slice(-2) + '-' + ('0' + dd).slice(-2);
        }
      }
    }
    var tt = s2.match(/(\d{1,2}):(\d{2})/);
    if (tt && +tt[1] < 24) at = ('0' + tt[1]).slice(-2) + ':' + tt[2];
    return { date: iso, at: at };
  }

  function knetKindOf(f) {
    var st = String(f.opStatus || '');
    if (/APPROV/i.test(st) || /مواف|تمت/.test(st)) return 'approve';
    // ريموفال: الأول من الحقول المسماها الطلب/العطل، وبعدين من نص الصورة لو مفيش حاجة أقوى
    var rm = String((f.requestType || '') + ' ' + (f.faultType || '') + ' ' + (f.faultDesc || ''));
    if (/REMOV|ريموفال|ريمومال|إزالة|ازالة|سحب\s*الجهاز|رفع\s*الجهاز|استرجاع\s*الجهاز/i.test(rm)) return 'remove';
    var txt = String((f.faultDesc || '') + ' ' + (f.faultType || '')).toUpperCase();
    if (/PROBLEM|DIALING|POWER|SOFTWARE|NOT\s*WORK|NOT\s*OPERAT|DOWN|OFFLINE|ERROR|FAULT|MALFUNCTION|BROKEN|عطل|مشكلة|خربان|مش\s*شغال|فاصل/.test(txt)) return 'volt';
    var raw = String(f.raw || '');
    if (/REMOVAL\s*(?:REQUEST|FORM)|REQUEST\s*TYPE\s*[:：]?\s*REMOV|TYPE\s*OF\s*REQUEST\s*[:：]?\s*REMOV|طلب\s*(?:إزالة|ازالة)|إزالة\s*الجهاز|ازالة\s*الجهاز|سحب\s*الجهاز/i.test(raw)) return 'remove';
    return 'new';
  }

  function knetRowPairs(t) {
    var out = {}, lines = String(t || '').split('\n');
    for (var i = 0; i < lines.length - 1; i++) {
      var labs = [], re = new RegExp(KNET_RE.source, 'gi'), m;
      while ((m = re.exec(lines[i])) !== null) { labs.push(knetKey(m[1])); if (labs.length > 8) break; }
      if (labs.length < 2) continue;
      var toks = lines[i + 1].trim().split(/\s{2,}|\t+|\s*\|\s*/).filter(Boolean);
      if (toks.length !== labs.length) continue;
      for (var j = 0; j < labs.length; j++) {
        if (!labs[j] || labs[j] === 'ignore' || out[labs[j]]) continue;
        out[labs[j]] = toks[j].replace(/^[\s:：,،;；\-–—|·•*_]+/, '').replace(/[\s:：,،;；|·•*_\-–—]+$/, '').trim();
      }
    }
    return out;
  }

  function parseKnetText(raw) {
    var t = String(raw || '').replace(/\u00a0/g, ' ').replace(/\r/g, '\n');
    var f = {}, marks = [], m;
    KNET_RE.lastIndex = 0;
    while ((m = KNET_RE.exec(t)) !== null) {
      var k = knetKey(m[1]);
      if (!k) continue;
      marks.push({ key: k, start: m.index, vStart: KNET_RE.lastIndex });
      if (marks.length > 200) break;
    }
    for (var i = 0; i < marks.length; i++) {
      if (marks[i].key === 'ignore') continue;
      var val = knetVal(t.slice(marks[i].vStart, i + 1 < marks.length ? marks[i + 1].start : t.length));
      if (!val) continue;
      if (marks[i].key === 'contactName') val = val.replace(/\s+(?:language|english|arabic)\b.*$/i, '').trim();
      if (!Object.prototype.hasOwnProperty.call(f, marks[i].key)) f[marks[i].key] = val;
    }
    // جداول KNET اللي الليبلات في سطر والقيم في السطر اللي بعده
    var pairs = knetRowPairs(t);
    Object.keys(pairs).forEach(function (k) { if (!f[k]) f[k] = pairs[k]; });
    if (f.merchantNameLoc) {
      var mlParts = String(f.merchantNameLoc).split(/\s+in\s+/i);
      var mlName = String(mlParts[0] || '').replace(/[،,]/g, ' ').replace(/\s+/g, ' ').trim();
      var mlLoc = String(mlParts[1] || '').replace(/[،,]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(function (w, i, a) { return i === 0 || w.toLowerCase() !== a[i - 1].toLowerCase(); }).join(' ');
      if (!f.merchantName && mlName) f.merchantName = mlName;
      if (!f.merchantLocation && mlLoc) f.merchantLocation = mlLoc;
      delete f.merchantNameLoc;
    }
    var count = Object.keys(f).length;
    var dd = knetDate(f.dateReported || '');
    var notes = [];
    if (f.faultDesc) notes.push('وصف العطل: ' + f.faultDesc);
    if (f.spareParts) notes.push('قطع الغيار: ' + f.spareParts);
    return {
      fields: f,
      count: count,
      draft: {
        kind: knetKindOf(f),
        name: f.merchantName || '',
        ref: f.faultNo || '',
        phones: cleanPhones(f.contactNumber || ''),
        date: dd.date || todayISO(),
        at: dd.at || '',
        terminals: f.terminalId || '',
        faultNo: f.faultNo || '',
        issue: f.faultType || f.faultDesc || '',
        opStatus: f.opStatus || '',
        caller: f.contactName || '',
        merchantNo: f.merchantId || '',
        bank: f.sponsorBank || '',
        terminalType: f.terminalType || '',
        technician: f.technician || '',
        place: f.merchantLocation || '',
        notes: notes.join(' · '),
        knet: true
      }
    };
  }

  function applyKnetText(txt) {
    var r = parseKnetText(txt);
    if (!r.count) {
      S.knetFallback = true;
      S.notice = 'مقدرتش أقرا حقول KNET من النص — الزق النص كامل في الخانة.';
      render();
      return r;
    }
    clearQuickPhoto();
    S.knetFallback = false;
    S.quickErr = '';
    S.quickDraft = r.draft;
    S.notice = 'اتقرأ من KNET: ' + r.count + ' حقل — راجع النوع ودوس حفظ.';
    render();
    return r;
  }

  // آخر كارت اتسجل بنفس رقم الجهاز — بيغذّي التعبئة التلقائية في الإضافة السريعة
  function clearQuickPhoto() {
    if (S.quickPhoto && S.quickPhoto.url) URL.revokeObjectURL(S.quickPhoto.url);
    S.quickPhoto = null;
  }

  // ---------- طبقة الثقة: القراءة الضعيفة تتحوّل لخانة فاضية + علامة «راجعه» ----------
  var RV_BANKS = [
    ['CBK', /^(?:cbk|commercial bank of kuwait|central bank of kuwait)\b/i],
    ['KFH', /^(?:kfh|kuwait finance house)\b/i],
    ['NBK', /^(?:nbk|national bank of kuwait)\b/i],
    ['GB', /^(?:gb|gulf bank)\b/i],
    ['ABK', /^(?:abk|ahli united bank|al ahli bank|ahli bank)\b/i],
    ['KIB', /^(?:kib|kuwait international bank)\b/i],
    ['QNB', /^(?:qnb|qatar national bank)\b/i],
    ['BURGAN', /^burgan\b/i],
    ['BOUBYAN', /^boubyan\b/i],
    ['WARBA', /^(?:warba|wrba)\b/i],
    ['WEYAT', /^wey(?:at|ay)\b/i]
  ];
  var RV_KEYS = ['name', 'nameAr', 'bank', 'terminalType', 'phones', 'ref', 'merchantNo'];
  var RV_LABEL = { name: 'اسم الشركة', nameAr: 'الاسم العربي', bank: 'البنك', terminalType: 'نوع الجهاز', phones: 'التليفون', ref: 'رقم الفولت', merchantNo: 'رقم التاجر' };

  function photoBankCode(v) {
    var s = String(v || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    for (var i = 0; i < RV_BANKS.length; i++) if (RV_BANKS[i][1].test(s)) return RV_BANKS[i][0];
    return '';
  }
  // نص مقروء نضيف؟ حروف من لغة واحدة بس، ومن غير رموز قراءة غلط
  function photoTextOk(v, lang) {
    var s = String(v || '').trim();
    if (!s) return false;
    var latin = (s.match(/[A-Za-z]/g) || []).length;
    var arabic = (s.match(/[\u0600-\u06FF]/g) || []).length;
    var bad = (s.match(/[^\p{L}\p{N} .,&'\u2019\/:\-]/gu) || []).length;
    if (bad) return false;
    if (lang === 'en') return latin >= 3 && arabic === 0;
    return arabic >= 3 && latin === 0;
  }
  // بترجع القيم النضيفة + اللي محتاج مراجعة
  function photoFieldCheck(d, r) {
    var conf = (r && r.conf) || {};
    var MINC = 70;
    var out = {
      name: String(d.name || ''), nameAr: String(d.nameAr || ''),
      bank: String(d.bank || ''), terminalType: String(d.terminalType || ''),
      phones: String(d.phones || ''), ref: String(d.ref || d.faultNo || ''), review: {}, cleared: {}
    };
    if (out.name && (!photoTextOk(out.name, 'en') || Number(conf.merchantName || 0) < MINC)) {
      out.cleared.name = out.name; out.name = ''; out.review.name = 1;
    }
    if (out.nameAr && (!photoTextOk(out.nameAr, 'ar') || Number(conf.merchantNameAr || 0) < MINC)) {
      out.cleared.nameAr = out.nameAr; out.nameAr = ''; out.review.nameAr = 1;
    }
    if (out.bank) {
      var bc = photoBankCode(out.bank);
      if (bc) out.bank = bc;
      else { out.cleared.bank = out.bank; out.bank = ''; out.review.bank = 1; }
    }
    if (out.terminalType) {
      var tt = String(out.terminalType).replace(/\s+/g, ' ').trim();
      var ttOk = /^[A-Za-z][A-Za-z0-9]*(?:[ \-][A-Za-z0-9]+){0,3}$/.test(tt);
      if (!ttOk) { out.cleared.terminalType = tt; out.terminalType = ''; out.review.terminalType = 1; }
    }
    if (out.phones) {
      var pd = String(out.phones).replace(/\D/g, '');
      if (!/^(?:[569]\d{7}|[124]\d{7})$/.test(pd)) { out.cleared.phones = out.phones; out.phones = ''; }
      out.review.phones = 1;
    }
    if (d.merchantNo && Number(conf.merchantId || 0) < MINC) out.review.merchantNo = 1;
    if (String(d.ref || d.faultNo || '').trim()) {
      var rf = String(d.ref || d.faultNo).trim();
      if (/^\d+$/.test(rf) && rf.length < 6) { out.cleared.ref = rf; out.ref = ''; out.shortRef = true; out.review.ref = 1; }
      else out.review.ref = 1;
    }
    return out;
  }
  function photoDraftChecked(dr, r) {
    var q = photoFieldCheck(dr, r);
    dr.name = q.name; dr.nameAr = q.nameAr; dr.bank = q.bank; dr.phones = q.phones; dr.terminalType = q.terminalType;
    if (q.shortRef) { dr.ref = ''; dr.faultNo = ''; }
    dr.nameTrusted = !q.review.name;
    dr.review = q.review;
    var extra = [];
    if (q.review.name) extra.push('اسم الشركة مش مقروء نضيف — سيبته فاضي');
    if (q.review.nameAr) extra.push('الاسم العربي مش مقروء نضيف — سيبته فاضي');
    if (q.review.bank) extra.push('البنك مش مقروء نضيف — سيبته فاضي');
    if (q.review.terminalType) extra.push('نوع الجهاز مش مقروء نضيف — سيبته فاضي');
    if (q.review.phones) extra.push('التليفون راجعه');
    if (q.shortRef) extra.push('رقم الفولت ناقص (أقل من ٦ أرقام) — اقراه من الصورة');
    else if (q.review.ref) extra.push('رقم الفولت راجعه');
    dr.faultNoNote = [dr.faultNoNote, extra.join(' · ')].filter(Boolean).join(' · ');
    return dr;
  }
  // ---------- اقتراح الاسم العربي من الاسم الإنجليزي ----------
  var AR_PHRASES = [
    [/\b(?:heavy\s+and\s+light|light\s+and\s+heavy)\b/gi, 'الخفيفة والثقيلة'],
    [/\bcar\s+repair\b/gi, 'لتصليح السيارات'],
    [/\breal\s+estate\b/gi, 'العقارية'],
    [/\bspare\s+parts\b/gi, 'قطع غيار'],
    [/\b(?:co|company)\b\.?/gi, 'شركة'],
    [/\best(?:ablishment)?\b\.?/gi, 'مؤسسة'],
    [/\bwll\b/gi, 'ذ.م.م'],
    [/\b(?:trading|trad|trd)\b\.?/gi, 'للتجارة'],
    [/\bgeneral\b/gi, 'العامة'],
    [/\b(?:cont|contracting)\b\.?/gi, 'والمقاولات'],
    [/\bgarage\b/gi, 'كراج'],
    [/\brestaurant\b/gi, 'مطعم'],
    [/\bfactory\b/gi, 'مصنع'],
    [/\b(?:center|centre)\b/gi, 'مركز'],
    [/\bmarket\b/gi, 'سوق'],
    [/\bcentral\b/gi, 'المركزي'],
    [/\bmaintenance\b/gi, 'صيانة'],
    [/\bequipment\b/gi, 'المعدات'],
    [/\bdecoration\b/gi, 'للديكور'],
    [/\bfurniture\b/gi, 'الأثاث'],
    [/\bfood\b/gi, 'الأغذية'],
    [/\belectricity\b/gi, 'كهرباء'],
    [/\bconstruction\b/gi, 'للإنشاءات'],
    [/\bmetalwork(?:ing)?\b/gi, 'للمعادن'],
    [/\bservices?\b/gi, 'للخدمات'],
    [/\b(?:international|intl)\b/gi, 'الدولية'],
    [/\bblacksmith(?:ing)?\b/gi, 'للحدادة'],
    [/\bworks\b/gi, 'أعمال'],
    [/\bcarpentry\b/gi, 'نجارة'],
    [/\bglass\b/gi, 'الزجاج'],
    [/\blighting\b/gi, 'للإنارة'],
    [/\bsale\s+of\b/gi, 'لبيع'],
    [/\bfor\b/gi, 'لـ']
  ];
  var AR_LETTER_PAIRS = [['kh', 'خ'], ['sh', 'ش'], ['th', 'ث'], ['dh', 'ذ'], ['gh', 'غ'], ['ch', 'ش'], ['ph', 'ف'], ['aa', 'ا'], ['ee', 'ي'], ['oo', 'و'], ['ou', 'و']];
  var AR_LETTERS = { a: 'ا', b: 'ب', c: 'ك', d: 'د', e: 'ي', f: 'ف', g: 'ج', h: 'ه', i: 'ي', j: 'ج', k: 'ك', l: 'ل', m: 'م', n: 'ن', o: 'و', p: 'ب', q: 'ق', r: 'ر', s: 'س', t: 'ت', u: 'و', v: 'ف', w: 'و', x: 'كس', y: 'ي', z: 'ز' };
  function arTranslit(word) {
    var w = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
    if (w.length < 2) return '';
    var out = '';
    for (var i = 0; i < w.length;) {
      var pair = w.slice(i, i + 2), hit = '';
      for (var k = 0; k < AR_LETTER_PAIRS.length; k++) if (AR_LETTER_PAIRS[k][0] === pair) { hit = AR_LETTER_PAIRS[k][1]; break; }
      if (hit) { out += hit; i += 2; continue; }
      out += AR_LETTERS[w.charAt(i)] || '';
      i++;
    }
    return out;
  }
  // بيبني اقتراح من الكلمات المعلومة + نقل حرفي لبقية الأسماء
  function arFromEnglish(nm) {
    var s = String(nm || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    AR_PHRASES.forEach(function (pr) { s = s.replace(pr[0], ' ' + pr[1] + ' '); });
    var out = [];
    s.split(/\s+/).forEach(function (tok) {
      if (!tok) return;
      if (/[\u0600-\u06FF]/.test(tok)) { out.push(tok); return; }
      if (/^[A-Za-z]{3,}$/.test(tok)) { var t = arTranslit(tok); if (t) out.push(t); }
    });
    // «شركة/مؤسسة» بتتقدم في الأول زي العربي الطبيعي
    var legal = out.filter(function (t) { return t === 'شركة' || t === 'مؤسسة' || t === 'ذ.م.م'; });
    if (legal.length) out = legal.concat(out.filter(function (t) { return legal.indexOf(t) < 0; }));
    var res = out.join(' ').replace(/\s+/g, ' ').trim();
    return (res.match(/[\u0600-\u06FF]/g) || []).length >= 4 ? res : '';
  }
  // اقتراح: من كارت قديم بنفس التاجر/الجهاز/الفولت الأول، وبعدين من الاسم الإنجليزي
  function arSuggest(seed) {
    var mid = normTerm(seed && seed.merchantNo);
    var fno = normTerm((seed && (seed.faultNo || seed.ref)) || '').toUpperCase();
    var ts = termList(seed || {}).map(normTerm).filter(Boolean);
    var key = normName(seed && seed.name);
    var best = '', bestAt = -1;
    (S.items || []).forEach(function (x) {
      if (!x) return;
      var ar = arNameOf(x);
      if (!ar) return;
      var hit = (mid && normTerm(x.merchantNo) === mid) ||
                (fno && normTerm(x.faultNo || x.ref).toUpperCase() === fno) ||
                (ts.length && termList(x).map(normTerm).some(function (t) { return ts.indexOf(t) !== -1; })) ||
                (key && normName(x.merchant) === key);
      if (!hit) return;
      var at = Number(x.arrivedAt) || Number(x.createdAt) || 0;
      if (at >= bestAt) { bestAt = at; best = ar; }
    });
    if (best) return { ar: best, src: 'stored' };
    var guess = arFromEnglish(seed && seed.name);
    return guess ? { ar: guess, src: 'dict' } : { ar: '', src: '' };
  }
  function arSuggestBadge(d) {
    return (d && d.nameArSuggested) ? ' <span class="ar-sug">اقتراح</span>' : '';
  }

  function rvBadge(d, field) {
    var rv = (d && d.review) || {};
    if (!rv[field]) return '';
    return ' <button class="rv-badge" data-act="rv-ok" data-rv="' + field + '" type="button" title="دوس لما تتأكد من الصورة">راجعه</button>';
  }
  function rvListOf(d) {
    var rv = (d && d.review) || {};
    return RV_KEYS.filter(function (k) { return !!rv[k]; });
  }

  function photoDraft(r, prev) {
    var f = r.fields;
    // التليفون واللغة ممكن يلزقوا في اسم المتصل — نفصلهم
    var caller = String(f.contactName || '');
    var phone = String(f.contactNumber || '');
    var telIn = caller.match(/tel(?:ephone)?\s*[:：]?\s*([+\d][\d \-]{5,18})/i);
    if (!phone && telIn) phone = telIn[1];
    caller = caller.replace(/\b(?:tel(?:ephone)?|language|email|mobile)\b\s*[:：]?[\s\S]*$/i, '')
                   .replace(/[+\d][\d \-]{5,}/g, '').replace(/\s{2,}/g, ' ').trim();
    if (!phone) {
      var inOther = (String(f.merchantLocation || '') + ' ' + String(f.contactName || '')).match(/[+\d][\d \-]{6,}/);
      if (inOther) phone = inOther[0];
    }
    phone = String(phone || '').replace(/\s+/g, ' ').trim();
    var dt = knetDate(f.dateReported || '');
    if (dt.date && (!parseKwt(dt.date, '12:00') || isoDateKwt(parseKwt(dt.date, '12:00')) !== dt.date)) dt.date = '';
    if (!dt.date || !/^([01]\d|2[0-3]):[0-5]\d$/.test(dt.at)) dt.at = '';
    var notes = [];
    if (f.faultDesc && f.faultType && f.faultDesc !== f.faultType) notes.push('وصف العطل: ' + f.faultDesc);
    if (f.spareParts) notes.push('قطع الغيار: ' + f.spareParts);
    var approved = /^(APPROVED|تمت الموافقة)$/i.test(String(f.opStatus || '').trim());
    var kind = approved ? 'approve' : knetKindOf({ faultDesc:f.faultDesc, faultType:f.faultType, requestType:f.requestType, raw:r.raw });
    var dr = { photo:true, knet:true, kind:kind, kindEdited:true, nameEdited:true, bankEdited:true,
      name:f.merchantName || '', nameAr:f.merchantNameAr && f.merchantNameAr !== f.merchantName ? f.merchantNameAr : '', ref:f.faultNo || '', faultNo:f.faultNo || '', terminals:r.terminals.join(', '),
      bank:f.sponsorBank || '', phones:cleanPhones(phone), issue:f.faultType || f.faultDesc || '',
      opStatus:f.opStatus || '', caller:caller, merchantNo:f.merchantId || '', terminalType:f.terminalType || '',
      technician:f.technician || '', lang:f.language || '', by:f.completedBy || '',
      faultNoNote:[r.faultNoNeedsLetter ? 'الحرف الأخير في رقم الفولت محتاج تأكيد' : '',
        r.merchantIdUnclear ? 'رقم التاجر محتاج مراجعة' : '',
        (f.merchantId && !/^\d{8,9}$/.test(String(f.merchantId).replace(/\s+/g,''))) ? 'رقم التاجر مش ٩ أرقام — راجعه قبل الحفظ' : '',
        r.faultGuessed ? 'رقم الفولت متخمّن من نص الصورة — راجعه' : '',
        (r.faultNoRef === 'low') ? 'رقم الفولت مقروء بثقة قليلة — راجعه' : '',
        r.bankGuessed ? 'البنك متخمّن من الصورة — راجعه' : '',
        r.completedByUnclear ? '«خلصه» محتاج تأكيد (m ولا rn)' : ''].filter(Boolean).join(' · '), place:f.merchantLocation || f.merchantLocationAr || '', notes:notes.join(' · '), date:dt.date || prev.date || selDay(), at:dt.at || '' };
    dr = photoDraftChecked(dr, r);
    if (!dr.nameAr && dr.name && dr.nameTrusted) {
      var sugP = arSuggest({ name: dr.name, merchantNo: dr.merchantNo, terminals: dr.terminals, ref: dr.ref });
      // اقتراح من اسم محفوظ لنفس التاجر، أو من قاموس الاسم الإنجليزي — بشارة «راجعه» لحد ما يأكده
      if (sugP.ar) {
        dr.nameAr = sugP.ar;
        dr.nameArSuggested = true;
        dr.review = dr.review || {};
        dr.review.nameAr = 1;
      }
    }
    return dr;
  }

  function isPdfFile(f) { return /pdf/i.test(String((f && f.type) || '')) || /\.pdf$/i.test(String((f && f.name) || '')); }
  function isImageFile(f) {
    return /^image\//.test(String((f && f.type) || '')) || /\.(jpe?g|png|webp|heic|heif|gif|bmp|tiff?)$/i.test(String((f && f.name) || ''));
  }
  function loadPdfJs() {
    return new Promise(function (res, rej) {
      if (window.pdfjsLib) { try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.js'; } catch (e) {} return res(window.pdfjsLib); }
      var sc = document.createElement('script');
      sc.src = './vendor/pdf.min.js';
      sc.onload = function () {
        try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.js'; } catch (e) {}
        window.pdfjsLib ? res(window.pdfjsLib) : rej(new Error('pdf-lib'));
      };
      sc.onerror = function () { rej(new Error('pdf-lib')); };
      document.head.appendChild(sc);
    });
  }
  async function pdfFirstPage(file) {
    var pdfjs = await loadPdfJs();
    var buf = await file.arrayBuffer();
    var doc = await pdfjs.getDocument({ data: buf }).promise;
    var page = await doc.getPage(1);
    var base = page.getViewport({ scale: 1 });
    var scale = Math.min(3, Math.max(1, 1700 / Math.max(1, base.width)));
    var vp = page.getViewport({ scale: scale });
    var c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    var blob = await new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.92); });
    c.width = c.height = 1;
    return { file: new File([blob], 'pdf-page-1.jpg', { type: 'image/jpeg' }), pages: doc.numPages };
  }
  function quickPhotoFromFile(file) {
    if (!file) return;
    if (isPdfFile(file)) {
      var pv = S.quickPhoto = { status: 'pdf', file: file };
      render();
      pdfFirstPage(file).then(function (out) {
        if (S.quickPhoto !== pv) return;
        recognizeQuickPhoto(out.file, { pages: out.pages, pdf: true });
      }).catch(function (e) {
        if (S.quickPhoto !== pv) return;
        pv.status = 'error';
        pv.msg = (String(e && e.message) === 'pdf-lib')
          ? 'مش عارف أفتح قارئ الـPDF — اتأكد إنك متصل بالنت مرة واحدة، وبعدها هيشتغل أوفلاين.'
          : 'الـPDF ده مقدرتش أفتحه. لو الملف محمي بكلمة سر أو تالف، حوّله صورة وارفعها.';
        render();
      });
      return;
    }
    if (!isImageFile(file)) {
      S.quickPhoto = { status: 'error', msg: 'الملف ده مش صورة ولا PDF. ابعته صورة (JPG/PNG) أو PDF.' };
      render();
      return;
    }
    recognizeQuickPhoto(file);
  }

  function recognizeQuickPhoto(file, extra) {
    clearQuickPhoto();
    var v = S.quickPhoto = { status:'reading', file:file };
    if (extra && extra.pages > 1) v.pages = extra.pages;
    render();
    var done = function (message) {
      if (S.quickPhoto !== v) return;
      v.status = 'error'; v.msg = message; v.file = file; render();
    };
    if (!window.readKnetPhoto) { done('قارئ الصور مش اتحمّل. وصّل النت وافتح التطبيق مرة، وبعدها هيشتغل أوفلاين.'); return; }
    var st = window.knetOcrState ? window.knetOcrState() : 'ready';
    if (st !== 'ready' && window.knetOcrWarm) {
      v.status = 'warming'; render();
      window.knetOcrWarm().then(function () {
        if (S.quickPhoto !== v || !S.quickOpen) return;
        v.status = 'reading'; render(); run();
      }).catch(function () {
        done(navigator.onLine
          ? 'قارئ الصور مش اتحمّل. دوس «حاول تاني»، ولو لسه، اقفل التطبيق وافتحه بالنت مرة.'
          : 'قارئ الصور محتاج نت أول مرة بس عشان يتحمّل. وصّل النت وافتح التطبيق مرة، وبعدها هيشتغل أوفلاين.');
      });
      return;
    }
    run();

    function run() {
    var timeout = setTimeout(function () { done('القراءة طولت. جرّب صورة أوضح أو قصّها على بيانات الطلب.'); }, 90000);
    window.readKnetPhoto(file, function (n) {
      if (S.quickPhoto !== v || v.status !== 'reading') return;
      var progress = document.getElementById('kp-progress');
      if (progress) progress.textContent = 'بقرأ الصورة على جهازك… ' + Math.round(n*100) + '%';
    }).then(function (r) {
      if (S.quickPhoto !== v || v.status !== 'reading' || !S.quickOpen) return;
      var anyField = !!(r.fields.merchantName || r.fields.merchantNameAr || r.fields.faultNo || r.fields.merchantId || r.fields.requestType || r.fields.faultDesc || r.fields.contactNumber);
      if (!anyField) {
        if (r.terminals.length) { done('لقيت أرقام في الصورة بس مفيش اسم شركة ولا رقم فولت. صوّر الورقة كلها أو قرّب عليها.'); return; }
        done('دي مش صورة شغل — مفيش فيها اسم شركة ولا رقم جهاز ولا رقم فولت. صوّر الورقة أو الجدول من قريب، أو دوس «الصق KNET من» وألزق نص الإيميل.'); return;
      }
      if (r.ambiguous) { done('الصورة فيها أكتر من شركة أو طلب. قصّها على طلب واحد عشان الأجهزة ما تتسجلش مع شركة غلط.'); return; }
      var previous = S.quickDraft || {};
      S.quickDraft = photoDraft(r, previous);
      v.status = 'ready'; v.url = URL.createObjectURL(file);
      v.uncertain = r.uncertain;
      S.quickErr = ''; S.quickErrField = ''; S.knetFallback = false; render();
    }).catch(function (err) {
      var st2 = window.knetOcrState ? window.knetOcrState() : 'ready';
      var why = (window.knetOcrError && window.knetOcrError()) || String((err && err.message) || '');
      if (why.length > 90) why = why.slice(0, 90) + '…';
      var tail = why ? ' (' + why + ')' : '';
      if (!navigator.onLine || st2 === 'error') {
        done((navigator.onLine
          ? 'قارئ الصور مش اتحمّل' + tail + '. دوس «حاول تاني» أو استخدم اللصق.'
          : 'قارئ الصور محتاج نت أول مرة بس عشان يتحمّل' + tail + '. وصّل النت وافتح التطبيق مرة.') +
          '\nEngine not loaded — try again or paste the email text.');
      } else {
        done('مقدرتش أقرا الصورة' + tail + '. جرّب صورة أوضح أو استخدم اللصق.' +
          '\nCould not read the image — try a clearer photo or paste the text.');
      }
    })
      .finally(function () { clearTimeout(timeout); });
    }
  }

  function ocrWarmLater() {
    if (!window.knetOcrWarm || (window.knetOcrState && window.knetOcrState() === 'ready')) return;
    if (!navigator.onLine) return;
    var go = function () { try { window.knetOcrWarm().catch(function () {}); } catch (e) {} };
    if (window.requestIdleCallback) setTimeout(function () { requestIdleCallback(go, { timeout: 4000 }); }, 1200);
    else setTimeout(go, 1800);
  }

  function quickPhotoMessage(d, v) {
    var terms = termList({terminals:d.terminals});
    var miss = [];
    if (!String(d.name || '').trim()) miss.push('اسم الشركة');
    if (!terms.length) miss.push('رقم الجهاز');
    if (!String(d.ref || '').trim()) miss.push('رقم الفولت');
    if (!String(d.bank || '').trim()) miss.push('البنك');
    if (!String(d.merchantNo || '').trim()) miss.push('رقم التاجر');
    if (!String(d.phones || '').trim()) miss.push('التليفون');
    if (!String(d.terminalType || '').trim()) miss.push('نوع الجهاز');
    if (terms.length && miss.length) return 'قريت الجهاز ' + terms.join(' و') + '، بس ' + miss.join('، ') + (miss.length > 1 ? ' مش واضحين' : ' مش واضح') + ' في الصورة. ' + (miss.length > 1 ? 'اكتبهم' : 'اكتبه') + ' قبل الحفظ.';
    if (miss.length) return (miss.length > 1 ? 'مش واضحين في الصورة: ' : 'مش واضح في الصورة: ') + miss.join('، ') + '. ' + (miss.length > 1 ? 'اكتبهم' : 'اكتبه') + ' قبل الحفظ.';
    var rvl = rvListOf(d);
    if (rvl.length) return 'محتاج تأكيد من الصورة: ' + rvl.map(function (k) { return RV_LABEL[k] || k; }).join('، ') + '.';
    return v.uncertain ? 'بعض الحروف أو الأرقام مش واضحة. قارنها بالصورة قبل الحفظ.' : 'راجع اسم الشركة والأرقام والنوع قبل الحفظ.';
  }

  function photoQuickError(field, message) {
    S.quickErrField = field; S.quickErr = message; render();
    var target = document.getElementById(field === 'terminal' ? 'qk-term' : 'qk-name');
    if (target) target.scrollIntoView({block:'center'});
  }

  function photoQuickHtml() {
    var v = S.quickPhoto || {};
    return '<label class="kn-paste kp-pick"><input id="kp-file" type="file" accept="image/*,application/pdf"' + (v.status === 'reading' ? ' disabled' : '') + '>أضف من صورة</label>' +
      (v.status === 'pdf' ? '<div class="kp-status" id="kp-progress" role="status">بفتح صفحة الـPDF وأجهزها…</div>' : '') +
      (v.status === 'warming' ? '<div class="kp-status" id="kp-progress" role="status">قارئ الصور بيجهز… ثانية واحدة وبقرا الصورة لوحدي.</div>' : '') +
      (v.status === 'reading' ? '<div class="kp-status" id="kp-progress" role="status">بجهّز قارئ الصور على جهازك…</div>' : '') +
      (v.pages > 1 ? '<div class="kp-status" role="status">الملف فيه ' + arDigits(v.pages) + ' صفحات — قريت أول صفحة بس.</div>' : '') +
      (v.status === 'error' ? '<div class="kp-retry"><button class="rep-btn" data-act="photo-retry" type="button">حاول تاني</button>' +
        '<button class="rep-btn" data-act="photo-to-paste" type="button">استخدم اللصق بدل الصورة</button></div>' : '') +
      (v.msg || v.status === 'ready' ? '<div class="kp-status' + (v.status === 'error' ? ' kp-error' : '') + '" id="kp-status" role="status">' + esc(v.msg || quickPhotoMessage(S.quickDraft || {},v)) + '</div>' : '') +
      (v.url ? '<details class="kp-source"><summary>شوف الصورة الأصلية</summary><img src="' + esc(v.url) + '" alt="الصورة المختارة"></details>' : '');
  }

  function termHistory(term) {
    var nt = normTerm(term);
    if (!nt || nt.length < 4) return null;
    var best = null, bestAt = 0;
    (S.items || []).forEach(function (it) {
      var ts = termList(it).map(normTerm);
      if (ts.indexOf(nt) === -1) return;
      var at = Number(it.arrivedAt) || Number(it.createdAt) || 0;
      if (at >= bestAt) { bestAt = at; best = it; }
    });
    return best;
  }

  function viewQuick() {
    var d = S.quickDraft || {};
    var kind = d.kind || 'volt';
    var iso = d.date || todayISO();
    var kindBtns = KINDS.map(function (k) {
      return '<button class="qk-btn' + (kind === k.key ? ' on' : '') + ' k-' + k.key +
        '" data-act="quick-kind" data-kind="' + k.key + '" type="button">' + esc(k.short || k.label) + '</button>';
    }).join('');
    var knChip = function (lab, v) {
      return v ? '<span class="kn-c"><i>' + esc(lab) + '</i><bdi>' + esc(v) + '</bdi></span>' : '';
    };
    var knetPanel = '';
    var photoBusy = S.quickPhoto && S.quickPhoto.status === 'reading';
    if (d.knet) {
      knetPanel = '<div class="kn-panel">' +
        '<div class="kn-h">' + (d.fromShare ? 'كارت متعبّى من المشاركة' : d.fromLink ? 'كارت جاهز من اللينك' : d.photo ? 'كارت من صورة' : 'اتقرأ من KNET') + ' · راجع النوع ودوس حفظ</div>' +
        (d.photo && d.name ? '<div class="kp-merchant" dir="auto">' + esc(d.name) + '</div>' : '') +
        '<div class="kn-chips">' +
          knChip(d.photo && termList({terminals:d.terminals}).length > 1 ? 'أرقام الأجهزة (' + termList({terminals:d.terminals}).length + ')' : 'رقم الجهاز', d.terminals) + knChip('رقم الفولت', d.faultNo) + knChip('رقم التاجر', d.merchantNo) +
          knChip('البنك', d.bank) + knChip('المكان', d.place) + knChip('الفني', d.technician) +
          knChip('نوع العطل', d.issue) + knChip('حالة العملية', d.opStatus) + knChip('نوع الجهاز', d.terminalType) +
          knChip('المتصل', d.caller) + knChip('اللغة', d.lang) + knChip('خلصه', d.by) +
          knChip('التاريخ', (d.date || '') + (d.at ? ' \u00b7 ' + d.at : '')) +
        '</div>' +
        (d.notes ? '<div class="kn-n">' + esc(d.notes) + '</div>' : '') +
        (d.faultNoNote ? '<div class="kn-n kn-warn">' + esc(d.faultNoNote) + '</div>' : '') +
      '</div>';
    }
    return '<section class="qbox">' +
      '<div class="qbox-top">' +
        '<span class="qbox-h">إضافة سريعة</span>' +
        '<button class="mini-edit" data-act="quick" type="button">إغلاق</button>' +
      '</div>' +
      photoQuickHtml() +
      (!d.photo ? '<button class="kn-paste kp-paste-alt" data-act="knet-paste" type="button"' + (photoBusy ? ' disabled' : '') + '>' +
        '<span class="kn-paste-ic">\u{1F4CB}</span>الصق من KNET</button>' : '') +
      (S.knetFallback
        ? '<div class="kn-fb">' +
            '<div class="kn-fb-h">المتصفح مش سامح يقرا الحافظة \u2014 الزق صفحة KNET هنا:</div>' +
            '<textarea class="kn-ta" id="knet-text" rows="7" spellcheck="false" autocomplete="off" placeholder="Volt No. / Merchant Name / Terminal ID …"></textarea>' +
            '<button class="rep-btn primary" data-act="knet-parse" type="button">حلّل النص</button>' +
          '</div>'
        : '') +
      knetPanel +
      '<div class="qk-kinds">' + kindBtns + '</div>' +
      (d.photo ? '<div class="kp-review-actions"><button class="rep-btn primary" data-act="quick-save" type="button"' + (photoBusy ? ' disabled' : '') + '>احفظ الكارت</button><button class="rep-btn" data-act="photo-fix" type="button">عدّل البيانات</button></div>' : '') +
      '<label class="rpl-option" id="quick-replacement"' + (kind === 'new' ? '' : ' hidden') + '><input type="checkbox" id="qk-replacement"' + (d.replacement ? ' checked' : '') + '>تبديل جهاز</label>' +
      '<label class="qk-f"><span>اسم الشركة' + rvBadge(d, 'name') + '</span>' +
        '<input class="in' + (S.quickErr && S.quickErrField !== 'terminal' ? ' bad' : '') + '" id="qk-name" value="' + esc(d.name || '') + '" placeholder="اسم الشركة" autocomplete="off"></label>' +
      '<div class="qk-err" id="qk-err">' + esc(S.quickErrField === 'terminal' ? '' : (S.quickErr || '')) + '</div>' +
      '<label class="qk-f"><span>الاسم العربي (اختياري)' + arSuggestBadge(d) + rvBadge(d, 'nameAr') + '</span>' +
        '<input class="in" id="qk-namear" value="' + esc(d.nameAr || '') + '" placeholder="الاسم العربي" autocomplete="off"></label>' +
      '<div class="qk-row">' +
        '<label class="qk-f"><span>' + (d.photo ? 'أرقام الأجهزة' : 'رقم الجهاز') + '</span>' +
          '<input class="in' + (S.quickErrField === 'terminal' ? ' bad' : '') + '" aria-describedby="qk-term-err" id="qk-term" dir="ltr" inputmode="' + (d.photo ? 'text' : 'numeric') + '" value="' + esc(d.terminals || '') + '" placeholder="مثال: 26253801" autocomplete="off"></label>' +
        '<label class="qk-f"><span>البنك' + rvBadge(d, 'bank') + '</span>' +
          '<input class="in" id="qk-bank" value="' + esc(d.bank || '') + '" placeholder="مثال: CBK" autocomplete="off"></label>' +
      '</div>' +
      '<label class="qk-f"><span>رقم التاجر' + rvBadge(d, 'merchantNo') + '</span>' +
        '<input class="in' + (S.quickErrField === 'merchant' ? ' bad' : '') + '" id="qk-merchant" dir="ltr" inputmode="numeric" value="' + esc(d.merchantNo || '') + '" placeholder="مثال: 137678001" autocomplete="off"></label>' +
      '<div class="qk-err" id="qk-merchant-err">' + esc(S.quickErrField === 'merchant' ? (S.quickErr || '') : '') + '</div>' +
      '<div class="qk-err" id="qk-term-err">' + esc(S.quickErrField === 'terminal' ? (S.quickErr || '') : '') + '</div>' +
      '<div class="qk-from" id="qk-from"' + (d.fromHistory ? '' : ' hidden') + '>' + esc(d.fromHistory || '') + '</div>' +
      '<div class="qk-row">' +
        '<label class="qk-f"><span>رقم الفولت / المرجع' + rvBadge(d, 'ref') + '</span>' +
          '<input class="in" id="qk-ref" dir="ltr" value="' + esc(d.ref || '') + '" placeholder="مثال: 26009528K" autocomplete="off"></label>' +
        '<label class="qk-f"><span>التليفون' + rvBadge(d, 'phones') + '</span>' +
          '<input class="in" id="qk-phone" dir="ltr" inputmode="tel" value="' + esc(d.phones || '') + '" placeholder="مثال: 6xxxxxxx" autocomplete="off"></label>' +
      '</div>' +
      '<label class="qk-f"><span>التاريخ</span>' +
        '<input class="win" type="date" id="qk-date" value="' + esc(iso) + '">' +
        '<span class="qk-date-lbl" id="qk-date-lbl">' + esc(fmtDayShort(iso) + ' ' + String(iso).slice(0, 4)) + '</span></label>' +
      '<div class="qk-acts">' +
        '<button class="rep-btn primary" data-act="quick-save" type="button"' + (photoBusy ? ' disabled' : '') + '>حفظ</button>' +
        '<button class="rep-btn" data-act="quick" type="button">إلغاء</button>' +
      '</div>' +
    '</section>';
  }

  function viewImport() {
    var txt = S.importText || '';
    return '<section class="impbox">' +
      '<div class="impbox-top">' +
        '<span class="impbox-h">استيراد سريع</span>' +
        '<button class="mini-edit" data-act="import" type="button">إغلاق</button>' +
      '</div>' +
      '<textarea class="impbox-t" id="imptext" rows="8" dir="ltr" spellcheck="false" autocomplete="off" ' +
        'placeholder="الصق هنا بلوك JSON أو سطور key: value…">' + esc(txt) + '</textarea>' +
      '<div class="impbox-acts">' +
        '<button class="rep-btn primary" data-act="import-add" type="button">أضف المهام</button>' +
        '<button class="rep-btn" data-act="import-paste" type="button">الصق</button>' +
        '<button class="rep-btn" data-act="import-clear" type="button">مسح</button>' +
      '</div>' +
      '<div class="impbox-n">الشكل المقبول: بلوك JSON زي <span dir="ltr">{"type":"تراكيب","items":[{...}]}</span> — أو سطور <span dir="ltr">key: value</span> وسطر فاضي بين كل مهمة.<br>' +
        'الحقول: <span dir="ltr">name, nameAr, bank, ref, device, merchantId, address, phones, terminalType, sic, comment</span>.<br>' +
        'النوع الافتراضي «تراكيب»، والتاريخ النهاردة لو مش محدد.</div>' +
    '</section>';
  }

  function viewSearch() {
    var q = String(S.q || '').trim().toLowerCase();
    var hits = S.items.filter(function (it) {
      var hay = [it.merchant, arNameOf(it), it.terminal, it.faultNo, it.ref, it.merchantNo, (it.phones || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    var h = '<div class="srch-head">نتيجة البحث: ' + esc(countLabel(hits.length)) + '</div>';
    if (!hits.length) return h + '<div class="empty"><div class="empty-t">مفيش نتائج</div><div class="empty-s">جرّب جزء من اسم الشركة أو رقم الجهاز أو رقم الفولت.</div></div>';
    hits.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(a.at || '').localeCompare(String(b.at || '')); });
    h += '<section class="day">';
    hits.forEach(function (it) { h += viewRow(it); });
    return h + '</section>';
  }

  var HOME_SECTIONS = [
    { key: 'volt',    label: 'فولت',        kind: 'volt' },
    { key: 'approve', label: 'أبروف',       kind: 'approve' },
    { key: 'new',     label: 'تراكيب',      kind: 'new' },
    { key: 'remove',  label: 'ريموفال',     kind: 'remove' },
    { key: 'transfer', label: 'تحويل', transfer: true },
    { key: 'bank',    label: 'NBA',         bank: true }
  ];

  function selDay() { return S.viewDate || todayISO(); }

  // اليوم اللي هو واقف عليه دلوقتي: تقرير اليوم، ولا يوم مفتوح، ولا النهاردة
  function activeDayISO() {
    if (S.dayRep) return String(S.dayRep);
    if (S.viewDate) return String(S.viewDate);
    return todayISO();
  }

  function dayLabelDM(iso) {
    var a = String(iso || '').split('-');
    if (a.length !== 3 || !a[0]) return '';
    var d = Number(a[2]), m = Number(a[1]);
    var mon = (typeof CAL_MON !== 'undefined' && CAL_MON[m - 1]) ? CAL_MON[m - 1] : String(m);
    return d + ' ' + mon;
  }

  function dayBar() {
    return '<div class="daybar">' +
      '<span class="daybar-t">بتشوف يوم ' + esc(fmtDay(selDay())) + '</span>' +
      '<button class="btn-ghost sm" data-act="today" type="button">رجّع للنهاردة</button>' +
    '</div>';
  }

  function openFor(sec) {
    var iso = selDay();
    return S.items.filter(function (it) {
      if (!inDay(it, iso)) return false;
      if (S.filter !== 'all' && (it.source || '') !== S.filter) return false;
      var st = it.state || '';
      if (sec.transfer) {
        if (st === 'cancel') return false;
        // «تم التحويل» بيقفل الكارت: مبيتحسبش في عدّاد المفتوح، وبيبقى تحت في المهام
        if (st === 'done' || doneAtOf(it)) return false;
        return !!it.transfer;
      }
      if (it.transfer) return false;
      if (!sec.bank && isNba(it)) return false;   // مستني البنك: مكانه قسم NBA (ونفس قاعدة تاب النوع)
      if (sec.bank) {
        // the NBA list is the queue waiting for the bank: the card stays here until it is
        // marked أبروف (which clears needsBank), even after the volt work is finished
        if (st === 'cancel') return false;
        return isNba(it);
      }
      if (st === 'done' || st === 'post' || st === 'noans' || st === 'cancel') return false;
      if (sec.state) return st === sec.state;
      return kindOf(it) === sec.kind;
    }).sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return String(a.at || '').localeCompare(String(b.at || ''));
    });
  }

  function isoDateKwt(ms) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuwait', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Number(ms)));
    } catch (e) { return ''; }
  }

  function runningSession() {
    var r = (S.sessions || []).filter(function (x) { return !x.end; });
    return r.length ? r[r.length - 1] : null;
  }

  // الفترة: خروج من البيت → وصول الشركة → (بريكات) → انتهاء العمل
  function sessAnchor(x) {
    return Number(x.leave) || Number(x.arrive) || Number(x.start) || 0;
  }

  function sessRoad(x) {
    if (x.dest === 'client') return 0;              // توكلنا على الله بداية الشغل 🙏: مفيش وقت طريق
    var l = Number(x.leave) || 0, a = Number(x.arrive) || 0;
    return (l && a && a > l) ? (a - l) : null;      // الطريق مش معروف لو مفيش خروج من البيت
  }

  function sessBreak(x) {
    var t = 0;
    (x.breaks || []).forEach(function (b) {
      if (!b || !b.s) return;
      var e = Number(b.e) || Date.now();
      if (e > b.s) t += (e - b.s);
    });
    return t;
  }

  // الساعات الفعلية = من الضغط على «بدأنا الشغل» لحد «خلصنا الشغل» — مفيش طريق ولا بريك
  function sessWork(x) {
    var a = Number(x.start) || Number(x.arrive) || 0;
    var e = Number(x.end) || Date.now();
    if (!a || e <= a) return null;
    return Math.max(0, e - a);
  }

  function dayTimeStats(iso) {
    var work = 0, brk = 0, road = 0, roadKnown = false, roadUnknown = false, n = 0;
    (S.sessions || []).forEach(function (x) {
      if (!x || !sessAnchor(x)) return;
      if (isoDateKwt(sessAnchor(x)) !== iso) return;
      n++;
      brk += sessBreak(x);
      var w = sessWork(x);
      if (w != null) work += w;
      var r = sessRoad(x);
      if (r != null) { road += r; roadKnown = true; }
      else if (Number(x.arrive)) roadUnknown = true;
    });
    return { n: n, work: work, brk: brk, road: road, roadKnown: roadKnown, roadUnknown: roadUnknown };
  }

  function workMs(iso) {
    var t = 0;
    (S.sessions || []).forEach(function (x) {
      if (!x || !sessAnchor(x) || isoDateKwt(sessAnchor(x)) !== iso) return;
      var w = sessWork(x);
      if (w != null) t += w;
    });
    return t;
  }

  function workCount(iso) {
    return (S.sessions || []).filter(function (x) { return x && sessAnchor(x) && isoDateKwt(sessAnchor(x)) === iso; }).length;
  }

  function viewTimeLine(iso) {
    var t = dayTimeStats(iso);
    if (!t.n) return '';
    return '<div class="rep-avg reptime">ساعات فعلية: ' + esc(hoursText(t.work)) +
      ' · الطريق: ' + esc(t.roadKnown ? hoursText(t.road) : 'مش معروف') +
      ' · بريك: ' + esc(hoursText(t.brk)) + '</div>';
  }

  function timeLineText(iso) {
    var t = dayTimeStats(iso);
    if (!t.n) return '';
    return 'وقت الشغل: ' + hoursText(t.work) + ' · الطريق: ' + (t.roadKnown ? hoursText(t.road) : 'مش معروف') +
      ' · بريك: ' + hoursText(t.brk) + '\n';
  }

  // ساعات اليوم في التقرير: مدة كل شركة (من التسجيل لحد الإغلاق) + إجمالي اليوم
  function itemSpan(it) {
    // المدة = من لحظة تسجيل الكارت في التطبيق لحد ما اتقفل
    var a = Number(it.createdAt) || reportTime(it), b = doneAtOf(it);
    if (!a || !b || b <= a) return null;
    return { start: a, end: b, ms: b - a };
  }

  function dayHourRows(iso) {
    return (S.items || []).filter(function (it) {
      return it && (it.state || '') !== 'cancel' && String(it.date || '') === String(iso || '');
    }).map(function (it) {
      var sp = itemSpan(it);
      return sp ? { name: String(it.merchant || '').trim() || 'بدون اسم', sp: sp } : null;
    }).filter(Boolean).sort(function (a, b) { return a.sp.start - b.sp.start; });
  }

  function dayHoursTotal(iso) {
    var rows = dayHourRows(iso);
    return rows.reduce(function (a, r) { return a + r.sp.ms; }, 0);
  }

  function hoursNoTimeCount(iso) {
    return (S.items || []).filter(function (it) {
      return it && (it.state || '') !== 'cancel' && String(it.date || '') === String(iso || '') &&
        !String(it.at || '').trim() && doneAtOf(it);
    }).length;
  }

  // كروت اليوم اللي لسه مفتوحة: مدتها لسه مفتوحة فمش داخلة في الحساب
  function hoursOpenCount(iso) {
    return (S.items || []).filter(function (it) {
      return it && (it.state || '') !== 'cancel' && String(it.date || '') === String(iso || '') && !doneAtOf(it);
    }).length;
  }

  function hoursBlockHtml(iso) {
    var rows = dayHourRows(iso);
    var w = workMs(iso), n = workCount(iso);
    var noT = hoursNoTimeCount(iso);
    var sum = rows.reduce(function (a, r) { return a + r.sp.ms; }, 0);
    if (!rows.length && !w) return '';
    var h = '<div class="wk-cos hblk"><div class="wk-cos-h">الساعات</div>';
    rows.forEach(function (r) {
      h += '<div class="hrow">' +
        '<span class="hrow-n" dir="auto">' + esc(shortNameFor(r.name)) +
          '<i>من ' + esc(fmtClock(r.sp.start)) + ' لـ ' + esc(fmtClock(r.sp.end)) + '</i></span>' +
        '<span class="hrow-d">' + esc(durText(r.sp.ms)) + '</span>' +
      '</div>';
    });
    if (noT) h += '<div class="hnote">' + arDigits(noT) + (noT === 1 ? ' كارت من غير وقت تسجيل مكتوب — مدته مش محسوبة' : ' كروت من غير وقت تسجيل مكتوب — مدتها مش محسوبة') + '</div>';
    var openN = hoursOpenCount(iso);
    if (openN) h += '<div class="hnote">' + arDigits(openN) + (openN === 1 ? ' كارت لسه مفتوح — مدته لسه مفتوحة' : ' كروت لسه مفتوحة — مدتهم لسه مفتوحة') + '</div>';
    if (rows.length) {
      h += '<div class="htot"><span>إجمالي مدد الطلبات</span>' +
        '<b>' + esc(hoursWorkText(sum)) + '</b>' +
        '<i>' + arDigits(rows.length) + (rows.length === 1 ? ' كارت' : ' كروت') + '</i></div>';
    }
    if (w) {
      h += '<div class="hwork"><span>ساعات الشغل الفعلي</span>' +
        '<b>' + esc(hoursWorkText(w)) + '</b>' +
        (n ? '<i>' + esc(periodsText(n)) + '</i>' : '') + '</div>';
    }
    return h + '</div>';
  }

  function hoursTextLines(iso) {
    var rows = dayHourRows(iso);
    var w = workMs(iso), n = workCount(iso);
    if (!rows.length && !w) return '';
    var t = 'الساعات:\n';
    rows.forEach(function (r) {
      t += '• ' + shortNameFor(r.name) + ' — من ' + fmtClock(r.sp.start) + ' لـ ' + fmtClock(r.sp.end) + ' · ' + durText(r.sp.ms) + '\n';
    });
    if (rows.length) t += 'إجمالي مدد الطلبات: ' + hoursWorkText(rows.reduce(function (a, r) { return a + r.sp.ms; }, 0)) + '\n';
    if (w) t += 'ساعات الشغل الفعلي: ' + hoursWorkText(w) + (n ? ' · ' + periodsText(n) : '') + '\n';
    return t;
  }

  function hhmm(ms) {
    try {
      return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kuwait' }).format(new Date(Number(ms)));
    } catch (e) { return ''; }
  }

  function workFormMs() {
    var f = S.wform || {};
    if (!f.date) return { err: 'اختار اليوم.' };
    if (!f.start || !f.end) return { err: 'اكتب وقت البداية والنهاية.' };
    var a = parseKwt(f.date, f.start), b = parseKwt(f.date, f.end);
    if (!a || !b) return { err: 'الوقت مش مفهوم. جرّب تاني.' };
    if (b <= a) return { err: 'وقت النهاية لازم يكون بعد البداية.' };
    return { start: a, end: b };
  }

  function viewWorkEdit() {
    var f = S.wform || (S.wform = { date: todayISO(), start: '', end: '' });
    var editIdx = (S.weditId == null) ? null : S.weditId;
    var sess = (S.sessions || []).map(function (x, i) { return { x: x, i: i }; })
      .filter(function (o) { return o.x && sessAnchor(o.x); })
      .sort(function (a, b) { return sessAnchor(b.x) - sessAnchor(a.x); });
    var h = '<div class="wedit">' +
      '<div class="wedit-h">' + (editIdx == null ? 'إضافة فترة يدوي' : 'تعديل الفترة') + '</div>' +
      '<div class="wedit-f">' +
        '<label class="wfld wfld-d"><span>اليوم</span><input class="win" type="date" id="wdate" value="' + esc(f.date) + '"></label>' +
        '<label class="wfld"><span>من</span><input class="win" type="time" id="wstart" value="' + esc(f.start) + '"></label>' +
        '<label class="wfld"><span>لـ</span><input class="win" type="time" id="wend" value="' + esc(f.end) + '"></label>' +
      '</div>' +
      '<div class="wedit-acts">' +
        '<button class="work-btn sm" data-act="' + (editIdx == null ? 'work-add' : 'work-upd') + '" type="button">' +
          (editIdx == null ? 'أضف الفترة' : 'حفظ التعديل') + '</button>' +
        (editIdx == null ? '' : '<button class="work-btn sm ghost" data-act="work-cancel-edit" type="button">إلغاء</button>') +
      '</div>';
    if (sess.length) {
      h += '<div class="wlist-h">الفترات المسجلة (' + sess.length + ')</div><div class="wlist">';
      sess.forEach(function (o) {
        var x = o.x;
        var dur = sessWork(x) || 0;
        h += '<div class="wrow">' +
          '<div class="wrow-t">' +
            '<span class="wrow-d">' + esc(fmtDayShort(isoDateKwt(sessAnchor(x)))) + '</span>' +
            '<span class="wrow-r" dir="ltr">' + esc(hhmm(sessStartOf(x))) + ' - ' + (x.end ? esc(hhmm(x.end)) : 'الآن') + '</span>' +
            '<span class="wrow-l">' + (x.end ? esc(hoursText(dur)) : 'شغالة') + '</span>' +
          '</div>' +
          '<div class="wrow-a">' +
            '<button class="wmini" data-act="work-edit-one" data-i="' + o.i + '" type="button">تعديل</button>' +
            '<button class="wmini del' + (S.wdel === o.i ? ' on' : '') + '" data-act="work-del" data-i="' + o.i + '" type="button">' +
              (S.wdel === o.i ? 'متأكد؟' : 'مسح') + '</button>' +
          '</div>' +
        '</div>';
      });
      h += '</div>';
    } else {
      h += '<div class="wlist-h">مفيش فترات مسجلة</div>';
    }
    return h + '</div>';
  }

  function periodsText(n) {
    if (n === 1) return 'فترة واحدة';
    if (n === 2) return 'فترتين';
    return n + ' فترات';
  }

  function hoursText(ms) {
    if (!ms) return '0 د';
    var m = Math.round(ms / 60000);
    var h = Math.floor(m / 60), mm = m % 60;
    if (!h) return mm + ' د';
    return h + ' س' + (mm ? ' ' + mm + ' د' : '');
  }

  function hoursWorkText(ms) {
    var m = Math.round((Number(ms) || 0) / 60000);
    if (!m) return '0 د';
    var h = Math.floor(m / 60), mm = m % 60;
    if (!h) return mm + ' د';
    return arPlural(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') + (mm ? ' و' + mm + ' د' : '');
  }

  function monthWorkMs(month) {
    var t = 0;
    (S.sessions || []).forEach(function (x) {
      if (!x || !sessAnchor(x)) return;
      if (String(isoDateKwt(sessAnchor(x))).slice(0, 7) !== month) return;
      var w = sessWork(x);
      if (w != null) t += w;
    });
    return t;
  }

  function toast(msg) {
    var olds = document.querySelectorAll('.toast');
    for (var oi = 0; oi < olds.length; oi++) olds[oi].parentNode.removeChild(olds[oi]);
    var el = document.createElement('div');
    el.className = document.querySelector('.undo-snack') ? 'toast up' : 'toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { el.className = 'toast out'; }, 2800);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3400);
  }

  // ---------- مركز التنبيهات: كل تنبيه بيتحفظ لحد ما يدوس «تمام» ----------
  // جوه التطبيق مفيش قائمة تنبيهات — كل التنبيهات إشعارات نظام من بره (APK)
  function pushNotice(title, body, kind, key) {
    var t2 = String(title || '').trim(), b2 = String(body || '').trim();
    if (!t2 && !b2) return null;
    return { id: uid(), at: Date.now(), title: t2, body: b2, kind: kind || 'info', key: key || '' };
  }

  function ackNotice(id) {
    S.notifs = (S.notifs || []).filter(function (x) { return x.id !== id; });
    storeSave().catch(function () {});
    render();
  }

  // تنبيه واحد بيروح التلاتة: القايمة + إشعار الموبايل + التوست
  // الكارت لما ميعاده يتغيّر (تحويل/ترحيل): نشيل تنبيهات الميعاد القديمة بتاعته
  function clearDeadlineNotices(it) {
    if (!it || !it.id) return false;
    var id = String(it.id);
    var who = String(it.merchant || '').trim();
    var terms = termList(it).map(normTerm).filter(Boolean);
    var ref = String(it.faultNo || it.ref || '').trim();
    var had = false;
    S.notifs = (S.notifs || []).filter(function (n) {
      if (!n) return false;
      var k = String(n.key || '');
      if (k && (k.indexOf(id + '|') === 0 || k.indexOf('dlh|' + id + '|') === 0)) { had = true; return false; }
      if (String(n.kind || '') !== 'deadline') return true;
      var b = String(n.body || '');
      if (who && b.indexOf(who) === 0) { had = true; return false; }
      if (ref && b.indexOf(ref) >= 0) { had = true; return false; }
      if (terms.length && b.indexOf(terms[0]) >= 0) { had = true; return false; }
      return true;
    });
    var m = notifiedMap(), ch = false;
    Object.keys(m).forEach(function (k) {
      if (k.indexOf(id + '|') === 0 || k.indexOf('dlh|' + id + '|') === 0) { delete m[k]; ch = true; }
    });
    if (ch) saveNotified(m);
    return had;
  }

  // كارت واحد = تنبيه واحد: نشيل تنبيهات الكارت القديمة قبل ما نحط الجديد
  function clearCardNotices(id, kinds) {
    if (!id) return false;
    var had = false;
    S.notifs = (S.notifs || []).filter(function (n) {
      if (!n) return false;
      if (String(n.cardId || '') !== String(id)) return true;
      if (kinds && kinds.length && kinds.indexOf(String(n.kind || '')) === -1) return true;
      had = true;
      return false;
    });
    return had;
  }

  // تنبيهات الميعاد القديمة (المبنية على وقت الإيميل) بتتشال، ونخلي أحدث تنبيه لكل كارت
  function pruneDeadlineNotices() {
    var byId = {};
    (S.items || []).forEach(function (it) { if (it && it.id) byId[it.id] = it; });
    var now = Date.now();
    S.notifs = (S.notifs || []).filter(function (n) {
      if (!n) return false;
      var kind = String(n.kind || '');
      if (kind !== 'deadline' && kind !== 'volt') return true;
      var it = byId[n.cardId];
      if (!it) return false;                      // الكارت مش موجود خلاص
      var dl = deadlineOf(it);
      if (dl == null) return false;
      var left = dl - now;
      var saysLate = /فات|متأخر|عدّى/.test(String(n.body || '') + ' ' + String(n.title || ''));
      if (saysLate && left > 0) return false;     // بيقول فات والميعاد لسه جاي
      if (!saysLate && (left <= 0 || left > 3600000)) return false;
      return true;
    });
    var seen = {};
    S.notifs = S.notifs.filter(function (n) {
      if (!n) return false;
      var kind = String(n.kind || '');
      if ((kind !== 'deadline' && kind !== 'volt') || !n.cardId) return true;
      var k = String(n.cardId);
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    });
    if (S.notifs.length > 30) S.notifs = S.notifs.slice(0, 30);
  }

  function notifyUser(title, body, kind, key, withToast) {
    pushNotice(title, body, kind, key);
    notifyNow(title, body, key);
    if (withToast !== false) toast(String(title || '') + (body ? ' · ' + body : ''));
  }

  // «الجمعة والسبت 18 و19 ديسمبر» — الأسبوع بيبدأ السبت في التقويم بتاعه
  function shiftPairText(wk) {
    var d = shiftDays(wk);
    if (!d || !d[0] || !d[1]) return '';
    var a = fmtDayShort(d[0]), b = fmtDayShort(d[1]);
    var ma = a.split(' ').slice(1).join(' '), mb = b.split(' ').slice(1).join(' ');
    return (ma && ma === mb) ? (a.split(' ')[0] + ' و' + b.split(' ')[0] + ' ' + ma) : (a + ' و' + b);
  }

  function pinnedShiftNotice() {
    var thisWk = weekStart(todayISO());
    var nextWk = isoAddDays(thisWk, 7);
    var cur = (S.shifts && S.shifts[thisWk]) ? shiftPairText(thisWk) : '';
    var nxt = (S.shifts && S.shifts[nextWk]) ? shiftPairText(nextWk) : '';
    if (!cur && !nxt) return null;
    var html = cur
      ? 'خلي بالك يا معلم، عندك شفت الجمعة والسبت <span class="nw">' + esc(cur) + '</span> — اعمل حسابك تصحى بدري وما تسهرش.'
      : 'الأسبوع ده مفيش شفت مسجل.';
    var body = cur ? ('عندك شفت الجمعة والسبت ' + cur + ' — اصحى بدري وما تسهرش.') : 'الأسبوع ده مفيش شفت مسجل.';
    html += '<div class="nc-next' + (nxt ? '' : ' rest') + '">' +
      '<span class="nc-next-k">الأسبوع الجاي</span>' +
      (nxt
        ? '<span class="nc-next-v">شفت الجمعة والسبت <span class="nw">' + esc(nxt) + '</span></span>'
        : '<span class="nc-next-v">راحة <span class="nc-rest">\u{1F604}</span></span>') +
    '</div>';
    body += ' الأسبوع الجاي: ' + (nxt ? ('شفت الجمعة والسبت ' + nxt) : 'راحة');
    return { title: 'شفت الأسبوع', body: body, html: html };
  }

  function noticeCenterHtml() {
    // مستطيل «التنبيهات» اتشال خلاص (طلب المستخدم) — سطر الأسبوع الجاي بقى جوه بانر الشفت الكحلي
    return '';
    /* eslint-disable no-unreachable */
    var pin = pinnedShiftNotice();
    var list = [];
    var n = 0;
    if (!pin) return '';
    var h = '<section class="nc" id="nc-host">' +
      '<div class="nc-h"><span class="nc-t">التنبيهات</span>' +
        (n ? '<span class="nc-n">' + arDigits(n) + '</span>' : '<span class="nc-n zero">تمام</span>') +
      '</div><div class="nc-list">';
    if (pin) {
      h += '<div class="nc-i pin">' +
        '<div class="nc-i-t"><span class="nc-pin">مثبّت الأسبوع</span>' + esc(pin.title) + '</div>' +
        '<div class="nc-i-b">' + (pin.html || esc(pin.body)) + '</div>' +
      '</div>';
    }
    list.forEach(function (x) {
      h += '<div class="nc-i k-' + esc(x.kind || 'info') + '">' +
        '<div class="nc-i-t"><span class="nc-i-at">' + esc(fmtClock(x.at)) + '</span>' + esc(x.title || '') + '</div>' +
        (x.body ? '<div class="nc-i-b">' + esc(x.body) + '</div>' : '') +
        '<button class="nc-ack" data-act="nc-ack" data-id="' + esc(x.id) + '" type="button">تمام</button>' +
      '</div>';
    });
    return h + '</div></section>';
  }

  function refreshNoticeCenter() {
    var n = (S.notifs || []).length;
    var badge = document.getElementById('nc-bell-n');
    if (badge) {
      badge.textContent = n ? arDigits(n) : '';
      badge.style.display = n ? '' : 'none';
    }
    var host = document.getElementById('nc-host');
    var html = noticeCenterHtml();
    if (host && html) {
      var tmp = document.createElement('div');
      tmp.innerHTML = html;
      host.parentNode.replaceChild(tmp.firstChild, host);
      return;
    }
    if (!host && html) {
      var m = document.querySelector('main');
      if (!m) return;
      var d2 = document.createElement('div');
      d2.innerHTML = html;
      m.insertBefore(d2.firstChild, m.firstChild);
    }
  }

  function countBy(list, key) {
    var m = {};
    list.forEach(function (x) {
      var k = x[key] || '';
      if (!k) return;
      m[k] = (m[k] || 0) + 1;
    });
    return m;
  }

  function needBackup() {
    if (DEMO || S.bkSnooze) return false;
    if (!S.items || !S.items.length) return false;
    if (!S.lastBackup) return true;
    return (Date.now() - Number(S.lastBackup)) > BK_DAYS * 86400000;
  }

  function doBackup() {
    var items = (S.items || []).slice();
    if (!items.length) { toast('مفيش شركات تتنزّل لسه'); return; }
    var payload = {
      app: 'knet-work',
      kind: 'knet-backup',
      v: 1,
      exportedAt: new Date().toISOString(),
      exportedAtKuwait: fmtDT(Date.now()),
      build: BUILD,
      total: items.length,
      counts: { byKind: countBy(items, 'kind'), byState: countBy(items, 'state') },
      settings: { areas: S.areas || {}, shifts: S.shifts || {}, rot: S.rot || null },
      sessions: S.sessions || [],
      items: items
    };
    var name = 'knet-backup-' + todayISO() + '.json';
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 1500);
    S.lastBackup = Date.now();
    S.bkSnooze = false;
    storeSave().catch(function () {});
    toast('نزلت نسخة فيها ' + coCount(items.length));
  }

  // نسخة احتياطية تلقائية مرة كل يوم، من غير ما يفتكر
  var AUTOBK_KEY = 'installs.autobk.v1';

  function backupPayloadNow() {
    var items = (S.items || []).slice();
    return {
      app: 'knet-work',
      kind: 'knet-backup',
      v: 1,
      exportedAt: new Date().toISOString(),
      exportedAtKuwait: fmtDT(Date.now()),
      build: BUILD,
      total: items.length,
      counts: { byKind: countBy(items, 'kind'), byState: countBy(items, 'state') },
      settings: { areas: S.areas || {}, shifts: S.shifts || {}, rot: S.rot || null },
      sessions: S.sessions || [],
      items: items
    };
  }

  // نسخ يومية بتتحفظ على الجهاز نفسه: واحدة كل يوم، آخر ٧ أيام، وبتتحدّث لو عدّى عليها ٤ ساعات
  var AUTOBK_KEEP = 7;
  var AUTOBK_REFRESH_MS = 4 * 3600000;
  var AUTOBK_STALE_MS = 48 * 3600000;

  function autobkNorm(rec) {
    if (!rec) return [];
    if (Array.isArray(rec.list)) return rec.list.filter(function (x) { return x && x.json && x.date; });
    if (rec.json && rec.date) return [{ date: rec.date, at: Number(rec.at) || 0, json: rec.json, size: rec.size || 0, stamp: rec.stamp || '' }];
    return [];
  }

  function autobkStamp() {
    var n = 0, mx = 0;
    (S.items || []).forEach(function (x) {
      n++;
      var t = Number(x.updatedAt) || Number(x.createdAt) || 0;
      if (t > mx) mx = t;
    });
    return n + '|' + mx;
  }

  function checkAutoBackup() {
    if (DEMO) return;
    if (!S.items || !S.items.length) return;
    var iso = todayISO();
    idbGet('autobk').then(function (rec) {
      var list = autobkNorm(rec);
      var todayRec = list.filter(function (x) { return x.date === iso; })[0] || null;
      var now = Date.now();
      var stamp = autobkStamp();
      var need = !todayRec || (now - Number(todayRec.at || 0) > AUTOBK_REFRESH_MS);
      if (need && todayRec && String(todayRec.stamp || '') === stamp) need = false;
      if (need) {
        var json = JSON.stringify(backupPayloadNow());
        var entry = { date: iso, at: now, json: json, size: json.length, stamp: stamp };
        list = list.filter(function (x) { return x.date !== iso; }).concat([entry]);
        list.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
        if (list.length > AUTOBK_KEEP) list = list.slice(list.length - AUTOBK_KEEP);
        S.autobk = { date: iso, at: now, size: json.length };
        S.autobkJson = json; S.autobkDate = iso;
        try { localStorage.setItem(AUTOBK_KEY, iso); } catch (e) {}
        idbSet('autobk', { list: list }).then(function () { render(); }).catch(function () {});
      } else if (todayRec) {
        S.autobk = { date: todayRec.date, at: Number(todayRec.at) || 0, size: todayRec.size || 0 };
        S.autobkJson = todayRec.json; S.autobkDate = todayRec.date;
      }
      S.autobkList = list.map(function (x) { return { date: x.date, at: Number(x.at) || 0, size: x.size || 0 }; });
      render();
    }).catch(function () {});
  }

  // آخر نسخة تلقائية: لو عدّى عليها ٤٨ ساعة بنحذّره
  function autobkLastAt() {
    var list = S.autobkList || [];
    var mx = 0;
    list.forEach(function (x) { if (Number(x.at) > mx) mx = Number(x.at); });
    if (!mx && S.autobk && S.autobk.at) mx = Number(S.autobk.at);
    return mx;
  }

  function autobkExportNewest() {
    idbGet('autobk').then(function (rec) {
      var list = autobkNorm(rec);
      if (!list.length) { toast('مفيش نسخة محفوظة لسه'); return; }
      var last = list[list.length - 1];
      if (downloadBackupJson(last.json, 'knet-backup-' + last.date + '.json')) {
        toast('نزلت نسخة ' + fmtDayShort(last.date) + ' على الجهاز');
      } else { toast('مش عارف أنزّل النسخة'); }
    }).catch(function () { toast('مش عارف أقرا النسخة'); });
  }

  // ---------- تنبيه ١٠ بالليل: كام كارت لسه مفتوح النهاردة ----------
  var REM22_KEY = 'installs.rem22.state';

  function rem22State() {
    try {
      var raw = localStorage.getItem(REM22_KEY) || '';
      var o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { return {}; }
  }

  function rem22Save(o) {
    try { localStorage.setItem(REM22_KEY, JSON.stringify(o || {})); } catch (e) {}
    S.rem22 = o || null;
  }

  function rem22Open() {
    var iso = todayISO();
    S.sheet = { mode: 'daysum', k: 'total', day: iso, sec: 'left' };
    renderSheet();
  }

  function checkRem22() {
    if (DEMO) return;
    var now = Date.now();
    var iso = isoDateKwt(now);
    var at22 = parseKwt(iso, '22:00');
    if (!at22 || now < at22) return;
    if (!S.items || !S.items.length) return;
    var st = rem22State();
    var dsp = daySummaryParts(iso);
    var n = dsp.left || 0;
    if (st.date === iso) {
      if (Number(st.n) !== n) { st.n = n; rem22Save(st); render(); }
      else S.rem22 = st;
      return;
    }
    var body = n ? (n === 1 ? 'فاضل كارت واحد لسه مفتوح النهاردة' : ('فاضل ' + n + ' كروت لسه مفتوحة النهاردة'))
                 : 'مفيش حاجة مفتوحة — يومك خلص';
    var ok = false;
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && notifPref()) {
      ok = fireNotify('آخر اليوم', body, 'rem22:' + iso);
    }
    st = { date: iso, n: n, at: now, sent: !!ok };
    rem22Save(st);
    render();
  }

  function rem22Bar() {
    if (DEMO) return '';
    var iso = todayISO();
    var st = S.rem22 || rem22State();
    if (!st || st.date !== iso) return '';
    if (st.dismissed) return '';
    var n = Number(st.n) || 0;
    var perm = (typeof Notification !== 'undefined') ? Notification.permission : 'unsupported';
    var h = '<section class="rem22">' +
      '<div class="rem22-h"><span class="rem22-t">آخر اليوم</span><button class="rem22-x" data-act="rem22-x" type="button" aria-label="إغلاق">\u2715</button></div>' +
      '<div class="rem22-n">' + esc(String(n)) + '<span>كارت لسه مفتوح النهاردة</span></div>';
    if (perm === 'default') {
      h += '<div class="rem22-s">شغّل التنبيهات عشان يجيلك كل يوم 10 بالليل من غير ما تفتح التطبيق.</div>' +
        '<div class="rem22-b"><button class="rep-btn primary" data-act="rem22-perm" type="button">شغّل التنبيهات</button>' +
        '<button class="rep-btn" data-act="rem22-open" type="button">افتح المتبقي</button></div>';
    } else if (perm === 'denied') {
      h += '<div class="rem22-s">التنبيهات مقفولة من إعدادات المتصفح — هنبعتلك التنبيه هنا في التطبيق.</div>' +
        '<div class="rem22-b"><button class="rep-btn primary" data-act="rem22-open" type="button">افتح المتبقي</button></div>';
    } else {
      h += '<div class="rem22-s">' + (n ? 'دوس تشوف الكروت اللي لسه مفتوحة.' : 'كل حاجة خلصت النهاردة.') + '</div>' +
        '<div class="rem22-b"><button class="rep-btn primary" data-act="rem22-open" type="button">افتح المتبقي</button></div>';
    }
    return h + '</section>';
  }

  function autobkBar() {
    if (DEMO) return '';
    if (!S.items || !S.items.length) return '';
    var list = S.autobkList || [];
    var lastAt = autobkLastAt();
    var stale = lastAt && (Date.now() - lastAt) > AUTOBK_STALE_MS;
    if (!list.length && !stale) return '';
    var when = lastAt ? fmtDT(lastAt) : '';
    var h = '<section class="abk' + (stale ? ' stale' : '') + '">';
    if (stale) {
      h += '<div class="abk-t">النسخة التلقائية قديمة</div>' +
        '<div class="abk-s">آخر نسخة اتحفظت لوحدها كانت ' + esc(when) + ' — عدّى عليها أكتر من 48 ساعة.</div>' +
        '<div class="abk-b"><button class="rep-btn primary" data-act="bk-auto-now" type="button">احفظ نسخة دلوقتي</button>' +
        '<button class="rep-btn" data-act="bk-dl" type="button">نزّل آخر نسخة</button></div>';
    } else {
      h += '<div class="abk-t">نسخ تلقائية على الجهاز: ' + esc(String(list.length)) + ' أيام</div>' +
        '<div class="abk-s">آخر نسخة: ' + esc(when) + ' · بتتحفظ لوحدها كل يوم من غير ما تعمل حاجة.</div>' +
        '<div class="abk-b"><button class="rep-btn" data-act="bk-dl" type="button">نزّل آخر نسخة</button>' +
        '<button class="rep-btn" data-act="bk-enc" type="button">نسخة بكلمة سر</button></div>';
    }
    return h + '</section>';
  }

  // تنزيل ملف النسخة (بيشتغل دايمًا — مش معتمد على share)
  function downloadBackupJson(json, name) {
    try {
      var url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
      return true;
    } catch (e) { return false; }
  }

  function sendAutoBackup() {
    // النسخة بتتقري وقت العرض ومتخزنة في S — عشان share يتبعت جوه نفس ضغطة الزرار
    var json = S.autobkJson || '';
    var name = 'knet-backup-' + (S.autobkDate || todayISO()) + '.json';
    if (!json) {
      toast('بجهّز النسخة…');
      idbGet('autobk').then(function (rec) {
        S.autobkJson = (rec && rec.json) || '';
        S.autobkDate = (rec && rec.date) || todayISO();
        if (!S.autobkJson) { toast('مفيش نسخة محفوظة لسه — اعمل «نسخة احتياطية»'); return; }
        render();
        toast('النسخة جاهزة — دوس «ابعت النسخة» تاني');
      }).catch(function () { toast('مش عارف أقرا النسخة المحفوظة'); });
      return;
    }
    var file = null;
    try { file = new File([json], name, { type: 'application/json' }); } catch (e) { file = null; }
    var fallback = function () {
      if (downloadBackupJson(json, name)) {
        markBkSent();
        toast('النسخة اتنزلت على الجهاز — ابعتها من الملفات أو الإيميل');
      } else {
        toast('مش عارف أنزّل النسخة — جرّب زرار «نسخة احتياطية»');
      }
    };
    if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        navigator.share({ files: [file], title: 'نسخة KNET', text: 'نسخة احتياطية للبيانات (من غير الصور) ' + name })
          .then(function () { markBkSent(); })
          .catch(function () { fallback(); });
        return;
      } catch (e) { /* بنكمل للتنزيل */ }
    }
    fallback();
  }

  function markBkSent() {
    try { localStorage.setItem('installs.autobk.sent', todayISO()); } catch (e) {}
    S.bkSent = todayISO();
    render();
  }

  function autoBackupBanner() {
    if (DEMO) return '';
    if (!S.autobk || S.autobk.date !== todayISO()) return '';
    var sent = S.bkSent || '';
    if (!sent) { try { sent = localStorage.getItem('installs.autobk.sent') || ''; } catch (e) {} }
    if (sent === todayISO()) return '';
    return '<section class="bkinfo">' +
      '<div class="bkinfo-t">نسخة اليوم جاهزة على الجهاز</div>' +
      '<div class="bkinfo-s">اتحفظت لوحدها من غير ما تعمل حاجة. ابعتها لنفسك على واتساب أو الإيميل عشان تبقى في مكان تاني. ' +
        '<b>النسخة دي للبيانات بس — صور الإثبات مابتدخلش فيها وبتتحفظ لوحدها على الموبايل.</b></div>' +
      '<div class="bkinfo-b">' +
        '<button class="rep-btn primary" data-act="bk-send" type="button">ابعت النسخة</button>' +
        '<button class="rep-btn" data-act="bk-later" type="button">بعدين</button>' +
      '</div>' +
    '</section>';
  }

  function parseBackup(obj) {
    if (!obj) return null;
    var items = null, areas = {}, shifts = {}, sessions = [], rotCfgFromFile = null;
    if (Array.isArray(obj)) {
      items = obj;
    } else if (Array.isArray(obj.items)) {
      items = obj.items;
      var st = obj.settings || {};
      areas = (obj.areas && typeof obj.areas === 'object') ? obj.areas : (st.areas || {});
      rotCfgFromFile = st.rot || null;
      shifts = (obj.shifts && typeof obj.shifts === 'object') ? obj.shifts : (st.shifts || {});
      sessions = Array.isArray(obj.sessions) ? obj.sessions : [];
    }
    if (!items) return null;
    items = items.filter(function (x) { return x && typeof x === 'object'; });
    return {
      items: items,
      areas: normAreasMap(areas),
      shifts: shifts || {},
      rot: normRot(rotCfgFromFile),
      sessions: sessions,
      when: obj.exportedAtKuwait || obj.exportedAt || ''
    };
  }

  function applyRestore(mode) {
    var r = S.restore;
    if (!r) return;
    var prevItems = S.items, prevA = S.areas, prevS = S.shifts, prevSess = S.sessions;
    var msg = '';
    if (mode === 'replace') {
      S.items = r.items.map(replacementSafe);
      S.areas = r.areas || {};
      S.shifts = r.shifts || {};
      if (r.rot) S.rot = r.rot;
      S.sessions = (r.sessions || []).slice();
      msg = 'رجعت النسخة — ' + coCount(S.items.length);
    } else {
      var map = {};
      S.items.forEach(function (x) { if (x && x.id) map[x.id] = x; });
      r.items.forEach(function (x) {
        if (!x || !x.id) return;
        var e = map[x.id];
        if (!e) { map[x.id] = x; return; }
        var a = Number(e.updatedAt || e.createdAt || 0);
        var b = Number(x.updatedAt || x.createdAt || 0);
        if (b > a) map[x.id] = x;
      });
      S.items = Object.keys(map).map(function (k) { return map[k]; });
      S.areas = Object.assign({}, r.areas || {}, S.areas || {});
      S.shifts = Object.assign({}, r.shifts || {}, S.shifts || {});
      var have = {};
      (S.sessions || []).forEach(function (x) { if (x && x.id) have[x.id] = 1; });
      S.sessions = (S.sessions || []).concat((r.sessions || []).filter(function (x) { return x && !have[x.id]; }));
      msg = 'اتدمجت — عندك ' + coCount(S.items.length);
    }
    S.restore = null;
    S.mergeUndo = null;   // a restore replaces the day, so an old merge snapshot no longer fits
    migrateStates();      // same normalisation the app does on load (frozen completion times etc.)
    render();
    storeSave().then(function () { toast(msg); }).catch(function () {
      S.items = prevItems; S.areas = prevA; S.shifts = prevS; S.sessions = prevSess;
      S.notice = 'مش عارف أحفظ النسخة على الجهاز.';
      render();
    });
  }

  // ملخص اليوم: كل كارت بيتعد مرة واحدة — نوعه، أو كنسل، أو تحويل
  // أصل الكارت: النوع واليوم اللي دخل بيهم أول مرة
  function originOf(it) {
    var t = String(it && it.originType || '').trim() || kindOf(it);
    var d = String(it && it.originDate || '').slice(0, 10) || String(it && it.date || '');
    return { t: t, d: d };
  }

  // بنود ملخص اليوم لكارت واحد: أصله في يومه، والشغل اللي بيخص يوم تاني في يومه الحالي
  // (كارت اترحّل من أمس لبكرة = شغل النهاردة، وكارت اتحوّل النهاردة = شغل النهاردة)
  function summaryEntries(it) {
    var o = originOf(it);
    var cur = { k: kindOf(it), d: String(it.date || '').slice(0, 10) };
    // نفس اليوم: النوع الحالي بس — الكارت مايتعدش مرتين في نفس اليوم
    // (كارت اتسجل تركيب واتحول فولت النهاردة = فولت النهاردة، مش الاتنين)
    if (cur.d === String(o.d || '')) return [{ k: cur.k, d: cur.d }];
    var out = [{ k: o.t, d: o.d }];
    if (cur.k !== o.t) out.push(cur);
    return out;
  }

  // مفتاح الكارت الواحد: رقم الفولت/المرجع. نفس الكارت المكرر يتعد مرة واحدة بس
  function cardRefKey(it) {
    if (!it) return '';
    var r = String(it.faultNo || it.ref || '').trim().toLowerCase();
    return r ? 'r:' + r : ('#' + it.id);
  }

  // كروت البلوك الواحد في اليوم — كل الكروت اللي من النوع ده ومسجلة في اليوم،
  // مقسومة: تم إنجاز / متبقي / اتكنسل / اتحول (نفس مصدر التابات وملخص اليوم)
  function daySumLists(k, day) {
    var d0 = String(day || '');
    var done = [], left = [], canc = [], trans = [], all = [];
    (S.items || []).forEach(function (it) {
      if (!it) return;
      var st = it.state || '';
      if (k === 'cancel') { if (cancelDayOf(it) === d0) canc.push(it); return; }
      if (k === 'transfer') { if (transferDayOf(it) === d0) trans.push(it); return; }
      if (k === 'defer') {
        if ((it.deferFrom && String(it.deferFrom) === d0) || (it.deferTo && it.deferredAt && isoDateKwt(Number(it.deferredAt)) === d0)) done.push(it);
        return;
      }
      var isKind = (k === 'total') ? true : (kindOf(it) === k);
      if (!isKind) return;
      if (String(it.date || '') !== d0) return;
      all.push(it);
      if (it.transfer) { trans.push(it); return; }
      if (st === 'cancel') { canc.push(it); return; }
      if (st === 'done' || doneAtOf(it)) { done.push(it); return; }
      left.push(it);
    });
    // ليستة «الكل» بتتبني من الدلاء نفسها: كل كارت في دلو واحد بالظبط، ومجموع الدلاء = الكل
    all = done.concat(left, canc, trans);
    return { done: done, left: left, cancel: canc, transfer: trans, all: all };
  }

  // مصدر واحد لكل رقم في ملخص اليوم: كل كارت مسجل في اليوم ده بيتحسب مرة واحدة،
  // و«تم إنجاز + متبقي + اتكنسل + اتحول = رقم البلوك» بالحرف.
  function daySummaryParts(iso) {
    var d0 = String(iso || '');
    var coAll = {}, devAll = {};
    var L = { new: [], volt: [], approve: [], remove: [], cancel: [], transfer: [], defer: [], open: [], total: [] };
    var newDev = 0, devTotal = 0;
    var parts = KINDS.map(function (k) {
      var sl = daySumLists(k.key, d0);
      // الدلاء الأربعة بتتقسم على نفس الكروت، فمجموعهم = رقم البلوك دايمًا
      var allN = sl.done.length + sl.left.length + sl.cancel.length + sl.transfer.length;
      var devSet = {}, coSet = {};
      sl.done.concat(sl.left).forEach(function (it) {
        var ck = companyKey(it.merchant) || ('#' + it.id);
        coSet[ck] = 1; coAll[ck] = 1;
        var tl = termList(it);
        var oldT = oldTermOf(it);
        if (oldT) tl = tl.concat([oldT]);
        tl.forEach(function (t2) { var nt = normTerm(t2); if (nt) { devSet[nt] = 1; devAll[nt] = 1; } });
      });
      L.total = L.total.concat(sl.done);
      L.open = L.open.concat(sl.left);
      L.cancel = L.cancel.concat(sl.cancel);
      L.transfer = L.transfer.concat(sl.transfer);
      var dv = Object.keys(devSet).length;
      devTotal += dv;
      if (k.key === 'new') newDev = dv;
      return {
        key: k.key, label: k.short || k.label,
        n: allN, allN: allN,
        doneN: sl.done.length, leftN: sl.left.length,
        cancelN: sl.cancel.length, transferN: sl.transfer.length,
        devs: dv, cos: Object.keys(coSet).length
      };
    });
    // الترحيل حدث (الكارت اترحّل في اليوم ده) — مش دلو من دلاء النوع
    (S.items || []).forEach(function (it) {
      if (!it) return;
      if (it.deferTo && it.deferFrom && String(it.deferFrom) === d0) L.defer.push(it);
      else if (it.deferTo && it.deferredAt && isoDateKwt(Number(it.deferredAt)) === d0) L.defer.push(it);
    });
    var sumOf = function (f) { return parts.reduce(function (a, p2) { return a + (Number(f(p2)) || 0); }, 0); };
    var cancN = sumOf(function (p2) { return p2.cancelN; });
    var transN = sumOf(function (p2) { return p2.transferN; });
    parts.push({ key: 'cancel', label: 'كنسل', n: cancN, status: true });
    parts.push({ key: 'transfer', label: 'تحويل', n: transN, status: true });
    parts.push({ key: 'defer', label: 'ترحيل', n: L.defer.length, status: true });
    L.total.sort(function (a, b) { return (achAtOf(b) || 0) - (achAtOf(a) || 0); });
    var total = sumOf(function (p2) { return p2.allN; });
    var doneN = sumOf(function (p2) { return p2.doneN; });
    var leftN = sumOf(function (p2) { return p2.leftN; });
    return {
      parts: parts, total: total, typesTotal: total,
      // الإجمالي = كل اللي اتسجل النهاردة: الأنواع + التحويل + الكنسل + الترحيل
      grand: total,
      done: doneN, left: leftN, cancelN: cancN, transferN: transN,
      newDev: newDev, devTotal: devTotal,
      coTotal: Object.keys(coAll).length, coAll: Object.keys(coAll).length,
      open: leftN, lists: L, cos: Object.keys(coAll).length,
      cancel: cancN, transfer: transN, defer: L.defer.length
    };
  }

  // شريط سريع: خلصت كام من كام، وكام لسه، وكام مرحّل — لليوم اللي على الشاشة
  function viewTodayLeft() {
    var iso = selDay();
    var dsp = daySummaryParts(iso);
    // نفس أساس الملخص: «خلصت» = دلو تم إنجاز، «لسه» = دلو متبقي (نفس أرقام البلوكات)
    var done = dsp.done || 0;
    var left = dsp.left || 0;
    var isToday = iso === todayISO();
    // نفس أرقام الشريط بقت زراير بتفتح ليستة الكروت اللي ورا كل رقم
    var chip = function (cls, n, lbl, k) {
      var body = '<b>' + n + '</b>' + lbl;
      if (!n) return '<span class="tl-i ' + cls + '">' + body + '</span>';
      return '<button class="tl-i b-num ' + cls + '" type="button" data-act="nums" data-k="' + k + '" data-day="' + esc(iso) + '">' + body + '</button>';
    };
    return '<section class="todayleft">' +
      '<div class="tl-h">' + esc(isToday ? 'المتبقي النهاردة' : 'المتبقي يوم ' + fmtDayShort(iso)) + '</div>' +
      '<div class="tl-row">' +
        chip('tl-done', done, 'خلصت', 'total') +
        chip('tl-left' + (left ? ' hot' : ''), left, 'لسه', 'open') +
        chip('tl-def', dsp.defer || 0, 'مرحّل', 'defer') +
      '</div>' +
    '</section>';
  }

  function viewDayTotal() {
    var iso = selDay();
    var dsp = daySummaryParts(iso);
    var parts = dsp.parts;
    var typeParts = parts.filter(function (p) { return !p.status; });
    // الإجمالي = كل اللي اتسجل النهاردة: الأنواع + التحويل + الكنسل + الترحيل
    var grandN = dsp.grand || 0;
    var comp = parts.filter(function (p) { return p.n && !p.status; }).map(function (p) {
      return arDigits(p.n) + ' ' + (p.key === 'new' ? 'تراكيب' : p.label);
    }).join(' \u00b7 ');
    var leftLines = typeParts.filter(function (p) { return p.leftN; }).map(function (p) {
      return '<button class="dleft-i" data-act="daysum" data-k="' + p.key + '" data-day="' + esc(iso) + '" data-sec="left" type="button">' +
        '<b>' + arDigits(p.leftN) + '</b>' +
        '<span class="dleft-l">' + esc(p.label) + (p.leftN === 1 ? ' مخلصش' : ' مخلصوش') + '</span>' +
        '<span class="dleft-a">\u2039</span>' +
      '</button>';
    }).join('');
    return '<section class="daytot">' +
      '<div class="daytot-h">' +
        '<span class="daytot-t">' + esc('ملخص يوم ' + fmtDayLong(iso)) + '</span>' +
        '<span class="daytot-d">' + esc(fmtDayShort(iso)) + ' \u00b7 شغل اليوم كله</span>' +
      '<button class="daytot-share" data-act="share-day" type="button">مشاركة التقرير</button>' +
        '</div>' +
      '<div class="daytot-row">' +
        parts.map(function (p) {
          var pDev = (p.key === 'new') ? (p.devs || 0) : 0;
          var sub = (p.key === 'new' && pDev) ? '<span class="dt-sub">' + esc(devWord(pDev)) + '</span>' : '';
          var line = '';
          if (p.status) {
            var stLbl = p.key === 'cancel' ? 'اتكنسل' : (p.key === 'defer' ? 'اترحّل' : 'اتحوّل');
            var zeroLbl = p.key === 'cancel' ? 'مفيش كنسل' : (p.key === 'defer' ? 'مفيش ترحيل' : 'مفيش تحويل');
            line = p.n ? (stLbl + ' ' + arDigits(p.n)) : zeroLbl;
          } else {
            line = 'تم إنجاز ' + arDigits(p.doneN || 0) + ' \u00b7 متبقي ' + arDigits(p.leftN || 0) +
              ' \u00b7 اتكنسل ' + arDigits(p.cancelN || 0) + ' \u00b7 اتحول ' + arDigits(p.transferN || 0);

          }
          return '<button class="dt-i dt-' + p.key + (p.n ? '' : ' zero') + (sub ? ' dt-stack' : '') + '" type="button" data-act="daysum" data-k="' + p.key + '" data-day="' + esc(iso) + '">' +
            '<span class="dt-l"><b>' + arDigits(p.n || 0) + '</b>' + esc(p.label) + '</span>' + sub +
            '<span class="dt-sub2">' + esc(line) + '</span>' +
            (!p.status && p.leftN ? '<span class="dt-sub2 dt-roll">اترحل لبكرة ' + arDigits(p.leftN) + '</span>' : '') + '</button>';
        }).join('') +
      '</div>' +
      '<button class="dgtot" data-act="daysum" data-k="total" data-day="' + esc(iso) + '" type="button">' +
        '<span class="dgtot-top"><span class="dgtot-l">الإجمالي</span><span class="dgtot-n">' + arDigits(grandN) + '</span></span>' +
        '<span class="dgtot-s">' + esc(comp || 'مفيش حاجة متسجلة') + '</span>' +
        '<span class="dgtot-x">كل كارت اتسجل النهاردة — بيتحسب مرة واحدة بس، مهما كان اتحوّل أو اتكنسل أو اترحّل</span>' +
      '</button>' +
      '<div class="dleft">' +
        '<div class="dleft-h"><span class="dleft-t">متبقي</span><span class="dleft-n">' + arDigits(dsp.left || 0) + '</span></div>' +
        (leftLines || '<div class="dleft-empty">مفيش حاجة متبقية النهاردة</div>') +
      '</div>' +
      '<div class="daytot-x">رقم كل بلوك = كل الكروت المسجلة في اليوم ده. وكل كارت بيتحسب مرة واحدة جوه نوعه: تم إنجاز + متبقي + اتكنسل + اتحول = رقم البلوك. دوس على أي بلوك تشوف كروته.</div>' +
      (workMs(iso) > 0 ? '<div class="daytot-w"><span class="dtw-ic">\u23F0</span>ساعات العمل: <b>' + esc(hoursWorkText(workMs(iso))) + '</b></div>' : '') +
    '</section>';
  }

  // وقت الشغل: زرارين بس — بدأنا الشغل / خلصنا الشغل. الساعات الفعلية = الفرق بينهم
  function sessStartOf(x) {
    return Number(x && x.start) || Number(x && x.arrive) || Number(x && x.leave) || 0;
  }

  function durText(ms) {
    var m = Math.round((Number(ms) || 0) / 60000);
    if (m < 1) return '0 دقيقة';
    var h = Math.floor(m / 60), mm = m % 60;
    if (!h) return mm + ' دقيقة';
    return h + ' ساعة' + (mm ? ' ' + mm + ' دقيقة' : '');
  }

  function viewWorkCard() {
    var iso = selDay();
    var run = runningSession();
    var t = dayTimeStats(iso);
    var last = null, newest = null;
    (S.sessions || []).forEach(function (x) {
      if (!x || !sessAnchor(x)) return;
      if (!newest || sessStartOf(x) > sessStartOf(newest)) newest = x;
      if (isoDateKwt(sessAnchor(x)) !== iso) return;
      if (!last || sessStartOf(x) > sessStartOf(last)) last = x;
    });
    // شغل عدّى نص الليل: لو مفيش فترة النهاردة، بنعرض آخر فترة اتقفلت في آخر 12 ساعة
    if (!last && !run && newest && Number(newest.end) && (Date.now() - Number(newest.end)) < 12 * 3600 * 1000) last = newest;

    var st = run ? sessStartOf(run) : (last ? sessStartOf(last) : 0);
    var en = run ? 0 : (last ? Number(last.end) || 0 : 0);

    var state;
    if (run) {
      state = '<span class="work-state"><span class="work-dot"></span>شغال من ' + esc(fmtClock(st)) +
        ' · <span data-sess>' + esc(durText(Date.now() - st)) + '</span></span>';
    } else if (last && en) {
      state = '<span class="work-state off">الحمد لله خلصنا ' + esc(fmtClock(en)) + '</span>';
    } else {
      state = '<span class="work-state off">الشغل واقف</span>';
    }

    var line = '';
    if (run) {
      line = 'من ' + esc(fmtClock(st)) + ' لحد دلوقتي · ' + esc(durText(Date.now() - st));
    } else if (last && en && st) {
      line = 'من ' + esc(fmtClock(st)) + ' لـ ' + esc(fmtClock(en)) + ' · ' + esc(durText(en - st));
    }
    if (t.n > 1) {
      line += (line ? ' · ' : '') + 'إجمالي اليوم ' + esc(durText(t.work));
    }

    var btns = run
      ? '<button class="work-btn stop" data-act="work-done" type="button">الحمد لله خلصنا الشغل</button>'
      : '<button class="work-btn" data-act="work-go" type="button">بدأنا الشغل، توكلنا على الله</button>';

    var h = '<section class="workcard' + (run ? ' on' : '') + '">' +
      '<div class="work-top">' +
        '<span class="work-t">وقت الشغل</span>' +
        '<button class="work-edit" data-act="work-edit" type="button">' + (S.wedit ? 'إغلاق' : 'تعديل') + '</button>' +
        state +
      '</div>' +
      (line ? '<div class="work-line" dir="auto">' + line + '</div>' : '') +
      btns +
      (S.wedit ? viewWorkEdit() : '') +
    '</section>';
    return h;
  }

  // الكروت اللي خلصت النهاردة (منجز أو NBA) — سطر لكل شركة، خط صغير
  function doneForSection(sec) {
    if (!sec || sec.bank) return [];
    var iso = selDay();
    var seen = {}, out = [];
    (S.items || []).forEach(function (it) {
      if (!it) return;
      if (!doneOnDay(it, iso)) return;   // نفس أساس الملخص والإنجازات: يوم الإخلاص
      // قسم تحويل بيعرض التحويلات اللي خلصت تحته، وباقي الأقسام مش بتعرض المحوّل
      if (sec.transfer) { if (!it.transfer) return; }
      else { if (it.transfer) return; if (kindOf(it) !== sec.kind) return; }
      if ((it.state || '') === 'cancel') return;
      var st = it.state || '';
      var finished = st === 'done' || isNba(it) || !!Number(it.convertedAt);
      if (!finished) return;
      out.push(it);
    });
    return out;
  }

  // كروت «خلصوا» في القسم: نفس أساس أرقام ملخص اليوم بالحرف (يوم الكارت + نوعه + خلص)
  // عشان رقم «خلصوا» ما يختلفش أبدًا عن «تم إنجاز» اللي في ملخص اليوم
  function doneCardsForSection(sec) {
    if (!sec || sec.bank) return [];
    if (sec.transfer) return doneForSection(sec);
    var iso = selDay();
    return daySumLists(sec.kind, iso).done.filter(function (it) {
      return it && !it.transfer && (it.state || '') !== 'cancel';
    });
  }

  function doneMiniHtml(sec) {
    var list = doneCardsForSection(sec);
    if (!list.length) return '';
    var key = 'done|' + (sec.kind || sec.key) + '|' + selDay();
    var on = S.doneOpen[key] !== false;   // الكارت المنجز ظاهر افتراضيًا
    var h = '<div class="dmini">' +
      '<button class="dmini-h" data-act="done-mini" data-key="' + esc(key) + '" type="button">' +
        '<span class="dmini-t">منجز</span>' +
        '<span class="dmini-n">' + arDigits(list.length) + '</span>' +
        '<span class="dmini-a' + (on ? ' on' : '') + '">▾</span>' +
      '</button>';
    if (on) {
      // نفس كارت القسم بالبيانات والملاحظات — بعلامة «منجز» اللي فوقه
      h += '<div class="dmini-l dmini-cards">' + renderGroupList(groupItems(list.slice().sort(sortItems)), false) + '</div>';
    }
    return h + '</div>';
  }

  function viewHome() {
    var h = '';
    HOME_SECTIONS.forEach(function (sec) {
      var items = openFor(sec);
      var groups = groupItems(items);
      var doneN = doneCardsForSection(sec).length;
      h += '<section class="kcard k-' + (sec.kind || sec.key) + '">' +
        '<div class="kcard-h">' +
          '<span class="rep-dot"></span>' +
          '<span class="kcard-t">' + esc(sec.label) + '</span>' +
          (cardCount(items)
            ? '<button class="stchip s-cnt b-num" type="button" data-act="nums" data-k="open" data-sec="' + esc(sec.kind || sec.key) + '" data-day="' + esc(selDay()) + '">' + arDigits(cardCount(items)) + ' مفتوح</button>'
            : '<span class="stchip s-cnt">' + arDigits(cardCount(items)) + ' مفتوح</span>') +
          (doneN
            ? '<button class="stchip s-done b-num" type="button" data-act="nums" data-k="done" data-sec="' + esc(sec.kind || sec.key) + '" data-day="' + esc(selDay()) + '">' + arDigits(doneN) + ' خلصوا</button>'
            : '<span class="stchip s-done zero">' + arDigits(doneN) + ' خلصوا</span>') +
          (S.selOn && items.length ? '<button class="mini-edit sel-all" data-act="sel-all" data-kind="' + esc(sec.kind || sec.key) + '" type="button">حدّد الكل</button>' : '') +
        '</div>';
      if (!items.length) {
        h += '<div class="kcard-empty">' + (doneN ? ('مفيش ' + esc(sec.label) + ' مفتوح') : ('مفيش عندك ' + esc(sec.label))) + '</div>';
      } else {
        h += renderGroupList(groups, true);
      }
      h += doneMiniHtml(sec);
      h += '</section>';
    });
    var cancelN = S.items.filter(function (it) { return it.state === 'cancel'; }).length;
    if (cancelN) {
      h += '<button class="cancel-link" data-act="cancel-list" type="button">' +
        'قائمة الكنسل (' + cancelN + ')' +
        '<svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M15.5 12 9 5.5l1.4-1.4L18.3 12l-7.9 7.9L9 18.5 15.5 12Z"/></svg>' +
      '</button>';
    }
    return h;
  }

  // وقت دخول الكارت مرحلة نيّد بنك أبروف: stageAt، أو آخر لوج اتحوّل فيه، أو آخر تعديل لو مفيش أي أثر
  function nbaAtOf(it) {
    if (!it) return 0;
    var best = Number(it.stageAt) || 0;
    logList(it).forEach(function (l) {
      if (!l || String(l.text == null ? '' : l.text).indexOf('بنك أبروف') < 0) return;
      var at = tsMs(l.at);
      if (at > best) best = at;
    });
    if (!best) best = Number(it.updatedAt) || 0;
    return best;
  }

  // أحداث الإخلاص الحقيقية: «خلص»، أو دخول نيّد بنك أبروف (خلص مؤقت).
  // التحويل والتعديل والترحيل مش إخلاص، فمابيحركوش الكارت من يومه.
  function finishAtOf(it) {
    if (!it) return 0;
    var t = doneAtOf(it);
    if (isTempDone(it)) {
      var nb = nbaAtOf(it);
      if (nb > t) t = nb;
    }
    // كارت اتحوّل ومفيش عليه وقت خلاص مسجل: يوم التحويل هو اللي معانا
    if (!t) t = Number(it.convertedAt) || 0;
    return t;
  }

  // وقت الإنجاز للترتيب والعرض
  function achAtOf(it) {
    if (!it) return 0;
    var t = finishAtOf(it);
    var cv = Number(it.convertedAt) || 0;
    if (cv > t) t = cv;
    return t;
  }

  // يوم الإخلاص: أول يوم خلص فيه الكارت، ومتخزن عليه (doneDay) عشان أي حدث بعده
  // (موافقة بنك، تحويل نوع، ترحيل، تعديل) مايشيلوش من عدّ اليوم اللي خلص فيه
  function achDayOf(it) {
    if (!it) return '';
    if (it.doneDay) return String(it.doneDay).slice(0, 10);
    var t = finishAtOf(it);
    if (t) return isoDateKwt(t);
    if (isTempDone(it)) {
      var st = Number(it.clockAt) || Number(it.createdAt) || 0;
      if (st) return isoDateKwt(st);
    }
    if ((it.state || '') === 'done') return String(it.date || '');
    return '';
  }

  // ختم يوم الإخلاص مرة واحدة على الكارت، ولو رجع مفتوح الختم يتشال عشان ياخد يومه الجديد
  function reconcileDoneDays(items) {
    var n = 0;
    (items || []).forEach(function (it) {
      if (!it) return;
      var fin = finishAtOf(it);
      if (!fin) {
        if (it.doneDay) { delete it.doneDay; n++; }
        return;
      }
      if (!it.doneDay) { it.doneDay = isoDateKwt(fin); n++; }
    });
    return n;
  }

  // الأساس الموحّد لكل الأرقام: كارت بيتحسب في اليوم اللي خلص فيه، مهما كان يوم تسجيله
  function doneOnDay(it, iso) { return !!it && achDayOf(it) === String(iso || ''); }

  function cancelDayOf(it) {
    if (!it || (it.state || '') !== 'cancel') return '';
    var at = Number(it.cancelAt) || 0;
    (logList(it) || []).forEach(function (l) { if (/كنسل|إلغاء/.test(String((l && l.text) || ''))) at = Math.max(at, Number(l.at) || 0); });
    return isoDateKwt(at || Number(it.createdAt) || 0);
  }

  function transferDayOf(it) {
    if (!it || !it.transfer) return '';
    return isoDateKwt(Number(it.transferAt) || Number(it.createdAt) || 0);
  }

  // «خلص مؤقت»: الكارت في مرحلة نيّد بنك أبروف ومستني موافقة البنك
  // خلص خلاص؟ (الشريط السفلي بيعدّ اللي لسه ماخلصش بس)
  // • «مستني موافقة البنك» مش خلص — بيتعدّ مفتوح وبيظهر في NBA
  // • «تم التحويل» و«كنسل» بيتقفلوا (التحويل ليه تاب مراحل لوحده)
  function isDoneCard(it) {
    if (!it) return false;
    if (it.transfer) return true;
    if ((it.state || '') === 'cancel') return true;
    if (isNba(it)) return false;
    return (it.state || '') === 'done';
  }
  function isOpenCard(it) { return !!it && !isDoneCard(it); }

  function isTempDone(it) {
    return !!(it && stageOf(it) === 'nba' && (it.state || '') !== 'cancel');
  }

  // «مستني موافقة البنك» — مصدر واحد للحقيقة: المرحلة nba، سواء جاية من flow أو من needsBank.
  // كل العدّ والفلترة بيستخدموا الدالة دي عشان الرقم = عدد الكروت اللي بتظهر فعلًا
  function isNba(it) {
    return !!(it && stageOf(it) === 'nba');
  }

  function achievementsFor(iso) {
    return (S.items || []).filter(function (it) {
      if (!it) return false;
      if (it.transfer || (it.state || '') === 'cancel') return false;   // اتحوّل/اتكنسل = مش إنجاز
      if ((it.state || '') !== 'done' && !Number(it.convertedAt) && !isTempDone(it)) return false;
      return achDayOf(it) === String(iso || '');
    });
  }

  function viewAchievements() {
    if (S.tab === 'wait' || S.tab === 'cancel') return '';
    var done = S.items.filter(function (it) {
      if (it.transfer || it.state === 'cancel') return false;   // اتحوّل/اتكنسل = مش إنجاز
      if (it.state !== 'done' && !Number(it.convertedAt) && !isTempDone(it)) return false;
      if (achDayOf(it) !== String(selDay())) return false;
      if (S.filter !== 'all' && (it.source || '') !== S.filter) return false;
      if (S.tab === 'bank') return isNba(it);
      if (S.tab !== 'all' && S.tab !== 'cal' && kindOf(it) !== S.tab) return false;
      return true;
    }).sort(function (a, b) { return achAtOf(b) - achAtOf(a); });
    if (!done.length) return '';
    var on = !!S.achOpen['__all__'];
    var byDay = {};
    done.forEach(function (it) {
      var k = achDayOf(it) || it.date;
      (byDay[k] = byDay[k] || []).push(it);
    });
    var achBy = { new: 0, volt: 0, approve: 0, remove: 0 };
    done.forEach(function (it) { var k = kindOf(it); if (achBy[k] != null) achBy[k]++; });
    var achBits = [];
    if (achBy.volt) achBits.push('فولت ' + arDigits(achBy.volt));
    if (achBy.new) achBits.push('تراكيب ' + arDigits(achBy.new));
    if (achBy.approve) achBits.push('أبروف ' + arDigits(achBy.approve));
    if (achBy.remove) achBits.push('ريموفال ' + arDigits(achBy.remove));
    var h = '<section class="ach ach-all">' +
      '<button class="ach-h" data-act="achtoggle" data-date="__all__" type="button">' +
        '<span class="ach-t">إنجازات اليوم</span>' +
        (achBits.length ? '<span class="ach-by">' + esc(achBits.join(' · ')) + '</span>' : '') +
        '<span class="stchip s-cnt ach-tot">الإجمالي ' + arDigits(done.length) + '</span>' +
        '<span class="ach-arrow' + (on ? ' on' : '') + '">' +
          '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M12 15.5 5.5 9l1.4-1.4L12 12.7l5.1-5.1L18.5 9 12 15.5Z"/></svg>' +
        '</span>' +
      '</button>';
    if (on) {
      h += '<div class="ach-b">';
      Object.keys(byDay).sort().reverse().forEach(function (d) {
        h += '<div class="ach-day">' + esc(fmtDay(d)) + '</div>';
        var base = 0;
        buildDayGroups(d).main.forEach(function (g) { base += g.items.length; });
        var i = 0;
        groupItems(byDay[d]).forEach(function (g) {
          i++;
          var n = base + i;
          h += g.grouped ? viewGroupRow({ key: 'ach|' + g.key, items: g.items, grouped: true, label: g.label }, n) : viewRow(g.items[0], n);
        });
      });
      h += '</div>';
    }
    return h + '</section>';
  }

  function devWord(n) {
    return n === 0 ? 'مفيش أجهزة' : n === 1 ? 'جهاز واحد' : n === 2 ? 'جهازين' : n + ' أجهزة';
  }

  function rowRef(it, kk, noKind) {
    var n = String(it.faultNo || '').trim() || String(it.ref || '').trim();
    if (!n) return '';
    return ' <span class="row-ref">· ' + (noKind ? 'طلب ' : esc(kindLabel(kk)) + ' رقم ') + esc(n) + '</span>';
  }

  function groupRef(g, kk) {
    var first = '';
    for (var i = 0; i < g.items.length; i++) {
      var r = String(g.items[i].faultNo || g.items[i].ref || '').trim();
      if (!r) return '';
      if (i === 0) first = r;
      else if (r !== first) return '';
    }
    if (!first) return '';
    return ' <span class="row-ref">· ' + esc(kindLabel(kk)) + ' رقم ' + esc(first) + '</span>';
  }

  function viewGroupRow(g, num, noCo) {
    var kk = kindOf(g.items[0]);
    var vitems = g.items.map(eff);
    var st = aggState(vitems);
    var dang = groupDanger(g);
    var open = S.openId === g.key;
    var anyRuf = vitems.some(function (x) { return isNba(x); });
    var urgent = null;
    g.items.forEach(function (x) {
      if (isDanger(x) && (!urgent || reportTime(x) < reportTime(urgent))) urgent = x;
    });
    var stc = dang ? ' s-danger' : (st ? ' s-' + st : '') + (!dang && anyRuf ? ' s-bank' : '');
    var co = String(g.label || g.items[0].merchant || '').trim();
    var t = groupTime(g);

    var h = '<button class="row grouped k-' + kk + stc + (open ? ' open' : '') + '" data-act="open" data-key="' + esc(g.key) + '" type="button">' +
      '<span class="acc"></span>' +
      '<span class="row-t">' +
        '<span class="row-meta">' +
          '<span class="row-type">' + (num ? '<b class="row-num">رقم ' + num + '</b>' : '') + esc(kindLabel(kk)) + '</span>' +
          (dang ? '<span class="stchip s-danger">خطر</span>' : '') +
          (vitems.some(function (x) { return isTempDone(x); }) ? '<span class="stchip s-temp">خلص مؤقت · مستني البنك</span>' : stateChip(st, kk)) +
          '<span class="stchip s-cnt">' + g.items.length + ' أجهزة</span>' +
          (urgent ? '<span class="stchip cd hot" data-cd="' + esc(urgent.id) + '">' + esc(cdText(urgent)) + '</span>' : '') +
          (g.items.some(function (x) { return x.transfer; }) ? '<span class="stchip s-transfer">تحويل</span>' : '') +
          bankChipGroup(g) +
          (anyRuf ? '<span class="stchip s-bank">NBA</span>' : '') +
        '</span>' +
        '<span class="row-co">' + (noCo ? '' : (co ? esc(co) : '<span class="empty-inline">بدون اسم</span>')) + groupRef(g, kk) + '</span>' +
        rowSub(g.items[0], false) +
      '</span>' +
      '<span class="row-when">' +
        (g.items[0].date ? '<span class="row-date">' + esc(fmtDayShort(g.items[0].date)) + '</span>' : '') +
        (t ? '<span class="row-time">' + esc(t) + '</span>' : '') +
      '</span>' +
    '</button>';

    if (open) {
      h += '<div class="kids">';
      g.items.forEach(function (it) { h += viewKid(it); });
      h += '</div>';
    }
    return h;
  }

  function coHeadHtml(name, reqN, devN, oldN, oldDone, num) {
    var c = (reqN === 2 ? 'طلبين' : reqN + ' طلبات') + ' · ' + devWord(devN) + (oldN ? ' للتسليم' : '');
    if (oldN) c += ' · ' + (oldN === 2 ? 'جهازين' : devWord(oldN)) + ' للاستلام' + (oldDone >= oldN ? ' (اتستلم)' : '');
    return '<div class="co-head">' +
      (num ? '<span class="row-type"><b class="row-num">رقم ' + num + '</b></span>' : '') +
      '<span class="co-n" dir="auto">' + esc(name) + '</span>' +
      '<span class="co-c">' + c + '</span></div>';
  }

  // خلي طلبات نفس الشركة ورا بعضها عشان تتلم في كارت واحد
  function clusterByCo(groups) {
    var order = [], byKey = {}, seq = 0;
    (groups || []).forEach(function (g) {
      var k = g.co || ('#' + (seq++));
      if (!byKey[k]) { byKey[k] = []; order.push(k); }
      byKey[k].push(g);
    });
    var out = [];
    order.forEach(function (k) { out = out.concat(byKey[k]); });
    return out;
  }

  function renderGroupList(groups, withNum) {
    groups = clusterByCo(groups);
    var h = '', num = 0, i = 0;
    while (i < groups.length) {
      var co = groups[i].co || '', j = i;
      while (j < groups.length && (groups[j].co || '') === co) j++;
      var runN = j - i;
      if (co && runN >= 2) {
        var devN = 0, oldN = 0, oldDone = 0;
        for (var k = i; k < j; k++) {
          devN += Math.max(1, termList(groups[k].items[0]).length);
          if (isReplacement(groups[k].items[0])) { oldN++; if (oldReceived(groups[k].items[0])) oldDone++; }
        }
        if (withNum) num++;
        h += '<div class="co-card">';
        h += coHeadHtml(groups[i].disp || String(groups[i].items[0].merchant || ''), runN, devN, oldN, oldDone, withNum ? num : 0);
        h += '<div class="co-kids">';
        for (var k = i; k < j; k++) {
          // الكارت كله رقم واحد، وجواه سطر لكل طلب برقمه
          h += groups[k].grouped ? viewGroupRow(groups[k], 0, true) : viewRow(groups[k].items[0], 0, true);
        }
        h += '</div></div>';
      } else {
        for (var k = i; k < j; k++) {
          if (withNum) num++;
          h += groups[k].grouped ? viewGroupRow(groups[k], withNum ? num : 0) : viewRow(groups[k].items[0], withNum ? num : 0);
        }
      }
      i = j;
    }
    return h;
  }

  function viewKid(it) {
    var v = eff(it);
    var kk = kindOf(it);
    var st = v.state || '';
    var dang = isDanger(it);
    var open = S.openChildId === it.id;
    var h = '<button class="crow k-' + kindOf(it) + (dang ? ' s-danger' : (st ? ' s-' + st : '') + (!dang && isNba(v) ? ' s-bank' : '')) + (open ? ' open' : '') + '" data-act="open-kid" data-id="' + esc(it.id) + '" type="button">' +
      '<span class="crow-t">' + (it.terminal ? 'رقم الجهاز <bdi>' + esc(it.terminal) + '</bdi>' : 'بدون رقم جهاز') + '</span>' +
      (dang ? '<span class="stchip s-danger">خطر</span>' : '') +
      stateChip(st, kk) +
      (voltRunning(it) ? '<span class="stchip cd' + (dueStage(it) === 2 ? ' hot' : dueStage(it) === 1 ? ' near' : '') + '" data-cd="' + esc(it.id) + '">' + esc(cdText(it)) + '</span>' : '') +
      (isNba(v) ? '<span class="stchip s-bank">NBA</span>' : '') +
      (it.at ? '<span class="crow-time">' + esc(it.at) + '</span>' : '') +
    '</button>';
    if (rawKindOf(it) === 'volt') h += viewSteps(it);
    if (open) h += viewPanel(it);
    return h;
  }

  var PIN_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 14.5 9 2.5 2.5 0 0 1 12 11.5Z"/></svg>';
  var NOTE_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M4 4h16v12H8l-4 4V4Z"/></svg>';

  // ملاحظات جاهزة: ضغطة واحدة بتحفظ الملاحظة بدل ما يكتبها كل مرة
  // ملاحظات جاهزة — ضيف أو غيّر أي سطر هنا وبس
  var NOTE_TPLS = [
    'كلمته وبعت اللوكيشن',
    'تم استبدال الجهاز',
    'العميل رفض استلام الأبروف',
    'تم التركيب والتشغيل',
    'الجهاز غير موجود بالموقع',
    'تم تبديل الشريحة',
    'الطابعة مكسورة',
    'الشاشة مكسورة',
    'Software problem',
    'Signal problem',
    'Motherboard damage',
    'Charge board damage',
    'Adapter damage',
    'Ped tempered'
  ];
  // أسماء قديمة للشرائح → الجديدة، عشان الملاحظات المحفوظة قبل التغيير تظهر بالاسم الجديد
  var NOTE_RENAMES = {
    'استبدال جهاز': 'تم استبدال الجهاز',
    'العميل مش موجود': 'الجهاز غير موجود بالموقع'
    // «رقم الجهاز مش مطابق» مش موجود هنا بقصد: الشريحة اتشالت من القايمة،
    // والملاحظات القديمة المكتوبة بيه بتفضل زي ما هي — مبنغيّرش معنى كلام قديم.
  };

  // أرقام الأجهزة: كل رقم شيبس لوحده، والضغط عليه بينسخه
  function termChips(it) {
    var terms = termList(it);
    if (!terms.length) return '';
    return '<span class="row-terms">' + terms.map(function (t2) {
      return '<span class="dev-chip" data-act="copy-term" data-id="' + esc(it.id) + '" data-term="' + esc(t2) + '" role="button" tabindex="0" title="دوس تنسخ الرقم">' +
        '<bdi dir="ltr">' + esc(t2) + '</bdi><span class="dc-copy">نسخ</span></span>';
    }).join('') + '</span>';
  }

  // رقم الفولت شيبس على وش الكارت، ودوس عليه ينسخه
  function mainRefOf(it) { return String((it && (it.faultNo || it.ref)) || '').trim(); }

  function refChip(it) {
    var n = mainRefOf(it);
    if (!n) return '';
    return '<span class="ref-chip" data-act="copy-term" data-id="' + esc(it.id) + '" data-term="' + esc(n) + '" role="button" tabindex="0" title="دوس تنسخ الرقم">' +
      '<bdi dir="ltr">' + esc(n) + '</bdi><span class="dc-copy">نسخ</span></span>';
  }

  // تنبيه على وش الكارت: الكارت من غير رقم فولت
  function noPfChip(it) {
    if (mainRefOf(it)) return '';
    return '<span class="stchip s-nopf">بدون رقم فولت</span>';
  }

  // طلبات تانية على نفس الكارت مكتوبة في الملاحظات («طلب 015601») تظهر كشيبس جنب الطلب الأساسي
  function extraRefs(it) {
    var main = String(it.faultNo || it.ref || '').trim().toLowerCase();
    var out = [], seen = {}, m;
    var re = /طلب\s+([0-9A-Za-z\u0660-\u0669][0-9A-Za-z\u0660-\u0669\/_-]*)/g;
    var src = String(it.notes || '');
    while ((m = re.exec(src))) {
      var v = String(m[1] || '').replace(/[.,;]+$/, '');
      var k = v.toLowerCase();
      if (!v || k === main || seen[k]) continue;
      seen[k] = 1; out.push(v);
    }
    return out;
  }

  function rowDevices(it) {
    if (!isReplacement(it)) return '';
    // الجديد بقى شيبس فوق (كل رقم لوحده)، وهنا بيان الجهاز القديم بس
    var old = oldTermOf(it);
    return '<span class="row-sub row-dev"><span class="rs-i rs-old"><span class="rs-t">قديم ' + esc(old || 'مش متسجل') + '</span></span></span>';
  }

  function rowSub(it, withNotes) {
    var place = String(it && it.place || '').trim();
    var note = withNotes === false ? '' : String(it && it.notes || '').trim();
    if (!place && !note) return '';
    var h = '<span class="row-sub">';
    if (place) h += '<span class="rs-i rs-place">' + PIN_SVG + '<span class="rs-t">' + esc(place) + '</span></span>';
    if (note) h += '<span class="rs-i rs-note">' + NOTE_SVG + '<span class="rs-t">' + esc(note) + '</span></span>';
    return h + '</span>';
  }

  function rowTimes(it) {
    var arr = reportTime(it);
    var cre = Number(it.createdAt) || 0;
    var clk = Number(clockBase(it)) || 0;
    var dl = deadlineOf(it);
    var h = '<span class="row-times">';
    if (arr) {
      var cd = voltRunning(it) ? cdText(it) : '';
      var stg = dueStage(it);
      h += '<span class="rt-g rt-mail"><span class="rt-k">\u0627\u0644\u0625\u064a\u0645\u064a\u0644</span>' +
        '<span class="rt-v">' + esc(fmtDT(arr)) + '</span>' +
        (cd ? '<span class="rt-cd' + (stg === 2 ? ' hot' : stg === 1 ? ' near' : '') + '" data-cd="' + esc(it.id) + '">' + esc(cd) + '</span>' : '') +
        (dl != null ? '<span class="rt-m">\u00b7 \u0627\u0644\u0645\u064a\u0639\u0627\u062f ' + esc(fmtDayShort(isoDateKwt(dl))) + ' ' + esc(fmtClock(dl)) + '</span>' : '') +
      '</span>';
    }
    if (cre) {
      var clkNote = '';
      if (clk && Math.abs(clk - cre) > 60000) {
        clkNote = '\u00b7 \u0627\u0644\u0639\u062f\u0651 \u0645\u0646 ' + esc(fmtClock(clk));
      } else if (!voltRunning(it) && clk) {
        clkNote = '\u00b7 \u0639\u062f\u0651\u0649 \u0639\u0644\u064a\u0647 ' + esc(durText(Date.now() - clk));
      }
      h += '<span class="rt-g rt-reg"><span class="rt-k">\u0627\u0644\u062a\u0633\u062c\u064a\u0644</span>' +
        '<span class="rt-v">' + esc(fmtDT(cre)) + '</span>' +
        (clkNote ? '<span class="rt-c">' + clkNote + '</span>' : '') +
      '</span>';
    }
    return h + '</span>';
  }

  // اسم البنك على الكارت: شكل قصير من حقل bank المحفوظ، ومفيش شيب لو مفيش بنك
  var BANK_SHORT = {
    'KFH':'KFH','KHF':'KFH','KFHB':'KFH','KFH-B':'KFH',
    'NBK':'NBK',
    'GBK':'GBK','GULF':'GBK',
    'BB':'\u0628\u0631\u0642\u0627\u0646','BURGAN':'\u0628\u0631\u0642\u0627\u0646','BRGN':'\u0628\u0631\u0642\u0627\u0646',
    'WRBA':'\u0648\u0631\u0628\u0629','WARBA':'\u0648\u0631\u0628\u0629','WB':'\u0648\u0631\u0628\u0629',
    'AHLI':'\u0627\u0644\u0623\u0647\u0644\u064a','ABK':'\u0627\u0644\u0623\u0647\u0644\u064a','AL AHLI':'\u0627\u0644\u0623\u0647\u0644\u064a','AL-AHLI':'\u0627\u0644\u0623\u0647\u0644\u064a',
    'CBK':'\u0627\u0644\u062a\u062c\u0627\u0631\u064a','TIJARI':'\u0627\u0644\u062a\u062c\u0627\u0631\u064a',
    'BBYN':'\u0628\u0648\u0628\u064a\u0627\u0646','BOUBYAN':'\u0628\u0648\u0628\u064a\u0627\u0646',
    'KIB':'KIB','QNB':'QNB','DOHA':'\u0627\u0644\u062f\u0648\u062d\u0629','DHB':'\u0627\u0644\u062f\u0648\u062d\u0629'
  };

  function bankShort(b) {
    var raw = String(b || '').trim();
    if (!raw) return '';
    var up = raw.toUpperCase().replace(/\s+/g, ' ');
    var out = BANK_SHORT[up] || raw;
    return out.length > 10 ? out.slice(0, 10) : out;
  }

  function bankChipOf(b) {
    var s2 = bankShort(b);
    return s2 ? '<span class="stchip s-bnk">' + esc(s2) + '</span>' : '';
  }

  function bankChipGroup(g) {
    var seen = {}, list = [];
    (g.items || []).forEach(function (x) {
      var s2 = bankShort(x && x.bank);
      if (s2 && !seen[s2]) { seen[s2] = 1; list.push(s2); }
    });
    if (!list.length) return '';
    return '<span class="stchip s-bnk">' + esc(list[0]) + (list.length > 1 ? ' +' + arDigits(list.length - 1) : '') + '</span>';
  }

  function viewRow(it, num, noCo) {
    var v = eff(it);
    var st = v.state || '';
    var open = S.openId === it.id;
    var dang = isDanger(it);
    var kk = kindOf(it);
    var lateDl = deadlineLate(it) && !dang;
    var stc = dang ? ' s-danger' : (st ? ' s-' + st : '') + (!dang && isNba(v) ? ' s-bank' : '') + (lateDl ? ' s-late' : '');
    var h = '<button class="row k-' + kk + stc + (isReplacement(it) ? ' is-replacement' : '') + (rawKindOf(it) === 'volt' ? ' has-steps' : '') + (open ? ' open' : '') + '" data-act="open" data-id="' + esc(it.id) + '" type="button">' +
      '<span class="acc"></span>' +
      '<span class="row-t">' +
        '<span class="row-meta">' +
          '<span class="row-type">' + (num ? '<b class="row-num">رقم ' + num + '</b>' : '') + esc(kindLabel(kk)) + '</span>' +
          refChip(it) + noPfChip(it) +
          (lateDl ? '<span class="stchip s-latec">عدّى الميعاد</span>' : '') +
          (dang ? '<span class="stchip s-danger">خطر</span>' : '') +
          (isTempDone(it) ? '<span class="stchip s-temp">خلص مؤقت · مستني البنك</span>' : stateChip(st, kk)) +
          (v.transfer ? '<span class="stchip s-transfer">تحويل' + (v.transferTo ? ' · ' + esc(v.transferTo) : '') + '</span>' : '') +
          (v.closeAt ? '<span class="stchip s-close' + (closeUrgent(v) ? ' hot' : '') + '">يقفل ' + esc(closeAtText(v.closeAt)) + '</span>' : '') +
          (it.carriedFrom ? '<span class="stchip s-carry">مترحّل من ' + esc(fmtDayShort(it.carriedFrom)) + '</span>' : '') +
          (isDeferred(it) && it.deferFrom ? '<span class="stchip s-defer">مرحّل من ' + esc(fmtDayShort(it.deferFrom)) + '</span>' : '') +
          (isReplacement(it) ? '<span class="rpl-chip">تبديل جهاز</span>' : '') +
          (termList(it).length > 1 || rawKindOf(it) === 'new' ? '<span class="stchip s-dev">' + devWord(termList(it).length) + '</span>' : '') +
          (logList(it).length ? '<span class="stchip s-log">' + (logList(it).length === 1 ? 'ملاحظة' : logList(it).length + ' ملاحظات') + '</span>' : '') +
          ((it.phones || []).length ? '<span class="stchip s-tel"><bdi dir="ltr">' + esc(it.phones[0]) + '</bdi>' + ((it.phones || []).length > 1 ? ' +' + (it.phones.length - 1) : '') + '</span>' : '') +
          (waHref((it.phones || [])[0], it) ? '<span class="stchip s-wa-face" data-act="wa-card" data-id="' + esc(it.id) + '" role="link" tabindex="0" aria-label="فتح واتساب على رقم الكارت" title="واتساب">' + WA_SVG + ' واتساب</span>' : '') +
          (contactOf(it, 'calls').n ? '<span class="stchip s-call">اتصال ' + arDigits(contactOf(it, 'calls').n) + '</span>' : '') +
          (contactOf(it, 'wa').n ? '<span class="stchip s-wa">واتساب ' + arDigits(contactOf(it, 'wa').n) + '</span>' : '') +
          bankChipOf(it.bank) +
          (isNba(v) ? '<span class="stchip s-bank">NBA</span>' : '') +
          extraRefs(it).map(function (r2) { return '<span class="stchip s-ref">طلب ' + esc(r2) + '</span>'; }).join('') +
        '</span>' +
        '<span class="row-co">' + (S.selOn ? '<span class="selbox' + (S.sel[it.id] ? ' on' : '') + '">' + (S.sel[it.id] ? '\u2713' : '') + '</span>' : '') + (noCo ? '' : (String(it.merchant || '').trim() || arNameOf(it) ? '<span dir="auto">' + esc(dispName(it)) + '</span>' : '<span class="empty-inline">بدون اسم</span>')) + '</span>' +
        termChips(it) +
        rowDevices(it) +
        rowSub(v) +
        (doneLine(v) ? '<span class="row-done">' + esc(doneLine(v)) + '</span>' : '') +
        rowTimes(v) +
      '</span>' +
    '</button>';
    if (rawKindOf(it) === 'volt') h += viewSteps(it);
    if (open) h += viewPanel(it);
    return h;
  }

  function missingCount(it) {
    var n = 0;
    FIELDS.forEach(function (f) {
      var v = it[f.key];
      if (f.key === 'phones') { if (!v || !v.length) n++; }
      else if (!String(v == null ? '' : v).trim()) n++;
    });
    if (!String(it.merchant || '').trim()) n++;
    return n;
  }

  var PHONE_SVG = '<svg viewBox="0 0 24 24" width="13" height="13"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.6.1.3 0 .7-.2 1l-2.3 2.2Z"/></svg>';

  // نشيل الصفوف الفاضية من بلوك التفاصيل — الكارت يبقى أقصر
  function dropEmptyKv(html) {
    var parts = String(html || '').split('<div class="kv-r');
    var out = [parts[0]];
    for (var i = 1; i < parts.length; i++) {
      if (parts[i].indexOf('v-empty') >= 0) continue;
      out.push('<div class="kv-r' + parts[i]);
    }
    return out.join('');
  }

  function viewKv(it, hideWhatsApp) {
    var h = '<div class="kv">';
    h += '<div class="kv-r"><span class="k">وقت التسجيل الأصلي</span><span class="v">' +
      (it.arrivedAt ? esc(fmtDT(it.arrivedAt)) : '<span class="v-empty">فاضي</span>') + '</span></div>';
    if (it.carriedFrom) {
      h += '<div class="kv-r"><span class="k">مترحّل من</span><span class="v">' + esc(fmtDay(it.carriedFrom)) + '</span></div>';
    }
    if (isReplacement(it)) {
      h += '<div class="kv-r"><span class="k">الجهاز القديم</span><span class="v">' +
        (oldTermOf(it) ? '<span dir="ltr">' + esc(oldTermOf(it)) + '</span>' : '<span class="v-empty">مش متسجل</span>') + '</span></div>';
    }
    FIELDS.forEach(function (f) {
      if (f.key === 'ref' && normTerm(it.ref) && normTerm(it.ref) === normTerm(it.faultNo)) return;
      if (f.key === 'phones') {
        var phones = splitPhones(it.phones || []);
        h += '<div class="kv-r"><span class="k">' + esc(f.label) + '</span><span class="v">';
        if (phones.length) {
          h += phones.map(function (p, i) {
            return (i ? '<span class="sep">،</span>' : '') +
              '<span class="tel-wa">' +
                '<a class="tel" href="' + esc(telHref([p])) + '" data-ct="call" data-cid="' + esc(it.id) + '">' + PHONE_SVG + '<span dir="ltr">' + esc(p) + '</span></a>' +
                (hideWhatsApp ? '' : waBtn(p, it)) +
              '</span>';
          }).join('');
        } else {
          h += '<span class="v-empty">فاضي</span>';
        }
        if (phones.length) {
          h += '<button class="vcf-btn" data-act="save-contact" data-id="' + esc(it.id) + '" type="button">احفظ في جهات الاتصال</button>';
        }
        h += '</span></div>';
        h += '<div class="kv-r ct-b"><span class="k">نتيجة المكالمة</span><span class="v">' +
          OUT_KINDS.map(function (o) {
            var oc = (it.out && it.out[o.k]) || { n: 0, last: 0 };
            return '<button class="out-b' + (oc.n ? ' on' : '') + '" data-act="out" data-id="' + esc(it.id) + '" data-out="' + o.k + '" type="button">' +
              esc(o.label) + (oc.n ? ' <b>' + arDigits(oc.n) + '</b>' : '') +
              (oc.last ? '<i>' + esc(fmtClock(oc.last)) + '</i>' : '') + '</button>';
          }).join('') +
          '</span></div>';
        h += '<div class="kv-r ct-r"><span class="k">التواصل</span><span class="v ct-v">' +
          contactLine(it).join('<span class="sep">·</span>') + '</span></div>';
      } else if (f.key === 'terminal') {
        var terms = termList(it);
        if (terms.length > 1) {
          // أكتر من جهاز: رقم في كل سطر + زرار نسخ جاهز للصق
          h += '<div class="kv-r kv-terms"><span class="k">أرقام الأجهزة</span><span class="v">' +
            '<span class="term-list">' + terms.map(function (t2) {
              return '<span class="term-line"><span class="term-chip" data-act="copy-term" data-id="' + esc(it.id) + '" data-term="' + esc(t2) + '" role="button" tabindex="0" title="دوس تنسخ الرقم"><bdi dir="ltr">' + esc(t2) + '</bdi><span class="dc-copy">نسخ</span></span>' +
                '<button class="term-x" type="button" data-act="term-del-live" data-id="' + esc(it.id) + '" data-term="' + esc(t2) + '" aria-label="امسح الرقم ده">\u2715</button></span>';
            }).join('') + '</span>' +
            '<button class="lnk copy-terms" data-act="copy-terms" data-id="' + esc(it.id) + '" type="button">انسخ كل الأرقام</button>' +
          '</span></div>';
        } else {
          h += '<div class="kv-r"><span class="k">' + esc(f.label) + '</span><span class="v">' +
            (terms.length ? '<span class="term-chip" data-act="copy-term" data-id="' + esc(it.id) + '" data-term="' + esc(terms[0]) + '" role="button" tabindex="0" title="دوس تنسخ الرقم"><bdi dir="ltr">' + esc(terms[0]) + '</bdi><span class="dc-copy">نسخ</span></span>' +
              '<button class="lnk copy-terms" data-act="copy-terms" data-id="' + esc(it.id) + '" type="button">انسخ كل الأرقام</button>' : '<span class="v-empty">فاضي</span>') +
          '</span></div>';
        }
      } else {
        var v = String(it[f.key] == null ? '' : it[f.key]).trim();
        if (f.key === 'source' && v) v = sourceLabel(v) || v;
        h += '<div class="kv-r"><span class="k">' + esc(f.label) + '</span>' +
          (v ? '<span class="v">' + esc(v) + '</span>' : '<span class="v"><span class="v-empty">فاضي</span></span>') +
        '</div>';
      }
    });
    return h + '</div>';
  }

  function eff(it) {
    var d = S.draft[it.id];
    if (!d) return it;
    var c = {};
    for (var k in it) { if (Object.prototype.hasOwnProperty.call(it, k)) c[k] = it[k]; }
    if (d.state !== undefined) c.state = d.state;
    if (d.notes !== undefined) c.notes = d.notes;
    if (d.needsBank !== undefined) c.needsBank = d.needsBank;
    if (d.transfer !== undefined) c.transfer = d.transfer;
    if (d.transferTo !== undefined) c.transferTo = d.transferTo;
    if (d.defer !== undefined) c.defer = d.defer;
    return c;
  }

  function draftPatch(it) {
    var d = S.draft[it.id];
    if (!d) return null;
    var p = {}, n = 0;
    if (d.state !== undefined && d.state !== (it.state || '')) { p.state = d.state; n++; }
    if (d.state === 'done' && isReplacement(it) && d.oldReceivedAt && !oldReceived(it)) { p.oldReceivedAt = d.oldReceivedAt; n++; }
    else if (d.oldReceivedAt && isReplacement(it) && !oldReceived(it)) { p.oldReceivedAt = d.oldReceivedAt; n++; }
    if (d.notes !== undefined && d.notes !== (it.notes || '')) { p.notes = d.notes; n++; }
    if (d.needsBank !== undefined) {
      var wantNba = !!d.needsBank;
      if (wantNba !== isNba(it)) {
        // المرحلة والعلم بيتحركوا مع بعض: كارت مخزّن بالمرحلة بس لازم يتشال منها كمان
        p.needsBank = wantNba;
        p.flow = wantNba ? 'nba' : '';
        if (wantNba) p.stageAt = Date.now();
        n++;
      }
    }
    if (d.transfer !== undefined && !!d.transfer !== !!it.transfer) { p.transfer = !!d.transfer; n++; }
    if (d.transferTo !== undefined && d.transferTo !== (it.transferTo || '')) { p.transferTo = d.transferTo; n++; }
    if (d.closeAt !== undefined && d.closeAt !== (it.closeAt || '')) { p.closeAt = d.closeAt; n++; }
    if (d.defer !== undefined && d.defer !== (it.defer || '')) { p.defer = d.defer; n++; }
    return n ? p : null;
  }

  function dirtyItems() {
    return S.items.filter(function (it) { return !!draftPatch(it); });
  }

  function clearDraft(id) { delete S.draft[id]; }

  function saveDraft(id) {
    var it = S.items.filter(function (x) { return x.id === id; })[0];
    var p = it ? draftPatch(it) : null;
    if (p && p.state === 'done' && replacementBlocked(it) && !p.oldReceivedAt) { replacementPrompt(it); return; }
    // «كنسل» لازم سبب قصير — بيتسجل في سجل الملاحظات
    if (p && p.state === 'cancel') {
      var rsn = String((S.draft[id] || {}).cancelReason || '').trim();
      if (!rsn) { S.cancelNeed = id; render(); return; }
      p.cancelAt = Date.now();
      p.logs = logList(it).concat([{ id: uid(), at: Date.now(), text: 'كنسل: ' + rsn }]);
    }
    S.cancelNeed = '';
    clearDraft(id);
    S.warnDirty = null;
    if (p) {
      if (p.state === 'done') p.doneAt = Date.now();
      else if (p.state !== undefined) p.doneAt = 0;
      var pr = updateItem(id, p);
      pr && pr.then(function () {
        // «تم الإنجاز» بيسجّل وقت الخروج تلقائي لو فيه زيارة مفتوحة على الكارت
        var openVisit = cardVisit(it);
        var autoExit = !!(p.state === 'done' && openVisit && openVisit.arrive && !openVisit.end);
        if (autoExit) stampVisit(it, 'visit-end');
        S.notice = DEMO ? 'اتحفظ في المعاينة بس (مش على الجهاز).' : (autoExit ? 'اتحفظ ✓ · الخروج اتسجل ' + fmtClock(Date.now()) : 'اتحفظ ✓');
        render();
      }).catch(function () {});
    } else {
      S.notice = 'مفيش تغييرات تتحفظ.';
      render();
    }
  }

  function cardVisit(it) {
    return (S.sessions || []).filter(function (x) { return x && x.cardId === it.id; }).slice(-1)[0];
  }

  function visitControls(it) {
    var v = cardVisit(it), arr = v && Number(v.cardArrival || v.arrive), end = v && Number(v.end);
    var id = ' data-id="' + esc(it.id) + '" type="button"';
    return '<div class="card-visit">' +
      '<button class="rep-btn" data-act="visit-arrive"' + id + (arr ? ' disabled' : '') + '>وصلت' + (arr ? ' · ' + esc(fmtClock(arr)) : '') + '</button>' +
      '<button class="rep-btn" data-act="visit-end"' + id + (!arr || end ? ' disabled' : '') + '>خلصت' + (end ? ' · ' + esc(fmtClock(end)) : '') + '</button>' +
      '</div>' + (end ? '<div class="card-visit-exit">الخروج: ' + esc(fmtClock(end)) + '</div>' : '');
  }

  function stampVisit(it, action) {
    var visit = cardVisit(it), run = runningSession(), now = Date.now(), next = (S.sessions || []).slice();
    if (action === 'visit-arrive') {
      if (visit && visit.arrive) return;
      if (run && (run.cardId && run.cardId !== it.id)) {
        toast('خلّص الزيارة اللي لسه شغالة الأول.'); return;
      }
      if (run) {
        next[next.indexOf(run)] = Object.assign({}, run, { cardId: it.id, cardArrival: now, arrive: Number(run.arrive) || now,
          dest: Number(run.arrive) ? run.dest : 'company' });
      } else {
        var last = next.reduce(function (best, x) { return x && Number(x.end) > (best ? Number(best.end) : 0) ? x : best; }, null);
        var depart = last && last.cardId && Number(last.end) < now && isoDateKwt(Number(last.end)) === isoDateKwt(now) ? Number(last.end) : 0;
        next.push({ id: uid(), cardId: it.id, leave: depart, arrive: now, breaks: [], end: 0, dest: 'company' });
      }
    } else {
      if (!visit || !visit.arrive || visit.end || !run || run.id !== visit.id) return;
      var breaks = (visit.breaks || []).map(function (b) { return b && !b.e ? Object.assign({}, b, { e: now }) : b; });
      next[next.indexOf(visit)] = Object.assign({}, visit, { breaks: breaks, end: now });
    }
    var old = S.sessions, previousUndo = S.undoStack, previousRedo = S.redoStack;
    pushUndo(); S.sessions = next; render();
    storeSave().then(function () { toast(action === 'visit-arrive' ? 'الوصول اتسجل' : 'وقت الشغل والخروج اتسجلوا'); }).catch(function () {
      S.sessions = old; S.undoStack = previousUndo; S.redoStack = previousRedo;
      render(); toast('مش عارف أحفظ الوقت على الجهاز.');
    });
  }

  // سجل الشركة: كام مرة رحت، آخر ملاحظة، والأجهزة القديمة
  function companyHistory(it) {
    var key = companyKey(it.merchant) || ('#' + it.id);
    var same = (S.items || []).filter(function (x) {
      return x && x.id !== it.id && (companyKey(x.merchant) || ('#' + x.id)) === key;
    });
    if (!same.length) return null;
    var dates = {}, terms = [], notes = [];
    same.forEach(function (x) {
      if (x.date) dates[String(x.date)] = 1;
      termList(x).forEach(function (t) { if (terms.indexOf(t) === -1) terms.push(t); });
    });
    var myTerms = termList(it);
    terms = terms.filter(function (t) { return myTerms.indexOf(t) === -1; });
    same.forEach(function (x) {
      logList(x).forEach(function (l) { if (l.text) notes.push({ at: Number(l.at) || 0, text: l.text }); });
      var nn = String(x.notes || '').trim();
      if (nn) notes.push({ at: Number(x.createdAt) || 0, text: nn });
    });
    notes.sort(function (a, b) { return b.at - a.at; });
    var visits = Object.keys(dates).sort();
    return {
      count: same.length,
      lastDate: visits.length ? visits[visits.length - 1] : '',
      terms: terms,
      lastNote: notes.length ? notes[0].text : ''
    };
  }

  function companyHistoryHtml(it) {
    var h = companyHistory(it);
    if (!h) return '';
    var head = h.count === 1 ? 'الشركة دي جت مرة قبل كده' : 'الشركة دي جت ' + arDigits(h.count) + ' مرات قبل كده';
    var out = '<div class="cohist"><div class="cohist-h">سجل الشركة<span>' + esc(head) + '</span></div>';
    if (h.lastDate) out += '<div class="cohist-r"><span>آخر مرة</span><b>' + esc(fmtDayShort(h.lastDate)) + '</b></div>';
    if (h.lastNote) out += '<div class="cohist-r"><span>آخر ملاحظة</span><b class="cohist-note">' + esc(h.lastNote) + '</b></div>';
    if (h.terms.length) out += '<div class="cohist-r"><span>أجهزة قديمة</span><b dir="ltr">' + esc(h.terms.join(' · ')) + '</b></div>';
    return out + '</div>';
  }

  // أرقام الأجهزة جوّه الكارت: كل رقم ليه قلم تعديل
  function cardTermsHtml(it) {
    var terms = termList(it);
    if (!terms.length) return '';
    var ed = (S.termEdit && S.termEdit.id === it.id) ? S.termEdit : null;
    return '<div class="card-terms">' +
      '<span class="ct-k">أرقام الأجهزة (' + arDigits(terms.length) + ')</span>' +
      '<div class="ct-row">' + terms.map(function (t2) {
        if (ed && ed.from === t2) {
          return '<span class="ct-edit"><input class="in" id="ct-in" dir="ltr" inputmode="numeric" value="' + esc(ed.val) + '">' +
            '<button class="mini-edit" data-act="term-save" data-id="' + esc(it.id) + '" type="button">حفظ</button>' +
            '<button class="mini-edit" data-act="term-cancel" type="button">إلغاء</button></span>';
        }
        return '<span class="ct-chip"><bdi dir="ltr">' + esc(t2) + '</bdi>' +
          '<button class="ct-pen" data-act="term-edit" data-id="' + esc(it.id) + '" data-term="' + esc(t2) + '" type="button" aria-label="تعديل الرقم">\u270E</button></span>';
      }).join('') + '</div></div>';
  }

  function viewPanel(it) {
    var v = eff(it);
    var st = v.state || '';
    var dirty = !!draftPatch(it);
    var notes = v.notes || '';
    var h = '<div class="panel">' +
      '<div class="panel-top"></div>' +
      cardTermsHtml(it) +
      proofCardHtml(it) +
      companyHistoryHtml(it) +
      '<div class="panel-tools">' +
        '<button class="mini-edit card-send" data-act="card-send" data-id="' + esc(it.id) + '" type="button">ابعت كارت</button>' +
        '<button class="mini-edit volt-copy" data-act="volt-copy" data-id="' + esc(it.id) + '" type="button">فولت تاني بنفس البيانات</button>' +
        '<button class="mini-edit kind-btn" data-act="kind" data-id="' + esc(it.id) + '" type="button">النوع: ' + esc(kindLabel(kindOf(it))) + ' · تغيير</button>' +
        (isDeferred(it) && it.deferFrom
          ? '<button class="mini-edit defer-btn undo" data-act="undefer" data-id="' + esc(it.id) + '" type="button">تراجع عن الترحيل</button>'
          : '<button class="mini-edit defer-btn" data-act="defer-tomorrow" data-id="' + esc(it.id) + '" type="button">ترحيل لبكرة (' + esc(fmtDayShort(shiftISO(String(it.date || todayISO()), 1))) + ')</button>') +
        '<div class="defer-pick"><span>' + (isDeferred(it) ? 'تاريخ الترحيل' : 'ترحيل ليوم') + '</span>' +
          '<input class="in" type="date" data-defer-date="' + esc(it.id) + '" min="' + esc(todayISO()) + '" value="' +
            esc(isDeferred(it) ? String(it.deferTo || '') : shiftISO(String(it.date || todayISO()), 1)) + '">' +
          '<button class="mini-edit" data-act="defer-go" data-id="' + esc(it.id) + '" type="button">' +
            (isDeferred(it) ? 'غيّر اليوم' : 'رحّل') + '</button>' +
        '</div>' +
        (isDeferred(it) && it.deferFrom
          ? '<div class="defer-note">مرحّل من ' + esc(fmtDayShort(it.deferFrom)) + ' — تقدر تختار أي يوم تاني من التاريخ فوق.</div>'
          : '') +
      '</div>' +
      '<label class="fld close-at-fld"><span>وقت انتهاء العمل (آخر وقت نلحق فيه الشركة)</span>' +
        '<input class="in" type="time" data-draft-closeat="' + esc(it.id) + '" value="' + esc(v.closeAt || '') + '">' +
        (v.closeAt ? '<span class="hint">الشركة بتقفل ' + esc(closeAtText(v.closeAt)) + '</span>' : '<span class="hint">سيبها فاضية لو الشركة مش بتقفل في وقت محدد.</span>') +
      '</label>' +
      (isReplacement(it) ? '<div class="rpl-panel"><span class="rpl-chip">تبديل جهاز</span> ' +
        (oldReceived(it) ? 'تم استلام الجهاز القديم · ' + esc(fmtClock(it.oldReceivedAt)) :
         ((S.draft[it.id] || {}).oldReceivedAt ? 'تم تأكيد الاستلام، دوس حفظ التغييرات' :
          '<div class="rpl-need">' +
            (oldTermOf(it) ? '<div class="rpl-old">الجهاز القديم: <bdi dir="ltr">' + esc(oldTermOf(it)) + '</bdi></div>' : '') +
            '<button class="rep-btn primary rpl-recv" data-act="rpl-receive" data-id="' + esc(it.id) + '" type="button">استلمت الجهاز القديم</button>' +
            '<div class="rpl-hint">الكارت ده استبدال — لازم تأكد إن الجهاز القديم رجع لك قبل ما تقفله.</div>' +
          '</div>')) + '</div>' : '') + dropEmptyKv(viewKv(it));
    if (kindOf(it) === 'new' && dueNote(it)) {
      h += '<div class="due-note">مهلة التركيب: ' + esc(dueNote(it)) +
        (voltRunning(it) ? ' · ' + esc(cdText(it)) : '') + '</div>';
    }
    // القيمة اللي بتتعرض = اللي في المسودة لو فيه تعديل مش متحفظ، وإلا المحفوظ
    var dr0 = S.draft[it.id] || {};
    var showNba = (dr0.needsBank !== undefined) ? !!dr0.needsBank : isNba(it);
    var showTr = (dr0.transfer !== undefined) ? !!dr0.transfer : !!v.transfer;
    if (kindOf(it) !== 'new') {
      h += '<label class="chk"><input type="checkbox" data-draft-bank="' + esc(it.id) + '"' + (showNba ? ' checked' : '') + '>' +
        '<span>NBA <span class="chk-s">Need Bank Approval</span></span></label>';
    }
    h += '<label class="chk chk-tr"><input type="checkbox" data-draft-transfer="' + esc(it.id) + '"' + (showTr ? ' checked' : '') + '>' +
      '<span>تحويل <span class="chk-s">اتحولت لمنطقة أو مهندس تاني</span></span></label>' +
      (showTr ? (S.trAsk === it.id
        ? '<div class="tr-ask">هيشيل الوجهة ويرجّع الكارت ' + esc(kindLabel(kindOf(it))) + '. الإنجاز ووقت الإنجاز هيفضلوا زي ما هما.' +
          '<div class="tr-ask-b"><button class="mini-edit tr-yes" data-act="tr-undo-ok" data-id="' + esc(it.id) + '" type="button">متأكد، ارجعه</button>' +
          '<button class="mini-edit" data-act="tr-undo-no" type="button">إلغاء</button></div></div>'
        : '<button class="mini-edit tr-undo" data-act="tr-undo-ask" data-id="' + esc(it.id) + '" type="button">تراجع عن التحويل</button>') : '') +
      (showTr ? '<label class="fld tr-to"><span>محوّلة إلى</span>' +
        '<input class="in" data-draft-transferto="' + esc(it.id) + '" value="' + esc((dr0.transferTo !== undefined ? dr0.transferTo : v.transferTo) || '') + '" placeholder="اسم المنطقة أو المهندس (اختياري)" dir="auto"></label>' : '');
    if (dirty) {
      h += '<div class="savebar inline"><button class="btn-primary sm" data-act="save-draft" data-id="' + esc(it.id) + '" type="button">حفظ التغييرات</button>' +
        '<span class="save-hint">فيه تغييرات مش متحفظة</span></div>';
    }
    var nbaNow = isNba(it) && kindOf(it) !== 'new';
    // «تم الإنجاز» is the only progress state now: «قيد العمل» and «في الانتظار» are gone.
    // Old items that still carry those states keep showing their label as they are.
    var stList = STATES.filter(function (x) { return x.key === 'done' || x.key === 'cancel'; });
    var stBtns = [];
    if (nbaNow) {
      stBtns.push('<button class="st s-conv" data-act="nba-to-approve" data-id="' + esc(it.id) + '" type="button">تحويل إلى أبروف</button>');
      stBtns.push('<button class="st s-swap" data-act="nba-swapped" data-id="' + esc(it.id) + '" type="button">تم التبديل</button>');
    }
    stList.forEach(function (x) {
      var lbl = x.label;
      if (x.key === 'done' && kindOf(it) === 'new') lbl = 'تم التسليم';
      // كارت متحوّل: الضغط معناه «التحويل خلص» — بيتبعت للجروب فبيتقفل كشغل منجز
      if (x.key === 'done' && v.transfer) lbl = 'تم التحويل';
      stBtns.push('<button class="st s-' + x.key + (st === x.key ? ' on' : '') + '" data-act="draft-state" data-id="' + esc(it.id) + '" data-state="' + x.key + '" type="button">' + esc(lbl) + '</button>');
    });
    var stCols = stBtns.length === 4 ? 2 : Math.max(1, stBtns.length);
    h += '<div class="states" style="grid-template-columns:repeat(' + stCols + ',1fr)">' + stBtns.join('') + '</div>';
    var dstate = (S.draft[it.id] && S.draft[it.id].state !== undefined) ? S.draft[it.id].state : st;
    if (dstate === 'cancel') {
      h += '<div class="cnl-box">' +
        '<div class="cnl-h">سبب الكنسل</div>' +
        '<div class="cnl-chips">' + CANCEL_REASONS.map(function (r) {
          return '<button class="tpl-chip" data-act="cnl-chip" data-id="' + esc(it.id) + '" data-text="' + esc(r) + '" type="button">' + esc(r) + '</button>';
        }).join('') + '</div>' +
        '<input class="in" id="cnl-in" data-draft-cancelreason="' + esc(it.id) + '" value="' + esc((S.draft[it.id] || {}).cancelReason || '') + '" placeholder="سبب قصير للكنسل" autocomplete="off">' +
        (S.cancelNeed === it.id ? '<div class="cnl-need">اكتب سبب قصير قبل ما تحفظ.</div>' : '') +
      '</div>';
    }
    var lg = logList(it);
    h += '<div class="notes">' +
      '<div class="notes-h">سجل الملاحظات' + (lg.length ? ' <span class="log-n">' + lg.length + '</span>' : '') + '</div>' +
      (lg.length
        ? '<div class="log-list">' + lg.map(function (l2) {
            return '<div class="log-i">' +
              '<div class="log-h"><span class="log-t">' + esc(fmtLogTime(l2.at)) + '</span>' +
              '<button class="log-x" type="button" data-act="log-del" data-id="' + esc(it.id) + '" data-log="' + esc(l2.id) + '" aria-label="احذف الملاحظة">\u2715</button></div>' +
              '<div class="log-tx">' + esc(l2.text) + '</div>' +
            '</div>';
          }).join('') + '</div>'
        : '<div class="log-empty">مفيش ملاحظات لسه — أول ملاحظة هتتسجل بوقتها.</div>') +
      '<div class="log-tpl"><span class="log-tpl-h">جاهزة:</span>' + NOTE_TPLS.map(function (tp) {
        return '<button class="tpl-chip" type="button" data-act="log-tpl" data-id="' + esc(it.id) + '" data-text="' + esc(tp) + '">' + esc(tp) + '</button>';
      }).join('') + '</div>' +
      '<div class="log-add">' +
        '<input class="in" id="log-in" placeholder="ضيف ملاحظة…" autocomplete="off">' +
        '<button class="btn-primary sm" type="button" data-act="log-add" data-id="' + esc(it.id) + '">حفظ الملاحظة</button>' +
      '</div>' +
      '<div class="notes-f"><span class="miss">ناقص ' + missingCount(it) + '</span></div>' +
    '</div>';
    h += '<div class="savebar' + (dirty ? ' dirty' : '') + '">' +
      '<button class="btn-primary sm" data-act="save-draft" data-id="' + esc(it.id) + '" type="button">حفظ</button>' +
      (dirty ? '<button class="lnk" data-act="discard-draft" data-id="' + esc(it.id) + '" type="button">تجاهل</button>' : '') +
      '<span class="save-hint">' + (dirty ? 'فيه تغييرات مش متحفظة' : 'مفيش تغييرات') + '</span>' +
    '</div>';
    if (S.warnDirty === it.id) {
      h += '<div class="conf">فيه تغييرات مش متحفظة. تحب تعمل إيه؟' +
        '<button class="btn-primary sm" data-act="save-draft" data-id="' + esc(it.id) + '" type="button">احفظ</button>' +
        '<button class="btn-ghost sm" data-act="discard-draft" data-id="' + esc(it.id) + '" type="button">اخرج من غير حفظ</button>' +
      '</div>';
    }
    if (S.confirmDel === it.id) {
      h += '<div class="conf">تحذف الشركة دي؟' +
        '<button class="btn-danger sm" data-act="del-yes" data-id="' + esc(it.id) + '" type="button">احذف</button>' +
        '<button class="btn-ghost sm" data-act="del-no" type="button">لأ</button>' +
      '</div>';
    }
    if (S.linkShown && S.linkShown.id === it.id) {
      h += '<div class="kn-n"><span>لينك الفولت:</span><input class="in" id="volt-link-out" dir="ltr" readonly value="' + esc(S.linkShown.url) + '"></div>';
    }
    h += '<div class="panel-a">' +
      '<button class="lnk" data-act="copy-volt-link" data-id="' + esc(it.id) + '" type="button">نسخ لينك الفولت</button>' +
      '<button class="lnk danger" data-act="del" data-id="' + esc(it.id) + '" type="button">حذف الشركة</button>' +
    '</div>';
    // الكارت المختصر: الأهم فوق، والباقي جوه «تفاصيل إضافية» مقفولة
    var body = h.slice('<div class="panel">'.length);
    var ph0 = (it.phones || [])[0] || '';
    var waL = waHref(ph0, it), telL = telHref([ph0]);
    var drN = S.draft[it.id] || {};
    var noteVal = (drN.notes !== undefined) ? drN.notes : (v.notes || '');
    var head = '<div class="card-head">' + cardCoHtml(it) + cardChipsHtml(it) +
      '<div class="card-acts">' +
        (telL ? '<button class="card-act ca-wa" data-act="wa-compose" data-id="' + esc(it.id) + '" data-phone="' + esc(ph0) + '" type="button">واتساب</button>' : '') +
        (telL ? '<a class="card-act ca-tel" href="' + esc(telL) + '" data-ct="call" data-cid="' + esc(it.id) + '">اتصال</a>' : '') +
        '<button class="card-act ca-done' + (st === 'done' ? ' on' : '') + '" data-act="draft-state" data-id="' + esc(it.id) + '" data-state="done" type="button">تم الإنجاز</button>' +
        '<button class="card-act ca-edit" data-act="edit" data-id="' + esc(it.id) + '" type="button">تعديل</button>' +
      '</div>' +
      '<div class="card-acts2">' +
        '<button class="card-act2 ca-tr' + ((drN.transfer !== undefined ? !!drN.transfer : !!v.transfer) ? ' on' : '') + '" data-act="card-tr" data-id="' + esc(it.id) + '" type="button">تم التحويل</button>' +
        '<button class="card-act2 ca-nba' + ((drN.needsBank !== undefined ? !!drN.needsBank : isNba(it)) ? ' on' : '') + '" data-act="card-nba" data-id="' + esc(it.id) + '" type="button">NBA</button>' +
        '<button class="card-act2 ca-cn' + (st === 'cancel' ? ' on' : '') + '" data-act="card-cancel" data-id="' + esc(it.id) + '" type="button">كنسل</button>' +
      '</div>' +
      ((S.waCompose && S.waCompose.id === it.id) ? waComposeHtml(it, ph0) : '') +
      '<div class="card-note"><textarea class="in" rows="1" data-draft-notes="' + esc(it.id) + '" data-autosave="' + esc(it.id) + '" placeholder="اكتب ملاحظة… بتتحفظ لوحدها">' + esc(noteVal) + '</textarea>' +
        '<span class="card-note-hint">بتتحفظ لوحدها</span></div>' +
    '</div>';
    return '<div class="panel">' + head + '<details class="kv-wrap"><summary>تفاصيل إضافية (البنك، التاجر، المكان، وقت التسجيل…)</summary>' + body + '</details>' + '</div>';
  }


  /* ---------- ورقة الأرقام: كل رقم بيفتح ليستة الكروت اللي محسوبة فيه ---------- */
  function numsTitle(k, sec) {
    var secLbl = '';
    if (sec) {
      var s2 = HOME_SECTIONS.filter(function (x) { return (x.kind || x.key) === sec || x.key === sec; })[0];
      secLbl = s2 ? s2.label : '';
    }
    if (k === 'open') return secLbl ? ('مفتوح · ' + secLbl) : 'الكروت اللي لسه مفتوحة';
    if (k === 'done') return secLbl ? ('خلصوا · ' + secLbl) : 'الكروت اللي خلصت';
    if (k === 'total') return 'الكروت اللي خلصت في اليوم';
    if (k === 'cancel') return 'الكروت اللي اتكنسلت';
    if (k === 'transfer') return 'الكروت اللي اتحوّلت';
    if (k === 'defer') return 'الكروت اللي اترحّلت';
    return ({ new: 'تراكيب', volt: 'فولت', approve: 'أبروف', remove: 'ريموفال' })[k] || 'الكروت';
  }

  // نفس دوال العدّ اللي بتحسب الأرقام — عشان الليستة تطابق الرقم بالحرف
  function numsList(k, day, sec) {
    var iso = day || selDay();
    if (sec) {
      var s2 = HOME_SECTIONS.filter(function (x) { return (x.kind || x.key) === sec || x.key === sec; })[0];
      if (!s2) return [];
      if (k === 'done') {
        return doneCardsForSection(s2).slice().sort(function (a, b) { return (achAtOf(b) || 0) - (achAtOf(a) || 0); });
      }
      var op = [], seen = {};
      openFor(s2).forEach(function (it) { var rk = cardRefKey(it); if (seen[rk]) return; seen[rk] = 1; op.push(it); });
      return op;
    }
    var dsp = daySummaryParts(iso);
    var list = ((dsp.lists || {})[k] || []).slice();
    if (k === 'open') list.sort(function (a, b) { return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0); });
    return list;
  }

  function numsWhen(it, k) {
    if (!it) return '';
    if (k === 'open') {
      var c = Number(it.createdAt) || 0;
      if (c) return 'مسجل ' + fmtClock(c);
      return String(it.at || '') ? ('مسجل ' + String(it.at)) : '';
    }
    if (k === 'cancel') { var cd = Number(it.cancelAt) || 0; return cd ? ('كنسل ' + fmtClock(cd)) : 'كنسل'; }
    if (k === 'transfer') { var td = Number(it.transferAt) || 0; return td ? ('تحويل ' + fmtClock(td)) : 'تحويل'; }
    if (k === 'defer') { var dd = Number(it.deferredAt) || 0; return dd ? ('ترحيل ' + fmtClock(dd)) : 'ترحيل'; }
    var at = finishAtOf(it);
    if (!at) return '';
    return (isTempDone(it) ? 'خلص مؤقت ' : 'خلص ') + fmtClock(at);
  }

  function numsKindChip(it) {
    var k = kindOf(it);
    var lbl = ({ new: 'تراكيب', volt: 'فولت', approve: 'أبروف', remove: 'ريموفال' })[k] || '';
    return lbl ? '<span class="stchip s-kind k-' + esc(k) + '">' + esc(lbl) + '</span>' : '';
  }

  // شيت بلوك ملخص اليوم: قسمين — تم إنجاز / متبقي
  function daySumLabel(k) {
    if (k === 'cancel') return 'كنسل';
    if (k === 'transfer') return 'تحويل';
    if (k === 'total') return 'الإجمالي';
    var kd = KINDS.filter(function (x) { return x.key === k; })[0];
    return kd ? (kd.short || kd.label) : k;
  }

  function daySumRow(it, k) {
    var ref = String(it.faultNo || it.ref || '').trim();
    var devs = termList(it);
    var sub = '';
    // في «الإجمالي» بنقرا نوع الكارت نفسه
    var kk0 = (k === 'total') ? (it.transfer ? 'transfer' : ((it.state || '') === 'cancel' ? 'cancel' : (isDoneRow(it) ? 'done' : 'left'))) : k;
    if (kk0 === 'transfer') {
      var what = kindOf(it) === 'new' ? ('جهاز' + (devs.length ? ' ' + devs[0] : '')) : (kindLabel(kindOf(it)) + (ref ? ' رقم ' + ref : ''));
      sub = 'حولت ' + what;
    } else if (kk0 === 'cancel') {
      sub = 'كنسل' + (ref ? ' رقم ' + ref : '');
    } else if (kk0 === 'left') {
      sub = 'متبقي';
    } else {
      var at = finishAtOf(it);
      sub = (isTempDone(it) ? 'خلص مؤقت' : 'خلص') + (at ? ' ' + fmtClock(at) : '');
    }
    var isLeft = (kk0 === 'left');
    var chip = isLeft
      ? '<span class="stchip s-bank">متبقي</span>'
      : (kk0 === 'transfer' ? '<span class="stchip s-transfer">تحويل</span>'
        : (kk0 === 'cancel' ? '<span class="stchip s-cancel">كنسل</span>' : '<span class="stchip s-done">خلص</span>'));
    return '<button class="nrow" data-act="nums-open" data-id="' + esc(it.id) + '" data-day="' + esc(String(it.date || '')) + '" type="button">' +
      '<span class="nrow-top">' +
        '<span class="nrow-co" dir="auto">' + esc(dispName(it)) + '</span>' +
        (sub ? '<span class="nrow-when">' + esc(sub) + '</span>' : '') +
      '</span>' +
      '<span class="nrow-bot">' +
        (ref ? '<span class="nrow-ref" dir="ltr">' + esc(ref) + '</span>' : '') +
        (devs.length ? '<span class="nrow-dev" dir="ltr">' + esc(devs.join(' \u00b7 ')) + '</span>' : '') +
        chip +
      '</span>' +
    '</button>';
  }

  function isDoneRow(it) {
    if (!it) return false;
    if (it.transfer) return true;
    if ((it.state || '') === 'cancel') return true;
    return (it.state || '') === 'done' || !!Number(it.convertedAt);
  }

  function viewDaySum() {
    var s2 = S.sheet || {};
    var k = s2.k || 'new';
    var day = s2.day || selDay();
    var list = daySumLists(k, day);
    var done = list.done.slice().sort(sortItems);
    var left = list.left.slice().sort(sortItems);
    var canc = (list.cancel || []).slice().sort(sortItems);
    var trans = (list.transfer || []).slice().sort(sortItems);
    var sec0 = s2.sec || '';
    var totalN = done.length + left.length + canc.length + trans.length;
    var meta;
    if (k === 'cancel') meta = 'اتكنسل ' + arDigits(canc.length || done.length);
    else if (k === 'transfer') meta = 'اتحوّل ' + arDigits(trans.length || done.length);
    else if (k === 'defer') meta = 'اترحّل ' + arDigits(done.length);
    else {
      meta = 'الإجمالي ' + arDigits(totalN) + ' · تم إنجاز ' + arDigits(done.length) + ' · متبقي ' + arDigits(left.length) +
        ' · اتكنسل ' + arDigits(canc.length) +
        (trans.length ? ' · منهم اتحول ' + arDigits(trans.length) : '');
    }
    var sec = function (title, arr, kind2) {
      if (!arr.length) return '';
      return '<div class="ds-h">' + title + ' <span class="stchip s-cnt">' + arDigits(arr.length) + '</span></div>' +
        '<div class="nums-l">' + arr.map(function (it) { return daySumRow(it, kind2); }).join('') + '</div>';
    };
    var h = '<div class="sheet-bg" data-act="sheet-close"></div>' +
      '<div class="sheet sheet-nums" role="dialog" aria-modal="true">' +
        '<div class="sheet-h"><div class="sheet-t">' + esc(daySumLabel(k)) + '</div>' +
          '<button class="ico" data-act="sheet-close" type="button" aria-label="إغلاق">✕</button></div>' +
        '<div class="nums-meta">' + esc(fmtDayLong(day)) + ' \u00b7 ' + esc(meta) + '</div>' +
        '<div class="sheet-b nums-b">';
    if (!done.length && !left.length && !canc.length && !trans.length) {
      h += '<div class="nums-empty">مفيش كروت في البلوك ده النهاردة</div>';
    } else if (sec0 === 'left') {
      h += sec('متبقي', left, k === 'total' ? 'total' : 'left');
    } else if (k === 'cancel' || k === 'transfer' || k === 'defer') {
      h += sec(k === 'cancel' ? 'اتكنسل' : (k === 'transfer' ? 'اتحوّل' : 'اترحّل'),
        k === 'cancel' ? canc : (k === 'transfer' ? trans : done), k);
    } else {
      h += sec('تم إنجاز', done, k === 'total' ? 'total' : 'done');
      h += sec('متبقي', left, k === 'total' ? 'total' : 'left');
      h += sec('اتكنسل', canc, 'cancel');
      h += sec('اتحول', trans, 'transfer');
    }
    h += '</div></div>';
    return h;
  }

  function viewNums() {
    var s2 = S.sheet || {};
    var k = s2.k || 'total';
    var day = s2.day || selDay();
    var sec = s2.sec || '';
    var list = numsList(k, day, sec);
    var h = '<div class="sheet-bg" data-act="sheet-close"></div>' +
      '<div class="sheet sheet-nums" role="dialog" aria-modal="true">' +
        '<div class="sheet-h"><div class="sheet-t">' + esc(numsTitle(k, sec)) + '</div>' +
          '<button class="ico" data-act="sheet-close" type="button" aria-label="إغلاق">✕</button></div>' +
        '<div class="nums-meta">' + esc(fmtDayLong(day)) + ' · ' + esc(cardsLabel(list.length)) + '</div>' +
        '<div class="sheet-b nums-b">';
    if (!list.length) {
      h += '<div class="nums-empty">مفيش كروت في الرقم ده</div>';
    } else {
      h += '<div class="nums-l">' + list.map(function (it) {
        var ref = String(it.faultNo || it.ref || '').trim();
        var devs = termList(it);
        var when = numsWhen(it, k);
        return '<button class="nrow" data-act="nums-open" data-id="' + esc(it.id) + '" data-day="' + esc(day) + '" type="button">' +
          '<span class="nrow-top">' +
            '<span class="nrow-co" dir="auto">' + esc(dispName(it)) + '</span>' +
            (when ? '<span class="nrow-when">' + esc(when) + '</span>' : '') +
          '</span>' +
          '<span class="nrow-bot">' +
            (ref ? '<span class="nrow-ref" dir="ltr">' + esc(ref) + '</span>' : '') +
            (devs.length ? '<span class="nrow-dev" dir="ltr">' + esc(devs.join(' \u00b7 ')) + '</span>' : '<span class="nrow-dev empty">مفيش جهاز</span>') +
            (sec ? '' : numsKindChip(it)) +
          '</span>' +
        '</button>';
      }).join('') + '</div>';
    }
    h += '</div></div>';
    return h;
  }

  function viewSheet() {
    var s = S.sheet;
    if (!s) return '';
    var it = s.mode === 'edit' ? S.items.filter(function (x) { return x.id === s.id; })[0] || {} : {};
    var date = s.mode === 'edit' ? it.date : (s.date || todayISO());
    var kind = s.mode === 'edit' ? kindOf(it) : (s.kind || 'volt');
    var phones = (it.phones || []).join('، ');

    var h = '<div class="sheet-bg" data-act="sheet-close"></div>' +
      '<div class="sheet" role="dialog" aria-modal="true">' +
        '<div class="sheet-h">' +
          '<div class="sheet-t">' + (s.mode === 'edit' ? 'تعديل شركة' : 'شركة جديدة') + '</div>' +
          '<button class="ico" data-act="sheet-close" type="button" aria-label="إغلاق">✕</button>' +
        '</div>' +
        '<form id="item-form" class="sheet-b">';

    h += '<div class="fld"><span>النوع</span><div class="seg">' +
      KINDS.map(function (k) {
        return '<label class="seg-i"><input type="radio" name="kind" value="' + k.key + '"' + (kind === k.key ? ' checked' : '') + (isReplacement(it) ? ' disabled' : '') + '><span>' + esc(k.label) + '</span></label>';
      }).join('') + '</div></div>';

    h += '<label class="rpl-option" id="sheet-replacement"' + (kind === 'new' ? '' : ' hidden') + '>' +
      '<input type="checkbox" name="replacement"' + (isReplacement(it) ? ' checked disabled' : (it.state === 'done' ? ' disabled' : '')) + '>تبديل جهاز</label>';
    h += '<label class="fld"><span>المصدر</span>' +
      '<select class="in sel" name="source">' +
        '<option value="">—</option>' +
        SOURCES.map(function (x) {
          return '<option value="' + x.key + '"' + (String(it.source || '') === x.key ? ' selected' : '') + '>' + esc(x.label) + '</option>';
        }).join('') +
      '</select></label>';

    h += '<label class="fld"><span>اسم التاجر</span>' +
      '<input class="in" name="merchant" value="' + esc(it.merchant || '') + '" placeholder="LEET In MERQAB - BLK 1 MERQAB"></label>' +
      '<label class="fld"><span>الاسم العربي (اختياري)</span><input class="in" name="nameAr" value="' + esc(it.nameAr || arNameOf(it)) + '" dir="auto" placeholder="منجرة الفوز"></label>';

    h += '<div class="fld2">' +
      '<label class="fld"><span>التاريخ</span><input class="in" type="date" name="date" value="' + esc(date) + '"></label>' +
      '<label class="fld"><span>الوقت</span><input class="in" type="time" name="at" value="' + esc(it.at || '') + '"></label>' +
      '</div>';

    h += '<label class="fld"><span>وصل في</span>' +
      '<input class="in" type="datetime-local" name="arrivedAt" value="' + esc(toLocalInput(it.arrivedAt || Date.now())) + '">' +
      '<span class="hint">من هنا بيتحسب عدّاد الـ3 ساعات بتاع الفولت.</span></label>';

    h += '<div class="fld2">' +
      '<label class="fld"><span>رقم الفولت</span><input class="in" name="faultNo" value="' + esc(it.faultNo || '') + '" placeholder="PF-2173" dir="ltr"></label>' +
      '<label class="fld"><span>المرجع</span><input class="in" name="ref" value="' + esc(it.ref || '') + '" placeholder="26009508K" dir="ltr"></label>' +
      '</div>';

    h += '<label class="fld"><span>نوع المشكلة</span><input class="in" name="issue" value="' + esc(it.issue || '') + '" placeholder="Dialing Problem">' +
      '<span class="hint">النوع بيتحدد تلقائي: APPROVED ← أبروف، New Fault ← فولت. تقدر تغيّره من فوق.</span></label>';

    h += '<div class="fld2">' +
      '<label class="fld"><span>حالة العملية</span><input class="in" name="opStatus" value="' + esc(it.opStatus || '') + '" placeholder="APPROVED"></label>' +
      '<label class="fld"><span>الحالة</span><input class="in" name="status" value="' + esc(it.status || '') + '" placeholder="OPEN"></label>' +
      '</div>';

    h += '<label class="fld"><span>رقم التاجر</span><input class="in" name="merchantNo" value="' + esc(it.merchantNo || '') + '" dir="ltr" inputmode="numeric"></label>';

    h += '<label class="fld"><span>وقت انتهاء العمل (آخر وقت نلحق فيه الشركة)</span><input class="in" type="time" name="closeAt" value="' + esc(it.closeAt || '') + '">' +
      '<span class="hint">بتظهر على الكارت كشيبس «يقفل ...» وتساعدك تحدد الأولويات.</span></label>';

    var terms = termList(it);
    h += '<div class="fld"><span>أرقام الأجهزة</span>' +
      '<div class="terms" data-terms>' +
        terms.map(function (t2) {
          return '<span class="term" data-term="' + esc(t2) + '"><bdi dir="ltr">' + esc(t2) + '</bdi>' +
            '<button class="term-x" type="button" data-act="term-del" aria-label="احذف الرقم">\u2715</button></span>';
        }).join('') +
      '</div>' +
      '<div class="term-add">' +
        '<input class="in" id="term-in" dir="ltr" inputmode="numeric" placeholder="ضيف رقم جهاز…">' +
        '<button class="mini-edit" type="button" data-act="term-add">أضف</button>' +
      '</div>' +
      '<span class="hint">الفرم الواحد ممكن يكون فيه أكتر من جهاز — ضيف كل رقم لوحده.</span></div>';

    // رقم الجهاز القديم في طلبات التبديل: بيتسجل عشان يبان جنب الجديد
    h += '<label class="fld"><span>رقم الجهاز القديم (تبديل)</span><input class="in" name="oldTerminal" value="' + esc(it.oldTerminal || '') + '" dir="ltr" inputmode="numeric" placeholder="26233647"></label>';

    h += '<div class="fld2">' +
      '<label class="fld"><span>البنك الراعي</span><input class="in" name="bank" value="' + esc(it.bank || '') + '" dir="ltr"></label>' +
      '<label class="fld"><span>نوع الجهاز</span><input class="in" name="terminalType" value="' + esc(it.terminalType || '') + '" placeholder="PAX A920 PRO SIM" dir="ltr"></label>' +
      '</div>';

    h += '<div class="fld2">' +
      '<label class="fld"><span>شركة الصيانة</span><input class="in" name="maintenance" value="' + esc(it.maintenance || '') + '" placeholder="ITS"></label>' +
      '<label class="fld"><span>الفني</span><input class="in" name="technician" value="' + esc(it.technician || '') + '" placeholder="mohamed.solyman"></label>' +
      '</div>';

    h += '<div class="fld2">' +
      '<label class="fld"><span>اسم المتصل</span><input class="in" name="caller" value="' + esc(it.caller || '') + '"></label>' +
      '<label class="fld"><span>اللغة</span><input class="in" name="lang" value="' + esc(it.lang || '') + '" placeholder="Arabic"></label>' +
      '</div>';

    var phList = splitPhones(it.phones || []);
    h += '<div class="fld"><span>التليفونات</span>' +
      '<div class="terms" data-phones>' +
        phList.map(function (p2) {
          return '<span class="term" data-phone="' + esc(p2) + '"><bdi dir="ltr">' + esc(p2) + '</bdi>' +
            waBtn(p2, it) +
            '<button class="term-x" type="button" data-act="phone-del" aria-label="احذف الرقم">\u2715</button></span>';
        }).join('') +
      '</div>' +
      '<div class="term-add">' +
        '<input class="in" id="phone-in" dir="ltr" inputmode="tel" placeholder="ضيف رقم تليفون…">' +
        '<button class="mini-edit" type="button" data-act="phone-add">أضف</button>' +
      '</div>' +
      '<span class="hint">أول رقم هو اللي بيتصل بيه الزر — وتقدر تدوس على أي رقم في التفاصيل.</span></div>';

    h += '<div class="fld2">' +
      '<label class="fld"><span>مكان التاجر</span><input class="in" name="place" value="' + esc(it.place || '') + '"></label>' +
      '<label class="fld"><span>مكان الجهاز</span><input class="in" name="terminalLoc" value="' + esc(it.terminalLoc || '') + '"></label>' +
      '</div>';

    h += '<label class="fld"><span>الإجراء المتخذ</span><textarea class="in area" name="action" rows="2">' + esc(it.action || '') + '</textarea></label>';
    h += '<label class="fld"><span>المهندس</span><input class="in" name="engineer" value="' + esc(it.engineer || '') + '" placeholder="Engineer Name / Fault Found by Eng"></label>';
    h += '<label class="fld"><span>تم بواسطة</span><input class="in" name="by" value="' + esc(it.by || '') + '" placeholder="YousefY"></label>';

    h += '<div class="sheet-f">' +
        '<button class="btn-primary" type="submit">حفظ</button>' +
        '<button class="btn-ghost" type="button" data-act="sheet-close">إلغاء</button>' +
      '</div>';

    return h + '</form></div>';
  }

  function viewKind() {
    var it = S.items.filter(function (x) { return x.id === S.sheet.id; })[0] || {};
    var cur = kindOf(it);
    return '<div class="sheet-bg" data-act="sheet-close"></div>' +
      '<div class="sheet sheet-sm" role="dialog" aria-modal="true">' +
        '<div class="sheet-h"><div class="sheet-t">نوع الشغل</div>' +
          '<button class="ico" data-act="sheet-close" type="button" aria-label="إغلاق">✕</button></div>' +
        '<div class="sheet-b"><div class="klist">' +
          KINDS.map(function (k) {
            return '<button class="kopt g-' + k.key + (k.key === cur ? ' on' : '') + '" data-act="set-kind" data-kind="' + k.key + '" type="button">' +
              '<span class="dot"></span>' + esc(k.label) + '</button>';
          }).join('') +
        '</div></div>' +
      '</div>';
  }

  function viewNewDay() {
    return '<div class="sheet-bg" data-act="sheet-close"></div>' +
      '<div class="sheet sheet-sm" role="dialog" aria-modal="true">' +
        '<div class="sheet-h"><div class="sheet-t">يوم جديد</div>' +
          '<button class="ico" data-act="sheet-close" type="button" aria-label="إغلاق">✕</button></div>' +
        '<form id="day-form" class="sheet-b">' +
          '<label class="fld"><span>التاريخ</span><input class="in" type="date" name="date" value="' + esc(todayISO()) + '" required></label>' +
          '<div class="sheet-f">' +
            '<button class="btn-primary" type="submit">كمّل</button>' +
            '<button class="btn-ghost" type="button" data-act="sheet-close">إلغاء</button>' +
          '</div>' +
        '</form>' +
      '</div>';
  }

  function renderSheet() {
    var host = document.getElementById('sheet-host');
    if (!host) return;
    if (!S.sheet && S.pwAsk) { host.innerHTML = viewPwAsk(); return; }
    if (!S.sheet) { host.innerHTML = ''; return; }
    host.innerHTML = S.sheet.mode === 'nums' ? viewNums()
      : S.sheet.mode === 'nbalog' ? viewNbaLog()
      : S.sheet.mode === 'pastelink' ? viewPasteLink()
      : S.sheet.mode === 'daysum' ? viewDaySum()
      : S.sheet.mode === 'pw' ? viewPwAsk()
      : S.sheet.mode === 'newday' ? viewNewDay()
      : (S.sheet.mode === 'kind' ? viewKind() : viewSheet());
    var issueEl = host.querySelector('input[name="issue"]');
    var radios = host.querySelectorAll('input[name="kind"]');
    if (issueEl && radios.length) {
      var manual = (S.sheet && S.sheet.mode === 'edit');
      var syncReplacement = function () {
        var r = host.querySelector('input[name="kind"]:checked');
        var opt = host.querySelector('#sheet-replacement');
        if (opt) opt.hidden = !r || r.value !== 'new';
      };
      Array.prototype.forEach.call(radios, function (r) {
        r.addEventListener('change', function () { manual = true; syncReplacement(); });
      });
      var opEl = host.querySelector('input[name="opStatus"]');
      var apply = function () {
        if (manual) return;
        var g = guessKind({ issue: issueEl.value, opStatus: opEl ? opEl.value : '' });
        if (!g) return;
        Array.prototype.forEach.call(radios, function (r) { r.checked = (r.value === g); });
        syncReplacement();
      };
      issueEl.addEventListener('input', apply);
      if (opEl) opEl.addEventListener('input', apply);
    }

    var first = host.querySelector('input, textarea');
    if (first && window.innerWidth > 700) first.focus();
  }

  /* ---------- boot ---------- */

  document.addEventListener('visibilitychange', function () {
    if (!S.lock || !S.lock.on) return;
    var lto = String(S.lock.timeout);
    if (lto === 'off') return;
    if (document.visibilityState === 'hidden') { S.hiddenAt = Date.now(); return; }
    // من غير خفاء مسجّل مفيش قفل — عشان مايقفلش من نفسه بعد الفتح
    if (!S.hiddenAt) return;
    var ms = lto === '0' ? 0 : Number(lto) * 60000;
    if (Date.now() - S.hiddenAt >= ms) { S.hiddenAt = 0; S.locked = true; S.lockPinMode = false; S.bioAutoTried = false; render(); }
  });
  // Enter في خانة الرقم = افتح
  document.addEventListener('keydown', function (e) {
    if (!(S.lock && S.lock.on && S.locked)) return;
    if (e.key !== 'Enter') return;
    var el = document.getElementById('lock-pin');
    if (!el || el !== document.activeElement) return;
    e.preventDefault();
    var b = document.querySelector('[data-act=lock-open]');
    if (b) b.click();
  });
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__bip = e;
    render();
  });
  window.addEventListener('hashchange', function () { render(); });

  function boot() {
    if (DEMO) { demoBoot(); return; }
    S.status = 'loading';
    render();
    storeLoad().then(function (rec) {
      applyRecord(rec);
      applyTheme();
      // ترحيل قايمة NBA لوحده لليوم الجديد (بيحصل ١٢ بالليل حتى لو التطبيق كان مقفول)
      nbaAutoCarry(false);
      armNbaMidnight();
      checkRem22();
      try { setInterval(checkRem22, 60000); } catch (e) {}
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) nbaDayTick();
        if (!document.hidden) checkRem22();
      });
      S.status = 'ready';
      // هل الجهاز/المتصفح بيدعم بصمة؟ (بيتحكم في زرار التفعيل وفي نص شاشة القفل)
      bioCheck().then(function (v) { S.bioOk = !!v; S.bioUvpaa = !!v; if (S.status === 'ready') render(); })
        .catch(function () { S.bioOk = false; S.bioUvpaa = false; });
      // التنبيهات القديمة المتكدسة بتتشال نهائيًا
      S.notifs = [];
      pushAlertsToApp();
      S.pending = readImport();
      // مسار طوارئ: ?unlock=1 بيطفي القفل ويفتح على طول
      if (/[?&]unlock=1/.test(String(location.search || ''))) {
        S.lock = { on: false, hash: '', hash2: '', salt: '', timeout: 5 };
        S.locked = false; S.lockPinMode = false;
        try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
        storeSave().catch(function () {});
        S.notice = 'القفل اتطفي — تقدر تشغله تاني من الإعدادات.';
      }
      S.linkAdd = readLinkAdd();
      if (!S.linkAdd && S.linkErr) {
        S.notice = 'اللينك اللي فتحته فيه بيانات مش متقرية — ابعتلي اللينك تاني كامل زي ما هو.';
      }
      applyNewLink();
      readSharedPayload().then(function (sp) { if (sp) applyShareLink(sp); }).catch(function () {});
      S.noteAdd = readNoteAdd();
      // الحمولة بتتقري من الـ # وبعدها بنشيلها من العنوان فورًا
      if (S.linkAdd || S.noteAdd) cleanAddUrl();
      // نفس الصفحة مفتوحة واللينك اتفتح من غير إعادة تحميل
      window.addEventListener('hashchange', function () {
        if (applyNewLink()) return;
        var la = readLinkAdd(), na = la ? null : readNoteAdd();
        if (!la && !na) return;
        if (la) S.linkAdd = la; else S.noteAdd = na;
        cleanAddUrl();
        render();
      });
      render();
      // مصغّرات دليل التسليم بتتقري بعد ما الشاشة تظهر — من غير ما تعطّل الفتح
      setTimeout(function () {
        proofLoadThumbs().then(function (n) { if (n) render(); }).catch(function () {});
      }, 60);
      setTimeout(checkDangerNotifications, 1500);
      setTimeout(checkWeeklySummary, 2600);
      setTimeout(checkAutoBackup, 3200);
      setTimeout(checkMorningLate, 4000);
    }).catch(function (e) {
      try { console.error('BOOTERR', (e && (e.message || String(e))) || '', (e && e.stack) || ''); } catch (_) {}
      S.status = 'error';
      S.error = 'مش عارف أفتح بيانات الجهاز. جرّب تحديث الصفحة.';
      render();
    });
  }

  function demoBoot() {
    S.status = 'ready';
    var at = function (d, t) { return parseKwt(d, t); };
    S.items = [
      normalize({ kind: 'volt', source: 'knet', ref: '26009516K', date: '2026-12-13', at: '12:43',
        merchant: 'A ONE MARBLE COMPANY In AMGHARA AMGHARA', merchantNo: '884582001', terminal: '26204147',
        bank: 'KFH', issue: 'Power Problem', caller: 'safwat', phones: ['66569018'], lang: 'English',
        terminalLoc: 'at shuwaikh', by: 'YousefY', arrivedAt: at('2026-12-13', '12:43') }, '2026-12-13'),
      normalize({ kind: 'remove', source: 'nbk', ref: '015504', date: '2026-12-13', at: '11:11',
        merchant: 'ALMASAR CO FOR RETAIL SALE OF STATIONERY OFFICE SU', place: 'SHUWAIKH IND 1',
        merchantNo: '106261001', terminal: '23289155', bank: 'CBK', issue: 'Accepted POS Removal',
        caller: 'any', phones: ['99685261'],
        notes: 'Removal Type: Collect from Merchant · Remove Terminals: 1 · Bank Comment: ticket 6438022',
        arrivedAt: at('2026-12-13', '11:11') }, '2026-12-13'),
      normalize({ kind: 'volt', source: 'knet', ref: '26009508K', date: '2026-12-13', at: '09:31',
        merchant: 'LEET In MERQAB - BLK 1 MERQAB', merchantNo: '37150501', terminal: '27221453',
        bank: 'BBYN', issue: 'Dialing Problem', caller: 'Abdulrahman', phones: ['97779653', '67787675'],
        lang: 'English', by: 'YousefY', arrivedAt: at('2026-12-13', '09:31') }, '2026-12-13'),
      normalize({ kind: 'approve', source: 'knet', ref: '260227971', date: '2026-12-13', at: '09:08',
        merchant: 'OPT COFFEE RESTAURANT In KUWAIT FREE TRADE ZONE KUWAIT FREE T', merchantNo: '128852001',
        terminal: '25251307', bank: 'KFH', issue: 'Power Problem, APPROVED, CHARGE BASE', caller: 'mohammed',
        phones: ['98059108'], lang: 'Arabic', by: 'salmans', state: 'done', arrivedAt: at('2026-12-13', '09:08') }, '2026-12-13'),
      normalize({ kind: 'approve', source: 'nbk', faultNo: 'PF-2173', date: '2026-12-08', at: '12:06',
        merchant: 'stc - CMM', place: 'منطقة الشويخ الحرة', terminal: '23265595', merchantNo: '119950059',
        bank: 'NBK', issue: 'Dialing Problem', phones: ['50466777'], technician: 'mohamed.solyman',
        maintenance: 'ITS', terminalType: 'PAX A920 PRO SIM', status: 'OPEN', opStatus: 'APPROVED',
        state: 'done', notes: 'العميل رفض استلام الأبروف', arrivedAt: at('2026-12-08', '12:06') }, '2026-12-08'),
      normalize({ kind: 'approve', source: 'nbk', faultNo: 'PF-2186', date: '2026-12-08', at: '16:48',
        merchant: 'STC channels', place: 'السالمية', terminal: '23267045', merchantNo: '119950080',
        bank: 'NBK', issue: 'Dialing Problem', phones: ['50466777'], technician: 'mohamed.solyman',
        maintenance: 'ITS', terminalType: 'PAX A920 PRO SIM', status: 'OPEN', opStatus: 'APPROVED',
        state: 'done', notes: 'العميل رفض استلام الأبروف', arrivedAt: at('2026-12-08', '16:48') }, '2026-12-08'),
      normalize({ kind: 'approve', source: 'nbk', faultNo: 'PF-2187', date: '2026-12-08', at: '16:50',
        merchant: 'STC - Sales', place: 'مجمع اولومبيا - برج اس تي سي', terminal: '23260127',
        bank: 'NBK', issue: 'Dialing Problem', phones: ['50466777'], technician: 'mohamed.solyman',
        maintenance: 'ITS', terminalType: 'PAX A920 PRO SIM', status: 'OPEN', opStatus: 'APPROVED',
        state: 'done', notes: 'العميل رفض استلام الأبروف', arrivedAt: at('2026-12-08', '16:50') }, '2026-12-08')
    ];
    S.pending = readImport();
    render();
    setTimeout(checkDangerNotifications, 1200);
  }

  /* ---------- events ---------- */

  document.addEventListener('input', function (e) {
    var t = e.target;
    var srField = t && t.getAttribute && t.getAttribute('data-review-field');
    if (srField && S.shiftReview && S.shiftReview.draft) { S.shiftReview.draft[srField] = t.value; return; }

    if (!t || !t.id) return;
    if (t.id === 'qk-replacement' && S.quickDraft) { S.quickDraft.replacement = t.checked; return; }
    if (t.id === 'wa-text' && S.waCompose) { S.waCompose.text = t.value; return; }
    var qFields = {'qk-name':'name','qk-namear':'nameAr','qk-bank':'bank','qk-phone':'phones','qk-ref':'ref','qk-date':'date','qk-term':'terminals'};
    var field = qFields[t.id];
    if (field && S.quickDraft) S.quickDraft[field] = t.value;
    if (field && S.quickDraft && S.quickDraft.review && S.quickDraft.review[field]) {
      delete S.quickDraft.review[field];
      var rvB = document.querySelector('.rv-badge[data-rv="' + field + '"]');
      if (rvB) rvB.parentNode.removeChild(rvB);
    }
    if (S.quickPhoto && S.quickPhoto.status === 'ready' && (field === 'name' || field === 'terminals')) {
      var kpStatus = document.getElementById('kp-status');
      if (kpStatus) kpStatus.textContent = quickPhotoMessage(S.quickDraft || {},S.quickPhoto);
      if ((field === 'terminals' && S.quickErrField === 'terminal') || (field === 'name' && S.quickErrField === 'name')) {
        var errBox = document.getElementById(field === 'terminals' ? 'qk-term-err' : 'qk-err');
        if (errBox) errBox.textContent = '';
        S.quickErr = ''; S.quickErrField = ''; t.classList.remove('bad');
      }
    }
    if (field === 'name' && S.quickDraft) {
      var arEl = document.getElementById('qk-namear');
      var sug = arSuggest({ name: t.value, merchantNo: (S.quickDraft.merchantNo || ''), terminals: (S.quickDraft.terminals || ''), ref: (S.quickDraft.ref || '') });
      // الاقتراح بيظهر بس لو الخانة فاضية أو فيها اقتراح قديم — مش فوق حاجة هو كتبها
      if (sug.ar && arEl && (!arEl.value || S.quickDraft.nameArSuggested)) {
        arEl.value = sug.ar;
        S.quickDraft.nameAr = sug.ar;
        S.quickDraft.nameArSuggested = true;
        var lbl = arEl.parentNode && arEl.parentNode.querySelector('.ar-sug');
        if (!lbl && arEl.parentNode) {
          var sp = document.createElement('span'); sp.className = 'ar-sug'; sp.textContent = 'اقتراح';
          var head = arEl.parentNode.querySelector('span');
          if (head) head.appendChild(sp);
        }
      }
    }
    if (field === 'nameAr' && S.quickDraft) { S.quickDraft.nameArSuggested = false; }
    if (field === 'name' || field === 'bank') {
      if (S.quickDraft) S.quickDraft[field + 'Edited'] = true;
    }
    if (t.id === 'qk-term') {
      var d = S.quickDraft || (S.quickDraft = {});
      d.terminals = t.value;
      var th = termHistory(t.value);
      var hk = th && rawKindOf(th);
      [['name','qk-name','merchant'],['bank','qk-bank','bank']].forEach(function (f) {
        var el = document.getElementById(f[1]);
        if (!el || d[f[0] + 'Edited'] || (el.value && !d[f[0] + 'Auto'])) return;
        d[f[0]] = el.value = th ? (th[f[2]] || '') : '';
        d[f[0] + 'Auto'] = !!th;
      });
      if (!d.kindEdited) {
        d.originalKind = d.originalKind || d.kind || 'volt';
        d.kind = hk || d.originalKind;
        var optR = document.getElementById('quick-replacement');
        if (optR) optR.hidden = d.kind !== 'new';
        document.querySelectorAll('[data-act="quick-kind"]').forEach(function (b) {
          b.classList.toggle('on', b.getAttribute('data-kind') === d.kind);
        });
      }
      d.fromHistory = th ? ('من آخر مرة: ' + (th.merchant || '') + ' · ' + kindLabel(hk) + (th.bank ? ' · ' + th.bank : '') + ' · ' + fmtDayShort(th.date)) : '';
      var hint = document.getElementById('qk-from');
      if (hint) { hint.hidden = !d.fromHistory; hint.textContent = d.fromHistory; }
      return;
    }
    if (t.id === 'qk-name') {
      var er = document.getElementById('qk-err');
      if (er && er.textContent) { er.textContent = ''; S.quickErr = ''; t.classList.remove('bad'); }
    }
    if (t.id === 'qk-date') {
      var lb = document.getElementById('qk-date-lbl');
      var v = String(t.value || '');
      if (lb) lb.textContent = v ? (fmtDayShort(v) + ' ' + v.slice(0, 4)) : '';
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && (t.id === 'kp-file' || t.id === 'kp-file-top' || t.id === 'kp-file-scan')) {
      var topPhoto = t.files && t.files[0];
      if ((t.id === 'kp-file-top' || t.id === 'kp-file-scan') && !S.quickOpen) {
        S.quickOpen = true; S.quickErr = ''; S.quickErrField = '';
        S.quickDraft = S.quickDraft || { kind: (S.tab === 'all' || S.tab === 'bank' || S.tab === 'wait') ? 'volt' : S.tab, date: selDay() };
      }
      if (topPhoto) quickPhotoFromFile(topPhoto);
      return;
    }
    if (t && t.id === 'proof-file') {
      var pf = t.files && t.files[0], pid = S.proofTarget;
      t.value = '';
      S.proofTarget = '';
      if (pf && pid) proofTake(pf, pid);
      return;
    }
    if (!t || t.id !== 'bk-file') return;
    var f = t.files && t.files[0];
    t.value = '';
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var obj = null;
      try { obj = JSON.parse(String(rd.result || '')); } catch (err) { obj = null; }
      if (obj && obj.kind === 'knet-backup-enc') { S.pwAsk = { mode: 'dec', obj: obj }; S.sheet = { mode: 'pw' }; renderSheet(); return; }
      var parsed = parseBackup(obj);
      if (!parsed) { toast('الملف ده مش نسخة صالحة'); return; }
      S.restore = parsed;
      S.notice = '';
      render();
    };
    rd.onerror = function () { toast('مش عارف أقرا الملف'); };
    rd.readAsText(f);
  });

  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.id === 'day-form') {
      e.preventDefault();
      var d = String(new FormData(f).get('date') || todayISO());
      S.sheet = { mode: 'add', date: d, kind: 'volt' };
      renderSheet();
      return;
    }

    if (f.id === 'item-form') {
      e.preventDefault();
      var v = new FormData(f);
      var obj = { kind: String(v.get('kind') || 'volt'), merchant: String(v.get('merchant') || '').trim(), nameAr: String(v.get('nameAr') || '').trim() };
      FIELDS.forEach(function (fl) { obj[fl.key] = String(v.get(fl.key) || '').trim(); });
      var editCur = (S.sheet && S.sheet.mode === 'edit')
        ? S.items.filter(function (x) { return x.id === S.sheet.id; })[0] || null : null;
      if (isReplacement(editCur)) { obj.kind = 'new'; obj.replacement = true; }
      else if (obj.kind === 'new' && (!editCur || editCur.state !== 'done') && v.get('replacement')) obj.replacement = true;
      obj.date = String(v.get('date') || (editCur && editCur.date) || todayISO());
      if (!obj.at && editCur && editCur.at) obj.at = String(editCur.at);
      if (!obj.at && !editCur) { obj.at = hhmm(Date.now()); obj.atAuto = true; }
      var arrIn = fromLocalInput(String(v.get('arrivedAt') || ''));
      obj.arrivedAt = arrIn || (editCur && Number(editCur.arrivedAt)) || Date.now();
      if (editCur) {
        var atChanged = String(obj.date) !== String(editCur.date || '') ||
          String(obj.at || '') !== String(editCur.at || '');
        var arrChanged = !!arrIn && Math.abs(arrIn - Number(editCur.arrivedAt || 0)) > 60000;
        obj.atManual = arrChanged ? false : (atChanged ? true : !!editCur.atManual);
      }
      var ph = f.querySelector('[data-phones]');
      obj.phones = ph ? Array.prototype.map.call(ph.querySelectorAll('.term'), function (x) { return x.getAttribute('data-phone') || ''; }).filter(Boolean) : splitPhones(String(v.get('phones') || ''));
      var th = f.querySelector('[data-terms]');
      var terms = th ? Array.prototype.map.call(th.querySelectorAll('.term'), function (x) { return x.getAttribute('data-term') || ''; }).filter(Boolean) : [];
      obj.terminals = terms;
      obj.terminal = terms[0] || '';
      obj.oldTerminal = normTerm(String(v.get('oldTerminal') || ''));
      obj.closeAt = normClock(String(v.get('closeAt') || ''));
      var sheet = S.sheet;
      S.sheet = null;
      var p;
      if (sheet.mode === 'edit') {
        obj.clockAt = (editCur && Number(editCur.clockAt)) || 0;
        if (editCur && kindOf(editCur) !== obj.kind) { obj.clockAt = Date.now(); obj.convertedAt = Date.now(); clearDeadlineNotices(editCur); }
        if (!obj.clockAt && editCur) obj.clockAt = Number(editCur.createdAt) || 0;
        p = updateItem(sheet.id, obj);
      } else {
        obj.id = uid(); obj.createdAt = Date.now(); obj.clockAt = obj.createdAt;
        obj.originType = obj.kind; obj.originDate = obj.date;
        p = addItems([obj]);
      }
      render();
      p && p.catch(function () {});
      return;
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var dfr = t.getAttribute && t.getAttribute('data-draft-defer');
    if (dfr) {
      var dd2 = S.draft[dfr] || (S.draft[dfr] = {});
      dd2.defer = t.value;
      var it2 = S.items.filter(function (x) { return x.id === dfr; })[0];
      var dirty2 = !!(it2 && draftPatch(it2));
      var panel2 = t.closest ? t.closest('.panel') : null;
      if (panel2) {
        var bar2 = panel2.querySelector('.savebar');
        if (bar2) bar2.classList.toggle('dirty', dirty2);
        var hint2 = panel2.querySelector('.save-hint');
        if (hint2) hint2.textContent = dirty2 ? 'فيه تغييرات مش متحفظة' : 'مفيش تغييرات';
      }
      return;
    }
    if (t.id === 'monthpick') {
      if (t.value) { S.month = t.value; render(); }
      return;
    }
    if (t.id === 'daypick') {
      if (t.value) { S.dayRep = t.value; render(); }
      return;
    }
    if (t.id === 'pltext') { S.pasteLinkText = t.value; return; }
    if (t.id === 'q') {
      S.q = t.value;
      render();
      var el = document.getElementById('q');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      return;
    }
    var rnid = t.getAttribute('data-draft-cancelreason');
    if (rnid) {
      var rd = S.draft[rnid] || (S.draft[rnid] = {});
      rd.cancelReason = t.value;
      if (S.cancelNeed === rnid && String(t.value).trim()) S.cancelNeed = '';
      return;
    }
    var asId = t.getAttribute && t.getAttribute('data-autosave');
    if (asId) {
      clearTimeout(S._asT);
      S._asT = setTimeout(function () {
        var pan = document.querySelector('.panel');
        var btn = pan ? pan.querySelector('[data-act="save-draft"][data-id="' + asId + '"]') : null;
        if (btn) btn.click();
      }, 900);
    }
    var nid = t.getAttribute('data-draft-notes');
    if (!nid) return;
    var d = S.draft[nid] || (S.draft[nid] = {});
    d.notes = t.value;
    var it = S.items.filter(function (x) { return x.id === nid; })[0];
    var dirty = !!(it && draftPatch(it));
    var panel = t.closest ? t.closest('.panel') : null;
    if (panel) {
      var bar = panel.querySelector('.savebar');
      if (bar) bar.classList.toggle('dirty', dirty);
      var hint = panel.querySelector('.save-hint');
      if (hint) hint.textContent = dirty ? 'فيه تغييرات مش متحفظة' : 'مفيش تغييرات';
    }
  });

  // iOS: لو الـ change ماجاش، القيمة تتطبق بعد آخر حركة في التقويم
  var _calDeb = 0;
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.id) return;
    if (t.id !== 'datepick' && t.id !== 'repdate' && t.id !== 'daypick') return;
    var v = t.value || '';
    clearTimeout(_calDeb);
    _calDeb = setTimeout(function () {
      if (!v) return;
      if (t.id === 'datepick') { S.viewDate = v; S.q = ''; S.report = false; }
      else if (t.id === 'repdate') { S.repDate = v; S.repOpenId = null; S.repSel = {}; }
      else { S.dayRep = v; }
      render();
    }, 450);
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.id === 'imptext') { S.importText = t.value || ''; return; }
    if (t && (t.id === 'wdate' || t.id === 'wstart' || t.id === 'wend')) {
      S.wform = S.wform || { date: todayISO(), start: '', end: '' };
      if (t.id === 'wdate') S.wform.date = t.value || todayISO();
      else if (t.id === 'wstart') S.wform.start = t.value || '';
      else S.wform.end = t.value || '';
      return;
    }
    if (t && t.id === 'repdate') {
      S.repDate = t.value || todayISO();
      S.repOpenId = null;
      S.repSel = {};
      try { t.blur(); } catch (e2) {}
      render(); return;
    }
    if (t && t.id === 'datepick') {
      S.viewDate = t.value || '';
      S.q = '';
      S.report = false;
      try { t.blur(); } catch (e3) {}
      render(); return;
    }
    var tid = t && t.getAttribute && t.getAttribute('data-draft-transfer');
    if (tid) {
      var dt2 = S.draft[tid] || (S.draft[tid] = {});
      dt2.transfer = !!t.checked;
      if (!dt2.transfer) dt2.transferTo = '';
      render();
      return;
    }
    var ddf = t && t.getAttribute && t.getAttribute('data-defer-date');
    if (ddf && t.value) {
      var dfItem = S.items.filter(function (x) { return x.id === ddf; })[0];
      if (dfItem) deferCard(dfItem, String(t.value));
      return;
    }
    var tcl = t && t.getAttribute && t.getAttribute('data-draft-closeat');
    if (tcl) {
      var dtc = S.draft[tcl] || (S.draft[tcl] = {});
      dtc.closeAt = normClock(t.value);
      var panc = (t.closest ? t.closest('.panel') : null);
      if (panc) { var sbc = panc.querySelector('.savebar'); if (sbc) sbc.classList.add('dirty'); }
      return;
    }
    var tto = t && t.getAttribute && t.getAttribute('data-draft-transferto');
    if (tto) {
      var dt3 = S.draft[tto] || (S.draft[tto] = {});
      dt3.transferTo = t.value;
      dt3.transfer = true;
      var pan3 = (t.closest ? t.closest('.panel') : null);
      if (pan3) { var sb3 = pan3.querySelector('.savebar'); if (sb3) sb3.classList.add('dirty'); }
      return;
    }
    var rid = t && t.getAttribute && t.getAttribute('data-draft-bank');
    if (rid) {
      var dr = S.draft[rid] || (S.draft[rid] = {});
      dr.needsBank = !!t.checked;
      render();
      return;
    }
    if (t && t.name === 'caldate') {
      S.calDate = t.value || todayISO();
      render();
    }
  });

  document.addEventListener('click', function (e) {
    var ct = e.target && e.target.closest ? e.target.closest('a[data-ct][data-cid]') : null;
    if (ct) {
      var cid = ct.getAttribute('data-cid'), ck = ct.getAttribute('data-ct');
      var chref = ct.getAttribute('href') || '';
      if (chref.indexOf('tel:') === 0) {
        // المكالمة بتفتح تطبيق التليفون: نسجل الأول وبعدين نفتح
        e.preventDefault();
        bumpContact(cid, ck);
        setTimeout(function () { try { location.href = chref; } catch (err) {} }, 80);
      } else {
        // واتساب بيفتح تاب تاني والصفحة بتفضل، فالعدّاد يتسجل على طول
        bumpContact(cid, ck);
        if (ck === 'wa') logWhatsApp(cid);
      }
    }
    var t = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t) return;
    var act = t.getAttribute('data-act');
    if (act === 'wa-card') {
      var wid = t.getAttribute('data-id');
      var wit = S.items.filter(function (x) { return x.id === wid; })[0];
      if (!wit) return;
      var whref = waHref((wit.phones || [])[0], wit);
      if (!whref) return;
      e.preventDefault();
      e.stopPropagation();
      bumpContact(wid, 'wa');
      logWhatsApp(wid);
      try { window.open(whref, '_blank', 'noopener'); } catch (errW) {}
      return;
    }
    if (act === 'out') {
      var oid = t.getAttribute('data-id'), ok = t.getAttribute('data-out');
      var oit = S.items.filter(function (x) { return x.id === oid; })[0];
      var okd = OUT_KINDS.filter(function (x) { return x.k === ok; })[0];
      if (!oit || !okd) return;
      var oc = (oit.out && oit.out[ok]) || { n: 0, last: 0 };
      var nout = {
        noreply: Object.assign({}, (oit.out && oit.out.noreply) || { n: 0, last: 0 }),
        off: Object.assign({}, (oit.out && oit.out.off) || { n: 0, last: 0 }),
        loc: Object.assign({}, (oit.out && oit.out.loc) || { n: 0, last: 0 })
      };
      nout[ok] = { n: (Number(oc.n) || 0) + 1, last: Date.now() };
      var nlogs = (oit.logs || []).slice();
      nlogs.push({ id: uid(), at: Date.now(), text: okd.log });
      updateItem(oid, { out: nout, logs: nlogs }).then(function () {
        toast(okd.log);
        render();
      }).catch(function () {});
      return;
    }
    var dayReviewActions = { 'day-copy':'نسخ التقرير', 'day-img':'مشاركة كصورة', 'rep-page-copy':'نسخ النص',
      'rep-page-img':'مشاركة كصورة', 'rep-page-share':'مشاركة', 'rep-page-email':'إرسال بالإيميل',
      'report-copy':'نسخ التقرير', 'report-tg':'مشاركة التقرير' };
    if (dayReviewActions[act]) {
      var rrDay = readReportRoute();
      var date = act.indexOf('day-') === 0 ? (S.dayRep || todayISO()) : (rrDay ? rrDay.date : (S.repDate || S.viewDate || todayISO()));
      S.shiftReview = { action: act, label: dayReviewActions[act], iso: date };
      render(); return;
    }
    if (act === 'review-back') {
      if (S.shiftReview && S.shiftReview.editId) { S.shiftReview.editId = null; S.shiftReview.draft = null; }
      else S.shiftReview = null;
      render(); return;
    }
    if (act === 'review-edit' && S.shiftReview) {
      S.shiftReview.editId = t.getAttribute('data-id'); S.shiftReview.draft = {};
      render(); return;
    }
    if (act === 'review-save' && S.shiftReview && S.shiftReview.editId) {
      var sr = S.shiftReview;
      var orig = S.items.find(function (x) { return x.id === sr.editId; });
      if (!orig) return;
      var patch = {}, d = sr.draft || {};
      if ('ref' in d) {
        if (orig.faultNo) { patch.faultNo = d.ref.trim(); if (orig.ref === orig.faultNo) patch.ref = patch.faultNo; }
        else patch.ref = d.ref.trim();
      }
      if ('bank' in d) patch.bank = d.bank.trim();
      if ('notes' in d) {
        patch.notes = d.notes.trim();
        if (patch.notes && patch.notes !== String(orig.notes || '').trim() && Array.isArray(orig.logs) && orig.logs.length) {
          patch.logs = logList(orig).concat([{ id: uid(), at: Date.now(), text: patch.notes }]);
        }
      }
      if ('terminals' in d) { patch.terminals = termList({ terminals: d.terminals }); patch.terminal = patch.terminals[0] || ''; }
      if (!Object.keys(patch).length) { sr.editId = null; render(); return; }
      t.disabled = true;
      updateItem(orig.id, patch).then(function () { sr.editId = null; sr.draft = null; render(); }).catch(function () { toast('مش عارف أحفظ التعديل.'); });
      return;
    }
    if (act === 'review-go') {
      if (!S.shiftReview || S.shiftReview.editId) return;
      act = S.shiftReview.action;
      S.shiftReview = null;
      render();
    }


    var NAV = { open: 1, 'open-kid': 1, tab: 1, add: 1, edit: 1, newday: 1, calday: 1, 'nums-open': 1 };
    if (NAV[act]) {
      var dl = dirtyItems();
      if (dl.length) { S.warnDirty = dl[0].id; render(); return; }
    }

    if (act === 'backup') { doBackup(); return; }
    if (act === 'save-contact') {
      var scIt = S.items.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0];
      if (scIt) saveContactVcf(scIt);
      return;
    }
    if (act === 'cnt-help') { S.cntHelp = true; render(); return; }
    if (act === 'cnt-help-close') { S.cntHelp = false; render(); return; }
    if (act === 'done-mini') {
      var dmk = t.getAttribute('data-key') || '';
      S.doneOpen[dmk] = (S.doneOpen[dmk] === false);
      render();
      return;
    }
    if (act === 'defer-open') {
      var dOp = S.items.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0];
      if (!dOp) return;
      S.tab = 'all';
      S.viewDate = String(dOp.date || '') === todayISO() ? '' : String(dOp.date || '');
      S.openId = dOp.id;
      S.openChildId = null;
      render();
      return;
    }
    if (act === 'nc-open') {
      S.tab = 'all'; S.viewDate = ''; S.report = false; S.dayRep = ''; S.month = ''; S.wsum = ''; S.q = '';
      render();
      var ncEl = document.getElementById('nc-host');
      if (ncEl) { try { ncEl.scrollIntoView({ block: 'center' }); } catch (e) {} }
      return;
    }
    if (act === 'nc-ack') { ackNotice(t.getAttribute('data-id')); return; }
    if (act === 'cancel-open') {
      var cOp = S.items.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0];
      if (!cOp) return;
      S.openId = (S.openId === cOp.id) ? null : cOp.id;
      S.openChildId = null;
      render();
      return;
    }
    if (act === 'cancel-return-all') { S.confirmReturnAll = true; render(); return; }
    if (act === 'cancel-return-all-no') { S.confirmReturnAll = false; render(); return; }
    if (act === 'cancel-return-all-yes') { cancelReturnAll(); return; }
    if (act === 'cancel-returned') {
      var cRt = S.items.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0];
      if (cRt) cancelReturned(cRt);
      return;
    }
    if (act === 'defer-all-ask') { S.deferAllAsk = true; render(); return; }
    if (act === 'defer-all-no') { S.deferAllAsk = null; render(); return; }
    if (act === 'defer-all-ok') { deferAllOpen(todayISO()); return; }
    if (act === 'defer-tomorrow') {
      var dfIt = S.items.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0];
      if (dfIt) deferCard(dfIt, shiftISO(String(dfIt.date || todayISO()), 1));
      return;
    }
    if (act === 'defer-go') {
      var dgId = t.getAttribute('data-id');
      var dgIt = S.items.filter(function (x) { return x.id === dgId; })[0];
      var dgWrap = t.closest ? t.closest('.defer-pick') : null;
      var dgIn = dgWrap ? dgWrap.querySelector('[data-defer-date]') : null;
      var dgVal = dgIn ? String(dgIn.value || '') : '';
      if (!dgIt) return;
      if (!dgVal) { toast('اختار يوم الأول.'); return; }
      deferCard(dgIt, dgVal);
      return;
    }
    if (act === 'undefer') {
      var unIt = S.items.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0];
      if (unIt) undeferCard(unIt);
      return;
    }
    if (act === 'card-send') {
      var csIt = S.items.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0];
      if (csIt) shareCard(csIt);
      return;
    }
    if (act === 'bk-import') {
      S.addMenu = false;
      var fi = document.getElementById('bk-file');
      if (fi) fi.click();
      return;
    }
    if (act === 'bk-snooze') { S.bkSnooze = true; render(); return; }
    if (act === 'rs-cancel') { S.restore = null; render(); return; }
    if (act === 'rs-replace') { applyRestore('replace'); return; }
    if (act === 'rs-merge') {
      if (S.restore) { S.impPrev = { file: true, rows: buildImportPreview(S.restore.items, true) }; render(); }
      return;
    }

    if (act === 'rpl-receive') {
      var rvId = t.getAttribute('data-id');
      var rvIt = S.items.filter(function (x) { return x.id === rvId; })[0];
      if (!rvIt || !isReplacement(rvIt)) { render(); return; }
      var rvD = S.draft[rvId] || (S.draft[rvId] = {});
      rvD.oldReceivedAt = Date.now();
      S.replacementAsk = null;
      S.warnDirty = null;
      render();
      toast('استلام الجهاز القديم اتسجل');
      saveDraft(rvId);
      return;
    }
    if (act === 'replacement-cancel') { S.replacementAsk = null; render(); return; }
    if (act === 'replacement-confirm') {
      var rid = S.replacementAsk && S.replacementAsk.id;
      S.replacementAsk = null;
      if (!rid) return;
      var card = S.items.find(function (x) { return x.id === rid; });
      if (!replacementBlocked(card)) { render(); return; }
      var dReplace = S.draft[rid] || (S.draft[rid] = {});
      dReplace.oldReceivedAt = Date.now(); dReplace.state = 'done'; S.warnDirty = null;
      saveDraft(rid); return;
    }
    if (act === 'tr-undo-ask') {
      S.trAsk = t.getAttribute('data-id');
      render(); return;
    }
    if (act === 'tr-undo-no') { S.trAsk = null; render(); return; }
    if (act === 'tr-undo-ok') {
      // تراجع عن التحويل: نفس اللي بيحصل لما يشيل علامة التحويل، بضغطة واحدة وبعد تأكيد.
      // الحالة ووقت الإنجاز والملاحظات مش بتتلمس.
      var tu = t.getAttribute('data-id');
      var tuIt = S.items.filter(function (x) { return x.id === tu; })[0];
      S.trAsk = null;
      if (!tuIt) { render(); return; }
      var tuKind = kindLabel(kindOf(tuIt));
      clearDraft(tu);
      updateItem(tu, { transfer: false, transferTo: '' }).then(function () {
        toast('التحويل اتلغى — الكارت رجع ' + tuKind);
      }).catch(function () {});
      return;
    }
    if (act === 'wa-compose') {
      var wid2 = t.getAttribute('data-id');
      var wit2 = S.items.filter(function (x) { return x.id === wid2; })[0];
      if (!wit2) return;
      S.waCompose = { id: wid2, phone: t.getAttribute('data-phone') || ((wit2.phones || [])[0] || '') };
      logWhatsApp(wid2);
      render();
      setTimeout(function () {
        var ta = document.getElementById('wa-text');
        if (ta) { ta.style.height = 'auto'; ta.style.height = Math.min(520, ta.scrollHeight + 6) + 'px'; }
        var sh = document.querySelector('.wa-sheet');
        if (sh) sh.scrollIntoView({ block: 'center' });
      }, 60);
      return;
    }
    if (act === 'wa-copy') {
      var cta = document.getElementById('wa-text');
      var ctxt = cta ? cta.value : '';
      copyTextSafe(ctxt).then(function (ok) {
        S.notice = ok ? 'النص اتنسخ — الصقه في واتساب وعدّله براحتك' : 'النسخ مش متاح — علّم على النص وانسخه بإيدك';
        render();
      });
      return;
    }
    if (act === 'wa-open') {
      var ota = document.getElementById('wa-text');
      var otxt = ota ? ota.value : '';
      var oph = t.getAttribute('data-phone') || '';
      var oit = S.items.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0];
      var base = oit ? waHref(oph, oit) : '';
      var target = '';
      if (base) {
        try { var u2 = new URL(base); u2.searchParams.set('text', otxt); target = u2.href; } catch (eU) {}
      }
      if (!target) {
        var dg = waDigits(oph);
        if (!dg) { S.notice = 'رقم الواتساب مش صالح.'; render(); return; }
        target = 'https://wa.me/' + dg + '?text=' + encodeURIComponent(otxt);
      }
      S.waCompose = null;
      render();
      try { window.open(target, '_blank', 'noopener'); } catch (e2) { location.href = target; }
      return;
    }
    if (act === 'wa-close') { S.waCompose = null; render(); return; }
    if (act === 'card-tr' || act === 'card-nba' || act === 'card-cancel') {
      var cid2 = t.getAttribute('data-id');
      var it2 = S.items.filter(function (x) { return x.id === cid2; })[0];
      if (!it2) return;
      var d2 = S.draft[cid2] || (S.draft[cid2] = {});
      if (act === 'card-tr') {
        var trCur = (d2.transfer !== undefined) ? !!d2.transfer : !!it2.transfer;
        d2.transfer = !trCur;
        if (!d2.transfer) { d2.transferTo = ''; d2.state = ''; }
        else { d2.state = 'done'; }   // التحويل بيقفل الكارت: خلص ومنجز مش مفتوح
        S.notice = d2.transfer ? 'اتحوّل واتقفل — خلص' : 'اتشال التحويل ورجع مفتوح';
      } else if (act === 'card-nba') {
        var nbCur = (d2.needsBank !== undefined) ? !!d2.needsBank : isNba(it2);
        d2.needsBank = !nbCur;
        S.notice = d2.needsBank ? 'اتعلّم NBA — بيتحسب في عداد NBA' : 'اتشال NBA';
      } else {
        var cnCur = (d2.state !== undefined) ? d2.state : (it2.state || '');
        d2.state = (cnCur === 'cancel') ? '' : 'cancel';
        S.notice = d2.state === 'cancel' ? 'اتعلّم «كنسل» — خرج من المتبقي' : 'اتشال الكنسل';
      }
      saveDraft(cid2);
      render();
      return;
    }
    if (act === 'draft-state') {
      var dsid = t.getAttribute('data-id');
      var want = t.getAttribute('data-state');
      var cur = S.items.filter(function (x) { return x.id === dsid; })[0] || {};
      var dd = S.draft[dsid] || (S.draft[dsid] = {});
      var shown = dd.state !== undefined ? dd.state : (cur.state || '');
      if (want === 'done' && shown !== 'done' && replacementBlocked(cur)) { replacementPrompt(cur); return; }
      dd.state = (shown === want) ? '' : want;
      S.warnDirty = null;
      var nowDone = dd.state === 'done';
      // أي إجراء بيحفظ أول حاجة أي ملاحظة أو تعديل لسه في المسودة — من غير دوسة حفظ
      saveDraft(dsid);
      // «تم الإنجاز» بيفتح الكاميرا وبيعلّق صورة على الكارت (لو مفيش صورة لسه)
      if (nowDone && !S.proofs[dsid]) setTimeout(function () { proofPick(dsid); }, 280);
      return;
    }
    if (act === 'cnl-chip') {
      var cid = t.getAttribute('data-id');
      var cd = S.draft[cid] || (S.draft[cid] = {});
      cd.cancelReason = t.getAttribute('data-text') || '';
      S.cancelNeed = '';
      // لو الكنسل هو اللي مستني سبب، اختيار السبب بيحفظ على طول
      if (cd.state === 'cancel') { saveDraft(cid); return; }
      render(); return;
    }
    if (act === 'save-draft') { saveDraft(t.getAttribute('data-id')); return; }
    if (act === 'discard-draft') {
      clearDraft(t.getAttribute('data-id'));
      S.warnDirty = null;
      S.notice = 'التغييرات اتلغت.';
      render(); return;
    }
    if (act === 'today') { S.viewDate = ''; S.q = ''; S.report = false; render(); return; }
    if (act === 'notif-toggle') {
      if (typeof Notification === 'undefined') { toast('المتصفح مش بيدعم التنبيهات.'); return; }
      if (Notification.permission === 'granted') {
        var nxt = !notifPref();
        setNotifPref(nxt);
        toast(nxt ? 'التنبيهات شغالة' : 'التنبيهات مقفولة');
        render();
        return;
      }
      try {
        Notification.requestPermission().then(function (pp) {
          if (pp === 'granted') { setNotifPref(true); toast('التنبيهات شغالة — هتوصلك برة التطبيق'); }
          else toast('المتصفح رفض التنبيهات.');
          render();
        });
      } catch (e) { toast('المتصفح مش بيدعم التنبيهات.'); }
      return;
    }
    if (act === 'notif-on') {
      try {
        Notification.requestPermission().then(function (pp) {
          S.notice = pp === 'granted' ? 'التنبيهات شغالة. هحذرك كل ساعة، وربع ساعة قبل ما شركة تعدّي ميعادها.' : 'المتصفح رفض التنبيهات.';
          render();
        });
      } catch (e) { S.notice = 'المتصفح مش بيدعم التنبيهات.'; render(); }
      return;
    }
    if (act === 'notif-help') { S.notice = 'التنبيهات مرفوضة من إعدادات المتصفح. فعّلها من إعدادات الموقع.'; render(); return; }
    if (act === 'notif-test') {
      try { new Notification('اختبار', { body: 'التنبيهات شغالة يا معلم.' }); } catch (e) {}
      S.notice = 'بعت تنبيه تجربة.'; render(); return;
    }
    if (act === 'add-menu') {
      S.addMenu = !S.addMenu;
      render(); return;
    }
    if (act === 'quick') {
      S.addMenu = false;
      S.quickOpen = !S.quickOpen;
      S.quickErr = ''; S.quickErrField = '';
      if (!S.quickOpen && S.quickPhoto) { clearQuickPhoto(); if (S.quickDraft && S.quickDraft.photo) S.quickDraft = null; }
      if (S.quickOpen) S.quickDraft = S.quickDraft || { kind: S.tab === 'all' || S.tab === 'bank' || S.tab === 'wait' ? 'volt' : S.tab, date: selDay() };
      render(); return;
    }
    if (act === 'photo-retry') {
      var rp = S.quickPhoto && S.quickPhoto.file;
      if (rp) quickPhotoFromFile(rp);
      else { S.quickPhoto = null; render(); }
      return;
    }
    if (act === 'theme-dark') {
      S.settings = S.settings || {};
      S.settings.dark = !S.settings.dark;
      applyTheme(); storeSave().catch(function () {}); render();
      toast(S.settings.dark ? 'الوضع الليلي شغال' : 'رجعت للوضع العادي');
      return;
    }
    if (act === 'font-big') {
      S.settings = S.settings || {};
      S.settings.big = !S.settings.big;
      applyTheme(); storeSave().catch(function () {}); render();
      toast(S.settings.big ? 'الخط بقى أكبر' : 'الخط رجع عادي');
      return;
    }
    if (act === 'lock-edit') { S.lockEdit = true; S.lockMsg = ''; render(); return; }
    if (act === 'lock-cancel') { S.lockEdit = false; S.lockMsg = ''; render(); return; }
    if (act === 'lock-timeout') {
      var ltv = String(t.getAttribute('data-v') || '5');
      S.lock = S.lock || { on: false, hash: '', salt: '', timeout: 5 };
      S.lock.timeout = ltv === 'off' ? 'off' : Number(ltv);
      storeSave().catch(function () {});
      render();
      return;
    }
    if (act === 'lock-save') {
      var p1 = String((document.getElementById('lock-new') || {}).value || '').trim();
      var p2 = String((document.getElementById('lock-new2') || {}).value || '').trim();
      if (!/^\d{4,6}$/.test(p1)) { S.lockMsg = 'الرقم لازم يكون 4 لـ6 أرقام.'; render(); return; }
      if (p1 !== p2) { S.lockMsg = 'الرقمين مش زي بعض.'; render(); return; }
      var salt = '';
      try { var rnd = new Uint8Array(8); crypto.getRandomValues(rnd); for (var ri = 0; ri < rnd.length; ri++) salt += ('0' + rnd[ri].toString(16)).slice(-2); } catch (e) { salt = String(Date.now()); }
      var prevTo = (S.lock && S.lock.timeout != null) ? S.lock.timeout : 5;
      // البصمة المسجلة تفضل زي ما هي لما يغيّر الرقم
      S.lock = { on: true, salt: salt, timeout: prevTo, bio: (S.lock && S.lock.bio) || null };
      lockHashesFor(lockPinNorm(p1)).then(function (list) {
        S.lock.hash = list[0];
        S.lock.hash2 = list[1] || '';
        S.locked = false; S.lockEdit = false; S.lockMsg = '';
        storeSave().catch(function () {});
        render();
        toast('اتفعّل القفل — الرقم محفوظ كـhash');
      });
      return;
    }
    if (act === 'lock-open') {
      var pinEl = document.getElementById('lock-pin');
      var pinRaw = pinEl ? String(pinEl.value || '') : '';
      if (!lockPinNorm(pinRaw)) { S.lockMsg = 'اكتب الرقم الأول.'; render(); return; }
      if (S.lockBusy) return;
      S.lockBusy = true;
      // بنبعت الرقم زي ما اتكتب — التحقق بيجرب الشكلين (لاتيني ومطبَّع)
      lockVerify(pinRaw).then(function (ok) {
        S.lockBusy = false;
        if (ok) { unlockNow(); }
        else {
          S.lockTries = (S.lockTries || 0) + 1;
          S.lockMsg = (S.lockTries >= 3)
            ? 'الرقم مش بيفتح؟ دوس «نسيت الرقم» واكتب كلمة تأكيد، أو افتح knet-work.surge.sh/unlock.html'
            : 'الرقم غلط — جرّب تاني.';
          render();
        }
      }).catch(function () { S.lockBusy = false; S.lockMsg = 'حصلت مشكلة — جرّب تاني.'; render(); });
      return;
    }
    if (act === 'bio-open') { bioUnlock(); return; }
    if (act === 'bio-later') {
      S.settings = S.settings || {};
      S.settings.bioAskDone = true;
      S.bioMsg = '';
      storeSave().catch(function () {});
      render(); return;
    }
    if (act === 'lock-pinmode') { S.lockPinMode = !S.lockPinMode; S.lockMsg = ''; render(); return; }
    if (act === 'bio-toggle') {
      if (S.lock && S.lock.bio) {
        S.lock.bio = null;
        storeSave().catch(function () {});
        render();
        toast('البصمة اتلغت — القفل بالرقم شغال');
      } else {
        bioRegister();
      }
      return;
    }
    if (act === 'lock-forgot') { S.lockForgot = true; S.lockMsg = ''; render(); return; }
    if (act === 'lock-forgot-back') { S.lockForgot = false; S.lockMsg = ''; render(); return; }
    if (act === 'lock-reset') {
      var word = String((document.getElementById('lock-word') || {}).value || '').trim();
      if (word !== 'تأكيد') { S.lockMsg = 'اكتب كلمة «تأكيد» بالظبط.'; render(); return; }
      S.lock = { on: false, hash: '', hash2: '', salt: '', timeout: 5 };
      S.locked = false; S.lockForgot = false; S.lockMsg = '';
      S.lockEdit = true;              // نطلب منه رقم جديد على طول
      S.lockMsg = 'القفل اتشال. اختار رقم جديد دلوقتي.';
      storeSave().catch(function () {});
      render();
      toast('اتلغى القفل — اختار رقم جديد');
      return;
    }
    if (act === 'bk-send') { sendAutoBackup(); return; }
    if (act === 'bk-later') { markBkSent(); return; }
    if (act === 'bk-dl') { autobkExportNewest(); return; }
    if (act === 'share-day') { shareDaySummary(); return; }
    if (act === 'bk-auto-now') { checkAutoBackup(); toast('بحفظ نسخة…'); return; }

    if (act === 'bk-enc') { S.pwAsk = { mode: 'enc' }; S.sheet = { mode: 'pw' }; renderSheet(); return; }
    if (act === 'pw-go') { pwGo(); return; }
    if (act === 'rem22-open') { rem22Open(); return; }
    if (act === 'rem22-x') { var stx = rem22State(); stx.dismissed = 1; rem22Save(stx); render(); return; }
    if (act === 'rem22-perm') {
      if (typeof Notification === 'undefined') { toast('NO-NOTIF'); return; }
      Notification.requestPermission().then(function (pp) { render(); }).catch(function () { render(); });
      return;
    }    if (act === 'install-app') {
      var bip = window.__bip;
      if (bip && bip.prompt) { bip.prompt(); window.__bip = null; render(); }
      else toast('التطبيق متثبت أصلاً أو المتصفح مش سامح — من قايمة المتصفح اختار «إضافة للشاشة الرئيسية»');
      return;
    }
    if (act === 'voice') {
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { toast('المتصفح ده مش بيدعم البحث بالصوت — استخدم الكتابة'); return; }
      if (S.voiceOn && S.voiceRec) { try { S.voiceRec.stop(); } catch (e) {} return; }
      var rec = new SR();
      rec.lang = 'ar-KW'; rec.interimResults = false; rec.maxAlternatives = 1; rec.continuous = false;
      S.voiceOn = true; S.voiceRec = rec;
      toast('اتكلم دلوقتي…');
      rec.onresult = function (ev) {
        var txt = '';
        try { txt = String(ev.results[0][0].transcript || '').trim(); } catch (e) {}
        if (txt) { S.q = txt; render(); toast('ببحث عن: ' + txt); }
      };
      rec.onerror = function (ev) {
        S.voiceOn = false; S.voiceRec = null;
        var code = (ev && ev.error) || '';
        toast(code === 'not-allowed' ? 'المتصفح مش سامح بالميكروفون — اسمح له من إعدادات الموقع' : 'مقدرتش أسمع — جرّب تاني');
        render();
      };
      rec.onend = function () { S.voiceOn = false; S.voiceRec = null; render(); };
      try { rec.start(); } catch (e) { S.voiceOn = false; S.voiceRec = null; toast('مقدرتش أبدأ الميكروفون'); }
      render();
      return;
    }
    if (act === 'photo-to-paste') {
      clearQuickPhoto();
      S.quickPhoto = null;
      S.knetFallback = true;
      S.quickErr = '';
      render();
      return;
    }
    if (act === 'photo-fix') {
      var fieldPhoto = document.getElementById('qk-name');
      if (fieldPhoto) { fieldPhoto.scrollIntoView({block:'center'}); fieldPhoto.focus(); }
      return;
    }
    if (act === 'quick-kind') {
      var qk = t.getAttribute('data-kind');
      S.quickDraft = S.quickDraft || {};
      S.quickDraft.kind = qk;
      S.quickDraft.kindEdited = true;
      render(); return;
    }
    if (act === 'copy-volt-link') {
      var lid = t.getAttribute('data-id');
      var itl = (S.items || []).filter(function (x) { return x && x.id === lid; })[0];
      if (!itl) return;
      var link = voltLinkOf(itl);
      var okMsg = 'اتنسخ لينك الفولت — ابعته أو افتحه على جهاز تاني.';
      var failMsg = 'المتصفح مش سامح بالنسخ — اللينك مكتوب تحت، انسخه بإيدك.';
      var done = function (ok) {
        S.linkShown = { id: itl.id, url: link };
        S.notice = ok ? okMsg : failMsg;
        render();
      };
      // اللينك يظهر على طول حتى لو المتصفح رفض النسخ
      S.linkShown = { id: itl.id, url: link };
      render();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          navigator.clipboard.writeText(link).then(function () { done(true); }).catch(function () { done(false); });
        } catch (e) { done(false); }
      } else done(false);
      return;
    }
    if (act === 'defer-done-toggle') {
      S.deferDoneOpen = !S.deferDoneOpen;
      render();
      return;
    }
    if (act === 'rv-ok') {
      var rvk = t.getAttribute('data-rv');
      if (S.quickDraft && S.quickDraft.review && rvk) { delete S.quickDraft.review[rvk]; render(); }
      return;
    }
    if (act === 'rv-clear') {
      var rvId = t.getAttribute('data-id');
      var rvIt = (S.items || []).filter(function (x) { return x.id === rvId; })[0];
      if (!rvIt) return;
      if (!confirm('اتأكدت من الأرقام المكتوبة في الكارت ده؟')) return;
      rvIt.review = [];
      rvIt.reviewedAt = Date.now();
      commit(S.items.slice());
      render();
      return;
    }
    if (act === 'quick-save') {
      if (S.quickPhoto && S.quickPhoto.status === 'reading') return;
      var gv = function (id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
      var qname = gv('qk-name'), qnameAr = gv('qk-namear'), qref = gv('qk-ref'), qph = gv('qk-phone'), qdate = gv('qk-date') || todayISO();
      var qkind = (S.quickDraft && S.quickDraft.kind) || 'volt';
      if (!qname) {
        // الاسم بيتكتب لوحده من كارت قديم بنفس رقم التاجر/الجهاز/الفولت
        var qAuto = nameLookup({
          merchantNo: (S.quickDraft && S.quickDraft.merchantNo) || '',
          faultNo: qref,
          terminals: gv('qk-term') || ((S.quickDraft && S.quickDraft.terminals) || '')
        });
        if (qAuto) { qname = qAuto; var qnEl = document.getElementById('qk-name'); if (qnEl) qnEl.value = qAuto; }
      }
      if (!qname) {
        S.quickDraft = Object.assign({}, S.quickDraft, { kind: qkind, name: '', nameAr: qnameAr, ref: qref, phones: qph, date: qdate });
        if (S.quickDraft.photo) { photoQuickError('name','اسم الشركة ناقص. اكتبه قبل الحفظ.'); return; }
        S.quickErrField = 'name'; S.quickErr = 'اكتب اسم الشركة الأول.'; render(); return;
      }
      S.quickErr = '';
      var qnotes = [];
      if (qnameAr) qnotes.push('الاسم العربي: ' + qnameAr);
      var qd = S.quickDraft || {};
      var qTermEl = document.getElementById('qk-term');
      var qBankEl = document.getElementById('qk-bank');
      var qTerm = qTermEl ? qTermEl.value.trim() : (qd.terminals || '');
      var qBank = qBankEl ? qBankEl.value.trim() : (qd.bank || '');
      var qMerchEl = document.getElementById('qk-merchant');
      var qMerch = (qMerchEl ? qMerchEl.value : (qd.merchantNo || '')).replace(/\s+/g, '');
      if (qMerch && !/^\d{8,9}$/.test(qMerch)) {
        S.quickErrField = 'merchant';
        S.quickErr = 'رقم التاجر لازم ٩ أرقام زي 137678001 — اللي مكتوب ' + qMerch + ' (' + qMerch.length + ' رقم). راجعه من الورقة.';
        render();
        var qmEl = document.getElementById('qk-merchant'); if (qmEl) { qmEl.scrollIntoView({block:'center'}); qmEl.focus(); }
        return;
      }
      if (qd.photo) {
        var termsPhoto = termList({ terminals: qTerm });
        if (!termsPhoto.length) { photoQuickError('terminal','رقم الجهاز ناقص. اكتبه من خانة Terminal IDs أو اختار صورة أوضح.'); return; }
        if (termsPhoto.some(function (n) { return !/^\d{6,12}$/.test(normTerm(n)); })) {
          photoQuickError('terminal','رقم الجهاز لازم يبقى من ٦ إلى ١٢ رقم. افصل الأرقام بفاصلة لو فيه أكتر من جهاز.'); return;
        }
        if (termsPhoto.some(function(n){return [qref,qd.merchantNo,qd.faultNo].map(normTerm).indexOf(normTerm(n))>=0;})) {
          photoQuickError('terminal','ده رقم الفولت أو التاجر، مش رقم الجهاز. راجع خانة Terminal IDs في الصورة.'); return;
        }
        var match = S.items.some(function (it) {
          var ref = normTerm(qref).toLowerCase();
          var same = ref ? [it.faultNo,it.ref].some(function (r) { return normTerm(r).toLowerCase() === ref; }) : (it.date === qdate && dayMergeKey(it) === dayMergeKey({merchant:qname}));
          return same && termList(it).some(function (n) { return termsPhoto.map(normTerm).indexOf(normTerm(n)) >= 0; });
        });
        if (match && qkind !== 'new') { photoQuickError('terminal','فيه جهاز موجود في كارت لنفس الطلب. راجع الكارت الموجود عشان الرقم مايتسجلش مرتين.'); return; }
      }
      if (qd.notes) qnotes.push(qd.notes);
      if (qd.nameArSuggested && qnameAr) qnotes.push('الاسم العربي مقترح — أكّده');
      var qit = normalize({
        kind: qkind,
        replacement: qkind === 'new' && !!qd.replacement,
        merchant: qname,
        nameAr: qnameAr,
        faultNo: qref,
        ref: qref,
        phones: qph,
        date: qdate,
        at: qd.at || nowHHMM(),
        notes: qnotes.join(' · '),
        state: '',
        terminals: qTerm,
        terminal: qTerm,
        issue: qd.issue || '',
        opStatus: qd.opStatus || '',
        caller: qd.caller || '',
        merchantNo: qMerch || qd.merchantNo || '',
        bank: qBank,
        terminalType: qd.terminalType || '',
        technician: qd.technician || '',
        lang: qd.lang || '',
        by: qd.by || '',
        place: qd.place || '',
        review: rvListOf(qd).filter(function (k) {
          var vv = { name: qname, nameAr: qnameAr, bank: qBank, phones: qph, ref: qref, merchantNo: qMerch, terminalType: qd.terminalType }[k];
          return !!String(vv || '').trim();
        })
      }, qdate);
      if (openInstallationAppend(qit,'quick')) return;
      S.quickOpen = false;
      S.quickDraft = null;
      if (qdate !== todayISO()) S.viewDate = qdate; else S.viewDate = '';
      var qmsg = 'اتضاف: ' + qname + ' — ' + kindLabel(qkind) + ' · ' + fmtDayShort(qdate);
      addItems([qit]).then(function () { clearQuickPhoto(); S.quickOpen = false; S.quickDraft = null; S.addMenu = false; cleanNewUrl(); S.notice = qmsg; render(); })
        .catch(function () { S.quickOpen = true; S.quickDraft = qd; render(); });
      return;
    }
    if (act === 'knet-paste') {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (t) {
          if (String(t || '').trim()) applyKnetText(t);
          else { S.knetFallback = true; S.notice = 'الحافظة فاضية — الزق النص في الخانة.'; render(); }
        }).catch(function () {
          S.knetFallback = true;
          S.notice = 'المتصفح منع القراءة من الحافظة — الزق النص في الخانة.';
          render();
        });
      } else {
        S.knetFallback = true;
        S.notice = 'المتصفح مش بيدعم القراءة من الحافظة — الزق النص في الخانة.';
        render();
      }
      return;
    }
    if (act === 'knet-parse') {
      var kta = document.getElementById('knet-text');
      applyKnetText(kta ? kta.value : '');
      return;
    }
    if (act === 'import') { S.addMenu = false; S.importOpen = !S.importOpen; render(); return; }
    if (act === 'import-paste') {
      var ta0 = document.getElementById('imptext');
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        S.notice = 'المتصفح مش بيسمح بالقراءة من الحافظة — دوس مطوّل جوه الخانة واختار «لصق».';
        if (ta0) ta0.focus();
        render(); return;
      }
      navigator.clipboard.readText().then(function (clip) {
        var ct = String(clip || '').trim();
        if (!ct) { S.notice = 'الحافظة فاضية — انسخ البلوك الأول.'; render(); return; }
        S.importText = ct;
        importSubmit();
      }).catch(function () {
        S.notice = 'المتصفح منع القراءة من الحافظة — دوس مطوّل جوه الخانة واختار «لصق».';
        if (ta0) ta0.focus();
        render();
      });
      return;
    }
    if (act === 'imp-row') {
      if (!S.impPrev) return;
      var ii = Number(t.getAttribute('data-i'));
      var vv = t.getAttribute('data-v');
      var rr = (S.impPrev.rows || [])[ii];
      if (rr && (vv === 'skip' || (!rr.blocked && vv === (rr.dupId ? 'update' : 'add')))) rr.action = vv;
      render();
      return;
    }
    if (act === 'imp-run') { importRun(); return; }
    if (act === 'imp-cancel') { S.impPrev = null; render(); return; }
    if (act === 'import-clear') { S.importText = ''; S.notice = ''; render(); return; }
    if (act === 'import-add') {
      var ta = document.getElementById('imptext');
      S.importText = ta ? ta.value : (S.importText || '');
      importSubmit();
      return;
    }
    if (act === 'report') {
      var rdt = t.getAttribute('data-date') || todayISO();
      var rk = S.tab === 'all' ? '' : S.tab;
      location.hash = '#report=' + rdt + (rk ? '&k=' + rk : '');
      render();
      return;
    }
    if (act === 'rep-page-back') {
      if (history.length > 1) history.back(); else { location.hash = ''; render(); }
      return;
    }
    if (act === 'rep-page-copy') {
      var rpc = readReportRoute();
      var pcTxt = rpc ? reportPageText(rpc.date) : '';
      var pcd = function () { S.notice = 'اتنسخ النص \u2713'; render(); setTimeout(function () { S.notice = ''; render(); }, 1800); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(pcTxt).then(pcd).catch(pcd);
      else pcd();
      return;
    }
    if (act === 'rep-page-email') {
      var rpe = readReportRoute();
      if (!rpe) return;
      var mailTo = reportEmail();
      var mailSubj = 'تقرير يوم ' + fmtDay(rpe.date) + ' \u2014 KNET';
      var mailBody = dayEmailText(rpe.date);
      location.href = 'mailto:' + encodeURIComponent(mailTo) + '?subject=' + encodeURIComponent(mailSubj) + '&body=' + encodeURIComponent(mailBody);
      S.notice = 'اتفتح الإيميل — ابعت من عندك.';
      return;
    }
    if (act === 'rep-page-img') {
      var rpi = readReportRoute();
      if (rpi) shareDayImage(rpi.date);
      return;
    }
    if (act === 'rep-email-edit') {
      var curMail = reportEmail();
      var ansMail = window.prompt('إيميل التقرير', curMail);
      if (ansMail === null) return;
      ansMail = String(ansMail).trim();
      if (!ansMail || ansMail.indexOf('@') < 0) { S.notice = 'إيميل مش صحيح.'; render(); return; }
      S.settings = S.settings || {};
      S.settings.reportEmail = ansMail;
      storeSave().catch(function () {});
      S.notice = 'إيميل التقرير اتحفظ: ' + ansMail;
      render();
      return;
    }
    if (act === 'wsum-open') { S.wsum = (S.weekly && S.weekly.ws) || weekStartOf(isoDateKwt(Date.now())); S.weekly = null; render(); return; }
    if (act === 'wsum-hide') { S.weekly = null; render(); return; }
    if (act === 'wsum-close') { S.wsum = null; render(); return; }
    if (act === 'wsum-img') { shareWeekImage(S.wsum || weekStartOf(isoDateKwt(Date.now()))); return; }

    if (act === 'wsum-prev') { S.wsum = isoAddDays(S.wsum || weekStartOf(isoDateKwt(Date.now())), -7); render(); return; }
    if (act === 'wsum-next') { S.wsum = isoAddDays(S.wsum || weekStartOf(isoDateKwt(Date.now())), 7); render(); return; }
    if (act === 'wstats') { S.wsum = weekStartOf(isoDateKwt(Date.now())); S.weekly = null; render(); return; }    if (act === 'wsum-copy') {
      var wtxt = weeklyText(S.wsum || weekStartOf(isoDateKwt(Date.now())));
      var wdone = function () { toast('الملخص اتنسخ'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(wtxt).then(wdone).catch(function () { toast('مش عارف أنسخ. جرّب تاني.'); });
      } else {
        var wta = document.createElement('textarea');
        wta.value = wtxt; document.body.appendChild(wta); wta.select();
        try { document.execCommand('copy'); wdone(); } catch (e) { toast('مش عارف أنسخ.'); }
        document.body.removeChild(wta);
      }
      return;
    }
    if (act === 'rrem-close') { S.reportReady = null; render(); return; }
    if (act === 'rrem-open') {
      var rr2 = S.reportReady && S.reportReady.date ? S.reportReady.date : todayISO();
      S.reportReady = null;
      location.hash = '#report=' + rr2;
      render();
      return;
    }
    if (act === 'rep-page-share') {
      var rps = readReportRoute();
      var sTxt = rps ? reportPageText(rps.date) : '';
      var sTitle = rps ? 'تقرير ' + fmtDay(rps.date) : 'تقرير';
      if (navigator.share) {
        navigator.share({ title: sTitle, text: sTxt }).catch(function () {});
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(sTxt).then(function () {
          S.notice = 'مشاركة الجهاز مش متاحة — اتنسخ النص \u2713'; render();
        }).catch(function () {});
      } else {
        S.notice = 'مشاركة مش متاحة على المتصفح ده.';
        render();
      }
      return;
    }
    if (act === 'rep-toggle') {
      var rid2 = t.getAttribute('data-id');
      S.repOpenId = (S.repOpenId === rid2) ? null : rid2;
      render(); return;
    }
    if (act === 'rep-today') { S.repDate = todayISO(); S.repOpenId = null; render(); return; }
    if (act === 'rep-prev') { S.repDate = shiftISO(S.repDate || todayISO(), -1); S.repOpenId = null; render(); return; }
    if (act === 'rep-next') {
      var nx = shiftISO(S.repDate || todayISO(), 1);
      if (nx <= todayISO()) S.repDate = nx;
      S.repOpenId = null; render(); return;
    }
    if (act === 'shift-list') { S.tab = (S.tab === 'shift') ? 'all' : 'shift'; S.report = false; S.viewDate = ''; S.q = ''; render(); return; }
    if (act === 'shift-close') { S.tab = 'all'; render(); return; }
    if (act === 'shift-set') {
      S.areaDraft = S.areaDraft || {};
      S.areaDraft.shift = t.getAttribute('data-val') === '1';
      render(); return;
    }
    if (act === 'shift-toggle') {
      var sw = t.getAttribute('data-week');
      if (S.shifts[sw]) { delete S.shifts[sw]; } else { S.shifts[sw] = true; }
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'cancel-list') { S.tab = (S.tab === 'cancel') ? 'all' : 'cancel'; S.report = false; S.viewDate = ''; S.q = ''; render(); return; }
    if (act === 'volt-copy') { voltCopyStart(t.getAttribute('data-id')); return; }
    if (act === 'volt-copy-cancel') { S.voltCopy = null; render(); return; }
    if (act === 'volt-copy-go') { voltCopyCreate(); return; }
    if (act === 'proof-pick') { proofPick(t.getAttribute('data-id')); return; }
    if (act === 'proof-export') { proofExportAll(); return; }
    if (act === 'proof-open') { proofOpen(t.getAttribute('data-id')); return; }
    if (act === 'proof-del') { proofRemove(t.getAttribute('data-id')); return; }
    if (act === 'proof-close') {
      if (t.getAttribute('data-stop') || (e.target.closest && e.target.closest('[data-stop]'))) return;
      S.proofView = null; S.proofFull = null; render(); return;
    }
    if (act === 'cal-pick') {
      var dp = document.getElementById('datepick');
      if (dp) { try { dp.focus({ preventScroll: true }); } catch (e) {} }
      return;
    }
    if (act === 'co-short') {
      var csName = t.getAttribute('data-name') || '';
      var csKey = coShortKey(csName);
      S.settings = S.settings || {};
      S.settings.companyShort = S.settings.companyShort || {};
      var cur = S.settings.companyShort[csKey] || '';
      var ans = window.prompt('اسم قصير للشركة (فاضي = يرجع للتلقائي)\n' + csName, cur || autoShortName(csName));
      if (ans === null) return;
      ans = String(ans).trim();
      if (ans) S.settings.companyShort[csKey] = ans; else delete S.settings.companyShort[csKey];
      storeSave().catch(function () {});
      S.notice = ans ? ('الاسم القصير اتحفظ: ' + ans) : 'رجع للاسم التلقائي.';
      render();
      return;
    }
    if (act === 'report-close') { S.report = false; render(); return; }
    if (act === 'calpop-open') { S.calPop = calPopState(t.getAttribute('data-for') || 'view'); render(); return; }
    if (act === 'calpop-close') {
      if (t.getAttribute('data-stop')) return;
      S.calPop = null; render(); return;
    }
    if (act === 'calpop-prev') { S.calPop.m--; if (S.calPop.m < 0) { S.calPop.m = 11; S.calPop.y--; } render(); return; }
    if (act === 'calpop-next') { S.calPop.m++; if (S.calPop.m > 11) { S.calPop.m = 0; S.calPop.y++; } render(); return; }
    if (act === 'calpop-today') {
      var cpv = todayISO(), cpt = S.calPop.target;
      S.calPop = null;
      if (cpt === 'view') { S.viewDate = cpv; S.q = ''; S.report = false; }
      else if (cpt === 'day') { S.dayRep = cpv; S.month = null; }
      else { S.month = cpv.slice(0, 7); }
      render(); return;
    }
    if (act === 'calpop-day') {
      var cpd = t.getAttribute('data-iso') || '';
      var cpt2 = S.calPop.target;
      S.calPop = null;
      if (cpt2 === 'view') { S.viewDate = cpd; S.q = ''; S.report = false; }
      else if (cpt2 === 'day') { S.dayRep = cpd; S.month = null; }
      else { S.month = cpd.slice(0, 7); }
      render(); return;
    }
    if (act === 'visit-arrive' || act === 'visit-end') {
      var vid = t.getAttribute('data-id');
      var visitedItem = S.items.find(function (x) { return x.id === vid; });
      if (visitedItem) stampVisit(visitedItem, act);
      return;
    }
    if (act === 'volt-finish') {
      var alertId = t.getAttribute('data-id');
      var activeVolt = S.items.find(function (x) { return x.id === alertId; });
      if (!canCloseAlert(activeVolt)) return;
      var closeTime = Date.now();
      updateItem(alertId, { state: 'done', doneAt: closeTime }).then(function () {
        if (S.voltReminder && S.voltReminder.id === alertId) S.voltReminder = null;
        render(); toast('الفولت اتقفل الساعة ' + fmtClock(closeTime));
      }).catch(function () {});
      return;
    }
    if (act === 'vrem-close') { S.voltReminder = null; render(); return; }
    if (act === 'undo') { undoLast(); return; }
    if (act === 'redo') { redoLast(); return; }
    if (act === 'undo-close') { S.undoBar = null; render(); return; }
    if (act === 'due-hide') { S.dueHide = t.getAttribute('data-sig') || ''; render(); return; }
    if (act === 'day-open') { S.dayRep = S.viewDate || todayISO(); S.month = null; S.report = false; S.q = ''; render(); return; }
    if (act === 'day-close') { S.dayRep = null; render(); return; }
    if (act === 'rep-card') {
      var rcId = t.getAttribute('data-id');
      S.repOpenId = (String(S.repOpenId || '') === String(rcId)) ? null : rcId;
      render();
      return;
    }
    if (act === 'rep-open') {
      var repId = t.getAttribute('data-id');
      var repDay = S.dayRep || todayISO();
      S.dayRep = null; S.month = null; S.report = false; S.q = ''; S.repOpenId = null;
      S.viewDate = repDay; S.openId = repId;
      render();
      scrollOpenedIntoView();
      return;
    }
    if (act === 'day-img') { shareDayImage(S.dayRep || todayISO()); return; }
    if (act === 'day-copy') {
      var dtxt = dayReportText(S.dayRep || todayISO());
      var dok = function () { S.notice = 'تقرير اليوم اتنسخ.'; render(); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(dtxt).then(dok).catch(function () { S.notice = 'مش عارف أنسخ. جرّب تاني.'; render(); });
      } else {
        var dta = document.createElement('textarea');
        dta.value = dtxt; document.body.appendChild(dta); dta.select();
        try { document.execCommand('copy'); dok(); } catch (e) { S.notice = 'مش عارف أنسخ.'; render(); }
        document.body.removeChild(dta);
      }
      return;
    }
    if (act === 'month-open') { S.month = monthKeyNow(); S.dayRep = null; S.report = false; S.q = ''; render(); return; }
    if (act === 'month-close') { S.month = null; render(); return; }
    if (act === 'month-img') { shareMonthImage(S.month || monthKeyNow()); return; }
    if (act === 'month-copy') {
      var mtxt = monthText(S.month || monthKeyNow());
      var mok = function () { S.notice = 'تقرير الشهر اتنسخ.'; render(); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(mtxt).then(mok).catch(function () { S.notice = 'مش عارف أنسخ. جرّب تاني.'; render(); });
      } else {
        var mta = document.createElement('textarea');
        mta.value = mtxt; document.body.appendChild(mta); mta.select();
        try { document.execCommand('copy'); mok(); } catch (e) { S.notice = 'مش عارف أنسخ.'; render(); }
        document.body.removeChild(mta);
      }
      return;
    }
    if (act === 'copy-term') {
      var oneTerm = String(t.getAttribute('data-term') || '');
      if (!oneTerm) return;
      var oneOk = function () { toast('اتنسخ ' + oneTerm); };
      var oneFail = function () { toast('مش عارف أنسخ. جرّب تاني.'); };
      var oneFallback = function () {
        var ta = document.createElement('textarea');
        ta.value = oneTerm; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); oneOk(); } catch (e4) { oneFail(); }
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(oneTerm).then(oneOk).catch(oneFallback);
      } else { oneFallback(); }
      return;
    }
    if (act === 'copy-terms') {
      var ctIt = S.items.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0];
      var ctList = ctIt ? termList(ctIt) : [];
      if (!ctList.length) { S.notice = 'مفيش أرقام أجهزة في الشركة دي.'; render(); return; }
      var ctTxt = ctList.join('\n');
      var ctDone = function () { S.notice = 'اتنسخوا ' + ctList.length + ' رقم — كل جهاز في سطر.'; render(); };
      var ctFail = function () { S.notice = 'مش عارف أنسخ. جرّب تاني.'; render(); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(ctTxt).then(ctDone).catch(function () {
          var ta2 = document.createElement('textarea');
          ta2.value = ctTxt; document.body.appendChild(ta2); ta2.select();
          try { document.execCommand('copy'); ctDone(); } catch (e2) { ctFail(); }
          document.body.removeChild(ta2);
        });
      } else {
        var ta3 = document.createElement('textarea');
        ta3.value = ctTxt; document.body.appendChild(ta3); ta3.select();
        try { document.execCommand('copy'); ctDone(); } catch (e3) { ctFail(); }
        document.body.removeChild(ta3);
      }
      return;
    }
    if (act === 'report-copy') {
      var rtxt = reportText(S.repDate || S.viewDate || todayISO());
      var okCopy = function () { S.notice = 'التقرير اتنسخ.'; render(); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(rtxt).then(okCopy).catch(function () { S.notice = 'مش عارف أنسخ. جرّب تاني.'; render(); });
      } else {
        var ta = document.createElement('textarea');
        ta.value = rtxt; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); okCopy(); } catch (e) { S.notice = 'مش عارف أنسخ.'; render(); }
        document.body.removeChild(ta);
      }
      return;
    }
    if (act === 'report-tg') {
      var gtxt = reportText(S.repDate || S.viewDate || todayISO());
      window.open('https://t.me/share/url?url=' + encodeURIComponent(location.origin + location.pathname) + '&text=' + encodeURIComponent(gtxt), '_blank');
      return;
    }
    if (act === 'rep-else') { S.elseOpen = !S.elseOpen; render(); return; }
    if (act === 'rep-pick') {
      S.repPick = !S.repPick;
      S.repSel = {};
      if (S.repPick) S.repOpenId = null;
      render(); return;
    }
    if (act === 'rep-sel') {
      var sid = t.getAttribute('data-id');
      S.repSel = S.repSel || {};
      if (S.repSel[sid]) delete S.repSel[sid]; else S.repSel[sid] = 1;
      render(); return;
    }
    if (act === 'rep-bulk-apply') {
      var ids = Object.keys(S.repSel || {}).filter(function (k) { return S.repSel[k]; });
      if (!ids.length) { S.notice = 'اختار مهمة واحدة على الأقل.'; render(); return; }
      if (S.items.some(function (x) { return ids.indexOf(x.id) >= 0 && replacementBlocked(x); })) {
        toast('لسه مستني تأكيد استلام الجهاز القديم'); return;
      }
      var bEl = document.getElementById('bdate');
      var bd = bEl ? bEl.value : '';
      if (!bd) { S.notice = 'اختار التاريخ.'; render(); return; }
      var changed = 0;
      var next = S.items.map(function (x) {
        if (ids.indexOf(x.id) === -1) return x;
        var ms = parseKwt(bd, pickClockOf(x));
        if (!ms) return x;
        changed++;
        return Object.assign({}, x, { doneAt: ms, state: 'done', updatedAt: Date.now() });
      });
      var bmsg = changed ? 'اتحفظ — تاريخ إنجاز ' + (changed === 1 ? 'مهمة واحدة' : changed + ' مهام') + ' بقى ' + fmtDay(bd) + '.' : 'مش عارف أظبط التاريخ.';
      S.notice = bmsg;
      S.repPick = false; S.repSel = {};
      commit(next).then(function () { S.notice = bmsg; render(); }).catch(function () {});
      return;
    }
    if (act === 'doneat-save') {
      var did = t.getAttribute('data-id');
      var dEl = document.getElementById('ddate-' + did);
      var tEl = document.getElementById('dtime-' + did);
      var dv = dEl ? dEl.value : '';
      var tv = tEl ? tEl.value : '';
      if (!dv) { S.notice = 'اختار تاريخ الإنجاز.'; render(); return; }
      if (!tv) tv = pickClockOf(S.items.filter(function (x) { return x.id === did; })[0] || {});
      var ms = parseKwt(dv, tv);
      if (!ms) { S.notice = 'التاريخ مش مفهوم. جرّب تاني.'; render(); return; }
      var itm0 = S.items.filter(function (x) { return x.id === did; })[0] || {};
      if (replacementBlocked(itm0)) { toast('لسه مستني تأكيد استلام الجهاز القديم'); return; }
      var sameDay = itm0.date === dv;
      var dmsg = 'اتحفظ — المهمة بقت في تقرير ' + fmtDay(dv) +
        (sameDay ? '.' : '، وبيفضل ظاهر في قائمة ' + fmtDay(itm0.date || dv) + ' لأنه متسجل فيه.');
      S.notice = dmsg;
      updateItem(did, { doneAt: ms, state: 'done' }).then(function () { S.notice = dmsg; render(); }).catch(function () {});
      return;
    }
    if (act === 'work-edit') {
      S.wedit = !S.wedit;
      if (S.wedit) { S.wform = { date: todayISO(), start: '', end: '' }; S.weditId = null; }
      S.wdel = null; render(); return;
    }
    if (act === 'work-edit-one') {
      var wi = Number(t.getAttribute('data-i'));
      var ws = (S.sessions || [])[wi];
      if (ws) {
        S.weditId = wi;
        S.wform = { date: isoDateKwt(sessAnchor(ws)), start: hhmm(sessStartOf(ws)), end: ws.end ? hhmm(ws.end) : '' };
      }
      S.wdel = null; render(); return;
    }
    if (act === 'work-cancel-edit') { S.weditId = null; S.wform = { date: todayISO(), start: '', end: '' }; render(); return; }
    if (act === 'work-add' || act === 'work-upd') {
      var wk = workFormMs();
      if (wk.err) { S.notice = wk.err; render(); return; }
      S.sessions = S.sessions || [];
      if (act === 'work-add') {
        S.sessions.push({ id: uid(), start: wk.start, leave: 0, arrive: wk.start, breaks: [], end: wk.end });
      } else if (S.weditId != null && S.sessions[S.weditId]) {
        var we = S.sessions[S.weditId];
        we.start = wk.start;
        we.arrive = wk.start;
        we.end = wk.end;
        if (!we.breaks) we.breaks = [];
      }
      S.weditId = null;
      S.wform = { date: todayISO(), start: '', end: '' };
      S.notice = 'الفترة اتحفظت.';
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'work-del') {
      var di = Number(t.getAttribute('data-i'));
      if (S.wdel !== di) { S.wdel = di; render(); return; }
      if (S.sessions && S.sessions[di]) S.sessions.splice(di, 1);
      S.wdel = null;
      S.notice = 'الفترة اتمسحت.';
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'work-go') {
      S.sessions = S.sessions || [];
      if (!runningSession()) {
        var nowGo = Date.now();
        S.sessions.push({ id: uid(), start: nowGo, arrive: nowGo, leave: 0, dest: 'client', breaks: [], end: 0 });
      }
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'work-done') {
      var rDone = runningSession();
      if (rDone) {
        rDone.end = Date.now();
        if (!Number(rDone.start)) rDone.start = Number(rDone.arrive) || rDone.end;
        rDone.breaks = rDone.breaks || [];
      }
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'work-leave' || act === 'work-start') {
      S.sessions = S.sessions || [];
      if (!runningSession()) S.sessions.push({ id: uid(), leave: Date.now(), arrive: 0, breaks: [], end: 0 });
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'work-arrive') {
      S.sessions = S.sessions || [];
      var rA = runningSession();
      if (!rA) {
        S.sessions.push({ id: uid(), leave: 0, arrive: Date.now(), dest: 'company', breaks: [], end: 0 });
      } else if (!Number(rA.arrive)) {
        rA.arrive = Date.now();
        rA.dest = 'company';
      }
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'work-client') {
      // توكلنا على الله بداية الشغل 🙏: مفيش وقت طريق — الشغل بيبدأ من لحظة الخروج
      S.sessions = S.sessions || [];
      var rC = runningSession();
      if (!rC) {
        S.sessions.push({ id: uid(), leave: Date.now(), arrive: Date.now(), dest: 'client', breaks: [], end: 0 });
      } else {
        rC.dest = 'client';
        rC.arrive = Number(rC.leave) || Date.now();
        rC.breaks = rC.breaks || [];
      }
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'work-begin') {
      var rSt = runningSession();
      if (rSt) {
        if (!Number(rSt.start)) rSt.start = Date.now();
        if (!Number(rSt.arrive)) rSt.arrive = rSt.start;
        rSt.breaks = rSt.breaks || [];
      }
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'work-break') {
      var rB = runningSession();
      if (rB && (Number(rB.start) || Number(rB.arrive))) {
        rB.breaks = rB.breaks || [];
        var lbB = rB.breaks[rB.breaks.length - 1];
        if (lbB && !lbB.e) lbB.e = Date.now();
        else rB.breaks.push({ s: Date.now(), e: 0 });
      }
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'work-end' || act === 'work-stop') {
      var rn = runningSession();
      if (rn) {
        rn.breaks = rn.breaks || [];
        var lbE = rn.breaks[rn.breaks.length - 1];
        if (lbE && !lbE.e) lbE.e = Date.now();
        rn.end = Date.now();
      }
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'area') {
      var wkA = weekStart(S.viewDate || todayISO());
      var akey = t.getAttribute('data-key');
      var curA = S.areas[wkA] || '';
      S.areaDraft = S.areaDraft || {};
      if (S.areaDraft.area === undefined) S.areaDraft.area = curA;
      S.areaDraft.area = (S.areaDraft.area === akey) ? '' : akey;
      render(); return;
    }
    if (act === 'rot-open') { S.rotOpen = !S.rotOpen; render(); return; }
    if (act === 'rot-toggle') { S.rotMini = (S.rotMini === false) ? true : false; render(); return; }
    if (act === 'rot-save') {
      var rw = t.getAttribute('data-week') || weekStart(todayISO());
      var ra = t.getAttribute('data-area') || '';
      if (!ra) return;
      S.areas[rw] = ra;
      S.rotOpen = false;
      render();
      storeSave().then(function () { toast('اتحفظت منطقة الأسبوع: ' + areaLabel(ra)); }).catch(function () {});
      return;
    }
    if (act === 'rot-skip') {
      var sw = t.getAttribute('data-week') || weekStart(todayISO());
      S.rot = S.rot || {};
      S.rot.skip = S.rot.skip || {};
      if (S.rot.skip[sw]) delete S.rot.skip[sw]; else S.rot.skip[sw] = true;
      render();
      storeSave().catch(function () {});
      return;
    }
    if (act === 'rot-week-edit') {
      S.rotWeekEdit = S.rotWeekEdit ? '' : weekStart(S.viewDate || todayISO());
      if (S.rotWeekEdit && rotLeadNext() && S.rotWeekEdit === weekStart(todayISO())) S.rotWeekEdit = shiftISO(S.rotWeekEdit, 7);
      render(); return;
    }
    if (act === 'rot-week-save') {
      var ww = t.getAttribute('data-week') || weekStart(todayISO());
      var obj = {};
      [].slice.call(document.querySelectorAll('.rot-ein')).forEach(function (inp) {
        var k = inp.getAttribute('data-k');
        var names = String(inp.value || '').split(/[،,\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
        if (names.length) obj[k] = names;   // فاضي = غير محدد
      });
      rotWeeks()[ww] = obj;
      S.rotWeekEdit = '';
      render();
      storeSave().then(function () { toast('توزيع الأسبوع اتحفظ'); }).catch(function () {});
      return;
    }
    if (act === 'rot-week-clear') {
      var wc = t.getAttribute('data-week') || weekStart(todayISO());
      delete rotWeeks()[wc];
      S.rotWeekEdit = '';
      render();
      storeSave().then(function () { toast('اتمسح توزيع الأسبوع'); }).catch(function () {});
      return;
    }
    if (act === 'rot-cfg-save') {
      var rs = String((document.getElementById('rot-start') || {}).value || '2026-12-20');
      var rows = [].slice.call(document.querySelectorAll('.rot-srow'));
      var list = [];
      rows.forEach(function (row, idx) {
        var nm = String(((row.querySelector('.rot-sname') || {}).value) || '').trim();
        var st = ((row.querySelector('.rot-sst') || {}).value) === 'leave' ? 'leave' : 'on';
        var bk = String(((row.querySelector('.rot-sback') || {}).value) || '');
        var me2 = !!(row.querySelector('.rot-sme-c') || {}).checked ? 1 : 0;
        if (!nm) return;
        list.push({ id: 's' + (idx + 1), name: nm, st: st, back: st === 'leave' ? bk : '', me: me2 });
      });
      var meCount = list.filter(function (x) { return x.me; }).length;
      if (meCount > 1) { list.forEach(function (x, i3) { if (i3 > 0) x.me = 0; }); }
      S.rot = Object.assign({}, S.rot || {}, { start: rs, staff: list });
      S.rot.n = Math.max(1, list.length);
      S.rotOpen = false;
      render();
      storeSave().then(function () { toast('إعدادات الدور اتحفظت'); }).catch(function () {});
      return;
    }
    if (act === 'rot-staff-add') {
      rotStaff().push({ id: 's' + Date.now(), name: '', mode: 'fix', area: 'shuwaikh', a0: '', anchor: '', st: 'on', back: '', me: 0 });
      render(); return;
    }
    if (act === 'rot-staff-del') {
      var di = Number(t.getAttribute('data-i'));
      var stf = rotStaff();
      if (isFinite(di) && di >= 0 && di < stf.length) stf.splice(di, 1);
      render(); return;
    }
    if (act === 'area-edit') {
      var wkE = weekStart(S.viewDate || todayISO());
      S.areaEdit = true;
      S.areaDraft = { area: S.areas[wkE] || '', shift: Object.prototype.hasOwnProperty.call(S.shifts, wkE) ? !!S.shifts[wkE] : null };
      render(); return;
    }
    if (act === 'area-cancel') { S.areaEdit = false; S.areaDraft = null; render(); return; }
    if (act === 'area-save') {
      var wkS2 = weekStart(S.viewDate || todayISO());
      var dA = (S.areaDraft && S.areaDraft.area) || '';
      var dS = S.areaDraft ? S.areaDraft.shift : null;
      var dayS2 = String(S.viewDate || todayISO()).slice(0, 10);
      S.areaDays = S.areaDays || {};
      if (dA) { S.areaDays[dayS2] = dA; S.areas[wkS2] = dA; } else { delete S.areaDays[dayS2]; delete S.areas[wkS2]; }
      if (dS === true) S.shifts[wkS2] = true;
      else if (dS === false) S.shifts[wkS2] = false;
      else delete S.shifts[wkS2];
      S.areaEdit = false; S.areaDraft = null;
      commit(S.items).catch(function () {});
      return;
    }
    if (act === 'nums') {
      S.sheet = {
        mode: 'nums',
        k: t.getAttribute('data-k') || 'total',
        day: t.getAttribute('data-day') || selDay(),
        sec: t.getAttribute('data-sec') || ''
      };
      renderSheet(); return;
    }
    if (act === 'nums-open') {
      var nId = t.getAttribute('data-id') || '';
      var nDay = t.getAttribute('data-day') || '';
      S.sheet = null; renderSheet();
      if (!nId) return;
      S.tab = 'all'; S.filter = 'all'; S.report = false; S.dayRep = ''; S.month = ''; S.wsum = ''; S.q = '';
      S.viewDate = (nDay && nDay !== todayISO()) ? nDay : '';
      // الكارت اللي خلص مش في القايمة المفتوحة: نفتح قايمة إنجازات اليوم عشان يبان
      S.achOpen = S.achOpen || {};
      S.achOpen['__all__'] = true;
      S.openId = nId; S.openChildId = null;
      render();
      if (S.openId) scrollOpenedIntoView();
      return;
    }
    if (act === 'nba-log') {
      S.sheet = { mode: 'nbalog' };
      renderSheet(); return;
    }
    if (act === 'nba-log-day') {
      var nbd = t.getAttribute('data-day') || '';
      S.nbaLogOpen = S.nbaLogOpen || {};
      S.nbaLogOpen[nbd] = !S.nbaLogOpen[nbd];
      renderSheet(); return;
    }
    if (act === 'nba-log-noop') { return; }
    if (act === 'nba-log-open') {
      var nbId = t.getAttribute('data-id') || '';
      S.sheet = null; renderSheet();
      if (!nbId) return;
      S.tab = 'bank'; S.filter = 'all'; S.report = false; S.dayRep = ''; S.month = ''; S.wsum = ''; S.q = '';
      S.viewDate = '';
      S.openId = nbId; S.openChildId = null;
      render();
      if (S.openId) scrollOpenedIntoView();
      return;
    }
    if (act === 'term-edit') {
      S.termEdit = { id: t.getAttribute('data-id') || '', from: t.getAttribute('data-term') || '', val: t.getAttribute('data-term') || '' };
      render();
      var ci = document.getElementById('ct-in');
      if (ci) { ci.focus(); ci.select(); }
      return;
    }
    if (act === 'term-cancel') { S.termEdit = null; render(); return; }
    if (act === 'term-save') {
      var teId = t.getAttribute('data-id') || '';
      var te = S.termEdit;
      var teIt = (S.items || []).filter(function (x) { return x.id === teId; })[0];
      var el8 = document.getElementById('ct-in');
      var nv = normTerm(el8 ? el8.value : (te ? te.val : ''));
      if (!te || !teIt) { S.termEdit = null; render(); return; }
      if (!nv) { toast('اكتب رقم الجهاز.'); return; }
      if (termList(teIt).map(normTerm).indexOf(nv) >= 0 && nv !== normTerm(te.from)) { toast('الرقم ده موجود بالفعل في الكارت.'); return; }
      var terms8 = termList(teIt).map(function (x) { return normTerm(x) === normTerm(te.from) ? nv : x; });
      var patch8 = { terminals: terms8, terminal: terms8[0] || '' };
      patch8.logs = logList(teIt).concat([{ id: uid(), at: Date.now(), text: 'اتعدّل رقم الجهاز: ' + te.from + ' \u2190 ' + nv }]);
      S.termEdit = null;
      updateItem(teId, patch8).then(function () { render(); toast('اتعدّل الرقم'); }).catch(function () {});
      return;
    }
    if (act === 'daysum') {
      S.sheet = { mode: 'daysum', k: t.getAttribute('data-k') || 'new', day: t.getAttribute('data-day') || selDay(), sec: t.getAttribute('data-sec') || '' };
      renderSheet(); return;
    }
    if (act === 'photo-scan') { var ps = document.getElementById('kp-file-scan'); if (ps) ps.click(); return; }
    if (act === 'paste-link') {
      S.pasteLinkText = '';
      S.pasteLinkErr = '';
      S.sheet = { mode: 'pastelink' };
      renderSheet();
      // لو المتصفح سامح: نقرا الحافظة على طول
      setTimeout(function () { try { plRead(true); } catch (e) {} }, 120);
      return;
    }
    if (act === 'pl-read') { plRead(); return; }
    if (act === 'pl-go') {
      var plEl = document.getElementById('pltext');
      var plTxt = plEl ? String(plEl.value || '') : '';
      S.pasteLinkText = plTxt;
      var plD = linkDraftOf(linkPayloadFromText(plTxt));
      if (!plD) {
        S.pasteLinkErr = 'مش قادر أقرا اللينك ده. الصق اللينك كامل (من أوله لآخره) أو الـJSON، وجرب تاني.';
        renderSheet();
        return;
      }
      S.pasteLinkErr = '';
      S.sheet = null;
      S.linkAdd = plD;
      render();
      return;
    }
    if (act === 'sheet-close') { S.sheet = null; renderSheet(); return; }
    if (act === 'newday') { S.sheet = { mode: 'newday' }; renderSheet(); return; }
    if (act === 'add') {
      S.sheet = { mode: 'add', date: t.getAttribute('data-date') || todayISO(), kind: t.getAttribute('data-kind') || 'volt' };
      renderSheet(); return;
    }
    if (act === 'sel-toggle') {
      S.addMenu = false;
      S.selOn = !S.selOn;
      S.sel = {};
      render(); return;
    }
    if (act === 'sel-clear') { S.selOn = false; S.sel = {}; S.bulkText = ''; render(); return; }
    if (act === 'sel-all') {
      var sk = t.getAttribute('data-kind');
      var sec2 = HOME_SECTIONS.filter(function (x) { return (x.kind || x.key) === sk || x.key === sk; })[0];
      if (sec2) openFor(sec2).forEach(function (x) { S.sel[x.id] = true; });
      render(); return;
    }
    if (act === 'bulk-add') {
      var bin = document.getElementById('bulk-in');
      var btxt = bin ? String(bin.value || '').trim() : '';
      if (!btxt) { if (bin) bin.focus(); return; }
      S.bulkText = btxt;
      var now = Date.now();
      var done = 0;
      var next = S.items.map(function (x) {
        if (!S.sel[x.id]) return x;
        var cur = logList(x);
        var dup = cur.some(function (l) { return l.text === btxt && Math.abs(now - (l.at || 0)) < 60000; });
        if (dup) return x;
        done++;
        return Object.assign({}, x, { logs: cur.concat([{ id: uid(), at: now, text: btxt }]), updatedAt: now });
      });
      if (!done) { S.notice = 'الملاحظة دي متسجلة على المحدد بالفعل.'; render(); return; }
      var bmsg = 'اتضافت الملاحظة على ' + coCount(done) + ' \u2713';
      S.selOn = false; S.sel = {}; S.bulkText = '';
      S.notice = bmsg;
      commit(next).then(function () { S.notice = bmsg; render(); }).catch(function () {});
      return;
    }
    if (act === 'nba-to-approve') {
      var cid = t.getAttribute('data-id');
      var cit = S.items.filter(function (x) { return x.id === cid; })[0];
      if (!cit) return;
      clearDeadlineNotices(cit);
      var clog = logList(cit).concat([{ id: uid(), at: Date.now(), text: 'اتحوّل من NBA إلى أبروف' }]);
      S.notice = 'اتحوّلت الشركة لأبروف \u2713';
      updateItem(cid, { kind: 'approve', needsBank: false, flow: 'appr', stageAt: Date.now(), state: 'wip', clockAt: Date.now(), convertedAt: Date.now(), logs: clog })
        .then(function () { S.notice = 'اتحوّلت الشركة لأبروف \u2713'; render(); })
        .catch(function () {});
      return;
    }
    if (act === 'nba-swapped') {
      var wid = t.getAttribute('data-id');
      var wit = S.items.filter(function (x) { return x.id === wid; })[0];
      if (!wit) return;
      var wlog = logList(wit).concat([{ id: uid(), at: Date.now(), text: 'تم التبديل \u2014 الموافقة وصلت' }]);
      S.notice = 'تم التبديل \u2713';
      updateItem(wid, { needsBank: false, flow: '', swapped: true, state: 'done', doneAt: Date.now(), logs: wlog })
        .then(function () { S.notice = 'تم التبديل \u2713'; render(); })
        .catch(function () {});
      return;
    }
    if (act === 'log-tpl') {
      var tpid = t.getAttribute('data-id');
      var tptx = String(t.getAttribute('data-text') || '').trim();
      var tpit = S.items.filter(function (x) { return x.id === tpid; })[0];
      if (!tpit || !tptx) return;
      var tpnext = logList(tpit).concat([{ id: uid(), at: Date.now(), text: tptx }]);
      updateItem(tpid, { logs: tpnext }).then(function () { toast('اتسجلت: ' + tptx); render(); }).catch(function () {});
      return;
    }
    if (act === 'log-add') {
      var lid = t.getAttribute('data-id');
      var lin = document.getElementById('log-in');
      var txt = lin ? String(lin.value || '').trim() : '';
      if (!txt) { if (lin) lin.focus(); return; }
      var lit = S.items.filter(function (x) { return x.id === lid; })[0];
      if (!lit) return;
      var next = logList(lit).concat([{ id: uid(), at: Date.now(), text: txt }]);
      if (lin) lin.value = '';
      updateItem(lid, { logs: next }).then(function () { render(); }).catch(function () {});
      return;
    }
    if (act === 'log-del') {
      var did = t.getAttribute('data-id');
      var dlid = t.getAttribute('data-log');
      var dit = S.items.filter(function (x) { return x.id === did; })[0];
      if (!dit) return;
      var kept = logList(dit).filter(function (x) { return x.id !== dlid; });
      updateItem(did, { logs: kept }).then(function () { render(); }).catch(function () {});
      return;
    }
    if (act === 'phone-add') {
      var hostP = document.querySelector('[data-phones]');
      var inpP = document.getElementById('phone-in');
      if (!hostP || !inpP) return;
      splitPhones(inpP.value).forEach(function (p3) {
        var dupP = Array.prototype.some.call(hostP.querySelectorAll('.term'), function (x) { return x.getAttribute('data-phone') === p3; });
        if (dupP) return;
        var spP = document.createElement('span');
        spP.className = 'term';
        spP.setAttribute('data-phone', p3);
        var curIt = (S.sheet && S.sheet.mode === 'edit')
          ? (S.items.filter(function (x) { return x.id === S.sheet.id; })[0] || {}) : {};
        spP.innerHTML = '<bdi dir="ltr"></bdi>' + waBtn(p3, curIt) + '<button class="term-x" type="button" data-act="phone-del" aria-label="احذف الرقم">\u2715</button>';
        spP.querySelector('bdi').textContent = p3;
        hostP.appendChild(spP);
      });
      inpP.value = '';
      inpP.focus();
      return;
    }
    if (act === 'phone-del') {
      var chipP = t.closest ? t.closest('.term') : null;
      if (chipP && chipP.parentNode) chipP.parentNode.removeChild(chipP);
      return;
    }
    if (act === 'term-add') {
      var hostT = document.querySelector('[data-terms]');
      var inp = document.getElementById('term-in');
      if (!hostT || !inp) return;
      termList(inp.value).forEach(function (t2) {
        var dup = Array.prototype.some.call(hostT.querySelectorAll('.term'), function (x) { return x.getAttribute('data-term') === t2; });
        if (dup) return;
        var sp = document.createElement('span');
        sp.className = 'term';
        sp.setAttribute('data-term', t2);
        sp.innerHTML = '<bdi dir="ltr"></bdi><button class="term-x" type="button" data-act="term-del" aria-label="احذف الرقم">\u2715</button>';
        sp.querySelector('bdi').textContent = t2;
        hostT.appendChild(sp);
      });
      inp.value = '';
      inp.focus();
      return;
    }
    if (act === 'term-del') {
      var chip = t.closest ? t.closest('.term') : null;
      if (chip && chip.parentNode) chip.parentNode.removeChild(chip);
      return;
    }
    if (act === 'term-del-live') {
      var dlId = t.getAttribute('data-id');
      var dlTerm = t.getAttribute('data-term') || '';
      var dlIt = S.items.filter(function (x) { return x.id === dlId; })[0];
      if (!dlIt) return;
      var dlCur = termList(dlIt);
      var dlKey = normTerm(dlTerm);
      var dlNext = dlCur.filter(function (v) { return normTerm(v) !== dlKey; });
      if (dlNext.length === dlCur.length) return;
      if (!dlNext.length) {
        S.notice = 'لازم يفضل رقم جهاز واحد — لو مش عايز الشركة دي امسحها من التعديل.';
        render(); return;
      }
      updateItem(dlId, { terminals: dlNext, terminal: dlNext[0] }).then(function () {
        S.notice = 'اتشال الرقم ' + dlTerm + ' — تقدر ترجّعه من زرار التراجع.';
        render();
      }).catch(function () {});
      return;
    }
    if (act === 'edit') {
      S.sheet = { mode: 'edit', id: t.getAttribute('data-id') };
      renderSheet(); return;
    }
    if (act === 'tab') { S.tab = t.getAttribute('data-tab') || 'list'; S.openId = null; render(); return; }
    if (act === 'calday') { S.calDate = t.getAttribute('data-iso') || todayISO(); render(); return; }
    if (act === 'open' && S.selOn && !t.getAttribute('data-key')) {
      var sid = t.getAttribute('data-id');
      if (sid) { S.sel[sid] = !S.sel[sid]; render(); }
      return;
    }
    if (act === 'open') {
      var okey = t.getAttribute('data-key');
      if (okey) {
        S.openId = (S.openId === okey) ? null : okey;
        S.openChildId = null;
      } else {
        var oid = t.getAttribute('data-id');
        S.openId = (S.openId === oid) ? null : oid;
      }
      render();
      if (S.openId) scrollOpenedIntoView();
      return;
    }
    if (act === 'achtoggle') {
      var ad = t.getAttribute('data-date');
      S.achOpen[ad] = !S.achOpen[ad];
      render(); return;
    }
    if (act === 'open-kid') {
      var kid = t.getAttribute('data-id');
      S.openChildId = (S.openChildId === kid) ? null : kid;
      render(); return;
    }
    if (act === 'filter') { S.filter = t.getAttribute('data-src') || 'all'; render(); return; }
    if (act === 'kind') { S.sheet = { mode: 'kind', id: t.getAttribute('data-id') }; renderSheet(); return; }
    if (act === 'set-kind') {
      var kid = S.sheet && S.sheet.id;
      var kk = t.getAttribute('data-kind');
      S.sheet = null;
      if (kid && S.items.some(function (x) { return x.id === kid && isReplacement(x); })) { render(); toast('كارت التبديل بيبقى من نوع تراكيب.'); return; }
      if (kid) {
        var prevIt = S.items.filter(function (x) { return x.id === kid; })[0];
        var patch = { kind: kk };
        if (kk !== 'approve') patch.flow = '';
        if (prevIt && kindOf(prevIt) !== kk) { patch.clockAt = Date.now(); patch.convertedAt = Date.now(); clearDeadlineNotices(prevIt); }
        updateItem(kid, patch).catch(function () {});
      }
      return;
    }
    if (act === 'del') { S.confirmDel = t.getAttribute('data-id'); render(); return; }
    if (act === 'del-no') { S.confirmDel = null; render(); return; }
    if (act === 'del-yes') {
      var id = t.getAttribute('data-id');
      S.confirmDel = null;
      deleteItem(id).catch(function () {});
      return;
    }
    if (act === 'step') { setStage(t.getAttribute('data-id'), t.getAttribute('data-step') || ''); return; }
    if (act === 'merge-scan') {
      var miso = selDay();
      var gs = dupGroups(miso);
      if (!gs.length) { S.notice = 'مفيش كروت متشابهة في اليوم ده.'; S.mergeAsk = null; render(); return; }
      var cards = 0, names = [];
      gs.forEach(function (g) { cards += g.length; names.push(String(g[0].merchant || '') + ' — ' + g.length + ' كارت'); });
      S.notice = '';
      S.mergeAsk = { iso: miso, cards: cards, groups: gs.length, names: names };
      render(); return;
    }
    if (act === 'merge-no') { S.mergeAsk = null; render(); return; }
    if (act === 'merge-yes') { doMergeDay(S.mergeAsk && S.mergeAsk.iso); return; }
    if (act === 'carry-yes') { carryLate(); return; }
    if (act === 'carry-no') { skipCarry(); return; }
    if (act === 'carry-open') { S.settings = S.settings || {}; S.settings.carrySkip = ''; storeSave().catch(function () {}); render(); return; }
    if (act === 'merge-undo') { undoMerge(); return; }
    if (act === 'ia-update' && S.installAppend && !S.installAppend.busy) {
      var stU = S.installAppend;
      var idU = t.getAttribute('data-id') || '';
      var itU = (S.items || []).filter(function (x) { return x.id === idU; })[0];
      if (!itU) return;
      var incU = stU.item;
      var oldT = termList(itU), newT = termList(incU);
      var patchU = { terminals: newT, terminal: newT[0] || '' };
      [['merchantNo'], ['bank'], ['place'], ['terminalType']].forEach(function (f) {
        var v = String(incU[f[0]] == null ? '' : incU[f[0]]).trim();
        if (v && v !== String(itU[f[0]] == null ? '' : itU[f[0]]).trim()) patchU[f[0]] = v;
      });
      var nU = String(incU.notes == null ? '' : incU.notes).trim();
      if (nU && nU !== String(itU.notes || '').trim()) patchU.notes = nU;
      patchU.logs = logList(itU).concat([{ id: uid(), at: Date.now(), text: 'اتحدّث من لينك: الأجهزة ' + oldT.join(', ') + ' \u2190 ' + newT.join(', ') }]);
      var srcU = stU.source;
      S.installAppend = null;
      if (srcU === 'link') { S.linkAdd = null; cleanAddUrl(); }
      updateItem(idU, patchU).then(function () {
        S.openId = idU; S.tab = 'all'; S.q = ''; S.viewDate = '';
        render(); toast('اتحدّث الكارت \u00b7 ' + newT.length + ' \u0623\u062c\u0647\u0632\u0629');
      }).catch(function () {});
      return;
    }
    if (act === 'ia-back' && S.installAppend && !S.installAppend.busy) { S.installAppend = null; render(); return; }
    if (act === 'ia-group-ok' && S.installAppend) { S.installAppend.groupOk = !!t.checked; render(); return; }
    if (act === 'ia-pick' && S.installAppend && !S.installAppend.busy) {
      var idAppend = t.getAttribute('data-id');
      if (installationMatches(S.installAppend.item).some(function (r) { return r.it.id === idAppend && !r.blocked; })) {
        S.installAppend.selected = idAppend; render();
      }
      return;
    }
    if ((act === 'ia-add' || act === 'ia-new') && S.installAppend && !S.installAppend.busy) {
      var ast = S.installAppend, current = installationMatches(ast.item);
      var taskAppend = current.find(function (r) { return r.it.id === ast.selected && !r.blocked; });
      if (act === 'ia-add' && (!taskAppend || !taskAppend.added)) { render(); return; }
      if (act === 'ia-new' && current.some(function (r) { return r.denyNew; })) { render(); return; }
      if (act === 'ia-add') {
        var conflict = current.some(function (r) { return r.it.id !== taskAppend.it.id && r.denyNew && termList(r.it).some(function (n) { return termList(ast.item).map(normTerm).indexOf(normTerm(n)) >= 0; }); });
        if (conflict) { toast('فيه أرقام موجودة في كارت تاني. راجع الكروت قبل الإضافة.'); return; }
      }
      if (act === 'ia-add' && taskAppend.group && !ast.groupOk) { render(); return; }
      ast.busy = true; t.disabled = true;
      var saved = act === 'ia-new' ? ast.item : Object.assign({}, taskAppend.it, { terminals:taskAppend.union, terminal:taskAppend.union[0] });
      var appendPatch = { terminals:saved.terminals, terminal:saved.terminal };
      if (act === 'ia-add' && taskAppend.group && taskAppend.newRefs.length) {
        var refTag = 'طلب ' + taskAppend.newRefs.join(' / ');
        var oldNotes = String(saved.notes || '');
        if (oldNotes.indexOf(refTag) < 0) {
          saved.notes = oldNotes ? oldNotes + ' · ' + refTag : refTag;
          appendPatch.notes = saved.notes;
        }
      }
      var req = act === 'ia-new' ? addItems([saved]) : updateItem(saved.id, appendPatch);
      req.then(function () { finishInstallationAppend(ast,saved); }).catch(function () { ast.busy = false; render(); });
      return;
    }
    if (act === 'ladd-kind') {
      if (S.linkAdd) { S.linkAdd.kind = t.getAttribute('data-kind'); render(); }
      return;
    }
    if (act === 'ladd-cancel') { S.linkAdd = null; cleanAddUrl(); render(); return; }
    if (act === 'note-cancel') { S.noteAdd = null; cleanAddUrl(); render(); return; }
    if (act === 'note-save') {
      var nList = S.noteAdd || [];
      S.noteAdd = null;
      cleanAddUrl();
      var nDone = 0, nMiss = 0, nDup = 0;
      nList.forEach(function (d) {
        var hit = (S.items || []).filter(function (it) { return noteMatch(it, d); })[0];
        if (!hit) { nMiss++; return; }
        var lg = logList(hit);
        var dupNote = lg.some(function (l) { return String(l && l.text || '').trim() === d.note; });
        if (dupNote) { nDup++; return; }
        var next = lg.concat([{ id: uid(), at: d.at || Date.now(), text: d.note }]);
        updateItem(hit.id, { logs: next }).catch(function () {});
        nDone++;
      });
      S.notice = nDone
        ? 'اتسجلت ' + nDone + ' ملاحظة' + (nDup ? ' · ' + nDup + ' كانت موجودة' : '') + (nMiss ? ' · ' + nMiss + ' ملقيتلهمش كارت' : '')
        : (nDup ? 'الملاحظات دي متسجلة قبل كده' : 'مفيش كارت مطابق للملاحظات دي');
      render();
      return;
    }
    if (act === 'ladd-save') {
      var ld = S.linkAdd;
      if (!ld) return;
      var ldupList = linkDupList(ld);
      var ldup = ldupList.length ? ldupList[0] : null;
      var liso = ld.date || todayISO();
      var litem = normalize({
        kind: ld.replacement ? 'new' : (ld.kind || 'new'),
        merchant: ld.merchant,
        nameAr: ld.nameAr || '',
        terminal: ld.terminal,
        terminals: ld.terminal,
        faultNo: ld.faultNo,
        ref: ld.faultNo,
        issue: ld.issue,
        bank: ld.bank,
        terminalType: ld.terminalType,
        place: ld.place,
        merchantNo: ld.merchantNo,
        phones: ld.contact,
        oldTerminal: ld.oldTerminal || '',
        closeAt: ld.closeAt || '',
        notes: ld.notes,
        at: ld.at || '',
        caller: ld.caller || '',
        lang: ld.lang || '',
        terminalLoc: ld.terminalLoc || '',
        action: ld.action || '',
        by: ld.by || '',
        maintenance: ld.maintenance || '',
        technician: ld.technician || '',
        engineer: ld.engineer || '',
        opStatus: ld.opStatus || '',
        status: ld.status || '',
        date: liso,
        arrivedAt: ld.arrivedAt || 0,
        state: '',
        replacement: !!ld.replacement
      }, liso);
      if (!String(litem.at || '').trim()) { litem.at = hhmm(Date.now()); litem.atAuto = true; }
      litem.groupInto = ld.groupInto || '';
      if (openInstallationAppend(litem,'link')) return;
      if (ldupList.length && ldupList.some(isReplacement)) { toast('كارت التبديل موجود. عدّل الكارت من التطبيق عشان يفضل تأكيد الاستلام محفوظ.'); return; }
      S.linkAdd = null;
      cleanAddUrl();
      // الكارت بيتسجل بتاريخ يوم الإضافة: نرجّع الشاشة على يوم النهاردة عشان يبان على طول
      S.viewDate = '';
      S.tab = 'all';
      S.q = '';
      S.dayRep = '';
      S.report = false;
      S.month = '';
      S.wsum = '';
      if (ldup) {
        var merged = mergeItemInto(JSON.parse(JSON.stringify(ldup)), litem);
        var drop = ldupList.slice(1).map(function (x) { return x.id; });
        drop.forEach(function (id) { merged = mergeItemInto(merged, S.items.filter(function (x) { return x.id === id; })[0] || {}); });
        var keep = S.items.filter(function (x) { return drop.indexOf(x.id) === -1; }).map(function (x) {
          return x.id === ldup.id ? Object.assign({}, merged, { id: ldup.id }) : x;
        });
        pushUndo();
        S.items = keep;
        render();
        storeSave().then(function () {
          S.notice = 'اتحدّث كارت ' + (litem.merchant || 'الشركة') +
            (drop.length ? ' واتلم مع ' + drop.length + ' كارت في واحد.' : '.');
          render();
        }).catch(function () {});
      } else {
        addItems([litem]).then(function () {
          S.notice = 'اتضاف: ' + (litem.merchant || 'الشركة') + ' — ' + kindLabel(litem.kind) +
            (ld.groupInto ? ' (ملقيتش كارت لطلب ' + ld.groupInto + '، فده كارت جديد)' : '');
          render();
        }).catch(function () {});
      }
      return;
    }
    if (act === 'imp-yes') {
      var pend = S.pending || [];
      S.pending = null;
      if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
      addItems(pend).then(function () {
        S.notice = 'تمت إضافة ' + coCount(pend.length) + '.';
        render();
      }).catch(function () {});
      return;
    }
    if (act === 'imp-no') {
      S.pending = null;
      if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
      render(); return;
    }
  });

  var NOTIF_KEY = 'installs.notified.v1';

  function notifiedMap() {
    try { return JSON.parse(localStorage.getItem(NOTIF_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function saveNotified(m) {
    try { localStorage.setItem(NOTIF_KEY, JSON.stringify(m)); } catch (e) {}
  }

  var NOTIF_ON_KEY = 'installs.notifOn.v1';
  function notifPref() {
    try { return localStorage.getItem(NOTIF_ON_KEY) !== '0'; } catch (e) { return true; }
  }
  function setNotifPref(on) {
    try { localStorage.setItem(NOTIF_ON_KEY, on ? '1' : '0'); } catch (e) {}
  }
  function notifReady() {
    return typeof Notification !== 'undefined' && Notification.permission === 'granted' && notifPref();
  }

  // الإرسال عبر السيرفس وركر (أضمن على أندرويد) ولو مش متاح نرجع للطريقة العادية
  function notifyNow(title, body, key) {
    if (!notifReady()) return false;
    var opts = { body: body, tag: key || '', icon: './icon-192.png', badge: './icon-192.png', vibrate: [180, 80, 180], dir: 'rtl', lang: 'ar' };
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(function (reg) {
          if (reg && reg.showNotification) reg.showNotification(title, opts);
          else new Notification(title, { body: body, tag: key });
        }).catch(function () { try { new Notification(title, { body: body, tag: key }); } catch (e) {} });
      } else {
        new Notification(title, { body: body, tag: key });
      }
    } catch (e) { try { new Notification(title, { body: body, tag: key }); } catch (e2) {} }
    buzz();
    return true;
  }

  function buzz() {
    try { if (navigator.vibrate) navigator.vibrate([200, 80, 200]); } catch (e) {}
  }

  function fireNotify(title, body, key) {
    return notifyNow(title, body, key);
  }

  // ---------- تنبيه الفولت كل ساعة: جُمل متغيرة بترتيب ثابت ----------
  var VOLT_LINES = [
    'اتصل يا رياسة بالعميل',
    'لا حول ولا قوه الا بالله هو انت لسه مكلمتش العميل ولا رحت ولا عملت حاجه',
    'يلهوووووي',
    'كدة يعني',
    'يا باشا الفولت لسه عندك بيستنى',
    'العميل بيبص في الساعة يا معلم',
    'طب حتى كلمه، أي حاجة',
    'سيبك من القعدة، الراجل مستني',
    'الفولت بقاله ساعة، متسيبهوش يكمل اليوم',
    'قوم اتحرك يا رياسة، الشغل مش هايجي لوحده'
  ];
  function nextVoltLine() {
    var i = 0;
    try { i = Number(localStorage.getItem('installs.line.v1')) || 0; } catch (e) {}
    var line = VOLT_LINES[i % VOLT_LINES.length];
    try { localStorage.setItem('installs.line.v1', String((i + 1) % VOLT_LINES.length)); } catch (e) {}
    return line;
  }

  function reportEmail() {
    return String((S.settings && S.settings.reportEmail) || 'm.solyman1991@yahoo.com').trim();
  }

  function reportReadyBar() {
    var r = S.reportReady;
    if (!r) return '';
    return '<section class="vrem rrem">' +
      '<div class="vrem-t">تقرير النهارده جاهز \u2014 ابعته بالإيميل</div>' +
      '<div class="vrem-d">' + esc(fmtDay(r.date)) + '</div>' +
      '<button class="vrem-go" data-act="rrem-open" type="button">افتح التقرير</button>' +
      '<button class="vrem-x" data-act="rrem-close" type="button" aria-label="إخفاء">\u2715</button>' +
    '</section>';
  }

  function checkReportReady() {
    var iso = todayISO();
    var now = new Date();
    if (now.getHours() < 23) return;
    var last = '';
    try { last = localStorage.getItem('installs.repready.v1') || ''; } catch (e) {}
    if (last === iso) return;
    var s = dayStats(iso);
    if (!s.totalJobs && !s.list.length && !workCount(iso)) return;
    try { localStorage.setItem('installs.repready.v1', iso); } catch (e) {}
    S.reportReady = { date: iso, at: Date.now() };
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        notifyUser('شغل النهاردة خلص', s.totalJobs + ' شركة · ' + s.totalDevs + ' جهاز — التقرير جاهز', 'day', 'rep-ready', false);
      } catch (e) {}
    }
  }

  // ---------- ملخص الأسبوع: كل خميس 10 بالليل ----------
  var WSUM_KEY = 'installs.wsum.v1';

  function isoAddDays(iso, n) {
    var d = new Date(String(iso) + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  // الأحد بداية الأسبوع (الكويت: الشغل من الأحد للخميس)
  function weekStartOf(iso) {
    var d = new Date(String(iso) + 'T12:00:00Z');
    return isoAddDays(iso, -d.getUTCDay());
  }

  function kwHourNow() {
    try {
      return Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kuwait' }).format(new Date())) || 0;
    } catch (e) { return new Date().getHours(); }
  }

  function weeklyDue() {
    var iso = isoDateKwt(Date.now());
    var ws = weekStartOf(iso);
    var thu = isoAddDays(ws, 4);
    var due = (iso > thu) || (iso === thu && kwHourNow() >= 21);
    if (!due) return null;
    var last = '';
    try { last = localStorage.getItem(WSUM_KEY) || ''; } catch (e) {}
    return last === ws ? null : ws;
  }

  function fmtWeekday(iso) {
    var a = String(iso).split('-').map(Number);
    if (a.length !== 3 || !a[0]) return String(iso || '');
    try {
      return new Intl.DateTimeFormat('ar-KW-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })
        .format(new Date(Date.UTC(a[0], a[1] - 1, a[2], 12)));
    } catch (e) { return String(iso); }
  }

  function weeklyStats(ws) {
    var days = [], by = { new: 0, volt: 0, approve: 0, remove: 0 }, devs = { new: 0, volt: 0, approve: 0, remove: 0 };
    var cos = {}, order = [], work = 0, periods = 0, jobs = 0, devsN = 0;
    for (var i = 0; i < 5; i++) {
      var iso = isoAddDays(ws, i);
      var st = dayStats(iso);
      var w = workMs(iso), n = workCount(iso);
      work += w; periods += n;
      jobs += st.cardTotal; devsN += st.totalDevs;
      BUCKETS.forEach(function (b) {
        by[b.key] += (st.by[b.key] || 0);
        devs[b.key] += (st.devs[b.key] || 0);
      });
      st.companies.forEach(function (c) {
        if (!cos[c.name]) { cos[c.name] = { name: c.name, devs: 0, jobs: 0 }; order.push(c.name); }
        cos[c.name].devs += c.devs;
        cos[c.name].jobs += c.jobs;
      });
      days.push({ iso: iso, jobs: st.cardTotal, devs: st.totalDevs, work: w, periods: n });
    }
    var companies = order.map(function (k) { return cos[k]; })
      .sort(function (a, b) { return b.devs - a.devs || b.jobs - a.jobs || a.name.localeCompare(b.name); });
    return { ws: ws, days: days, by: by, devs: devs, jobs: jobs, devsN: devsN, work: work, periods: periods, companies: companies };
  }

  function weeklyText(ws) {
    var st = weeklyStats(ws);
    var t = 'ملخص الأسبوع (' + fmtDayShort(ws) + ' — ' + fmtDayShort(isoAddDays(ws, 4)) + ')\n';
    if (!st.jobs && !st.work) return t + 'مفيش شغل متسجل الأسبوع ده\n';
    t += 'الشركات: ' + st.jobs + ' · الأجهزة: ' + st.devsN + '\n';
    t += 'تراكيب ' + st.by.new + ' · فولت ' + st.by.volt + ' · أبروف ' + st.by.approve + ' · ريموفال ' + st.by.remove + '\n';
    if (st.work) t += 'ساعات الشغل: ' + hoursWorkText(st.work) + ' · ' + periodsText(st.periods) + '\n';
    if (st.companies.length) {
      t += 'أكتر الشركات:\n';
      st.companies.slice(0, 5).forEach(function (c) { t += '• ' + shortNameFor(c.name) + ' — ' + c.devs + ' جهاز\n'; });
    }
    t += 'كل يوم:\n';
    st.days.forEach(function (d) {
      t += '• ' + fmtWeekday(d.iso) + ' — ' + d.jobs + ' شركة · ' + d.devs + ' جهاز' + (d.work ? ' · ' + hoursText(d.work) : '') + '\n';
    });
    return t;
  }

  function weeklyBar() {
    var w = S.weekly;
    if (!w) return '';
    return '<section class="vrem rrem wsum-bar">' +
      '<div class="vrem-t">ملخص الأسبوع جاهز</div>' +
      '<div class="vrem-d">' + esc(fmtDayShort(w.ws)) + ' — ' + esc(fmtDayShort(isoAddDays(w.ws, 4))) + '</div>' +
      '<button class="vrem-go" data-act="wsum-open" type="button">افتح الملخص</button>' +
      '<button class="vrem-x" data-act="wsum-hide" type="button" aria-label="إخفاء">\u2715</button>' +
    '</section>';
  }

  function checkWeeklySummary() {
    if (DEMO) return;
    var ws = weeklyDue();
    if (!ws) return;
    var st = weeklyStats(ws);
    try { localStorage.setItem(WSUM_KEY, ws); } catch (e) {}
    if (!st.jobs && !st.work) return;
    S.weekly = { ws: ws, at: Date.now() };
    var body = st.jobs + ' شركة · ' + st.devsN + ' جهاز' + (st.work ? ' · ' + hoursWorkText(st.work) : '');
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        var nn = new Notification('ملخص الأسبوع', { body: body, tag: 'wsum:' + ws });
        nn.onclick = function () {
          try { window.focus(); } catch (e) {}
          S.wsum = ws; S.weekly = null; render();
        };
      } catch (e) {}
    }
    buzz();
    render();
  }

  // إحصائيات الأسبوع: اللي خلص فعلاً + بالبنك + بالمنطقة + متوسط الوقت + أبطأ الشركات + مقارنة
  function weekDoneStats(ws) {
    var inWeek = {}, byType = { new: 0, volt: 0, approve: 0, remove: 0 }, byBank = {}, byArea = {};
    var n = 0, sumH = 0, gapsN = 0, slow = [];
    for (var i = 0; i < 5; i++) inWeek[isoAddDays(ws, i)] = 1;
    (S.items || []).forEach(function (it) {
      if (!it) return;
      if (it.transfer || (it.state || '') === 'cancel') return;
      var isDone = (it.state || '') === 'done' || Number(it.convertedAt) || isTempDone(it);
      if (!isDone) return;
      var day = String(achDayOf(it) || it.date || '');
      if (!inWeek[day]) return;
      n++;
      var k = kindOf(it);
      if (byType[k] != null) byType[k]++;
      var bk = bankShort(it.bank) || 'بدون بنك';
      byBank[bk] = (byBank[bk] || 0) + 1;
      var ak = areaOf(day) || '';
      var al = '';
      AREAS.forEach(function (a) { if (a.key === ak) al = a.label; });
      al = al || 'غير محدد';
      byArea[al] = (byArea[al] || 0) + 1;
      var t0 = Number(it.arrivedAt) || Number(it.createdAt) || 0;
      var t1 = achAtOf(it) || doneAtOf(it) || 0;
      if (t0 && t1 && t1 > t0) {
        var h = (t1 - t0) / 3600000;
        sumH += h; gapsN++;
        slow.push({ name: dispName(it) || String(it.merchant || ''), h: h });
      }
    });
    var pairs = function (o) {
      return Object.keys(o).map(function (k2) { return { k: k2, n: o[k2] }; })
        .sort(function (a, b) { return b.n - a.n || String(a.k).localeCompare(String(b.k)); });
    };
    slow.sort(function (a, b) { return b.h - a.h; });
    return {
      ws: ws, n: n, byType: byType, byBank: pairs(byBank), byArea: pairs(byArea),
      avgH: gapsN ? (sumH / gapsN) : 0, gapsN: gapsN, slow: slow.slice(0, 5)
    };
  }

  function hoursShort(h) {
    if (!h) return '0';
    if (h < 1) return String(Math.round(h * 60)) + ' دقيقة';
    if (h < 48) return String(Math.round(h * 10) / 10) + ' ساعة';
    return String(Math.round(h / 24)) + ' يوم';
  }

  function weekCompareHtml(ws) {
    var cur = weekDoneStats(ws), prev = weekDoneStats(isoAddDays(ws, -7));
    var dN = cur.n - prev.n;
    var dH = Math.round(((cur.avgH || 0) - (prev.avgH || 0)) * 10) / 10;
    var sign = function (v) { return v > 0 ? '+' + v : String(v); };
    return '<div class="wcmp">' +
      '<span class="wcmp-i">' + sign(dN) + ' كارت عن الأسبوع اللي فات</span>' +
      (cur.gapsN && prev.gapsN ? '<span class="wcmp-i">' + sign(dH) + ' ساعة في المتوسط</span>' : '') +
    '</div>';
  }

  function weekStatsHtml(ws) {
    var d = weekDoneStats(ws);
    if (!d.n) return '<div class="mrep-empty">مفيش كروت خلصت الأسبوع ده</div>';
    var rows = function (title, arr) {
      if (!arr.length) return '';
      return '<div class="wk-cos"><div class="wk-cos-h">' + esc(title) + '</div>' +
        arr.slice(0, 6).map(function (x) {
          return '<div class="wk-co wk-co-full"><span class="wk-co-n">' + esc(x.k) + '</span><span class="wk-co-d">' + x.n + ' كارت</span></div>';
        }).join('') + '</div>';
    };
    return '<div class="wk-stats"><div class="mrep-tot">خلص الأسبوع: <b>' + d.n + '</b> كارت</div>' +
      '<div class="wk-grid">' + KINDS.map(function (k) {
        return '<span class="wk-i"><b>' + (d.byType[k.key] || 0) + '</b>' + esc(k.short || k.label) + '<i>كارت خلص</i></span>';
      }).join('') + '</div>' +
      (d.gapsN ? '<div class="mrep-line">متوسط الوقت من التسجيل للإنجاز: <b>' + esc(hoursShort(d.avgH)) + '</b></div>' : '') +
      rows('بالبنك', d.byBank) + rows('بالمنطقة', d.byArea) +
      (d.slow.length ? '<div class="wk-cos"><div class="wk-cos-h">أبطأ شركات</div>' + d.slow.map(function (x) {
        return '<div class="wk-co wk-co-full"><span class="wk-co-n">' + esc(String(x.name || '').trim() || 'بدون اسم') + '</span>' +
          '<span class="wk-co-d">' + esc(hoursShort(x.h)) + '</span></div>';
      }).join('') + '</div>' : '') +
      weekCompareHtml(ws) + '</div>';
  }

  function viewWeekly(ws) {
    var st = weeklyStats(ws);
    var empty = !st.jobs && !st.work;
    var cell = function (label, n, d) {
      return '<span class="wk-i"><b>' + n + '</b>' + esc(label) + '<i>' + d + ' جهاز</i></span>';
    };
    var dayRows = st.days.map(function (d) {
      return '<div class="wday">' +
        '<span class="wday-n">' + esc(fmtWeekday(d.iso)) + '</span>' +
        '<span class="wday-v">' + d.jobs + ' شركة · ' + d.devs + ' جهاز</span>' +
        '<span class="wday-w">' + esc(d.work ? hoursText(d.work) : 'مفيش شغل') + '</span>' +
      '</div>';
    }).join('');
    var cosRows = st.companies.slice(0, 5).map(function (c) {
      return '<div class="wk-co wk-co-full"><span class="wk-co-n">' + esc(shortNameFor(c.name)) + '</span>' +
        '<span class="wk-co-d">' + c.devs + ' جهاز</span></div>';
    }).join('');
    return '<section class="mrep">' +
      '<div class="mrep-bar">' +
        '<button class="rep-btn back" data-act="wsum-close" type="button">رجوع</button>' +
        '<div class="mrep-t">ملخص الأسبوع</div>' +
      '</div>' +
      '<div class="mrep-month">' + esc(fmtDay(ws)) + ' — ' + esc(fmtDay(isoAddDays(ws, 4))) + '</div>' +
      '<div class="wk-nav">' +
        '<button class="rep-btn sm" data-act="wsum-prev" type="button">‹ الأسبوع اللي فات</button>' +
        '<button class="rep-btn sm" data-act="wsum-next" type="button">الأسبوع اللي جاي ›</button>' +
      '</div>' +
      (empty ? '<div class="mrep-empty">مفيش شغل متسجل الأسبوع ده</div>' :
        '<div class="wk-grid">' + cell('تراكيب', st.by.new, st.devs.new) + cell('فولت', st.by.volt, st.devs.volt) +
          cell('أبروف', st.by.approve, st.devs.approve) + cell('ريموفال', st.by.remove, st.devs.remove) + '</div>' +
        '<div class="mrep-tot">الإجمالي: <b>' + st.jobs + '</b> شركة · <b>' + st.devsN + '</b> جهاز</div>' +
        '<div class="mrep-line">ساعات الشغل: <b>' + esc(hoursWorkText(st.work)) + '</b>' + (st.periods ? ' · ' + esc(periodsText(st.periods)) : '') + '</div>' +
        '<div class="wk-cos"><div class="wk-cos-h">كل يوم</div>' + dayRows + '</div>' +
        (cosRows ? '<div class="wk-cos"><div class="wk-cos-h">أكتر الشركات</div>' + cosRows + '</div>' : '')) +
      '<div class="mrep-acts">' +
      weekStatsHtml(ws) +
        '<button class="rep-btn primary" data-act="wsum-img" type="button">مشاركة كصورة</button>' +
        '<button class="rep-btn" data-act="wsum-copy" type="button">نسخ الملخص</button>' +
      '</div>' +
    '</section>';
  }

  function canCloseAlert(it) {
    return it && kindOf(it) === 'volt' && stageOf(it) !== 'nba' && voltRunning(it) && !draftPatch(it);
  }

  function alertDoneButton(id) {
    var it = S.items.find(function (x) { return x.id === id; });
    return canCloseAlert(it) ? '<button class="volt-finish" data-act="volt-finish" data-id="' + esc(id) + '" type="button">تم</button>' : '';
  }

  function voltReminderBar() {
    var r = S.voltReminder;
    if (!r) return '';
    return '<section class="vrem">' +
      '<div class="vrem-t">' + esc(r.line) + '</div>' +
      '<div class="vrem-d">' + esc(r.who) + '</div>' + alertDoneButton(r.id) +
      '<button class="vrem-x" data-act="vrem-close" type="button" aria-label="إخفاء">\u2715</button>' +
    '</section>';
  }

  function checkVoltHourly() {
    var m = notifiedMap(), fired = false;
    (S.items || []).forEach(function (it) {
      if (kindOf(it) !== 'volt' || stageOf(it) === 'nba' || !voltRunning(it)) return;
      var start = Number(clockBase(it)) || 0;
      if (!start) return;
      var mins = Math.floor((Date.now() - start) / 60000);
      if (mins < 60) return;
      var key = it.id + '|h' + Math.floor(mins / 60);
      if (m[key]) return;
      var terms = termList(it);
      var openVolts = (S.items || []).filter(function (x) { return kindOf(x) === 'volt' && voltRunning(x) && stageOf(x) !== 'nba'; }).length;
      var who = (String(it.merchant || '').trim() || 'بدون اسم') +
        (terms.length ? ' · ترمينال ' + terms[0] : '') +
        ' · فات عليه ' + durText(Date.now() - start) +
        (openVolts > 1 ? ' · فاضل ' + arDigits(openVolts - 1) + ' فولت' : '');
      var line = nextVoltLine();
      S.voltReminder = { id: it.id, line: line, who: who, at: Date.now() };
      // البانر بس — مفيش تنبيه تاني لنفس الكارت (تنبيه الميعاد هو الوحيد)
      m[key] = Date.now();
      fired = true;
    });
    if (fired) { saveNotified(m); render(); }
  }

  function checkMorningLate() {
    if (!notifReady()) return;
    var iso = todayISO();
    var h = kwHourNow();
    if (h < 8 || h >= 12) return;
    var last = '';
    try { last = localStorage.getItem('installs.morning.v1') || ''; } catch (e) {}
    if (last === iso) return;
    var late = lateOpenItems();
    if (!late.length) return;
    try { localStorage.setItem('installs.morning.v1', iso); } catch (e) {}
    var c = { new: 0, volt: 0, approve: 0, remove: 0 };
    late.forEach(function (it) { var k = kindOf(it); if (c[k] != null) c[k]++; });
    var bits = [];
    if (c.new) bits.push(arDigits(c.new) + ' تراكيب');
    if (c.volt) bits.push(arDigits(c.volt) + ' فولت');
    if (c.approve) bits.push(arDigits(c.approve) + ' أبروف');
    if (c.remove) bits.push(arDigits(c.remove) + ' ريموفال');
    notifyUser('شغل من امبارح', bits.join(' · ') + ' مفتوحين من امبارح — آخر ميعاد ١٠:٠٠ الصبح', 'day', 'morning-late', false);
  }

  function checkDangerNotifications() {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    var m = notifiedMap(), changed = false;
    S.items.forEach(function (it) {
      var stage = dueStage(it);
      if (!stage) return;
      var key = it.id + '|' + stage;
      if (m[key]) return;
      var ref = String(it.faultNo || it.ref || '').trim();
      var isNew = kindOf(it) === 'new';
      var who = (kindLabel(kindOf(it)) + (ref ? ' رقم ' + ref : '') + ' — ' + (it.merchant || 'بدون اسم'));
      var title, body;
      var tms = termList(it);
      var term = tms.length ? ' · ترمينال ' + tms[0] : '';
      if (stage === 2) {
        title = isNew ? 'التركيب عدّى ميعاده' : 'عدّى الميعاد';
        body = (it.merchant || 'بدون اسم') + term + ' · ' + cdText(it) + ' — الحق نفسك.';
      } else {
        title = isNew ? 'قرّب ميعاد التركيب' : 'قرّب الميعاد';
        body = (it.merchant || 'بدون اسم') + term + ' · ' + cdText(it) + (isNew ? ' (آخر ميعاد ١٠:٠٠ الصبح)' : '') + '.';
      }
      clearCardNotices(it.id, ['deadline', 'volt']);
      var nc2 = pushNotice(title, body, 'deadline', key);
      if (nc2) { nc2.cardId = it.id; storeSave().catch(function () {}); }
      notifyNow(title, body, key);
      m[key] = Date.now();
      changed = true;
    });
    // تنبيه قبل ما الفولت يخلص بربع ساعة
    S.items.forEach(function (it) {
      if (rawKindOf(it) === 'new' || !voltRunning(it)) return;
      var dl = deadlineOf(it);
      if (dl == null) return;
      var left = dl - Date.now();
      if (left <= 0 || left > 15 * 60000) return;
      var key2 = it.id + '|15m';
      if (m[key2]) return;
      var ref2 = String(it.faultNo || it.ref || '').trim();
      var who2 = kindLabel(kindOf(it)) + (ref2 ? ' رقم ' + ref2 : '') + ' — ' + (it.merchant || 'بدون اسم');
      clearCardNotices(it.id, ['deadline', 'volt']);
      var nc3 = pushNotice('باقي ربع ساعة على الفولت', who2 + ' · ' + cdText(it) + '.', 'deadline', key2);
      if (nc3) { nc3.cardId = it.id; storeSave().catch(function () {}); }
      notifyNow('باقي ربع ساعة على الفولت', who2 + ' · ' + cdText(it) + '.', key2);
      m[key2] = Date.now();
      changed = true;
    });
    if (changed) saveNotified(m);
  }

  // بانر جوه التطبيق: بيظهر حتى لو الإشعارات مقفولة
  function dueSoonList() {
    var soon = [];
    (S.items || []).forEach(function (it) {
      if (!voltRunning(it)) return;
      var dl = deadlineOf(it);
      if (dl == null) return;
      var left = dl - Date.now();
      if (left > 0 && left <= 15 * 60000) soon.push(it);
    });
    return soon;
  }

  function dueBanner() {
    var hot = (S.items || []).filter(function (it) { return dueStage(it) === 2; });
    var soon = dueSoonList();
    if (!hot.length && !soon.length) return '';
    var sig = hot.map(function (x) { return x.id; }).join(',') + '|' + soon.map(function (x) { return x.id; }).join(',');
    if (S.dueHide === sig) return '';
    var list = hot.concat(soon).slice(0, 3);
    return '<section class="duebar">' +
      '<div class="duebar-t"><span>⚠️ ' + (hot.length ? coCount(hot.length) + ' عدّى ميعادها' : soon.length + ' فولت باقي له أقل من ربع ساعة') + '</span>' +
        '<button class="duebar-x" data-act="due-hide" data-sig="' + esc(sig) + '" type="button">إخفاء</button></div>' +
      '<div class="duebar-l">' + list.map(function (it) {
        return '<div class="duebar-entry"><span class="duebar-i">' + esc(String(it.merchant || '').trim() || 'بدون اسم') + ' · ' + esc(cdText(it)) + '</span>' + alertDoneButton(it.id) + '</div>';
      }).join('') + '</div>' +
    '</section>';
  }

  function undoSnack() {
    if (!S.undoBar) return '';
    if (Date.now() - Number(S.undoBar) > 9000) return '';
    if (!(S.undoStack || []).length) return '';
    return '<div class="undo-snack"><span>اتعملت حركة</span>' +
      '<button data-act="undo" type="button">تراجع</button>' +
      '<button data-act="undo-close" type="button">✕</button></div>';
  }

  function notifButton() {
    var bell = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a1 1 0 0 1 1 1v.6a6 6 0 0 1 5 5.9V14l1.6 2.4A1 1 0 0 1 18.8 18H5.2a1 1 0 0 1-.8-1.6L6 14v-4.5a6 6 0 0 1 5-5.9V3a1 1 0 0 1 1-1Zm0 20a2.6 2.6 0 0 1-2.5-2h5a2.6 2.6 0 0 1-2.5 2Z"/></svg>';
    var n = (S.notifs || []).length;
    var perm = (typeof Notification === 'undefined') ? 'off' : (Notification.permission === 'granted' ? 'on' : (Notification.permission === 'denied' ? 'off' : ''));
    return '<button class="btn-notif ic nc-btn ' + perm + '" data-act="nc-open" type="button" title="التنبيهات" aria-label="التنبيهات">' +
      bell + '<i class="nb-dot nb-n" id="nc-bell-n"' + (n ? '' : ' style="display:none"') + '>' + (n ? arDigits(n) : '') + '</i></button>';
  }

  setInterval(function () {
    if (S.status !== 'ready') return;
    checkDangerNotifications();
    checkReportReady();
    checkVoltHourly();
    checkDeadlineHour();
    checkMorningLate();
    checkWeeklySummary();
    if (S.voltReminder && Date.now() - S.voltReminder.at > 20000) { S.voltReminder = null; render(); }
    var rs = runningSession();
    if (rs) {
      var lbT = (rs.breaks && rs.breaks.length) ? rs.breaks[rs.breaks.length - 1] : null;
      var liveMs = (lbT && !lbT.e) ? (Date.now() - lbT.s)
        : (Number(rs.arrive) ? (sessWork(rs) || 0) : (Date.now() - (Number(rs.leave) || Date.now())));
      Array.prototype.forEach.call(document.querySelectorAll('[data-sess]'), function (el) {
        el.textContent = hoursText(liveMs);
      });
    }
    if (dangerSig() !== S.dangerSig) { render(); return; }
    var wk = document.querySelector('[data-wk]');
    if (wk && S.status === 'ready') {
      var act = document.activeElement;
      if (!act || !wk.contains(act)) wk.outerHTML = viewDayWork(wk.getAttribute('data-wk'));
    }
    var els = document.querySelectorAll('[data-cd]');
    Array.prototype.forEach.call(els, function (el) {
      var id = el.getAttribute('data-cd');
      var it = null;
      for (var i = 0; i < S.items.length; i++) { if (S.items[i].id === id) { it = S.items[i]; break; } }
      if (it) el.textContent = cdText(it);
    });
  }, 20000);

  // re-render the sheet after each main render
  var _render = render;
  render = function () {
    _render();
    var host = document.getElementById('sheet-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'sheet-host';
      document.body.appendChild(host);
    }
    renderSheet();
    S.dangerSig = dangerSig();
  };

  /* ---------- self-update: a new build lands without a manual close ---------- */

  function buildOf(text) {
    var m = String(text || '').match(/var BUILD = '([^']*)'/);
    return m ? m[1] : '';
  }

  // never reload under his hands: open form, open sheet, or an unsaved draft means show a bar instead
  function updateIsSafe() {
    var ae = document.activeElement;
    if (ae && ae.tagName && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable)) return false;
    if (S.sheet || S.quickOpen || S.importOpen || S.mergeAsk || S.restore || S.wedit || S.areaEdit) return false;
    var d = S.draft || {};
    for (var k in d) { if (d[k] && Object.keys(d[k]).length) return false; }
    return true;
  }

  function showUpdateBar(build) {
    var txt = 'فيه تحديث جديد' + (build ? ' — ' + build : '');
    var el = document.getElementById('upd-bar');
    if (el) {
      var t = el.querySelector('.upd-t');
      if (t) t.textContent = txt;
      return;
    }
    el = document.createElement('div');
    el.id = 'upd-bar';
    el.className = 'updbar';
    el.innerHTML = '<span class="upd-t">' + esc(txt) + '</span>' +
      '<button class="upd-b" type="button">حدّث دلوقتي</button>';
    el.querySelector('.upd-b').addEventListener('click', function () { location.reload(); });
    document.body.appendChild(el);
  }

  function pendingUpdateBar() {
    fetch('./app.js?__fresh=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (t) {
      var b = buildOf(t);
      showUpdateBar(b && b !== BUILD ? b : '');
    }).catch(function () { showUpdateBar(''); });
  }

  if ('serviceWorker' in navigator && !DEMO) {
    var hadCtrl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadCtrl) { hadCtrl = true; return; }      // first install: nothing to swap
      if (!updateIsSafe()) { pendingUpdateBar(); return; }
      // reload only when the server really carries a different build than the one on screen,
      // so a reload can never turn into a loop
      fetch('./app.js?__fresh=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (t) {
        var b = buildOf(t);
        if (!b || b === BUILD) return;
        try { sessionStorage.setItem('installs.updatedAt', String(Date.now())); } catch (e) {}
        location.reload();
      }).catch(function () {
        try { sessionStorage.setItem('installs.updatedAt', String(Date.now())); } catch (e) {}
        location.reload();
      });
    });

    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js?v=' + BUILD.replace(/[^0-9]/g, '')).then(function (reg) {
        if (reg && reg.update) reg.update().catch(function () {});
      }).catch(function () {});
    });

    // نجهّز قارئ الصور في الخلفية من أول ما التطبيق يفتح (مش عند أول صورة)
    ocrWarmLater();

    // coming back to the app also checks for a new build
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (reg && reg.update) reg.update().catch(function () {});
      }).catch(function () {});
    });
  }

  boot();
})();
