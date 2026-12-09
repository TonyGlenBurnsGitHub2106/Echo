/* Story 7043 (Echo, Story 5653): Echo's Reading Nook -- Inbox, Notifications, Archive.
 *
 * Tony (2026-12-09): "put the reading nook as an Echo Feature. Have notifications and have it show the number on
 * the menu, like Leonardo does ... For now, we need three nooks, Inbox, Notifications and Archive."
 *
 * One tab per nook, each with its count. A file in Notifications is unread until you read it and tap Done (to
 * Archive) or Mark all read. View is a sepia sheet (Markdown drawn as a page); Reader opens it in the Echo Reader;
 * other files download. + Note writes a Markdown note into the nook you are on; Add files uploads into it.
 * Delete moves a file to the trash, never off the disk. The tab you were on is remembered (view state).
 * The same path as Leonardo's page, Echo's own small code (Leonardo's has custom nooks, shelves and e-mail).
 */
(function () {
    'use strict';
    var SL = window.SolutionsCommon, $ = SL.$, esc = SL.esc;
    var VS = window.PicassoViewState;
    var K_VIEW = 'echo.nook.view';
    var NAMES = { inbox: 'Inbox', notifications: 'Notifications', archive: 'Archive' };
    var mView = 'inbox';
    var mFiles = [];
    var mCounts = {};
    var mOpen = null;          // the file in the View sheet

    function vsGet(k) { try { return VS && VS.get ? VS.get(k) : null; } catch (e) { return null; } }
    function vsSet(k, v) { try { if (VS && VS.set) VS.set(k, v); } catch (e) { /* not remembered */ } }

    function size(n) {
        n = +n || 0;
        return n < 1024 ? n + ' B' : (n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
    }
    function when(s) { return s ? SL.dateTime(s) : ''; }
    function qs(view, name) { return 'view=' + encodeURIComponent(view) + '&name=' + encodeURIComponent(name); }
    function others(view) { return ['inbox', 'notifications', 'archive'].filter(function (v) { return v !== view; }); }

    // ---- counts and tabs -----------------------------------------------------------------------

    async function loadCounts() {
        var r = await SL.get('/api/reading-nook/counts');
        if (r && r.ok && r.data) mCounts = r.data;
        Array.prototype.forEach.call(document.querySelectorAll('[data-count]'), function (s) {
            var v = s.getAttribute('data-count'), n = mCounts[v] || 0;
            s.textContent = n ? String(n) : '';
            s.classList.toggle('hot', v === 'notifications' && n > 0);
        });
    }

    function paintTabs() {
        Array.prototype.forEach.call(document.querySelectorAll('.rnk-tabs [data-view]'), function (b) {
            var on = b.getAttribute('data-view') === mView;
            b.classList.toggle('active', on);
            b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        $('btnAllRead').hidden = mView !== 'notifications';
        $('rnkHint').textContent = mView === 'notifications'
            ? 'Unread until you read one and tap Done, which moves it to Archive.'
            : (mView === 'archive' ? 'What you have read and kept.' : 'Notes and files you put here to read.');
        $('viewDone').textContent = mView === 'archive' ? 'Back to Inbox' : 'Done, to Archive';
    }

    function setView(v) {
        mView = NAMES[v] ? v : 'inbox';
        vsSet(K_VIEW, mView);
        paintTabs();
        return load();
    }

    // ---- the list ------------------------------------------------------------------------------

    async function load() {
        var view = mView;
        $('rnkList').innerHTML = '<div class="rnk-empty">Loading&hellip;</div>';
        var r = await SL.get('/api/reading-nook?view=' + encodeURIComponent(view));
        if (view !== mView) return;
        if (!r || !r.ok || !r.data) {
            $('rnkList').innerHTML = '<div class="rnk-empty">' + esc(SL.failText(r, 'The nook could not be read.')) + '</div>';
            return;
        }
        mFiles = r.data.files || [];
        draw();
        loadCounts();
    }

    function draw() {
        if (!mFiles.length) {
            $('rnkList').innerHTML = '<div class="rnk-empty" data-testid="rnk-empty">Nothing in ' + NAMES[mView] + '.</div>';
            SL.status('Echo | Reading Nook | ' + NAMES[mView] + ' | empty');
            return;
        }
        $('rnkList').innerHTML = mFiles.map(function (f, i) {
            var moves = others(mView).map(function (v) {
                return '<button type="button" class="sl-btn small" data-move="' + i + '" data-to="' + v + '" data-testid="rnk-move-' + v + '">To ' + NAMES[v] + '</button>';
            }).join('');
            return '<div class="rnk-row' + (mView === 'notifications' ? ' unread' : '') + '" data-testid="rnk-row">' +
                '<button type="button" class="rnk-title" data-open="' + i + '" data-testid="rnk-row-title">' + esc(f.title || f.name) + '</button>' +
                '<div class="rnk-meta">' + esc(when(f.modified)) + ' &middot; ' + esc(size(f.sizeBytes)) +
                    (f.text ? '' : ' &middot; ' + esc(f.name)) + '</div>' +
                '<div class="rnk-acts">' +
                    '<button type="button" class="sl-btn small" data-open="' + i + '" data-testid="rnk-view">View</button>' +
                    moves +
                    '<button type="button" class="sl-btn small" data-del="' + i + '" data-testid="rnk-delete">Delete</button>' +
                '</div></div>';
        }).join('');
        SL.status('Echo | Reading Nook | ' + NAMES[mView] + ' | ' + mFiles.length + (mFiles.length === 1 ? ' file' : ' files'));
    }

    // ---- view ----------------------------------------------------------------------------------

    async function openFile(f) {
        if (!f.text) { download(f); return; }
        var r = await SL.get('/api/reading-nook/file?' + qs(mView, f.name));
        if (!r || !r.ok || !r.data) { await Picasso.error(SL.failText(r, 'That file could not be opened.')); return load(); }
        mOpen = f;
        $('viewTitle').textContent = f.title || f.name;
        $('viewMeta').textContent = NAMES[mView] + ' | ' + when(f.modified) + ' | ' + size(f.sizeBytes);
        var text = r.data.text || '';
        // Leave the "# title" line out: the sheet already shows it.
        if (/\.md$/i.test(f.name)) SL.renderMarkdown($('viewBody'), text.replace(/^# [^\n]*\n/, ''));
        else $('viewBody').innerHTML = '<pre class="rnk-pre">' + esc(text) + '</pre>';
        $('viewScroll').scrollTop = 0;
        SL.open('viewOverlay');
    }

    function closeView() { SL.close('viewOverlay'); mOpen = null; }

    function readerUrl(f) {
        return '/reader/reader.html?src=' + encodeURIComponent('/api/reading-nook/download?' + qs(mView, f.name)) +
            '&type=' + (/\.md$/i.test(f.name) ? 'md&md=full' : 'txt') + '&title=' + encodeURIComponent(f.title || f.name) +
            '&key=' + encodeURIComponent('nook:' + mView + ':' + f.name);
    }

    async function download(f) {
        var r = await window.LWAuth.apiGetForBlob('/api/reading-nook/download?' + qs(mView, f.name));
        if (!r || !r.ok || !r.blob) { await Picasso.error('That file could not be downloaded.'); return; }
        var url = URL.createObjectURL(r.blob), a = document.createElement('a');
        a.href = url; a.download = f.name;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }

    // ---- changes -------------------------------------------------------------------------------

    async function move(f, to) {
        var r = await SL.post('/api/reading-nook/move', { view: mView, name: f.name, to: to });
        if (!r || !r.ok) { await Picasso.error(SL.failText(r, 'That file could not be moved.')); return; }
        await load();
    }

    async function remove(f) {
        var ok = await Picasso.confirmDelete('Delete "' + (f.title || f.name) + '" from ' + NAMES[mView] + '?\n\nIt goes to the nook\'s trash folder, not off the disk.');
        if (!ok) return;
        var r = await SL.del('/api/reading-nook/file?' + qs(mView, f.name));
        if (!r || !r.ok) { await Picasso.error(SL.failText(r, 'That file could not be deleted.')); return; }
        await load();
    }

    async function allRead() {
        var n = mCounts.notifications || mFiles.length;
        if (!n) return;
        var ok = await Picasso.yesNo('Mark all ' + n + (n === 1 ? ' notification' : ' notifications') + ' read?\n\nThey move to Archive.', { title: 'Mark all read' });
        if (!ok) return;
        var r = await SL.post('/api/notifications/mark-all-read', {});
        if (!r || !r.ok) { await Picasso.error(SL.failText(r, 'They could not be moved.')); return; }
        await load();
    }

    async function upload(list) {
        var files = Array.prototype.slice.call(list || []), failed = [];
        if (!files.length) return;
        Picasso.busy('Adding ' + files.length + (files.length === 1 ? ' file' : ' files') + ' to ' + NAMES[mView]);
        try {
            for (var i = 0; i < files.length; i++) {
                var form = new FormData();
                form.append('view', mView);
                form.append('file', files[i]);
                var r = await window.LWAuth.apiPostForm('/api/reading-nook/upload', form);
                if (!r || !r.ok) failed.push(files[i].name + ' -- ' + SL.failText(r, 'could not be added'));
            }
        } finally { Picasso.idle(); $('fileInput').value = ''; }
        await load();
        if (failed.length) await Picasso.error('These were not added:\n\n' + failed.join('\n'));
    }

    // + Note. Add is a new note in the same sheet an edit would use.
    function openNote() {
        $('noteHead').textContent = 'New note in ' + NAMES[mView];
        $('noteTitle').value = '';
        $('noteBody').value = '';
        SL.warn ? SL.warn('noteWarn', '') : ($('noteWarn').textContent = '');
        SL.open('noteOverlay');
        $('noteTitle').focus();
    }
    function typed() { return $('noteTitle').value.trim() || $('noteBody').value.trim(); }
    async function cancelNote() {
        if (typed() && !(await Picasso.yesNo('Throw away this note?', { title: 'Cancel' }))) return;
        SL.close('noteOverlay');
    }
    async function saveNote() {
        var title = $('noteTitle').value.trim();
        if (!title) { $('noteWarn').textContent = 'A note needs a title.'; $('noteWarn').classList.add('show'); return; }
        var r = await SL.post('/api/reading-nook/note', { view: mView, title: title, body: $('noteBody').value });
        if (!r || !r.ok) { $('noteWarn').textContent = SL.failText(r, 'The note could not be saved.'); $('noteWarn').classList.add('show'); return; }
        SL.close('noteOverlay');
        await load();
    }

    // ---- print: the list of the nook you are on ------------------------------------------------

    function report() {
        var rows = mFiles.map(function (f) {
            return '<tr><td>' + esc(f.title || f.name) + '</td><td>' + esc(when(f.modified)) + '</td><td>' + esc(size(f.sizeBytes)) + '</td></tr>';
        }).join('');
        return '<h1>Reading Nook: ' + NAMES[mView] + '</h1><p>' + mFiles.length + (mFiles.length === 1 ? ' file' : ' files') + '</p>' +
            '<table><thead><tr><th>Title</th><th>When</th><th>Size</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }

    // ---- wiring --------------------------------------------------------------------------------

    function wire() {
        Array.prototype.forEach.call(document.querySelectorAll('.rnk-tabs [data-view]'), function (b) {
            b.addEventListener('click', function () { setView(b.getAttribute('data-view')); });
        });
        $('rnkList').addEventListener('click', function (e) {
            var b = e.target.closest('button'); if (!b) return;
            var i = +(b.getAttribute('data-open') || b.getAttribute('data-move') || b.getAttribute('data-del'));
            var f = mFiles[i]; if (!f) return;
            if (b.hasAttribute('data-open')) SL.guard(b, function () { return openFile(f); });
            else if (b.hasAttribute('data-move')) SL.guard(b, function () { return move(f, b.getAttribute('data-to')); });
            else if (b.hasAttribute('data-del')) SL.guard(b, function () { return remove(f); });
        });
        $('btnNote').addEventListener('click', openNote);
        $('btnAdd').addEventListener('click', function () { $('fileInput').click(); });
        $('fileInput').addEventListener('change', function () { upload($('fileInput').files); });
        $('btnAllRead').addEventListener('click', function () { SL.guard($('btnAllRead'), allRead); });
        $('viewX').addEventListener('click', closeView);
        $('viewClose').addEventListener('click', closeView);
        $('viewDownload').addEventListener('click', function () { if (mOpen) download(mOpen); });
        $('viewReader').addEventListener('click', function () { if (mOpen) window.open(readerUrl(mOpen), '_blank'); });
        $('viewDone').addEventListener('click', function () {
            var f = mOpen; if (!f) return;
            closeView();
            move(f, mView === 'archive' ? 'inbox' : 'archive');
        });
        $('noteX').addEventListener('click', cancelNote);
        $('noteCancel').addEventListener('click', cancelNote);
        $('noteSave').addEventListener('click', function () { SL.guard($('noteSave'), saveNote); });
        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape') return;
            if ($('noteOverlay').classList.contains('open')) { cancelNote(); return; }
            if ($('viewOverlay').classList.contains('open')) closeView();
        });
        var pb = $('btnPrint');
        if (pb) pb.addEventListener('click', function () { if (window.Picasso && Picasso.printThisPage) Picasso.printThisPage(); });
        if (window.Picasso && Picasso.setPrintReport) Picasso.setPrintReport(report);
        setInterval(loadCounts, 60000);     // a notification dropped while the page is open shows in its count
    }

    (async function () {
        var t = await window.LWAuth.ensureAuth();
        if (!t) return;
        if (window.PicassoCrumbs) window.PicassoCrumbs.render($('rnkCrumbs'), [{ label: 'Echo', href: '/', testid: 'rnk-crumb-echo' }],
            { page: 'reading-nook', stubBefore: '#rnkTitle' });
        wire();
        if (VS && VS.sync) { try { await VS.sync('echo.nook.'); } catch (e) { /* drawn from the cache */ } }
        var m = /[?&]view=(inbox|notifications|archive)\b/.exec(window.location.search);
        mView = m ? m[1] : (NAMES[vsGet(K_VIEW)] ? vsGet(K_VIEW) : 'inbox');
        paintTabs();
        await load();
    })();
})();
