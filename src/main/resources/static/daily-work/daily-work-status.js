/* Leonardo Story 7101: a Daily Work story's status, one button that steps through them.
 *
 * Tony (2026-12-15): "Can we have these states, and a toggle button of some kind that scrolls through them and saves
 * after idle for 2 seconds: Open, In Progress, Done, Closed". Each tap moves the button to the next status at once;
 * the story is saved 2 seconds after the LAST tap, so stepping past a status never saves it. Closed is the same as
 * resolved (the To Do tab and the Open filter drop it); Done is finished but not yet checked.
 *
 *   DWStatus.html(entry, testid?)   the button for a story (entry.id, entry.status)
 *   DWStatus.onSaved = fn(id, code) the page redraws after a save (set by each page)
 *   DWStatus.pending()              how many stories still wait for their save
 *
 * Leonardo Story 7154 (2026-12-23): the waiting status lives with its timer (a redraw keeps it), and hiding or
 * leaving the page saves at once.
 *
 * One click listener for every page, in the capture phase, so a tap never also folds the story's card or band.
 */
(function () {
    'use strict';
    if (window.DWStatus) return;

    var ORDER = ['open', 'inprogress', 'done', 'closed'];
    var LABEL = { open: 'Open', inprogress: 'In Progress', done: 'Done', closed: 'Closed' };
    var IDLE_MS = 2000;
    var mTimers = {};   // story id -> { timer, from, to }

    function codeOf(e) {
        // Leonardo Story 7154: a tap still waiting for its save wins, so a redraw inside the wait keeps it.
        var w = e && mTimers[String(e.id)];
        if (w && w.to) return w.to;
        var s = String((e && e.status) || '').toLowerCase();
        if (ORDER.indexOf(s) >= 0) return s;
        return e && e.resolvedDate ? 'closed' : 'open';
    }
    function next(code) { return ORDER[(ORDER.indexOf(code) + 1) % ORDER.length]; }
    function title(code) {
        return 'Status: ' + LABEL[code] + '. Tap for ' + LABEL[next(code)] + '; it saves 2 seconds after your last tap.';
    }
    function paint(btn, code) {
        btn.setAttribute('data-code', code);
        btn.className = 'dw-st-btn st-' + code + (mTimers[btn.getAttribute('data-dw-status')] ? ' waiting' : '');
        btn.textContent = LABEL[code];
        btn.title = title(code);
        btn.setAttribute('aria-label', title(code));
    }

    function html(e, testid) {
        var code = codeOf(e);
        return '<button type="button" class="dw-st-btn st-' + code + '" data-dw-status="' + e.id + '" data-code="' + code + '"' +
            ' title="' + title(code) + '" aria-label="' + title(code) + '" data-testid="' + (testid || 'dw-status') + '">' + LABEL[code] + '</button>';
    }

    async function save(id) {
        var w = mTimers[id];
        delete mTimers[id];
        // Leonardo Story 7154: the status to save is the one the taps reached, kept with the timer. It used to be
        // read off the button, and a list redrawn inside the 2-second wait drew the OLD status, so nothing saved.
        var code = w ? w.to : null;
        if (!code || code === w.from) {   // stepped all the way round: nothing to save
            Array.prototype.forEach.call(document.querySelectorAll('[data-dw-status="' + id + '"]'), function (b) { b.classList.remove('waiting'); });
            return;
        }
        var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + id + '/status', { status: code }, 'PUT');
        if (!r || !r.ok) {
            Array.prototype.forEach.call(document.querySelectorAll('[data-dw-status="' + id + '"]'), function (b) { paint(b, w.from); });
            var msg = r && r.data && r.data.error ? r.data.error : 'The status was not saved.';
            if (window.Picasso && window.Picasso.error) await window.Picasso.error(msg);
            return;
        }
        if (typeof window.DWStatus.onSaved === 'function') {
            try { await window.DWStatus.onSaved(id, code); } catch (e) { /* the button already shows it */ }
        }
    }

    document.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-dw-status]') : null;
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        var id = btn.getAttribute('data-dw-status');
        var from = btn.getAttribute('data-code');
        var w = mTimers[id];
        if (w) window.clearTimeout(w.timer); else w = mTimers[id] = { from: from };
        var code = next(from);
        w.to = code;
        w.timer = window.setTimeout(function () { save(id); }, IDLE_MS);
        // Every button for this story on the page steps together (a card head and its body, say).
        Array.prototype.forEach.call(document.querySelectorAll('[data-dw-status="' + id + '"]'), function (b) { paint(b, code); });
    }, true);

    // Leonardo Story 7154: leaving or hiding the page inside the wait saves at once instead of losing the tap.
    function saveAllNow() {
        Object.keys(mTimers).forEach(function (id) { window.clearTimeout(mTimers[id].timer); save(id); });
    }
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') saveAllNow(); });
    window.addEventListener('pagehide', saveAllNow);

    window.DWStatus = {
        ORDER: ORDER, LABEL: LABEL, IDLE_MS: IDLE_MS,
        html: html, codeOf: codeOf,
        pending: function () { return Object.keys(mTimers).length; },
        onSaved: null
    };
})();
