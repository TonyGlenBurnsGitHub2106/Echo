/* Story 6936: one sepia sheet for Daily Work's small forms (a checklist item, Resolve, Log work).
 *
 * Tony (2026-12-04, Story 6935): edits happen in a sepia modal with Save and Cancel that closes only
 * when one of those (or its X, or Escape) is used -- never by a tap outside. Cancel asks first when
 * anything was typed. This is that modal, once, so every Daily Work form behaves the same.
 *
 *   DWSheet.open({
 *       badge: 'Item', title: 'Add a checklist item',
 *       html: '<label ...>...',                 // the fields (the sheet adds nothing of its own)
 *       saveLabel: 'Save',                       // a button that saves says Save
 *       extraHtml: '<button ...>Delete</button>' // optional buttons on the left of the bottom row
 *       onOpen: function (sheet) { ... },        // wire the fields, set focus
 *       onSave: async function (sheet, warn) { return true to close; warn(text) shows a message },
 *       onExtra: function (button, sheet) { ... } // a click on an extra button
 *   })
 *
 * Uses the Note modal's sepia classes (daily-work.css, .dw-nm-*). Only one sheet at a time.
 */
(function () {
    'use strict';
    if (window.DWSheet) return;

    var mEl = null, mOpts = null, mBusy = false, mStart = '';

    function q(sel) { return mEl.querySelector(sel); }

    function snapshot() {
        // Story 6959: the formatting toolbar's own boxes (link address, font, size) are not something "typed".
        return Array.prototype.filter.call(mEl.querySelectorAll('.dw-sh-fields input, .dw-sh-fields textarea, .dw-sh-fields select'),
            function (f) { return !f.closest('.dwf-bar'); }).map(function (f) { return f.type === 'checkbox' ? String(f.checked) : f.value; }).join('\u0001');
    }

    function build() {
        if (mEl) return;
        mEl = document.createElement('div');
        mEl.className = 'dw-nm-bg';
        mEl.setAttribute('data-testid', 'dw-sheet');
        mEl.innerHTML =
            '<div class="dw-nm" role="dialog" aria-modal="true" aria-labelledby="dwShTitle">' +
              '<div class="dw-nm-head">' +
                '<div class="dw-nm-badge" id="dwShBadge"></div>' +
                '<button type="button" class="dw-nm-x" data-sh="x" data-testid="dw-sheet-x" title="Cancel" aria-label="Cancel">&times;</button>' +
              '</div>' +
              '<div class="dw-nm-scroll">' +
                '<h2 class="dw-nm-title" id="dwShTitle"></h2>' +
                '<div class="dw-sh-fields"></div>' +
                '<div class="dw-nm-warn" data-testid="dw-sheet-warn"></div>' +
              '</div>' +
              '<div class="dw-nm-actions">' +
                '<span class="dw-sh-extra"></span>' +
                '<span class="dw-spacer"></span>' +
                '<button type="button" class="dw-btn" data-sh="cancel" data-testid="dw-sheet-cancel">Cancel</button>' +
                '<button type="button" class="dw-btn primary" data-sh="save" data-testid="dw-sheet-save">Save</button>' +
              '</div>' +
            '</div>';
        document.body.appendChild(mEl);
        q('[data-sh="x"]').addEventListener('click', cancel);
        q('[data-sh="cancel"]').addEventListener('click', cancel);
        q('[data-sh="save"]').addEventListener('click', save);
        q('.dw-sh-extra').addEventListener('click', function (e) {
            var b = e.target.closest('button');
            if (b && mOpts && mOpts.onExtra) mOpts.onExtra(b, mEl);
        });
        mEl.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); return; }
            // Enter in a one-line box saves (a checklist item is one line).
            if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT' && e.target.type === 'text' && !e.target.closest('.ps-popup') &&
                !e.target.closest('.pt-wrap')) {   // Leonardo Story 7115: Enter in a chip picker (PicassoTags) adds the chip
                e.preventDefault(); save();
            }
        });
        // Escape = Cancel. Capture phase, so a page's own Escape (the story form) never sees it; an
        // open Picasso dropdown or message takes its own Escape first.
        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape' || !mEl.classList.contains('open')) return;
            if (document.querySelector('.pdlg-backdrop') || document.querySelector('.ps-select.is-open')) return;
            e.preventDefault();
            e.stopPropagation();
            cancel();
        }, true);
    }

    function warn(text) { q('.dw-nm-warn').textContent = text || ''; }

    function close() {
        if (mEl) mEl.classList.remove('open');
        mOpts = null;
    }

    async function cancel() {
        if (mBusy || !mOpts) return;
        if (snapshot() !== mStart) {
            var ok = await window.Picasso.yesNo('Throw away what you typed?', { title: mOpts.title || 'Daily Work' });
            if (!ok) return;
        }
        close();
    }

    async function save() {
        if (mBusy || !mOpts) return;
        mBusy = true;
        q('[data-sh="save"]').disabled = true;
        warn('');
        var done = false;
        try { done = await mOpts.onSave(mEl, warn); }
        catch (err) { warn((err && err.message) || 'That was not saved.'); }
        mBusy = false;
        if (mEl) q('[data-sh="save"]').disabled = false;
        if (done) close();
    }

    function open(opts) {
        build();
        mOpts = opts || {};
        q('#dwShBadge').textContent = mOpts.badge || 'Daily Work';
        // Story 7057 (Tony, 2026-12-10, the New review modal: "get rid of the review label and new review label ... then we
        // don't need the hr on top either"): badge: false shows no badge, and a sheet with no heading draws none -- the
        // heading's rule went with it. The X stays.
        q('#dwShBadge').hidden = mOpts.badge === false;
        q('#dwShTitle').textContent = mOpts.heading === false ? '' : (mOpts.title || '');
        q('#dwShTitle').hidden = !q('#dwShTitle').textContent;
        q('.dw-sh-fields').innerHTML = mOpts.html || '';
        q('.dw-sh-extra').innerHTML = mOpts.extraHtml || '';
        q('[data-sh="save"]').textContent = mOpts.saveLabel || 'Save';
        warn('');
        mEl.classList.add('open');
        // Story 6959: the note boxes become what-you-see editors now, before onOpen sets their focus.
        if (window.DWFormat) window.DWFormat.enhance(q('.dw-sh-fields'));
        if (mOpts.onOpen) mOpts.onOpen(mEl);
        mStart = snapshot();
        if (!mOpts.onOpen) {
            var first = Array.prototype.filter.call(mEl.querySelectorAll('.dw-sh-fields input, .dw-sh-fields textarea'),
                function (f) { return !f.closest('.dwf-bar'); })[0];   // Story 6959: never the toolbar's own boxes
            if (first) first.focus();
        }
    }

    /** After a field is filled in by code (not typing), take the current values as the starting point. */
    function settle() { if (mEl && mOpts) mStart = snapshot(); }

    window.DWSheet = { open: open, close: close, warn: warn, settle: settle, isOpen: function () { return !!(mEl && mEl.classList.contains('open')); } };
    /**
     * Story 6949 (Tony: "Validate and confirm if I try to resolve a story with items not fully checked off."):
     * reads the story's items fresh and, when any is not done or skipped, asks first, naming them. Answers true to
     * go on to the Resolve sheet (nothing open, or Yes), false to stop.
     */
    async function confirmOpenItems(entryId, storyLabel) {
        var r = await window.LWAuth.apiGet('/api/daily-work/items?entryIds=' + entryId);
        if (!r || !r.ok || !Array.isArray(r.data)) return true;   // the Resolve sheet still says how many are open
        var open = r.data.filter(function (i) { return i.status !== 'done' && i.status !== 'skipped'; });
        if (!(await confirmHasNotes(entryId, storyLabel))) return false;   // Story 6954
        if (!open.length) return true;
        var names = open.slice(0, 8).map(function (i) { return '- ' + i.title; }).join('\n') +
            (open.length > 8 ? '\n- and ' + (open.length - 8) + ' more' : '');
        return await window.Picasso.yesNo(storyLabel + ' has ' + open.length + (open.length === 1 ? ' item' : ' items') +
            ' not done:\n\n' + names + '\n\nResolve it anyway? The items stay as they are.', { title: 'Resolve' });
    }
    window.DWSheet.confirmOpenItems = confirmOpenItems;

    /**
     * Story 6954: where a link goes when tapped. Any address is kept as typed (no http:// rule); for the tap, an
     * address with no scheme gets https:// and a Windows share (\server\share) becomes a file: address.
     * (javascript:, vbscript: and data: are refused when saved, so never reach here.)
     */
    window.DWSheet.hrefFor = function (url) {
        var u = String(url || '').trim();
        if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
        if (/^\\\\/.test(u)) return 'file:' + u.replace(/\\/g, '/');
        return 'https://' + u;
    };

    /**
     * Story 6954 (Tony: "If I resolve a story and it has zero notes, that should be a warning that it will not show
     * on some reports."): the What I did reports count the notes written and the items checked off, so a story
     * with no notes at all never shows on them. Ask before resolving one. A read that fails does not block.
     */
    async function confirmHasNotes(entryId, storyLabel) {
        var r = await window.LWAuth.apiGet('/api/daily-work/notes?entryIds=' + entryId + '&top=1');
        if (!r || !r.ok || !Array.isArray(r.data) || r.data.length) return true;
        return await window.Picasso.yesNo(storyLabel + ' has no notes.\n\nThe What I did reports and Stories worked on ' +
            'show a story only on the days it has notes or checked-off items, so this one will not show on them.\n\n' +
            'Resolve it anyway?', { title: 'Resolve' });
    }
})();
