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
                '<span class="ut-sub">the last ' + (n === 1 ? 'finished update' : n + ' finished updates') + ', the slowest step in bold</span>' +
                '<span class="ut-whole">' + (whole ? secs(whole.avgMs) + ' on average' : '') + '</span>' +
                '<span class="ut-chev" aria-hidden="true">&#9662;</span>' +
              '</div>' +
              '<div class="ut-body">' + averagesTable(mAverages, false) + '</div>' +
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
                   stepsTable(r, false) +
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
    function paint() {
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
        if (mAverages.length && open.avg) html += '<h2>Where the time goes</h2>' + averagesTable(mAverages, true);
        if (!mRuns.length) return html + '<p>No update has been timed yet.</p>';
        html += '<h2>' + (mRuns.length === 1 ? 'One update' : mRuns.length + ' updates') + '</h2>';
        mRuns.forEach(function (r) {
            html += '<h3>' + esc(dateTime(r.finished)) + ', ' + esc(versions(r)) + ', ' + esc(OUTCOME[r.outcome] || r.outcome) + ', ' + secs(r.wholeMs) + '</h3>';
            if (open['run.' + r.id]) html += (r.message ? '<p>' + esc(r.message) + '</p>' : '') + stepsTable(r, true);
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
