/* Leonardo Story 7045 (Echo, 2026-12-09): Settings -> Update Times.
 *
 * Tony: "I would like a UI page in echo that allows me to see the times and such myself." Update-Echo.ps1 times every
 * piece of an update and the whole (on its own clock, from the Update button), and saves them in one call at the end.
 * This page shows:
 *   - Where the time goes: each step's average and longest time over the last 10 finished updates, the time between
 *     the steps, and the whole update.
 *   - Every update, newest first, one folding card each: its steps with when each started, how long it took and a
 *     bar for its share of the whole; then the time between the steps and the whole.
 * Folds are remembered in the database (PicassoViewState, echo.ut.*); a card never folded before is open when it is
 * the newest update or the averages, folded otherwise. Print is a report of what the page shows.
 *
 * Story 7056 (2026-12-10). Tony: "add ... a summary of each run that has category times ... 1. Downloading / pulling
 * 2 Service stopping and starting. 3. SQL times, which combine times for all SQL operations. ... a toggle that shows one
 * or the other, as I never want to see them both at once. Then have drill down that lets me click into the detail for
 * any one of them." Categories / Steps switches every card at once (remembered, echo.ut.view; Categories when never
 * chosen). A category's row opens its steps in a modal. Steps are sorted into categories here, by name (CATS).
 */
(function () {
    'use strict';
    var VS = 'echo.ut.';
    var PAGE = 50;
    var mRuns = [];
    var mAverages = [];
    var mTotal = 0;
    var mLastN = 10;

    function $(id) { return document.getElementById(id); }
    function esc(s) {
        return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function secs(ms) {
        var n = Number(ms) || 0;
        if (n < 10000) return (n / 1000).toFixed(1) + ' s';
        if (n < 60000) return Math.round(n / 1000) + ' s';
        var m = Math.floor(n / 60000), s = Math.round((n % 60000) / 1000);
        if (s === 60) { m++; s = 0; }
        return m + ' min ' + s + ' s';
    }
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function parse(iso) { return iso ? new Date(iso) : null; }
    function dateTime(iso) {
        var d = parse(iso);
        if (!d || isNaN(d)) return '';
        var h = d.getHours(), ap = h < 12 ? 'AM' : 'PM';
        h = h % 12 || 12;
        return pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear() + ' ' + pad(h) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + ' ' + ap;
    }
    function timeOnly(iso) {
        var d = parse(iso);
        if (!d || isNaN(d)) return '';
        var h = d.getHours(), ap = h < 12 ? 'AM' : 'PM';
        h = h % 12 || 12;
        return pad(h) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + '.' + String(d.getMilliseconds() + 1000).slice(1) + ' ' + ap;
    }
    var OUTCOME = { done: 'Done', uptodate: 'Already up to date', failed: 'Failed' };

    // ---- Story 7056: categories ----------------------------------------------------------------------------------
    // A step belongs to the first category whose rule matches its name; anything else is Other steps.
    var CATS = [
        { key: 'download', name: 'Download and pull', note: 'getting the new program: git pull, or finding and downloading the release',
          test: /^(Get the newest source|Find and check the newest release|Download the program)/i },
        { key: 'service', name: 'Stop and start Echo', note: 'stopping Echo, starting it, and waiting until it answers',
          test: /^(Stop Echo|Start Echo|Check that Echo answers)/i },
        { key: 'sql', name: 'SQL', note: 'every database step: the backup and the database update, all its scripts',
          test: /^(Database\b|Back up the database)/i },
        { key: 'other', name: 'Other steps', note: 'getting ready, checks, swapping the program in', test: null }
    ];
    function catOf(stepName) {
        for (var i = 0; i < CATS.length; i++) if (CATS[i].test && CATS[i].test.test(stepName || '')) return CATS[i];
        return CATS[CATS.length - 1];
    }
    /** One update's time per category: [{cat, ms, steps}], every category listed, in CATS order. */
    function categoriesOf(r) {
        var out = CATS.map(function (c) { return { cat: c, ms: 0, steps: [] }; });
        (r.steps || []).forEach(function (s) {
            var c = catOf(s.name), row = out.filter(function (o) { return o.cat === c; })[0];
            row.ms += Number(s.ms) || 0; row.steps.push(s);
        });
        return out;
    }
    function view() { return vsGet('view') === 'steps' ? 'steps' : 'categories'; }
    function bar(ms, base, cls, forPrint) {
        return forPrint ? '' : '<td class="bar"><div class="ut-bar ' + (cls || '') + '" style="width:' + Math.min(100, Math.round((Number(ms) || 0) * 100 / Math.max(1, base))) + '%"></div></td>';
    }
    function catTable(r, forPrint) {
        var cats = categoriesOf(r), base = Math.max(1, r.wholeMs), biggest = null;
        cats.forEach(function (c) { if (c.steps.length && (!biggest || c.ms > biggest.ms)) biggest = c; });
        return '<table class="ut-steps ut-cats" data-testid="ut-cat-table"><thead><tr><th>Category</th><th class="num">Took</th><th class="num">Steps</th>' +
               (forPrint ? '' : '<th class="bar">Share of the whole</th><th class="go"></th>') + '</tr></thead><tbody>' +
               cats.map(function (c) {
                   var drill = !forPrint && c.steps.length;
                   return '<tr class="' + (c === biggest ? 'slowest' : '') + (drill ? ' ut-drillrow' : '') + '" data-cat="' + c.cat.key + '" data-testid="ut-cat-row">' +
                          '<td class="name">' + esc(c.cat.name) + '</td><td class="num">' + secs(c.ms) + '</td><td class="num">' + c.steps.length + '</td>' +
                          bar(c.ms, base, '', forPrint) +
                          (forPrint ? '' : '<td class="go">' + (drill ? '<button type="button" class="ut-btn ut-small" data-drill="' + c.cat.key + '" data-testid="ut-cat-drill">Steps</button>' : '') + '</td>') + '</tr>';
               }).join('') +
               '<tr class="between" data-testid="ut-between-row"><td class="name">Between the steps</td><td class="num">' + secs(r.betweenMs) + '</td><td></td>' +
                 bar(r.betweenMs, base, 'between', forPrint) + (forPrint ? '' : '<td></td>') + '</tr>' +
               '<tr class="whole" data-testid="ut-whole-row"><td class="name">The whole update</td><td class="num">' + secs(r.wholeMs) + '</td><td class="num">' + (r.steps || []).length + '</td>' +
                 bar(r.wholeMs, base, 'whole', forPrint) + (forPrint ? '' : '<td></td>') + '</tr>' +
               '</tbody></table>';
    }
    /** The averages by category: over the last finished updates loaded (the same ones the step averages use). */
    function catAverages() {
        var done = mRuns.filter(function (r) { return r.outcome === 'done'; }).slice(0, mLastN);
        var rows = CATS.map(function (c) { return { cat: c, total: 0, max: 0, runs: 0 }; });
        var whole = { total: 0, max: 0 }, between = { total: 0, max: 0 };
        done.forEach(function (r) {
            categoriesOf(r).forEach(function (c, i) {
                if (!c.steps.length) return;
                rows[i].total += c.ms; rows[i].max = Math.max(rows[i].max, c.ms); rows[i].runs++;
            });
            whole.total += r.wholeMs || 0; whole.max = Math.max(whole.max, r.wholeMs || 0);
            between.total += r.betweenMs || 0; between.max = Math.max(between.max, r.betweenMs || 0);
        });
        return { n: done.length, rows: rows, whole: whole, between: between };
    }
    function catAvgTable(forPrint) {
        var a = catAverages(), n = Math.max(1, a.n), base = a.whole.total / n, biggest = null;
        a.rows.forEach(function (r) { if (r.runs && (!biggest || r.total / r.runs > biggest.total / biggest.runs)) biggest = r; });
        function line(cls, name, avg, max, inn, barCls, key) {
            var drill = !forPrint && key;
            return '<tr class="' + cls + (drill ? ' ut-drillrow' : '') + '"' + (key ? ' data-cat="' + key + '"' : '') + ' data-testid="ut-avg-cat-row"><td class="name">' + esc(name) + '</td>' +
                   '<td class="num">' + secs(avg) + '</td><td class="num">' + secs(max) + '</td><td class="num">' + inn + '</td>' + bar(avg, base, barCls, forPrint) +
                   (forPrint ? '' : '<td class="go">' + (drill ? '<button type="button" class="ut-btn ut-small" data-drill-avg="' + key + '" data-testid="ut-avg-cat-drill">Steps</button>' : '') + '</td>') + '</tr>';
        }
        return '<table class="ut-steps ut-cats" data-testid="ut-avg-cat-table"><thead><tr><th>Category</th><th class="num">Average</th><th class="num">Longest</th><th class="num">In</th>' +
               (forPrint ? '' : '<th class="bar">Share of the whole</th><th class="go"></th>') + '</tr></thead><tbody>' +
               a.rows.map(function (r) {
                   return line(r === biggest ? 'slowest' : '', r.cat.name, r.runs ? r.total / r.runs : 0, r.max, r.runs + ' of ' + a.n, '', r.runs ? r.cat.key : null);
               }).join('') +
               line('between', 'Between the steps', a.between.total / n, a.between.max, a.n + ' of ' + a.n, 'between', null) +
               line('whole', 'The whole update', a.whole.total / n, a.whole.max, a.n + ' of ' + a.n, 'whole', null) +
               '</tbody></table>';
    }

    // ---- Story 7056: the drill-down modal ---------------------------------------------------------------------------
    function openDrill(title, sub, html) {
        $('utDrillTitle').textContent = title;
        $('utDrillSub').textContent = sub;
        $('utDrillBody').innerHTML = html;
        $('utDrill').classList.add('open');
        $('utDrillClose').focus();
    }
    function closeDrill() { $('utDrill').classList.remove('open'); }
    function drillRun(r, key) {
        var c = categoriesOf(r).filter(function (x) { return x.cat.key === key; })[0];
        if (!c) return;
        var base = Math.max(1, c.ms);
        openDrill(c.cat.name + ': ' + secs(c.ms), dateTime(r.finished) + ', ' + versions(r) + '. ' + c.cat.note + '.',
            '<table class="ut-steps" data-testid="ut-drill-table"><thead><tr><th class="num">#</th><th>Step</th><th class="when">Started</th><th class="num">Took</th>' +
            '<th class="bar">Share of ' + esc(c.cat.name) + '</th><th class="detail">Detail</th></tr></thead><tbody>' +
            c.steps.map(function (s) {
                return '<tr data-testid="ut-drill-row"><td class="num">' + s.number + '</td><td class="name">' + esc(s.name) + '</td><td class="when">' + esc(timeOnly(s.started)) + '</td>' +
                       '<td class="num">' + secs(s.ms) + '</td>' + bar(s.ms, base, '', false) + '<td class="detail">' + esc(s.detail || '') + '</td></tr>';
            }).join('') +
            '<tr class="whole"><td></td><td class="name">' + esc(c.cat.name) + ', all ' + c.steps.length + '</td><td class="when"></td><td class="num">' + secs(c.ms) + '</td>' +
            bar(c.ms, base, 'whole', false) + '<td class="detail">' + Math.round(c.ms * 100 / Math.max(1, r.wholeMs)) + '% of the whole update</td></tr></tbody></table>');
    }
    function drillAverage(key) {
        var c = CATS.filter(function (x) { return x.key === key; })[0];
        var steps = mAverages.filter(function (a) { return a.kind === 'step' && catOf(a.name) === c; });
        var total = steps.reduce(function (t, a) { return t + (a.avgMs || 0); }, 0);
        openDrill(c.name + ': ' + secs(total) + ' on average', 'Each step\'s average over the last finished updates. ' + c.note + '.',
            '<table class="ut-steps" data-testid="ut-drill-table"><thead><tr><th>Step</th><th class="num">Average</th><th class="num">Longest</th><th class="num">In</th>' +
            '<th class="bar">Share of ' + esc(c.name) + '</th></tr></thead><tbody>' +
            steps.map(function (a) {
                return '<tr data-testid="ut-drill-row"><td class="name">' + esc(a.name) + '</td><td class="num">' + secs(a.avgMs) + '</td><td class="num">' + secs(a.maxMs) + '</td>' +
                       '<td class="num">' + a.runCount + ' of ' + a.ofRuns + '</td>' + bar(a.avgMs, Math.max(1, total), '', false) + '</tr>';
            }).join('') + '</tbody></table>');
    }

    // ---- folds, remembered in the database ------------------------------------------------------------------------
    function vsGet(k) { try { return (window.PicassoViewState && window.PicassoViewState.get(VS + k)) || ''; } catch (e) { return ''; } }
    function vsSet(k, v) { try { if (window.PicassoViewState) window.PicassoViewState.set(VS + k, v); } catch (e) { /* a fold is a nicety */ } }
    function isFolded(key, openByDefault) {
        var v = vsGet('fold.' + key);
        if (v === '1') return true;
        if (v === '0') return false;
        return !openByDefault;
    }
    function cards() { return Array.prototype.slice.call(document.querySelectorAll('.ut-card')); }
    function setFold(card, folded, remember) {
        card.classList.toggle('folded', folded);
        card.querySelector('.ut-head').setAttribute('aria-expanded', folded ? 'false' : 'true');
        if (remember) vsSet('fold.' + card.getAttribute('data-key'), folded ? '1' : '0');
    }
    function paintFoldAll() {
        var anyOpen = cards().some(function (c) { return !c.classList.contains('folded'); });
        $('btnFoldAll').textContent = anyOpen ? 'Fold all' : 'Open all';
        $('btnFoldAll').title = anyOpen ? 'Fold every card' : 'Open every card';
        $('btnFoldAll').disabled = cards().length === 0;
    }
    function wireCard(card) {
        var head = card.querySelector('.ut-head');
        function toggle() { setFold(card, !card.classList.contains('folded'), true); paintFoldAll(); }
        head.addEventListener('click', toggle);
        head.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    }

    // ---- where the time goes ---------------------------------------------------------------------------------------
    function averagesTable(avgs, forPrint) {
        var whole = avgs.filter(function (a) { return a.kind === 'whole'; })[0];
        var base = whole ? whole.avgMs : Math.max.apply(null, avgs.map(function (a) { return a.avgMs; }).concat([1]));
        var slowest = null;
        avgs.forEach(function (a) { if (a.kind === 'step' && (!slowest || a.avgMs > slowest.avgMs)) slowest = a; });
        return '<table class="ut-steps" data-testid="ut-avg-table"><thead><tr><th>Step</th><th class="num">Average</th><th class="num">Longest</th>' +
               '<th class="num">In</th>' + (forPrint ? '' : '<th class="bar">Share of the whole</th>') + '</tr></thead><tbody>' +
               avgs.map(function (a) {
                   var cls = a.kind === 'step' ? (a === slowest ? 'slowest' : '') : a.kind;
                   var pct = base ? Math.min(100, Math.round(a.avgMs * 100 / base)) : 0;
                   return '<tr class="' + cls + '" data-testid="ut-avg-row"><td class="name">' + esc(a.name) + '</td>' +
                          '<td class="num">' + secs(a.avgMs) + '</td><td class="num">' + secs(a.maxMs) + '</td>' +
                          '<td class="num">' + a.runCount + ' of ' + a.ofRuns + '</td>' +
                          (forPrint ? '' : '<td class="bar"><div class="ut-bar ' + (a.kind === 'step' ? '' : a.kind) + '" style="width:' + pct + '%"></div></td>') + '</tr>';
               }).join('') + '</tbody></table>';
    }
    function paintAverages() {
        var host = $('utAverages');
        if (!mAverages.length) { host.innerHTML = ''; return; }
        var whole = mAverages.filter(function (a) { return a.kind === 'whole'; })[0];
        var n = whole ? whole.ofRuns : 0;
        host.innerHTML =
            '<div class="ut-card ut-avg" data-key="avg" data-testid="ut-avg-card">' +
              '<div class="ut-head" role="button" tabindex="0" aria-expanded="true" data-testid="ut-avg-head">' +
                '<h2>Where the time goes</h2>' +
                '<span class="ut-sub">the last ' + (n === 1 ? 'finished update' : n + ' finished updates') + ', the slowest ' + (view() === 'categories' ? 'category' : 'step') + ' in bold</span>' +
                '<span class="ut-whole">' + (whole ? secs(whole.avgMs) + ' on average' : '') + '</span>' +
                '<span class="ut-chev" aria-hidden="true">&#9662;</span>' +
              '</div>' +
              '<div class="ut-body">' + (view() === 'categories' ? catAvgTable(false) : averagesTable(mAverages, false)) + '</div>' +
            '</div>';
        var card = host.querySelector('.ut-card');
        setFold(card, isFolded('avg', true), false);
        wireCard(card);
    }

    // ---- one update ------------------------------------------------------------------------------------------------
    function versions(r) {
        if (r.fromVersion && r.releaseVersion && r.fromVersion !== r.releaseVersion) return 'Echo ' + r.fromVersion + ' to ' + r.releaseVersion;
        if (r.releaseVersion) return 'Echo ' + r.releaseVersion;
        return 'Echo';
    }
    function stepsTable(r, forPrint) {
        var base = Math.max(1, r.wholeMs);
        var slowest = null;
        (r.steps || []).forEach(function (s) { if (!slowest || s.ms > slowest.ms) slowest = s; });
        function bar(ms, cls) { return forPrint ? '' : '<td class="bar"><div class="ut-bar ' + (cls || '') + '" style="width:' + Math.min(100, Math.round(ms * 100 / base)) + '%"></div></td>'; }
        return '<table class="ut-steps" data-testid="ut-step-table"><thead><tr><th class="num">#</th><th>Step</th><th class="when">Started</th>' +
               '<th class="num">Took</th>' + (forPrint ? '' : '<th class="bar">Share of the whole</th>') + '<th class="detail">Detail</th></tr></thead><tbody>' +
               (r.steps || []).map(function (s) {
                   return '<tr class="' + (s === slowest ? 'slowest' : '') + '" data-testid="ut-step-row"><td class="num">' + s.number + '</td>' +
                          '<td class="name">' + esc(s.name) + '</td><td class="when">' + esc(timeOnly(s.started)) + '</td>' +
                          '<td class="num">' + secs(s.ms) + '</td>' + bar(s.ms) + '<td class="detail">' + esc(s.detail || '') + '</td></tr>';
               }).join('') +
               '<tr class="between" data-testid="ut-between-row"><td></td><td class="name">Between the steps</td><td class="when"></td>' +
                 '<td class="num">' + secs(r.betweenMs) + '</td>' + bar(r.betweenMs, 'between') + '<td class="detail">time no step accounts for</td></tr>' +
               '<tr class="whole" data-testid="ut-whole-row"><td></td><td class="name">The whole update</td><td class="when">' + esc(timeOnly(r.requested || r.processStart)) + '</td>' +
                 '<td class="num">' + secs(r.wholeMs) + '</td>' + bar(r.wholeMs, 'whole') +
                 '<td class="detail">' + (r.startedBy === 'button' ? 'from the Update button' : 'from a window') + ' to the end</td></tr>' +
               '</tbody></table>';
    }
    function runCard(r, i) {
        var key = 'run.' + r.id;
        return '<div class="ut-card ' + esc(r.outcome) + '" data-key="' + key + '" data-id="' + r.id + '" data-testid="ut-run-card">' +
                 '<div class="ut-head" role="button" tabindex="0" aria-expanded="true" data-testid="ut-run-head">' +
                   '<h2>' + esc(dateTime(r.finished)) + '</h2>' +
                   '<span class="ut-sub">' + esc(versions(r)) + '</span>' +
                   '<span class="ut-pill ' + esc(r.outcome) + '">' + esc(OUTCOME[r.outcome] || r.outcome) + '</span>' +
                   '<span class="ut-whole" data-testid="ut-run-whole">' + secs(r.wholeMs) + '</span>' +
                   '<span class="ut-chev" aria-hidden="true">&#9662;</span>' +
                 '</div>' +
                 '<div class="ut-body">' +
                   (r.message ? '<p class="ut-msg">' + esc(r.message) + '</p>' : '') +
                   (view() === 'categories' ? catTable(r, false) : stepsTable(r, false)) +
                 '</div>' +
               '</div>';
    }
    function paintRuns() {
        if (!mRuns.length) {
            $('utList').innerHTML = '<div class="ut-empty" data-testid="ut-empty">No update has been timed yet. Updates are timed from the second update ' +
                'after Echo 1.49.0 arrives, because the first one still runs the old update steps.</div>';
        } else {
            $('utList').innerHTML = mRuns.map(runCard).join('');
            Array.prototype.slice.call($('utList').querySelectorAll('.ut-card')).forEach(function (card, i) {
                setFold(card, isFolded(card.getAttribute('data-key'), i === 0), false);
                wireCard(card);
            });
        }
        $('utMore').hidden = mRuns.length >= mTotal;
    }
    function paintIntro() {
        if (!mTotal) { $('utIntro').textContent = 'Every update Echo makes is timed here, piece by piece.'; return; }
        var last = mRuns[0];
        $('utIntro').textContent = (mTotal === 1 ? 'One update' : mTotal + ' updates') + ' timed. The last one, on ' + dateTime(last.finished) +
            ', took ' + secs(last.wholeMs) + ' from start to finish. Tap an update to see its steps.';
    }
    function paintView() {
        var v = view();
        ['categories', 'steps'].forEach(function (k) {
            var b = $(k === 'categories' ? 'btnViewCats' : 'btnViewSteps');
            b.classList.toggle('on', v === k);
            b.setAttribute('aria-pressed', v === k ? 'true' : 'false');
        });
    }
    function paint() {
        paintView();
        paintAverages();
        paintRuns();
        paintIntro();
        paintFoldAll();
        $('statusBar').textContent = 'Echo | Update Times | ' + mTotal + (mTotal === 1 ? ' update' : ' updates') + ' timed';
    }

    // ---- loading ---------------------------------------------------------------------------------------------------
    async function load(append) {
        var offset = append ? mRuns.length : 0;
        var r = await window.LWAuth.apiGet('/api/system/update/runs?offset=' + offset + '&pageSize=' + PAGE + '&lastN=' + mLastN);
        if (!r || !r.ok || !r.data) {
            await window.Picasso.error(window.LWAuth.errorText(r, 'Reading the update times failed'), { title: 'Update Times' });
            if (!append) $('utIntro').textContent = 'The update times could not be read.';
            return;
        }
        mTotal = r.data.total || (append ? mTotal : 0);
        mAverages = r.data.averages || [];
        mRuns = append ? mRuns.concat(r.data.runs || []) : (r.data.runs || []);
        paint();
    }

    // ---- Print: a report of what the page shows --------------------------------------------------------------------
    function reportHtml() {
        var open = {};
        cards().forEach(function (c) { if (!c.classList.contains('folded')) open[c.getAttribute('data-key')] = 1; });
        var html = '<p>' + esc($('utIntro').textContent) + '</p>';
        var cat = view() === 'categories';
        html += '<p>Shown by ' + (cat ? 'category' : 'step') + '.</p>';
        if (mAverages.length && open.avg) html += '<h2>Where the time goes</h2>' + (cat ? catAvgTable(true) : averagesTable(mAverages, true));
        if (!mRuns.length) return html + '<p>No update has been timed yet.</p>';
        html += '<h2>' + (mRuns.length === 1 ? 'One update' : mRuns.length + ' updates') + '</h2>';
        mRuns.forEach(function (r) {
            html += '<h3>' + esc(dateTime(r.finished)) + ', ' + esc(versions(r)) + ', ' + esc(OUTCOME[r.outcome] || r.outcome) + ', ' + secs(r.wholeMs) + '</h3>';
            if (open['run.' + r.id]) html += (r.message ? '<p>' + esc(r.message) + '</p>' : '') + (cat ? catTable(r, true) : stepsTable(r, true));
        });
        return html;
    }
    $('btnPrint').addEventListener('click', function (e) {
        e.preventDefault();
        $('utReport').innerHTML = reportHtml();
        window.Picasso.printThisPage({ selector: '#utReport', title: 'Echo Update Times' });
    });

    $('btnFoldAll').addEventListener('click', function () {
        var fold = this.textContent === 'Fold all';
        cards().forEach(function (c) { setFold(c, fold, true); });
        paintFoldAll();
    });
    $('btnReload').addEventListener('click', function () { load(false); });
    // Story 7056: Categories or Steps, never both; the choice is remembered.
    function setView(v) { if (view() === v) return; vsSet('view', v); paint(); }
    $('btnViewCats').addEventListener('click', function () { setView('categories'); });
    $('btnViewSteps').addEventListener('click', function () { setView('steps'); });
    // A category row, or its Steps button, opens that category's steps.
    function onDrill(e) {
        var b = e.target.closest('[data-drill],[data-drill-avg],.ut-drillrow');
        if (!b) return;
        var row = b.closest('tr'), key = b.getAttribute('data-drill') || b.getAttribute('data-drill-avg') || (row && row.getAttribute('data-cat'));
        if (!key) return;
        if (b.closest('.ut-avg')) { drillAverage(key); return; }
        var card = b.closest('.ut-card'), id = card ? +card.getAttribute('data-id') : 0;
        var r = mRuns.filter(function (x) { return x.id === id; })[0];
        if (r) drillRun(r, key);
    }
    $('utList').addEventListener('click', onDrill);
    $('utAverages').addEventListener('click', onDrill);
    $('utDrillX').addEventListener('click', closeDrill);
    $('utDrillClose').addEventListener('click', closeDrill);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('utDrill').classList.contains('open')) closeDrill(); });
    $('btnMore').addEventListener('click', function () { load(true); });

    function paintCrumbs() {
        if (!window.PicassoCrumbs || !$('utCrumbs')) return;
        window.PicassoCrumbs.render($('utCrumbs'), [
            { label: 'Echo', href: '/', testid: 'ut-crumb-echo' },
            { label: 'Settings', href: '/settings/settings.html', testid: 'ut-crumb-settings' }
        ], { page: 'update-times', stubBefore: '#utTitle' });
    }

    (async function () {
        var t = await window.LWAuth.ensureAuth();
        if (!t) return;
        paintCrumbs();
        try { if (window.PicassoViewState) await window.PicassoViewState.sync(VS); } catch (e) { /* folds fall back to defaults */ }
        await load(false);
    })();
})();
