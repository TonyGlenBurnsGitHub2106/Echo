/* Story 6949: edit or delete one Daily Work note, from wherever a note shows (the Stories and Days cards,
 * the story page's Notes tab). Tony (2026-12-04): "I don't see a way to add/edit/delete notes. I see how
 * to add them." Edit is a sepia sheet (DWSheet) with Save, Cancel and Delete; Delete asks first and names
 * the note. Needs daily-work-sheet.js on the page.
 *
 *   DWNotes.edit(note, { storyLabel, onDone })     note = {id, noteDate, text, itemTitle}
 *   DWNotes.remove(note, { onDone })
 *   DWNotes.toolsHtml(note)                         the row's Edit / Delete buttons (data-note-edit / -delete)
 */
(function () {
    'use strict';
    if (window.DWNotes) return;

    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function fail(r, f) { return window.LWAuth.errorText(r, f); }
    /** Story 6958: a note shows its formatting (bullets, bold, indents). */
    function md(t, cut) { return window.DWFormat ? window.DWFormat.md(t, cut) : esc(t).replace(/\n/g, '<br>'); }
    function short(t) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > 60 ? t.slice(0, 57) + '...' : t; }
    /** Story 6949 (Tony: "Notes need a label and then rollup to just the label ... If I leave the label field
     *  blank, it should just default to the first line of the note."): what a rolled-up note shows. */
    function firstLine(t) {
        // Story 6958: a formatted note's label is its first line WITHOUT the marks (no "- " or "**").
        if (window.DWFormat && t && String(t).trim()) return window.DWFormat.plain(t, 140) || '(empty note)';
        var lines = String(t || '').split(/\r?\n/);
        for (var i = 0; i < lines.length; i++) { var l = lines[i].trim(); if (l) return l.length > 140 ? l.slice(0, 137) + '...' : l; }
        return '(empty note)';
    }
    function labelOf(n) { return String((n && n.label) || '').trim() || firstLine(n && n.text); }
    /** True when unfolding shows more than the label already says. */
    function hasMore(n) {
        if (n.cut) return true;
        var t = String(n.text || '').trim();
        if (String(n.label || '').trim()) return t.length > 0;
        return t.replace(/\r?\n[\s\S]*$/, '').trim().length > 140 || /\r?\n\s*\S/.test(t);
    }

    // Which notes are rolled DOWN (notes start rolled up), kept in Echo's database (PicassoViewState).
    var OPEN_KEY = 'echo.dw.notes.open';
    function openSet() {
        var raw = ''; try { raw = (window.PicassoViewState && window.PicassoViewState.get(OPEN_KEY)) || ''; } catch (e) { raw = ''; }
        var s = {}; raw.split(',').forEach(function (x) { if (x) s[x] = true; }); return s;
    }
    function saveOpen(s) { try { if (window.PicassoViewState) window.PicassoViewState.set(OPEN_KEY, Object.keys(s).slice(-800).join(',')); } catch (e) { /* next time */ } }
    function isOpen(id) { return !!openSet()[String(id)]; }

    /** Open or fold one note everywhere it shows on the page, and remember it. */
    function toggle(id, open) {
        var s = openSet(), k = String(id);
        if (open === undefined) open = !s[k];
        if (open) s[k] = true; else delete s[k];
        saveOpen(s);
        Array.prototype.forEach.call(document.querySelectorAll('.dwn[data-note-id="' + k + '"]'), function (el) {
            el.classList.toggle('open', open);
            var h = el.querySelector('.dwn-head'); if (h) h.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
    }
    /** Open or fold every note inside a container (its Open all / Fold all). */
    function setAll(container, open) {
        var s = openSet();
        Array.prototype.forEach.call(container.querySelectorAll('.dwn.has-more'), function (el) {
            var k = el.getAttribute('data-note-id');
            if (open) s[k] = true; else delete s[k];
            el.classList.toggle('open', open);
        });
        saveOpen(s);
    }

    /**
     * One note, rolled up to its label. opts: day (true = show the day), tools (true = Edit / Delete).
     * The text shows when it is rolled down (a tap on the label). A done line ("Done: <item>") has nothing more.
     */
    function foldHtml(n, opts) {
        opts = opts || {};
        var done = !!(n.itemId && /^Done: /.test(n.text || ''));
        var more = hasMore(n), open = more && isOpen(n.id);
        return '<div class="dwn' + (more ? ' has-more' : '') + (open ? ' open' : '') + (done ? ' done' : '') + '" data-note-id="' + n.id + '" data-testid="dw-note">' +
            '<div class="dwn-head"' + (more ? ' data-note-fold="' + n.id + '" role="button" tabindex="0" aria-expanded="' + open + '"' : '') + '>' +
                (more ? '<span class="dwn-chev" aria-hidden="true">&#9660;</span>' : '<span class="dwn-chev none" aria-hidden="true"></span>') +
                (opts.day ? '<span class="dwn-day">' + esc(usShort(n.noteDate)) + '</span>' : '') +
                '<span class="dwn-label" data-testid="dw-note-label">' + (done ? '&#10003; ' : '') +
                    (n.itemId && !done ? '<span class="dwn-on">' + esc(n.itemTitle || 'An item') + ':</span> ' : '') + esc(labelOf(n)) + '</span>' +
                // Leonardo Story 7115: a meeting's note passes its own tools (opts.toolsHtml), on the meeting's own doors
                (opts.tools === false ? '' : (opts.toolsHtml != null ? opts.toolsHtml : toolsHtml(n, opts))) +
            '</div>' +
            filesHtml(n, opts.files) +
            (more ? '<div class="dwn-body sl-md" data-testid="dw-note-text">' + md(n.text, n.cut) + (n.cut ? '<div class="dwn-cut">(View shows all of it)</div>' : '') + '</div>' : '') +
        '</div>';
    }
    function usShort(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[2] + '/' + m[3] : ''; }

    /** A tap on a note's label rolls it down or up (Enter or Space too). Call once per container. */
    function wireFolds(container) {
        if (!container || container.getAttribute('data-dwn-wired')) return;
        container.setAttribute('data-dwn-wired', '1');
        container.addEventListener('click', function (e) {
            if (e.target.closest('[data-note-edit], [data-note-delete], a, button')) return;
            var h = e.target.closest('[data-note-fold]'); if (!h) return;
            e.stopPropagation();
            toggle(+h.getAttribute('data-note-fold'));
        });
        container.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            var h = e.target.closest && e.target.closest('[data-note-fold]'); if (!h || h !== e.target) return;
            e.preventDefault(); toggle(+h.getAttribute('data-note-fold'));
        });
    }

    /** For a read-only sheet (View): each note as label, then its text, in a fold the browser handles. */
    function viewHtml(notes) {
        return (notes || []).map(function (n) {
            var head = '<b>' + esc(usDate(n.noteDate)) + '</b> ' + (n.itemId && !/^Done: /.test(n.text || '') ? '<i>' + esc(n.itemTitle || 'an item') + ':</i> ' : '') + esc(labelOf(n));
            return hasMore(n)
                ? '<details class="dwn-view"><summary>' + head + '</summary><div class="dwn-view-text sl-md">' + md(n.text) + '</div></details>'
                : '<div class="dwn-view">' + head + '</div>';
        }).join('');
    }

    /** For print: the label in bold when the note has one of its own, then the text. */
    function printHtml(n) {
        var own = String(n.label || '').trim();
        return (own ? '<b>' + esc(own) + '</b><br>' : '') + '<div class="sl-md" style="white-space:normal">' + md(n.text) + '</div>';   // Story 6958
    }

    function usDate(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[2] + '/' + m[3] + '/' + m[1] : ''; }

    async function remove(n, opts) {
        opts = opts || {};
        var ok = await window.Picasso.confirmDelete('Delete note: "' + short(n.text) + '" (' + usDate(n.noteDate) + ')?\n\nThis cannot be undone.');
        if (!ok) return false;
        var r = await window.LWAuth.apiPost('/api/daily-work/notes/' + n.id, null, 'DELETE');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The note was not deleted.')); return false; }
        if (opts.onDone) await opts.onDone();
        return true;
    }

    function edit(n, opts) {
        opts = opts || {};
        window.DWSheet.open({
            badge: 'Note',
            title: 'Edit a note' + (opts.storyLabel ? ' on: ' + opts.storyLabel : '') + (n.itemTitle ? ' (' + n.itemTitle + ')' : ''),
            html: '<label class="dw-nm-label" for="dwnLabel">Label (optional)</label>' +
                '<input type="text" id="dwnLabel" class="dw-nm-input" maxlength="200" autocomplete="off" data-testid="dw-note-edit-label"' +
                ' placeholder="Blank = the note\'s first line" value="' + esc(n.label || '') + '">' +
                '<label class="dw-nm-label" for="dwnDay">Day</label>' +
                '<input type="date" id="dwnDay" class="dw-nm-date" data-testid="dw-note-edit-day" value="' + esc(n.noteDate || '') + '">' +
                '<label class="dw-nm-label" for="dwnText">Note</label>' +
                '<textarea id="dwnText" class="dw-nm-text" rows="8" data-testid="dw-note-edit-text">' + esc(n.text || '') + '</textarea>',
            extraHtml: '<button type="button" class="dw-btn danger" data-act="delete" data-testid="dw-note-edit-delete">Delete</button>',
            onOpen: function (sh) { var t = sh.querySelector('#dwnText'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); },
            onExtra: async function (b) {
                if (b.getAttribute('data-act') !== 'delete') return;
                if (await remove(n, opts)) window.DWSheet.close();
            },
            onSave: async function (sh, warn) {
                var text = sh.querySelector('#dwnText').value.trim(), day = sh.querySelector('#dwnDay').value;
                var label = sh.querySelector('#dwnLabel').value.trim();
                if (!text && !label) { warn('Write the note, or give it a label. To remove it, use Delete.'); return false; }
                if (!text) text = label;   // Story 7066: a label alone is the note
                if (!day) { warn('A note needs its day.'); return false; }
                if (text === String(n.text || '').trim() && day === n.noteDate && label === String(n.label || '').trim()) return true;
                var r = await window.LWAuth.apiPost('/api/daily-work/notes/' + n.id, { noteDate: day, text: text, label: label }, 'PUT');
                if (!r || !r.ok) { warn(fail(r, 'The note was not saved.')); return false; }
                if (opts.onDone) await opts.onDone();
                return true;
            }
        });
    }

    /** The optional Label box every note window has (Story 6949). */
    function labelFieldHtml(id, value) {
        return '<label class="dw-nm-label" for="' + id + '">Label (optional)</label>' +
            '<input type="text" id="' + id + '" class="dw-nm-input" maxlength="200" autocomplete="off" data-testid="' + id + '"' +
            ' placeholder="Blank = the first line of the note" value="' + esc(value || '') + '">';
    }

    /**
     * Story 7002 (Tony: "I need a way to link a file to a note"): the files linked to a note, as chips that show even
     * when the note is rolled up. files = [{fileId, title, originalFileName}]; a tap on a chip (data-nf-open) is the
     * page's to answer (the story page opens the file's View).
     */
    function filesHtml(n, files) {
        if (!files || !files.length) return '';
        return '<div class="dwn-files" data-testid="dw-note-files">' + files.map(function (f) {
            var name = f.title || f.originalFileName || 'File';
            return '<button type="button" class="dwn-file" data-nf-open="' + f.fileId + '" data-nf-note="' + n.id + '" title="Open ' + esc(name) +
                '" data-testid="dw-note-file">&#128206; ' + esc(name) + '</button>';
        }).join('') + '</div>';
    }

    /** opts.files (Story 7002): when the page passes the note's file list, a paperclip opens its Files sheet (data-note-files). */
    function toolsHtml(n, opts) {
        var files = opts && opts.files;
        return '<span class="dw-note-tools">' +
            (files ? '<button type="button" class="dw-note-tool" data-note-files="' + n.id + '" title="Files on this note" aria-label="Files on this note"' +
                ' data-testid="dw-note-files-btn">&#128206;' + (files.length ? '<span class="dwn-fcount">' + files.length + '</span>' : '') + '</button>' : '') +
            // Story 6959: read just this note in the Reader
            (n.entryId ? '<button type="button" class="dw-note-tool" data-note-read="' + n.id + '" data-note-entry="' + n.entryId +
                '" data-note-title="' + esc(labelOf(n)) + '" title="Read this note in the Reader" aria-label="Read this note in the Reader" data-testid="dw-note-read">&#128214;</button>' : '') +
            // Story 7097: copy the whole note (data-note-copy, handled below)
            '<button type="button" class="dw-note-tool" data-note-copy="' + n.id + '"' + (n.entryId ? ' data-note-entry="' + n.entryId + '"' : '') +
                ' title="Copy this whole note" aria-label="Copy this whole note" data-testid="dw-note-copy">&#128203;</button>' +
            '<button type="button" class="dw-note-tool" data-note-edit="' + n.id + '" title="Edit this note" aria-label="Edit this note" data-testid="dw-note-edit">&#9998;</button>' +
            '<button type="button" class="dw-note-tool" data-note-delete="' + n.id + '" title="Delete this note" aria-label="Delete this note" data-testid="dw-note-delete">&#10005;</button>' +
        '</span>';
    }

    /**
     * Story 6959 (Tony: "I should also be able to read single note in the reader."): one note, in the Reader, in a
     * new tab. Its own key, so its place and highlights are its own, apart from the whole story's.
     */
    function read(entryId, noteId, title) {
        window.open('/reader/reader.html?src=' + encodeURIComponent('/api/daily-work/entries/' + entryId + '/reader?noteId=' + noteId) +
            '&type=md&md=full&key=' + encodeURIComponent('dwnote:' + noteId) + '&title=' + encodeURIComponent('W-' + entryId + ' ' + (title || 'Note')), '_blank');
    }
    // One listener for every page: the Read button sits in a note's tools wherever the note shows.
    document.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-note-read]') : null;
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        read(+b.getAttribute('data-note-entry'), +b.getAttribute('data-note-read'), b.getAttribute('data-note-title'));
    }, true);

    /**
     * Story 7097 (Tony: "on notes on stories, I need a copy icon that puts the entire note on the clipboard."): the
     * whole note, read from Echo (a card may show it cut short), as formatted HTML (bold, lists, links) for Outlook,
     * Teams or Word, and as its own marked text for plain places. A label of its own comes first, as in print.
     */
    function copyParts(n) {
        var own = String(n.label || '').trim(), text = String(n.text || '');
        return { html: printHtml(n), plain: (own ? own + '\n\n' : '') + text };
    }
    async function copyNote(btn) {
        var noteId = +btn.getAttribute('data-note-copy');
        var entryId = +(btn.getAttribute('data-note-entry') || 0);
        if (!entryId) { var card = btn.closest('[data-id]'); entryId = card ? +card.getAttribute('data-id') : 0; }
        if (!entryId) entryId = +(new URLSearchParams(location.search).get('id') || 0);
        var r = entryId ? await window.LWAuth.apiGet('/api/daily-work/entries/' + entryId) : null;
        var n = r && r.ok && r.data ? (r.data.noteItems || []).filter(function (x) { return x.id === noteId; })[0] : null;
        if (!n) { await window.Picasso.error(r ? fail(r, 'That note is no longer in Echo.') : 'That note is no longer in Echo.'); return; }
        var p = copyParts(n), ok = false;
        try {
            if (navigator.clipboard && window.ClipboardItem) {
                await navigator.clipboard.write([new window.ClipboardItem({
                    'text/html': new Blob([p.html], { type: 'text/html' }),
                    'text/plain': new Blob([p.plain], { type: 'text/plain' })
                })]);
                ok = true;
            }
        } catch (e) { ok = false; }
        if (!ok) {
            try {
                if (window.Picasso && window.Picasso.copyText) { await window.Picasso.copyText(p.plain); ok = true; }
                else if (navigator.clipboard) { await navigator.clipboard.writeText(p.plain); ok = true; }
            } catch (e2) { ok = false; }
        }
        if (!ok) { await window.Picasso.error('The browser would not put the note on the clipboard.'); return; }
        // A no-action confirmation may fade (house rule): on the button itself, for a moment.
        btn.classList.add('copied');
        btn.innerHTML = '&#10003;';
        window.setTimeout(function () { btn.classList.remove('copied'); btn.innerHTML = '&#128203;'; }, 1500);
    }
    // One listener for every page, in the capture phase, so a copy in a note's head never folds the note or the card.
    document.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-note-copy]') : null;
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        copyNote(b);
    }, true);

    window.DWNotes = { edit: edit, remove: remove, toolsHtml: toolsHtml, copyParts: copyParts, labelOf: labelOf, foldHtml: foldHtml, wireFolds: wireFolds,
                       toggle: toggle, setAll: setAll, viewHtml: viewHtml, printHtml: printHtml, labelFieldHtml: labelFieldHtml };
})();
