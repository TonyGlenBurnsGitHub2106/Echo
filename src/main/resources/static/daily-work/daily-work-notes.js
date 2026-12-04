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
    function short(t) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > 60 ? t.slice(0, 57) + '...' : t; }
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
            html: '<label class="dw-nm-label" for="dwnDay">Day</label>' +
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
                if (!text) { warn('Write the note first. To remove it, use Delete.'); return false; }
                if (!day) { warn('A note needs its day.'); return false; }
                if (text === String(n.text || '').trim() && day === n.noteDate) return true;
                var r = await window.LWAuth.apiPost('/api/daily-work/notes/' + n.id, { noteDate: day, text: text }, 'PUT');
                if (!r || !r.ok) { warn(fail(r, 'The note was not saved.')); return false; }
                if (opts.onDone) await opts.onDone();
                return true;
            }
        });
    }

    function toolsHtml(n) {
        return '<span class="dw-note-tools">' +
            '<button type="button" class="dw-note-tool" data-note-edit="' + n.id + '" title="Edit this note" aria-label="Edit this note" data-testid="dw-note-edit">&#9998;</button>' +
            '<button type="button" class="dw-note-tool" data-note-delete="' + n.id + '" title="Delete this note" aria-label="Delete this note" data-testid="dw-note-delete">&#10005;</button>' +
        '</span>';
    }

    window.DWNotes = { edit: edit, remove: remove, toolsHtml: toolsHtml };
})();
