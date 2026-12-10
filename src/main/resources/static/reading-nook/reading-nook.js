/* Story 7043 / 7047 (Echo, Story 5653): Echo's Reading Nook.
 *
 * Tony (2026-12-09): "put the reading nook as an Echo Feature ... three nooks, Inbox, Notifications and Archive",
 * then "I need the ability to add nooks, as Leonardo has", "create a trash nook ... I will manually clear it
 * periodically", "add the drag and drop features for files to other nooks that Leonardo has", and "give it all of
 * the functionality that Leonardo has where it makes sense ... print, for example, does ... the standard echo one."
 *
 * One tab per nook (Inbox, Notifications, Archive, the nooks you add such as the Rex Inbox, Trash), each with its
 * count. A file in Notifications is unread until it moves out. Drag a file onto a tab to move it there (mouse:
 * HTML5 drag; phone: hold, then drag); drop files from Windows onto the page to add them. Select chooses several:
 * Move, Download zip, Delete. Each file: View (sepia page; Edit, Print, Reader, Download, Done), Move, Copy,
 * Rename, Delete (to Trash; Restore in Trash). Search looks through every nook. Print uses Echo's own Print
 * dialog. Delete moves to Trash; Empty Trash sends the Trash to the Windows Recycle Bin after asking twice.
 *
 * Story 7052 (2026-12-10). Tony: "a way to 'resolve' something in the inbox, and a toggle to show open only that
 * flips to show all when clicked and shows all and is remembered. In echo, messages once read and handled, need to
 * be resolved." Resolve (on the row and in the View sheet) keeps the file in its nook but out of the open list and
 * the counts; Reopen brings it back. The Open only / All button is remembered (view state echo.nook.openOnly).
 * Leonardo's e-mail and Leonardo Files have no place in Echo and are left out.
 */
(function () {
    'use strict';
    var SL = window.SolutionsCommon, $ = SL.$, esc = SL.esc;
    var VS = window.PicassoViewState;
    var K_VIEW = 'echo.nook.view';
    var K_OPEN = 'echo.nook.openOnly';   // Story 7052: '1' = open only (the default), '0' = all
    var mOpenOnly = true;
    var mNooks = [];          // [{key, label, description, builtIn, id, count}]
    var mView = 'inbox';
    var mFiles = [];          // the nook's files, or the search hits ({...file, view})
    var mQuery = '';
    var mSelecting = false;
    var mPicked = {};         // name -> true (this nook)
    var mOpen = null;         // the file in the View sheet
    var mResolvedHidden = 0;  // Story 7052: resolved files the Open only view is hiding
    var mAsk = null;          // what the small sheet's Save does

    function vsGet(k) { try { return VS && VS.get ? VS.get(k) : null; } catch (e) { return null; } }
    function vsSet(k, v) { try { if (VS && VS.set) VS.set(k, v); } catch (e) { /* not remembered */ } }
    function size(n) { n = +n || 0; return n < 1024 ? n + ' B' : (n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB'); }
    function when(s) { return s ? SL.dateTime(s) : ''; }
    function qs(view, name) { return 'view=' + encodeURIComponent(view) + '&name=' + encodeURIComponent(name); }
    function nookOf(key) { for (var i = 0; i < mNooks.length; i++) if (mNooks[i].key === key) return mNooks[i]; return null; }
    function label(key) { var n = nookOf(key); return n ? n.label : key; }
    function searching() { return !!mQuery; }
    function fileView(f) { return f.view || mView; }
    function warn(id, text) { $(id).textContent = text || ''; $(id).classList.toggle('show', !!text); }

    // ---- nooks and tabs ------------------------------------------------------------------------

    async function loadNooks() {
        var r = await SL.get('/api/reading-nook/nooks');
        if (r && r.ok && Array.isArray(r.data)) mNooks = r.data;
        if (!nookOf(mView)) mView = 'inbox';
        paintTabs();
    }

    function paintTabs() {
        $('rnkTabs').innerHTML = mNooks.map(function (n) {
            var on = !searching() && n.key === mView;
            return '<button type="button" role="tab" class="' + (on ? 'active' : '') + '" aria-selected="' + on + '" data-view="' + esc(n.key) +
                '" data-testid="rnk-tab-' + esc(n.key) + '">' + esc(n.label) +
                ' <span class="rnk-count' + (n.key === 'notifications' && n.count ? ' hot' : '') + '">' + (n.count ? n.count : '') + '</span></button>';
        }).join('');
        var n = nookOf(mView) || {};
        $('btnAllRead').hidden = searching() || mView !== 'notifications';
        $('btnEmptyTrash').hidden = searching() || mView !== 'trash';
        $('btnEditNook').hidden = searching() || n.builtIn !== false;
        $('btnRemoveNook').hidden = searching() || n.builtIn !== false;
        $('btnNote').hidden = $('btnAdd').hidden = searching() || mView === 'trash';
        $('btnFolder').hidden = searching();
        paintOpenOnly();
        $('rnkHint').textContent = searching() ? 'Results from every nook.' :
            (n.description || ({ inbox: 'Notes and files you put here to read. Drag a file onto another tab to move it.',
                notifications: 'Unread until you read one and tap Done, which moves it to Archive.',
                archive: 'What you have read and kept.',
                trash: 'Deleted files wait here until you Empty Trash, which sends them to the Windows Recycle Bin.' })[mView] || '');
        $('viewDone').textContent = mView === 'archive' ? 'Back to Inbox' : (mView === 'trash' ? 'Restore to Inbox' : 'Done, to Archive');
    }

    // Story 7052: the Open only / All toggle. The label says what is shown now; a tap flips it and remembers.
    function paintOpenOnly() {
        var b = $('btnOpenOnly');
        b.hidden = searching() || mView === 'trash';
        b.textContent = mOpenOnly ? 'Open only' : 'Showing all';
        b.setAttribute('aria-pressed', mOpenOnly ? 'true' : 'false');
        b.classList.toggle('on', mOpenOnly);
        b.title = mOpenOnly ? 'Showing open files only. Tap to show resolved ones too.' : 'Showing every file, resolved too. Tap to show open ones only.';
    }

    function toggleOpenOnly() {
        mOpenOnly = !mOpenOnly;
        vsSet(K_OPEN, mOpenOnly ? '1' : '0');
        paintOpenOnly();
        return load();
    }

    async function setResolved(f, yes) {
        var t = f.title || f.name;
        var ok = yes
            ? await Picasso.yesNo('Resolve "' + t + '"?\n\nIt stays in ' + label(fileView(f)) + ' but leaves the open list and the count. Showing all brings it back into view.', { title: 'Resolve' })
            : await Picasso.yesNo('Reopen "' + t + '"?\n\nIt goes back on the open list.', { title: 'Reopen' });
        if (!ok) return false;
        var r = await SL.post('/api/reading-nook/resolve', { view: fileView(f), name: f.name, resolved: yes });
        if (!r || !r.ok) { await Picasso.error(SL.failText(r, yes ? 'That could not be resolved.' : 'That could not be reopened.')); return false; }
        SL.status((yes ? 'Resolved "' : 'Reopened "') + t + '".');
        return true;
    }

    function setView(v) {
        mView = nookOf(v) ? v : 'inbox';
        mQuery = ''; $('rnkSearch').value = '';
        mPicked = {};
        vsSet(K_VIEW, mView);
        paintTabs();
        return load();
    }

    // ---- the list ------------------------------------------------------------------------------

    async function load() {
        var view = mView, q = mQuery;
        var r = q ? await SL.get('/api/reading-nook/search?q=' + encodeURIComponent(q))
                  : await SL.get('/api/reading-nook?view=' + encodeURIComponent(view));
        if (view !== mView || q !== mQuery) return;
        if (!r || !r.ok || !r.data) {
            $('rnkList').innerHTML = '<div class="rnk-empty">' + esc(SL.failText(r, 'The nook could not be read.')) + '</div>';
            return;
        }
        mFiles = q ? r.data.map(function (h) { var f = h.file; f.snippet = h.snippet; return f; }) : (r.data.files || []);
        mResolvedHidden = 0;
        if (!q && mOpenOnly) {      // Story 7052: a search always looks through everything
            mResolvedHidden = mFiles.filter(function (f) { return f.resolved; }).length;
            mFiles = mFiles.filter(function (f) { return !f.resolved; });
        }
        Object.keys(mPicked).forEach(function (k) { if (!mFiles.some(function (f) { return f.name === k; })) delete mPicked[k]; });
        draw();
        refreshCounts();
    }

    async function refreshCounts() {
        var r = await SL.get('/api/reading-nook/counts');
        if (!r || !r.ok || !r.data) return;
        mNooks.forEach(function (n) { if (r.data[n.key] != null) n.count = r.data[n.key]; });
        paintTabs();
    }

    function rowActs(f, i) {
        var v = fileView(f);
        if (v === 'trash') return '<button type="button" class="sl-btn small" data-act="restore" data-i="' + i + '" data-testid="rnk-restore">Restore</button>' +
            '<button type="button" class="sl-btn small" data-act="move" data-i="' + i + '" data-testid="rnk-move">Move</button>';
        var res = f.resolved
            ? '<button type="button" class="sl-btn small" data-act="reopen" data-i="' + i + '" data-testid="rnk-reopen" title="Put it back on the open list">Reopen</button>'
            : '<button type="button" class="sl-btn small rnk-resolve" data-act="resolve" data-i="' + i + '" data-testid="rnk-resolve" title="Read and handled: it stays in this nook but leaves the open list">Resolve</button>';
        return res + '<button type="button" class="sl-btn small" data-act="open" data-i="' + i + '" data-testid="rnk-view">View</button>' +
            '<button type="button" class="sl-btn small" data-act="move" data-i="' + i + '" data-testid="rnk-move">Move</button>' +
            '<button type="button" class="sl-btn small" data-act="copy" data-i="' + i + '" data-testid="rnk-copy">Copy</button>' +
            '<button type="button" class="sl-btn small" data-act="rename" data-i="' + i + '" data-testid="rnk-rename">Rename</button>' +
            '<button type="button" class="sl-btn small" data-act="delete" data-i="' + i + '" data-testid="rnk-delete">Delete</button>';
    }

    function draw() {
        $('rnkBulk').hidden = !mSelecting || searching();
        $('btnSelect').textContent = mSelecting ? 'Done choosing' : 'Select';
        if (!mFiles.length) {
            $('rnkList').innerHTML = '<div class="rnk-empty" data-testid="rnk-empty">' + (searching() ? 'Nothing in any nook matches "' + esc(mQuery) + '".' :
                (mResolvedHidden ? 'Nothing open in ' + esc(label(mView)) + '. ' + mResolvedHidden + ' resolved: tap Open only to show all.' : 'Nothing in ' + esc(label(mView)) + '.')) + '</div>';
            SL.status('Echo | Reading Nook | ' + (searching() ? 'search' : label(mView)) + ' | empty');
            paintBulk();
            return;
        }
        $('rnkList').innerHTML = mFiles.map(function (f, i) {
            var v = fileView(f);
            var pick = mSelecting && !searching() ? '<input type="checkbox" class="rnk-pick" data-pick="' + i + '"' + (mPicked[f.name] ? ' checked' : '') + ' aria-label="Choose ' + esc(f.title || f.name) + '" data-testid="rnk-pick">' : '';
            return '<div class="rnk-row' + (v === 'notifications' && !f.resolved ? ' unread' : '') + (f.resolved ? ' resolved' : '') + '" draggable="' + (searching() ? 'false' : 'true') + '" data-i="' + i + '" data-testid="rnk-row">' +
                pick +
                '<div class="rnk-main">' +
                    (f.resolved ? '<span class="rnk-done" title="Resolved" data-testid="rnk-resolved-mark">&#10003; Resolved</span>' : '') +
                    '<button type="button" class="rnk-title" data-act="open" data-i="' + i + '" data-testid="rnk-row-title">' + esc(f.title || f.name) + '</button>' +
                    '<div class="rnk-meta">' + (searching() ? '<span class="rnk-in">' + esc(label(v)) + '</span> &middot; ' : '') +
                        esc(when(f.modified)) + ' &middot; ' + esc(size(f.sizeBytes)) + (f.text ? '' : ' &middot; ' + esc(f.name)) + '</div>' +
                    (f.snippet ? '<div class="rnk-snip">' + esc(f.snippet) + '</div>' : '') +
                '</div>' +
                '<div class="rnk-acts">' + rowActs(f, i) + '</div></div>';
        }).join('');
        SL.status('Echo | Reading Nook | ' + (searching() ? 'search' : label(mView)) + ' | ' + mFiles.length + (mFiles.length === 1 ? ' file' : ' files') +
            (mResolvedHidden ? ' open, ' + mResolvedHidden + ' resolved hidden' : ''));
        paintBulk();
    }

    // ---- view ----------------------------------------------------------------------------------

    async function openFile(f) {
        if (!f.text) { download(f); return; }
        var v = fileView(f);
        var r = await SL.get('/api/reading-nook/file?' + qs(v, f.name));
        if (!r || !r.ok || !r.data) { await Picasso.error(SL.failText(r, 'That file could not be opened.')); return load(); }
        mOpen = { file: f, view: v, text: r.data.text || '' };
        $('viewTitle').textContent = f.title || f.name;
        $('viewMeta').textContent = label(v) + ' | ' + when(f.modified) + ' | ' + size(f.sizeBytes);
        drawBody($('viewBody'), f, mOpen.text);
        $('viewDone').hidden = searching() && v !== mView;
        $('viewDone').textContent = v === 'archive' ? 'Back to Inbox' : (v === 'trash' ? 'Restore to Inbox' : 'Done, to Archive');
        $('viewEdit').hidden = v === 'trash';
        $('viewResolve').hidden = v === 'trash';
        $('viewResolve').textContent = f.resolved ? 'Reopen' : 'Resolve';
        $('viewScroll').scrollTop = 0;
        SL.open('viewOverlay');
    }

    function drawBody(el, f, text) {
        if (/\.md$/i.test(f.name)) SL.renderMarkdown(el, text.replace(/^# [^\n]*\n/, ''));   // the sheet shows the title
        else el.innerHTML = '<pre class="rnk-pre">' + esc(text) + '</pre>';
    }

    function closeView() { SL.close('viewOverlay'); mOpen = null; }

    function readerUrl(f, v) {
        return '/reader/reader.html?src=' + encodeURIComponent('/api/reading-nook/download?' + qs(v, f.name)) +
            '&type=' + (/\.md$/i.test(f.name) ? 'md&md=full' : 'txt') + '&title=' + encodeURIComponent(f.title || f.name) +
            '&key=' + encodeURIComponent('nook:' + v + ':' + f.name);
    }

    function saveBlob(blob, name) {
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }

    async function download(f) {
        var r = await window.LWAuth.apiGetForBlob('/api/reading-nook/download?' + qs(fileView(f), f.name));
        if (!r || !r.ok || !r.blob) { await Picasso.error('That file could not be downloaded.'); return; }
        saveBlob(r.blob, f.name);
    }

    // ---- print, through Echo's own Print dialog --------------------------------------------------

    function printList() {
        var rows = mFiles.map(function (f) {
            return '<tr>' + (searching() ? '<td>' + esc(label(fileView(f))) + '</td>' : '') + '<td>' + esc(f.title || f.name) + '</td><td>' +
                esc(when(f.modified)) + '</td><td>' + (f.resolved ? 'Resolved' : 'Open') + '</td><td>' + esc(size(f.sizeBytes)) + '</td></tr>';
        }).join('');
        var head = searching() ? 'Reading Nook: search for "' + esc(mQuery) + '"' : 'Reading Nook: ' + esc(label(mView));
        $('rnkReport').innerHTML = '<h1>' + head + '</h1><p>' + mFiles.length + (mFiles.length === 1 ? ' file' : ' files') +
            (searching() ? '' : (mOpenOnly ? ', open only' + (mResolvedHidden ? ' (' + mResolvedHidden + ' resolved not shown)' : '') : ', open and resolved')) + '</p>' +
            '<table><thead><tr>' + (searching() ? '<th>Nook</th>' : '') + '<th>Title</th><th>When</th><th>Status</th><th>Size</th></tr></thead><tbody>' + rows + '</tbody></table>';
        window.Picasso.printThisPage({ selector: '#rnkReport', title: searching() ? 'Reading Nook - search' : 'Reading Nook - ' + label(mView) });
    }

    function printFile() {
        if (!mOpen) return;
        var f = mOpen.file;
        $('rnkReport').innerHTML = '<h1>' + esc(f.title || f.name) + '</h1><p>' + esc(label(mOpen.view)) + ' | ' + esc(when(f.modified)) + '</p><div class="sl-md" id="rnkReportBody"></div>';
        drawBody($('rnkReportBody'), f, mOpen.text);
        window.Picasso.printThisPage({ selector: '#rnkReport', title: f.title || f.name });
    }

    // ---- changes -------------------------------------------------------------------------------

    async function moveTo(f, to, quiet) {
        var r = await SL.post('/api/reading-nook/move', { view: fileView(f), name: f.name, to: to });
        if (!r || !r.ok) { await Picasso.error(SL.failText(r, 'That file could not be moved.')); return false; }
        if (!quiet) SL.status('Moved "' + (f.title || f.name) + '" to ' + label(to) + '.');
        return true;
    }

    async function remove(f) {
        var ok = await Picasso.confirmDelete('Delete "' + (f.title || f.name) + '" from ' + label(fileView(f)) + '?\n\nIt goes to the Trash nook, where Restore brings it back.');
        if (!ok) return;
        var r = await SL.del('/api/reading-nook/file?' + qs(fileView(f), f.name));
        if (!r || !r.ok) { await Picasso.error(SL.failText(r, 'That file could not be deleted.')); return; }
        await load();
    }

    async function emptyTrash() {
        var n = (nookOf('trash') || {}).count || mFiles.length;
        if (!n) { await Picasso.message('The Trash is already empty.'); return; }
        if (!(await Picasso.confirmDelete('Empty the Trash?\n\n' + n + (n === 1 ? ' file goes' : ' files go') + ' to the Windows Recycle Bin.', { yes: 'Empty Trash' }))) return;
        if (!(await Picasso.confirmDelete('Really empty the Trash? This is the second time of asking.\n\nAfter this, only the Windows Recycle Bin has them.', { yes: 'Yes, empty it' }))) return;
        var r = await SL.post('/api/reading-nook/empty-trash', {});
        if (!r || !r.ok) { await Picasso.error(SL.failText(r, 'The Trash could not be emptied.')); return; }
        await load();
        SL.status('Emptied the Trash: ' + r.data.emptied + ' to the Recycle Bin.');
    }

    async function allRead() {
        var n = (nookOf('notifications') || {}).count || mFiles.length;
        if (!n) return;
        if (!(await Picasso.yesNo('Mark all ' + n + (n === 1 ? ' notification' : ' notifications') + ' read?\n\nThey move to Archive.', { title: 'Mark all read' }))) return;
        var r = await SL.post('/api/notifications/mark-all-read', {});
        if (!r || !r.ok) { await Picasso.error(SL.failText(r, 'They could not be moved.')); return; }
        await load();
    }

    async function upload(list, view) {
        var files = Array.prototype.slice.call(list || []), failed = [], to = view || mView;
        if (!files.length) return;
        if (to === 'trash') to = 'inbox';
        Picasso.busy('Adding ' + files.length + (files.length === 1 ? ' file' : ' files') + ' to ' + label(to));
        try {
            for (var i = 0; i < files.length; i++) {
                var form = new FormData();
                form.append('view', to);
                form.append('file', files[i]);
                var r = await window.LWAuth.apiPostForm('/api/reading-nook/upload', form);
                if (!r || !r.ok) failed.push(files[i].name + ' -- ' + SL.failText(r, 'could not be added'));
            }
        } finally { Picasso.idle(); $('fileInput').value = ''; }
        await load();
        if (failed.length) await Picasso.error('These were not added:\n\n' + failed.join('\n'));
    }

    // ---- the small sheet: rename a file, add / rename a nook, move or copy to ... ---------------

    function ask(title, html, saveLabel, onSave) {
        $('askHead').textContent = title;
        $('askBody').innerHTML = html;
        $('askSave').textContent = saveLabel || 'Save';
        warn('askWarn', '');
        mAsk = onSave;
        SL.open('askOverlay');
        var first = $('askBody').querySelector('input, button');
        if (first) first.focus();
    }
    function closeAsk() { SL.close('askOverlay'); mAsk = null; }

    function nookChoices(except) {
        return '<div class="rnk-choices" data-testid="rnk-choices">' + mNooks.filter(function (n) { return n.key !== except && n.key !== 'trash'; }).map(function (n, i) {
            return '<label class="rnk-choice"><input type="radio" name="rnkTo" value="' + esc(n.key) + '"' + (i === 0 ? ' checked' : '') + ' data-testid="rnk-choice-' + esc(n.key) + '"> ' + esc(n.label) + '</label>';
        }).join('') + '</div>';
    }
    function chosenNook() { var c = $('askBody').querySelector('input[name=rnkTo]:checked'); return c ? c.value : null; }

    function askMove(files, copy) {
        var from = fileView(files[0]);
        var what = files.length === 1 ? '"' + (files[0].title || files[0].name) + '"' : files.length + ' files';
        ask((copy ? 'Copy ' : 'Move ') + what + ' to', nookChoices(copy ? null : from), copy ? 'Copy' : 'Move', async function () {
            var to = chosenNook(); if (!to) return warn('askWarn', 'Choose a nook.');
            for (var i = 0; i < files.length; i++) {
                var r = await SL.post('/api/reading-nook/' + (copy ? 'copy' : 'move'), { view: fileView(files[i]), name: files[i].name, to: to });
                if (!r || !r.ok) return warn('askWarn', SL.failText(r, 'That could not be done.'));
            }
            closeAsk(); mPicked = {}; await load();
            SL.status((copy ? 'Copied ' : 'Moved ') + what + ' to ' + label(to) + '.');
        });
    }

    function askRename(f) {
        ask('Rename "' + (f.title || f.name) + '"',
            '<div class="fld"><label for="askName">File name</label><input type="text" id="askName" value="' + esc(f.name) + '" autocomplete="off" data-testid="rnk-rename-name"></div>' +
            '<div class="sl-muted">The title shown is the note\'s first heading; this is the file\'s name on disk.</div>', 'Rename', async function () {
                var n = $('askName').value.trim(); if (!n) return warn('askWarn', 'A name is required.');
                var r = await SL.post('/api/reading-nook/rename', { view: fileView(f), name: f.name, newName: n });
                if (!r || !r.ok) return warn('askWarn', SL.failText(r, 'That file could not be renamed.'));
                closeAsk(); await load();
            });
    }

    // + Nook and Rename nook: ONE sheet (an add is an edit of something new).
    function askNook(n) {
        ask(n ? 'Rename "' + n.label + '"' : 'New nook',
            '<div class="fld"><label for="askName">Name</label><input type="text" id="askName" value="' + esc(n ? n.label : '') + '" maxlength="60" autocomplete="off" data-testid="rnk-nook-name"></div>' +
            '<div class="fld"><label for="askDesc">What goes here (shown at the top of the nook)</label><input type="text" id="askDesc" value="' + esc(n && n.description || '') + '" maxlength="400" autocomplete="off" data-testid="rnk-nook-desc"></div>',
            n ? 'Save' : 'Add nook', async function () {
                var body = { label: $('askName').value.trim(), description: $('askDesc').value.trim() };
                if (!body.label) return warn('askWarn', 'A nook needs a name.');
                var r = n ? await SL.put('/api/reading-nook/nooks/' + n.id, body) : await SL.post('/api/reading-nook/nooks', body);
                if (!r || !r.ok) return warn('askWarn', SL.failText(r, 'The nook could not be saved.'));
                closeAsk();
                await loadNooks();
                await setView(r.data.key);
            });
    }

    async function removeNook() {
        var n = nookOf(mView); if (!n || n.builtIn) return;
        if (!(await Picasso.confirmDelete('Remove the nook "' + n.label + '"?\n\nOnly an empty nook can go; its folder stays on disk.'))) return;
        var r = await SL.del('/api/reading-nook/nooks/' + n.id);
        if (!r || !r.ok) { await Picasso.error(SL.failText(r, 'The nook could not be removed.')); return; }
        await loadNooks();
        await setView('inbox');
    }

    // ---- + Note and Edit: one sheet ---------------------------------------------------------------

    var mNote = null;     // null = a new note; else {file, view}
    function openNote(edit) {
        mNote = edit || null;
        var md = edit && /\.md$/i.test(edit.file.name);
        $('noteHead').textContent = edit ? 'Edit "' + (edit.file.title || edit.file.name) + '"' : 'New note in ' + label(mView);
        $('noteTitleFld').hidden = !!edit && !md;
        var text = edit ? edit.text : '';
        var m = md ? /^# ([^\n]*)\n?/.exec(text) : null;
        $('noteTitle').value = edit ? (m ? m[1] : (edit.file.title || '')) : '';
        $('noteBody').value = m ? text.slice(m[0].length).replace(/^\n/, '') : text;
        warn('noteWarn', '');
        SL.open('noteOverlay');
        ($('noteTitleFld').hidden ? $('noteBody') : $('noteTitle')).focus();
    }
    function noteTyped() { return mNote ? true : ($('noteTitle').value.trim() || $('noteBody').value.trim()); }
    async function cancelNote() {
        if (noteTyped() && !(await Picasso.yesNo(mNote ? 'Close without saving your changes?' : 'Throw away this note?', { title: 'Cancel' }))) return;
        SL.close('noteOverlay'); mNote = null;
    }
    async function saveNote() {
        var title = $('noteTitle').value.trim(), r;
        if (!mNote) {
            if (!title) return warn('noteWarn', 'A note needs a title.');
            r = await SL.post('/api/reading-nook/note', { view: mView, title: title, body: $('noteBody').value });
        } else {
            var md = /\.md$/i.test(mNote.file.name);
            var text = md ? '# ' + (title || mNote.file.title || 'Note') + '\n\n' + $('noteBody').value : $('noteBody').value;
            r = await SL.put('/api/reading-nook/file', { view: mNote.view, name: mNote.file.name, text: text });
        }
        if (!r || !r.ok) return warn('noteWarn', SL.failText(r, 'The note could not be saved.'));
        SL.close('noteOverlay'); mNote = null; closeView();
        await load();
    }

    // ---- choosing several -----------------------------------------------------------------------

    function picked() { return mFiles.filter(function (f) { return mPicked[f.name]; }); }
    function paintBulk() {
        var n = picked().length;
        $('bulkCount').textContent = n ? n + (n === 1 ? ' chosen' : ' chosen') : 'None chosen';
        $('bulkAll').checked = n > 0 && n === mFiles.length;
        ['bulkMove', 'bulkZip', 'bulkDelete'].forEach(function (id) { $(id).disabled = !n; });
        $('bulkDelete').textContent = mView === 'trash' ? 'Restore' : 'Delete';
    }
    async function bulkZip() {
        var names = picked().map(function (f) { return f.name; });
        var r = await window.LWAuth.apiPostForBlob('/api/reading-nook/download-zip', { view: mView, names: names });
        if (!r || !r.ok || !r.blob) { await Picasso.error('The zip could not be made.'); return; }
        saveBlob(r.blob, 'Reading Nook - ' + label(mView) + '.zip');
    }
    async function bulkDelete() {
        var files = picked(); if (!files.length) return;
        if (mView === 'trash') {
            for (var j = 0; j < files.length; j++) await moveTo(files[j], 'inbox', true);
            mPicked = {}; return load();
        }
        if (!(await Picasso.confirmDelete('Delete ' + files.length + (files.length === 1 ? ' file' : ' files') + ' from ' + label(mView) + '?\n\nThey go to the Trash nook, where Restore brings them back.'))) return;
        for (var i = 0; i < files.length; i++) {
            var r = await SL.del('/api/reading-nook/file?' + qs(mView, files[i].name));
            if (!r || !r.ok) { await Picasso.error(SL.failText(r, 'Not all could be deleted.')); break; }
        }
        mPicked = {}; await load();
    }

    // ---- drag and drop: a row onto a tab; files from Windows onto the page ----------------------

    var mDrag = null;        // the file being dragged
    function tabUnder(el) { var t = el && el.closest ? el.closest('.rnk-tabs [data-view]') : null; return t; }
    function markTarget(t) {
        Array.prototype.forEach.call(document.querySelectorAll('.rnk-tabs .drop-target'), function (b) { if (b !== t) b.classList.remove('drop-target'); });
        if (t && t.getAttribute('data-view') !== mView) t.classList.add('drop-target');
    }
    async function dropOn(t) {
        markTarget(null);
        var f = mDrag; mDrag = null;
        if (!f || !t) return;
        var to = t.getAttribute('data-view');
        if (to === mView) return;
        var many = mSelecting && mPicked[f.name] ? picked() : [f];
        for (var i = 0; i < many.length; i++) {
            if (to === 'trash') { var r = await SL.del('/api/reading-nook/file?' + qs(mView, many[i].name)); if (!r || !r.ok) break; }
            else if (!(await moveTo(many[i], to, true))) break;
        }
        mPicked = {};
        await load();
        SL.status((many.length === 1 ? 'Moved "' + (f.title || f.name) + '"' : 'Moved ' + many.length + ' files') + ' to ' + label(to) + '.');
    }
    function isOsFiles(e) { var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'Files') >= 0 && !mDrag; }

    function wireDrag() {
        var list = $('rnkList'), tabs = $('rnkTabs');
        // Mouse: HTML5 drag from a row onto a tab.
        list.addEventListener('dragstart', function (e) {
            var row = e.target.closest && e.target.closest('.rnk-row[draggable="true"]');
            if (!row) return;
            mDrag = mFiles[+row.getAttribute('data-i')];
            row.classList.add('rnk-dragging');
            try { e.dataTransfer.setData('text/plain', mDrag.name); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* older browsers */ }
        });
        list.addEventListener('dragend', function (e) {
            var row = e.target.closest && e.target.closest('.rnk-row'); if (row) row.classList.remove('rnk-dragging');
            markTarget(null);
        });
        tabs.addEventListener('dragover', function (e) { var t = tabUnder(e.target); if (t && (mDrag || isOsFiles(e))) { e.preventDefault(); markTarget(t); } });
        tabs.addEventListener('dragleave', function (e) { if (!tabs.contains(e.relatedTarget)) markTarget(null); });
        tabs.addEventListener('drop', function (e) {
            var t = tabUnder(e.target); if (!t) return;
            e.preventDefault();
            if (mDrag) { dropOn(t); return; }
            if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) { markTarget(null); upload(e.dataTransfer.files, t.getAttribute('data-view')); }
        });
        // Files from Windows onto the page: they go into the nook on screen.
        var body = $('rnkBody'), zone = $('rnkDrop');
        body.addEventListener('dragover', function (e) { if (isOsFiles(e)) { e.preventDefault(); zone.hidden = false; } });
        body.addEventListener('dragleave', function (e) { if (!body.contains(e.relatedTarget)) zone.hidden = true; });
        body.addEventListener('drop', function (e) {
            zone.hidden = true;
            if (!isOsFiles(e)) return;
            e.preventDefault();
            if (searching()) return;
            upload(e.dataTransfer.files, mView);
        });
        // Phone: hold a row for half a second, then drag it onto a tab.
        var hold = null, ghost = null, startX = 0, startY = 0;
        list.addEventListener('touchstart', function (e) {
            var row = e.target.closest && e.target.closest('.rnk-row[draggable="true"]');
            if (!row || e.target.closest('button, input') || e.touches.length !== 1) return;
            startX = e.touches[0].clientX; startY = e.touches[0].clientY;
            hold = setTimeout(function () {
                mDrag = mFiles[+row.getAttribute('data-i')];
                ghost = document.createElement('div');
                ghost.className = 'rnk-ghost';
                ghost.textContent = mDrag.title || mDrag.name;
                document.body.appendChild(ghost);
                ghost.style.left = startX + 'px'; ghost.style.top = startY + 'px';
                row.classList.add('rnk-dragging');
                if (navigator.vibrate) { try { navigator.vibrate(20); } catch (x) { /* fine */ } }
            }, 450);
        }, { passive: true });
        list.addEventListener('touchmove', function (e) {
            var t = e.touches[0];
            if (!mDrag) { if (hold && (Math.abs(t.clientX - startX) > 8 || Math.abs(t.clientY - startY) > 8)) { clearTimeout(hold); hold = null; } return; }
            e.preventDefault();
            ghost.style.left = t.clientX + 'px'; ghost.style.top = t.clientY + 'px';
            markTarget(tabUnder(document.elementFromPoint(t.clientX, t.clientY)));
        }, { passive: false });
        function endTouch(e) {
            if (hold) { clearTimeout(hold); hold = null; }
            if (!mDrag) return;
            var t = e.changedTouches && e.changedTouches[0];
            var target = t ? tabUnder(document.elementFromPoint(t.clientX, t.clientY)) : null;
            if (ghost) { ghost.remove(); ghost = null; }
            Array.prototype.forEach.call(document.querySelectorAll('.rnk-dragging'), function (r) { r.classList.remove('rnk-dragging'); });
            if (target) dropOn(target); else { mDrag = null; markTarget(null); }
        }
        list.addEventListener('touchend', endTouch);
        list.addEventListener('touchcancel', endTouch);
    }

    // ---- wiring --------------------------------------------------------------------------------

    function wire() {
        $('rnkTabs').addEventListener('click', function (e) { var t = tabUnder(e.target); if (t) setView(t.getAttribute('data-view')); });
        $('rnkList').addEventListener('click', function (e) {
            var p = e.target.closest('[data-pick]');
            if (p) { var pf = mFiles[+p.getAttribute('data-pick')]; if (pf) { if (p.checked) mPicked[pf.name] = true; else delete mPicked[pf.name]; paintBulk(); } return; }
            var b = e.target.closest('[data-act]'); if (!b) return;
            var f = mFiles[+b.getAttribute('data-i')]; if (!f) return;
            var act = b.getAttribute('data-act');
            if (act === 'open') SL.guard(b, function () { return openFile(f); });
            else if (act === 'move') askMove([f], false);
            else if (act === 'copy') askMove([f], true);
            else if (act === 'rename') askRename(f);
            else if (act === 'delete') SL.guard(b, function () { return remove(f); });
            else if (act === 'restore') SL.guard(b, async function () { if (await moveTo(f, 'inbox')) await load(); });
            else if (act === 'resolve' || act === 'reopen') SL.guard(b, async function () { if (await setResolved(f, act === 'resolve')) await load(); });
        });
        var t;
        $('rnkSearch').addEventListener('input', function () {
            clearTimeout(t);
            t = setTimeout(function () { mQuery = $('rnkSearch').value.trim(); paintTabs(); load(); }, 250);
        });
        $('btnNote').addEventListener('click', function () { openNote(null); });
        $('btnAdd').addEventListener('click', function () { $('fileInput').click(); });
        $('fileInput').addEventListener('change', function () { upload($('fileInput').files, mView); });
        $('btnSelect').addEventListener('click', function () { mSelecting = !mSelecting; mPicked = {}; draw(); });
        $('btnOpenOnly').addEventListener('click', function () { SL.guard($('btnOpenOnly'), toggleOpenOnly); });
        $('viewResolve').addEventListener('click', function () {
            var o = mOpen; if (!o) return;
            SL.guard($('viewResolve'), async function () {
                if (!(await setResolved(o.file, !o.file.resolved))) return;
                closeView();
                await load();
            });
        });
        $('bulkAll').addEventListener('change', function () { mPicked = {}; if ($('bulkAll').checked) mFiles.forEach(function (f) { mPicked[f.name] = true; }); draw(); });
        $('bulkMove').addEventListener('click', function () { var fs = picked(); if (fs.length) askMove(fs, false); });
        $('bulkZip').addEventListener('click', function () { SL.guard($('bulkZip'), bulkZip); });
        $('bulkDelete').addEventListener('click', function () { SL.guard($('bulkDelete'), bulkDelete); });
        $('bulkDone').addEventListener('click', function () { mSelecting = false; mPicked = {}; draw(); });
        $('btnAllRead').addEventListener('click', function () { SL.guard($('btnAllRead'), allRead); });
        $('btnEmptyTrash').addEventListener('click', function () { SL.guard($('btnEmptyTrash'), emptyTrash); });
        $('btnFolder').addEventListener('click', function () {
            SL.guard($('btnFolder'), async function () {
                var r = await SL.post('/api/reading-nook/open-folder', { view: mView });
                if (r && r.ok && r.data && !r.data.ok) await Picasso.message('Open this folder in Explorer:\n\n' + r.data.folder);
            });
        });
        $('btnNewNook').addEventListener('click', function () { askNook(null); });
        $('btnEditNook').addEventListener('click', function () { var n = nookOf(mView); if (n && !n.builtIn) askNook(n); });
        $('btnRemoveNook').addEventListener('click', function () { SL.guard($('btnRemoveNook'), removeNook); });
        $('viewX').addEventListener('click', closeView);
        $('viewClose').addEventListener('click', closeView);
        $('viewDownload').addEventListener('click', function () { if (mOpen) download(mOpen.file); });
        $('viewReader').addEventListener('click', function () { if (mOpen) window.open(readerUrl(mOpen.file, mOpen.view), '_blank'); });
        $('viewPrint').addEventListener('click', printFile);
        $('viewEdit').addEventListener('click', function () { if (mOpen) openNote({ file: mOpen.file, view: mOpen.view, text: mOpen.text }); });
        $('viewDone').addEventListener('click', function () {
            var o = mOpen; if (!o) return;
            closeView();
            SL.guard($('viewDone'), async function () { if (await moveTo(o.file, o.view === 'archive' || o.view === 'trash' ? 'inbox' : 'archive')) await load(); });
        });
        $('noteX').addEventListener('click', cancelNote);
        $('noteCancel').addEventListener('click', cancelNote);
        $('noteSave').addEventListener('click', function () { SL.guard($('noteSave'), saveNote); });
        $('askX').addEventListener('click', closeAsk);
        $('askCancel').addEventListener('click', closeAsk);
        $('askSave').addEventListener('click', function () { if (mAsk) SL.guard($('askSave'), mAsk); });
        $('askBody').addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && mAsk) { e.preventDefault(); SL.guard($('askSave'), mAsk); } });
        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape') return;
            if ($('noteOverlay').classList.contains('open')) { cancelNote(); return; }
            if ($('askOverlay').classList.contains('open')) { closeAsk(); return; }
            if ($('viewOverlay').classList.contains('open')) closeView();
        });
        $('btnPrint').addEventListener('click', function (e) { e.preventDefault(); printList(); });
        wireDrag();
        setInterval(refreshCounts, 60000);     // a notification dropped while the page is open shows in its count
    }

    (async function () {
        var tok = await window.LWAuth.ensureAuth();
        if (!tok) return;
        if (window.PicassoCrumbs) window.PicassoCrumbs.render($('rnkCrumbs'), [{ label: 'Echo', href: '/', testid: 'rnk-crumb-echo' }],
            { page: 'reading-nook', stubBefore: '#rnkTitle' });
        wire();
        if (VS && VS.sync) { try { await VS.sync('echo.nook.'); } catch (e) { /* drawn from the cache */ } }
        var m = /[?&]view=([a-z0-9-]+)/.exec(window.location.search);
        mView = m ? m[1] : (vsGet(K_VIEW) || 'inbox');
        mOpenOnly = vsGet(K_OPEN) !== '0';
        await loadNooks();
        paintTabs();
        await load();
    })();
})();
