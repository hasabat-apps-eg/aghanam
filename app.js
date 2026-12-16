/* حسابات الأغنام - app */
(function () {
  'use strict';

  var KEY = 'hasabat_aghanam_v1';
  var META_KEY = 'hasabat_aghanam_meta';
  var DEFAULT_TYPES = ['علف', 'دوا وبيطري', 'عمالة', 'مياه', 'كهربا', 'نقل ومواصلات', 'أخرى'];
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  function blank() { return { batches: [], sales: [], deaths: [], expenses: [], types: DEFAULT_TYPES.slice(), seq: 1 }; }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return blank();
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return blank();
      s.batches = Array.isArray(s.batches) ? s.batches : [];
      s.sales = Array.isArray(s.sales) ? s.sales : [];
      s.deaths = Array.isArray(s.deaths) ? s.deaths : [];
      s.expenses = Array.isArray(s.expenses) ? s.expenses : [];
      s.types = Array.isArray(s.types) && s.types.length ? s.types : DEFAULT_TYPES.slice();
      s.seq = typeof s.seq === 'number' ? s.seq : 1;
      return s;
    } catch (e) { return blank(); }
  }
  var state = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('مش قادر يحفظ، المساحة مليانة'); } }
  function uid() { state.seq = (state.seq || 1) + 1; return 'a' + Date.now().toString(36) + state.seq; }
  function readMeta() { try { return JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function writeMeta(m) { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) {} }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return iso(new Date()); }
  function dmy(s) { if (!s) return ''; var p = String(s).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; }
  function money(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sum(a, f) { var t = 0; for (var i = 0; i < a.length; i++) t += f(a[i]) || 0; return t; }
  function periodStart(p) {
    var d = new Date();
    if (p === 'day') return today();
    if (p === 'week') return iso(new Date(d.getTime() - 6 * 86400000));
    if (p === 'month') return iso(new Date(d.getFullYear(), d.getMonth(), 1));
    return '0000-00-00';
  }
  function periodLabel(p) {
    var d = new Date();
    if (p === 'day') return 'النهارده ' + dmy(today());
    if (p === 'week') return 'آخر ٧ أيام';
    if (p === 'month') return MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    return 'كل الفترات';
  }
  function inPeriod(dateStr, p) { return p === 'all' ? true : (dateStr >= periodStart(p) && dateStr <= today()); }
  function f(list, p) { return list.filter(function (e) { return inPeriod(e.date, p); }); }
  function totalsFor(p) {
    var s = sum(f(state.sales, p), function (e) { return e.total; });
    var b = sum(f(state.batches, p), function (e) { return e.total; });
    var x = sum(f(state.expenses, p), function (e) { return e.amount; });
    var heads = sum(f(state.sales, p), function (e) { return e.heads; });
    return { sales: s, batches: b, exp: x, profit: s - b - x, heads: heads };
  }
  function headCounts() {
    return {
      in: sum(state.batches, function (e) { return e.heads; }),
      out: sum(state.sales, function (e) { return e.heads; }),
      dead: sum(state.deaths, function (e) { return e.heads; })
    };
  }
  function daysSince(s) { if (!s) return 999; return Math.round((new Date(today() + 'T00:00:00') - new Date(s + 'T00:00:00')) / 86400000); }

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2200);
  }

  var VIEWS = ['home', 'ops', 'reports', 'more'];
  function show(v) {
    if (VIEWS.indexOf(v) === -1) v = 'home';
    VIEWS.forEach(function (x) { var el = document.getElementById('view-' + x); if (el) el.hidden = (x !== v); });
    $$('.tab').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view') === v); });
    window.scrollTo(0, 0);
    render();
  }

  var KIND_META = {
    sales: { label: 'مبيعات', icon: '↑', cls: 'sales', sign: '+' },
    batches: { label: 'دفعة', icon: '↓', cls: 'purchases', sign: '−' },
    expenses: { label: 'مصاريف', icon: '≡', cls: 'expenses', sign: '−' },
    deaths: { label: 'نافق', icon: '✕', cls: 'expenses', sign: '' }
  };
  function amountOf(kind, e) { return kind === 'expenses' ? (e.amount || 0) : (e.total || 0); }
  function opRow(item) {
    var k = item.kind, e = item.e, m = KIND_META[k];
    var name = k === 'expenses' ? e.type : (k === 'deaths' ? 'نافق' : (e.name || (k === 'batches' ? 'دفعة' : 'بيعة')));
    var sub = dmy(e.date);
    if (k === 'sales' || k === 'batches') sub += ' · ' + e.heads + ' رأس × ' + money(e.price);
    if (k === 'deaths') sub += ' · ' + e.heads + ' رأس' + (e.note ? ' · ' + esc(e.note) : '');
    else if (e.note) sub += ' · ' + esc(e.note);
    var amt = k === 'deaths' ? '<span class="tag credit">' + e.heads + ' رأس</span>' : '<div class="op-amt ' + (k === 'sales' ? 'in' : 'out') + '">' + m.sign + money(amountOf(k, e)) + '</div>';
    return '<div class="op" data-id="' + esc(e.id) + '" data-kind="' + k + '">' +
      '<div class="op-ico ' + m.cls + '">' + m.icon + '</div>' +
      '<div class="op-main"><div class="op-name">' + esc(name) + '</div><div class="op-sub">' + sub + '</div></div>' +
      amt +
      '<button class="op-del" data-del="' + esc(e.id) + '" data-kind="' + k + '" aria-label="امسح">✕</button>' +
      '</div>';
  }
  function allOps() {
    var out = [];
    ['sales', 'batches', 'expenses', 'deaths'].forEach(function (k) {
      state[k].forEach(function (e) { out.push({ kind: k, e: e }); });
    });
    out.sort(function (a, b) {
      if (a.e.date === b.e.date) return String(a.e.id) < String(b.e.id) ? 1 : -1;
      return a.e.date < b.e.date ? 1 : -1;
    });
    return out;
  }

  function renderHome() {
    var d = new Date();
    var mon = totalsFor('month'), day = totalsFor('day'), h = headCounts();
    $('#date-chip').textContent = 'اليوم ' + dmy(today());
    $('#topbar-sub').textContent = MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    $('#home-balance').textContent = money(mon.profit);
    $('#home-sales').textContent = money(mon.sales);
    $('#home-batches').textContent = money(mon.batches);
    $('#home-exp').textContent = money(mon.exp);
    $('#home-today-date').textContent = dmy(today());
    $('#home-today-sales').textContent = money(day.sales);
    $('#home-today-exp').textContent = money(day.exp);
    $('#home-today-profit').textContent = money(day.profit);
    $('#home-month-label').textContent = MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    $('#home-month-sales').textContent = money(mon.sales);
    $('#home-month-batches').textContent = money(mon.batches);
    $('#home-month-profit').textContent = money(mon.profit);
    $('#home-heads-in').textContent = h.in;
    $('#home-heads-out').textContent = h.out;
    $('#home-heads-dead').textContent = h.dead;
    $('#home-heads-now').textContent = h.in - h.out - h.dead;
    $('#home-heads-pill').textContent = 'الموجود ' + (h.in - h.out - h.dead);
    var t = allOps().filter(function (x) { return x.e.date === today(); }).slice(0, 6);
    $('#home-ops').innerHTML = t.length ? t.map(opRow).join('') : '<div class="empty">مفيش حركة النهارده.</div>';
  }

  var opsType = 'all', opsPeriod = 'all';
  function renderOps() {
    var list = allOps().filter(function (x) {
      if (opsType !== 'all' && x.kind !== opsType) return false;
      return inPeriod(x.e.date, opsPeriod);
    });
    var s = sum(list.filter(function (x) { return x.kind === 'sales'; }), function (x) { return x.e.total; });
    var b = sum(list.filter(function (x) { return x.kind === 'batches'; }), function (x) { return x.e.total; });
    var e = sum(list.filter(function (x) { return x.kind === 'expenses'; }), function (x) { return x.e.amount; });
    $('#ops-sum').textContent = list.length + ' عملية · مبيعات ' + money(s) + ' · دفعات ' + money(b) + ' · مصاريف ' + money(e);
    $('#ops-list').innerHTML = list.length ? list.map(opRow).join('') : '<div class="empty">مفيش عمليات في الفلتر ده.</div>';
  }

  var repPeriod = 'month';
  function renderReports() {
    var t = totalsFor(repPeriod);
    $('#rep-label').textContent = periodLabel(repPeriod);
    $('#rep-profit').textContent = money(t.profit);
    $('#rep-sales').textContent = money(t.sales);
    $('#rep-batches').textContent = money(t.batches);
    $('#rep-exp').textContent = money(t.exp);
    $('#rep-heads').textContent = t.heads;

    var bars = [];
    for (var i = 13; i >= 0; i--) {
      var dt = new Date(Date.now() - i * 86400000), k = iso(dt);
      bars.push({ label: String(dt.getDate()), v: sum(state.sales.filter(function (e) { return e.date === k; }), function (e) { return e.total; }) });
    }
    var max = Math.max.apply(null, bars.map(function (x) { return x.v; }).concat([1]));
    $('#rep-bars').innerHTML = bars.map(function (x) {
      return '<div class="bar-wrap"><div class="bar" style="height:' + Math.max(3, Math.round(x.v / max * 100)) + '%" title="' + money(x.v) + '"></div><span class="bar-label">' + x.label + '</span></div>';
    }).join('');

    var byType = {};
    f(state.expenses, repPeriod).forEach(function (e) { byType[e.type] = (byType[e.type] || 0) + (e.amount || 0); });
    var top = Object.keys(byType).map(function (k) { return { name: k, v: byType[k] }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 5);
    var tmax = top.length ? top[0].v : 1;
    $('#rep-top').innerHTML = top.length ? top.map(function (x) {
      return '<div class="top-row"><span class="nm">' + esc(x.name) + '</span><span class="bar-bg"><span class="bar-fill" style="width:' + Math.round(x.v / tmax * 100) + '%"></span></span><span class="val">' + money(x.v) + '</span></div>';
    }).join('') : '<div class="empty">مفيش مصاريف في الفترة دي.</div>';
  }
  function reportText() {
    var t = totalsFor(repPeriod), h = headCounts();
    var L = [];
    L.push('حسابات الأغنام');
    L.push('الفترة: ' + periodLabel(repPeriod));
    L.push('تاريخ التقرير: ' + dmy(today()));
    L.push('');
    L.push('المبيعات: ' + money(t.sales));
    L.push('الدفعات: ' + money(t.batches));
    L.push('المصاريف: ' + money(t.exp));
    L.push('الربح: ' + money(t.profit));
    L.push('رؤوس اتباعت: ' + t.heads);
    L.push('');
    L.push('الرؤوس: اتشرت ' + h.in + ' · اتبيعت ' + h.out + ' · نافق ' + h.dead + ' · الموجود ' + (h.in - h.out - h.dead));
    return L.join('\n');
  }

  function renderMore() {
    $('#more-cats-count').textContent = state.types.length + ' تصنيف';
    var last = readMeta().lastBackup || '';
    $('#more-backup-status').textContent = last ? 'آخر نسخة ' + dmy(last) : 'لسه مفيش نسخة';
    var box = $('#backup-reminder');
    var hasData = (state.batches.length + state.sales.length + state.expenses.length + state.deaths.length) > 0;
    if (!hasData) { box.hidden = true; return; }
    box.hidden = false;
    var d = daysSince(last);
    if (!last) {
      box.className = 'card reminder';
      box.innerHTML = '<h2>خد نسخة احتياطية</h2><p>لسه معملتش ولا نسخة. لو التطبيق اتمسح أو الموبايل اتغير، شغل الشهر كله هيضيع. النسخة ملف بيتحفظ في ملفات الموبايل بتاعتك.</p><button class="btn" id="btn-backup-now">اعمل نسخة دلوقتي</button>';
    } else if (d >= 7) {
      box.className = 'card reminder';
      box.innerHTML = '<h2>بقالك ' + d + ' أيام من غير نسخة</h2><p>آخر نسخة كانت ' + dmy(last) + '. خد نسخة جديدة عشان لو التطبيق اتمسح تقدر ترجع البيانات.</p><button class="btn" id="btn-backup-now">اعمل نسخة دلوقتي</button>';
    } else {
      box.className = 'card reminder backup-ok';
      box.innerHTML = '<h2>النسخة الأخيرة ' + dmy(last) + '</h2><p>تمام، آخر نسخة قريبة. خد نسخة جديدة في آخر كل أسبوع.</p>';
    }
  }
  function openPanel(which) {
    var box = $('#more-panel');
    box.hidden = false;
    if (which === 'cats') {
      box.innerHTML = '<h3 class="panel-title">تصنيفات المصاريف</h3>' +
        state.types.map(function (t) {
          return '<div class="panel-row"><span class="grow">' + esc(t) + '</span><button class="btn btn-danger btn-sm" data-rm-cat="' + esc(t) + '">امسح</button></div>';
        }).join('') +
        '<div class="panel-row"><input id="new-cat" type="text" placeholder="تصنيف جديد" style="flex:1 1 auto;padding:9px 11px;border:1px solid var(--line);border-radius:10px;font:inherit"><button class="btn btn-primary btn-sm" id="add-cat">ضيف</button></div>';
    } else if (which === 'backup') {
      var lastB = readMeta().lastBackup || '';
      box.innerHTML = '<h3 class="panel-title">النسخ الاحتياطي</h3>' +
        '<p class="panel-note">النسخة الاحتياطية ملف بيتحفظ على جهازك إنت: على الآيفون في تطبيق «الملفات» (أو iCloud لو مفعّل)، وعلى الأندرويد في مجلد التنزيلات. الملف اسمه زي hasabat-aghanam-' + today() + '.json.</p>' +
        '<p class="panel-note">دي مش مزامنة. مفيش حاجة بتروح لسيرفر، ومفيش حاجة بتنتقل لوحدها بين موبايلين. الملف هو اللي ينقلك من موبايل لموبايل، أو يرجعك لو التطبيق اتمسح.</p>' +
        '<p class="panel-note">آخر نسخة: ' + (lastB ? dmy(lastB) : 'لسه مفيش') + '</p>' +
        '<div class="panel-row"><button class="btn btn-primary btn-sm" id="btn-backup">نسخ احتياطي</button>' +
        '<button class="btn btn-ghost btn-sm" id="btn-restore">استعادة من ملف</button>' +
        '<input type="file" id="file-restore" accept="application/json,.json" hidden></div>' +
        '<p class="panel-note" style="margin-top:8px">الاستعادة بتستبدل اللي على الموبايل باللي في الملف، وهنسألك قبل ما نمسح.</p>' +
        '<div class="panel-row"><button class="btn btn-danger btn-sm" id="btn-wipe">مسح كل البيانات</button></div>';
    } else if (which === 'about') {
      box.innerHTML = '<h3 class="panel-title">عن التطبيق</h3>' +
        '<p class="panel-note">حسابات الأغنام: الدفعات اللي بتشتريها، البيعة، المصاريف، والنافق. الأرقام بتتحسب لوحدها والبيانات محفوظة على الموبايل، والتطبيق شغال من غير نت بعد أول فتح.</p>' +
        '<p class="panel-note">الربح = المبيعات ناقص الدفعات ناقص المصاريف. الدفعة بتتحسب تكلفة يوم ما تشتريها، فالشهر اللي بتشتري فيه كتير ممكن يبان ربحه قليل وده طبيعي لأن الرؤوس لسه موجودة.</p>' +
        '<p class="panel-note">الإصدار ١.٠</p>';
    }
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  var draftKind = 'sales';
  function openSheet(kind, entry) {
    var editing = !!entry;
    draftKind = kind;
    $('#f-id').value = editing ? entry.id : '';
    $('#f-kind').value = kind;
    var titles = { sales: 'بيعة جديدة', batches: 'دفعة جديدة', expenses: 'مصروف جديد', deaths: 'نافق' };
    $('#sheet-title').textContent = editing ? 'تعديل العملية' : titles[kind];

    var isExp = kind === 'expenses', isDeath = kind === 'deaths';
    $('#wrap-name').hidden = kind !== 'batches';
    $('#wrap-heads-price').hidden = isExp;
    $('#wrap-price').hidden = isDeath;
    $('#wrap-exp-type').hidden = !isExp;
    $('#wrap-exp-amount').hidden = !isExp;
    $('#f-date').value = editing ? entry.date : today();
    $('#f-note').value = (editing && entry.note) ? entry.note : '';
    $('#f-name').value = (editing && entry.name) ? entry.name : '';
    $('#f-heads').value = (editing && entry.heads) ? entry.heads : '';
    $('#f-price').value = (editing && entry.price) ? entry.price : '';
    $('#f-type-exp').value = (editing && entry.type) ? entry.type : state.types[0];
    $('#f-exp-amount').value = (editing && entry.amount != null) ? entry.amount : '';
    $('#form-error').hidden = true;
    updateAmount();
    $('#sheet-backdrop').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() { $('#sheet-backdrop').hidden = true; document.body.style.overflow = ''; }
  function updateAmount() {
    var v;
    if (draftKind === 'expenses') v = Number($('#f-exp-amount').value) || 0;
    else if (draftKind === 'deaths') v = 0;
    else v = (Number($('#f-heads').value) || 0) * (Number($('#f-price').value) || 0);
    $('#f-total').textContent = money(v);
  }
  function formError(m) { var el = $('#form-error'); el.textContent = m; el.hidden = false; }

  function submitForm(ev) {
    ev.preventDefault();
    var kind = draftKind;
    var id = $('#f-id').value;
    var date = $('#f-date').value || today();
    var note = $('#f-note').value.trim();
    var rec;
    if (kind === 'expenses') {
      var amt = Number($('#f-exp-amount').value);
      if (!isFinite(amt) || amt <= 0) { formError('اكتب المبلغ.'); return; }
      rec = { id: id || uid(), date: date, type: $('#f-type-exp').value, amount: Math.round(amt * 100) / 100, note: note };
    } else {
      var heads = Number($('#f-heads').value);
      if (!isFinite(heads) || heads <= 0) { formError('اكتب عدد الرؤوس.'); return; }
      if (kind === 'deaths') {
        rec = { id: id || uid(), date: date, heads: heads, note: note };
      } else {
        var price = Number($('#f-price').value);
        if (!isFinite(price) || price <= 0) { formError('اكتب سعر الرأس.'); return; }
        rec = { id: id || uid(), date: date, heads: heads, price: price, total: Math.round(heads * price * 100) / 100, note: note };
        if (kind === 'batches') rec.name = $('#f-name').value.trim();
      }
    }
    var list = state[kind], idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === rec.id) { idx = i; break; }
    if (idx >= 0) list[idx] = rec; else list.push(rec);
    save(); closeSheet(); render();
    toast(idx >= 0 ? 'اتعدل' : 'اتحفظ');
  }

  function findEntry(kind, id) {
    var l = state[kind] || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    return null;
  }
  var pendingDel = '';
  function askDelete(kind, id) {
    if (pendingDel !== id) { pendingDel = id; toast('اضغط ✕ تاني عشان تمسح'); return; }
    state[kind] = state[kind].filter(function (x) { return x.id !== id; });
    pendingDel = ''; save(); render(); toast('اتمسح');
  }

  function csvCell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
  function csvRow(a) { return a.map(csvCell).join(','); }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
  }
  function exportCSV() {
    var L = [];
    L.push(csvRow(['حسابات الأغنام']));
    L.push(csvRow(['تاريخ التصدير', dmy(today())]));
    L.push('');
    L.push(csvRow(['الدفعات']));
    L.push(csvRow(['التاريخ', 'الدفعة/المورد', 'عدد الرؤوس', 'سعر الرأس', 'الإجمالي', 'ملاحظات']));
    state.batches.forEach(function (e) { L.push(csvRow([dmy(e.date), e.name || '', e.heads, e.price, e.total, e.note || ''])); });
    L.push('');
    L.push(csvRow(['المبيعات']));
    L.push(csvRow(['التاريخ', 'عدد الرؤوس', 'سعر الرأس', 'الإجمالي', 'ملاحظات']));
    state.sales.forEach(function (e) { L.push(csvRow([dmy(e.date), e.heads, e.price, e.total, e.note || ''])); });
    L.push('');
    L.push(csvRow(['المصاريف']));
    L.push(csvRow(['التاريخ', 'التصنيف', 'المبلغ', 'ملاحظات']));
    state.expenses.forEach(function (e) { L.push(csvRow([dmy(e.date), e.type, e.amount, e.note || ''])); });
    L.push('');
    L.push(csvRow(['النافق']));
    L.push(csvRow(['التاريخ', 'عدد الرؤوس', 'ملاحظات']));
    state.deaths.forEach(function (e) { L.push(csvRow([dmy(e.date), e.heads, e.note || ''])); });
    L.push('');
    L.push(csvRow(['الملخص']));
    ['day', 'week', 'month'].forEach(function (p) {
      var t = totalsFor(p);
      L.push(csvRow([periodLabel(p), t.sales, t.batches, t.exp, t.profit]));
    });
    var h = headCounts();
    L.push(csvRow(['الرؤوس', h.in, h.out, h.dead, h.in - h.out - h.dead]));
    download('hasabat-aghanam-' + today() + '.csv', '\ufeff' + L.join('\r\n'), 'text/csv;charset=utf-8');
    toast('الملف اتحمّل');
  }
  function backup() {
    var name = 'hasabat-aghanam-' + today() + '.json';
    download(name, JSON.stringify({ app: 'hasabat-aghanam', version: 1, exported_at: new Date().toISOString(), data: state }, null, 2), 'application/json');
    var m = readMeta(); m.lastBackup = today(); writeMeta(m);
    renderMore();
    toast('النسخة اتحمّلت: ' + name);
  }
  function restore(file) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var p = JSON.parse(String(r.result));
        var d = p && p.data ? p.data : p;
        if (!d || !Array.isArray(d.batches) || !Array.isArray(d.sales) || !Array.isArray(d.expenses)) throw new Error('bad');
        var cnt = d.batches.length + d.sales.length + d.expenses.length + (d.deaths ? d.deaths.length : 0);
        if (!window.confirm('هيتم استبدال كل البيانات اللي على الموبايل بالنسخة دي (' + cnt + ' عملية). نكمل؟')) return;
        state = {
          batches: d.batches, sales: d.sales, expenses: d.expenses, deaths: Array.isArray(d.deaths) ? d.deaths : [],
          types: Array.isArray(d.types) && d.types.length ? d.types : DEFAULT_TYPES.slice(), seq: d.seq || 1
        };
        save();
        var mm = readMeta(); mm.lastRestore = today(); writeMeta(mm);
        render(); toast('البيانات رجعت من النسخة');
      } catch (e) { window.alert('الملف مش مقروء.'); }
    };
    r.readAsText(file);
  }

  function render() {
    renderHome(); renderOps(); renderReports(); renderMore();
    $('#f-type-exp').innerHTML = state.types.map(function (t) { return '<option value="' + esc(t) + '">' + esc(t) + '</option>'; }).join('');
  }

  function bind() {
    $$('.tab').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-view')); }); });
    $$('[data-goto]').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-goto')); }); });
    $('#btn-settings').addEventListener('click', function () { show('more'); });

    document.addEventListener('click', function (ev) {
      var add = ev.target.closest('[data-add]');
      if (add) {
        var k = add.getAttribute('data-add');
        if (k === 'menu') { $('#pick-backdrop').hidden = false; return; }
        $('#pick-backdrop').hidden = true;
        openSheet(k, null);
        return;
      }
      var del = ev.target.closest('[data-del]');
      if (del) { askDelete(del.getAttribute('data-kind'), del.getAttribute('data-del')); return; }
      var main = ev.target.closest('.op-main');
      if (main) {
        var row = main.closest('.op');
        var kind = row.getAttribute('data-kind');
        var e = findEntry(kind, row.getAttribute('data-id'));
        if (e) openSheet(kind, e);
        return;
      }
      var per = ev.target.closest('[data-period]');
      if (per) {
        repPeriod = per.getAttribute('data-period');
        $$('#rep-period button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-period') === repPeriod); });
        show('reports');
        return;
      }
      var more = ev.target.closest('[data-more]');
      if (more) { openPanel(more.getAttribute('data-more')); return; }
      var rmCat = ev.target.closest('[data-rm-cat]');
      if (rmCat) {
        var c = rmCat.getAttribute('data-rm-cat');
        state.types = state.types.filter(function (x) { return x !== c; });
        save(); render(); openPanel('cats'); toast('اتمسح');
        return;
      }
      if (ev.target.id === 'add-cat') {
        var v = ($('#new-cat').value || '').trim();
        if (v && state.types.indexOf(v) === -1) { state.types.push(v); save(); render(); openPanel('cats'); toast('اتضاف'); }
        return;
      }
      if (ev.target.id === 'btn-backup' || ev.target.id === 'btn-backup-now') { backup(); return; }
      if (ev.target.id === 'btn-restore') { $('#file-restore').click(); return; }
      if (ev.target.id === 'btn-wipe') {
        if (window.confirm('هيتم مسح كل البيانات نهائيًا. متأكد؟')) { state = blank(); save(); render(); openPanel('backup'); toast('اتمسح كله'); }
        return;
      }
    });

    document.addEventListener('change', function (ev) {
      if (ev.target.id === 'file-restore' && ev.target.files && ev.target.files[0]) {
        restore(ev.target.files[0]); ev.target.value = '';
      }
    });

    $('#ops-type-filter').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-ops-type]'); if (!b) return;
      opsType = b.getAttribute('data-ops-type');
      $$('#ops-type-filter .chip').forEach(function (x) { x.classList.toggle('on', x === b); });
      renderOps();
    });
    $('#ops-period-filter').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-ops-period]'); if (!b) return;
      opsPeriod = b.getAttribute('data-ops-period');
      $$('#ops-period-filter .chip').forEach(function (x) { x.classList.toggle('on', x === b); });
      renderOps();
    });
    $('#rep-period').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-period]'); if (!b) return;
      repPeriod = b.getAttribute('data-period');
      $$('#rep-period button').forEach(function (x) { x.classList.toggle('on', x === b); });
      renderReports();
    });
    $('#btn-csv').addEventListener('click', exportCSV);
    $('#btn-pdf').addEventListener('click', function () {
      $('#rep-print-text').textContent = reportText();
      $('#rep-print-area').hidden = false;
      setTimeout(function () { window.print(); }, 120);
    });

    $('#fab').addEventListener('click', function () { $('#pick-backdrop').hidden = false; });
    $('#pick-close').addEventListener('click', function () { $('#pick-backdrop').hidden = true; });
    $('#pick-backdrop').addEventListener('click', function (ev) { if (ev.target === this) this.hidden = true; });

    $('#entry-form').addEventListener('submit', submitForm);
    $('#sheet-close').addEventListener('click', closeSheet);
    $('#btn-cancel').addEventListener('click', closeSheet);
    $('#sheet-backdrop').addEventListener('click', function (ev) { if (ev.target === this) closeSheet(); });
    ['#f-heads', '#f-price', '#f-exp-amount'].forEach(function (sel) { $(sel).addEventListener('input', updateAmount); });
  }

  bind();
  render();
  show('home');

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').catch(function () {}); });
  }
  window.__app = { state: function () { return state; }, totals: totalsFor, heads: headCounts, today: today };
})();
