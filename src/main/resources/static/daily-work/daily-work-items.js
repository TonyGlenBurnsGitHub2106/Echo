/* Story 6949: Daily Work items, built the way the Solutions Items tab is -- on Daily Work's own tables.
 *
 * Tony (2026-12-04): "See how items and sub items are programmed in solutions. I want these features all in
 * echo ... For each you can have notes, view modal, copy, etc." and "I would like the todo tab to look more
 * like the items solutions tab where a story is kind of like a project almost." He also ruled that stories
 * and projects never share schema ("I do not want those to share schema"), so this is Solutions' design, not
 * its code or its tables: solutions/solution-items.js is the model, DailyWorkItem the data.
 *
 * Two places use it:
 *   DWItems.mount(host, { mode: 'todo', ... })            the To Do tab: every open story, in the To Do order,
 *                                                         as a band (a story is "kind of like a project")
 *   DWItems.mount(host, { mode: 'story', entryId: N })    a story's own page: that story's checklist
 * opts: logWork() (the To Do tab's + Log work), resolve(entryId), onChange() (after any change).
 *
 * An item row, as in Solutions: the round tick (not done -> done -> skipped -> not done; an item with
 * sub-items follows them and its tick checks or unchecks them all), the status pill (Not started, In
 * progress, Blocked, Done, Skipped -- a tap picks one), the title (a tap folds or opens the row), chips for
 * sub-items and notes, a meta line (assignee, priority, due, closed), the detail in Markdown, the Reviewed /
 * QA / Automated checks (shown by the Checks button), and the tools: + sub-item, check all sub-items, View,
 * Edit, Copy, Delete. Ticking Done writes "Done: <item>" on the story for today, so the Days tab shows it.
 * The tools row: status / person filters, Hide closed, Open all / Fold all, Checks, Arrange (drag stories
 * and items by their grips). Folds, filters and the Checks choice are remembered in Echo's database.
 *
 * Needs solutions/solutions-common.js (SL: Markdown, dates, copy), daily-work-sheet.js (DWSheet) and
 * contacts/entity-detail.js (LWED.showRecordView) on the page.
 */
(function () {
    'use strict';
    if (window.DWItems) return;

    var STATUSES = [
        { code: 'open',       name: 'Not started', color: '#6B7280', closed: false },
        { code: 'inprogress', name: 'In progress', color: '#2563EB', closed: false },
        { code: 'blocked',    name: 'Blocked',     color: '#DC2626', closed: false },
        { code: 'done',       name: 'Done',        color: '#16A34A', closed: true },
        { code: 'skipped',    name: 'Skipped',     color: '#9CA3AF', closed: true }
    ];
    var PRIORITY = { 1: 'P1 highest', 2: 'P2 high', 3: 'P3 normal', 4: 'P4 low', 5: 'P5 lowest' };
    var CHECKS = [
        { code: 'reviewed',  field: 'reviewedCode',  label: 'Reviewed',  short: 'Rev',  steps: ['', 'pass', 'fail'] },
        { code: 'qa',        field: 'qaCode',        label: 'QA',        short: 'QA',   steps: ['', 'pass', 'fail'] },
        { code: 'automated', field: 'automatedCode', label: 'Automated', short: 'Auto', steps: ['', 'done', 'wontdo'] }
    ];
    var CHECK_WORD = { '': 'not done', pass: 'passed', fail: 'failed', done: 'done', wontdo: "won't do" };
    var K = {
        open: 'echo.dw.items.open',            // item ids shown open (items start folded, as in Solutions)
        bands: 'echo.dw.items.bandsFolded',    // story ids whose band is folded (bands start open)
        checks: 'echo.dw.items.checks',        // '1' = the check boxes show
        filter: 'echo.dw.items.filter',        // the filters, as JSON
        tools: 'echo.dw.items.toolsRolled'     // '1' = the tools line is rolled up (Story 7018)
    };

    var M = null;   // the mounted instance's state

    // Story 6949 (Tony: "Have a remembered arrow for newly added items on lists and sub items that will dictate whether
    // they are added at the top of the list or the bottom of the list, kind of like what checklists have ... It should
    // be in the rolled up header."): one arrow per story, on its header bar, remembered in Echo's database. Down
    // (the default) = new items and sub-items go last; up = first. The Stories / Days cards read the same choice.
    var ADD_TOP_KEY = 'echo.dw.items.addTop.';
    function addTop(entryId) { return vsGet(ADD_TOP_KEY + entryId) === '1'; }
    function addDirTitle(entryId) {
        return addTop(entryId) ? 'New items go to the TOP of their list (tap to add them at the bottom instead)'
                               : 'New items go to the bottom of their list (tap to add them at the top instead)';
    }

    // ---- helpers ----------------------------------------------------------------------------
    function SL() { return window.SolutionsCommon; }
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function usDate(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[2] + '/' + m[3] + '/' + m[1] : ''; }
    function fail(r, f) { return window.LWAuth.errorText(r, f); }
    function vsGet(k) { try { return window.PicassoViewState ? window.PicassoViewState.get(k) : null; } catch (e) { return null; } }
    function vsSet(k, v) { try { if (window.PicassoViewState) window.PicassoViewState.set(k, v); } catch (e) { /* next time */ } }
    function idSet(k) { var raw = vsGet(k) || ''; var s = {}; raw.split(',').forEach(function (x) { if (x) s[x] = true; }); return s; }
    function saveSet(k, s) { vsSet(k, Object.keys(s).slice(-800).join(',')); }
    function statusOf(code) { return STATUSES.filter(function (s) { return s.code === code; })[0] || STATUSES[0]; }
    function isClosed(i) { return statusOf(i.status).closed; }
    function titleOf(e) { return String(e.title || '').trim() || String(e.workDone || '').split(/\r?\n/)[0].trim() || '(no title)'; }
    function md(text, cut) {
        if (!text) return '';
        if (SL() && SL().md) return SL().md(text, cut);
        return '<p>' + esc(text).replace(/\n/g, '<br>') + '</p>';
    }
    function itemsOfStory(entryId) { return M.items.filter(function (i) { return i.entryId === entryId; }); }
    function kidsOf(entryId, parentId) {
        return itemsOfStory(entryId).filter(function (i) { return (i.parentId || null) === (parentId || null); })
            .sort(function (a, b) { return a.sortOrder - b.sortOrder || a.id - b.id; });
    }
    function byId(id) { return M.items.filter(function (i) { return i.id === id; })[0] || null; }
    function storyById(id) { return M.stories.filter(function (e) { return e.id === id; })[0] || null; }
    function below(entryId, id) {   // every item under this one
        var out = [];
        kidsOf(entryId, id).forEach(function (k) { out.push(k); out = out.concat(below(entryId, k.id)); });
        return out;
    }

    // ---- filters ----------------------------------------------------------------------------
    function filter() {
        var f = {}; try { f = JSON.parse(vsGet(K.filter) || '{}') || {}; } catch (e) { f = {}; }
        return { status: f.status || '', person: f.person || '', hideClosed: !!f.hideClosed };
    }
    function setFilter(f) { vsSet(K.filter, JSON.stringify(f)); }
    function filtering() { var f = filter(); return !!(f.status || f.person || f.hideClosed); }
    function matches(i) {
        var f = filter();
        if (f.hideClosed && isClosed(i)) return false;
        if (f.status === 'open' && isClosed(i)) return false;
        if (f.status && f.status !== 'open' && i.status !== f.status) return false;
        if (f.person === 'none' && i.assigneeId) return false;
        if (f.person && f.person !== 'none' && String(i.assigneeId || '') !== f.person) return false;
        return true;
    }
    /** An item shows when it matches, or something under it does (so a match never hides in a fold). */
    function shows(i) {
        if (!filtering()) return true;
        return matches(i) || below(i.entryId, i.id).some(matches);
    }

    // ---- loading ----------------------------------------------------------------------------
    async function load() {
        var r;
        if (M.mode === 'todo') {
            r = await window.LWAuth.apiGet('/api/daily-work/entries?status=open&sort=todo&top=2000');
            if (!r || !r.ok || !Array.isArray(r.data)) { M.host.innerHTML = '<div class="dw-empty">' + esc(fail(r, 'Could not load the To Do list.')) + '</div>'; return; }
            M.stories = r.data;
        } else {
            r = await window.LWAuth.apiGet('/api/daily-work/entries/' + M.entryId);
            if (!r || !r.ok || !r.data) { M.host.innerHTML = '<div class="dw-empty">' + esc(fail(r, 'Could not load the story.')) + '</div>'; return; }
            M.stories = [r.data];
        }
        var ids = M.stories.filter(function (e) { return e.itemCount > 0; }).map(function (e) { return e.id; });
        M.items = [];
        if (ids.length) {
            var ri = await window.LWAuth.apiGet('/api/daily-work/items?' + ids.map(function (id) { return 'entryIds=' + id; }).join('&'));
            if (ri && ri.ok && Array.isArray(ri.data)) M.items = ri.data;
        }
        if (!M.people) {
            var rl = await window.LWAuth.apiGet('/api/daily-work/lookups');
            M.people = rl && rl.ok && rl.data ? (rl.data.contacts || []) : [];
        }
        draw();
    }

    /** Reload and keep the element named by anchorSel where it was on screen. */
    async function reload(anchorSel) {
        var scroller = M.scroller || document.getElementById('dwBody');
        var el = anchorSel ? M.host.querySelector(anchorSel) : null;
        var top = el ? el.getBoundingClientRect().top : null, scroll = scroller ? scroller.scrollTop : 0;
        await load();
        var after = anchorSel ? M.host.querySelector(anchorSel) : null;
        if (scroller) {
            if (after && top != null) scroller.scrollTop += after.getBoundingClientRect().top - top;
            else scroller.scrollTop = scroll;
        }
        if (M.opts.onChange) M.opts.onChange();
    }

    // ---- drawing ----------------------------------------------------------------------------
    // Story 7018 (Tony: "a remembered option to rollup every status, line, which ends in arrange"): the caret at the
    // start of the tools line rolls it up, remembered in Echo's database. Rolled up, the line keeps only what is used
    // all the time (+ Log work and the fold toggle) and says which filters are on, since they are out of sight.
    function toolsRolled() { return vsGet(K.tools) === '1'; }
    function filterSummary() {
        var f = filter(), bits = [];
        if (f.status === 'open') bits.push('Open only');
        else if (f.status) { var s = STATUSES.filter(function (x) { return x.code === f.status; })[0]; bits.push(s ? s.name : f.status); }
        if (f.person === 'none') bits.push('Nobody');
        else if (f.person) { var p = (M.people || []).filter(function (x) { return String(x.id) === f.person; })[0]; bits.push(p ? p.name : 'one person'); }
        if (f.hideClosed) bits.push('Closed hidden');
        return bits.join(', ');
    }

    // Story 7018 (Tony: "change the Open all and Fold all buttons to be a single toggle, the double wedge"): one button
    // that says what the next tap does. On the To Do tab (stories, then their items) it steps through the levels as
    // every grouped list does: all folded -> the stories open, items folded -> everything open -> all folded. On a
    // story's own page: everything open <-> everything folded.
    function foldNext() {
        var open = idSet(K.open);
        var anyItemOpen = M.items.some(function (i) { return open[String(i.id)]; });
        if (anyItemOpen) return 'fold-all';
        if (M.mode !== 'todo') return 'open-all';
        var folded = idSet(K.bands);
        // Story 7100: a filter no longer counts as "a story is open" (it used to lock the toggle on Open everything).
        var anyBandOpen = M.stories.some(function (e) { return !folded[String(e.id)]; });
        return anyBandOpen ? 'open-all' : 'open-groups';
    }
    function foldToggleHtml() {
        var next = foldNext();
        var look = next === 'fold-all' ? { sym: '&#9656;&#9656;', tip: 'Fold everything to one line' }
                 : next === 'open-all' ? { sym: '&#9662;&#9662;', tip: 'Open everything' }
                 : { sym: '&#9662;', tip: 'Open the stories (their items stay folded)' };
        return '<button type="button" class="dw-btn dwi-foldall" data-dwi="fold-toggle" data-next="' + next + '" data-testid="dwi-fold-toggle" title="' +
            look.tip + '" aria-label="' + look.tip + '">' + look.sym + '</button>';
    }

    function toolsHtml() {
        var f = filter(), checks = vsGet(K.checks) === '1', rolled = toolsRolled();
        var people = (M.people || []).slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
        var roll = '<button type="button" class="dwi-roll" data-dwi="tools-roll" data-testid="dwi-tools-roll" aria-expanded="' + !rolled + '" title="' +
            (rolled ? 'Show the filters and tools' : 'Roll up the filters and tools') + '"><span class="ef-caret">' + (rolled ? '&#9656;' : '&#9662;') + '</span></button>';
        var log = M.mode === 'todo' ? '<button type="button" class="dw-btn primary" data-dwi="log" data-testid="dw-todo-log-work">+ Log work</button>' : '';
        if (rolled) {
            var sum = filterSummary();
            return '<div class="dwi-tools rolled" data-testid="dwi-tools">' + roll + log +
                '<span class="dwi-roll-label" data-testid="dwi-tools-summary">' + (sum ? 'Filtered: ' + esc(sum) : 'Filters and tools') + '</span>' +
                '<span class="dwi-spacer"></span>' + foldToggleHtml() + '</div>';
        }
        return '<div class="dwi-tools" data-testid="dwi-tools">' + roll + log +
            '<select class="dwi-filter" data-dwi-filter="status" data-testid="dwi-filter-status" aria-label="Status">' +
                '<option value="all"' + (!f.status ? ' selected' : '') + '>Every status</option><option value="open"' + (f.status === 'open' ? ' selected' : '') + '>Open (not done or skipped)</option>' +
                STATUSES.map(function (s) { return '<option value="' + s.code + '"' + (f.status === s.code ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') +
            '</select>' +
            '<select class="dwi-filter" data-dwi-filter="person" data-testid="dwi-filter-person" aria-label="Person">' +
                '<option value="all"' + (!f.person ? ' selected' : '') + '>Anyone</option><option value="none"' + (f.person === 'none' ? ' selected' : '') + '>Nobody</option>' +
                people.map(function (p) { return '<option value="' + p.id + '"' + (f.person === String(p.id) ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') +
            '</select>' +
            '<label class="dwi-check"><input type="checkbox" data-dwi-filter="hideClosed" data-testid="dwi-hide-closed"' + (f.hideClosed ? ' checked' : '') + '> Hide closed</label>' +
            '<span class="dwi-spacer"></span>' +
            foldToggleHtml() +
            '<button type="button" class="dw-btn' + (checks ? ' on' : '') + '" data-dwi="checks" data-testid="dwi-checks" aria-pressed="' + checks + '" title="Show the Reviewed, QA and Automated checks">Checks</button>' +
            '<button type="button" class="dw-btn' + (M.arranging ? ' on' : '') + '" data-dwi="arrange" data-testid="dw-todo-arrange" aria-pressed="' + M.arranging + '" title="Drag stories and items into a new order">' +
                (M.arranging ? '&#10003; Done arranging' : '&#8645; Arrange') + '</button>' +
        '</div>';
    }

    function draw() {
        var openSet = idSet(K.open), bandsFolded = idSet(K.bands);
        var html = toolsHtml();
        if (!M.stories.length) html += '<div class="dw-empty" data-testid="dw-todo-empty">Nothing open. + Log work starts a story.</div>';
        html += M.stories.map(function (e, n) { return bandHtml(e, n, openSet, bandsFolded); }).join('');
        M.host.innerHTML = html;
        M.host.classList.toggle('dwi-arranging', M.arranging);
        if (window.PicassoSelect) Array.prototype.forEach.call(M.host.querySelectorAll('select'), function (s) { window.PicassoSelect.refresh && window.PicassoSelect.refresh(s); });
        var count = document.getElementById('dwTodoCount');
        if (count && M.mode === 'todo') count.textContent = M.stories.length ? '(' + M.stories.length + (M.stories.length === 1 ? ' open story' : ' open stories') + ')' : '';
    }

    function bandHtml(e, n, openSet, bandsFolded) {
        var items = itemsOfStory(e.id), closed = items.filter(isClosed).length;
        // Story 7100 (Tony: "None of them are working"): a filter (Hide closed, a status, a person) used to force every
        // story and item open, so with one on, no fold did anything. Folds now always win; the filter only hides.
        var folded = !!bandsFolded[String(e.id)];
        var ready = items.length && closed === items.length && !e.resolvedDate;
        var head = '<div class="dwi-band-head" data-dwi-band="' + e.id + '" data-testid="dwi-band-head">' +
            '<span class="dwi-grip dwi-band-grip" data-td-grip title="Drag to put the story in a new place" aria-hidden="true">&#8942;&#8942;</span>' +
            '<span class="dwi-chev" aria-hidden="true">&#9660;</span>' +
            (M.mode === 'todo' ? '<span class="dw-td-rank" data-testid="dw-todo-rank">' + (n + 1) + '</span>' : '') +
            (M.mode === 'todo'
                ? '<a class="dwi-band-name" href="/daily-work/story.html?id=' + e.id + '" data-testid="dw-todo-title" title="Open the story"><span class="dw-num">W-' + e.id + '</span> ' + esc(titleOf(e)) + '</a>'
                : '<span class="dwi-band-name">Action Items</span>') +   // Story 6981: was "Checklist"
            // Leonardo Story 7101: the story's status button (Open, In Progress, Done, Closed) on its To Do band
            (M.mode === 'todo' && window.DWStatus ? window.DWStatus.html(e, 'dw-todo-status') : '') +
            (items.length ? '<span class="dwi-prog" title="Items closed">' + closed + '/' + items.length + '</span>' : '') +
            // Tony: "I don't see a way to edit, resolve, etc. stories anymore" -- the story's own actions, always on its band.
            (M.mode === 'todo' ? '<span class="dw-head-acts">' +
                '<a class="dw-hact" href="/daily-work/story.html?id=' + e.id + '" title="Open the story on its own page" data-testid="dw-todo-open">&#128196;<span>Open</span></a>' +
                '<button type="button" class="dw-hact" data-dwi="edit-story" data-entry="' + e.id + '" title="Edit the story" data-testid="dw-todo-edit">&#9998;<span>Edit</span></button>' +
                (window.DWCopy ? window.DWCopy.button(e.id, titleOf(e), 'dw-todo-copy') : '') +   // Story 7014
                '<button type="button" class="dw-hact resolve' + (ready ? ' ready' : '') + '" data-dwi="resolve" data-entry="' + e.id + '" title="Resolve the story" data-testid="dw-todo-resolve">&#10003;<span>Resolve</span></button>' +
            '</span>' : '') +
            (items.length ? '<button type="button" class="dwi-iconbtn" data-dwi="tick-story" data-entry="' + e.id + '" title="Check or uncheck every item" data-testid="dwi-tick-story">&#10003;&#10003;</button>' : '') +
            // Story 7006: the same Resequence for the story's top-level items
            (kidsOf(e.id, null).length > 1 ? '<button type="button" class="dwi-iconbtn" data-dwi="reseq-story" data-entry="' + e.id + '" title="Resequence the items: not done first, done last" aria-label="Resequence the items" data-testid="dwi-reseq-story">' + RESEQ_ICON + '</button>' : '') +
            '<button type="button" class="dwi-iconbtn dwi-add-dir' + (addTop(e.id) ? ' top' : '') + '" data-dwi="add-dir" data-entry="' + e.id +
                '" title="' + addDirTitle(e.id) + '" aria-label="' + addDirTitle(e.id) + '" data-testid="dwi-add-dir">' + (addTop(e.id) ? '&#8593;' : '&#8595;') + '</button>' +
            '<button type="button" class="dw-btn primary dwi-add" data-dwi="add" data-entry="' + e.id + '" data-testid="dw-checklist-add">+ Item</button>' +
        '</div>';
        var body = kidsOf(e.id, null).filter(shows).map(function (i, idx, arr) { return rowHtml(e.id, i, 0, openSet); }).join('');
        if (!items.length) body = '<div class="dwi-none">No action items yet. + Item adds one.</div>';   // Story 6981
        else if (!body) body = '<div class="dwi-none">Nothing here matches the filters.</div>';
        return '<div class="dwi-band' + (folded ? ' collapsed' : '') + (e.followUp ? ' follow' : '') + '" data-id="' + e.id + '" data-testid="dw-todo-story">' +
            head + '<div class="dwi-band-body" data-parent="" data-entry="' + e.id + '">' + body + '</div></div>';
    }

    function tickState(i) { return i.status === 'skipped' ? 'skip' : (i.status === 'done' ? 'on' : ''); }

    function checksHtml(i) {
        if (vsGet(K.checks) !== '1') return '';
        return '<div class="dwi-chks">' + CHECKS.map(function (c) {
            var v = i[c.field] || '';
            var cls = v === 'pass' || v === 'done' ? ' on' : (v === 'fail' ? ' dwi-chk-fail' : (v === 'wontdo' ? ' skip' : ''));
            var sym = v === 'pass' || v === 'done' ? '&#10003;' : (v === 'fail' ? '&#10005;' : (v === 'wontdo' ? '&#8211;' : ''));
            return '<span class="dwi-chk"><span class="dwi-chk-lbl">' + c.short + '</span><button type="button" class="dwi-tick' + cls + '" data-dwi="check" data-check="' + c.code +
                '" data-item="' + i.id + '" title="' + c.label + ': ' + CHECK_WORD[v] + '. Tap to change" data-testid="dwi-check-' + c.code + '">' + sym + '</button></span>';
        }).join('') + '</div>';
    }

    function rowHtml(entryId, i, depth, openSet) {
        var kids = kidsOf(entryId, i.id), visibleKids = kids.filter(shows);
        var all = below(entryId, i.id), openBelow = all.filter(function (k) { return !isClosed(k); }).length;
        // Arrange shrinks every row to its one line (the house's Arrange), so a drag never has far to go.
        var open = !M.arranging && !!openSet[String(i.id)];   // Story 7100: folds win over filters
        var s = statusOf(i.status), t = tickState(i);
        var tickTitle = kids.length ? 'Follows its sub-items. Tap to ' + (isClosed(i) ? 'uncheck' : 'check') + ' them all'
            : ({ '': 'Not done. Tap to mark it done', on: 'Done. Tap to skip it', skip: 'Skipped. Tap to mark it not done' })[t];
        var chips = (kids.length ? '<span class="dwi-chip' + (openBelow ? ' wait' : '') + '" data-testid="dwi-sub-count">' + kids.length + (kids.length === 1 ? ' sub-item' : ' sub-items') +
                (all.length > kids.length ? ', ' + all.length + ' in all' : '') + (openBelow ? ', ' + openBelow + ' open' : ', all closed') + '</span>' : '') +
            (i.noteCount ? '<span class="dwi-chip" title="Notes on it">&#128221; ' + i.noteCount + '</span>' : '');
        var meta = [];
        if (i.assigneeName) meta.push('<span class="dwi-chip person">' + esc(i.assigneeName) + '</span>');
        if (i.priority && i.priority !== 3) meta.push('<span class="dwi-chip' + (i.priority < 3 ? ' warn' : '') + '">P' + i.priority + '</span>');
        if (i.dueDate) meta.push('<span class="dwi-muted' + (!isClosed(i) && i.dueDate < today() ? ' late' : '') + '">Due ' + usDate(i.dueDate) + '</span>');
        if (i.completedDate) meta.push('<span class="dwi-muted">Closed ' + usDate(i.completedDate) + '</span>');
        var tools = '<div class="dwi-row-tools">' +
            '<button type="button" class="dwi-iconbtn" data-dwi="sub" data-item="' + i.id + '" title="Add a sub-item" data-testid="dw-item-add-sub">+</button>' +
            (kids.length ? '<button type="button" class="dwi-iconbtn" data-dwi="tick-subs" data-item="' + i.id + '" title="Check or uncheck every sub-item" data-testid="dwi-tick-subs">&#10003;&#10003;</button>' : '') +
            // Story 7006: put the not-done sub-items first and the done ones last, each keeping its own order
            (kids.length > 1 ? '<button type="button" class="dwi-iconbtn" data-dwi="reseq" data-item="' + i.id + '" title="Resequence: not done first, done last" aria-label="Resequence the sub-items of ' + esc(i.title) + '" data-testid="dwi-reseq">' + RESEQ_ICON + '</button>' : '') +
            '<button type="button" class="dwi-iconbtn" data-dwi="view" data-item="' + i.id + '" title="View" aria-label="View ' + esc(i.title) + '" data-testid="dwi-view">&#128065;</button>' +
            '<button type="button" class="dwi-iconbtn" data-dwi="edit" data-item="' + i.id + '" title="Edit" data-testid="dwi-edit">&#9998;</button>' +
            '<button type="button" class="dwi-iconbtn" data-dwi="copy" data-item="' + i.id + '" title="Copy the title" data-testid="dwi-copy">&#10697;</button>' +
            '<button type="button" class="dwi-iconbtn" data-dwi="delete" data-item="' + i.id + '" title="Delete" data-testid="dwi-delete">&#10005;</button>' +
        '</div>';
        var row = '<div class="dwi-item' + (isClosed(i) ? ' closed' : '') + (i.status === 'skipped' ? ' skipped' : '') + (open ? '' : ' folded') + '" data-item="' + i.id +
                '" style="padding-left:' + (6 + depth * 20) + 'px" data-testid="dw-item">' +
            '<span class="dwi-grip" data-dwi-grip title="Drag to move it" aria-hidden="true">&#8942;&#8942;</span>' +
            '<button type="button" class="dwi-tick' + (t ? ' ' + t : '') + '" data-dwi="tick" data-item="' + i.id + '" title="' + esc(tickTitle) + '" aria-label="' + esc(tickTitle + ': ' + i.title) +
                '" data-testid="dw-item-tick">' + (t === 'on' ? '&#10003;' : (t === 'skip' ? '&#8211;' : '')) + '</button>' +
            '<button type="button" class="dwi-pill" style="background:' + s.color + '" data-dwi="status" data-item="' + i.id + '" data-testid="dwi-status">' + esc(s.name) + '</button>' +
            '<div class="dwi-main" data-dwi="fold" data-item="' + i.id + '" data-testid="dw-item-title">' +
                '<div class="dwi-title"><span class="dwi-fold-chev" aria-hidden="true">&#9660;</span> ' + esc(i.title) + ' ' + chips + '</div>' +
                (open && meta.length ? '<div class="dwi-meta">' + meta.join('') + '</div>' : '') +
                (open && i.detail ? '<div class="dwi-preview" data-testid="dwi-detail">' + md(i.detail, i.detailCut) + '</div>' : '') +
            '</div>' + checksHtml(i) + tools +
        '</div>';
        var sub = visibleKids.length && open ? '<div class="dwi-kids" data-parent="' + i.id + '" data-entry="' + entryId + '">' +
            visibleKids.map(function (k) { return rowHtml(entryId, k, depth + 1, openSet); }).join('') + '</div>' : '';
        return '<div class="dwi-node" data-node="' + i.id + '">' + row + sub + '</div>';
    }

    // ---- actions ----------------------------------------------------------------------------
    async function setStatus(id, status, withSubItems) {
        var i = byId(id);
        var r = await window.LWAuth.apiPost('/api/daily-work/items/' + id + '/status', { status: status, day: today(), withSubItems: withSubItems }, 'PUT');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The item was not changed.')); return; }
        await reload('.dwi-item[data-item="' + id + '"]');
    }

    function tick(id) {
        var i = byId(id); if (!i) return;
        var kids = kidsOf(i.entryId, i.id);
        if (kids.length) return setStatus(id, isClosed(i) ? 'open' : 'done', true);
        var t = tickState(i);
        return setStatus(id, t === '' ? 'done' : (t === 'on' ? 'skipped' : 'open'), true);
    }

    // Story 7020 (Tony: "On action item list check all does not even confirm. I just ruined the whole list ... Can you
    // put a double confirmation with a dire warning on that?"): every check all / uncheck all asks twice, in red, with
    // Cancel the default both times (Enter never goes through). The first says what it will do to how many items; the
    // second asks again in other words. One way is "cannot be undone": there is no undo, each item's old status is lost.
    async function confirmMass(to, count, what) {
        var verb = to === 'done' ? 'CHECK OFF' : 'UNCHECK';
        var first = await window.Picasso.confirmDelete(
            'WARNING: this will ' + verb + ' ALL ' + count + (count === 1 ? ' item' : ' items') + ' of ' + what + ' at once.\n\n' +
            (to === 'done'
                ? 'Every one becomes Done, whatever its status was (Not started, In progress, Blocked, Skipped), and each gets a "Done:" note for today.'
                : 'Every one goes back to Not started, whatever its status was (Done, Skipped, In progress, Blocked).') +
            '\n\nThe old status of each item is NOT kept. There is no undo. This cannot be undone.',
            { title: (to === 'done' ? 'Check off' : 'Uncheck') + ' every item?', yes: (to === 'done' ? 'Check off all ' : 'Uncheck all ') + count });
        if (!first) return false;
        return window.Picasso.confirmDelete(
            'Are you absolutely sure?\n\nAll ' + count + (count === 1 ? ' item' : ' items') + ' of ' + what + ' will be ' +
            (to === 'done' ? 'marked Done' : 'set back to Not started') + ', and nothing will remember how they were. ' +
            'To change just one item, tap Cancel and use its own round tick.',
            { title: 'Last chance', yes: 'Yes, ' + (to === 'done' ? 'check off' : 'uncheck') + ' all ' + count });
    }

    async function tickSubs(id) {
        var i = byId(id); if (!i) return;
        var all = below(i.entryId, i.id);
        var to = all.every(isClosed) ? 'open' : 'done';
        if (!(await confirmMass(to, all.length + 1, '"' + i.title + '" and its sub-items'))) return;   // Story 7020
        return setStatus(id, to, true);
    }

    async function tickStory(entryId) {
        var tops = kidsOf(entryId, null), all = itemsOfStory(entryId);
        var to = all.every(isClosed) ? 'open' : 'done';
        var st = storyById(entryId);
        if (!(await confirmMass(to, all.length, st ? 'story W-' + st.id + ' ' + titleOf(st) : 'this story'))) return;   // Story 7020
        for (var n = 0; n < tops.length; n++) {
            var r = await window.LWAuth.apiPost('/api/daily-work/items/' + tops[n].id + '/status', { status: to, day: today(), withSubItems: true }, 'PUT');
            if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The items were not changed.')); break; }
        }
        await reload('.dwi-band[data-id="' + entryId + '"]');
    }

    function pickStatus(id) {
        var i = byId(id); if (!i) return;
        window.DWSheet.open({
            badge: 'Status',
            title: i.title,
            html: '<div class="dwi-status-pick">' + STATUSES.map(function (s) {
                return '<button type="button" class="dwi-pill big' + (s.code === i.status ? ' current' : '') + '" style="background:' + s.color + '" data-status="' + s.code +
                    '" data-testid="dwi-status-' + s.code + '">' + esc(s.name) + '</button>';
            }).join('') + '</div><div class="dw-nm-hint">Done writes "Done: ' + esc(i.title) + '" on the story for today.</div>',
            onOpen: function (sh) {
                sh.querySelector('.dwi-status-pick').addEventListener('click', async function (e) {
                    var b = e.target.closest('[data-status]'); if (!b) return;
                    window.DWSheet.close();
                    await setStatus(id, b.getAttribute('data-status'), false);
                });
            },
            onSave: async function () { return true; }
        });
    }

    async function tapCheck(id, code) {
        var i = byId(id); if (!i) return;
        var c = CHECKS.filter(function (x) { return x.code === code; })[0];
        var now = i[c.field] || '';
        var next = c.steps[(c.steps.indexOf(now) + 1) % c.steps.length];
        var r = await window.LWAuth.apiPost('/api/daily-work/items/' + id + '/check', { check: code, result: next || null }, 'PUT');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The check was not changed.')); return; }
        await reload('.dwi-item[data-item="' + id + '"]');
    }

    async function storyNotes(entryId, itemId) {
        var r = await window.LWAuth.apiGet('/api/daily-work/entries/' + entryId);
        var notes = r && r.ok && r.data ? (r.data.noteItems || []) : [];
        return notes.filter(function (n) { return n.itemId === itemId; }).sort(function (a, b) { return a.noteDate < b.noteDate ? 1 : -1; });
    }

    async function view(id) {
        var r = await window.LWAuth.apiGet('/api/daily-work/items/' + id);
        if (!r || !r.ok || !r.data) { await window.Picasso.error(fail(r, 'Could not open the item.')); return; }
        var i = r.data, e = storyById(i.entryId), notes = await storyNotes(i.entryId, i.id);
        var kids = kidsOf(i.entryId, i.id);
        window.LWED.showRecordView({
            badge: 'Item' + (e ? ' on W-' + e.id : ''),
            title: i.title,
            fields: [
                { label: 'Story', value: e ? 'W-' + e.id + ' ' + titleOf(e) : 'W-' + i.entryId },
                { label: 'Status', value: statusOf(i.status).name + (i.completedDate ? ', closed ' + usDate(i.completedDate) : '') },
                { label: 'Assigned to', value: i.assigneeName || '' },
                { label: 'Priority', value: PRIORITY[i.priority] || '' },
                { label: 'Due', value: i.dueDate ? usDate(i.dueDate) : '' },
                { label: 'Detail', type: 'html', html: i.detail ? '<div class="sl-md">' + md(i.detail) + '</div>' : '' },
                { label: 'Sub-items', type: 'html', html: kids.map(function (k) { return (isClosed(k) ? '&#10003; ' : '&#9675; ') + esc(k.title); }).join('<br>') },
                { label: 'Checks', value: CHECKS.map(function (c) { return c.label + ' ' + CHECK_WORD[i[c.field] || '']; }).join(', ') },
                { label: 'Notes', type: 'html', html: window.DWNotes ? window.DWNotes.viewHtml(notes) : '' }   // Story 6949: rolled up to labels
            ],
            onEdit: function () { edit(id); }
        });
    }

    function personOptions(sel) {
        return '<option value="0">Nobody</option>' + (M.people || []).slice().sort(function (a, b) { return a.name.localeCompare(b.name); })
            .map(function (p) { return '<option value="' + p.id + '"' + (String(p.id) === String(sel || '') ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('');
    }

    function formHtml(i, isNew) {
        return '<label class="dw-nm-label" for="dwiTitle">Item</label>' +
            '<input type="text" id="dwiTitle" class="dw-nm-input" maxlength="300" autocomplete="off" data-testid="dw-item-sheet-title" placeholder="What needs doing" value="' + esc(i ? i.title : '') + '">' +
            '<label class="dw-nm-label" for="dwiDetail">Detail (optional, Markdown)</label>' +
            '<textarea id="dwiDetail" class="dw-nm-text small" rows="5" data-testid="dwi-sheet-detail" placeholder="More about it: steps, links, what done looks like">' + esc(i && i.detail ? i.detail : '') + '</textarea>' +
            '<div class="dwi-form-row">' +
              '<div><label class="dw-nm-label" for="dwiStatus">Status</label><select id="dwiStatus" data-testid="dwi-sheet-status">' +
                STATUSES.map(function (s) { return '<option value="' + s.code + '"' + ((i ? i.status : 'open') === s.code ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select></div>' +
              '<div><label class="dw-nm-label" for="dwiPriority">Priority</label><select id="dwiPriority" data-testid="dwi-sheet-priority">' +
                [1, 2, 3, 4, 5].map(function (p) { return '<option value="' + p + '"' + ((i ? i.priority : 3) === p ? ' selected' : '') + '>' + PRIORITY[p] + '</option>'; }).join('') + '</select></div>' +
            '</div>' +
            '<div class="dwi-form-row">' +
              '<div><label class="dw-nm-label" for="dwiPerson">Assigned to</label><select id="dwiPerson" data-testid="dwi-sheet-person" data-ps-add="Add person">' + personOptions(i ? i.assigneeId : 0) + '</select></div>' +
              '<div><label class="dw-nm-label" for="dwiDue">Due (optional)</label><input type="date" id="dwiDue" class="dw-nm-date" data-testid="dw-item-sheet-due" value="' + esc(i && i.dueDate ? i.dueDate : '') + '"></div>' +
            '</div>' +
            // Story 6954: the day it was closed, for paperwork done late (shown only for done or skipped)
            '<div class="dwi-form-row" id="dwiClosedRow"' + (i && isClosed(i) ? '' : ' hidden') + '>' +
              '<div><label class="dw-nm-label" for="dwiClosed">Closed on</label><input type="date" id="dwiClosed" class="dw-nm-date" data-testid="dwi-sheet-closed"' +
                ' max="' + today() + '" value="' + esc(i && i.completedDate ? String(i.completedDate).slice(0, 10) : today()) + '"></div>' +
              '<div class="dw-nm-hint" style="align-self:end">Done late? Set the day you really did it; the reports move it there.</div>' +
            '</div>' +
            (isNew ? '' : '<label class="dw-nm-label" for="dwiNote">Add a note on it (optional)</label>' +
                '<textarea id="dwiNote" class="dw-nm-text small" rows="3" data-testid="dw-item-sheet-note" placeholder="What happened with it today"></textarea>' +
                '<div id="dwiNotes"></div>');
    }

    function wirePerson(sh) {
        var sel = sh.querySelector('#dwiPerson');
        // Story 6954: Closed on shows only while the status is Done or Skipped
        var st = sh.querySelector('#dwiStatus'), row = sh.querySelector('#dwiClosedRow');
        if (st && row) st.addEventListener('change', function () { row.hidden = !(st.value === 'done' || st.value === 'skipped'); });
        if (window.PicassoSelect && window.PicassoSelect.refresh) Array.prototype.forEach.call(sh.querySelectorAll('select'), function (s) { window.PicassoSelect.refresh(s); });
        sel.addEventListener('ps-add', async function (ev) {
            var name = String((ev.detail && ev.detail.text) || '').trim();
            if (!name) { window.DWSheet.warn('Type the name in the box, then + Add person.'); return; }
            var r = await window.LWAuth.apiPost('/api/daily-work/contacts', { name: name }, 'POST');
            if (!r || !r.ok || !r.data) { window.DWSheet.warn(fail(r, 'The person was not added.')); return; }
            M.people.push(r.data);
            window.PicassoSelect.addOption(sel, r.data.id, r.data.name);
        });
    }

    function readForm(sh) {
        return {
            title: sh.querySelector('#dwiTitle').value.trim(),
            detail: sh.querySelector('#dwiDetail').value,
            status: sh.querySelector('#dwiStatus').value,
            priority: +sh.querySelector('#dwiPriority').value,
            assigneeId: +sh.querySelector('#dwiPerson').value || 0,
            dueDate: sh.querySelector('#dwiDue').value || null,
            closedOn: sh.querySelector('#dwiClosed') ? sh.querySelector('#dwiClosed').value || null : null,   // Story 6954
            note: sh.querySelector('#dwiNote') ? sh.querySelector('#dwiNote').value.trim() : ''
        };
    }

    // ---- Story 6954: the closed date ------------------------------------------------------------
    function closedDay(f) { return (f.status === 'done' || f.status === 'skipped') && f.closedOn ? f.closedOn : today(); }
    /** After the status is saved: move the closed date when it is not the one stored (was = the item before, unchanged status). */
    async function moveClosed(itemId, f, was, warn) {
        if (!(f.status === 'done' || f.status === 'skipped') || !f.closedOn) return true;
        var stored = was && was.completedDate ? String(was.completedDate).slice(0, 10) : (was ? null : today());
        if (f.closedOn === stored) return true;
        var r = await window.LWAuth.apiPost('/api/daily-work/items/' + itemId + '/closed-date', { day: f.closedOn }, 'PUT');
        if (!r || !r.ok) { warn(fail(r, 'The closed date was not changed.')); return false; }
        return true;
    }

    function add(entryId, parentId) {
        var parent = parentId ? byId(parentId) : null, e = storyById(entryId);
        window.DWSheet.open({
            badge: 'Item',
            title: (parent ? 'Add a sub-item under: ' + parent.title : 'Add an item to: W-' + entryId + (e ? ' ' + titleOf(e) : '')) +
                (addTop(entryId) ? ' (at the top)' : ''),
            html: formHtml(null, true),
            onOpen: function (sh) { wirePerson(sh); sh.querySelector('#dwiTitle').focus(); },
            onSave: async function (sh, warn) {
                var f = readForm(sh);
                if (!f.title) { warn('Give the item a title.'); return false; }
                var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + entryId + '/items', { parentId: parentId || null, title: f.title, dueDate: f.dueDate,
                    day: today(), detail: f.detail, priority: f.priority, assigneeId: f.assigneeId, atTop: addTop(entryId) }, 'POST');
                if (!r || !r.ok || !r.data) { warn(fail(r, 'The item was not added.')); return false; }
                if (f.status !== 'open') {
                    var rs = await window.LWAuth.apiPost('/api/daily-work/items/' + r.data.id + '/status', { status: f.status, day: closedDay(f), withSubItems: false }, 'PUT');
                    if (!rs || !rs.ok) { warn(fail(rs, 'The item was added, but its status was not set.')); }
                    else if (!(await moveClosed(r.data.id, f, null, warn))) return false;   // Story 6954
                }
                var open = idSet(K.open);
                if (parentId) open[String(parentId)] = true;
                saveSet(K.open, open);
                var bands = idSet(K.bands); delete bands[String(entryId)]; saveSet(K.bands, bands);
                await reload('.dwi-band[data-id="' + entryId + '"]');
                return true;
            }
        });
    }

    async function edit(id) {
        var r = await window.LWAuth.apiGet('/api/daily-work/items/' + id);
        if (!r || !r.ok || !r.data) { await window.Picasso.error(fail(r, 'Could not open the item.')); return; }
        var i = r.data, kids = kidsOf(i.entryId, i.id), notes = await storyNotes(i.entryId, i.id);
        window.DWSheet.open({
            badge: 'Item',
            title: i.title,
            html: formHtml(i, false),
            extraHtml: '<button type="button" class="dw-btn danger" data-act="delete" data-testid="dw-item-sheet-delete">Delete</button>',
            onOpen: function (sh) {
                wirePerson(sh);
                sh.querySelector('#dwiNotes').innerHTML = notes.length ? '<div class="dw-nm-label">Notes on it</div><div class="dw-it-notes" data-testid="dw-item-sheet-notes">' +
                    (window.DWNotes ? window.DWNotes.viewHtml(notes) : '') + '</div>' : '';   // Story 6949: rolled up to labels
                var t = sh.querySelector('#dwiTitle'); t.focus(); t.setSelectionRange(t.value.length, t.value.length);
                window.DWSheet.settle();
            },
            onExtra: function (b) { if (b.getAttribute('data-act') === 'delete') remove(id, true); },
            onSave: async function (sh, warn) {
                var f = readForm(sh);
                if (!f.title) { warn('Give the item a title.'); return false; }
                var rs = await window.LWAuth.apiPost('/api/daily-work/entries/' + i.entryId + '/items/' + i.id,
                    { title: f.title, dueDate: f.dueDate, detail: f.detail, priority: f.priority, assigneeId: f.assigneeId }, 'PUT');
                if (!rs || !rs.ok) { warn(fail(rs, 'The item was not saved.')); return false; }
                if (f.status !== i.status) {
                    var rt = await window.LWAuth.apiPost('/api/daily-work/items/' + i.id + '/status', { status: f.status, day: closedDay(f), withSubItems: false }, 'PUT');
                    if (!rt || !rt.ok) { warn(fail(rt, 'The item was saved, but its status was not changed.')); return false; }
                }
                if (!(await moveClosed(i.id, f, f.status === i.status ? i : null, warn))) return false;   // Story 6954
                if (f.note) {
                    var rn = await window.LWAuth.apiPost('/api/daily-work/entries/' + i.entryId + '/notes', { noteDate: today(), text: f.note, itemId: i.id }, 'POST');
                    if (!rn || !rn.ok) { warn(fail(rn, 'The note was not saved.')); return false; }
                }
                await reload('.dwi-item[data-item="' + i.id + '"]');
                return true;
            }
        });
    }

    async function copy(id) {
        var i = byId(id); if (!i) return;
        var ok = SL() && SL().copyText ? await SL().copyText(i.title) : false;
        if (!ok) await window.Picasso.error('The browser would not copy it.', { title: 'Copy' });
    }

    async function remove(id, fromSheet) {
        var i = byId(id); if (!i) return;
        var kids = below(i.entryId, i.id).length;
        var ok = await window.Picasso.confirmDelete('Delete item: ' + i.title + '?\n\n' +
            (kids ? 'Its ' + kids + (kids === 1 ? ' sub-item goes' : ' sub-items go') + ' with it, and so do their Done notes. ' : 'Its Done note goes with it. ') +
            'Notes written on it stay on the story. This cannot be undone.');
        if (!ok) return;
        var r = await window.LWAuth.apiPost('/api/daily-work/items/' + id + '?day=' + today(), null, 'DELETE');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The item was not deleted.')); return; }
        if (fromSheet) window.DWSheet.close();
        await reload('.dwi-band[data-id="' + i.entryId + '"]');
    }

    function toggleFold(id) {
        var s = idSet(K.open);
        if (s[String(id)]) delete s[String(id)]; else s[String(id)] = true;
        saveSet(K.open, s);
        draw();
    }

    function toggleBand(entryId) {
        var s = idSet(K.bands);
        if (s[String(entryId)]) delete s[String(entryId)]; else s[String(entryId)] = true;
        saveSet(K.bands, s);
        draw();
    }

    // ---- Arrange: drag a story band (To Do) or an item among its neighbors ---------------------
    function startDrag(grip, down) {
        var isBand = grip.classList.contains('dwi-band-grip');
        var moving = isBand ? grip.closest('.dwi-band') : grip.closest('.dwi-node');
        var host = moving ? moving.parentNode : null;
        if (!moving || !host) return;
        down.preventDefault(); down.stopPropagation();
        moving.classList.add('dragging');
        var sel = isBand ? '.dwi-band' : '.dwi-node';
        function order() {
            return Array.prototype.filter.call(host.children, function (c) { return c.matches(sel); })
                .map(function (c) { return +(isBand ? c.getAttribute('data-id') : c.getAttribute('data-node')); });
        }
        var before = order().join(',');
        var scroller = M.scroller || document.getElementById('dwBody');
        function onMove(ev) {
            var b = scroller.getBoundingClientRect();
            if (ev.clientY < b.top + 40) scroller.scrollTop -= 14;
            if (ev.clientY > b.bottom - 40) scroller.scrollTop += 14;
            var under = document.elementFromPoint(ev.clientX, ev.clientY);
            var over = under && under.closest ? under.closest(sel) : null;
            while (over && over.parentNode !== host) over = over.parentNode && over.parentNode.closest ? over.parentNode.closest(sel) : null;
            if (!over || over === moving) return;
            var rr = over.getBoundingClientRect();
            var ref = ev.clientY > rr.top + rr.height / 2 ? over.nextSibling : over;
            if (ref === moving || moving.nextSibling === ref) return;
            host.insertBefore(moving, ref);
        }
        async function onUp() {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.removeEventListener('pointercancel', onUp);
            moving.classList.remove('dragging');
            var ids = order();
            if (ids.join(',') === before) return;
            var r;
            if (isBand) r = await window.LWAuth.apiPost('/api/daily-work/entries/todo-order', { entryIds: ids }, 'PUT');
            else {
                var entryId = +host.getAttribute('data-entry'), parent = host.getAttribute('data-parent');
                r = await window.LWAuth.apiPost('/api/daily-work/entries/' + entryId + '/items/order', { parentId: parent ? +parent : null, itemIds: ids }, 'PUT');
            }
            if (!r || !r.ok) await window.Picasso.error(fail(r, 'The new order was not saved.'));
            await reload(null);
        }
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onUp);
    }

    // ---- Story 7006: Resequence ----------------------------------------------------------------
    // Tony (2026-12-07): "put all not done first and done last. So the not done would stay in the same order in relation
    // to not done and the done would stay in the same order in relation to done ... It would confirm before doing it."
    // Done = closed (done or skipped): a skipped item is dealt with, as everywhere else in Daily Work. One level only (the
    // item's own sub-items, or the story's top-level items); deeper levels keep their order. Saved through Arrange's door.
    // Story 7006 (2026-12-08): the icon is an open circle over a tick (not done on top, done below), never an arrow:
    // Tony, "on items that arrow means add to the top or add to the bottom".
    // Story 7006: an SVG, not two stacked font glyphs (the glyphs' line boxes pushed the tick under the button's bottom edge)
    var RESEQ_ICON = '<svg class="dwi-reseq-ico" aria-hidden="true" viewBox="0 0 12 16" width="12" height="16">' +
        '<circle cx="6" cy="4.5" r="3.2" fill="none" stroke="currentColor" stroke-width="1.4"/>' +
        '<path d="M2.4 11.4 L5 14 L9.8 9" fill="none" stroke="#15803D" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    function resequenceOrder(kids) {
        return kids.filter(function (k) { return !isClosed(k); }).concat(kids.filter(isClosed));
    }
    async function resequence(entryId, parentId, label) {
        var kids = kidsOf(entryId, parentId);
        var order = resequenceOrder(kids);
        var what = parentId ? 'sub-items of "' + label + '"' : 'items of ' + label;
        var same = order.every(function (k, n) { return k.id === kids[n].id; });
        if (same) { await window.Picasso.message('The ' + what + ' are already in that order: not done first, done last.'); return; }
        var open = order.filter(function (k) { return !isClosed(k); }).length;
        var ok = await window.Picasso.yesNo('Resequence the ' + what + '?\n\nThe ' + open + ' not done go on top and the ' + (order.length - open) +
            ' done or skipped go to the bottom. Each group keeps its own order.', { title: 'Resequence' });
        if (!ok) return;
        var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + entryId + '/items/order',
            { parentId: parentId || null, itemIds: order.map(function (k) { return k.id; }) }, 'PUT');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The new order was not saved.')); return; }
        await reload(parentId ? '.dwi-item[data-item="' + parentId + '"]' : null);
    }

    // ---- wiring (once per host) ---------------------------------------------------------------
    function wire(host) {
        host.addEventListener('click', function (e) {
            var t = e.target.closest('[data-dwi]');
            if (!t) {
                var head = e.target.closest('.dwi-band-head');
                if (head && !e.target.closest('a, button, [data-td-grip]')) toggleBand(+head.getAttribute('data-dwi-band'));
                return;
            }
            var what = t.getAttribute('data-dwi'), id = +t.getAttribute('data-item'), entry = +t.getAttribute('data-entry');
            if (window.SolutionsCommon && window.SolutionsCommon.guard && (what === 'tick' || what === 'tick-subs' || what === 'check')) {
                return window.SolutionsCommon.guard(t, function () {
                    return what === 'tick' ? tick(id) : (what === 'tick-subs' ? tickSubs(id) : tapCheck(id, t.getAttribute('data-check')));
                });
            }
            if (what === 'tick') tick(id);
            else if (what === 'tick-subs') tickSubs(id);
            else if (what === 'check') tapCheck(id, t.getAttribute('data-check'));
            else if (what === 'status') pickStatus(id);
            else if (what === 'fold') toggleFold(id);
            else if (what === 'sub') { var it = byId(id); if (it) add(it.entryId, id); }
            else if (what === 'view') view(id);
            else if (what === 'edit') edit(id);
            else if (what === 'copy') copy(id);
            else if (what === 'delete') remove(id, false);
            else if (what === 'add') add(entry, null);
            else if (what === 'tick-story') tickStory(entry);
            else if (what === 'reseq') { var ri = byId(id); if (ri) resequence(ri.entryId, ri.id, ri.title); }   // Story 7006
            else if (what === 'reseq-story') { var rs = storyById(entry); resequence(entry, null, rs ? 'W-' + rs.id + ' ' + titleOf(rs) : 'this story'); }
            else if (what === 'add-dir') { vsSet(ADD_TOP_KEY + entry, addTop(entry) ? '0' : '1'); draw(); }   // Story 6949
            else if (what === 'resolve') { if (M.opts.resolve) M.opts.resolve(entry); }
            else if (what === 'edit-story') { if (M.opts.edit) M.opts.edit(entry); }
            else if (what === 'log') { if (M.opts.logWork) M.opts.logWork(); }
            else if (what === 'tools-roll') { vsSet(K.tools, toolsRolled() ? '0' : '1'); draw(); }   // Story 7018
            else if (what === 'fold-toggle') { what = t.getAttribute('data-next'); }                  // Story 7018
            if (what === 'open-groups') { saveSet(K.open, {}); saveSet(K.bands, {}); draw(); }
            else if (what === 'open-all') { var s = {}; M.items.forEach(function (i) { s[String(i.id)] = true; }); saveSet(K.open, s); saveSet(K.bands, {}); draw(); }
            // Story 6949 (Tony: "Fold all on To Do tab is not folding the list items ... each story is one line"):
            // the stories fold to their one line too (on a story's own page its one band stays open).
            else if (what === 'fold-all') {
                saveSet(K.open, {});
                if (M.mode === 'todo') { var b = {}; M.stories.forEach(function (e) { b[String(e.id)] = true; }); saveSet(K.bands, b); }
                draw();
            }
            else if (what === 'checks') { vsSet(K.checks, vsGet(K.checks) === '1' ? '0' : '1'); draw(); }
            else if (what === 'arrange') { M.arranging = !M.arranging; draw(); }
        });
        host.addEventListener('change', function (e) {
            var f = e.target.getAttribute && e.target.getAttribute('data-dwi-filter');
            if (!f) return;
            var cur = filter();
            if (f === 'hideClosed') cur.hideClosed = e.target.checked; else cur[f] = e.target.value === 'all' ? '' : e.target.value;
            setFilter(cur);
            draw();
        });
        host.addEventListener('pointerdown', function (e) {
            if (!M.arranging) return;
            var g = e.target.closest && e.target.closest('[data-td-grip], [data-dwi-grip]');
            if (g) startDrag(g, e);
        });
    }

    async function mount(host, opts) {
        var first = !M || M.host !== host;
        M = { host: host, opts: opts || {}, mode: (opts && opts.mode) || 'todo', entryId: opts && opts.entryId,
              stories: [], items: [], people: M && M.host === host ? M.people : null, arranging: M && M.host === host ? M.arranging : false,
              scroller: opts && opts.scroller };
        if (first && !host.getAttribute('data-dwi-wired')) { host.setAttribute('data-dwi-wired', '1'); wire(host); }
        await load();
    }

    window.DWItems = {
        STATUSES: STATUSES,
        mount: mount,
        reload: function () { return M ? reload(null) : Promise.resolve(); },
        resequenceOrder: resequenceOrder   // Story 7006 (for probes)
    };
})();
