/* Story 6947: one Daily Work story on its own page (daily-work/story.html?id=N).
 *
 * Tony (2026-12-04): "I tried to add an item to one of the stories, and I don't even see it ... I also
 * cannot imagine how I would add a sub item. Everything needs to show pretty separately." and "on view
 * and edit modal, can I have an option to open in its own page ... with a breadcrumb you can click to
 * get back?" So: the house's record page (a record with children opens on its own page, one tab per
 * kind of child): Checklist, Notes, Links, Details. The Hansel goes back to Echo and Daily Work.
 *
 * Edit opens the same story form as Daily Work (daily-work.html?edit=N&back=story), which comes back
 * here after Save or Cancel. Notes and checklist items are added here, in the sepia sheet.
 */
(function () {
    'use strict';

    var KEY_TAB = 'echo.dw.story.tab';
    var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var mId = +(new URLSearchParams(window.location.search).get('id') || 0);
    var mStory = null;
    var mLinks = [];   // Story 7090: the story's links as drawn, for each row's Edit / Delete
    var mItemsMounted = false;  // Story 6949: the Checklist tab is the Solutions-style items view (daily-work-items.js)

    function $(id) { return document.getElementById(id); }
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function parse(s) {
        var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(s || ''));
        return m ? new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0) : null;
    }
    function us(d) { return d ? pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear() : ''; }
    function shortDay(s) { var d = parse(s); return d ? DAYS[d.getDay()].slice(0, 3) + ' ' + us(d) : ''; }
    function clock(d) { var h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + ':' + pad(m) + ' ' + (h < 12 ? 'AM' : 'PM'); }
    function fail(r, f) { return window.LWAuth.errorText(r, f); }
    function titleOf(e) { return String(e.title || '').trim() || String(e.workDone || '').split(/\r?\n/)[0].trim() || '(no title)'; }
    function vsGet(k) { try { return window.PicassoViewState ? window.PicassoViewState.get(k) : null; } catch (e) { return null; } }
    function vsSet(k, v) { try { if (window.PicassoViewState) window.PicassoViewState.set(k, v); } catch (e) { /* next time */ } }

    // ---- tabs ---------------------------------------------------------------------------------
    function tab() { var on = document.querySelector('[data-tab].on'); return on ? on.getAttribute('data-tab') : 'details'; }
    function setTab(t) {
        Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
            var on = b.getAttribute('data-tab') === t;
            b.classList.toggle('on', on);
            b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-pane]'), function (p) { p.hidden = p.getAttribute('data-pane') !== t; });
        vsSet(KEY_TAB, t);
        if (t === 'files' && window.DWFiles && mId) window.DWFiles.show();   // Story 6949: the Files tab draws when it is picked
    }

    /** Story 6949: the Files tab's count, on its label (the tab itself loads only when it is picked). */
    async function countFiles() {
        var r = await window.LWAuth.apiGet('/api/daily-work/entries/' + mId + '/files/counts');
        var n = r && r.ok && r.data ? r.data.total || 0 : 0;
        document.querySelector('[data-tab="files"]').textContent = 'Files' + (n ? ' (' + n + ')' : '');
    }

    // ---- Story 7002: files linked to a note -----------------------------------------------------
    // Tony (2026-12-07): "I need a way to link a file to a note and then have all the functionality for it I would have
    // based on linked to only the story ... If I link to a note, it should automatically also link to the story, under a
    // notes link category." A Daily Work file always belongs to the story, so it keeps every Files tab feature (View,
    // Reader, Download, versions, filing); the link only says which notes it goes with. A file still in Staging is filed
    // under "Notes" when it is linked (stp_DailyWorkNoteFile_Link).
    var mNoteFiles = {};   // noteId -> [{fileId, title, originalFileName, sizeBytes}]

    async function loadNoteFiles() {
        var r = await window.LWAuth.apiGet('/api/daily-work/entries/' + mId + '/note-files');
        var map = {};
        ((r && r.ok && r.data) || []).forEach(function (x) { (map[x.noteId] = map[x.noteId] || []).push(x); });
        mNoteFiles = map;
    }

    function noteById(id) { return ((mStory && mStory.noteItems) || []).filter(function (x) { return x.id === id; })[0] || null; }

    /** Open one of the story's files in the Files tab's View (Download, Reader, New version ...), staying on this tab. */
    async function openStoryFile(fileId) {
        if (!window.DWFiles) return;
        window.DWFiles.show();
        await window.DWFiles.openFile(fileId);
    }

    async function afterNoteFiles() {
        await load(null);
        countFiles();
        if (window.DWFiles && tab() === 'files') window.DWFiles.show();
    }

    async function linkFileToNote(noteId, fileId) {
        return window.LWAuth.apiPost('/api/daily-work/notes/' + noteId + '/files/' + fileId, {}, 'POST');
    }

    /** + Add new files on a note: the story's Add Files box (upload, scan, paste text, new text note); each file is
     *  saved on the story and linked to the note. */
    function addNewFilesToNote(noteId) {
        var ED = window.LWED;
        var input = $('stNoteFileInput');
        if (!input) {
            input = document.createElement('input');
            input.type = 'file'; input.multiple = true; input.hidden = true; input.id = 'stNoteFileInput';
            input.setAttribute('data-testid', 'story-note-file-input');
            document.body.appendChild(input);
        }
        input.onchange = function () { var fl = input.files; uploadToNote(noteId, fl).then(function () { input.value = ''; }); };
        if (!ED || !ED.openFileSourcePicker) { input.click(); return; }
        ED.openFileSourcePicker(0, function () { }, {
            title:      'Add files to this note',
            uploadHint: 'Pick files from your phone or PC -- they are saved with this story and linked to the note.',
            typedPath:  false,
            upload:     function () { input.click(); },
            files:      function (files) { return uploadToNote(noteId, files); },
            where:      'this note',
            nook:       function () { },   // Echo has no Reading Nook
            library:    function () { }    // nor a Leonardo Files library
        });
    }

    async function uploadToNote(noteId, fileList) {
        var files = Array.prototype.slice.call(fileList || []);
        if (!files.length) return;
        var failed = [], done = 0;
        function label(i) { return 'Adding ' + (i + 1) + ' of ' + files.length + ': ' + files[i].name; }
        window.Picasso.busy(label(0));
        try {
            for (var i = 0; i < files.length; i++) {
                if (i > 0) { window.Picasso.busy(label(i)); window.Picasso.idle(); }
                var form = new FormData();
                form.append('file', files[i]);
                var r = await window.LWAuth.apiPostForm('/api/daily-work/entries/' + mId + '/files', form);
                var id = r && r.ok && r.data ? r.data.id : 0;
                if (!id) { failed.push(files[i].name + ' -- ' + fail(r, 'could not be uploaded')); continue; }
                var l = await linkFileToNote(noteId, id);
                if (!l || !l.ok) { failed.push(files[i].name + ' -- saved on the story, but ' + fail(l, 'not linked to the note')); continue; }
                done++;
            }
        } finally { window.Picasso.idle(); }
        await afterNoteFiles(noteId);
        if (failed.length) await window.Picasso.error((done ? done + ' added. ' : '') + 'These were not added:\n\n' + failed.join('\n'));
    }

    /** The paperclip on a note: its files (Open, Take off this note), + Add new files, and Link a file already on the story. */
    async function openNoteFiles(noteId) {
        var n = noteById(noteId); if (!n) return;
        var r = await window.LWAuth.apiGet('/api/daily-work/entries/' + mId + '/files');
        var all = (r && r.ok && r.data) ? (r.data.rows || r.data) : [];
        if (!Array.isArray(all)) all = [];
        var linked = mNoteFiles[noteId] || [];
        var linkedIds = {}; linked.forEach(function (f) { linkedIds[f.fileId] = true; });
        var others = all.filter(function (f) { return !linkedIds[f.id]; });
        var list = linked.length ? linked.map(function (f) {
            var name = f.title || f.originalFileName || 'File';
            return '<div class="st-nf-row" data-testid="story-note-file-row">' +
                '<span class="st-nf-name">&#128206; ' + esc(name) + '</span>' +
                '<button type="button" class="dw-btn" data-nf-act="open" data-nf-id="' + f.fileId + '" data-testid="story-note-file-open">Open</button>' +
                '<button type="button" class="dw-btn" data-nf-act="unlink" data-nf-id="' + f.fileId + '" data-testid="story-note-file-unlink">Take off</button>' +
            '</div>';
        }).join('') : '<div class="dw-empty">No files on this note yet.</div>';
        window.DWSheet.open({
            badge: 'Files',
            title: 'Files on the note: ' + window.DWNotes.labelOf(n),
            saveLabel: others.length ? 'Link' : 'Close',
            html: '<div class="st-nf-list">' + list + '</div>' +
                '<div class="st-nf-add"><button type="button" class="dw-btn primary" data-nf-act="new" data-testid="story-note-file-new">+ Add new files</button>' +
                '<span class="st-nf-hint">Upload, scan, paste text or a new text note. Each is saved on the story and linked here.</span></div>' +
                (others.length
                    ? '<label class="dw-nm-label" for="stNfPick">Link a file already on this story</label>' +
                      '<select id="stNfPick" data-ps-placeholder="Pick a file" data-testid="story-note-file-pick"><option value=""></option>' +
                      others.map(function (f) { return '<option value="' + f.id + '">' + esc(f.title || f.originalFileName || ('File ' + f.id)) + '</option>'; }).join('') +
                      '</select>'
                    : '<div class="st-nf-hint">Every file on this story is already on this note, or the story has none yet.</div>'),
            onOpen: function (sh) {
                var sel = sh.querySelector('#stNfPick');
                if (sel && window.PicassoSelect && window.PicassoSelect.refresh) window.PicassoSelect.refresh(sel);
                // onclick, not addEventListener: the sheet is one element reused by every Daily Work form
                sh.querySelector('.dw-sh-fields').onclick = async function (ev) {
                    var b = ev.target.closest('[data-nf-act]'); if (!b) return;
                    var act = b.getAttribute('data-nf-act'), fid = +b.getAttribute('data-nf-id');
                    if (act === 'new') { window.DWSheet.close(); addNewFilesToNote(noteId); return; }
                    if (act === 'open') { window.DWSheet.close(); openStoryFile(fid); return; }
                    if (act === 'unlink') {
                        var f = linked.filter(function (x) { return x.fileId === fid; })[0];
                        var name = f ? (f.title || f.originalFileName) : 'this file';
                        var ok = await window.Picasso.yesNo('Take "' + name + '" off this note?\n\nThe file stays on the story, in the Files tab.');
                        if (!ok) return;
                        var u = await window.LWAuth.apiPost('/api/daily-work/notes/' + noteId + '/files/' + fid, null, 'DELETE');
                        if (!u || !u.ok) { await window.Picasso.error(fail(u, 'The file was not taken off the note.')); return; }
                        window.DWSheet.close();
                        await afterNoteFiles(noteId);
                        openNoteFiles(noteId);
                    }
                };
            },
            onSave: async function (sh, warn) {
                if (!others.length) return true;   // nothing to link: the button says Close
                var sel = sh.querySelector('#stNfPick');
                var fid = sel ? +sel.value : 0;
                if (!fid) { warn('Pick a file to link, or use + Add new files.'); return false; }
                var l = await linkFileToNote(noteId, fid);
                if (!l || !l.ok) { warn(fail(l, 'The file was not linked.')); return false; }
                await afterNoteFiles(noteId);
                return true;
            }
        });
    }

    /** Story 7002: the Files tab's "On note" line takes you to that note, rolled down. */
    function showNote(noteId) {
        setTab('notes');
        if (window.DWNotes.toggle) window.DWNotes.toggle(noteId, true);
        var el = document.querySelector('#stNotes .dwn[data-note-id="' + noteId + '"]');
        if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('dwn-flash'); setTimeout(function () { el.classList.remove('dwn-flash'); }, 2500); }
    }

    // ---- load and draw ------------------------------------------------------------------------
    async function load(anchorSel) {
        var top = null, body = $('dwBody');
        var el = anchorSel ? document.querySelector(anchorSel) : null;
        if (el) top = el.getBoundingClientRect().top;
        var scroll = body.scrollTop;
        var r = await window.LWAuth.apiGet('/api/daily-work/entries/' + mId);
        if (!r || !r.ok || !r.data) {
            $('stTitle').textContent = 'Story not found';
            $('stStatus').textContent = fail(r, 'That story is not in Echo.');
            return;
        }
        mStory = r.data;
        await loadNoteFiles();   // Story 7002
        window.DWChecklist.setItems(mStory.items || []);
        draw();
        if (window.DWFiles) window.DWFiles.setName('W-' + mStory.id + ' ' + titleOf(mStory));   // Story 6949
        countFiles();
        var after = anchorSel ? document.querySelector(anchorSel) : null;
        if (after && top != null) body.scrollTop += after.getBoundingClientRect().top - top;
        else body.scrollTop = scroll;
    }

    function draw() {
        var e = mStory;
        document.title = 'W-' + e.id + ' ' + titleOf(e) + ' - Echo';
        $('stTitle').innerHTML = '<span class="st-num">W-' + e.id + '</span> ' + esc(titleOf(e));
        if (window.PicassoCrumbs) {
            window.PicassoCrumbs.render($('stCrumbs'), [
                { label: 'Echo', href: '/', testid: 'story-crumb-echo' },
                { label: 'Daily Work', href: '/daily-work/daily-work.html', testid: 'story-crumb-daily-work' }
            ], { page: 'daily-work.story', stubBefore: '#stTitle' });
        }
        var d = parse(e.workDate);
        // Leonardo Story 7101: the status button (Open, In Progress, Done, Closed; saved 2 seconds after the last tap).
        // Closed is resolved: its date and line follow.
        $('stStatus').innerHTML = window.DWStatus.html(e, 'story-status-btn') +
            (e.resolvedDate
                ? ' <span class="dw-sub">closed ' + esc(shortDay(e.resolvedDate)) + '</span>' + (e.resolution ? ' <span class="st-res">' + esc(e.resolution) + '</span>' : '')
                : '') +
            (d ? ' <span class="dw-sub">started ' + esc(shortDay(iso(d))) + ', ' + esc(clock(d)) + '</span>' : '') +
            (e.itemCount ? ' <span class="dw-progress">' + (e.itemCount - e.itemOpenCount) + ' of ' + e.itemCount + ' items done</span>' : '');
        // Story 7014: the Copy button copies "<title>: story W-N" (daily-work-copy.js)
        $('btnStCopy').setAttribute('data-dw-copy', String(e.id));
        $('btnStCopy').setAttribute('data-dw-copy-title', String(e.title || '').trim() || String(e.workDone || '').split(/\r?\n/)[0].trim());
        var resolved = !!e.resolvedDate, ready = !resolved && e.itemCount > 0 && e.itemOpenCount === 0;
        var res = $('btnStResolve');
        res.innerHTML = resolved ? '<span class="dw-act-ico">&#8634;</span>Reopen' : '<span class="dw-act-ico">&#10003;</span>Resolve';
        res.className = 'dw-act' + (resolved ? '' : ' resolve' + (ready ? ' ready' : ''));
        var flag = $('btnStFlag');
        flag.classList.toggle('on', !!e.followUp);
        flag.innerHTML = '<span class="dw-act-ico">' + (e.followUp ? '&#9873;' : '&#9872;') + '</span>Follow up';

        // Checklist -- Story 6949: the items view, mounted once; it reloads itself after a change
        if (!mItemsMounted) {
            mItemsMounted = true;
            window.DWItems.mount($('stChecklist'), { mode: 'story', entryId: mId, scroller: $('dwBody'),
                onChange: function () { load(null); } });
        }
        var tabBtn = document.querySelector('[data-tab="checklist"]');
        tabBtn.textContent = 'Action Items' + (e.itemCount   /* Story 6981: was 'Checklist' */ ? ' (' + (e.itemCount - e.itemOpenCount) + '/' + e.itemCount + ')' : '');

        // Notes (newest first: what happened last is what you look for)
        var notes = (e.noteItems || []).slice().sort(function (a, b) { return a.noteDate < b.noteDate ? 1 : (a.noteDate > b.noteDate ? -1 : b.id - a.id); });
        $('stNoteCount').textContent = notes.length ? '(' + notes.length + ')' : '';
        document.querySelector('[data-tab="notes"]').textContent = 'Notes' + (notes.length ? ' (' + notes.length + ')' : '');
        // Story 6949: each note rolled up to its label (or its first line); a tap rolls it down. Edit / Delete on each.
        $('stNotes').innerHTML = notes.length ? notes.map(function (n) {
            // Story 7002: the note's files show as chips, and its paperclip opens the note's Files sheet
            return '<div class="st-note" data-testid="story-note">' + window.DWNotes.foldHtml(n, { day: true, files: mNoteFiles[n.id] || [] }) + '</div>';
        }).join('') : '<div class="dw-empty">No notes yet.</div>';
        $('btnStNotesAll').hidden = notes.length < 2;

        // Links
        var links = e.webLinks || [];
        mLinks = links;   // Story 7090: the rows' Edit / Delete read the link from here by its place
        $('stLinkCount').textContent = links.length ? '(' + links.length + ')' : '';
        document.querySelector('[data-tab="links"]').textContent = 'Links' + (links.length ? ' (' + links.length + ')' : '');
        $('stLinks').innerHTML = (e.storyRef ? '<div class="st-link"><span class="st-dt">Jira</span> ' + esc(e.storyRef) + '</div>' : '') +
            (links.length ? links.map(function (l, i) {
                // Story 6954; Story 7090: each link has its own Edit and Delete (Tony: "Each link should have editing and deleting options")
                return '<div class="st-link" data-testid="story-link">&#128279; <a href="' + esc(window.DWSheet.hrefFor(l.url)) + '" target="_blank" rel="noopener">' + esc(l.name || l.url) + '</a>' +
                    '<span class="dw-note-tools">' +
                    '<button type="button" class="dw-note-tool" data-link-edit="' + i + '" title="Edit this link" aria-label="Edit this link" data-testid="story-link-edit">&#9998;</button>' +
                    '<button type="button" class="dw-note-tool" data-link-delete="' + i + '" title="Delete this link" aria-label="Delete this link" data-testid="story-link-delete">&#10005;</button>' +
                    '</span></div>';
            }).join('') : (e.storyRef ? '' : '<div class="dw-empty">No links yet. + Add link adds one.</div>'));

        // Details
        var rows = [
            ['Story', 'W-' + e.id],
            ['Title', e.title || ''],
            ['Description', e.workDone || '', 'md'],   // Story 6958: shown with its formatting; Story 7019: was What I did
            ['Started', d ? shortDay(iso(d)) + ', ' + clock(d) : ''],
            ['Who for', (e.contacts || []).map(function (c) { return c.name; }).join(', ')],
            ['Assignee', e.assigneeName || ''],   // Story 7094
            ['Team', e.teamName || ''],
            ['Kind of work', e.kindName || ''],
            ['Jira', e.storyRef || ''],
            ['Needs a follow-up', e.followUp ? 'Yes' : 'No'],
            ['Status', window.DWStatus.LABEL[window.DWStatus.codeOf(e)]],   // Leonardo Story 7101
            ['Resolved', e.resolvedDate ? shortDay(e.resolvedDate) + (e.resolution ? ': ' + e.resolution : '') : 'Not yet']
        ];
        $('stDetails').innerHTML = rows.map(function (r) {
            return '<dt>' + esc(r[0]) + '</dt><dd' + (r[1] ? '' : ' class="none"') + '>' + (!r[1] ? 'none' : r[2] === 'md' && window.DWFormat ? '<div class="sl-md">' + window.DWFormat.md(r[1]) + '</div>' : esc(r[1])) + '</dd>';
        }).join('');
        $('statusBar').textContent = 'Echo | Daily Work | W-' + e.id;
    }

    // ---- actions ------------------------------------------------------------------------------
    /**
     * Story 6949: Edit opens the story form OVER this page (Tony: "the story list page shows behind the modal, as if
     * it left my page ... It is jarring"). The form is Daily Work's own, drawn alone in a frame (?embed=1) that
     * covers this page; it tells us when it is saved, cancelled or deleted, and we close it and read the story again.
     */
    /**
     * Story 6958 (step 2 of SPIKE 6952): Read opens the whole story (title, details, checklist, notes, links) as ONE
     * document in the Reader, in a new tab as a file does, with Listen, highlights and the place you stopped kept.
     */
    function read() {
        if (!mId) return;
        var title = 'W-' + mId + ' ' + (mStory ? titleOf(mStory) : 'Story');
        window.open('/reader/reader.html?src=' + encodeURIComponent('/api/daily-work/entries/' + mId + '/reader') +
            '&type=md&md=full&title=' + encodeURIComponent(title), '_blank');
    }

    var mEditFrame = null;
    function edit() {
        if (mEditFrame) return;
        var wrap = document.createElement('div');
        wrap.className = 'st-edit-wrap';
        wrap.setAttribute('data-testid', 'story-edit-wrap');
        wrap.innerHTML = '<div class="st-edit-wait" data-testid="story-edit-wait">Opening the story...</div>';
        var f = document.createElement('iframe');
        f.className = 'st-edit-frame';
        f.title = 'Edit the story';
        f.setAttribute('data-testid', 'story-edit-frame');
        f.src = '/daily-work/daily-work.html?edit=' + mId + '&back=story&embed=1';
        wrap.appendChild(f);
        document.body.appendChild(wrap);
        mEditFrame = wrap;
    }
    window.addEventListener('message', async function (ev) {
        if (ev.origin !== window.location.origin || !ev.data || !ev.data.dwEmbed || !mEditFrame) return;
        var what = ev.data.dwEmbed;
        if (what === 'ready') {
            mEditFrame.classList.add('ready');
            var fr = mEditFrame.querySelector('iframe'); try { fr.focus(); } catch (e) { /* fine */ }
            return;
        }
        mEditFrame.remove();
        mEditFrame = null;
        if (what === 'deleted') { window.location.href = '/daily-work/daily-work.html'; return; }
        if (what === 'saved') { await load(null); if (window.DWItems) window.DWItems.reload(); }
    });

    function addNote() {
        window.DWSheet.open({
            badge: 'Note',
            title: 'Add a note to: W-' + mId + ' ' + titleOf(mStory),
            html: window.DWNotes.labelFieldHtml('stNoteLabel', '') +
                '<label class="dw-nm-label" for="stNoteDay">Day</label>' +
                '<input type="date" id="stNoteDay" class="dw-nm-date" data-testid="story-note-day" value="' + iso(new Date()) + '">' +
                '<label class="dw-nm-label" for="stNoteText">Note</label>' +
                '<textarea id="stNoteText" class="dw-nm-text" rows="8" data-testid="story-note-text" placeholder="What happened on this day"></textarea>',
            onOpen: function (sh) { sh.querySelector('#stNoteText').focus(); },
            onSave: async function (sh, warn) {
                var text = sh.querySelector('#stNoteText').value.trim(), day = sh.querySelector('#stNoteDay').value;
                var label = sh.querySelector('#stNoteLabel').value.trim();
                if (!text) text = label;   // Story 7066: a label alone is the note
                if (!text) { warn('Write the note, or give it a label.'); return false; }
                if (!day) { warn('A note needs its day.'); return false; }
                var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + mId + '/notes', { noteDate: day, text: text, label: label }, 'POST');
                if (!r || !r.ok) { warn(fail(r, 'The note was not saved.')); return false; }
                await load(null);
                if (window.DWItems) window.DWItems.reload();
                return true;
            }
        });
    }

    function resolve() {
        if (mStory.resolvedDate) {
            window.Picasso.yesNo('Reopen W-' + mId + '? It goes back on the Open list and To Do.', { title: 'Reopen' }).then(async function (ok) {
                if (!ok) return;
                var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + mId + '/resolved', { resolved: false }, 'PUT');
                if (!r || !r.ok) { window.Picasso.error(fail(r, 'The story was not reopened.')); return; }
                load(null);
            });
            return;
        }
        resolveAfterCheck();
    }

    async function resolveAfterCheck() {
        // Story 6949: ask first when items are open (Tony: "Validate and confirm ...")
        if (!(await window.DWSheet.confirmOpenItems(mId, 'W-' + mId + ' ' + titleOf(mStory)))) return;
        var open = mStory.itemOpenCount || 0;
        window.DWSheet.open({
            badge: 'Resolve',
            title: 'Resolve W-' + mId + ' ' + titleOf(mStory) + '?',
            html: (open ? '<div class="dw-nm-hint">' + open + (open === 1 ? ' action item is' : ' action items are') + ' still open. They stay as they are.</div>' : '') +   // Story 6981
                '<label class="dw-nm-label" for="stResLine">How it ended (optional)</label>' +
                '<input type="text" id="stResLine" class="dw-nm-input" maxlength="400" autocomplete="off" data-testid="story-resolve-line" placeholder="Shipped, handed to QA, not needed ...">',
            onOpen: function (sh) { sh.querySelector('#stResLine').focus(); },
            onSave: async function (sh, warn) {
                var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + mId + '/resolved',
                    { resolved: true, resolution: sh.querySelector('#stResLine').value.trim() || null }, 'PUT');
                if (!r || !r.ok) { warn(fail(r, 'The story was not resolved.')); return false; }
                await load(null);
                return true;
            }
        });
    }

    /**
     * Story 6954 (Tony: "From links tab, I would like an add button that just lets me add the link name and URL.
     * Currently I have to edit, then scroll data and then add the link." ... "the name field should focus first."
     * ... "It should not validate what the link starts with."): name and address, Save, done.
     */
    /**
     * Story 7090: the same sheet adds a link (no link given) or edits one (Add and Edit are one form). An edit sends
     * the link's old address, which is how the server knows which link it is.
     */
    function addLink(link) {
        var editing = !!(link && link.url);
        window.DWSheet.open({
            badge: 'Link',
            title: (editing ? 'Edit a link on W-' : 'Add a link to W-') + mId + ' ' + titleOf(mStory),
            html: '<label class="dw-nm-label" for="stLinkName">Name (optional)</label>' +
                '<input type="text" id="stLinkName" class="dw-nm-input" maxlength="200" autocomplete="off" data-testid="story-link-name" placeholder="What it is: Spec, Jira, the test plan ..."' +
                ' value="' + esc(editing ? link.name || '' : '') + '">' +
                '<label class="dw-nm-label" for="stLinkUrl">Address</label>' +
                '<input type="text" id="stLinkUrl" class="dw-nm-input" maxlength="1000" autocomplete="off" data-testid="story-link-url" placeholder="https://..., a share, any link"' +
                ' value="' + esc(editing ? link.url : '') + '">',
            extraHtml: editing ? '<button type="button" class="dw-btn danger" data-act="delete" data-testid="story-link-sheet-delete">Delete</button>' : '',
            onOpen: function (sh) { sh.querySelector('#stLinkName').focus(); },
            onExtra: async function (b) {
                if (b.getAttribute('data-act') !== 'delete') return;
                if (await deleteLink(link)) window.DWSheet.close();
            },
            onSave: async function (sh, warn) {
                var url = sh.querySelector('#stLinkUrl').value.trim();
                if (!url) { warn('Give the link its address.'); sh.querySelector('#stLinkUrl').focus(); return false; }
                var body = { url: url, name: sh.querySelector('#stLinkName').value.trim() || null };
                if (editing) body.oldUrl = link.url;
                var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + mId + '/links', body, editing ? 'PUT' : 'POST');
                if (!r || !r.ok) { warn(fail(r, editing ? 'The link was not changed.' : 'The link was not added.')); return false; }
                await load(null);
                return true;
            }
        });
    }

    /** Story 7090: take one link off the story, after asking (the prompt names the link). */
    async function deleteLink(link) {
        var ok = await window.Picasso.confirmDelete('Delete link: ' + (link.name ? link.name + ' (' + link.url + ')' : link.url) +
            '?\n\nIt comes off W-' + mId + '. This cannot be undone.');
        if (!ok) return false;
        var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + mId + '/links?url=' + encodeURIComponent(link.url), null, 'DELETE');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The link was not deleted.')); return false; }
        await load(null);
        return true;
    }

    async function toggleFlag() {
        var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + mId + '/follow-up', { followUp: !mStory.followUp }, 'PUT');
        if (!r || !r.ok) { window.Picasso.error(fail(r, 'The follow-up flag was not changed.')); return; }
        load(null);
    }

    async function print() {
        try {
            // Story 6949: Details prints the whole story; another tab prints only what it holds, under the story's name.
            var t = tab();
            $('dwReport').innerHTML = t === 'reviews' ? reviewsReportHtml()   // Story 7061
                : t === 'related' ? relatedReportHtml()                          // Leonardo Story 7099
                : await window.DWReports.storyTabHtml(mId, t);
            var part = t === 'details' ? '' : t === 'related' ? ' - Linked stories' : ' - ' + t.charAt(0).toUpperCase() + t.slice(1);
            window.Picasso.printThisPage({ selector: '#dwReport', title: 'W-' + mId + ' ' + titleOf(mStory) + part });
        } catch (e) { window.Picasso.error(e.message || 'The story could not be printed.'); }
    }

    // ---- Story 7061: the story's reviews -------------------------------------------------------------------------------
    // Tony (2026-12-10): "From Daily work we need to be able to tie a reviews entity to a story in daily work and click
    // into them and such. move back and forth." Each review row opens the review; the review's header links back here.
    var mReviews = [];
    function reviewRow(x) {
        var href = '/reviews/review.html?id=' + x.id;
        var meta = (x.kindName || '') + (x.authorName ? ', ' + x.authorName + '\'s work' : '') + ' | ' +
            x.roundCount + (x.roundCount === 1 ? ' round' : ' rounds') + ', ' + x.openFindings + ' open' +
            (x.lastRoundNumber ? ' | round ' + x.lastRoundNumber + ': ' + (window.RV.VERDICT[x.lastVerdict || ''] || '') : '');
        return '<div class="st-rv-row" data-rv="' + x.id + '" data-testid="story-review-row">' +
            '<a class="st-rv-num" href="' + href + '" data-testid="story-review-open">R-' + x.id + '</a>' +
            '<a class="st-rv-title" href="' + href + '">' + esc(x.title) + '</a>' +
            window.RV.statusChip(x.status) +
            '<span class="st-rv-meta">' + esc(meta) + '</span>' +
            '<span class="dw-spacer"></span>' +
            '<button type="button" class="dw-btn rv-small" data-rv-unlink="' + x.id + '" data-testid="story-review-unlink" title="Untie this review from the story">Unlink</button>' +
            '</div>';
    }
    async function loadReviews() {
        if (!mId || !window.RV) return;
        var r = await window.RV.api('GET', '/api/reviews/story/' + mId);
        mReviews = r.ok && Array.isArray(r.data) ? r.data : [];
        var n = mReviews.length;
        document.querySelector('[data-tab="reviews"]').textContent = 'Reviews' + (n ? ' (' + n + ')' : '');
        $('stReviewCount').textContent = n ? ' (' + n + ')' : '';
        $('stReviews').innerHTML = !r.ok ? '<div class="dw-empty">' + esc(r.error) + '</div>' :
            (n ? mReviews.map(reviewRow).join('') :
                '<div class="dw-empty" data-testid="story-reviews-empty">No reviews count toward this story yet. + New review starts one here; Link a review ties one you already have.</div>');
    }
    function newReview() {
        window.RV.editReview(null, function () { return loadReviews(); },
            { dailyWorkEntryId: mId, storyTitle: mStory ? titleOf(mStory) : '' });
    }
    async function linkReview() {
        var r = await window.RV.api('GET', '/api/reviews?status=all&top=500');
        var mine = {};
        mReviews.forEach(function (x) { mine[x.id] = true; });
        var list = (r.ok && Array.isArray(r.data) ? r.data : []).filter(function (x) { return !mine[x.id]; });
        if (!list.length) { await window.Picasso.message('Every review is already on this story, or there are none yet. + New review starts one.'); return; }
        window.DWSheet.open({
            badge: false, heading: true, title: 'Link a review to W-' + mId,
            saveLabel: 'Link',
            html: '<label class="dw-nm-label" for="stRvPick">Review</label>' +
                  '<select id="stRvPick" data-testid="story-review-pick" data-ps-placeholder="Pick a review">' +
                  '<option value=""></option>' + list.map(function (x) {
                      return '<option value="' + x.id + '">' + esc('R-' + x.id + ' ' + x.title + (x.dailyWorkEntryId ? ' (now on W-' + x.dailyWorkEntryId + ')' : '')) + '</option>';
                  }).join('') + '</select>' +
                  '<div class="rv-hint">A review counts toward one story. One already on another story moves here.</div>',
            onSave: async function (sh, warn) {
                var id = +sh.querySelector('#stRvPick').value;
                if (!id) { warn('Pick the review to link.'); return false; }
                var x = list.filter(function (y) { return y.id === id; })[0];
                if (x.dailyWorkEntryId && !(await window.Picasso.yesNo('R-' + x.id + ' ' + x.title + ' counts toward W-' + x.dailyWorkEntryId +
                        ' now.\n\nMove it to W-' + mId + '?', { title: 'Move the review?' }))) return false;
                var res = await window.RV.setStory(x, mId);
                if (!res.ok) { warn(res.error); return false; }
                await loadReviews();
                return true;
            }
        });
    }
    async function unlinkReview(id) {
        var x = mReviews.filter(function (y) { return y.id === id; })[0];
        if (!x) return;
        if (!(await window.Picasso.yesNo('The review stays, with its rounds and findings. It just no longer counts toward this story, ' +
                'and new rounds leave no note here.', { title: 'Unlink Review: R-' + x.id + ' ' + x.title + ' from W-' + mId + '?' }))) return;
        var res = await window.RV.setStory(x, null);
        if (!res.ok) { await window.Picasso.error(res.error); return; }
        await loadReviews();
    }
    function reviewsReportHtml() {
        var head = '<h2>W-' + mId + ' ' + esc(mStory ? titleOf(mStory) : '') + ': Reviews</h2><p>' + mReviews.length + (mReviews.length === 1 ? ' review' : ' reviews') + '.</p>';
        if (!mReviews.length) return head;
        return head + '<table><thead><tr><th>Review</th><th>Title</th><th>Status</th><th>Kind</th><th>Whose work</th><th>Rounds</th><th>Open findings</th><th>Last round</th></tr></thead><tbody>' +
            mReviews.map(function (x) {
                return '<tr><td>R-' + x.id + '</td><td>' + esc(x.title) + '</td><td>' + esc(window.RV.RSTAT[x.status] || x.status) + '</td><td>' + esc(x.kindName || '') +
                    '</td><td>' + esc(x.authorName || '') + '</td><td>' + x.roundCount + '</td><td>' + x.openFindings + '</td><td>' +
                    (x.lastRoundNumber ? x.lastRoundNumber + ', ' + esc(window.RV.day(x.lastRoundDate)) + ', ' + esc(window.RV.VERDICT[x.lastVerdict || ''] || '') : '') + '</td></tr>';
            }).join('') + '</tbody></table>';
    }

    // ---- Leonardo Story 7099: stories linked to this one ---------------------------------------------------------------
    // Tony (2026-12-15): "Daily Work in Echo needs a way to link one or more stories to other daily work stories." A link
    // goes both ways (one row per pair), so it shows on both stories. Each row opens the other story; Unlink takes the
    // link off both and leaves the stories alone.
    var mRelated = [];
    function relTitle(x) { return String(x.title || '').trim() || String(x.workDonePreview || '').split(/\r?\n/)[0].trim() || '(no title)'; }
    function relatedRow(x) {
        var href = '/daily-work/story.html?id=' + x.id, closed = !!x.resolvedDate;
        var meta = (closed ? 'Resolved ' + shortDay(x.resolvedDate) : 'Open') +
            (x.itemCount ? ' | ' + (x.itemCount - x.itemOpenCount) + ' of ' + x.itemCount + ' items done' : '') +
            (x.workDate ? ' | started ' + shortDay(x.workDate) : '');
        return '<div class="st-rel-row' + (closed ? ' closed' : '') + '" data-rel="' + x.relationId + '" data-testid="story-related-row">' +
            (closed ? '<span class="st-rel-tick" title="Resolved">&#10003;</span>' : '') +
            '<a class="st-rel-num" href="' + href + '" data-testid="story-related-open">W-' + x.id + '</a>' +
            '<a class="st-rel-title" href="' + href + '">' + esc(relTitle(x)) + '</a>' +
            '<span class="st-rel-meta">' + esc(meta) + '</span>' +
            '<span class="dw-spacer"></span>' +
            '<button type="button" class="dw-btn" data-rel-unlink="' + x.relationId + '" data-testid="story-related-unlink" title="Take the link off both stories">Unlink</button>' +
            '</div>';
    }
    async function loadRelated() {
        if (!mId) return;
        var r = await window.LWAuth.apiGet('/api/daily-work/entries/' + mId + '/related');
        mRelated = r && r.ok && Array.isArray(r.data) ? r.data : [];
        var n = mRelated.length;
        document.querySelector('[data-tab="related"]').textContent = 'Linked stories' + (n ? ' (' + n + ')' : '');
        $('stRelatedCount').textContent = n ? '(' + n + ')' : '';
        $('stRelated').innerHTML = !(r && r.ok) ? '<div class="dw-empty">' + esc(fail(r, 'The linked stories could not be read.')) + '</div>' :
            (n ? mRelated.map(relatedRow).join('') :
                '<div class="dw-empty" data-testid="story-related-empty">No stories are linked to this one yet. + Link stories links one or more.</div>');
    }

    /** + Link stories: search (a word, or a number like W-142), tick one or more, Link. Ticks are kept across searches. */
    function linkStories() {
        var picked = {};   // story id -> "W-N title"
        var linked = {};
        mRelated.forEach(function (x) { linked[x.id] = true; });
        var seq = 0, timer = null;
        function pickedLine(sh) {
            var ids = Object.keys(picked);
            sh.querySelector('#stRelPicked').textContent = ids.length
                ? ids.length + ' picked: ' + ids.map(function (k) { return picked[k]; }).join(', ')
                : 'Nothing picked yet.';
        }
        async function search(sh) {
            var q = sh.querySelector('#stRelQ').value.trim();
            var my = ++seq;
            var list = sh.querySelector('#stRelList');
            var r = await window.LWAuth.apiGet('/api/daily-work/entries?top=40&status=' + (q ? 'all' : 'open') + (q ? '&q=' + encodeURIComponent(q) : ''));
            if (my !== seq) return;   // a newer search is on its way
            var rows = (r && r.ok && Array.isArray(r.data) ? r.data : []).filter(function (e) { return e.id !== mId; });
            list.innerHTML = !(r && r.ok) ? '<div class="dw-empty">' + esc(fail(r, 'The stories could not be searched.')) + '</div>' :
                (rows.length ? rows.map(function (e) {
                    var already = !!linked[e.id];
                    var meta = (e.resolvedDate ? 'Resolved ' + shortDay(e.resolvedDate) : 'Open') + (e.workDate ? ' | started ' + shortDay(e.workDate) : '') +
                        (already ? ' | already linked' : '');
                    return '<label class="st-rel-opt' + (already ? ' linked' : '') + '" data-testid="story-related-option">' +
                        '<input type="checkbox" data-rel-pick="' + e.id + '" data-rel-label="' + esc('W-' + e.id + ' ' + titleOf(e)) + '"' +
                        (already ? ' checked disabled' : (picked[e.id] ? ' checked' : '')) + '>' +
                        '<span class="st-rel-opt-text"><b>W-' + e.id + '</b> ' + esc(titleOf(e)) + '<span class="st-rel-opt-meta">' + esc(meta) + '</span></span></label>';
                }).join('') : '<div class="dw-empty" data-testid="story-related-none">' + (q ? 'No story matches that.' : 'No other open stories. Search to find a resolved one.') + '</div>');
            settleIfNothingPicked();
        }
        // A search alone is not work to lose: Cancel asks first only while a story is ticked.
        function settleIfNothingPicked() { if (!Object.keys(picked).length) window.DWSheet.settle(); }
        window.DWSheet.open({
            badge: 'Link',
            title: 'Link stories to W-' + mId + ' ' + titleOf(mStory),
            saveLabel: 'Link',
            html: '<label class="dw-nm-label" for="stRelQ">Find stories (a word, or a number like W-142)</label>' +
                '<input type="search" id="stRelQ" class="dw-nm-input st-rel-search" maxlength="200" autocomplete="off" data-testid="story-related-search" placeholder="Open stories show until you search">' +
                '<div class="st-rel-picked" id="stRelPicked" data-testid="story-related-picked"></div>' +
                '<div class="st-rel-list" id="stRelList" data-testid="story-related-list"><div class="dw-empty">Reading the stories...</div></div>' +
                '<div class="dw-nm-hint">A link goes both ways: W-' + mId + ' shows on each story you link, and each shows here.</div>',
            onOpen: function (sh) {
                var box = sh.querySelector('#stRelQ');
                pickedLine(sh);
                // oninput / onchange, not addEventListener: the sheet is one element reused by every Daily Work form
                box.oninput = function () { clearTimeout(timer); timer = setTimeout(function () { search(sh); }, 250); };
                sh.querySelector('#stRelList').onchange = function (ev) {
                    var c = ev.target.closest('[data-rel-pick]'); if (!c) return;
                    var id = c.getAttribute('data-rel-pick');
                    if (c.checked) picked[id] = c.getAttribute('data-rel-label'); else delete picked[id];
                    pickedLine(sh);
                    settleIfNothingPicked();
                };
                box.focus();
                search(sh);
            },
            onSave: async function (sh, warn) {
                var ids = Object.keys(picked).map(Number);
                if (!ids.length) { warn('Tick one or more stories to link.'); return false; }
                var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + mId + '/related', { storyIds: ids }, 'POST');
                if (!r || !r.ok) { warn(fail(r, 'The stories were not linked.')); return false; }
                await loadRelated();
                setTab('related');
                return true;
            }
        });
    }

    async function unlinkStory(relationId) {
        var x = mRelated.filter(function (y) { return y.relationId === relationId; })[0];
        if (!x) return;
        if (!(await window.Picasso.yesNo('Both stories stay as they are. The link comes off both of them.',
                { title: 'Unlink Story: W-' + x.id + ' ' + relTitle(x) + ' from W-' + mId + '?' }))) return;
        var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + mId + '/related/' + relationId, null, 'DELETE');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The stories were not unlinked.')); return; }
        await loadRelated();
    }

    function relatedReportHtml() {
        var head = '<h2>W-' + mId + ' ' + esc(mStory ? titleOf(mStory) : '') + ': Linked stories</h2><p>' + mRelated.length +
            (mRelated.length === 1 ? ' linked story' : ' linked stories') + '.</p>';
        if (!mRelated.length) return head;
        return head + '<table><thead><tr><th>Story</th><th>Title</th><th>Status</th><th>Items done</th><th>Started</th></tr></thead><tbody>' +
            mRelated.map(function (x) {
                return '<tr><td>W-' + x.id + '</td><td>' + esc(relTitle(x)) + '</td><td>' + (x.resolvedDate ? 'Resolved ' + esc(shortDay(x.resolvedDate)) : 'Open') +
                    '</td><td>' + (x.itemCount ? (x.itemCount - x.itemOpenCount) + ' of ' + x.itemCount : '') + '</td><td>' + esc(x.workDate ? shortDay(x.workDate) : '') + '</td></tr>';
            }).join('') + '</tbody></table>';
    }

    window.DWChecklist.setHost({
        reload: function (entryId, anchorSel) { return load(anchorSel); },
        repaint: function () { var s = $('dwBody').scrollTop; draw(); $('dwBody').scrollTop = s; },
        esc: esc,
        shortDay: shortDay,
        today: function () { return iso(new Date()); },
        fail: fail,
        notesOf: function () { return (mStory && mStory.noteItems) || []; },
        entryTitle: function () { return mStory ? 'W-' + mStory.id + ' ' + titleOf(mStory) : 'W-' + mId; }
    });

    (async function () {
        var t = await window.LWAuth.ensureAuth();
        if (!t) return;
        if (window.PicassoViewState && window.PicassoViewState.sync) { try { await window.PicassoViewState.sync('echo.'); } catch (e) { /* the cache will do */ } }
        Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
            b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
        });
        // Story 6949: the Files tab (Solutions' Files tab, on Daily Work's own tables)
        if (window.DWFiles && mId) {
            // Story 7002: after a change on the Files tab the notes' file chips are read again; showNote goes to a note
            window.DWFilesHost = { reload: function () { countFiles(); return loadNoteFiles().then(function () { if (mStory) { var t0 = $('dwBody').scrollTop; draw(); $('dwBody').scrollTop = t0; } }); },
                                   showNote: showNote };
            window.DWFiles.init();
        }
        var saved = vsGet(KEY_TAB);
        setTab(saved === 'notes' || saved === 'links' || saved === 'checklist' || saved === 'files' || saved === 'reviews' || saved === 'related' ? saved : 'details');   // Story 6949: Details first; 7061: Reviews; 7099: Linked stories
        // Story 7061: the story's reviews
        loadReviews();
        // Leonardo Story 7099: the stories linked to this one
        loadRelated();
        $('btnStLinkStories').addEventListener('click', linkStories);
        $('stRelated').addEventListener('click', function (e) {
            var u = e.target.closest('[data-rel-unlink]');
            if (u) unlinkStory(+u.getAttribute('data-rel-unlink'));
        });
        $('btnStNewReview').addEventListener('click', newReview);
        // Story 7064: Ctrl+V with a picture on the clipboard, anywhere on the page but a box being typed in, saves it to
        // the story's Files (Tony: screenshots go to the story's Files).
        document.addEventListener('paste', function (e) {
            var t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''));
            if (typing || !window.DWFiles || !window.DWFiles.pasteEvent || !mId) return;
            if (window.DWSheet && window.DWSheet.isOpen && window.DWSheet.isOpen()) return;
            var has = e.clipboardData && Array.prototype.some.call(e.clipboardData.items || [], function (it) { return it.kind === 'file' && /^image\//.test(it.type); });
            if (!has) return;
            setTab('files');
            window.DWFiles.pasteEvent(e);
        });
        $('btnStLinkReview').addEventListener('click', linkReview);
        $('stReviews').addEventListener('click', function (e) {
            var u = e.target.closest('[data-rv-unlink]');
            if (u) unlinkReview(+u.getAttribute('data-rv-unlink'));
        });
        $('btnStRead').addEventListener('click', read);   // Story 6958
        $('btnStEdit').addEventListener('click', edit);
        $('btnStEdit2').addEventListener('click', edit);
        // Story 7090: the page-level Edit links button is gone (Tony: "I don't need that page level edit links button");
        // each link row has its own Edit and Delete.
        $('btnStAddLink').addEventListener('click', function () { addLink(null); });   // Story 6954
        $('stLinks').addEventListener('click', function (e) {
            var ed = e.target.closest('[data-link-edit]'), del = e.target.closest('[data-link-delete]');
            if (ed) { var l = mLinks[+ed.getAttribute('data-link-edit')]; if (l) addLink(l); }
            else if (del) { var d = mLinks[+del.getAttribute('data-link-delete')]; if (d) deleteLink(d); }
        });
        $('btnStNote').addEventListener('click', addNote);
        window.DWNotes.wireFolds($('stNotes'));   // Story 6949: a tap on a note's label rolls it down
        // Story 7127: the Fold All icon for the notes; it repaints itself when a note is tapped open or shut
        window.PicassoFoldAll.attach($('btnStNotesAll'), {
            scope: $('stNotes'), what: 'note',
            anyOpen: function () { return !$('stNotes').querySelector('.dwn.has-more:not(.open)') && !!$('stNotes').querySelector('.dwn.has-more'); },
            fold: function () { window.DWNotes.setAll($('stNotes'), false); },
            open: function () { window.DWNotes.setAll($('stNotes'), true); }
        });
        $('stNotes').addEventListener('click', function (ev) {   // Story 7002: a note's paperclip and its file chips
            var fb = ev.target.closest('[data-note-files]');
            if (fb) { ev.stopPropagation(); openNoteFiles(+fb.getAttribute('data-note-files')); return; }
            var ch = ev.target.closest('[data-nf-open]');
            if (ch) { ev.stopPropagation(); openStoryFile(+ch.getAttribute('data-nf-open')); }
        });
        $('stNotes').addEventListener('click', function (ev) {   // Story 6949: a note's Edit / Delete
            var b = ev.target.closest('[data-note-edit], [data-note-delete]'); if (!b) return;
            var id = +(b.getAttribute('data-note-edit') || b.getAttribute('data-note-delete'));
            var n = (mStory.noteItems || []).filter(function (x) { return x.id === id; })[0]; if (!n) return;
            var after = async function () { await load(null); if (window.DWItems) window.DWItems.reload(); };
            if (b.hasAttribute('data-note-delete')) window.DWNotes.remove(n, { onDone: after });
            else window.DWNotes.edit(n, { storyLabel: 'W-' + mId + ' ' + titleOf(mStory), onDone: after });
        });
        $('btnStResolve').addEventListener('click', resolve);
        window.DWStatus.onSaved = function () { return load(null); };   // Leonardo Story 7101
        $('btnStFlag').addEventListener('click', toggleFlag);
        $('btnPrint').addEventListener('click', function (e) { e.preventDefault(); print(); });
        if (!mId) { $('stTitle').textContent = 'No story named'; return; }
        await load(null);
    })();
})();
