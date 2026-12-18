(function () {
    'use strict';

    // Daily Work (Story 6852) -- a quick log of what I did at work.
    // Tony: "I need to be able to fill in the least number of fields possible and it still work.
    // I don't want logging work to become a task unto itself." So: one required box, the date and
    // time are the moment of saving unless changed, the team fills itself from the first contact.
    //
    // Story 6933 (2026-12-03): a Title above "What did you do?" (either one is enough); each story in
    // the list rolls up to its title; the form shows only in edit mode (+ Add new, or Edit), and while
    // it is up the list is hidden; More opens whenever the form does; full-width bands.
    //
    // Story 6934 (2026-12-03): "these are becoming my own story, so let's think of them that way."
    // Each story holds many notes, each with its own day ("reviews get many iterations over many
    // days"), and a list of web links with names. Two views: Stories (a card per story with all its
    // notes, newest activity first) and Days (what I did each day: the stories started that day and
    // the notes written that day). The filters live in the header's roll-up, with a day and week
    // picker, and Print prints exactly what they show.

    var VS = window.PicassoViewState;
    var PREFIX = 'echo.dw.';
    var KEY_DAYS = PREFIX + 'fold.days';
    var KEY_RANGE = PREFIX + 'range';
    var KEY_ANCHOR = PREFIX + 'anchor';
    var KEY_VIEW = PREFIX + 'view';
    var KEY_FOLLOW = PREFIX + 'followUp';
    var KEY_STATUS = PREFIX + 'status';         // Story 6936: open | resolved | all (the Stories view)
    var KEY_OPEN = PREFIX + 'open.entries';      // the story cards rolled down (the rest are rolled up)
    var KEY_TOOLS = PREFIX + 'rollup.tools';     // the header's roll-up
    var MAX_FOLDED_DAYS = 120;
    var MAX_OPEN = 300;

    var mLookups = { teams: [], contacts: [], kinds: [] };
    var mPicked = [];            // contact ids on the form, in the order picked
    var mEditId = 0;             // 0 = a new story
    var mWhenTouched = false;    // a new story's date / time were changed by hand
    var mNotes = [];             // the form's notes: {id, date (yyyy-mm-dd), text}
    var mLinks = [];             // the form's links: {url, name}
    var mEntries = [];           // the list
    var mNotesByEntry = {};      // entryId -> [note] for the stories on the list
    var mDayMeetings = [];       // Leonardo Story 7114: the meetings held in the Days view's span (work done on their day)
    var mSearchTimer = null;
    var mLoadSeq = 0;
    var mEditing = false;
    var mBaseline = '';
    var mBackToStory = 0;        // Story 6947: after Save or Cancel, go back to this story's own page
    // Story 6949: drawn inside the story page (?embed=1). Save / Cancel / Delete tell the story page, which closes
    // the window; the page never navigates.
    var mEmbedded = document.documentElement.classList.contains('dw-embed');
    function tellStoryPage(what, id) {
        try { window.parent.postMessage({ dwEmbed: what, id: id || 0 }, window.location.origin); } catch (e) { /* not framed */ }
    }

    function $(id) { return document.getElementById(id); }
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    /** Story 6958: What I did shows its formatting (bullets, bold, indents). */
    function md(t) { return window.DWFormat ? window.DWFormat.md(t) : esc(t).replace(/\n/g, '<br>'); }
    function mdPrint(t) { return '<div class="sl-md" style="white-space:normal">' + md(t) + '</div>'; }
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function isoDay(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function hhmm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
    function fail(r, fallback) { return window.LWAuth.errorText(r, fallback); }
    function refreshSelect(sel) { if (window.PicassoSelect && window.PicassoSelect.refresh) window.PicassoSelect.refresh(sel); }

    function vsGet(key) { try { return VS ? VS.get(key) : null; } catch (e) { return null; } }
    function vsSet(key, value) { try { if (VS) VS.set(key, value); } catch (e) { /* remembered next time */ } }

    // ---- dates ----------------------------------------------------------------------------

    /** "2026-11-25T09:30:00" or "2026-11-25" -> a local Date (the server sends local wall-clock time). */
    function parseLocal(iso) {
        if (!iso) return null;
        var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(iso));
        if (!m) return null;
        return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    }
    function usDate(d) { return pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear(); }
    function clock(d) {
        var h = d.getHours(), ap = h < 12 ? 'AM' : 'PM';
        h = h % 12 || 12;
        return h + ':' + pad(d.getMinutes()) + ' ' + ap;
    }
    var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    function dayLabel(d) {
        var today = today0();
        var that = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        var diff = Math.round((today - that) / 86400000);
        var name = DAYS[d.getDay()] + ' ' + usDate(d);
        if (diff === 0) return 'Today, ' + name;
        if (diff === 1) return 'Yesterday, ' + name;
        return name;
    }
    function shortDay(iso) { var d = parseLocal(iso); return d ? DAYS[d.getDay()].slice(0, 3) + ' ' + usDate(d) : ''; }
    function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
    function monday(d) { return addDays(d, -((d.getDay() + 6) % 7)); }
    function today0() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }

    var RANGE_NAMES = { today: 'Today', day: 'A day', week: 'This week', aweek: 'A week', '2weeks': 'Last two weeks',
                        month: 'This month', '90': 'Last 90 days', year: 'This year', all: 'Everything' };

    /** The anchor day for "A day" / "A week" (today when not set). */
    function anchor() { return parseLocal($('fldAnchor').value) || today0(); }

    /** The span the filters pick: {from, to} as Dates (null = open), and a label for the summary and Print. */
    function span() {
        var code = $('fldRange').value || 'week';
        var t = today0(), a = anchor(), from = null, to = null;
        if (code === 'today') { from = t; to = t; }
        else if (code === 'day') { from = a; to = a; }
        else if (code === 'week') { from = monday(t); to = addDays(from, 6); }
        else if (code === 'aweek') { from = monday(a); to = addDays(from, 6); }
        else if (code === '2weeks') { from = addDays(t, -13); to = t; }
        else if (code === 'month') { from = new Date(t.getFullYear(), t.getMonth(), 1); to = new Date(t.getFullYear(), t.getMonth() + 1, 0); }
        else if (code === '90') { from = addDays(t, -89); to = t; }
        else if (code === 'year') { from = new Date(t.getFullYear(), 0, 1); to = new Date(t.getFullYear(), 11, 31); }
        var label;
        if (!from) label = 'Everything';
        else if (+from === +to) label = dayLabel(from);
        else if (code === 'week' || code === 'aweek') label = 'Week of ' + usDate(from) + ' to ' + usDate(to);
        else label = RANGE_NAMES[code] + ' (' + usDate(from) + ' to ' + usDate(to) + ')';
        return { code: code, from: from, to: to, label: label };
    }

    // ---- links ----------------------------------------------------------------------------

    function isUrl(s) { return /^https?:\/\//i.test(String(s || '').trim()); }

    /** A short name for a link: a Confluence page's title from its address, else the host and path. */
    function linkLabel(url) {
        try {
            var u = new URL(url);
            var title = u.searchParams.get('title');
            var parts = u.pathname.split('/').filter(function (p) { return p; });
            var last = title || (parts.length ? parts[parts.length - 1] : '');
            last = decodeURIComponent(String(last).replace(/\+/g, ' '));
            if (!last || /^\d+$/.test(last) || /\.action$/i.test(last)) last = u.host + u.pathname;
            return last.length > 60 ? last.slice(0, 57) + '...' : last;
        } catch (e) {
            return url.length > 60 ? url.slice(0, 57) + '...' : url;
        }
    }
    function linkHtml(url, label) {
        if (!url) return '';
        if (/^\s*(javascript|vbscript|data):/i.test(url)) return esc(url);   // Story 6954: never a tappable script
        return '<a href="' + esc(window.DWSheet.hrefFor(url)) + '" target="_blank" rel="noopener noreferrer" data-testid="dw-link">' + esc(label || linkLabel(url)) + '</a>';
    }
    function storyHtml(story) {
        if (!story) return '';
        return isUrl(story) ? linkHtml(story) : esc(story);
    }
    /** The links of a story from the server: webLinks (named) when present, else the bare URLs. */
    function linksOf(e) {
        if (e.webLinks && e.webLinks.length) return e.webLinks;
        return (e.links || []).map(function (u) { return { url: u, name: null }; });
    }

    // ---- folds (every header folds and remembers) ------------------------------------------

    function foldKey(name) { return PREFIX + 'fold.' + name; }

    function applyFold(head, folded) {
        head.parentNode.classList.toggle('is-folded', folded);
        head.setAttribute('aria-expanded', folded ? 'false' : 'true');
    }

    function wireFolds() {
        Array.prototype.forEach.call(document.querySelectorAll('.dw-fold-head[data-fold]'), function (head) {
            var name = head.getAttribute('data-fold');
            // More opens every time the form does (Story 6933), so its fold is not remembered.
            var saved = name === 'more' ? null : vsGet(foldKey(name));
            applyFold(head, saved === '1');
            function toggle() {
                var folded = !head.parentNode.classList.contains('is-folded');
                applyFold(head, folded);
                if (name !== 'more') vsSet(foldKey(name), folded ? '1' : '0');
                if (name === 'more') paintMoreSummary();
            }
            head.addEventListener('click', function (e) {
                if (e.target.closest('a, button, input, select, textarea')) return;
                toggle();
            });
            head.addEventListener('keydown', function (e) {
                if ((e.key === 'Enter' || e.key === ' ') && e.target === head) { e.preventDefault(); toggle(); }
            });
        });
    }

    function listOf(key) { var raw = vsGet(key) || ''; return raw ? raw.split(',') : []; }
    function setListOf(key, list, max) { vsSet(key, list.slice(-max).join(',')); }

    function openFold(name) {
        var head = document.querySelector('.dw-fold-head[data-fold="' + name + '"]');
        if (head && head.parentNode.classList.contains('is-folded')) {
            applyFold(head, false);
            if (name !== 'more') vsSet(foldKey(name), '0');
            if (name === 'more') paintMoreSummary();
        }
    }

    // ---- lookups and the dropdowns --------------------------------------------------------

    async function loadLookups() {
        var r = await window.LWAuth.apiGet('/api/daily-work/lookups');
        if (r && r.ok && r.data) mLookups = r.data;
        else window.Picasso.error(fail(r, 'Could not load the teams and contacts.'));
    }

    function fill(sel, options, blankLabel, value) {
        sel.innerHTML = '<option value="">' + esc(blankLabel) + '</option>' + options.map(function (o) {
            return '<option value="' + esc(o.id) + '">' + esc(o.name) + '</option>';
        }).join('');
        sel.value = value == null ? '' : String(value);
        refreshSelect(sel);
    }

    function fillContacts() { fill($('fldContact'), mLookups.contacts, 'Pick a contact', ''); }
    function fillTeams(value) { fill($('fldTeam'), mLookups.teams, 'No team', value); }
    function fillKinds(value) { fill($('fldKind'), mLookups.kinds, 'Any', value); }
    // Story 7094: the assignee is a contact. A new story starts as Tony Burns's (Tony: "defaults to Tony Burns").
    var DEFAULT_ASSIGNEE = 'Tony Burns';
    function fillAssignee(value) { fill($('fldAssignee'), mLookups.contacts, 'No one', value); }
    function defaultAssigneeId() {
        for (var i = 0; i < mLookups.contacts.length; i++)
            if (mLookups.contacts[i].name.toLowerCase() === DEFAULT_ASSIGNEE.toLowerCase()) return mLookups.contacts[i].id;
        return '';
    }

    function contactById(id) {
        for (var i = 0; i < mLookups.contacts.length; i++) if (mLookups.contacts[i].id === id) return mLookups.contacts[i];
        return null;
    }

    /** Add a contact to the story. The team fills from the first contact that has one, unless a team is already chosen. */
    function pickContact(id) {
        if (!id || mPicked.indexOf(id) >= 0) return;
        mPicked.push(id);
        var c = contactById(id);
        if (c && c.teamId && !$('fldTeam').value) {
            $('fldTeam').value = String(c.teamId);
            refreshSelect($('fldTeam'));
        }
        paintChips();
        mirrorToKind(c);   // Story 6954
    }

    // ---- Story 6954: Who for and Kind of work follow each other ------------------------------
    // Tony: "If I set kind of work or Who For as Sprint work and the other is not yet filled in, default it to
    // the same." When one is picked and the other is still empty, the other takes the option with the same name.
    // For Sprint work the missing option is made, so it works the first time too.
    var SAME_NAME_MADE = /^sprint work$/i;
    function sameName(list, name) {
        var n = String(name || '').trim().toLowerCase();
        for (var i = 0; n && i < list.length; i++) if (String(list[i].name || '').trim().toLowerCase() === n) return list[i];
        return null;
    }
    async function mirrorToKind(contact) {
        if (!contact || $('fldKind').value) return;
        var k = sameName(mLookups.kinds, contact.name);
        if (!k && SAME_NAME_MADE.test(String(contact.name || '').trim())) {
            k = await addNamed('kinds', contact.name);
            if (k) fillKinds('');
        }
        if (!k || $('fldKind').value) return;
        $('fldKind').value = String(k.id);
        refreshSelect($('fldKind'));
        paintMoreSummary();
    }
    async function mirrorToContact() {
        var kid = +$('fldKind').value;
        if (!kid || mPicked.length) return;
        var kind = null;
        for (var i = 0; i < mLookups.kinds.length; i++) if (mLookups.kinds[i].id === kid) kind = mLookups.kinds[i];
        if (!kind) return;
        var c = sameName(mLookups.contacts, kind.name);
        if (!c && SAME_NAME_MADE.test(String(kind.name || '').trim())) {
            c = await addNamed('contacts', kind.name);
            if (c) fillContacts();
        }
        if (c && !mPicked.length) pickContact(c.id);
    }

    function paintChips() {
        $('dwContactChips').innerHTML = mPicked.map(function (id) {
            var c = contactById(id);
            return '<span class="dw-chip" data-testid="dw-contact-chip">' + esc(c ? c.name : ('#' + id)) +
                '<button type="button" data-unpick="' + id + '" title="Take off this story" aria-label="Remove">&times;</button></span>';
        }).join('');
    }

    async function addNamed(kind, text, teamId) {
        var name = String(text || '').trim();
        if (!name) { await window.Picasso.message('Type the name in the box first, then tap Add.'); return null; }
        var body = { name: name };
        // Story 6999: the Log work sheet passes its own team; the story form reads its own.
        var team = teamId !== undefined ? teamId : ($('fldTeam').value ? +$('fldTeam').value : null);
        if (kind === 'contacts' && team) body.teamId = team;
        var r = await window.LWAuth.apiPost('/api/daily-work/' + kind, body, 'POST');
        if (!r || !r.ok || !r.data) { await window.Picasso.error(fail(r, 'That could not be added.')); return null; }
        var list = kind === 'teams' ? mLookups.teams : (kind === 'kinds' ? mLookups.kinds : mLookups.contacts);
        if (!list.some(function (x) { return x.id === r.data.id; })) {
            list.push(r.data);
            list.sort(function (a, b) { return a.name.localeCompare(b.name); });
        }
        return r.data;
    }

    // ---- the form: notes and links (Story 6934) -------------------------------------------

    /** Keep what was typed in the note and link rows before redrawing them or reading the draft. */
    function readRows() {
        Array.prototype.forEach.call(document.querySelectorAll('#dwNotes .dw-note-row'), function (row) {
            var n = mNotes[+row.getAttribute('data-i')];
            if (!n) return;
            n.date = row.querySelector('.dw-note-date').value;
            n.text = row.querySelector('.dw-note-text').value;
            n.label = row.querySelector('.dw-note-label').value;   // Story 6949
        });
        Array.prototype.forEach.call(document.querySelectorAll('#dwLinks .dw-link-row'), function (row) {
            var l = mLinks[+row.getAttribute('data-i')];
            if (!l) return;
            l.url = row.querySelector('.dw-link-url').value;
            l.name = row.querySelector('.dw-link-name').value;
        });
    }

    function paintNotes() {
        $('dwNotes').innerHTML = mNotes.length ? mNotes.map(function (n, i) {
            return '<div class="dw-note-row" data-i="' + i + '" data-testid="dw-note-row">' +
                '<div class="dw-note-side">' +
                    '<input type="date" class="dw-note-date" value="' + esc(n.date) + '" data-testid="dw-note-date" aria-label="The day this note belongs to">' +
                    '<button type="button" class="dw-x" data-drop-note="' + i + '" data-testid="dw-note-remove" title="Remove this note" aria-label="Remove this note">&times;</button>' +
                '</div>' +
                '<div class="dw-note-main">' +
                    '<input type="text" class="dw-note-label" maxlength="200" autocomplete="off" value="' + esc(n.label || '') + '" data-testid="dw-note-label"' +
                        ' placeholder="Label (blank = the first line)" aria-label="Label">' +   // Story 6949
                    '<textarea class="dw-note-text" rows="2" data-testid="dw-note-text" placeholder="What happened on this day">' + esc(n.text) + '</textarea>' +
                '</div>' +
            '</div>';
        }).join('') : '<div class="dw-empty small" data-testid="dw-notes-empty">No notes yet. + Add note writes one.</div>';
        $('dwNotesCount').textContent = mNotes.length ? '(' + mNotes.length + ')' : '';
    }

    function paintLinks() {
        $('dwLinks').innerHTML = mLinks.length ? mLinks.map(function (l, i) {
            return '<div class="dw-link-row" data-i="' + i + '" data-testid="dw-link-row">' +
                '<input type="text" class="dw-link-name" maxlength="200" autocomplete="off" value="' + esc(l.name || '') + '" placeholder="Name (optional)" data-testid="dw-link-name" aria-label="Link name">' +
                '<input type="text" class="dw-link-url" maxlength="1000" autocomplete="off" value="' + esc(l.url || '') + '" placeholder="Address: https://..., a share, any link" data-testid="dw-link-url" aria-label="Link address">' +
                '<button type="button" class="dw-x" data-drop-link="' + i + '" data-testid="dw-link-remove" title="Remove this link" aria-label="Remove this link">&times;</button>' +
            '</div>';
        }).join('') : '<div class="dw-empty small">No links yet.</div>';
        $('dwLinksCount').textContent = mLinks.length ? '(' + mLinks.length + ')' : '';
    }

    function addLinkRow() {
        readRows();
        mLinks.push({ url: '', name: '' });
        paintLinks();
        var rows = document.querySelectorAll('#dwLinks .dw-link-name');   // Story 6954: the name first
        if (rows.length) rows[rows.length - 1].focus();
    }

    async function dropNote(i) {
        readRows();
        var n = mNotes[i];
        if (!n) return;
        if (String(n.text || '').trim()) {
            var ok = await window.Picasso.yesNo('Remove the note from ' + (shortDay(n.date) || 'this day') +
                '? It goes when you save the story.');
            if (!ok) return;
        }
        mNotes.splice(i, 1);
        paintNotes();
    }

    function dropLink(i) {
        readRows();
        mLinks.splice(i, 1);
        paintLinks();
    }

    // ---- the Note modal (Story 6935) ---------------------------------------------------------
    // Tony (2026-12-04): "make add note popup a note modal that has save and cancel, and only
    // dismisses when one of those is clicked, not if I click outside the modal. Make it a sepia
    // modal." A sepia sheet with the day and the note; Save and Cancel at the bottom, an X at the
    // top. A tap outside does nothing. Escape is Cancel, and Cancel asks first when anything was
    // typed. opts = {storyTitle, onSave(date, text) -> Promise<boolean>}; the sheet closes only
    // when onSave answers true.
    var mNoteEl = null;
    var mNoteOpts = null;
    var mNoteSaving = false;

    function buildNoteModal() {
        if (mNoteEl) return mNoteEl;
        mNoteEl = document.createElement('div');
        mNoteEl.className = 'dw-nm-bg';
        mNoteEl.setAttribute('data-testid', 'dw-note-modal');
        mNoteEl.innerHTML =
            '<div class="dw-nm" role="dialog" aria-modal="true" aria-labelledby="dwNmTitle">' +
              '<div class="dw-nm-head">' +
                '<div class="dw-nm-badge">Note</div>' +
                '<button type="button" class="dw-nm-x" id="dwNmX" data-testid="dw-note-modal-x" title="Cancel" aria-label="Cancel">&times;</button>' +
              '</div>' +
              '<div class="dw-nm-scroll">' +
                '<h2 class="dw-nm-title" id="dwNmTitle"></h2>' +
                '<label class="dw-nm-label" for="dwNmLabel">Label (optional)</label>' +   // Story 6949
                '<input type="text" id="dwNmLabel" class="dw-nm-input" maxlength="200" autocomplete="off" data-testid="dw-note-modal-label" placeholder="Blank = the first line of the note">' +
                '<label class="dw-nm-label" for="dwNmDate">Day</label>' +
                '<input type="date" id="dwNmDate" class="dw-nm-date" data-testid="dw-note-modal-date">' +
                '<label class="dw-nm-label" for="dwNmText">Note</label>' +
                '<textarea id="dwNmText" class="dw-nm-text" rows="8" data-testid="dw-note-modal-text" placeholder="What happened on this day"></textarea>' +
                '<div class="dw-nm-warn" id="dwNmWarn" data-testid="dw-note-modal-warn"></div>' +
              '</div>' +
              '<div class="dw-nm-actions">' +
                '<button type="button" class="dw-btn" id="dwNmCancel" data-testid="dw-note-modal-cancel">Cancel</button>' +
                '<button type="button" class="dw-btn primary" id="dwNmSave" data-testid="dw-note-modal-save">Save</button>' +
              '</div>' +
            '</div>';
        document.body.appendChild(mNoteEl);
        $('dwNmX').addEventListener('click', cancelNote);
        $('dwNmCancel').addEventListener('click', cancelNote);
        $('dwNmSave').addEventListener('click', saveNote);
        mNoteEl.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveNote(); }
        });
        // Escape = Cancel. Capture phase, so the story form's own Escape never sees it.
        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape' || !mNoteEl.classList.contains('open')) return;
            if (document.querySelector('.pdlg-backdrop')) return;
            e.preventDefault();
            e.stopPropagation();
            cancelNote();
        }, true);
        return mNoteEl;
    }

    function openNoteModal(opts) {
        buildNoteModal();
        mNoteOpts = opts || {};
        $('dwNmTitle').textContent = mNoteOpts.storyTitle ? 'Add a note to: ' + mNoteOpts.storyTitle : 'Add a note';
        $('dwNmDate').value = isoDay(new Date());
        $('dwNmText').value = '';
        $('dwNmLabel').value = '';
        $('dwNmWarn').textContent = '';
        $('dwNmSave').disabled = false;
        mNoteEl.classList.add('open');
        $('dwNmText').focus();
    }

    function closeNoteModal() {
        if (mNoteEl) mNoteEl.classList.remove('open');
        mNoteOpts = null;
    }

    async function cancelNote() {
        if (mNoteSaving) return;
        if ($('dwNmText').value.trim()) {
            var ok = await window.Picasso.yesNo('Throw away this note?', { title: 'Note' });
            if (!ok) return;
        }
        closeNoteModal();
    }

    async function saveNote() {
        if (mNoteSaving || !mNoteOpts) return;
        var day = $('dwNmDate').value;
        var text = $('dwNmText').value.trim();
        $('dwNmWarn').textContent = '';
        // Story 7066: a label alone is the note
        if (!text) text = $('dwNmLabel').value.trim();
        if (!text) { $('dwNmWarn').textContent = 'Write the note, or give it a label.'; $('dwNmText').focus(); return; }
        if (!day) { $('dwNmWarn').textContent = 'A note needs its day.'; $('dwNmDate').focus(); return; }
        mNoteSaving = true;
        $('dwNmSave').disabled = true;
        var done = false;
        try { done = await mNoteOpts.onSave(day, text, $('dwNmLabel').value.trim()); }
        catch (err) { $('dwNmWarn').textContent = (err && err.message) || 'The note was not saved.'; }
        mNoteSaving = false;
        $('dwNmSave').disabled = false;
        if (done) closeNoteModal();
    }

    /** + Note on a story in the list: the note is saved at once, the story form never opens. */
    function addNoteFromList(id) {
        var e = mEntries.filter(function (x) { return x.id === id; })[0];
        var title = e ? (e.title || e.workDone || '') : '';
        if (title.length > 80) title = title.slice(0, 77) + '...';
        openNoteModal({
            storyTitle: title,
            onSave: async function (day, text, label) {
                var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + id + '/notes', { noteDate: day, text: text, label: label }, 'POST');
                if (!r || !r.ok) { $('dwNmWarn').textContent = fail(r, 'The note was not saved.'); return false; }
                await loadList(id);   // opens the story's card and flashes it
                return true;
            }
        });
    }

    /** + Add note on the story form. A story already saved gets the note at once (and the form
     *  keeps it, so the story's own Save leaves it be); a new story keeps it until its Save. */
    function addNoteFromForm() {
        var title = $('fldTitle').value.trim() || $('fldWorkDone').value.trim();
        if (title.length > 80) title = title.slice(0, 77) + '...';
        openNoteModal({
            storyTitle: title,
            onSave: async function (day, text, label) {
                readRows();
                var id = null;
                if (mEditId) {
                    var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + mEditId + '/notes', { noteDate: day, text: text, label: label }, 'POST');
                    if (!r || !r.ok) { $('dwNmWarn').textContent = fail(r, 'The note was not saved.'); return false; }
                    id = r.data && r.data.id ? r.data.id : null;
                }
                mNotes.push({ id: id, date: day, text: text, label: label || '' });
                paintNotes();
                return true;
            }
        });
    }

    // ---- the form -------------------------------------------------------------------------

    function warn(text) {
        $('dwWarn').textContent = text || '';
        $('dwWarn').classList.toggle('show', !!text);
        if (text) $('dwFormCard').querySelector('.dw-fm-scroll').scrollTop = 0;   // Story 6935: the form is a modal
    }

    function setWhen(d) {
        $('fldDate').value = isoDay(d);
        $('fldTime').value = hhmm(d);
    }

    function paintWhenHint() {
        $('dwWhenHint').textContent = mEditId ? 'When this story started.'
            : (mWhenTouched ? 'This story will be saved with the date and time above.'
                            : 'Leave the date and time alone and they are the moment you save.');
    }

    function paintMoreSummary() {
        var bits = [];
        if ($('fldStory').value.trim()) bits.push('Jira');
        if ($('fldKind').value) bits.push('kind');
        if ($('fldFollowUp').checked) bits.push('follow-up');
        if (mWhenTouched || mEditId) bits.push($('fldDate').value ? usDate(parseLocal($('fldDate').value)) : '');
        bits = bits.filter(Boolean);
        $('dwMoreSummary').textContent = bits.length ? '(' + bits.join(', ') + ')' : '';
    }

    /** Anything changed since the form opened (a new story or an edit). */
    function hasTyping() {
        if (!mEditing) return false;
        readRows();
        return JSON.stringify(draft()) !== mBaseline || $('fldToTop').checked;   // Story 7072
    }

    /** Edit mode shows the form and hides the list, the filters and Print; leaving it does the reverse. */
    function setEditing(on) {
        mEditing = on;
        // Story 6935: the form is a modal over the list; the list, filters and Print stay where they are.
        $('dwFormModal').classList.toggle('open', on);
        document.body.classList.toggle('dw-editing', on);
        if (on) {
            openFold('more');   // More is open whenever the form is (Tony, 2026-12-03)
            mBaseline = JSON.stringify(draft());
            $('dwFormCard').querySelector('.dw-fm-scroll').scrollTop = 0;
        }
    }

    // ---- the Hansel (Story 6935) -------------------------------------------------------------
    // Over the title, the way back: Echo. (Editing is a modal over this page, so it adds no step.)
    function paintCrumbs() {
        if (!window.PicassoCrumbs || !$('dwCrumbs')) return;
        window.PicassoCrumbs.render($('dwCrumbs'), [{ label: 'Echo', href: '/', testid: 'dw-crumb-echo' }],
            { page: 'daily-work', stubBefore: '#dwTitle' });
    }

    function resetForm() {
        mEditId = 0;
        mPicked = [];
        mNotes = [];
        mLinks = [];
        mWhenTouched = false;
        warn('');
        $('fldTitle').value = '';
        $('fldWorkDone').value = '';
        $('fldStory').value = '';
        $('fldMinutes').value = '';
        $('fldFollowUp').checked = false;
        $('fldToTop').checked = false;   // Story 7072: off every time the form opens
        fillContacts();
        fillTeams('');
        fillKinds('');
        fillAssignee(defaultAssigneeId());   // Story 7094
        setWhen(new Date());
        paintChips();
        paintNotes();
        paintLinks();
        $('dwFormTitle').textContent = 'New story';
        $('btnFormOpen').hidden = true;
        $('dwFormSub').textContent = '';
        $('btnDelete').hidden = true;
        paintWhenHint();
        paintMoreSummary();
    }

    function addNew() {
        resetForm();
        setEditing(true);
        $('fldTitle').focus();
    }

    /** Open a story in the form. (Story 6935: + Note opens the Note modal now, not the form.) */
    async function startEdit(id, opts) {
        var r = await window.LWAuth.apiGet('/api/daily-work/entries/' + id);
        if (!r || !r.ok || !r.data) { await window.Picasso.error(fail(r, 'Could not open that story.')); return; }
        var e = r.data;
        resetForm();
        mEditId = e.id;
        $('fldTitle').value = e.title || '';
        $('fldWorkDone').value = e.workDone || '';
        mPicked = (e.contacts || []).map(function (c) { return c.id; });
        // A contact made inactive still shows on an old story: keep its name for the chip.
        (e.contacts || []).forEach(function (c) { if (!contactById(c.id)) mLookups.contacts.push({ id: c.id, name: c.name, teamId: null, teamName: null }); });
        fillTeams(e.teamId || '');
        fillKinds(e.kindId || '');
        // Story 7094: an assignee made inactive still shows on an old story.
        if (e.assigneeId && !contactById(e.assigneeId)) mLookups.contacts.push({ id: e.assigneeId, name: e.assigneeName || ('Contact ' + e.assigneeId), teamId: null, teamName: null });
        fillAssignee(e.assigneeId || '');
        $('fldStory').value = e.storyRef || '';
        $('fldMinutes').value = e.minutesSpent == null ? '' : String(e.minutesSpent);
        $('fldFollowUp').checked = !!e.followUp;
        // Story 6936: the form holds the story's own notes; notes on a checklist item stay with the item.
        mNotes = (e.noteItems || []).filter(function (n) { return !n.itemId; })
            .map(function (n) { return { id: n.id, date: n.noteDate, text: n.text, label: n.label || '' }; });
        mLinks = linksOf(e).map(function (l) { return { url: l.url, name: l.name || '' }; });
        var when = parseLocal(e.workDate);
        if (when) setWhen(when);
        paintChips();
        paintNotes();
        paintLinks();
        $('dwFormTitle').textContent = 'Edit story ' + numberOf(e);
        $('btnFormOpen').hidden = false;
        $('btnFormOpen').setAttribute('data-id', String(e.id));
        $('dwFormSub').textContent = when ? 'started ' + dayLabel(when) + ' ' + clock(when) : '';
        $('btnDelete').hidden = false;
        paintWhenHint();
        paintMoreSummary();
        setEditing(true);
        $('fldTitle').focus();
    }

    function draft() {
        var minutes = $('fldMinutes').value.trim();
        var when = null;
        if (mEditId || mWhenTouched) {
            var d = $('fldDate').value, t = $('fldTime').value || '00:00';
            if (d) when = d + 'T' + t + ':00';
        }
        var links = mLinks.map(function (l) { return { url: String(l.url || '').trim(), name: String(l.name || '').trim() || null }; })
            .filter(function (l) { return l.url || l.name; });
        return {
            workDate: when,
            title: $('fldTitle').value,
            workDone: $('fldWorkDone').value,
            storyRef: $('fldStory').value,
            teamId: $('fldTeam').value ? +$('fldTeam').value : null,
            kindId: $('fldKind').value ? +$('fldKind').value : null,
            assigneeId: $('fldAssignee').value ? +$('fldAssignee').value : 0,   // Story 7094: 0 = no one
            minutesSpent: minutes === '' ? null : Math.round(+minutes),
            followUp: $('fldFollowUp').checked,
            contactIds: mPicked.slice(),
            webLinks: links,
            noteItems: mNotes.map(function (n) { return { id: n.id || null, noteDate: n.date || null, text: n.text || '', label: n.label || '' }; })
        };
    }

    async function save() {
        warn('');
        readRows();
        var body = draft();
        if (!body.workDone.trim() && !body.title.trim()) { warn('Give it a title or say what you did.'); $('fldTitle').focus(); return; }
        if (body.minutesSpent != null && (isNaN(body.minutesSpent) || body.minutesSpent < 0 || body.minutesSpent > 1440)) {
            warn('Minutes spent should be between 0 and 1440.'); openFold('more'); return;
        }
        var noUrl = body.webLinks.filter(function (l) { return !l.url; });
        if (noUrl.length) { warn('The link named "' + noUrl[0].name + '" needs its address.'); return; }
        // Story 6954: any address is taken (Tony: "It should not validate what the link starts with")
        var bad = body.webLinks.filter(function (l) { return /^\s*(javascript|vbscript|data):/i.test(l.url); });
        if (bad.length) { warn('A link cannot be a javascript:, vbscript: or data: address (' + bad[0].url + ')'); return; }
        var undated = body.noteItems.filter(function (n) { return n.text.trim() && !n.noteDate; });
        if (undated.length) { warn('Each note needs its day.'); return; }
        // Story 6949 (Tony: "do not allow me to save a story without a who for, team, and kind of work supplied")
        var missing = [];
        if (!body.contactIds.length) missing.push('Who for');
        if (!body.teamId) missing.push('Team');
        if (!body.kindId) missing.push('Kind of work');
        if (missing.length) {
            warn('Fill in ' + (missing.length === 1 ? missing[0] : missing.slice(0, -1).join(', ') + ' and ' + missing[missing.length - 1]) + ' before saving.');
            var first = { 'Who for': 'fldContact', 'Team': 'fldTeam', 'Kind of work': 'fldKind' }[missing[0]];
            try { $(first).focus(); } catch (e) { /* the Picasso dropdown may hide it */ }
            return;
        }
        var r = mEditId
            ? await window.LWAuth.apiPost('/api/daily-work/entries/' + mEditId, body, 'PUT')
            : await window.LWAuth.apiPost('/api/daily-work/entries', body, 'POST');
        if (!r || !r.ok) { warn(fail(r, 'The story was not saved.')); return; }
        // Story 7072: the switch overrides any order: the story takes the first place in To Do and
        // every other story keeps its order after it (the same door Arrange uses).
        var savedId = mEditId || (r.data && r.data.id);
        if ($('fldToTop').checked && savedId) {
            var t = await window.LWAuth.apiPost('/api/daily-work/entries/todo-order', { entryIds: [savedId] }, 'PUT');
            if (!t || !t.ok) await window.Picasso.error(fail(t, 'The story was saved, but it could not be put at the top of To Do.'));
        }
        // A routine save shows nothing: the story appears in the list. The save may have given a
        // contact its team (the proc learns it), so the lookups are read again before the next pick.
        await loadLookups();
        resetForm();
        setEditing(false);
        if (mEmbedded) { tellStoryPage('saved', mBackToStory); return; }   // Story 6949
        if (mBackToStory) { window.location.href = '/daily-work/story.html?id=' + mBackToStory; return; }   // Story 6947
        await loadList(r.data && r.data.id);
    }

    /** Cancel: back to the list. Asks first when anything was typed (Escape never throws typing away). */
    async function cancelEdit() {
        if (!mEditing) return;
        if (hasTyping()) {
            var ok = await window.Picasso.yesNo(mEditId ? 'Stop editing? The changes you made are not saved.'
                                                         : 'Throw away this new story?');
            if (!ok) return;
        }
        resetForm();
        setEditing(false);
        if (mEmbedded) { tellStoryPage('cancelled', mBackToStory); return; }   // Story 6949
        if (mBackToStory) { window.location.href = '/daily-work/story.html?id=' + mBackToStory; return; }   // Story 6947
        $('btnAddNew').focus();
    }

    async function deleteEntry() {
        if (!mEditId) return;
        var what = $('fldTitle').value.trim() || $('fldWorkDone').value.trim();
        if (what.length > 60) what = what.slice(0, 57) + '...';
        var ok = await window.Picasso.confirmDelete('Delete story: ' + what + '?\n\n' +
            'It leaves your lists with its notes, items, files and links. Stories -> Deleted can restore it.');   // Leonardo Story 7101
        if (!ok) return;
        var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + mEditId, null, 'DELETE');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The story was not deleted.')); return; }
        resetForm();
        setEditing(false);
        if (mEmbedded) { tellStoryPage('deleted', mBackToStory); return; }   // Story 6949: the story page goes to the list
        await loadList();
    }

    // ---- the filters (the header's roll-up) -------------------------------------------------

    function view() {
        var on = document.querySelector('[data-view].on');
        return on ? on.getAttribute('data-view') : 'stories';
    }

    // Story 6949 (Tony: "when i go to the days tab, it should default to all folded except for today"): each time the
    // Days tab is chosen (or the page opens on it), every day folds but today. Folds made after that are remembered.
    var mDaysFreshFold = false;

    function setView(v) {
        if (v === 'days') mDaysFreshFold = true;
        Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (b) {
            var on = b.getAttribute('data-view') === v;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
            b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        // Story 6947: only the chosen tab is on the page. Stories and Days share the list and the filters.
        var list = v === 'stories' || v === 'days';
        $('dwListCard').hidden = !list;
        $('dwTodoCard').hidden = v !== 'todo';
        $('dwReportsCard').hidden = v !== 'reports';
        $('dwSavedCard').hidden = v !== 'saved';   // Story 6961
        $('dwMeetingsCard').hidden = v !== 'meetings';   // Leonardo Story 7114
        $('btnTools').hidden = !list;
        if (!list) $('dwHeadTools').hidden = true;
        else $('dwHeadTools').hidden = false;
        document.body.setAttribute('data-dw-tab', v);
    }

    function status() {
        var on = document.querySelector('[data-status].on');
        return on ? on.getAttribute('data-status') : 'open';
    }

    function setStatus(v) {
        Array.prototype.forEach.call(document.querySelectorAll('[data-status]'), function (b) {
            var on = b.getAttribute('data-status') === v;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    }

    function filterNow() {
        var v = view();
        // Story 6936: in the Stories view, Open is the work queue -- every open story, whatever the dates.
        var st = v === 'stories' ? status() : 'all';
        return { view: v, span: span(), q: $('fldSearch').value.trim(), followUp: $('chkFollowUp').checked,
                 status: st, queue: v === 'stories' && (st === 'open' || st === 'deleted') };   // 7101: Deleted ignores the dates too
    }

    function paintFilters() {
        var code = $('fldRange').value;
        var nav = code === 'today' || code === 'day' || code === 'week' || code === 'aweek';
        var f0 = filterNow();
        $('dwStatusFld').hidden = f0.view !== 'stories';
        $('dwWhenFld').hidden = f0.queue;
        $('dwDayNav').hidden = !nav || f0.queue;
        $('lblAnchor').textContent = code === 'week' || code === 'aweek' ? 'Week of' : 'Day';
        if (code === 'today' || code === 'week') $('fldAnchor').value = isoDay(span().from);
        var f = filterNow();
        var bits = f.view === 'days' ? ['Days', f.span.label]
            : (f.queue ? ['Open stories'] : [(f.status === 'resolved' ? 'Resolved stories' : 'All stories'), f.span.label]);
        if (f.q) bits.push('"' + f.q + '"');
        if (f.followUp) bits.push('follow-ups');
        $('dwFilterSummary').textContent = 'Filtered: ' + bits.join(' | ');
        $('dwListTitle').textContent = f.view === 'days' ? 'Days' : 'Stories';
    }

    /** The arrows step a day (or a week); stepping from Today / This week moves to A day / A week. */
    function step(dir) {
        var code = $('fldRange').value;
        var weekly = code === 'week' || code === 'aweek';
        var a = code === 'today' ? today0() : (code === 'week' ? monday(today0()) : anchor());
        var next = addDays(weekly ? monday(a) : a, dir * (weekly ? 7 : 1));
        $('fldRange').value = weekly ? 'aweek' : 'day';
        refreshSelect($('fldRange'));
        $('fldAnchor').value = isoDay(next);
        rememberFilters();
        loadList();
    }

    /** Story 6947: Clear filters -- back to open stories, this week, no search, no follow-up filter. */
    function clearFilters() {
        setStatus('open');
        $('fldRange').value = 'week';
        refreshSelect($('fldRange'));
        $('fldAnchor').value = isoDay(new Date());
        $('fldSearch').value = '';
        $('chkFollowUp').checked = false;
        vsSet(KEY_FOLLOW, '0');
        rememberFilters();
        loadList();
    }

    var todoHost = {
        esc: esc,
        fail: fail,
        resolve: function (id) { resolveEntry(id); },
        logWork: function () { logWork(); }
    };

    function rememberFilters() {
        vsSet(KEY_RANGE, $('fldRange').value);
        vsSet(KEY_ANCHOR, $('fldAnchor').value || '');
        vsSet(KEY_VIEW, view());
        vsSet(KEY_STATUS, status());
    }

    // ---- the list -------------------------------------------------------------------------

    async function loadList(flashId) {
        // Story 6947: the To Do and Reports tabs draw themselves.
        if (view() === 'todo') {   // Story 6949: the To Do tab is built like Solutions' Items tab (daily-work-items.js)
            $('statusBar').textContent = 'Echo | Daily Work | To Do';
            if (window.DWMeetings) window.DWMeetings.todoBand($('dwTodoMeetings'));   // Leonardo Story 7114
            return window.DWItems.mount($('dwTodo'), { mode: 'todo', logWork: function () { logWork(); }, scroller: $('dwBody'),
                resolve: function (id) { resolveEntry(id); }, edit: function (id) { startEdit(id); } });
        }
        if (view() === 'reports') { $('statusBar').textContent = 'Echo | Daily Work | Reports'; return window.DWReports.mount($('dwReports')); }
        if (view() === 'meetings') {   // Leonardo Story 7114
            $('statusBar').textContent = 'Echo | Daily Work | Meetings';
            return window.DWMeetings.mount($('dwMeetings'), { teams: (mLookups && mLookups.teams) || [] });
        }
        if (view() === 'saved') {   // Story 6961: Change Settings on a saved report opens the Reports tab with its choices
            $('statusBar').textContent = 'Echo | Daily Work | Saved Reports';
            return window.DWReports.mountSaved($('dwSaved'), { goReports: function () {
                setView('reports'); rememberFilters(); loadList();
            } });
        }
        paintFilters();
        var f = filterNow();
        var qs = ['activity=true'];
        if (!f.queue && f.span.from) qs.push('from=' + isoDay(f.span.from));
        if (!f.queue && f.span.to) qs.push('to=' + isoDay(f.span.to));
        if (f.view === 'stories' && f.status !== 'all') qs.push('status=' + f.status);   // Story 6936
        if (f.q) qs.push('q=' + encodeURIComponent(f.q));
        if (f.followUp) qs.push('followUp=true');
        var seq = ++mLoadSeq;
        var r = await window.LWAuth.apiGet('/api/daily-work/entries?' + qs.join('&'));
        if (seq !== mLoadSeq) return;   // a newer search answered first
        if (!r || !r.ok || !Array.isArray(r.data)) {
            $('dwList').innerHTML = '<div class="dw-empty">' + esc(fail(r, 'Could not load the stories.')) + '</div>';
            return;
        }
        var entries = r.data;
        // The notes of the stories on the list: all of them in the Stories view, the span's in the Days view.
        var notes = [];
        var withNotes = entries.filter(function (e) { return e.noteCount > 0; });
        if (withNotes.length) {
            var nq = withNotes.map(function (e) { return 'entryIds=' + e.id; });
            if (f.view === 'days') {
                if (f.span.from) nq.push('from=' + isoDay(f.span.from));
                if (f.span.to) nq.push('to=' + isoDay(f.span.to));
            }
            nq.push('top=5000');
            var rn = await window.LWAuth.apiGet('/api/daily-work/notes?' + nq.join('&'));
            if (seq !== mLoadSeq) return;
            if (rn && rn.ok && Array.isArray(rn.data)) notes = rn.data;
        }
        // Story 6936: the checklists of the stories on the list (the Stories view shows them).
        var items = [];
        var withItems = entries.filter(function (e) { return e.itemCount > 0; });
        if (withItems.length) {
            var ri = await window.LWAuth.apiGet('/api/daily-work/items?' + withItems.map(function (e) { return 'entryIds=' + e.id; }).join('&'));
            if (seq !== mLoadSeq) return;
            if (ri && ri.ok && Array.isArray(ri.data)) items = ri.data;
        }
        window.DWChecklist.setItems(items);
        // Leonardo Story 7114 (Tony: "All reports that show work done ... will include meetings"): in the Days view the
        // meetings held in the span (not cancelled, their day come) are work done on their day, as a note is.
        mDayMeetings = [];
        if (f.view === 'days' && window.DWMeetings && !f.followUp) {
            try {
                mDayMeetings = await window.DWMeetings.held(f.span.from ? isoDay(f.span.from) : null, f.span.to ? isoDay(f.span.to) : null, f.q || null);
            } catch (x) { mDayMeetings = []; }
            if (seq !== mLoadSeq) return;
        }
        mEntries = entries;
        mNotesByEntry = {};
        notes.forEach(function (n) { (mNotesByEntry[n.entryId] = mNotesByEntry[n.entryId] || []).push(n); });
        Object.keys(mNotesByEntry).forEach(function (k) {
            mNotesByEntry[k].sort(function (a, b) { return a.noteDate < b.noteDate ? -1 : (a.noteDate > b.noteDate ? 1 : a.id - b.id); });
        });
        render(flashId);
    }

    /** The Days view: for each day, the stories started that day and the stories with a note that day. */
    function groupByDay() {
        var f = filterNow(), byKey = {}, groups = [];
        var lo = f.span.from ? isoDay(f.span.from) : null, hi = f.span.to ? isoDay(f.span.to) : null;
        function inSpan(key) { return (!lo || key >= lo) && (!hi || key <= hi); }
        function group(key) {
            if (!byKey[key]) { byKey[key] = { key: key, date: parseLocal(key), items: [], byId: {} }; groups.push(byKey[key]); }
            return byKey[key];
        }
        function item(g, e) {
            if (!g.byId[e.id]) { g.byId[e.id] = { entry: e, started: false, notes: [] }; g.items.push(g.byId[e.id]); }
            return g.byId[e.id];
        }
        // Story 7019 (Tony: "the Daily Work summary is logging work if I just opened a story. If the story has no notes
        // added (which is logged work) and no action items completed, then it should not be on the report just because
        // I opened it."): the same rule the Reports follow (Story 6954). A day lists a story only for work done on it
        // that day: its notes (checking an item off writes a Done note).
        // Starting a story is not work by itself, so an empty new story shows on no day (the Stories tab still has it).
        mEntries.forEach(function (e) {
            var d = parseLocal(e.workDate), startKey = d ? isoDay(d) : null;
            (mNotesByEntry[e.id] || []).forEach(function (n) {
                if (inSpan(n.noteDate)) item(group(n.noteDate), e).notes.push(n);
            });
            if (!startKey || !inSpan(startKey)) return;
            // Tony, same day: the story's box "is what needs to be done, not what was done" (now labeled Description),
            // so it is not work either. Only that day's notes and check-offs put a story on a day.
            if (byKey[startKey] && byKey[startKey].byId[e.id]) byKey[startKey].byId[e.id].started = true;
        });
        mDayMeetings.forEach(function (m) {   // Leonardo Story 7114
            if (!inSpan(m.meetingDate)) return;
            var g = group(m.meetingDate);
            (g.meetings = g.meetings || []).push(m);
        });
        groups.sort(function (a, b) { return a.key < b.key ? 1 : -1; });
        groups.forEach(function (g) {
            (g.meetings || []).sort(function (a, b) { return (a.startTime || '99:99') < (b.startTime || '99:99') ? -1 : 1; });
            g.items.sort(function (a, b) {
                if (a.started !== b.started) return a.started ? -1 : 1;
                return parseLocal(b.entry.workDate) - parseLocal(a.entry.workDate);
            });
        });
        return groups;
    }

    /** The line a rolled-up story shows: its title, else the first line of what I did. */
    function titleOf(e) {
        var t = String(e.title || '').trim();
        if (t) return { text: t, untitled: false };
        var first = String(e.workDone || '').split(/\r?\n/)[0].trim();
        return { text: first || '(no title)', untitled: true };
    }

    function minutesText(m) {
        if (!m) return '';
        var h = Math.floor(m / 60), mm = m % 60;
        return h ? h + 'h' + (mm ? ' ' + mm + 'm' : '') : mm + 'm';
    }

    function metaHtml(e) {
        var meta = [];
        (e.contacts || []).forEach(function (c) { meta.push('<span class="dw-chip plain">' + esc(c.name) + '</span>'); });
        if (e.teamName) meta.push('<span class="dw-chip team">' + esc(e.teamName) + '</span>');
        if (e.kindName) meta.push('<span class="dw-chip kind">' + esc(e.kindName) + '</span>');
        if (e.storyRef) meta.push('<span>Jira ' + storyHtml(e.storyRef) + '</span>');
        // Story 6949: minutes spent are hidden for now (Tony: "I am not going to fill those out at this time").
        return meta.length ? '<div class="dw-meta">' + meta.join('') + '</div>' : '';
    }

    function linksHtml(e) {
        var links = linksOf(e);
        if (!links.length) return '';
        return '<div class="dw-links-list" data-testid="dw-entry-links">' + links.map(function (l) {
            return '<span class="dw-weblink">&#128279; ' + linkHtml(l.url, l.name) + '</span>';
        }).join('') + '</div>';
    }

    /** Story 6949: the story's add arrow, the same one its To Do band shows (daily-work-items.js keeps the key). */
    function addTopFor(id) { try { return window.PicassoViewState.get('echo.dw.items.addTop.' + id) === '1'; } catch (x) { return false; } }
    function addDirHtml(id) {
        var top = addTopFor(id);
        var tip = top ? 'New items go to the TOP of their list (tap to add them at the bottom instead)'
                      : 'New items go to the bottom of their list (tap to add them at the top instead)';
        return '<button type="button" class="dw-hact dwi-add-dir' + (top ? ' top' : '') + '" data-add-dir="' + id + '" title="' + tip +
            '" aria-label="' + tip + '" data-testid="dw-head-add-dir">' + (top ? '&#8593;' : '&#8595;') + '</button>';
    }

    /** Story 6936: the note a checklist tick wrote ("Done: <item>"). */
    function isDoneNote(n) { return !!(n.itemId && /^Done: /.test(n.text || '')); }

    // Story 6949: each note rolled up to its label (Tony: "Notes need a label and then rollup to just the label"),
    // with its Edit and Delete; a tap on the label rolls it down. Two or more notes get Open all / Fold all.
    function notesHtml(list, showDay) {
        if (!list || !list.length) return '';
        return '<div class="dw-part-head">Notes <span class="dw-sub">(' + list.length + ')</span>' +
                // Story 7127: the Fold All icon, never the words
                (list.length > 1 ? ' <button type="button" class="dw-notes-all" data-notes-all data-fold-next="open" title="Open every note here" aria-label="Open every note here" data-testid="dw-notes-all">&#9662;&#9662;</button>' : '') + '</div>' +
            '<div class="dw-timeline" data-testid="dw-entry-notes">' + list.map(function (n) {
            return '<div class="dw-tnote" data-testid="dw-entry-note">' + window.DWNotes.foldHtml(n, { day: showDay }) + '</div>';
        }).join('') + '</div>';
    }

    /**
     * One story card. key = its remembered open state; side = what the head shows left of the title
     * (a time in the Days view, the last activity in the Stories view); body = what shows rolled down.
     */
    /** Story 6936: every story has a number, W-142 (its id). */
    function numberOf(e) { return 'W-' + e.id; }
    function isResolved(e) { return !!e.resolvedDate; }
    /** Leonardo Story 7101: a deleted story (it shows only under Deleted, with Restore). */
    function isDeleted(e) { return !!e.deletedOn; }
    function restoreHtml(e, cls, testid) {
        return '<button type="button" class="' + cls + '" data-restore="' + e.id + '" title="Bring the story back, with everything under it" data-testid="' + testid + '">' +
            (cls === 'dw-act' ? '<span class="dw-act-ico">&#8634;</span>Restore' : '&#8634;<span>Restore</span>') + '</button>';
    }
    /** Ready = it has a checklist, every item is done or skipped, and it is not resolved yet. */
    function isReady(e) { return !isResolved(e) && e.itemCount > 0 && e.itemOpenCount === 0; }

    function cardHtml(e, key, side, body, open, badge) {
        var t = titleOf(e);
        var progress = e.itemCount ? (e.itemCount - e.itemOpenCount) + '/' + e.itemCount : '';
        return '<div class="dw-entry' + (e.followUp ? ' follow' : '') + (isResolved(e) ? ' resolved' : '') + (isDeleted(e) ? ' deleted' : '') + (open ? '' : ' is-folded') +
                '" data-id="' + e.id + '" data-key="' + esc(key) + '" data-testid="dw-entry">' +
            '<div class="dw-fold-head dw-entry-head" data-testid="dw-entry-head" role="button" tabindex="0" aria-expanded="' + (open ? 'true' : 'false') + '">' +
                '<span class="dw-chev" aria-hidden="true">&#9662;</span>' +
                '<span class="dw-time">' + side + '</span>' +
                '<span class="dw-num" data-testid="dw-entry-number">' + numberOf(e) + '</span>' +
                // Leonardo Story 7101: the status button (Open, In Progress, Done, Closed) in place of the resolved tick
                (isDeleted(e) ? '' : window.DWStatus.html(e, 'dw-entry-status')) +
                // Story 6949 (Tony: "I also need a quick way to go into a story"): the title opens its own page.
                '<a class="dw-title' + (t.untitled ? ' untitled' : '') + '" href="/daily-work/story.html?id=' + e.id + '" title="Open the story" data-testid="dw-entry-title">' + esc(t.text) + '</a>' +
                (isReady(e) ? '<span class="dw-ready" data-testid="dw-entry-ready" title="Every action item is done: resolve it when you are ready">All done</span>' : '') +   // Story 6981
                (progress && !isReady(e) ? '<span class="dw-progress" data-testid="dw-entry-progress" title="Action items done">' + progress + '</span>' : '') +
                (badge ? '<span class="dw-badge" data-testid="dw-entry-badge">' + esc(badge) + '</span>' : '') +
                (e.followUp ? '<span class="dw-mark" title="Needs a follow-up">&#9873;</span>' : '') +
                // Story 6949 (Tony: "I don't see a way to edit, resolve, etc. stories anymore"): the story's own actions
                // are on its title line, so a rolled-up story still has them.
                (isDeleted(e) ? '<span class="dw-head-acts">' + restoreHtml(e, 'dw-hact', 'dw-head-restore') + '</span>' :   // Leonardo Story 7101
                '<span class="dw-head-acts">' +
                    addDirHtml(e.id) +   // Story 6949: new items at the top or the bottom (the story's remembered arrow)
                    '<a class="dw-hact" href="/daily-work/story.html?id=' + e.id + '" title="Open the story on its own page" data-testid="dw-head-open">&#128196;<span>Open</span></a>' +
                    '<button type="button" class="dw-hact" data-edit="' + e.id + '" title="Edit the story" data-testid="dw-head-edit">&#9998;<span>Edit</span></button>' +
                    window.DWCopy.button(e.id, t.untitled ? '' : t.text, 'dw-head-copy') +   // Story 7014
                    (isResolved(e)
                        ? '<button type="button" class="dw-hact" data-reopen="' + e.id + '" title="Reopen the story" data-testid="dw-head-reopen">&#8634;<span>Reopen</span></button>'
                        : '<button type="button" class="dw-hact resolve' + (isReady(e) ? ' ready' : '') + '" data-resolve="' + e.id + '" title="Resolve the story" data-testid="dw-head-resolve">&#10003;<span>Resolve</span></button>') +
                '</span>') +
            '</div>' +
            '<div class="dw-entry-body">' +
                '<div class="dw-main">' + body + '</div>' +
                // Story 6936 (Tony, 2026-12-04: "the buttons ... are all scrunched up on the right"): a toolbar
                // under the story -- adding on the left, the story's own actions on the right.
                (isDeleted(e) ? '<div class="dw-acts" data-testid="dw-entry-actions"><div class="dw-acts-add"></div><div class="dw-acts-own">' +   // Leonardo Story 7101
                    restoreHtml(e, 'dw-act', 'dw-entry-restore') + '</div></div>' :
                '<div class="dw-acts" data-testid="dw-entry-actions">' +
                    '<div class="dw-acts-add">' +
                        '<button type="button" class="dw-act" data-note="' + e.id + '" data-testid="dw-entry-add-note"><span class="dw-act-ico">&#128221;</span>Note</button>' +
                        '<button type="button" class="dw-act" data-cl="add-item" data-entry="' + e.id + '" data-testid="dw-entry-add-item"><span class="dw-act-ico">&#9745;</span>Item</button>' +
                        '<button type="button" class="dw-act dw-flag' + (e.followUp ? ' on' : '') + '" data-flag="' + e.id + '" data-testid="dw-entry-flag"' +
                            ' title="' + (e.followUp ? 'Needs a follow-up. Tap when it is dealt with.' : 'Tap to mark it as needing a follow-up.') + '">' +
                            '<span class="dw-act-ico">' + (e.followUp ? '&#9873;' : '&#9872;') + '</span>Follow up</button>' +
                    '</div>' +
                    '<div class="dw-acts-own">' +
                        '<a class="dw-act" href="/daily-work/story.html?id=' + e.id + '" data-testid="dw-entry-open" title="Open the story on its own page"><span class="dw-act-ico">&#128196;</span>Open</a>' +
                        '<button type="button" class="dw-act" data-view-entry="' + e.id + '" data-testid="dw-entry-view"><span class="dw-act-ico">&#128065;</span>View</button>' +
                        '<button type="button" class="dw-act" data-edit="' + e.id + '" data-testid="dw-entry-edit"><span class="dw-act-ico">&#9998;</span>Edit</button>' +
                        (isResolved(e)
                            ? '<button type="button" class="dw-act" data-reopen="' + e.id + '" data-testid="dw-entry-reopen"><span class="dw-act-ico">&#8634;</span>Reopen</button>'
                            : '<button type="button" class="dw-act resolve' + (isReady(e) ? ' ready' : '') + '" data-resolve="' + e.id + '" data-testid="dw-entry-resolve"><span class="dw-act-ico">&#10003;</span>Resolve</button>') +
                    '</div>' +
                '</div>') +
            '</div>' +
        '</div>';
    }

    function storyBody(e) {
        var d = parseLocal(e.workDate);
        return '<div class="dw-started">Started ' + (d ? esc(dayLabel(d) + ', ' + clock(d)) : '') + '</div>' +
            (e.workDone ? '<div class="dw-what sl-md" data-testid="dw-entry-what">' + md(e.workDone) + '</div>' : '') +
            (isResolved(e) ? '<div class="dw-resolution" data-testid="dw-entry-resolution">&#10003; Resolved ' +
                esc(shortDay(isoDay(parseLocal(e.resolvedDate)))) + (e.resolution ? ': ' + esc(e.resolution) : '') + '</div>' : '') +
            (isDeleted(e) ? '<div class="dw-deleted-note" data-testid="dw-entry-deleted">Deleted ' + esc(shortDay(isoDay(parseLocal(e.deletedOn)))) + '. Restore brings it back with its notes, items, files and links.</div>' : '') +   // 7101
            metaHtml(e) + linksHtml(e) + window.DWChecklist.html(e) + notesHtml(mNotesByEntry[e.id], true);
    }

    function dayItemHtml(g, it, opened) {
        var e = it.entry, d = parseLocal(e.workDate);
        var key = 'd' + g.key + '-' + e.id;
        var body = (it.started
                ? '<div class="dw-started">Started this day</div>' +
                  (e.workDone ? '<div class="dw-what sl-md" data-testid="dw-entry-what">' + md(e.workDone) + '</div>' : '')
                : '<div class="dw-started">Started ' + (d ? esc(shortDay(isoDay(d))) : '') + '</div>') +
            metaHtml(e) + linksHtml(e) + window.DWChecklist.html(e) + notesHtml(it.notes, false);
        var side = it.started && d ? esc(clock(d)) : 'note';
        var badge = it.notes.length ? it.notes.length + (it.notes.length === 1 ? ' note' : ' notes') : '';
        return cardHtml(e, key, side, body, opened.indexOf(key) >= 0, badge);
    }

    /** Leonardo Story 7114: a day's meetings, held (work done that day), above its stories. */
    function dayMeetingsHtml(g) {
        var list = g.meetings || [];
        if (!list.length || !window.DWMeetings) return '';
        return '<div class="dw-day-meetings" data-testid="dw-day-meetings"><div class="dw-day-meetings-head">Meetings</div>' +
            list.map(function (m) { return window.DWMeetings.lineHtml(m, { testid: 'dw-day-meeting' }); }).join('') + '</div>';
    }

    function render(flashId) {
        var f = filterNow();
        var opened = listOf(KEY_OPEN);
        var n = mEntries.length;
        var dayMeetings = f.view === 'days' ? mDayMeetings.length : 0;   // Leonardo Story 7114
        $('dwCount').textContent = n ? '(' + n + (n === 1 ? ' story' : ' stories') + ')' : '';
        if (!n && !dayMeetings) {
            $('dwList').innerHTML = '<div class="dw-empty" data-testid="dw-empty">' +
                (f.q || f.followUp ? 'Nothing matches.' : (f.queue ? 'No open stories. + Log work or + New Story starts one.'
                    : 'Nothing logged for ' + esc(f.span.label) + '.')) + '</div>';
            $('statusBar').textContent = 'Echo | Daily Work';
            paintFoldAll();
            return;
        }
        if (f.view === 'days') {
            var folded = listOf(KEY_DAYS);
            var groups = groupByDay();
            if (mDaysFreshFold) {   // Story 6949: all folded but today
                mDaysFreshFold = false;
                var todayKey = isoDay(new Date());
                folded = groups.map(function (g) { return g.key; }).filter(function (k) { return k !== todayKey; });
                setListOf(KEY_DAYS, folded, MAX_FOLDED_DAYS);
            }
            if (flashId) {
                groups.forEach(function (g) {
                    var key = 'd' + g.key + '-' + flashId;
                    if (g.byId[flashId] && opened.indexOf(key) < 0) opened.push(key);
                });
                setListOf(KEY_OPEN, opened, MAX_OPEN);
            }
            $('dwList').innerHTML = groups.length ? groups.map(function (g) {
                var isFolded = folded.indexOf(g.key) >= 0;
                var started = g.items.filter(function (it) { return it.started; }).length;
                var noted = g.items.reduce(function (s, it) { return s + it.notes.length; }, 0);
                var bits = g.items.length ? [g.items.length + (g.items.length === 1 ? ' story' : ' stories')] : [];
                if (started) bits.push(started + ' started');
                if (noted) bits.push(noted + (noted === 1 ? ' note' : ' notes'));
                var gm = g.meetings || [];   // Leonardo Story 7114
                if (gm.length) bits.push(gm.length + (gm.length === 1 ? ' meeting' : ' meetings'));
                return '<div class="dw-day' + (isFolded ? ' is-folded' : '') + '" data-day="' + g.key + '" data-testid="dw-day">' +
                    '<div class="dw-fold-head" data-testid="dw-day-head">' + esc(dayLabel(g.date)) +
                        ' <span class="dw-sub">' + esc(bits.join(', ')) + '</span>' +
                        '<span class="dw-chev" aria-hidden="true">&#9662;</span></div>' +
                    '<div class="dw-fold-body">' + dayMeetingsHtml(g) + g.items.map(function (it) { return dayItemHtml(g, it, opened); }).join('') + '</div>' +
                '</div>';
            }).join('') : '<div class="dw-empty" data-testid="dw-empty">Nothing logged for ' + esc(f.span.label) + '.</div>';
        } else {
            if (flashId && opened.indexOf(String(flashId)) < 0) { opened.push(String(flashId)); setListOf(KEY_OPEN, opened, MAX_OPEN); }
            $('dwList').innerHTML = mEntries.map(function (e) {
                var last = parseLocal(e.lastActivity || e.workDate);
                var side = last ? esc(shortDay(isoDay(last))) : '';
                var badge = e.noteCount ? e.noteCount + (e.noteCount === 1 ? ' note' : ' notes') : '';
                return cardHtml(e, String(e.id), side, storyBody(e), opened.indexOf(String(e.id)) >= 0, badge);
            }).join('');
        }
        var follow = mEntries.filter(function (e) { return e.followUp; }).length;
        $('statusBar').textContent = n + (n === 1 ? ' story' : ' stories') + (n >= 500 ? ' (the newest 500)' : '') +
            (follow ? ' | ' + follow + ' to follow up' : '');
        paintFoldAll();
        if (flashId) {
            var row = document.querySelector('.dw-entry[data-id="' + flashId + '"]');
            if (row) {
                var day = row.closest('.dw-day');
                if (day && day.classList.contains('is-folded')) toggleDay(day, false);
                row.scrollIntoView({ block: 'nearest' });
            }
        }
    }

    function toggleDay(day, folded) {
        var key = day.getAttribute('data-day');
        day.classList.toggle('is-folded', folded);
        var list = listOf(KEY_DAYS).filter(function (k) { return k !== key; });
        if (folded) list.push(key);
        setListOf(KEY_DAYS, list, MAX_FOLDED_DAYS);
        paintFoldAll();
    }

    function toggleEntry(row, folded) {
        var key = row.getAttribute('data-key');
        row.classList.toggle('is-folded', folded);
        var head = row.querySelector('.dw-entry-head');
        if (head) head.setAttribute('aria-expanded', folded ? 'false' : 'true');
        var list = listOf(KEY_OPEN).filter(function (k) { return k !== key; });
        if (!folded) list.push(key);
        setListOf(KEY_OPEN, list, MAX_OPEN);
        paintFoldAll();
    }

    /**
     * What the next Fold All tap does. Days view (house rule, three levels): 'days' (open the days,
     * stories rolled up), 'all', 'fold'. Stories view (one level): 'all' or 'fold'.
     */
    function nextFoldStep() {
        var days = Array.prototype.slice.call(document.querySelectorAll('.dw-day'));
        var rows = Array.prototype.slice.call(document.querySelectorAll('.dw-entry'));
        var allRowsOpen = rows.every(function (r) { return !r.classList.contains('is-folded'); });
        if (!days.length) return allRowsOpen ? 'fold' : 'all';
        var anyDayOpen = days.some(function (d) { return !d.classList.contains('is-folded'); });
        if (!anyDayOpen) return 'days';
        var allDaysOpen = days.every(function (d) { return !d.classList.contains('is-folded'); });
        return allDaysOpen && allRowsOpen ? 'fold' : 'all';
    }

    function paintFoldAll() {
        var btn = $('btnFoldAll');
        btn.hidden = !document.querySelector('.dw-entry');
        var s = nextFoldStep();
        // Story 7049 (Tony: "stories tab in Daily Work needs a rollup icon on header that is just like the one on to
        // ToDo tab"): the To Do tab's double wedge (daily-work-items.js foldToggleHtml), saying what the next tap does.
        var look = s === 'days' ? { sym: '&#9662;', tip: 'Open the days (their stories stay folded)' }
                 : s === 'all' ? { sym: '&#9662;&#9662;', tip: 'Open everything' }
                 : { sym: '&#9656;&#9656;', tip: 'Fold everything to one line' };
        btn.innerHTML = look.sym;
        btn.classList.add('dwi-foldall');
        btn.title = look.tip;
        btn.setAttribute('aria-label', look.tip);
    }

    function foldAll() {
        var s = nextFoldStep();
        var days = Array.prototype.slice.call(document.querySelectorAll('.dw-day'));
        var rows = Array.prototype.slice.call(document.querySelectorAll('.dw-entry'));
        var dayList = listOf(KEY_DAYS);
        days.forEach(function (d) {
            var key = d.getAttribute('data-day');
            d.classList.toggle('is-folded', s === 'fold');
            dayList = dayList.filter(function (k) { return k !== key; });
            if (s === 'fold') dayList.push(key);
        });
        setListOf(KEY_DAYS, dayList, MAX_FOLDED_DAYS);
        var openList = listOf(KEY_OPEN);
        rows.forEach(function (r) {
            var key = r.getAttribute('data-key');
            var open = s === 'all';
            r.classList.toggle('is-folded', !open);
            var head = r.querySelector('.dw-entry-head');
            if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
            openList = openList.filter(function (k) { return k !== key; });
            if (open) openList.push(key);
        });
        setListOf(KEY_OPEN, openList, MAX_OPEN);
        paintFoldAll();
    }

    async function toggleFollowUp(id) {
        var e = mEntries.filter(function (x) { return x.id === id; })[0];
        if (!e) return;
        var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + id + '/follow-up', { followUp: !e.followUp }, 'PUT');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The follow-up flag was not changed.')); return; }
        var top = $('dwBody').scrollTop;
        await loadList();
        $('dwBody').scrollTop = top;   // a tap in place never moves the page
    }

    /** Story 6949: a note's Edit or Delete on a card. The card's note may be cut short, so the full note is read first. */
    async function noteToolFromList(btn) {
        var card = btn.closest('.dw-entry'), entryId = card ? +card.getAttribute('data-id') : 0;
        var noteId = +(btn.getAttribute('data-note-edit') || btn.getAttribute('data-note-delete'));
        var r = await window.LWAuth.apiGet('/api/daily-work/entries/' + entryId);
        var n = r && r.ok && r.data ? (r.data.noteItems || []).filter(function (x) { return x.id === noteId; })[0] : null;
        if (!n) { await window.Picasso.error(fail(r, 'That note is no longer in Echo.')); await loadList(); return; }
        var after = async function () { var top = $('dwBody').scrollTop; await loadList(); $('dwBody').scrollTop = top; };
        if (btn.hasAttribute('data-note-delete')) window.DWNotes.remove(n, { onDone: after });
        else window.DWNotes.edit(n, { storyLabel: numberOf(r.data) + ' ' + titleOf(r.data).text, onDone: after });
    }

    async function viewEntry(id) {
        var r = await window.LWAuth.apiGet('/api/daily-work/entries/' + id);
        if (!r || !r.ok || !r.data) { await window.Picasso.error(fail(r, 'Could not open that story.')); return; }
        var e = r.data, d = parseLocal(e.workDate);
        var notes = window.DWNotes.viewHtml(e.noteItems);   // Story 6949: each note rolled up to its label
        var checklist = window.DWChecklist.printHtml(e.id, esc, e.items || []);
        window.LWED.showRecordView({
            badge: 'Daily Work story ' + numberOf(e),
            title: titleOf(e).text,
            fields: [
                { label: 'Story', value: numberOf(e) + (isResolved(e) ? ', resolved ' + shortDay(isoDay(parseLocal(e.resolvedDate))) +
                    (e.resolution ? ': ' + e.resolution : '') : ', open') },
                { label: 'Started', value: d ? dayLabel(d) + ', ' + clock(d) : '' },
                { label: 'Action Items', type: 'html', html: checklist },   // Story 6981: was 'Checklist'
                { label: 'Title', value: e.title || '' },
                { label: 'Description', type: 'html', html: e.workDone ? mdPrint(e.workDone) : '' },   // Story 6958; Story 7019: was What I did
                { label: 'Notes', type: 'html', html: notes },
                { label: 'Web links', type: 'html', html: linksOf(e).map(function (l) { return linkHtml(l.url, l.name || l.url); }).join('<br>') },
                { label: 'Who for', value: (e.contacts || []).map(function (c) { return c.name; }).join(', ') },
                { label: 'Assignee', value: e.assigneeName || '' },   // Story 7094
                { label: 'Team', value: e.teamName || '' },
                { label: 'Kind of work', value: e.kindName || '' },
                { label: 'Jira', type: 'html', html: storyHtml(e.storyRef) },
                { label: 'Needs a follow-up', type: 'checkbox', value: !!e.followUp }
            ],
            onEdit: function () { startEdit(e.id); },
            onOpen: function () { window.location.href = '/daily-work/story.html?id=' + e.id; }   // Story 6947
        });
    }

    // ---- Story 6936: the checklist's host, Resolve and Log work ------------------------------

    /** Reload the list and keep the element named by anchorSel where it was on the screen. */
    async function reloadKeepSpot(entryId, anchorSel) {
        var body = $('dwBody');
        var el = anchorSel ? document.querySelector(anchorSel) : null;
        var top = el ? el.getBoundingClientRect().top : null;
        var scroll = body.scrollTop;
        await loadList();
        var after = anchorSel ? document.querySelector(anchorSel) : null;
        if (after && top != null) body.scrollTop += after.getBoundingClientRect().top - top;
        else body.scrollTop = scroll;
    }

    function entryById(id) { return mEntries.filter(function (x) { return x.id === id; })[0] || null; }

    function entryTitle(id) {
        var e = entryById(id);
        var t = e ? numberOf(e) + ' ' + titleOf(e).text : 'W-' + id;
        return t.length > 80 ? t.slice(0, 77) + '...' : t;
    }

    window.DWChecklist.setHost({
        reload: reloadKeepSpot,
        repaint: function (entryId) {
            var scroll = $('dwBody').scrollTop;
            render();
            $('dwBody').scrollTop = scroll;
        },
        esc: esc,
        shortDay: shortDay,
        today: function () { return isoDay(new Date()); },
        fail: fail,
        notesOf: function (entryId) { return mNotesByEntry[entryId] || []; },
        entryTitle: entryTitle
    });

    /** Resolve: one tap, with an optional line on how it ended (Tony, 2026-12-04). */
    async function resolveEntry(id) {
        if (!(await window.DWSheet.confirmOpenItems(id, entryTitle(id)))) return;   // Story 6949: ask first when items are open
        var e = entryById(id) || { id: id, itemOpenCount: 0 };   // Story 6947: the To Do tab and the story page have no list row
        var open = e.itemOpenCount || 0;
        window.DWSheet.open({
            badge: 'Resolve',
            title: 'Resolve ' + entryTitle(id) + '?',
            html: (open ? '<div class="dw-nm-hint" data-testid="dw-resolve-open-items">' + open +
                    (open === 1 ? ' action item is' : ' action items are') + ' still open. They stay as they are.</div>' : '') +   // Story 6981
                '<label class="dw-nm-label" for="dwResLine">How it ended (optional)</label>' +
                '<input type="text" id="dwResLine" class="dw-nm-input" maxlength="400" autocomplete="off" data-testid="dw-resolve-line"' +
                ' placeholder="Shipped, handed to QA, not needed ...">',
            onOpen: function (sh) { sh.querySelector('#dwResLine').focus(); },
            onSave: async function (sh, warn) {
                var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + id + '/resolved',
                    { resolved: true, resolution: sh.querySelector('#dwResLine').value.trim() || null }, 'PUT');
                if (!r || !r.ok) { warn(fail(r, 'The story was not resolved.')); return false; }
                await reloadKeepSpot(id, null);
                return true;
            }
        });
    }

    /** Leonardo Story 7101: bring a deleted story back (it leaves Deleted and is on its lists again). */
    async function restoreEntry(id) {
        var ok = await window.Picasso.yesNo('Restore ' + entryTitle(id) + '? It comes back with its notes, items, files and links.', { title: 'Restore' });
        if (!ok) return;
        var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + id + '/restore', null, 'POST');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The story was not restored.')); return; }
        await loadList();
    }

    async function reopenEntry(id) {
        var ok = await window.Picasso.yesNo('Reopen ' + entryTitle(id) + '? It goes back on the Open list.', { title: 'Reopen' });
        if (!ok) return;
        var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + id + '/resolved', { resolved: false }, 'PUT');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The story was not reopened.')); return; }
        await reloadKeepSpot(id, '.dw-entry[data-id="' + id + '"]');
    }

    /**
     * + Log work: the quickest way in. Pick the story (an open one, or + Add a new one by typing its
     * title), say what you did, and Save: it is a dated note on that story. Tony: "so I can say new
     * story or work on an existing story".
     */
    async function logWork() {
        var r = await window.LWAuth.apiGet('/api/daily-work/entries?status=open&top=500');
        if (!r || !r.ok || !Array.isArray(r.data)) { await window.Picasso.error(fail(r, 'Could not read the open stories.')); return; }
        var stories = r.data;
        function opts(list) {
            return '<option value=""></option>' + list.map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.name) + '</option>'; }).join('');
        }
        window.DWSheet.open({
            badge: 'Log work',
            title: 'Log work on a story',
            html: '<label class="dw-nm-label" for="dwLwStory">Story</label>' +
                '<select id="dwLwStory" data-testid="dw-log-story" data-ps-add="Add new story" data-ps-placeholder="Pick a story, or type to find one">' +
                    '<option value=""></option>' +
                    stories.map(function (e) { return '<option value="' + e.id + '">' + esc(numberOf(e) + ' ' + titleOf(e).text) + '</option>'; }).join('') +
                '</select>' +
                // Story 6999: + Add new story makes the story right here (Tony: "It does not really add the story"). It used to
                // close this sheet and open the story form, where the work went into What did you do? and not into a note,
                // and the day was lost. A story still needs Who for, Team and Kind of work (Story 6949), so they show here.
                '<div class="dw-lw-new" id="dwLwNew" data-testid="dw-log-new" hidden>' +
                    '<div class="dw-lw-new-head"><span class="dw-lw-new-badge">New story</span>' +
                        '<button type="button" class="dw-linkbtn" id="dwLwPickOld" data-testid="dw-log-new-cancel">Pick a story I have instead</button></div>' +
                    '<label class="dw-nm-label" for="dwLwTitle">Title</label>' +
                    '<input type="text" id="dwLwTitle" class="dw-nm-input" maxlength="200" autocomplete="off" data-testid="dw-log-new-title">' +
                    '<div class="dw-lw-new-row">' +
                        '<div><label class="dw-nm-label" for="dwLwContact">Who for <span class="dw-req">*</span></label>' +
                            '<select id="dwLwContact" data-testid="dw-log-new-contact" data-ps-add="Add contact" data-ps-placeholder="Pick a contact">' + opts(mLookups.contacts) + '</select></div>' +
                        '<div><label class="dw-nm-label" for="dwLwTeam">Team <span class="dw-req">*</span></label>' +
                            '<select id="dwLwTeam" data-testid="dw-log-new-team" data-ps-add="Add team" data-ps-placeholder="Pick a team">' + opts(mLookups.teams) + '</select></div>' +
                        '<div><label class="dw-nm-label" for="dwLwKind">Kind of work <span class="dw-req">*</span></label>' +
                            '<select id="dwLwKind" data-testid="dw-log-new-kind" data-ps-add="Add kind" data-ps-placeholder="Pick a kind">' + opts(mLookups.kinds) + '</select></div>' +
                    '</div>' +
                '</div>' +
                '<label class="dw-nm-label" for="dwLwDay">Day</label>' +
                '<input type="date" id="dwLwDay" class="dw-nm-date" data-testid="dw-log-day" value="' + isoDay(new Date()) + '">' +
                window.DWNotes.labelFieldHtml('dwLwLabel', '') +   // Story 6999: the same Label box every note window has
                '<label class="dw-nm-label" for="dwLwText">What did you do?</label>' +
                '<textarea id="dwLwText" class="dw-nm-text" rows="6" data-testid="dw-log-text" placeholder="What you did on it"></textarea>',
            onOpen: function (sh) {
                var sel = sh.querySelector('#dwLwStory');
                var box = sh.querySelector('#dwLwNew');
                var team = sh.querySelector('#dwLwTeam'), kind = sh.querySelector('#dwLwKind'), who = sh.querySelector('#dwLwContact');
                refreshSelect(sel);
                function showNew(on) {
                    box.hidden = !on;
                    if (on) { [who, team, kind].forEach(refreshSelect); }
                }
                sel.addEventListener('ps-add', function (ev) {
                    sel.value = '';
                    refreshSelect(sel);
                    showNew(true);
                    var t = sh.querySelector('#dwLwTitle');
                    t.value = String((ev.detail && ev.detail.text) || '').trim();
                    window.DWSheet.warn('');
                    (t.value ? who : t).focus();
                });
                sel.addEventListener('change', function () { if (sel.value) showNew(false); });
                sh.querySelector('#dwLwPickOld').addEventListener('click', function () { showNew(false); });
                // A contact brings its team when none is picked yet (as the story form does).
                who.addEventListener('change', function () {
                    var c = contactById(+who.value);
                    if (c && c.teamId && !team.value) { team.value = String(c.teamId); refreshSelect(team); }
                });
                async function added(s, k, ev) {
                    var x = await addNamed(k, ev.detail && ev.detail.text, team.value ? +team.value : null);
                    if (!x) return;
                    window.PicassoSelect.addOption(s, x.id, x.name);
                    s.value = String(x.id);
                    refreshSelect(s);
                    s.dispatchEvent(new Event('change', { bubbles: true }));
                }
                who.addEventListener('ps-add', function (ev) { added(who, 'contacts', ev); });
                team.addEventListener('ps-add', function (ev) { added(team, 'teams', ev); });
                kind.addEventListener('ps-add', function (ev) { added(kind, 'kinds', ev); });
            },
            onSave: async function (sh, warn) {
                var isNew = !sh.querySelector('#dwLwNew').hidden;
                var id = +sh.querySelector('#dwLwStory').value;
                var text = sh.querySelector('#dwLwText').value.trim();
                var day = sh.querySelector('#dwLwDay').value;
                var label = sh.querySelector('#dwLwLabel').value.trim();
                if (!isNew && !id) { warn('Pick the story, or type a new one and + Add new story.'); return false; }
                if (!text) { warn('Say what you did.'); sh.querySelector('#dwLwText').focus(); return false; }
                if (!day) { warn('Give it the day.'); return false; }
                if (isNew) {
                    var title = sh.querySelector('#dwLwTitle').value.trim();
                    var who = +sh.querySelector('#dwLwContact').value, team = +sh.querySelector('#dwLwTeam').value, kind = +sh.querySelector('#dwLwKind').value;
                    var missing = [];
                    if (!title) missing.push('a title');
                    if (!who) missing.push('Who for');
                    if (!team) missing.push('Team');
                    if (!kind) missing.push('Kind of work');
                    if (missing.length) {
                        warn('The new story needs ' + (missing.length === 1 ? missing[0] : missing.slice(0, -1).join(', ') + ' and ' + missing[missing.length - 1]) + '.');
                        return false;
                    }
                    // One save: the story and the work as its first dated note, in the story proc's one transaction.
                    var rs = await window.LWAuth.apiPost('/api/daily-work/entries', {
                        workDate: null, title: title, workDone: '', storyRef: '', teamId: team, kindId: kind, minutesSpent: null,
                        followUp: false, contactIds: [who], webLinks: [], noteItems: [{ id: null, noteDate: day, text: text, label: label }]
                    }, 'POST');
                    if (!rs || !rs.ok) { warn(fail(rs, 'The story was not made.')); return false; }
                    await loadLookups();   // the save may have given the contact its team
                    await loadList(rs.data && rs.data.id);
                    return true;
                }
                var rn = await window.LWAuth.apiPost('/api/daily-work/entries/' + id + '/notes', { noteDate: day, text: text, label: label }, 'POST');
                if (!rn || !rn.ok) { warn(fail(rn, 'The work was not logged.')); return false; }
                await loadList(id);
                return true;
            }
        });
        if (stories.length === 0) window.DWSheet.warn('No open stories yet: type a title in the Story box and + Add new story.');
    }

    // ---- print: a clean report of exactly what the filters show ---------------------------

    var CELL = 'style="vertical-align:top;border-bottom:1px solid #ddd;padding:3px 4px"';
    var TH = 'style="text-align:left;border-bottom:1px solid #999;padding:3px 4px"';

    function printNotes(list, showDay) {
        return (list || []).map(function (n) {
            return '<div style="margin-top:3px">' + (showDay ? '<b>' + esc(shortDay(n.noteDate)) + ':</b> ' : '') +
                window.DWNotes.printHtml(n) + (n.cut ? '...' : '') + '</div>';   // Story 6949: its own label, in bold
        }).join('');
    }
    function printRefs(e) {
        var refs = [];
        if (e.storyRef) refs.push('Jira ' + esc(e.storyRef));
        linksOf(e).forEach(function (l) { refs.push(esc(l.name || linkLabel(l.url))); });
        return refs.join('<br>');
    }
    function printWho(e) {
        return esc([(e.contacts || []).map(function (c) { return c.name; }).join(', '), e.teamName, e.kindName]
            .filter(Boolean).join(' | '));
    }
    function tableHead(cols) {
        return '<table style="width:100%;border-collapse:collapse;font-size:9.5pt"><thead><tr>' +
            cols.map(function (h) { return '<th ' + TH + '>' + h + '</th>'; }).join('') + '</tr></thead><tbody>';
    }

    /** The report as HTML (also what the probe reads). */
    function reportHtml() {
        var f = filterNow();
        var what = f.view === 'days' ? ['Days', f.span.label]
            : (f.queue ? ['Open stories'] : [(f.status === 'resolved' ? 'Resolved stories' : 'All stories'), f.span.label]);
        if (f.q) what.push('matching "' + f.q + '"');
        if (f.followUp) what.push('follow-ups only');
        var html = '<h1>Daily Work</h1><p>' + esc(what.join(' | ')) + ' | ' + mEntries.length +
            (mEntries.length === 1 ? ' story' : ' stories') + ' | printed ' + esc(usDate(new Date()) + ' ' + clock(new Date())) + '</p>';
        if (!mEntries.length && !(f.view === 'days' && mDayMeetings.length)) return html + '<p>Nothing to show.</p>';
        if (f.view === 'days') {
            groupByDay().forEach(function (g) {
                var gm = g.meetings || [];   // Leonardo Story 7114: the day's meetings, then its stories
                html += '<h2>' + esc(dayLabel(g.date)) + ' (' + [g.items.length ? g.items.length + (g.items.length === 1 ? ' story' : ' stories') : '',
                        gm.length ? gm.length + (gm.length === 1 ? ' meeting' : ' meetings') : ''].filter(Boolean).join(', ') + ')</h2>' +
                    (gm.length ? '<p style="margin:2px 0"><b>Meetings</b></p>' + gm.map(function (m) { return window.DWMeetings.printLine(m); }).join('') : '');
                if (!g.items.length) return;
                html +=
                    tableHead(['Story', 'What I did that day', 'Who / team / kind', 'Jira / links']) +
                    g.items.map(function (it) {
                        var e = it.entry, d = parseLocal(e.workDate);
                        var did = (it.started ? '<i>Started ' + (d ? esc(clock(d)) : '') + '</i>' + (e.workDone ? mdPrint(e.workDone) : '') : '') +
                            printNotes(it.notes, false);
                        return '<tr><td ' + CELL + '><b>' + numberOf(e) + ' ' + esc(titleOf(e).text) + '</b>' + (e.followUp ? ' (follow up)' : '') + '</td>' +
                            '<td ' + CELL + '>' + did + '</td><td ' + CELL + '>' + printWho(e) + '</td><td ' + CELL + '>' + printRefs(e) + '</td></tr>';
                    }).join('') + '</tbody></table>';
            });
            return html;
        }
        return html + tableHead(['Story', 'What I did, and the notes', 'Who / team / kind', 'Jira / links']) +
            mEntries.map(function (e) {
                var d = parseLocal(e.workDate), last = parseLocal(e.lastActivity || e.workDate);
                var cl = window.DWChecklist.printHtml(e.id, esc);
                return '<tr><td ' + CELL + '><b>' + numberOf(e) + ' ' + esc(titleOf(e).text) + '</b>' + (e.followUp ? ' (follow up)' : '') +
                        (isResolved(e) ? '<br><span style="color:#1E7B34">&#10003; Resolved ' + esc(usDate(parseLocal(e.resolvedDate))) +
                            (e.resolution ? ': ' + esc(e.resolution) : '') + '</span>' : '') +
                        '<br><span style="color:#555">Started ' + (d ? esc(usDate(d)) : '') +
                        (last && d && isoDay(last) !== isoDay(d) ? ', last ' + esc(usDate(last)) : '') + '</span></td>' +
                    '<td ' + CELL + '>' + (e.workDone ? mdPrint(e.workDone) : '') + (cl ? '<div style="margin:4px 0">' + cl + '</div>' : '') +
                        printNotes(mNotesByEntry[e.id], true) + '</td>' +
                    '<td ' + CELL + '>' + printWho(e) + '</td><td ' + CELL + '>' + printRefs(e) + '</td></tr>';
            }).join('') + '</tbody></table>';
    }

    function printReport() {
        if (view() === 'meetings') {   // Leonardo Story 7114: exactly what the Meetings tab shows
            $('dwReport').innerHTML = window.DWMeetings.reportHtml();
            window.Picasso.printThisPage({ selector: '#dwReport', title: 'Daily Work - Meetings' });
            return;
        }
        if (view() === 'saved') {   // Story 6961: the Saved Reports tab on paper
            $('dwReport').innerHTML = window.DWReports.savedListHtml();
            window.Picasso.printThisPage({ selector: '#dwReport', title: 'Daily Work - Saved Reports' });
            return;
        }
        if (view() === 'todo' || view() === 'reports') {   // Story 6947
            var kind = view() === 'todo' ? 'todo' : null;
            if (kind) {
                var k = window.DWReports.KINDS.filter(function (x) { return x.key === 'todo'; })[0];
                k.run(k, {}).then(function (html) {
                    $('dwReport').innerHTML = html;
                    window.Picasso.printThisPage({ selector: '#dwReport', title: 'Daily Work - To Do' });
                });
                return;
            }
            if (!window.DWReports.lastHtml()) { window.Picasso.message('Make a report first: pick one and tap Show it here.', { title: 'Reports' }); return; }
            $('dwReport').innerHTML = window.DWReports.lastHtml();
            window.Picasso.printThisPage({ selector: '#dwReport', title: 'Daily Work - report' });
            return;
        }
        $('dwReport').innerHTML = reportHtml();
        window.Picasso.printThisPage({ selector: '#dwReport', title: 'Daily Work - ' + filterNow().span.label });
    }

    // ---- wire -----------------------------------------------------------------------------

    function wire() {
        $('btnSave').addEventListener('click', function () {
            var b = $('btnSave');
            if (b.disabled) return;
            b.disabled = true;
            save().finally(function () { b.disabled = false; });
        });
        $('btnClear').addEventListener('click', cancelEdit);
        $('btnFormX').addEventListener('click', cancelEdit);
        // Story 6947: Open in its own page -- asks first when something was typed, like Cancel.
        $('btnFormOpen').addEventListener('click', async function () {
            var id = +$('btnFormOpen').getAttribute('data-id');
            if (hasTyping()) {
                var ok = await window.Picasso.yesNo('Leave without saving? The changes you made are not saved.', { title: 'Open the story' });
                if (!ok) return;
            }
            window.location.href = '/daily-work/story.html?id=' + id;
        });
        $('btnAddNew').addEventListener('click', function (e) { e.stopPropagation(); addNew(); });
        $('btnDelete').addEventListener('click', deleteEntry);
        $('btnPrint').addEventListener('click', function (e) { e.preventDefault(); printReport(); });
        $('btnFoldAll').addEventListener('click', function (e) { e.stopPropagation(); foldAll(); });
        $('btnAddNote').addEventListener('click', addNoteFromForm);   // Story 6935: the Note modal
        $('btnAddLink').addEventListener('click', addLinkRow);
        $('dwNotes').addEventListener('click', function (e) {
            var b = e.target.closest('[data-drop-note]');
            if (b) dropNote(+b.getAttribute('data-drop-note'));
        });
        $('dwLinks').addEventListener('click', function (e) {
            var b = e.target.closest('[data-drop-link]');
            if (b) dropLink(+b.getAttribute('data-drop-link'));
        });

        // Ctrl+Enter (or Cmd+Enter) saves from anywhere in the form.
        $('dwFormCard').addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('btnSave').click(); }
        });
        // Escape leaves edit mode, asking first when anything was typed. A Picasso dropdown or
        // dialog that is open takes its own Escape first.
        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape' || !mEditing || e.defaultPrevented) return;
            if (document.querySelector('.pdlg-backdrop')) return;
            e.preventDefault();
            cancelEdit();
        });

        $('fldContact').addEventListener('change', function () {
            var v = +$('fldContact').value;
            if (!v) return;
            pickContact(v);
            $('fldContact').value = '';
        });
        $('dwContactChips').addEventListener('click', function (e) {
            var b = e.target.closest('[data-unpick]');
            if (!b) return;
            var id = +b.getAttribute('data-unpick');
            mPicked = mPicked.filter(function (x) { return x !== id; });
            paintChips();
        });
        $('fldContact').addEventListener('ps-add', async function (e) {
            var c = await addNamed('contacts', e.detail && e.detail.text);
            if (!c) return;
            fillContacts();
            pickContact(c.id);
            fillAssignee($('fldAssignee').value);   // Story 7094: the new contact can be the assignee too
        });
        // Story 7094: + Add assignee makes a new contact (with no team) and picks it.
        $('fldAssignee').addEventListener('ps-add', async function (e) {
            var c = await addNamed('contacts', e.detail && e.detail.text, null);
            if (!c) return;
            fillAssignee(c.id);
            fillContacts();
        });
        $('fldTeam').addEventListener('ps-add', async function (e) {
            var t = await addNamed('teams', e.detail && e.detail.text);
            if (!t) return;
            fillTeams('');
            window.PicassoSelect.addOption($('fldTeam'), t.id, t.name);
        });
        $('fldKind').addEventListener('ps-add', async function (e) {
            var k = await addNamed('kinds', e.detail && e.detail.text);
            if (!k) return;
            fillKinds('');
            window.PicassoSelect.addOption($('fldKind'), k.id, k.name);
            paintMoreSummary();
            mirrorToContact();   // Story 6954
        });

        ['fldDate', 'fldTime'].forEach(function (id) {
            $(id).addEventListener('input', function () { mWhenTouched = true; paintWhenHint(); paintMoreSummary(); });
        });
        ['fldStory', 'fldMinutes'].forEach(function (id) { $(id).addEventListener('input', paintMoreSummary); });
        $('fldFollowUp').addEventListener('change', paintMoreSummary);
        $('fldKind').addEventListener('change', function () { paintMoreSummary(); mirrorToContact(); });   // Story 6954

        // The filters (remembered in Echo's database).
        var savedRange = vsGet(KEY_RANGE);
        $('fldRange').value = savedRange && RANGE_NAMES[savedRange] ? savedRange : 'week';
        var savedAnchor = vsGet(KEY_ANCHOR);
        $('fldAnchor').value = savedAnchor && parseLocal(savedAnchor) ? savedAnchor : isoDay(new Date());
        var savedView = vsGet(KEY_VIEW);
        setView(savedView === 'days' || savedView === 'todo' || savedView === 'reports' || savedView === 'saved' || savedView === 'meetings' ? savedView : 'stories');   // 7114: meetings
        $('btnClearFilters').addEventListener('click', clearFilters);
        var savedStatus = vsGet(KEY_STATUS);
        setStatus(savedStatus === 'resolved' || savedStatus === 'all' || savedStatus === 'deleted' ? savedStatus : 'open');   // 7101: deleted
        // Leonardo Story 7101: after a status button saves, redraw (unless another story is still waiting to save).
        window.DWStatus.onSaved = function () { if (!window.DWStatus.pending()) return loadList(); };
        Array.prototype.forEach.call(document.querySelectorAll('[data-status]'), function (b) {
            b.addEventListener('click', function () { setStatus(b.getAttribute('data-status')); rememberFilters(); loadList(); });
        });
        $('btnLogWork').addEventListener('click', function (e) { e.stopPropagation(); logWork(); });
        // Leonardo Story 7114: a meeting saved from a View sheet on the Days or To Do tab redraws that tab.
        document.addEventListener('dw-meetings-changed', function () { if (view() === 'days' || view() === 'todo') loadList(); });
        window.DWChecklist.wire($('dwList'));
        $('chkFollowUp').checked = vsGet(KEY_FOLLOW) === '1';
        refreshSelect($('fldRange'));
        Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (b) {
            b.addEventListener('click', function () { setView(b.getAttribute('data-view')); rememberFilters(); loadList(); });
        });
        $('fldRange').addEventListener('change', function () {
            if (!$('fldAnchor').value) $('fldAnchor').value = isoDay(new Date());
            rememberFilters();
            loadList();
        });
        $('fldAnchor').addEventListener('change', function () {
            if (!parseLocal($('fldAnchor').value)) return;
            var code = $('fldRange').value;
            if (code === 'today') $('fldRange').value = 'day';
            if (code === 'week') $('fldRange').value = 'aweek';
            refreshSelect($('fldRange'));
            rememberFilters();
            loadList();
        });
        $('btnPrev').addEventListener('click', function () { step(-1); });
        $('btnNext').addEventListener('click', function () { step(1); });
        $('chkFollowUp').addEventListener('change', function () { vsSet(KEY_FOLLOW, $('chkFollowUp').checked ? '1' : '0'); loadList(); });
        $('fldSearch').addEventListener('input', function () {
            clearTimeout(mSearchTimer);
            mSearchTimer = setTimeout(function () { loadList(); }, 300);
        });
        if (window.Picasso.rollup) {
            // 2026-12-10: the To Do caret in the list card's tools. Rolled up, the line says what is filtered, as To Do's does.
            var paintRolled = function (collapsed) {
                $('dwFilterSummary').hidden = !collapsed;
                $('btnTools').title = collapsed ? 'Show the filters' : 'Roll up the filters';
            };
            window.Picasso.rollup.attach({ key: KEY_TOOLS, pane: $('dwHeadTools'), toggle: $('btnTools'), onChange: paintRolled });
            paintRolled(window.Picasso.rollup.isCollapsed(KEY_TOOLS));
        }

        $('dwList').addEventListener('click', function (e) {
            if (window.DWChecklist.handleClick(e)) return;   // Story 6936: the checklist
            var t = e.target;
            var res = t.closest('[data-resolve]');
            if (res) { resolveEntry(+res.getAttribute('data-resolve')); return; }
            var reo = t.closest('[data-reopen]');
            if (reo) { reopenEntry(+reo.getAttribute('data-reopen')); return; }
            var rst = t.closest('[data-restore]');   // Leonardo Story 7101
            if (rst) { restoreEntry(+rst.getAttribute('data-restore')); return; }
            var flag = t.closest('[data-flag]');
            if (flag) { toggleFollowUp(+flag.getAttribute('data-flag')); return; }
            var dir = t.closest('[data-add-dir]');   // Story 6949: flip the story's add arrow in place
            if (dir) {
                var did = +dir.getAttribute('data-add-dir'), nowTop = !addTopFor(did);
                try { window.PicassoViewState.set('echo.dw.items.addTop.' + did, nowTop ? '1' : '0'); } catch (x) { /* next time */ }
                var tmp = document.createElement('span'); tmp.innerHTML = addDirHtml(did);
                dir.parentNode.replaceChild(tmp.firstChild, dir);
                return;
            }
            var fold = t.closest('[data-note-fold]');   // Story 6949: a tap on a note's label rolls it down
            if (fold && !t.closest('[data-note-edit], [data-note-delete]')) {
                window.DWNotes.toggle(+fold.getAttribute('data-note-fold'));
                // Story 7127: keep that story's notes icon true to what a tap does next
                var tlx = fold.closest('.dw-timeline'), headx = tlx && tlx.previousElementSibling, allx = headx && headx.querySelector('[data-notes-all]');
                if (allx) {
                    var shutx = !!tlx.querySelector('.dwn.has-more:not(.open)');
                    window.PicassoFoldAll.paint(allx, !shutx, shutx ? 'Open every note here' : 'Fold every note here');
                }
                return;
            }
            var all = t.closest('[data-notes-all]');
            if (all) {
                var tl = all.closest('.dw-part-head').nextElementSibling;
                var anyShut = !!tl.querySelector('.dwn.has-more:not(.open)');
                window.DWNotes.setAll(tl, anyShut);
                window.PicassoFoldAll.paint(all, anyShut, anyShut ? 'Fold every note here' : 'Open every note here');
                return;
            }
            var ne = t.closest('[data-note-edit], [data-note-delete]');   // Story 6949: edit or delete one note
            if (ne) { noteToolFromList(ne); return; }
            var note = t.closest('[data-note]');
            if (note) { addNoteFromList(+note.getAttribute('data-note')); return; }   // Story 6935: the Note modal
            var v = t.closest('[data-view-entry]');
            if (v) { viewEntry(+v.getAttribute('data-view-entry')); return; }
            var edit = t.closest('[data-edit]');
            if (edit) { startEdit(+edit.getAttribute('data-edit')); return; }
            if (t.closest('a')) return;   // a Jira or web link opens itself
            var entryHead = t.closest('.dw-entry-head');
            if (entryHead) { var row = entryHead.parentNode; toggleEntry(row, !row.classList.contains('is-folded')); return; }
            var head = t.closest('.dw-day > .dw-fold-head');
            if (head) { var day = head.parentNode; toggleDay(day, !day.classList.contains('is-folded')); }
        });
        $('dwList').addEventListener('keydown', function (e) {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            var entryHead = e.target.closest && e.target.closest('.dw-entry-head');
            if (!entryHead || e.target !== entryHead) return;
            e.preventDefault();
            var row = entryHead.parentNode;
            toggleEntry(row, !row.classList.contains('is-folded'));
        });
    }

    // For a probe: the report as it would print now.
    window.DailyWork = { reportHtml: function () { return reportHtml(); } };

    (async function () {
        await window.LWAuth.ensureAuth();
        if (VS && VS.sync) { try { await VS.sync(PREFIX); } catch (e) { /* the cache will do */ } }
        wireFolds();
        wire();
        paintCrumbs();
        await loadLookups();
        resetForm();
        setEditing(false);
        if (!mEmbedded) await loadList();   // Story 6949: embedded, only the form is drawn
        // Story 6947: the story page's Edit comes here as ?edit=<id>&back=story.
        var qs = new URLSearchParams(window.location.search);
        var editId = +(qs.get('edit') || 0);
        if (editId > 0) {
            mBackToStory = qs.get('back') === 'story' ? editId : 0;
            await startEdit(editId);
            if (mEmbedded) tellStoryPage('ready', editId);
            return;
        }
        $('btnAddNew').focus();
    })();
})();
