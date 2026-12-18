/*
 * picasso-fold-all.js -- the one Fold All icon toggle (Story 7127, Echo, Story 5653).
 *
 * Tony, 2026-12-18: "We only use the icon toggle, regardless of app." Every place in Echo that folds or
 * opens a whole list uses this: the double wedge, icon only, with a tooltip saying what the next tap does.
 *   &#9656;&#9656; (two closed wedges) = a tap FOLDS
 *   &#9662;&#9662; (two open wedges)   = a tap OPENS
 * Never a worded "Expand all" / "Collapse all" button.
 *
 * Two shapes:
 *   PicassoFoldAll.attach(btn, {
 *       anyOpen: function () { return true if anything is open },
 *       fold: function () { ... }, open: function () { ... },
 *       what: 'project'                      // tooltip: "Fold every project" / "Open every project"
 *   });
 *   PicassoFoldAll.attach(btn, {            // a grouped list that steps through its levels
 *       next: function () { return { fold: true|false, tip: 'Open the groups' }; },
 *       step: function () { ... do the next step ... }
 *   });
 * Optional: scope (an element, or a function returning one). When given, the icon repaints itself whenever
 * the scope redraws (a MutationObserver), so a single fold tapped in the list keeps the icon true without
 * the page calling refresh(). attach() returns { refresh } for pages that redraw elsewhere.
 * PicassoFoldAll.paint(btn, fold, tip) paints a button a page builds and handles itself.
 */
(function () {
    'use strict';

    var FOLD = String.fromCharCode(0x25B8, 0x25B8), OPEN = String.fromCharCode(0x25BE, 0x25BE);

    function paint(btn, fold, tip) {
        if (!btn) return;
        var sym = fold ? FOLD : OPEN;
        // Only touch what changed: an observer watching a scope that holds the button must not loop.
        if (btn.textContent !== sym) btn.textContent = sym;
        if (btn.title !== tip) btn.title = tip;
        if (btn.getAttribute('aria-label') !== tip) btn.setAttribute('aria-label', tip);
        var next = fold ? 'fold' : 'open';
        if (btn.getAttribute('data-fold-next') !== next) btn.setAttribute('data-fold-next', next);
        if (!btn.classList.contains('pfa-btn')) btn.classList.add('pfa-btn');
    }

    function attach(btn, opts) {
        if (!btn || !opts) return { refresh: function () {} };
        function state() {
            if (opts.next) return opts.next();
            var open = !!opts.anyOpen();
            var what = opts.what || 'one';
            return { fold: open, tip: (open ? 'Fold every ' : 'Open every ') + what };
        }
        function refresh() { paint(btn, state().fold, state().tip); }
        btn.addEventListener('click', function () {
            var r;
            if (opts.step) r = opts.step();
            else r = state().fold ? opts.fold() : opts.open();
            refresh();
            if (r && typeof r.then === 'function') r.then(refresh, refresh);
        });
        var scope = typeof opts.scope === 'function' ? opts.scope() : opts.scope;
        if (scope && window.MutationObserver) {
            var queued = false;
            new MutationObserver(function () {
                if (queued) return;
                queued = true;
                (window.requestAnimationFrame || setTimeout)(function () { queued = false; refresh(); });
            }).observe(scope, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-expanded', 'hidden'] });
        }
        refresh();
        return { refresh: refresh };
    }

    window.PicassoFoldAll = { attach: attach, paint: paint, FOLD: FOLD, OPEN: OPEN };
})();
