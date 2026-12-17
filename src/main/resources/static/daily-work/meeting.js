/* Leonardo Story 7115 (Echo, Story 5653): one meeting on its own page (daily-work/meeting.html?id=N).
 *
 * Tony (2026-12-17): "Meetings need files attached. Almost all of them will have one. They need notes. I need to be able
 * to record what minutes of a meeting with contacts if I choose to." and "Also, make a place to put web links". His
 * answers: many dated notes like a story's; minutes = an optional list of who was there plus minute lines (a note, a
 * decision or an action item), each optionally tied to a contact.
 *
 * Tabs, one kind of thing each (house rule: a record with children opens on its own page):
 *   Details  the meeting's own fields (Edit is the Meetings tab's one Add / Edit form, DWMeetings.edit)
 *   Notes    dated notes with labels, rolled up to their labels, each with its files (the paperclip), Copy, Edit, Delete
 *   Minutes  who was there (contacts, optional) and the minutes, each line a note, decision or action item
 *   Links    web links
 *   Files    the meeting's files: Daily Work's Files tab (daily-work-files.js) on the meeting's own doors and tables
 */
(function () {
    'use strict';

    var API = '/api/daily-work/meetings/';
    var mId = +(new URLSearchParams(window.location.search).get('id') || 0);
    var D = null;           // {meeting, notes, attendees, minutes, links, noteFiles}
    var L = { contacts: [], teams: [] };
    var mNoteFiles = {};    // noteId -> [{noteId, fileId, title, originalFileName}]
    var KINDS = [{ v: 'note', label: 'Note' }, { v: 'decision', label: 'Decision' }, { v: 'action', label: 'Action item' }];
    var VS_MIN_FILTER = 'echo.mt.minutes.filter';

    function $(id) { return document.getElementById(id); }
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function fail(r, f) { return window.LWAuth.errorText(r, f); }
    function md(t) { return window.DWFormat ? window.DWFormat.md(t) : esc(t).replace(/\n/g, '<br>'); }
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function parse(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
    function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function us(s) { var d = parse(s); return d ? pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear() : ''; }
    var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    function dayLabel(s) { var d = parse(s); return d ? DAYS[d.getDay()] + ' ' + us(s) : ''; }
    function clock(t) { var m = /^(\d{2}):(\d{2})$/.exec(t || ''); if (!m) return ''; var h = +m[1]; return (h % 12 || 12) + ':' + m[2] + (h < 12 ? ' AM' : ' PM'); }
    function num(m) { return 'M-' + m.id; }
    function vsGet(k) { try { return window.PicassoViewState ? window.PicassoViewState.get(k) : null; } catch (e) { return null; } }
    function vsSet(k, v) { try { if (window.PicassoViewState) window.PicassoViewState.set(k, v); } catch (e) { /* next time */ } }
    function refresh(sel) { if (window.PicassoSelect && sel) window.PicassoSelect.refresh(sel); }
    function tab() { var on = document.querySelector('[data-tab].on'); return on ? on.getAttribute('data-tab') : 'details'; }
    function kindLabel(k) { var x = KINDS.filter(function (y) { return y.v === k; })[0]; return x ? x.label : 'Note'; }
    function api(method, url, body) { return method === 'GET' ? window.LWAuth.apiGet(url) : window.LWAuth.apiPost(url, body, method); }

    function setTab(t) {
        Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
            var on = b.getAttribute('data-tab') === t;
            b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-pane]'), function (p) { p.hidden = p.getAttribute('data-pane') !== t; });
        if (t === 'files' && window.DWFiles && mId) window.DWFiles.show();
    }

    // ---- load ----------------------------------------------------------------------------------------------------------

    async function loadLookups() {
        var r = await api('GET', '/api/daily-work/lookups');
        if (r && r.ok && r.data) { L.contacts = r.data.contacts || []; L.teams = r.data.teams || []; }
        if (window.DWMeetings && window.DWMeetings.setTeams) window.DWMeetings.setTeams(L.teams);
    }

    async function load() {
        var r = await api('GET', API + mId + '/detail');
        if (!r || !r.ok || !r.data) {
            $('mtTitle').textContent = 'Meeting not found';
            $('mtDetails').innerHTML = '<div class="dw-empty">' + esc(fail(r, 'That meeting is no longer in Echo.')) + '</div>';
            return false;
        }
        D = r.data;
        mNoteFiles = {};
        (D.noteFiles || []).forEach(function (x) { (mNoteFiles[x.noteId] = mNoteFiles[x.noteId] || []).push(x); });
        draw();
        return true;
    }

    async function reload() { await load(); countFiles(); }

    async function countFiles() {
        var r = await api('GET', API + mId + '/files/counts');
        var n = r && r.ok && r.data ? r.data.total || 0 : 0;
        document.querySelector('[data-tab="files"]').textContent = 'Files' + (n ? ' (' + n + ')' : '');
    }

    function draw() { drawHead(); drawDetails(); drawNotes(); drawMinutes(); drawLinks(); }

    // ---- head and details ----------------------------------------------------------------------------------------------

    function stateChip(m) {
        if (m.state === 'cancelled') return '<span class="dwi-chip warn" data-testid="meeting-state">Cancelled</span>';
        if (m.state === 'declined') return '<span class="dwi-chip warn" data-testid="meeting-state">Declined</span>';   // Story 7118
        if (m.state === 'attended') return '<span class="dwi-chip mt-held" data-testid="meeting-state">&#10003; Attended</span>';
        if (m.state === 'held') return '<span class="dwi-chip mt-held" data-testid="meeting-state">&#10003; Held</span>';
        return '<span class="dwi-chip wait" data-testid="meeting-state">Coming up</span>';
    }

    function drawHead() {
        var m = D.meeting;
        document.title = num(m) + ' ' + m.title + ' ' + String.fromCharCode(8212) + ' Echo';
        $('mtTitle').textContent = num(m) + ' ' + m.title;
        if (window.DWFiles) window.DWFiles.setName(num(m) + ' ' + m.title);
        $('mtStatusLine').innerHTML = stateChip(m) +
            ' <span class="dw-chip">' + esc(dayLabel(m.meetingDate) + (m.startTime ? ', ' + clock(m.startTime) : '')) + '</span>' +
            (m.typeName ? ' <span class="dw-chip kind">' + esc(m.typeName) + '</span>' : '') +
            (m.teamName ? ' <span class="dw-chip">' + esc(m.teamName) + '</span>' : '') +
            ' <span class="mt-head-stars" id="mtStars">' + starsButtons(m.rating) + '</span>';
        var tabs = { notes: D.notes.length, minutes: D.minutes.length, links: D.links.length };
        Object.keys(tabs).forEach(function (k) {
            var b = document.querySelector('[data-tab="' + k + '"]');
            b.textContent = b.textContent.replace(/\s*\(\d+\)$/, '') + (tabs[k] ? ' (' + tabs[k] + ')' : '');
        });
        $('statusBar').textContent = 'Echo | Daily Work | ' + num(m) + ' ' + m.title;
        $('mtAttend').innerHTML = window.DWMeetings.attendanceButtons(m, 'meeting');   // Story 7118: the shared pair
    }

    function starsButtons(r) {
        var out = '';
        for (var i = 1; i <= 5; i++) {
            out += '<button type="button" class="dwm-star' + (i <= (r || 0) ? ' on' : '') + '" data-mt-rate="' + i + '" data-testid="meeting-star" aria-label="' +
                i + (i === 1 ? ' star' : ' stars') + '" title="' + (r ? r + ' of 5. Tap to change, tap the same star to clear' : 'Rate its value') + '">' + (i <= (r || 0) ? '&#9733;' : '&#9734;') + '</button>';
        }
        return out;
    }

    async function rate(n) {
        var next = D.meeting.rating === n ? null : n;
        var r = await api('PUT', API + mId + '/rating', { rating: next });
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The rating was not saved.')); return; }
        D.meeting.rating = r.data.rating;
        drawHead(); drawDetails();
    }

    function drawDetails() {
        var m = D.meeting;
        var rows = [
            ['When', dayLabel(m.meetingDate) + (m.startTime ? ', ' + clock(m.startTime) : '')],
            ['State', m.state === 'cancelled' ? 'Cancelled: ' + (m.cancelledReason || '') : (m.state === 'declined' ? 'Declined (left out of the reports)'
                : (m.state === 'attended' ? 'Attended' : (m.state === 'held' ? 'Held (taken as attended; counts as work done that day)' : 'Coming up')))],
            ['Type', m.typeName || ''],
            ['Team', m.teamName || ''],
            ['Value', m.rating ? window.DWMeetings.starsText(m.rating) + ' (' + m.rating + ' of 5)' : 'Not rated'],
            ['Who was there', D.attendees.map(function (a) { return a.name; }).join(', ')],
            ['Story', m.entryId ? { html: '<a href="/daily-work/story.html?id=' + m.entryId + '" data-testid="meeting-story-link">W-' + m.entryId + ' ' + esc(m.storyTitle || '') + '</a>' } : ''],
            ['Brought in from', m.fromEntryId ? 'Story W-' + m.fromEntryId : '']
        ];
        $('mtDetails').innerHTML = rows.filter(function (r) { return r[1]; }).map(function (r) {
            return '<dt>' + esc(r[0]) + '</dt><dd>' + (r[1].html || esc(r[1])) + '</dd>';
        }).join('');
    }

    // ---- notes -------------------------------------------------------------------------------------------------------

    function noteTools(n) {
        var files = mNoteFiles[n.id] || [];
        return '<span class="dw-note-tools">' +
            '<button type="button" class="dw-note-tool" data-mn-files="' + n.id + '" title="Files on this note" aria-label="Files on this note" data-testid="meeting-note-files-btn">&#128206;' +
                (files.length ? '<span class="dwn-fcount">' + files.length + '</span>' : '') + '</button>' +
            '<button type="button" class="dw-note-tool" data-mn-copy="' + n.id + '" title="Copy this whole note" aria-label="Copy this whole note" data-testid="meeting-note-copy">&#128203;</button>' +
            '<button type="button" class="dw-note-tool" data-mn-edit="' + n.id + '" title="Edit this note" aria-label="Edit this note" data-testid="meeting-note-edit">&#9998;</button>' +
            '<button type="button" class="dw-note-tool" data-mn-delete="' + n.id + '" title="Delete this note" aria-label="Delete this note" data-testid="meeting-note-delete">&#10005;</button>' +
        '</span>';
    }

    function drawNotes() {
        var notes = D.notes;
        $('mtNoteCount').textContent = notes.length ? '(' + notes.length + ')' : '';
        $('mtNotes').innerHTML = notes.length ? notes.map(function (n) {
            return '<div class="st-note" data-testid="meeting-note">' + window.DWNotes.foldHtml(n, { day: true, files: mNoteFiles[n.id] || [], toolsHtml: noteTools(n) }) + '</div>';
        }).join('') : '<div class="dw-empty" data-testid="meeting-notes-empty">No notes yet. + Note adds one.</div>';
        // House rule (Story 7102): a list of two or more folding rows has its Fold All icon, in sight, no words.
        var folding = $('mtNotes').querySelectorAll('.dwn.has-more');
        var btn = $('btnNotesFold');
        btn.hidden = folding.length < 2;
        var anyOpen = Array.prototype.some.call(folding, function (el) { return el.classList.contains('open'); });
        btn.innerHTML = anyOpen ? '&#9656;&#9656;' : '&#9662;&#9662;';
        btn.title = anyOpen ? 'Fold every note to its label' : 'Open every note';
        btn.setAttribute('aria-label', btn.title);
        btn.setAttribute('data-next', anyOpen ? 'fold' : 'open');
    }

    function noteById(id) { return D.notes.filter(function (n) { return n.id === id; })[0] || null; }

    /** + Note and a note's Edit: one form (Add and Edit are one modal). */
    function editNote(n) {
        var isNew = !n;
        n = n || { id: 0, noteDate: iso(new Date()), label: '', text: '' };
        window.DWSheet.open({
            badge: isNew ? 'New note' : 'Note',
            title: (isNew ? 'Add a note to ' : 'Edit a note on ') + num(D.meeting) + ' ' + D.meeting.title,
            extraHtml: isNew ? '' : '<button type="button" class="dw-btn danger" data-act="delete" data-testid="meeting-note-sheet-delete">Delete</button>',
            html: window.DWNotes.labelFieldHtml('mtnLabel', n.label) +
                '<label class="dw-nm-label" for="mtnDay">Day</label>' +
                '<input type="date" id="mtnDay" class="dw-nm-date" data-testid="meeting-note-day" value="' + esc(n.noteDate || '') + '">' +
                '<label class="dw-nm-label" for="mtnText">Note</label>' +
                '<textarea id="mtnText" class="dw-nm-text" rows="8" data-testid="meeting-note-text">' + esc(n.text || '') + '</textarea>',
            onOpen: function (sh) { var t = sh.querySelector('#mtnText'); t.focus(); },
            onExtra: async function (b) {
                if (b.getAttribute('data-act') !== 'delete') return;
                if (await deleteNote(n)) window.DWSheet.close();
            },
            onSave: async function (sh, warn) {
                var body = { noteDate: sh.querySelector('#mtnDay').value, label: sh.querySelector('#mtnLabel').value.trim(), text: sh.querySelector('#mtnText').value.trim() };
                if (!body.text && !body.label) { warn('Write the note, or give it a label.'); return false; }
                if (!body.noteDate) { warn('A note needs its day.'); return false; }
                var r = await api(isNew ? 'POST' : 'PUT', API + mId + '/notes' + (isNew ? '' : '/' + n.id), body);
                if (!r || !r.ok) { warn(fail(r, 'The note was not saved.')); return false; }
                await load();
                if (r.data && r.data.id) window.DWNotes.toggle(r.data.id, true);
                return true;
            }
        });
    }

    async function deleteNote(n) {
        var files = (mNoteFiles[n.id] || []).length;
        var ok = await window.Picasso.confirmDelete('Delete note: "' + window.DWNotes.labelOf(n) + '" (' + us(n.noteDate) + ')?' +
            (files ? '\n\nIts ' + files + (files === 1 ? ' file stays' : ' files stay') + ' on the meeting, in the Files tab.' : '') + '\n\nThis cannot be undone.');
        if (!ok) return false;
        var r = await api('DELETE', API + 'notes/' + n.id);
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The note was not deleted.')); return false; }
        await load();
        return true;
    }

    async function copyNote(btn, n) {
        var p = window.DWNotes.copyParts(n), ok = false;
        try {
            if (navigator.clipboard && window.ClipboardItem) {
                await navigator.clipboard.write([new window.ClipboardItem({
                    'text/html': new Blob([p.html], { type: 'text/html' }), 'text/plain': new Blob([p.plain], { type: 'text/plain' }) })]);
                ok = true;
            }
        } catch (e) { ok = false; }
        if (!ok) { try { await navigator.clipboard.writeText(p.plain); ok = true; } catch (e2) { ok = false; } }
        if (!ok) { await window.Picasso.error('The browser would not put the note on the clipboard.'); return; }
        btn.classList.add('copied'); btn.innerHTML = '&#10003;';
        window.setTimeout(function () { btn.classList.remove('copied'); btn.innerHTML = '&#128203;'; }, 1500);
    }

    // ---- files on a note (the story page's paperclip, on the meeting's doors) ----------------------------------------

    async function openFile(fileId) {
        if (!window.DWFiles) return;
        window.DWFiles.show();
        await window.DWFiles.openFile(fileId);
    }

    function linkFile(noteId, fileId) { return api('POST', API + 'notes/' + noteId + '/files', { fileId: fileId }); }

    function addNewFilesToNote(noteId) {
        var input = $('mtNoteFileInput');
        if (!input) {
            input = document.createElement('input');
            input.type = 'file'; input.multiple = true; input.hidden = true; input.id = 'mtNoteFileInput';
            input.setAttribute('data-testid', 'meeting-note-file-input');
            document.body.appendChild(input);
        }
        input.onchange = function () { uploadToNote(noteId, input.files).then(function () { input.value = ''; }); };
        var ED = window.LWED;
        if (!ED || !ED.openFileSourcePicker) { input.click(); return; }
        ED.openFileSourcePicker(0, function () { }, {
            title: 'Add files to this note',
            uploadHint: 'Pick files from your phone or PC. They are saved with this meeting and linked to the note.',
            typedPath: false,
            upload: function () { input.click(); },
            files: function (files) { return uploadToNote(noteId, files); },
            where: 'this note',
            nook: function () { }, library: function () { }
        });
    }

    async function uploadToNote(noteId, fileList) {
        var files = Array.prototype.slice.call(fileList || []);
        if (!files.length) return;
        var failed = [], done = 0;
        window.Picasso.busy('Adding 1 of ' + files.length);
        try {
            for (var i = 0; i < files.length; i++) {
                if (i > 0) { window.Picasso.busy('Adding ' + (i + 1) + ' of ' + files.length + ': ' + files[i].name); window.Picasso.idle(); }
                var form = new FormData();
                form.append('file', files[i]);
                var r = await window.LWAuth.apiPostForm(API + mId + '/files', form);
                var id = r && r.ok && r.data ? r.data.id : 0;
                if (!id) { failed.push(files[i].name + ': ' + fail(r, 'could not be uploaded')); continue; }
                var l = await linkFile(noteId, id);
                if (!l || !l.ok) { failed.push(files[i].name + ': saved on the meeting, but ' + fail(l, 'not linked to the note')); continue; }
                done++;
            }
        } finally { window.Picasso.idle(); }
        await reload();
        if (failed.length) await window.Picasso.error((done ? done + ' added. ' : '') + 'These were not added:\n\n' + failed.join('\n'));
    }

    async function openNoteFiles(noteId) {
        var n = noteById(noteId); if (!n) return;
        var r = await api('GET', API + mId + '/files');
        var all = (r && r.ok && Array.isArray(r.data)) ? r.data : [];
        var linked = mNoteFiles[noteId] || [];
        var linkedIds = {}; linked.forEach(function (f) { linkedIds[f.fileId] = true; });
        var others = all.filter(function (f) { return !linkedIds[f.id]; });
        var list = linked.length ? linked.map(function (f) {
            return '<div class="st-nf-row" data-testid="meeting-note-file-row"><span class="st-nf-name">&#128206; ' + esc(f.title || f.originalFileName || 'File') + '</span>' +
                '<button type="button" class="dw-btn" data-nf-act="open" data-nf-id="' + f.fileId + '" data-testid="meeting-note-file-open">Open</button>' +
                '<button type="button" class="dw-btn" data-nf-act="unlink" data-nf-id="' + f.fileId + '" data-testid="meeting-note-file-unlink">Take off</button></div>';
        }).join('') : '<div class="dw-empty">No files on this note yet.</div>';
        window.DWSheet.open({
            badge: 'Files',
            title: 'Files on the note: ' + window.DWNotes.labelOf(n),
            saveLabel: others.length ? 'Save' : 'Close',
            html: '<div class="st-nf-list">' + list + '</div>' +
                '<div class="st-nf-add"><button type="button" class="dw-btn primary" data-nf-act="new" data-testid="meeting-note-file-new">+ Add new files</button>' +
                '<span class="st-nf-hint">Each is saved on the meeting and linked here.</span></div>' +
                (others.length
                    ? '<label class="dw-nm-label" for="mtNfPick">Link a file already on this meeting</label>' +
                      '<select id="mtNfPick" data-ps-placeholder="Pick a file" data-testid="meeting-note-file-pick"><option value=""></option>' +
                      others.map(function (f) { return '<option value="' + f.id + '">' + esc(f.title || f.originalFileName || ('File ' + f.id)) + '</option>'; }).join('') + '</select>'
                    : '<div class="st-nf-hint">Every file on this meeting is already on this note, or the meeting has none yet.</div>'),
            onOpen: function (sh) {
                refresh(sh.querySelector('#mtNfPick'));
                sh.querySelector('.dw-sh-fields').onclick = async function (ev) {
                    var b = ev.target.closest('[data-nf-act]'); if (!b) return;
                    var act = b.getAttribute('data-nf-act'), fid = +b.getAttribute('data-nf-id');
                    if (act === 'new') { window.DWSheet.close(); addNewFilesToNote(noteId); return; }
                    if (act === 'open') { window.DWSheet.close(); openFile(fid); return; }
                    if (act === 'unlink') {
                        var f = linked.filter(function (x) { return x.fileId === fid; })[0];
                        var ok = await window.Picasso.yesNo('Take "' + (f ? f.title || f.originalFileName : 'this file') + '" off this note?\n\nThe file stays on the meeting, in the Files tab.');
                        if (!ok) return;
                        var u = await api('DELETE', API + 'notes/' + noteId + '/files/' + fid);
                        if (!u || !u.ok) { await window.Picasso.error(fail(u, 'The file was not taken off the note.')); return; }
                        window.DWSheet.close();
                        await reload();
                        openNoteFiles(noteId);
                    }
                };
            },
            onSave: async function (sh, warn) {
                if (!others.length) return true;
                var fid = +(sh.querySelector('#mtNfPick') || {}).value || 0;
                if (!fid) { warn('Pick a file to link, or use + Add new files.'); return false; }
                var l = await linkFile(noteId, fid);
                if (!l || !l.ok) { warn(fail(l, 'The file was not linked.')); return false; }
                await reload();
                return true;
            }
        });
    }

    // ---- minutes and who was there -----------------------------------------------------------------------------------

    function minuteFilter() { var v = vsGet(VS_MIN_FILTER); return v === 'decision' || v === 'action' || v === 'open' ? v : 'all'; }

    function drawMinutes() {
        var att = D.attendees;
        $('mtAttCount').textContent = att.length ? '(' + att.length + ')' : '';
        $('mtAttendees').innerHTML = att.length
            ? '<div class="mt-people">' + att.map(function (a) { return '<span class="dwi-chip person" data-testid="meeting-attendee">' + esc(a.name) + '</span>'; }).join('') + '</div>'
            : '<div class="dwi-none" data-testid="meeting-attendees-empty">Nobody listed. That is fine: it is optional.</div>';
        var f = minuteFilter(), all = D.minutes;
        var list = all.filter(function (x) {
            return f === 'all' || (f === 'open' ? x.kind === 'action' && !x.done : x.kind === f);
        });
        var openActs = all.filter(function (x) { return x.kind === 'action' && !x.done; }).length;
        $('mtMinCount').textContent = all.length ? '(' + all.length + (openActs ? ', ' + openActs + ' open ' + (openActs === 1 ? 'action' : 'actions') : '') + ')' : '';
        var filters = [['all', 'All'], ['decision', 'Decisions'], ['action', 'Action items'], ['open', 'Open actions']];
        var bar = all.length ? '<div class="mt-min-filter" data-testid="meeting-minutes-filter">' + filters.map(function (x) {
            return '<button type="button" class="dw-btn' + (f === x[0] ? ' on' : '') + '" data-min-filter="' + x[0] + '" aria-pressed="' + (f === x[0]) + '" data-testid="meeting-minutes-filter-' + x[0] + '">' + x[1] + '</button>';
        }).join('') + '</div>' : '';
        $('mtMinutes').innerHTML = bar + (list.length ? list.map(minuteRow).join('')
            : '<div class="dwi-none" data-testid="meeting-minutes-empty">' + (all.length ? 'None of these.' : 'No minutes yet. + Minute adds a note, a decision or an action item.') + '</div>');
    }

    function minuteRow(x) {
        var action = x.kind === 'action';
        var late = action && !x.done && x.dueDate && x.dueDate < iso(new Date());
        return '<div class="mt-min' + (action && x.done ? ' done' : '') + '" data-min-id="' + x.id + '" data-testid="meeting-minute">' +
            (action ? '<button type="button" class="dwi-tick' + (x.done ? ' on' : '') + '" data-min-tick="' + x.id + '" data-testid="meeting-minute-tick" title="' +
                (x.done ? 'Done. Tap to mark it not done' : 'Not done. Tap to mark it done') + '">' + (x.done ? '&#10003;' : '') + '</button>' : '<span class="mt-min-tick-none"></span>') +
            '<span class="mt-kind mt-kind-' + x.kind + '" data-testid="meeting-minute-kind">' + esc(kindLabel(x.kind)) + '</span>' +
            '<div class="mt-min-main"><div class="mt-min-text" data-testid="meeting-minute-text">' + esc(x.text) + '</div>' +
                '<div class="dwi-meta">' + (x.contactName ? '<span class="dwi-chip person">' + esc(x.contactName) + '</span>' : '') +
                (action && x.dueDate ? '<span class="dwi-chip' + (late ? ' warn' : '') + '">Due ' + esc(us(x.dueDate)) + '</span>' : '') + '</div></div>' +
            '<span class="dw-note-tools">' +
                '<button type="button" class="dw-note-tool" data-min-edit="' + x.id + '" title="Edit this line" aria-label="Edit this line" data-testid="meeting-minute-edit">&#9998;</button>' +
                '<button type="button" class="dw-note-tool" data-min-delete="' + x.id + '" title="Delete this line" aria-label="Delete this line" data-testid="meeting-minute-delete">&#10005;</button>' +
            '</span></div>';
    }

    function minuteById(id) { return D.minutes.filter(function (x) { return x.id === id; })[0] || null; }

    /** Contacts for a pick-list: who was there first, then everyone else. */
    function contactOptions(sel) {
        var there = {}; D.attendees.forEach(function (a) { there[a.contactId] = true; });
        var first = L.contacts.filter(function (c) { return there[c.id]; }), rest = L.contacts.filter(function (c) { return !there[c.id]; });
        return '<option value=""></option>' + first.concat(rest).map(function (c) {
            return '<option value="' + c.id + '"' + (String(sel) === String(c.id) ? ' selected' : '') + '>' + esc(c.name) + (there[c.id] ? ' (was there)' : '') + '</option>';
        }).join('');
    }

    async function addContact(name) {
        var r = await api('POST', '/api/daily-work/contacts', { name: name });
        if (!r || !r.ok) throw new Error(fail(r, 'The contact was not added.'));
        if (!L.contacts.some(function (c) { return c.id === r.data.id; })) L.contacts.push(r.data);
        return r.data;
    }

    /** + Minute and a line's Edit: one form. */
    function editMinute(x) {
        var isNew = !x;
        x = x || { id: 0, kind: 'note', text: '', contactId: null, dueDate: null, done: false };
        window.DWSheet.open({
            badge: isNew ? 'New minute' : 'Minute',
            title: (isNew ? 'Add to the minutes of ' : 'Edit a line of the minutes of ') + num(D.meeting) + ' ' + D.meeting.title,
            extraHtml: isNew ? '' : '<button type="button" class="dw-btn danger" data-act="delete" data-testid="meeting-minute-sheet-delete">Delete</button>',
            html: '<label class="dw-nm-label" for="mtmKind">Kind</label>' +
                '<select id="mtmKind" data-testid="meeting-minute-f-kind">' + KINDS.map(function (k) { return '<option value="' + k.v + '"' + (x.kind === k.v ? ' selected' : '') + '>' + k.label + '</option>'; }).join('') + '</select>' +
                '<label class="dw-nm-label" for="mtmText" style="margin-top:10px">What was said, decided or to be done</label>' +
                '<textarea id="mtmText" class="dw-nm-input mt-min-textarea" rows="3" maxlength="2000" data-testid="meeting-minute-f-text">' + esc(x.text) + '</textarea>' +
                '<label class="dw-nm-label" for="mtmWho">Who (optional): who said it, or who owns the action</label>' +
                '<select id="mtmWho" data-testid="meeting-minute-f-who" data-ps-add="Add contact" data-ps-placeholder="Nobody">' + contactOptions(x.contactId) + '</select>' +
                '<div id="mtmActionBox"' + (x.kind === 'action' ? '' : ' hidden') + ' class="mt-min-action">' +
                    '<label class="dw-nm-label" for="mtmDue">Due day (optional)</label>' +
                    '<input type="date" id="mtmDue" class="dw-nm-date" data-testid="meeting-minute-f-due" value="' + esc(x.dueDate || '') + '">' +
                    '<label class="dwi-check"><input type="checkbox" id="mtmDone" data-testid="meeting-minute-f-done"' + (x.done ? ' checked' : '') + '> Done</label>' +
                '</div>',
            onOpen: function (sh) {
                var kind = sh.querySelector('#mtmKind'), who = sh.querySelector('#mtmWho');
                refresh(kind); refresh(who);
                kind.onchange = function () { sh.querySelector('#mtmActionBox').hidden = kind.value !== 'action'; };
                who.addEventListener('ps-add', async function (ev) {
                    try {
                        var c = await addContact(String((ev.detail && ev.detail.text) || '').trim());
                        window.PicassoSelect.addOption(who, c.id, c.name);
                        who.value = String(c.id); refresh(who);
                    } catch (e) { window.DWSheet.warn(e.message); }
                });
                sh.querySelector('#mtmText').focus();
            },
            onExtra: async function (b) {
                if (b.getAttribute('data-act') !== 'delete') return;
                if (await deleteMinute(x)) window.DWSheet.close();
            },
            onSave: async function (sh, warn) {
                var kind = sh.querySelector('#mtmKind').value;
                var body = { kind: kind, text: sh.querySelector('#mtmText').value.trim(), contactId: +sh.querySelector('#mtmWho').value || null,
                             dueDate: kind === 'action' ? sh.querySelector('#mtmDue').value : null, done: kind === 'action' && sh.querySelector('#mtmDone').checked };
                if (!body.text) { warn('Write what was said, decided or to be done.'); sh.querySelector('#mtmText').focus(); return false; }
                var r = await api(isNew ? 'POST' : 'PUT', API + mId + '/minutes' + (isNew ? '' : '/' + x.id), body);
                if (!r || !r.ok) { warn(fail(r, 'The line was not saved.')); return false; }
                await load();
                return true;
            }
        });
    }

    async function deleteMinute(x) {
        var ok = await window.Picasso.confirmDelete('Delete ' + kindLabel(x.kind).toLowerCase() + ': "' + (x.text.length > 80 ? x.text.slice(0, 77) + '...' : x.text) + '"?\n\nThis cannot be undone.');
        if (!ok) return false;
        var r = await api('DELETE', API + 'minutes/' + x.id);
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The line was not deleted.')); return false; }
        await load();
        return true;
    }

    async function tickMinute(id) {
        var x = minuteById(id); if (!x) return;
        var r = await api('PUT', API + 'minutes/' + id + '/done', { done: !x.done });
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'That was not saved.')); return; }
        x.done = !x.done;
        drawMinutes();
    }

    /** Who was there: chips (PicassoTags, the house's multi-value pick-list); a new name becomes a new contact. */
    function editAttendees() {
        var tags = null;
        window.DWSheet.open({
            badge: 'Who was there',
            title: 'Who was at ' + num(D.meeting) + ' ' + D.meeting.title,
            html: '<p class="dwm-help">Optional. Pick people, or type a new name and add it: it becomes a contact.</p>' +
                '<div class="pt-wrap" data-testid="meeting-attendees-tags"><div class="pt-box"><span class="pt-chips"></span>' +
                '<input class="pt-input" type="text" autocomplete="off" data-testid="meeting-attendees-input"></div><div class="pt-dropdown"></div></div>',
            onOpen: function (sh) {
                tags = window.PicassoTags.attach({
                    input: sh.querySelector('.pt-input'), chips: sh.querySelector('.pt-chips'), dropdown: sh.querySelector('.pt-dropdown'),
                    getOptions: function () { return L.contacts; },
                    values: D.attendees.map(function (a) { return a.name; }),
                    placeholder: 'Pick a person or type a new name', noun: 'person', testid: 'meeting-attendee'
                });
                sh.querySelector('.pt-input').focus();
            },
            onSave: async function (sh, warn) {
                var names = tags.commit(), ids = [];
                try {
                    for (var i = 0; i < names.length; i++) {
                        var nm = String(names[i]).trim(); if (!nm) continue;
                        var c = L.contacts.filter(function (x) { return x.name.toLowerCase() === nm.toLowerCase(); })[0] || await addContact(nm);
                        ids.push(c.id);
                    }
                } catch (e) { warn(e.message); return false; }
                var r = await api('PUT', API + mId + '/attendees', { contactIds: ids });
                if (!r || !r.ok) { warn(fail(r, 'That was not saved.')); return false; }
                await load();
                return true;
            }
        });
    }

    // ---- links -------------------------------------------------------------------------------------------------------

    function drawLinks() {
        var links = D.links;
        $('mtLinkCount').textContent = links.length ? '(' + links.length + ')' : '';
        $('mtLinks').innerHTML = links.length ? links.map(function (l) {
            return '<div class="mt-link" data-testid="meeting-link"><a href="' + esc(window.DWSheet.hrefFor(l.url)) + '" target="_blank" rel="noopener" data-testid="meeting-link-a">' +
                esc(l.name || l.url) + '</a>' + (l.name ? '<span class="dwi-muted mt-link-url">' + esc(l.url) + '</span>' : '') +
                '<span class="dw-note-tools">' +
                    '<button type="button" class="dw-note-tool" data-link-edit="' + l.id + '" title="Edit this link" aria-label="Edit this link" data-testid="meeting-link-edit">&#9998;</button>' +
                    '<button type="button" class="dw-note-tool" data-link-delete="' + l.id + '" title="Delete this link" aria-label="Delete this link" data-testid="meeting-link-delete">&#10005;</button>' +
                '</span></div>';
        }).join('') : '<div class="dwi-none" data-testid="meeting-links-empty">No links yet. + Add link puts one here.</div>';
    }

    function linkById(id) { return D.links.filter(function (l) { return l.id === id; })[0] || null; }

    function editLink(l) {
        var isNew = !l;
        l = l || { id: 0, url: '', name: '' };
        window.DWSheet.open({
            badge: isNew ? 'New link' : 'Link',
            title: (isNew ? 'Add a link to ' : 'Edit a link on ') + num(D.meeting) + ' ' + D.meeting.title,
            extraHtml: isNew ? '' : '<button type="button" class="dw-btn danger" data-act="delete" data-testid="meeting-link-sheet-delete">Delete</button>',
            html: '<label class="dw-nm-label" for="mtlUrl">Address</label>' +
                '<input type="text" id="mtlUrl" class="dw-nm-input" maxlength="1000" autocomplete="off" data-testid="meeting-link-url" placeholder="https://... or \\\\server\\share" value="' + esc(l.url) + '">' +
                '<label class="dw-nm-label" for="mtlName">Name (optional)</label>' +
                '<input type="text" id="mtlName" class="dw-nm-input" maxlength="200" autocomplete="off" data-testid="meeting-link-name" value="' + esc(l.name || '') + '">',
            onOpen: function (sh) { sh.querySelector('#mtlUrl').focus(); },
            onExtra: async function (b) {
                if (b.getAttribute('data-act') !== 'delete') return;
                if (await deleteLink(l)) window.DWSheet.close();
            },
            onSave: async function (sh, warn) {
                var body = { url: sh.querySelector('#mtlUrl').value.trim(), name: sh.querySelector('#mtlName').value.trim() };
                if (!body.url) { warn('A link needs its address.'); return false; }
                var r = await api(isNew ? 'POST' : 'PUT', API + mId + '/links' + (isNew ? '' : '/' + l.id), body);
                if (!r || !r.ok) { warn(fail(r, 'The link was not saved.')); return false; }
                await load();
                return true;
            }
        });
    }

    async function deleteLink(l) {
        if (!(await window.Picasso.confirmDelete('Delete link: ' + (l.name || l.url) + '?\n\nThis cannot be undone.'))) return false;
        var r = await api('DELETE', API + 'links/' + l.id);
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The link was not deleted.')); return false; }
        await load();
        return true;
    }

    // ---- delete the meeting, print ----------------------------------------------------------------------------------

    async function deleteMeeting() {
        var m = D.meeting;
        var ok = await window.Picasso.confirmDelete('Delete Meeting: ' + num(m) + ' ' + m.title + '?\n\nIt leaves the Meetings list, the Days tab and the reports, ' +
            'with its notes, minutes, links and files kept. The Meetings tab\'s Deleted lists it, with Restore.', { title: 'Delete meeting' });
        if (!ok) return;
        var r = await api('DELETE', API + mId);
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The meeting was not deleted.')); return; }
        window.location.href = '/daily-work/daily-work.html';
    }

    async function print() {
        var m = D.meeting, now = new Date();
        var fr = await api('GET', API + mId + '/files');
        var files = fr && fr.ok && Array.isArray(fr.data) ? fr.data : [];
        var html = '<h1>' + esc(num(m) + ' ' + m.title) + '</h1><p>' + esc(dayLabel(m.meetingDate) + (m.startTime ? ', ' + clock(m.startTime) : '')) +
            ' | ' + esc(m.state === 'cancelled' ? 'Cancelled: ' + (m.cancelledReason || '') : (m.state === 'declined' ? 'Declined' : (m.state === 'attended' ? 'Attended' : (m.state === 'held' ? 'Held' : 'Coming up')))) +
            (m.typeName ? ' | ' + esc(m.typeName) : '') + (m.teamName ? ' | ' + esc(m.teamName) : '') + (m.rating ? ' | ' + window.DWMeetings.starsText(m.rating) : '') +
            ' | printed ' + esc(us(iso(now)) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes())) + '</p>';
        if (D.attendees.length) html += '<h2>Who was there</h2><p>' + esc(D.attendees.map(function (a) { return a.name; }).join(', ')) + '</p>';
        if (D.minutes.length) {
            html += '<h2>Minutes (' + D.minutes.length + ')</h2>';
            KINDS.forEach(function (k) {
                var xs = D.minutes.filter(function (x) { return x.kind === k.v; });
                if (!xs.length) return;
                html += '<h3>' + esc(k.v === 'action' ? 'Action items' : k.label + 's') + '</h3>' + xs.map(function (x) {
                    return '<div style="margin:2px 0 4px">' + (k.v === 'action' ? (x.done ? '<span style="color:#1E7B34;font-weight:700">&#10003;</span> ' : '&#9744; ') : '&#8226; ') +
                        esc(x.text) + (x.contactName ? ' <i>(' + esc(x.contactName) + ')</i>' : '') + (x.dueDate ? ' <b>due ' + esc(us(x.dueDate)) + '</b>' : '') + '</div>';
                }).join('');
            });
        }
        if (D.notes.length) html += '<h2>Notes (' + D.notes.length + ')</h2>' + D.notes.map(function (n) {
            var nf = mNoteFiles[n.id] || [];
            return '<div style="margin:0 0 10px"><b>' + esc(us(n.noteDate)) + '</b> ' + window.DWNotes.printHtml(n) +
                (nf.length ? '<div style="color:#555">Files: ' + esc(nf.map(function (f) { return f.title || f.originalFileName; }).join(', ')) + '</div>' : '') + '</div>';
        }).join('');
        if (D.links.length) html += '<h2>Links (' + D.links.length + ')</h2>' + D.links.map(function (l) {
            return '<div>' + esc(l.name ? l.name + ': ' : '') + esc(l.url) + '</div>';
        }).join('');
        if (files.length) html += '<h2>Files (' + files.length + ')</h2>' + files.map(function (f) { return '<div>' + esc(f.title || f.originalFileName) + '</div>'; }).join('');
        $('mtPrint').innerHTML = html;
        window.Picasso.printThisPage({ selector: '#mtPrint', title: num(m) + ' ' + m.title });
    }

    // ---- taps --------------------------------------------------------------------------------------------------------

    function onClick(e) {
        var b;
        if ((b = e.target.closest('[data-mt-rate]'))) return rate(+b.getAttribute('data-mt-rate'));
        if ((b = e.target.closest('[data-mt-do="attend"]'))) return window.DWMeetings.setAttendance(D.meeting, b.getAttribute('data-code'));   // Story 7118
        if ((b = e.target.closest('[data-mn-files]'))) { e.stopPropagation(); return openNoteFiles(+b.getAttribute('data-mn-files')); }
        if ((b = e.target.closest('[data-mn-copy]'))) { e.stopPropagation(); return copyNote(b, noteById(+b.getAttribute('data-mn-copy'))); }
        if ((b = e.target.closest('[data-mn-edit]'))) { e.stopPropagation(); return editNote(noteById(+b.getAttribute('data-mn-edit'))); }
        if ((b = e.target.closest('[data-mn-delete]'))) { e.stopPropagation(); return deleteNote(noteById(+b.getAttribute('data-mn-delete'))); }
        if ((b = e.target.closest('[data-nf-open]'))) { e.stopPropagation(); return openFile(+b.getAttribute('data-nf-open')); }
        if ((b = e.target.closest('[data-min-tick]'))) return tickMinute(+b.getAttribute('data-min-tick'));
        if ((b = e.target.closest('[data-min-edit]'))) return editMinute(minuteById(+b.getAttribute('data-min-edit')));
        if ((b = e.target.closest('[data-min-delete]'))) return deleteMinute(minuteById(+b.getAttribute('data-min-delete')));
        if ((b = e.target.closest('[data-min-filter]'))) { vsSet(VS_MIN_FILTER, b.getAttribute('data-min-filter')); return drawMinutes(); }
        if ((b = e.target.closest('[data-link-edit]'))) return editLink(linkById(+b.getAttribute('data-link-edit')));
        if ((b = e.target.closest('[data-link-delete]'))) return deleteLink(linkById(+b.getAttribute('data-link-delete')));
    }

    (async function () {
        var t = await window.LWAuth.ensureAuth();
        if (!t) return;
        if (window.PicassoViewState && window.PicassoViewState.sync) { try { await window.PicassoViewState.sync('echo.'); } catch (e) { /* the cache will do */ } }
        if (window.PicassoCrumbs) window.PicassoCrumbs.render($('mtCrumbs'), [
            { label: 'Echo', href: '/', testid: 'meeting-crumb-echo' },
            { label: 'Daily Work', href: '/daily-work/daily-work.html', testid: 'meeting-crumb-daily-work' }
        ], { page: 'daily-work.meeting', stubBefore: '#mtTitle' });
        Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
            b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
        });
        document.querySelector('.st-bar').addEventListener('click', onClick);
        $('mtBody').addEventListener('click', onClick);
        window.DWNotes.wireFolds($('mtNotes'));
        $('mtNotes').addEventListener('click', function () { window.setTimeout(drawNotesFoldOnly, 0); });
        $('btnNotesFold').addEventListener('click', function () {
            window.DWNotes.setAll($('mtNotes'), this.getAttribute('data-next') === 'open');
            drawNotesFoldOnly();
        });
        $('btnAddNote').addEventListener('click', function () { editNote(null); });
        $('btnAddMinute').addEventListener('click', function () { editMinute(null); });
        $('btnAttendees').addEventListener('click', editAttendees);
        $('btnAddLink').addEventListener('click', function () { editLink(null); });
        var edit = function () { window.DWMeetings.edit(mId); };
        $('btnEdit').addEventListener('click', edit);
        $('btnEdit2').addEventListener('click', edit);
        $('btnAgain').addEventListener('click', function () { window.DWMeetings.again(mId); });
        $('btnDelete').addEventListener('click', deleteMeeting);
        $('btnPrint').addEventListener('click', function (e) { e.preventDefault(); print(); });
        // Edit (the Meetings tab's form) and Next week save through DWMeetings, which says so with this event.
        document.addEventListener('dw-meetings-changed', function () { reload(); });
        if (window.DWFiles && mId) {
            window.DWFilesHost = { reload: function () { countFiles(); return load(); } };
            window.DWFiles.init();
            countFiles();
            // A picture pasted anywhere but a box being typed in is saved to the meeting's Files
            document.addEventListener('paste', function (e) {
                var tg = e.target, typing = tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || ''));
                if (typing || !window.DWFiles.pasteEvent) return;
                if (window.DWSheet && window.DWSheet.isOpen && window.DWSheet.isOpen()) return;
                var has = e.clipboardData && Array.prototype.some.call(e.clipboardData.items || [], function (it) { return it.kind === 'file' && /^image\//.test(it.type); });
                if (!has) return;
                setTab('files');
                window.DWFiles.pasteEvent(e);
            });
        }
        var want = new URLSearchParams(window.location.search).get('tab');
        setTab(['details', 'notes', 'minutes', 'links', 'files'].indexOf(want) >= 0 ? want : 'details');
        if (!mId) { $('mtTitle').textContent = 'No meeting named'; return; }
        await loadLookups();
        await load();
    })();

    /** After a note folds or opens: only the Fold All icon changes. */
    function drawNotesFoldOnly() {
        var folding = $('mtNotes').querySelectorAll('.dwn.has-more'), btn = $('btnNotesFold');
        btn.hidden = folding.length < 2;
        var anyOpen = Array.prototype.some.call(folding, function (el) { return el.classList.contains('open'); });
        btn.innerHTML = anyOpen ? '&#9656;&#9656;' : '&#9662;&#9662;';
        btn.title = anyOpen ? 'Fold every note to its label' : 'Open every note';
        btn.setAttribute('aria-label', btn.title);
        btn.setAttribute('data-next', anyOpen ? 'fold' : 'open');
    }
})();
