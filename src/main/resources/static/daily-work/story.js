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
    var mItemsMounted = false;   // Story 6949: the Checklist tab is the Solutions-style items view (daily-work-items.js)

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
        $('stStatus').innerHTML = (e.resolvedDate
            ? '<span class="st-badge done">&#10003; Resolved ' + esc(shortDay(e.resolvedDate)) + '</span>' + (e.resolution ? ' <span class="st-res">' + esc(e.resolution) + '</span>' : '')
            : '<span class="st-badge open">Open</span>') +
            (d ? ' <span class="dw-sub">started ' + esc(shortDay(iso(d))) + ', ' + esc(clock(d)) + '</span>' : '') +
            (e.itemCount ? ' <span class="dw-progress">' + (e.itemCount - e.itemOpenCount) + ' of ' + e.itemCount + ' items done</span>' : '');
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
            return '<div class="st-note" data-testid="story-note">' + window.DWNotes.foldHtml(n, { day: true }) + '</div>';
        }).join('') : '<div class="dw-empty">No notes yet.</div>';
        $('btnStNotesAll').hidden = notes.length < 2;

        // Links
        var links = e.webLinks || [];
        $('stLinkCount').textContent = links.length ? '(' + links.length + ')' : '';
        document.querySelector('[data-tab="links"]').textContent = 'Links' + (links.length ? ' (' + links.length + ')' : '');
        $('stLinks').innerHTML = (e.storyRef ? '<div class="st-link"><span class="st-dt">Jira</span> ' + esc(e.storyRef) + '</div>' : '') +
            (links.length ? links.map(function (l) {
                return '<div class="st-link">&#128279; <a href="' + esc(window.DWSheet.hrefFor(l.url)) + '" target="_blank" rel="noopener">' + esc(l.name || l.url) + '</a></div>';   // Story 6954
            }).join('') : (e.storyRef ? '' : '<div class="dw-empty">No links yet. + Add link adds one.</div>'));

        // Details
        var rows = [
            ['Story', 'W-' + e.id],
            ['Title', e.title || ''],
            ['What I did', e.workDone || '', 'md'],   // Story 6958: shown with its formatting
            ['Started', d ? shortDay(iso(d)) + ', ' + clock(d) : ''],
            ['Who for', (e.contacts || []).map(function (c) { return c.name; }).join(', ')],
            ['Team', e.teamName || ''],
            ['Kind of work', e.kindName || ''],
            ['Jira', e.storyRef || ''],
            ['Needs a follow-up', e.followUp ? 'Yes' : 'No'],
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
                if (!text) { warn('Write the note first.'); return false; }
                if (!day) { warn('A note needs its day.'); return false; }
                var label = sh.querySelector('#stNoteLabel').value.trim();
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
    function addLink() {
        window.DWSheet.open({
            badge: 'Link',
            title: 'Add a link to W-' + mId + ' ' + titleOf(mStory),
            html: '<label class="dw-nm-label" for="stLinkName">Name (optional)</label>' +
                '<input type="text" id="stLinkName" class="dw-nm-input" maxlength="200" autocomplete="off" data-testid="story-link-name" placeholder="What it is: Spec, Jira, the test plan ...">' +
                '<label class="dw-nm-label" for="stLinkUrl">Address</label>' +
                '<input type="text" id="stLinkUrl" class="dw-nm-input" maxlength="1000" autocomplete="off" data-testid="story-link-url" placeholder="https://..., a share, any link">',
            onOpen: function (sh) { sh.querySelector('#stLinkName').focus(); },
            onSave: async function (sh, warn) {
                var url = sh.querySelector('#stLinkUrl').value.trim();
                if (!url) { warn('Give the link its address.'); sh.querySelector('#stLinkUrl').focus(); return false; }
                var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + mId + '/links',
                    { url: url, name: sh.querySelector('#stLinkName').value.trim() || null }, 'POST');
                if (!r || !r.ok) { warn(fail(r, 'The link was not added.')); return false; }
                await load(null);
                return true;
            }
        });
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
            $('dwReport').innerHTML = await window.DWReports.storyTabHtml(mId, t);
            var part = t === 'details' ? '' : ' - ' + t.charAt(0).toUpperCase() + t.slice(1);
            window.Picasso.printThisPage({ selector: '#dwReport', title: 'W-' + mId + ' ' + titleOf(mStory) + part });
        } catch (e) { window.Picasso.error(e.message || 'The story could not be printed.'); }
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
            window.DWFilesHost = { reload: countFiles };
            window.DWFiles.init();
        }
        var saved = vsGet(KEY_TAB);
        setTab(saved === 'notes' || saved === 'links' || saved === 'checklist' || saved === 'files' ? saved : 'details');   // Story 6949: Details first
        $('btnStRead').addEventListener('click', read);   // Story 6958
        $('btnStEdit').addEventListener('click', edit);
        $('btnStEdit2').addEventListener('click', edit);
        $('btnStLinks').addEventListener('click', edit);
        $('btnStAddLink').addEventListener('click', addLink);   // Story 6954
        $('btnStNote').addEventListener('click', addNote);
        window.DWNotes.wireFolds($('stNotes'));   // Story 6949: a tap on a note's label rolls it down
        $('btnStNotesAll').addEventListener('click', function () {   // Open all / Fold all
            var anyShut = !!$('stNotes').querySelector('.dwn.has-more:not(.open)');
            window.DWNotes.setAll($('stNotes'), anyShut);
            this.textContent = anyShut ? 'Fold all' : 'Open all';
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
        $('btnStFlag').addEventListener('click', toggleFlag);
        $('btnPrint').addEventListener('click', function (e) { e.preventDefault(); print(); });
        if (!mId) { $('stTitle').textContent = 'No story named'; return; }
        await load(null);
    })();
})();
