/* Story 6935: Update Echo in a modal.
 *
 * Tony (2026-12-04): "add a menu option for update echo and then make the show log and status and
 * such happen in a modal? It is too nested to easily get to it."
 *
 * window.EchoUpdate.open() shows one sheet with what is running (version, release), how the last
 * update went, the Update now button, Refresh, and the update log (always shown, newest at the
 * bottom). It is opened from the dashboard menu (Echo -> Update Echo), from Settings, and by any
 * page that loads this file with ?update=1 on its address (the Main menu on other pages lands on
 * /settings/settings.html?update=1).
 *
 * The update itself is the same as before: POST /api/system/update starts scripts/Update-Echo.ps1,
 * then the sheet polls the open /api/system/health while Echo restarts and
 * /api/system/update/status until the state is final. Closing the sheet does not stop the wait;
 * opening it again shows where things stand. The modal closes only by its X, Close or Escape.
 *
 * window.EchoUpdate.onChange(fn) lets a page (Settings) hear each status read, to keep its own
 * one-line summary in step.
 */
(function () {
    'use strict';
    if (window.EchoUpdate) return;

    var FINAL = { done: 1, failed: 1, uptodate: 1 };
    var mEl = null;          // the overlay, built on first open
    var mBusy = false;       // an update this page started is being waited on
    var mListeners = [];

    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    function q(sel) { return mEl ? mEl.querySelector(sel) : null; }
    function pause(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
    function stamp(s) { return String(s || '').replace('T', ' ').replace(/\.\d+$/, ''); }

    function build() {
        if (mEl) return mEl;
        mEl = document.createElement('div');
        mEl.className = 'eu-overlay';
        mEl.setAttribute('data-testid', 'update-echo-modal');
        mEl.innerHTML =
            '<div class="eu-sheet" role="dialog" aria-modal="true" aria-labelledby="euTitle">' +
              '<div class="eu-head">' +
                '<h2 id="euTitle">Update Echo</h2>' +
                '<button type="button" class="eu-x" data-testid="update-echo-x" title="Close" aria-label="Close">&times;</button>' +
              '</div>' +
              '<div class="eu-body">' +
                '<table class="eu-facts" data-testid="update-echo-facts"><tr><td>Loading</td></tr></table>' +
                '<div class="eu-state" data-testid="update-echo-state">Loading</div>' +
                '<div class="eu-tools">' +
                  '<button type="button" class="eu-btn primary" data-act="update" data-testid="update-echo-now">Update now</button>' +
                  '<button type="button" class="eu-btn" data-act="refresh" data-testid="update-echo-refresh">Refresh</button>' +
                  // Leonardo Story 7045: how long each update took, piece by piece
                  '<a class="eu-btn" href="/settings/update-times.html" data-testid="update-echo-times">Update Times</a>' +
                '</div>' +
                '<div class="eu-log-title">The update log</div>' +
                '<pre class="eu-log" data-testid="update-echo-log">Loading</pre>' +
              '</div>' +
              '<div class="eu-foot">' +
                '<button type="button" class="eu-btn" data-act="close" data-testid="update-echo-close">Close</button>' +
              '</div>' +
            '</div>';
        document.body.appendChild(mEl);
        q('.eu-x').addEventListener('click', close);
        q('[data-act="close"]').addEventListener('click', close);
        q('[data-act="refresh"]').addEventListener('click', function () { refresh(); });
        q('[data-act="update"]').addEventListener('click', startUpdate);
        return mEl;
    }

    function close() { if (mEl) mEl.classList.remove('show'); }

    function open() {
        build();
        mEl.classList.add('show');
        if (window.Picasso && window.Picasso.modalOpened) window.Picasso.modalOpened(mEl);
        try { q('[data-act="close"]').focus(); } catch (e) { /* focus is a nicety */ }
        refresh();
    }

    function paintAbout(d) {
        if (!mEl) return;
        var rows = d ? [['Version', d.version], ['Release', d.release], ['Running for', d.uptime]]
                     : [['Version', 'not known']];
        q('.eu-facts').innerHTML = rows.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td></tr>'; }).join('');
    }

    function summary(d) {
        if (!d) return '';
        // Leonardo Story 7073: the version comes first ("Running Echo 1.62.1 ..."), and a last update whose message
        // names no version (written by an older update script) says which version it brought.
        var ver = d.current && d.current.version ? 'Echo ' + d.current.version : '';
        var cur = d.current && d.current.tag ? 'Running ' + (ver ? ver + ', release ' : 'release ') + d.current.tag + ' (installed ' + stamp(d.current.installed) + ').'
                                             : 'Running a copy built on this computer.';
        if (d.state === 'running' || d.state === 'starting') return cur + ' Updating now...';
        if (d.state && d.state !== 'none') {
            var msg = String(d.message || '');
            if (d.state === 'done' && !/version/i.test(msg)) {
                var from = d.fromVersion ? 'from version ' + d.fromVersion + ' ' : '';
                if (d.current && d.current.version) msg += ' It went ' + from + 'to version ' + d.current.version + '.';
            }
            return cur + ' Last update (' + stamp(d.finished || d.started) + '): ' + msg;
        }
        return cur + ' No update has run from this Echo yet.';
    }
    function stateClass(d) {
        if (!d) return '';
        if (d.state === 'running' || d.state === 'starting') return ' busy';
        if (d.state === 'failed') return ' bad';
        if (d.state === 'done' || d.state === 'uptodate') return ' ok';
        return '';
    }

    function paintStatus(d) {
        mListeners.forEach(function (fn) { try { fn(d, summary(d), stateClass(d).trim()); } catch (e) { /* a listener's trouble is its own */ } });
        if (!mEl) return;
        var st = q('.eu-state');
        st.textContent = summary(d);
        st.className = 'eu-state' + stateClass(d);
        var log = q('.eu-log');
        var lines = (d && d.logTail) || [];
        var atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 30;
        log.textContent = lines.length ? lines.join('\n') : 'No update log yet.';
        if (atEnd || mBusy) log.scrollTop = log.scrollHeight;
        q('[data-act="update"]').disabled = mBusy || !!(d && d.running);
    }
    function paintText(text, cls) {
        if (!mEl) return;
        var st = q('.eu-state');
        st.textContent = text;
        st.className = 'eu-state' + (cls ? ' ' + cls : '');
    }

    async function loadStatus() {
        var r = await window.LWAuth.apiGet('/api/system/update/status');
        if (r && r.ok) await fillFromVersion(r.data);
        if (r && r.ok) paintStatus(r.data);
        else paintText(window.LWAuth.errorText(r, 'Reading the update status failed'), 'bad');
        return r;
    }
    async function loadAbout() {
        var r = await window.LWAuth.apiGet('/api/system/about');
        paintAbout(r && r.ok ? r.data : null);
    }
    function refresh() {
        if (mBusy) return Promise.resolve();
        return Promise.all([loadAbout(), loadStatus()]);
    }

    async function waitForUpdate() {
        var deadline = Date.now() + 20 * 60 * 1000;
        var wentDown = false;
        while (Date.now() < deadline) {
            await pause(3000);
            var up = false;
            try { up = (await fetch('/api/system/health', { cache: 'no-store' })).ok; } catch (e) { up = false; }
            if (!up) { wentDown = true; paintText('Echo is restarting... this will pick up when it is back.', 'busy'); continue; }
            var r = await window.LWAuth.apiGet('/api/system/update/status');
            if (!r || !r.ok || !r.data) continue;
            paintStatus(r.data);
            if (FINAL[r.data.state] && !r.data.running) return r.data;
        }
        return { state: 'failed', message: 'Echo has not reported back after 20 minutes' + (wentDown ? '' : ' (it never restarted)') + '. Check logs\\update-*.log in the Echo folder.' };
    }

    async function startUpdate() {
        if (mBusy) return;
        var yes = await window.Picasso.yesNo('Update Echo now? It gets the newest Echo from GitHub, backs up the database, updates it and restarts. '
            + 'Echo is unavailable for a minute or so; this window waits and shows the log as it goes.', { title: 'Update Echo' });
        if (!yes) return;
        mBusy = true;
        q('[data-act="update"]').disabled = true;
        q('[data-act="refresh"]').disabled = true;
        // Leonardo Story 7073 (Tony: "the confirmation message at the end should say we went from version 1.1.32 to
        // 1.1.34"): the version before, read here, and the version after, read once Echo is back.
        var before = await aboutVersion();
        var r = await window.LWAuth.apiPost('/api/system/update', null, 'POST');
        if (!r || !r.ok) {
            mBusy = false;
            q('[data-act="update"]').disabled = false;
            q('[data-act="refresh"]').disabled = false;
            await window.Picasso.error(window.LWAuth.errorText(r, 'Starting the update failed'), { title: 'Update Echo' });
            return;
        }
        paintStatus(r.data);
        var d = await waitForUpdate();
        mBusy = false;
        paintStatus(d);
        q('[data-act="refresh"]').disabled = false;
        loadAbout();
        if (d.state === 'failed') { await window.Picasso.error(d.message, { title: 'Update Echo' }); return; }
        var after = await aboutVersion();
        var msg = d.message;
        if (d.state === 'done' && before && after && before !== after) msg = 'Echo went from version ' + before + ' to version ' + after + ' and is running.';
        else if (d.state === 'uptodate' && after) msg = 'Echo is already up to date at version ' + after + '. Nothing was changed.';
        await window.Picasso.message(msg, { title: 'Update Echo' });
    }
    /** Leonardo Story 7073: an update made by an older update script did not record the version it came from; the
     *  release notes know it (the version that ran here before this one). */
    async function fillFromVersion(d) {
        if (!d || d.state !== 'done' || d.fromVersion) return;
        try {
            var n = await window.LWAuth.apiGet('/api/system/release-notes');
            if (n && n.ok && n.data && n.data.previous) d.fromVersion = String(n.data.previous);
        } catch (e) { /* the message still names the version it went to */ }
    }
    /** Leonardo Story 7073: the running version (Settings -> About Echo), or '' when it cannot be read. */
    async function aboutVersion() {
        try {
            var r = await window.LWAuth.apiGet('/api/system/about');
            return r && r.ok && r.data && r.data.version ? String(r.data.version) : '';
        } catch (e) { return ''; }
    }

    window.EchoUpdate = {
        open: open,
        close: close,
        refresh: refresh,
        onChange: function (fn) { if (typeof fn === 'function') mListeners.push(fn); },
        // For a page's own summary line without opening the sheet.
        loadStatus: loadStatus
    };

    // Any link marked data-echo-update opens the sheet in place instead of navigating. So does a Quick
    // Launch tile pointing at it (Story 6935 follow-up, Tony: "an option on the quick launch that is
    // Update Echo, that launches that modal") -- on a page that has the sheet; elsewhere the tile goes
    // to Settings, which opens it from ?update=1.
    document.addEventListener('click', function (e) {
        if (e.defaultPrevented) return;   // Quick Launch's Arrange takes its own taps
        var a = e.target && e.target.closest ? e.target.closest('[data-echo-update], a.ql-tile') : null;
        if (!a) return;
        if (!a.hasAttribute('data-echo-update') && !/\/settings\/settings\.html\?update=1(&|$)/.test(a.getAttribute('href') || '')) return;
        e.preventDefault();
        open();
    });

    // ?update=1 on the address opens it once the page has signed in.
    if (/[?&]update=1(&|$)/.test(window.location.search)) {
        (async function () {
            if (window.LWAuth && window.LWAuth.ensureAuth) { var t = await window.LWAuth.ensureAuth(); if (!t) return; }
            if (document.readyState === 'loading') await new Promise(function (res) { document.addEventListener('DOMContentLoaded', res); });
            open();
        })();
    }
})();
