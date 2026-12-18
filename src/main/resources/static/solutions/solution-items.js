(function () {
    'use strict';

    // The Items tab of one solution (Story 3493): every action item as a tree, one collapsible
    // band per project. The server sends flat rows carrying parentItemId, already in order; this
    // file only nests them.
    //
    // Everything folds, and the page remembers what you chose (Page.fold, kept on the device):
    //   - a project band folds by clicking its title;
    //   - an item folds by clicking ITS title. Folded, it is one line -- status, title, and how
    //     many sub-items it has; open, it shows its detail, its tools and its sub-items.
    //   - bands and items start FOLDED, so a big solution opens as a short outline;
    //   - Expand all / Collapse all act on every band and item at once.
    // While a filter is on, everything is shown open: a match must never hide inside a fold.
    // Reordering is two arrows rather than a drag, because arrows work on a phone.

    var SL = window.SolutionsCommon, $ = SL.$, esc = SL.esc, Page = window.SolutionPage;

    var mItems = [];
    var mEditId = 0, mEditProjectId = 0, mEditParentId = null;
    var mStatusItemId = 0;
    var mFlashId = 0;
    var mFoldAll = null;                 // Story 7127: the tab's Fold All icon
    var mFilter = { project: '', status: '', assignee: '', hideClosed: false };
    // Story 5695 (Echo), Release 4: the tab's two views -- the project tree, and the Now / Next / Waiting lens
    // (solution-lens.js). Remembered for the browser session.
    function viewKey() { return 'sl.items.view.' + Page.id; }
    function currentView() { var v = ''; try { v = sessionStorage.getItem(viewKey()) || ''; } catch (e) { /* private mode */ } return v === 'now' ? 'now' : 'tree'; }
    function setView(v) { try { sessionStorage.setItem(viewKey(), v === 'now' ? 'now' : 'tree'); } catch (e) { /* private mode */ } }
    function paintViewSwitch(v) {
        Array.prototype.forEach.call(document.querySelectorAll('[data-items-view]'), function (b) {
            var on = b.getAttribute('data-items-view') === v;
            b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        $('itemTreeTools').hidden = v !== 'tree';
        $('btnItemsFoldAll').hidden = v !== 'tree' || !Page.projects.length;   // Story 7127: the tree is what folds
        $('itemBulkBar').hidden = v !== 'tree' || !(window.SolutionChanges && window.SolutionChanges.selecting());
    }
    function filterKey() { return 'sl.items.filter.' + Page.id; }
    function loadFilter() { try { var s = sessionStorage.getItem(filterKey()); if (s) mFilter = Object.assign(mFilter, JSON.parse(s)); } catch (e) { /* private mode */ } }
    function saveFilter() { try { sessionStorage.setItem(filterKey(), JSON.stringify(mFilter)); } catch (e) { /* private mode */ } }

    // ---- Reviewed / QA / Automated (Story 5653, 2026-11-06) -----------------------------
    // Tony: "an option to see new checkboxes ... for each item and sub item ... Reviewed, QA (triple check, as
    // on other tabs, pass / fail / not done)", then "Add automated ... checked, unchecked, or the won't do".
    // The Checks button shows or hides them; the choice is remembered in the DATABASE (PicassoViewState).
    // Each box is three states, one tap a step, saved as soon as it is tapped:
    //   Reviewed, QA:  not done -> pass (green tick) -> fail (red cross) -> not done
    //   Automated:     not done -> done (green tick) -> won't do (gray dash: dealt with) -> not done
    var CHECKS_KEY = 'leo.sl.items.checks';
    var CHECKS = [
        { code: 'reviewed',  field: 'reviewedCode',  label: 'Reviewed',  short: 'Rev',  steps: ['', 'pass', 'fail'] },
        { code: 'qa',        field: 'qaCode',        label: 'QA',        short: 'QA',   steps: ['', 'pass', 'fail'] },
        { code: 'automated', field: 'automatedCode', label: 'Automated', short: 'Auto', steps: ['', 'done', 'wontdo'] }
    ];
    var CHECK_WORD = { '': 'not done', pass: 'passed', fail: 'failed', done: 'done', wontdo: "won't do" };
    // Story 7041 -- Tony: "Solution in echo need that arrow icon that means add to the top or to the bottom by
    // default. Items and subitems need it." Daily Work's arrow (Story 6949), one per project band: down = new items
    // and sub-items of that project go to the bottom of their list (as before), up = to the top. Remembered per
    // project in the database (view state); the server places the new row (atTop on the item POST).
    var ADD_TOP_KEY = 'leo.sl.items.addTop.';
    function addTop(projectId) { return !!(window.PicassoViewState && window.PicassoViewState.get(ADD_TOP_KEY + projectId) === '1'); }
    function addDirTitle(projectId) {
        return addTop(projectId) ? 'New items go to the TOP of their list (tap to add them at the bottom instead)'
                                 : 'New items go to the BOTTOM of their list (tap to add them at the top instead)';
    }

    function showChecks() { return !!(window.PicassoViewState && window.PicassoViewState.get(CHECKS_KEY) === '1'); }
    function paintChecksButton() {
        var b = $('btnItemsChecks');
        if (b) { b.setAttribute('aria-pressed', showChecks() ? 'true' : 'false'); b.classList.toggle('on', showChecks()); }
    }
    function toggleChecks() {
        if (window.PicassoViewState) window.PicassoViewState.set(CHECKS_KEY, showChecks() ? '0' : '1');
        paintChecksButton(); draw();
    }

    /** The three boxes on one row. */
    function checkBoxes(i) {
        if (!showChecks()) return '';
        return '<div class="sl-chks" data-testid="items-checks">' + CHECKS.map(function (c) {
            var v = i[c.field] || '';
            var cls = v === 'pass' || v === 'done' ? ' on' : (v === 'fail' ? ' sl-chk-fail' : (v === 'wontdo' ? ' skip' : ''));
            var mark = v === 'pass' || v === 'done' ? '&#10003;' : (v === 'fail' ? '&#10007;' : (v === 'wontdo' ? '&#8211;' : ''));
            var next = c.steps[(c.steps.indexOf(v) + 1) % c.steps.length];
            var title = c.label + ': ' + CHECK_WORD[v] + '. Tap to mark it ' + CHECK_WORD[next];
            return '<span class="sl-chk"><span class="sl-chk-lbl">' + c.short + '</span>' +
                '<button type="button" class="sl-tick' + cls + '" data-check="' + c.code + '" data-check-item="' + i.id + '" role="checkbox" aria-checked="' +
                (v === '' ? 'false' : (v === 'pass' || v === 'done' ? 'true' : 'mixed')) + '" title="' + esc(title) + '" aria-label="' + esc(title + ': ' + i.title) +
                '" data-testid="items-check-' + c.code + '" data-state="' + v + '">' + mark + '</button></span>';
        }).join('') + '</div>';
    }

    /** One tap: the box moves on a step and is saved. Only that row's data changes, so only the tree is redrawn. */
    async function tapCheck(id, code) {
        var i = byId(id), c = CHECKS.filter(function (x) { return x.code === code; })[0];
        if (!i || !c) return;
        var v = i[c.field] || '';
        var next = c.steps[(c.steps.indexOf(v) + 1) % c.steps.length];
        var r = await SL.post('/api/solutions/items/' + id + '/check', { check: code, result: next });
        if (!r || !r.ok || !r.data) { SL.toast(SL.failText(r, 'The ' + c.label + ' box could not be saved.')); return; }
        mItems = mItems.map(function (x) { return x.id === id ? Object.assign({}, x, { reviewedCode: r.data.reviewedCode, qaCode: r.data.qaCode, automatedCode: r.data.automatedCode }) : x; });
        await keepSpot(id, async function () { draw(); }, false);   // Story 5653: the row stays where it is
    }

    // ---- load -------------------------------------------------------------------

    async function load() {
        var both = await Promise.all([SL.get('/api/solutions/' + Page.id + '/items'), SL.get('/api/solutions/' + Page.id + '/waits'),
                                      SL.get('/api/solutions/' + Page.id + '/files')]);
        var r = both[0];
        if (!r || !r.ok || !Array.isArray(r.data)) {
            $('pane-items').innerHTML = '<div class="sl-empty">' + esc(SL.failText(r, 'Could not load the items.')) + '</div>';
            return;
        }
        mItems = r.data;
        // Story 5695 (Echo): which items wait on others, and how many of those are still open.
        mWaits = {};
        if (both[1] && both[1].ok && Array.isArray(both[1].data)) both[1].data.forEach(function (w) { mWaits[w.itemId] = w; });
        // Story 7037: the solution's files, and which item each is on.
        mFiles = (both[2] && both[2].ok && Array.isArray(both[2].data)) ? both[2].data : [];
        draw();
        if ($('itemFilesOverlay').classList.contains('open')) drawFilesSheet();
    }

    // ---- Story 7037: files on an item ----------------------------------------------------------------
    // Tony (2026-12-09): link a file to an item or a sub-item, the way Daily Work links files to a note.
    // Solutions already had the place for it: a file of the solution can be on ONE item
    // (SolutionFile.SolutionProjectItemID, PUT /files/{id} {itemId}, upload with itemId). The file stays
    // on the Files tab either way; taking it off an item never deletes it.
    var mFiles = [];
    var mFilesItemId = 0;

    function filesOn(itemId) { return mFiles.filter(function (f) { return f.itemId === itemId; }); }

    function fileChip(f, where) {
        return '<button type="button" class="sl-file-chip" data-file-open="' + f.id + '" title="View ' + esc(f.title) + '" data-testid="' + where + '">' +
            '&#128206; ' + esc(SL.plain(f.title || f.originalFileName || 'File', 60)) + '</button>';
    }

    function filesCount(i) {
        var n = filesOn(i.id).length;
        return n ? ' <span class="sl-chip" title="' + n + (n === 1 ? ' file' : ' files') + ' on this item" data-testid="items-file-count">&#128206; ' + n + '</span>' : '';
    }

    function filesChips(i) {
        var fs = filesOn(i.id);
        return fs.length ? '<div class="sl-item-files" data-testid="items-files">' + fs.map(function (f) { return fileChip(f, 'items-file-chip'); }).join('') + '</div>' : '';
    }

    /** The Files tab's own View sheet, without leaving the Items tab. */
    function viewFile(fileId) {
        SL.close('itemFilesOverlay');
        if ($('itemViewOverlay').classList.contains('open')) closeItemView();
        var t = Page.tabs.files;
        if (t && t.viewHere) t.viewHere(fileId);
        else { Page.go('files'); t.openFile(fileId); }
    }

    function openFilesSheet(itemId) {
        var i = byId(itemId);
        if (!i) return;
        mFilesItemId = itemId;
        $('itemFilesTitle').textContent = 'Files on ' + i.title;
        $('itemFilesSearch').value = '';
        drawFilesSheet();
        SL.open('itemFilesOverlay');
    }

    function size(n) {
        n = +n || 0;
        return n < 1024 ? n + ' B' : (n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
    }

    function drawFilesSheet() {
        var itemId = mFilesItemId, i = byId(itemId);
        if (!i) { SL.close('itemFilesOverlay'); return; }
        var mine = filesOn(itemId);
        $('itemFilesList').innerHTML = mine.length ? mine.map(function (f) {
            return '<div class="sl-if-row" data-testid="item-files-row">' + fileChip(f, 'item-files-open') +
                '<span class="sl-muted">' + esc(size(f.sizeBytes)) + '</span>' +
                '<button type="button" class="sl-btn" data-file-off="' + f.id + '" data-testid="item-files-off">Take off</button></div>';
        }).join('') : '<div class="sl-muted" data-testid="item-files-none">No files on this item yet.</div>';
        var q = $('itemFilesSearch').value.trim().toLowerCase();
        var others = mFiles.filter(function (f) {
            return f.itemId !== itemId && (!q || ((f.title || '') + ' ' + (f.originalFileName || '')).toLowerCase().indexOf(q) >= 0);
        });
        $('itemFilesOthers').innerHTML = others.length ? others.slice(0, 50).map(function (f) {
            return '<div class="sl-if-row" data-testid="item-files-other">' + fileChip(f, 'item-files-other-open') +
                (f.itemId ? '<span class="sl-muted">on ' + esc(SL.plain(f.itemTitle || 'another item', 40)) + '</span>' : '') +
                '<button type="button" class="sl-btn" data-file-link="' + f.id + '" data-testid="item-files-link">' + (f.itemId ? 'Move here' : 'Link') + '</button></div>';
        }).join('') + (others.length > 50 ? '<div class="sl-muted">' + (others.length - 50) + ' more. Type part of a name to find one.</div>' : '')
            : '<div class="sl-muted" data-testid="item-files-no-others">' + (q ? 'No other file matches.' : 'Every file of this solution is on this item, or there are none yet.') + '</div>';
        Array.prototype.forEach.call(document.querySelectorAll('#itemFilesOverlay [data-file-open]'), function (b) {
            b.onclick = function () { viewFile(+b.getAttribute('data-file-open')); };
        });
        Array.prototype.forEach.call(document.querySelectorAll('#itemFilesOverlay [data-file-off]'), function (b) {
            b.onclick = function () { SL.guard(b, function () { return takeFileOff(+b.getAttribute('data-file-off')); }); };
        });
        Array.prototype.forEach.call(document.querySelectorAll('#itemFilesOverlay [data-file-link]'), function (b) {
            b.onclick = function () { SL.guard(b, function () { return linkFile(+b.getAttribute('data-file-link')); }); };
        });
    }

    function fileById(id) { for (var k = 0; k < mFiles.length; k++) if (mFiles[k].id === id) return mFiles[k]; return null; }

    async function setFileItem(fileId, itemId) {
        var r = await SL.put('/api/solutions/files/' + fileId, { itemId: itemId });
        if (!r || !r.ok) { await Picasso.error(SL.failText(r, 'That file could not be changed.')); return false; }
        await refresh();
        return true;
    }

    async function linkFile(fileId) {
        var f = fileById(fileId), i = byId(mFilesItemId);
        if (!f || !i) return;
        if (f.itemId && !(await Picasso.yesNo('Move "' + f.title + '" to ' + i.title + '?\n\nIt is on ' + (f.itemTitle || 'another item') +
                ' now. A file is on one item at a time.', { title: 'Move the file' }))) return;
        await setFileItem(fileId, mFilesItemId);
    }

    async function takeFileOff(fileId) {
        var f = fileById(fileId), i = byId(mFilesItemId);
        if (!f || !i) return;
        if (!(await Picasso.yesNo('Take "' + f.title + '" off ' + i.title + '?\n\nThe file stays on the solution\'s Files tab.', { title: 'Take the file off' }))) return;
        await setFileItem(fileId, 0);
    }

    /** + Add new files: each one uploaded onto the solution AND this item, one after another. */
    async function uploadToItem(fileList) {
        var files = Array.prototype.slice.call(fileList || []), itemId = mFilesItemId, failed = [];
        if (!files.length || !itemId) return;
        function label(k) { return 'Uploading ' + (k + 1) + ' of ' + files.length + ': ' + files[k].name; }
        Picasso.busy(label(0));
        try {
            for (var k = 0; k < files.length; k++) {
                if (k > 0) { Picasso.busy(label(k)); Picasso.idle(); }
                var form = new FormData();
                form.append('file', files[k]);
                form.append('itemId', String(itemId));
                var r = await window.LWAuth.apiPostForm('/api/solutions/' + Page.id + '/files', form);
                if (!r || !r.ok) failed.push(files[k].name + ' -- ' + SL.failText(r, 'could not be uploaded'));
            }
        } finally { Picasso.idle(); $('itemFilesInput').value = ''; }
        await refresh();
        if (failed.length) await Picasso.error('These did not upload:\n\n' + failed.join('\n'));
    }

    var mWaits = {};

    function waitsChip(i) {
        var w = mWaits[i.id];
        if (!w || !w.openWaits || i.closed) return '';
        return '<span class="sl-chip waits" title="Still waiting on ' + w.openWaits + ' open ' + (w.openWaits === 1 ? 'item' : 'items') + '" data-testid="items-waits">waits on ' + w.openWaits + '</span>';
    }

    // ---- fold state -----------------------------------------------------------------

    function filtering() { return !!(mFilter.status || mFilter.assignee || mFilter.hideClosed); }
    function bandFolded(projectId) { return !filtering() && Page.fold().isCollapsed('band:' + projectId, true); }
    function itemFolded(itemId)    { return !filtering() && Page.fold().isCollapsed('item:' + itemId, true); }

    // ---- Fold All (Story 7127): one icon, stepping through the levels ------------------------------
    // Tony (2026-12-18): "put the standard collapse / expand toggle and get rid of the two buttons". A grouped
    // list steps (house rule, 2026-11-04): all folded -> the projects open, their items folded -> everything
    // open -> all folded. Remembered, and reaches projects and items added later (setAllForPrefix).
    function shownProjects() {
        return Page.projects.filter(function (p) { return !mFilter.project || String(p.id) === mFilter.project; });
    }
    function rawBandOpen(id) { return !Page.fold().isCollapsed('band:' + id, true); }
    function rawItemOpen(id) { return !Page.fold().isCollapsed('item:' + id, true); }
    /** 'bands' = open the projects next, 'items' = open the items next, 'fold' = fold everything next. */
    function nextFold() {
        var open = shownProjects().filter(function (p) { return rawBandOpen(p.id); });
        if (!open.length) return 'bands';
        var ids = {};
        open.forEach(function (p) { ids[p.id] = true; });
        var anyItem = mItems.some(function (i) { return ids[i.projectId] && rawItemOpen(i.id); });
        var anyFolds = mItems.some(function (i) { return ids[i.projectId]; });
        return anyItem || !anyFolds ? 'fold' : 'items';
    }
    var FOLD_TIP = { bands: 'Open every project', items: 'Open every item too', fold: 'Fold everything' };
    function foldStep() {
        var n = nextFold();
        Page.fold().setAllForPrefix('band:', n === 'fold');
        Page.fold().setAllForPrefix('item:', n !== 'items');
        draw();
    }

    /** One project's own icon on its band head: open it with its items folded -> open its items -> fold it. */
    function bandNext(projectId) {
        if (!rawBandOpen(projectId)) return 'bands';
        return mItems.some(function (i) { return i.projectId === projectId && rawItemOpen(i.id); }) ? 'fold' : 'items';
    }
    function bandStep(projectId) {
        var n = bandNext(projectId);
        Page.fold().set('band:' + projectId, n === 'fold');
        Page.fold().setMany(mItems.filter(function (i) { return i.projectId === projectId; }).map(function (i) { return 'item:' + i.id; }), n !== 'items');
        draw();
    }
    var BAND_TIP = { bands: 'Open this project', items: 'Open every item in this project', fold: 'Fold this project' };

    // ---- draw -------------------------------------------------------------------

    function passes(i) {
        if (mFilter.status && i.statusCode !== mFilter.status) return false;
        if (mFilter.assignee && i.assigneeCode !== mFilter.assignee) return false;
        if (mFilter.hideClosed && i.closed) return false;
        return true;
    }

    /** An item is shown when it passes the filter or any descendant does, so a match never loses its path. */
    function visibleIds(items) {
        var byParent = {};
        items.forEach(function (i) { (byParent[i.parentItemId || 0] = byParent[i.parentItemId || 0] || []).push(i); });
        var keep = {};
        function walk(i) {
            var any = passes(i);
            (byParent[i.id] || []).forEach(function (c) { if (walk(c)) any = true; });
            if (any) keep[i.id] = true;
            return any;
        }
        (byParent[0] || []).forEach(walk);
        return { keep: keep, byParent: byParent };
    }

    function countBelow(byParent, id) {
        var n = 0;
        (byParent[id] || []).forEach(function (c) { n += 1 + countBelow(byParent, c.id); });
        return n;
    }

    /** How many of the items under this one, at any depth, are still open. */
    function openBelow(byParent, id) {
        var n = 0;
        (byParent[id] || []).forEach(function (c) { n += (c.closed ? 0 : 1) + openBelow(byParent, c.id); });
        return n;
    }

    function draw() {
        var projects = Page.projects.filter(function (p) { return !mFilter.project || String(p.id) === mFilter.project; });
        if (!Page.projects.length) {
            $('pane-items').innerHTML = '<div class="sl-empty">Add a project on the Overview tab first. Items live inside a project.</div>';
            return;
        }
        var shown = 0;
        var html = projects.map(function (p) {
            var mine = mItems.filter(function (i) { return i.projectId === p.id; });
            var v = visibleIds(mine);
            var rows = [];
            (function emit(parent, depth) {
                (v.byParent[parent] || []).forEach(function (i, index, siblings) {
                    if (!v.keep[i.id]) return;
                    var folded = itemFolded(i.id);
                    rows.push(itemRow(i, depth, index, siblings.length, folded, (v.byParent[i.id] || []).length, countBelow(v.byParent, i.id), openBelow(v.byParent, i.id)));
                    shown++;
                    if (!folded) emit(i.id, depth + 1);
                });
            })(0, 0);
            var open = mine.filter(function (i) { return !i.closed; }).length;
            return '<div class="sl-band' + (bandFolded(p.id) ? ' collapsed' : '') + '" data-band="' + p.id + '" data-testid="items-band">' +
                '<div class="sl-band-head" data-band-toggle="' + p.id + '" data-testid="items-band-toggle">' +
                    '<span class="sl-grip" data-band-grip="' + p.id + '" title="Drag to move this project up or down" aria-label="Drag to move ' + esc(p.name) + '" data-testid="items-band-grip">&#8942;&#8942;</span>' +
                    '<span class="chev">&#9660;</span><span class="name">' + esc(p.name) + '</span>' +
                    '<span class="sl-muted">' + open + ' open of ' + mine.length + '</span>' + Page.copyButton(p) +
                    // Story 7127: the project's own Fold All icon, when it holds two or more items
                    (mine.length > 1 ? '<button type="button" class="sl-iconbtn" data-band-fold="' + p.id + '" data-fold-next="' + bandNext(p.id) + '" title="' + BAND_TIP[bandNext(p.id)] +
                        '" aria-label="' + BAND_TIP[bandNext(p.id)] + ': ' + esc(p.name) + '" data-testid="items-band-fold">' + (bandNext(p.id) === 'fold' ? '&#9656;&#9656;' : '&#9662;&#9662;') + '</button>' : '') +
                    (mine.length ? '<button type="button" class="sl-iconbtn" data-tick-all-in="' + p.id + '" title="Check or uncheck every item in this project" aria-label="Check or uncheck every item in ' +
                        esc(p.name) + '" data-testid="items-band-tick-all">&#10003;&#10003;</button>' : '') +
                    // Story 7033: Resequence the project's top-level items, as Daily Work does (Story 7006)
                    (mine.filter(isTop).length > 1 ? '<button type="button" class="sl-iconbtn" data-reseq-in="' + p.id + '" title="Resequence the items: not done first, done last" aria-label="Resequence the items of ' +
                        esc(p.name) + '" data-testid="items-band-reseq">' + RESEQ_ICON + '</button>' : '') +
                    // Story 7041: where new items and sub-items of this project go, top or bottom (Daily Work's arrow)
                    '<button type="button" class="sl-iconbtn sl-add-dir' + (addTop(p.id) ? ' top' : '') + '" data-add-dir="' + p.id + '" title="' + addDirTitle(p.id) +
                        '" aria-label="' + addDirTitle(p.id) + '" data-testid="items-band-add-dir">' + (addTop(p.id) ? '&#8593;' : '&#8595;') + '</button>' +
                    '<button type="button" class="sl-btn small" data-add-in="' + p.id + '" data-testid="items-band-add">+ Item</button></div>' +
                '<div class="sl-band-body">' + (rows.length ? rows.join('') : '<div class="sl-empty" style="padding:14px">Nothing here' +
                    (mine.length ? ' matches the filter.' : ' yet.') + '</div>') + '</div></div>';
        }).join('');
        $('pane-items').innerHTML = html;
        bind();
        SL.status(mItems.length + (mItems.length === 1 ? ' item' : ' items') + (filtering() ? ' | filtered, everything shown open' : ''));
        if (mFlashId) flashNow();
    }

    /** Skipped is the status coded 'cancelled' (named Skipped): closed for now, not done. */
    function isSkipped(i) { return i.statusCode === 'cancelled'; }
    /** The tick's state: 'on' (done), 'skip' (skipped) or '' (not done). Any other closed status counts as done. */
    function tickState(i) { return isSkipped(i) ? 'skip' : (i.closed ? 'on' : ''); }
    var TICK_TITLE = { '': 'Not done. Tap to mark it done', on: 'Done. Tap to skip it', skip: 'Skipped. Tap to mark it not done' };

    function itemRow(i, depth, index, siblingCount, folded, childCount, belowCount, openCount) {
        var s = Page.statusOf(i.statusCode);
        // The chip says what is INSIDE a folded item: how many, and how many of those are still open.
        var subs = childCount ? '<span class="sl-chip' + (openCount ? ' wait' : '') + '" data-testid="items-sub-count">' + childCount + (childCount === 1 ? ' sub-item' : ' sub-items') +
            (belowCount > childCount ? ', ' + belowCount + ' in all' : '') + (openCount ? ', ' + openCount + ' open' : ', all closed') + '</span>' : '';
        var grip = depth === 0 ? '<span class="sl-grip small" data-item-grip="' + i.id + '" title="Drag to move this item up or down" aria-label="Drag to move ' + esc(i.title) + '" data-testid="items-grip">&#8942;&#8942;</span>' : '';
        // One tap moves the item on a step -- no picker, no edit form. Three states, like the
        // Tests tab's cells: not done -> done (a tick) -> skipped (a dash: status Skipped -- not now, maybe
        // later) -> not done again (Tony, 2026-10-09).
        var t = tickState(i);
        // Story 5653 (2026-11-09): an item with sub-items follows them; its tick checks or unchecks them all
        var tickTitle = childCount ? 'Follows its sub-items, now ' + (t === 'on' ? 'done' : (t === 'skip' ? 'skipped' : 'not done')) + '. Tap to check or uncheck them all' : TICK_TITLE[t];
        var tick = '<button type="button" class="sl-tick' + (t ? ' ' + t : '') + '" data-tick="' + i.id + '" role="checkbox" aria-checked="' +
            (t === 'on' ? 'true' : (t === 'skip' ? 'mixed' : 'false')) + '" title="' + tickTitle + '" aria-label="' + tickTitle + ': ' + esc(i.title) +
            '" data-testid="items-tick">' + (t === 'on' ? '&#10003;' : (t === 'skip' ? '&#8211;' : '')) + '</button>';
        // Story 5695 (Echo), Release 5: Select puts a box on every row (solution-changes.js keeps what is ticked).
        var SC = window.SolutionChanges;
        var pick = SC && SC.selecting() ? '<input type="checkbox" class="sl-bulk-pick" data-bulk-pick="' + i.id + '"' + (SC.isPicked(i.id) ? ' checked' : '') +
            ' aria-label="Choose ' + esc(i.title) + '" data-testid="items-bulk-pick">' : '';
        var head = pick + grip + tick + '<button type="button" class="sl-pill" style="background:' + esc(s.colorHex || '#6B7280') + '" data-status-of="' + i.id +
                '" data-testid="items-status-btn">' + esc(i.statusName) + '</button>' +
            '<div class="main" data-fold="' + i.id + '" data-testid="items-title">' +
                '<div class="title"><span class="chev' + (folded ? ' folded' : '') + '">&#9660;</span> ' + esc(i.title) + ' ' + subs + waitsChip(i) + filesCount(i) + '</div>';
        // Every row carries the same tool strip, folded or not (Tony, 2026-10-12: a folded row had none, so
        // most rows -- they start folded -- could not be edited, viewed or copied without unfolding first).
        var tools = '<div class="tools">' +
                '<button type="button" class="sl-iconbtn sl-arrange-only" title="Move up" data-move="' + i.id + '" data-to="' + (index) + '"' + (index === 0 ? ' disabled' : '') + ' data-testid="items-up-btn">&#9650;</button>' +
                '<button type="button" class="sl-iconbtn sl-arrange-only" title="Move down" data-move="' + i.id + '" data-to="' + (index + 2) + '"' + (index >= siblingCount - 1 ? ' disabled' : '') + ' data-testid="items-down-btn">&#9660;</button>' +
                '<button type="button" class="sl-iconbtn" title="Add a sub-item" data-sub-of="' + i.id + '" data-testid="items-sub-btn">+</button>' +
                // 2026-12-10, Tony: the row's Check all / Uncheck all of its sub-items is gone ("I find myself only
                // ever touching it accidentally. I want it gone."). The item's own tick still offers it.
                // Story 7033: put the not-done sub-items first and the done ones last, each keeping its own order
                (childCount > 1 ? '<button type="button" class="sl-iconbtn" title="Resequence: not done first, done last" aria-label="Resequence the sub-items of ' + esc(i.title) +
                    '" data-reseq-of="' + i.id + '" data-testid="items-sub-reseq">' + RESEQ_ICON + '</button>' : '') +
                // Story 7037: the item's files -- add, link, take off
                '<button type="button" class="sl-iconbtn" title="Files on this item" aria-label="Files on ' + esc(i.title) + '" data-files-of="' + i.id + '" data-testid="items-files-btn">&#128206;</button>' +
                '<button type="button" class="sl-iconbtn" title="View" aria-label="View ' + esc(i.title) + '" data-view="' + i.id + '" data-testid="items-view-btn">&#128065;</button>' +
                '<button type="button" class="sl-iconbtn" title="Edit" data-edit="' + i.id + '" data-testid="items-edit-btn">&#9998;</button>' +
                '<button type="button" class="sl-iconbtn" title="Copy the title" aria-label="Copy the title ' + esc(i.title) + '" data-copy-item="' + i.id + '" data-testid="items-copy-btn">&#10697;</button>' +
                '<button type="button" class="sl-iconbtn" title="Delete" data-delete="' + i.id + '" data-testid="items-delete-btn">&#10005;</button>' +
            '</div>';
        if (folded) {
            return '<div class="sl-item folded' + (i.closed ? ' closed' : '') + (isSkipped(i) ? ' skipped' : '') + '" id="item-' + i.id + '" data-item-row="' + i.id + '" data-depth="' + depth + '" data-index="' + index + '" style="padding-left:' + (6 + depth * 18) +
                'px" data-testid="items-row">' + head + '</div>' + checkBoxes(i) + tools + '</div>';
        }
        var meta = [Page.personChip(i.assigneeCode, i.assigneeName)];
        if (i.priority && i.priority !== 3) meta.push('<span class="sl-chip' + (i.priority < 3 ? ' warn' : '') + '">P' + i.priority + '</span>');
        if (i.dueDate) meta.push('<span class="sl-muted">Due ' + SL.date(i.dueDate) + '</span>');
        if (i.completedDate) meta.push('<span class="sl-muted">Closed ' + SL.date(i.completedDate) + '</span>');
        if (i.logCount) meta.push('<span class="sl-muted">' + i.logCount + ' log</span>');
        return '<div class="sl-item' + (i.closed ? ' closed' : '') + (isSkipped(i) ? ' skipped' : '') + '" id="item-' + i.id + '" data-item-row="' + i.id + '" data-depth="' + depth + '" data-index="' + index + '" style="padding-left:' + (6 + depth * 18) + 'px" data-testid="items-row">' +
            head +
                '<div class="meta">' + meta.join('') + '</div>' +
                (i.detailPreview ? '<div class="preview sl-md" data-testid="items-detail">' + SL.md(i.detailPreview, i.detailPreview.length >= 300) + '</div>' : '') +
                filesChips(i) +
            '</div>' +
            checkBoxes(i) + tools + '</div>';
    }

    function each(selector, fn) { Array.prototype.forEach.call(document.querySelectorAll(selector), fn); }

    function bind() {
        // The project groups reorder the same way the Overview rows do; the order is the project's own.
        each('[data-band-grip]', function (g) { Page.wireProjectGrip(g, '[data-band]', 'data-band', draw); });
        each('[data-band-toggle]', function (h) {
            h.addEventListener('click', function (e) {
                if (e.target.closest('button') || e.target.closest('[data-band-grip]')) return;
                Page.fold().toggle('band:' + h.getAttribute('data-band-toggle'), true);
                draw();
            });
        });
        each('[data-fold]', function (t) {
            t.addEventListener('click', function () {
                Page.fold().toggle('item:' + t.getAttribute('data-fold'), true);
                draw();
            });
        });
        each('[data-band-fold]', function (b) { b.addEventListener('click', function () { bandStep(+b.getAttribute('data-band-fold')); }); });
        each('[data-add-in]',    function (b) { b.addEventListener('click', function () { openItem(0, +b.getAttribute('data-add-in'), null); }); });
        each('[data-sub-of]',    function (b) { b.addEventListener('click', function () {
            var parent = byId(+b.getAttribute('data-sub-of'));
            if (parent) openItem(0, parent.projectId, parent.id);
        }); });
        each('[data-edit]',      function (b) { b.addEventListener('click', function () { openItem(+b.getAttribute('data-edit'), 0, null); }); });
        each('[data-view]',      function (b) { b.addEventListener('click', function () { openItemView(+b.getAttribute('data-view')); }); });
        each('[data-files-of]',  function (b) { b.addEventListener('click', function () { openFilesSheet(+b.getAttribute('data-files-of')); }); });     // Story 7037
        each('#pane-items [data-file-open]', function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); viewFile(+b.getAttribute('data-file-open')); }); });
        each('[data-copy-item]', function (b) { b.addEventListener('click', function () { SL.guard(b, function () { return copyTitle(+b.getAttribute('data-copy-item')); }); }); });
        each('[data-item-grip]', wireItemGrip);
        each('[data-tick]', function (b) { b.addEventListener('click', function () { SL.guard(b, function () { return tickItem(+b.getAttribute('data-tick')); }); }); });
        each('[data-tick-all-in]', function (b) { b.addEventListener('click', function (e) {
            e.stopPropagation();                                                   // the band head folds on a click
            SL.guard(b, function () { return tickMany('project', +b.getAttribute('data-tick-all-in')); });
        }); });
        each('[data-add-dir]', function (b) { b.addEventListener('click', function (e) {     // Story 7041
            e.stopPropagation();                                                   // the band head folds on a click
            var pid = +b.getAttribute('data-add-dir');
            if (window.PicassoViewState) window.PicassoViewState.set(ADD_TOP_KEY + pid, addTop(pid) ? '0' : '1');
            draw();
            SL.status(addTop(pid) ? 'New items in this project go to the top of their list.' : 'New items in this project go to the bottom of their list.');
        }); });
        each('[data-reseq-in]', function (b) { b.addEventListener('click', function (e) {
            e.stopPropagation();                                                   // the band head folds on a click
            SL.guard(b, function () { return resequence('project', +b.getAttribute('data-reseq-in')); });
        }); });
        each('[data-reseq-of]', function (b) { b.addEventListener('click', function () { SL.guard(b, function () { return resequence('item', +b.getAttribute('data-reseq-of')); }); }); });
        each('[data-check]', function (b) { b.addEventListener('click', function () { SL.guard(b, function () { return tapCheck(+b.getAttribute('data-check-item'), b.getAttribute('data-check')); }); }); });
        each('[data-status-of]', function (b) { b.addEventListener('click', function () { openStatus(+b.getAttribute('data-status-of')); }); });
        each('[data-delete]',    function (b) { b.addEventListener('click', function () { removeItem(+b.getAttribute('data-delete')); }); });
        each('[data-move]',      function (b) { b.addEventListener('click', function () { moveItem(+b.getAttribute('data-move'), +b.getAttribute('data-to')); }); });
    }

    function byId(id) { return mItems.filter(function (i) { return i.id === id; })[0]; }

    /** Open the band and every ancestor of an item, so the item itself is on screen. */
    function reveal(itemId) {
        var i = byId(itemId);
        if (!i) return;
        Page.fold().set('band:' + i.projectId, false);
        for (var p = byId(i.parentItemId); p; p = byId(p.parentItemId)) Page.fold().set('item:' + p.id, false);
    }

    // ---- view / copy ----------------------------------------------------------------
    //
    // View is the read-only sepia page the Notes tab uses: the whole item, not the preview the
    // tree carries. Its Copy puts the same thing on the clipboard as plain text; the Copy button on a
    // row in the tree copies the title alone (Tony, 2026-10-09). View and its Copy fetch the item,
    // because only GET /items/{id} carries the full detail. The detail may have been written by
    // an outside agent, so it is drawn through SL.renderMarkdown and every other field esc()aped.

    var mViewItemId = 0;

    async function fetchItem(id, failText) {
        var r = await SL.get('/api/solutions/items/' + id);
        if (!r || !r.ok || !r.data) { SL.toast(SL.failText(r, failText)); return null; }
        return r.data;
    }

    /** The one-line summary under the title: project, status, who, priority, dates. Plain text. */
    function itemMetaBits(i) {
        var bits = [];
        if (i.projectName) bits.push(i.projectName);
        if (i.statusName) bits.push(i.statusName);
        bits.push(i.assigneeName || 'Nobody yet');
        if (i.priority && i.priority !== 3) bits.push('Priority ' + i.priority);
        if (i.dueDate) bits.push('Due ' + SL.date(i.dueDate));
        if (i.completedDate) bits.push('Closed ' + SL.date(i.completedDate));
        // Story 5653: a check box that is filled in says so, whether or not the boxes are shown.
        CHECKS.forEach(function (c) { if (i[c.field]) bits.push(c.label + ' ' + CHECK_WORD[i[c.field]]); });
        return bits;
    }

    async function openItemView(id) {
        var i = await fetchItem(id, 'That item could not be opened.');
        if (!i) return;
        mViewItemId = i.id;
        $('itemViewTitle').textContent = i.title;
        $('itemViewMeta').innerHTML = itemMetaBits(i).map(esc).join(' | ');
        if (i.detail) SL.renderMarkdown($('itemViewBody'), i.detail);
        else $('itemViewBody').innerHTML = '<p class="sl-sepia-empty">Nothing written here.</p>';
        // Sub-items come from the tree already on screen. A closed one is a green tick, never a
        // strike-through.
        var kids = mItems.filter(function (c) { return c.parentItemId === i.id; });
        $('itemViewSubs').innerHTML = kids.length ? '<h3 class="sl-sepia-h">Sub-items</h3>' + kids.map(function (c, n) {
            return '<div class="sl-sepia-step" data-testid="item-view-sub">' +
                '<div class="n"' + (isSkipped(c) ? ' style="background:#9CA3AF"' : (c.closed ? ' style="background:#15803D"' : '')) + '>' +
                    (isSkipped(c) ? '&#8211;' : (c.closed ? '&#10003;' : (n + 1))) + '</div>' +
                '<div class="t"><div class="st">' + esc(c.title) + '</div>' +
                '<div class="v sl-md">' + esc(c.statusName) + (c.assigneeName ? ' | ' + esc(c.assigneeName) : '') + '</div></div></div>';
        }).join('') : '';
        SL.open('itemViewOverlay');
        $('itemViewScroll').scrollTop = 0;
        window.SolutionLinks.mount($('itemViewLinks'), 'item', i.id, i.title);
        drawWaits(i);
    }

    // ---- what an item waits on (Story 5695, Echo) ---------------------------------------------------
    // A wait has a direction: this item waits on that one. Its View lists both ways -- what it waits on
    // and what waits on it -- each with its status, and + Waits on picks another item of the solution.

    async function drawWaits(i) {
        var host = $('itemViewWaits');
        if (!host) return;
        var r = await SL.get('/api/solutions/items/' + i.id + '/waits');
        if (mViewItemId !== i.id) return;
        var rows = r && r.ok && Array.isArray(r.data) ? r.data : [];
        var on = rows.filter(function (w) { return w.direction === 'waitsOn'; }), by = rows.filter(function (w) { return w.direction === 'blocks'; });
        function line(w) {
            return '<div class="sl-link-row' + (w.closed ? ' closed' : '') + '" data-testid="item-wait-row">' +
                '<button type="button" class="sl-link-open" data-wait-open="' + w.itemId + '" data-testid="item-wait-open">' +
                    SL.pill(w.statusName, w.colorHex) + (w.closed ? '<span class="sl-link-tick" aria-label="Closed">&#10003;</span>' : '') +
                    '<span class="sl-link-title">' + esc(w.title) + '</span><span class="sl-link-sub">' + esc(w.projectName || '') + '</span></button>' +
                (w.direction === 'waitsOn' ? '<button type="button" class="sl-iconbtn" data-wait-remove="' + w.id + '" title="Stop waiting on it" aria-label="Stop waiting on ' +
                    esc(w.title) + '" data-testid="item-wait-remove">&#10005;</button>' : '') + '</div>';
        }
        host.innerHTML = '<section class="sl-waits" data-testid="item-waits">' +
            '<div class="sl-waits-head"><span class="sl-waits-title">Waits on</span><span class="sl-chip">' + on.length + '</span>' +
                '<button type="button" class="sl-btn small" id="btnWaitAdd" data-testid="item-wait-add">+ Waits on</button></div>' +
            on.map(line).join('') +
            (by.length ? '<div class="sl-muted" style="margin-top:8px">Waiting on this one:</div>' + by.map(line).join('') : '') + '</section>';
        $('btnWaitAdd').addEventListener('click', function () {
            window.SolutionLinks.pick({ kind: 'item', id: i.id, title: i.title, targetKind: 'item', heading: 'What does "' + SL.plain(i.title, 80) + '" wait on?',
                onPick: async function (kind, otherId) {
                    var a = await SL.post('/api/solutions/items/' + i.id + '/waits', { dependsOnItemId: otherId });
                    if (!a || !a.ok) { window.Picasso.error(SL.failText(a, 'The wait could not be added.')); return; }
                    await load();
                    drawWaits(i);
                } });
        });
        Array.prototype.forEach.call(host.querySelectorAll('[data-wait-open]'), function (b) {
            b.addEventListener('click', function () { var id = +b.getAttribute('data-wait-open'); closeItemView(); mFlashId = id; draw(); });
        });
        Array.prototype.forEach.call(host.querySelectorAll('[data-wait-remove]'), function (b) {
            b.addEventListener('click', async function () {
                var w = on.filter(function (x) { return x.id === +b.getAttribute('data-wait-remove'); })[0];
                if (!w) return;
                var ok = await window.Picasso.confirmDelete('Both items stay as they are.', { title: 'Stop waiting: "' + SL.plain(i.title, 60) + '" waits on "' + SL.plain(w.title, 60) + '"?' });
                if (!ok) return;
                var d = await SL.del('/api/solutions/waits/' + w.id);
                if (!d || !d.ok) { window.Picasso.error(SL.failText(d, 'The wait could not be taken away.')); return; }
                await load();
                drawWaits(i);
            });
        });
    }

    function closeItemView() { SL.close('itemViewOverlay'); mViewItemId = 0; }

    function editFromItemView() {
        var id = mViewItemId;
        closeItemView();
        if (id) openItem(id, 0, null);
    }

    /** A row's Copy button: the item's title and nothing else, silently. */
    async function copyTitle(id) {
        var i = byId(id);
        if (!i) return;
        // No message when it works -- Tony knows it copied (2026-10-09); only a failure says so.
        if (!(await SL.copyText(i.title))) SL.toast('Could not copy -- the browser refused.');
    }

    /** The item as text: its title, its summary line, then the detail as it was written. */
    async function copyItem(id) {
        if (!id) return;
        var i = await fetchItem(id, 'That item could not be read.');
        if (!i) return;
        var text = i.title + '\n' + itemMetaBits(i).join(' | ') + (i.detail ? '\n\n' + i.detail : '');
        SL.toast(await SL.copyText(text) ? 'Copied: ' + SL.plain(i.title, 60) : 'Could not copy -- the browser refused.');
    }

    // ---- add / edit ---------------------------------------------------------------

    async function openItem(id, projectId, parentId) {
        mEditId = id; mEditProjectId = projectId; mEditParentId = parentId;
        SL.warn('itemWarn', '');
        var i = { title: '', detail: '', statusCode: Page.lookups.statuses.length ? Page.lookups.statuses[0].code : '',
                  assigneeCode: '', priority: 3, dueDate: null, projectId: projectId };
        if (id) {
            var r = await SL.get('/api/solutions/items/' + id);          // the tree carries only a preview of the detail
            if (!r || !r.ok) { SL.toast(SL.failText(r, 'That item could not be opened.')); return; }
            i = r.data;
        }
        var parent = parentId ? byId(parentId) : null;
        $('itemTitleBar').textContent = id ? 'Edit item' : (parent ? 'New sub-item' : 'New item');
        $('itemContext').textContent = parent ? 'Under: ' + parent.title : '';
        $('iTitle').value = i.title || '';
        $('iDetail').value = i.detail || '';
        $('iDue').value = SL.date(i.dueDate);
        SL.fillSelect($('iStatus'), Page.statusOptions(), i.statusCode);
        SL.fillSelect($('iAssignee'), Page.memberOptions('Nobody yet', i.assigneeCode), i.assigneeCode || '');
        SL.setSelect($('iPriority'), i.priority || 3);
        // A top-level item can change project here; a sub-item follows its parent.
        $('iProjectFld').hidden = !!(parent || (id && i.parentItemId));
        SL.fillSelect($('iProject'), Page.projectOptions(), String(i.projectId || projectId));
        SL.open('itemOverlay');
        $('iTitle').focus();
    }

    async function saveItem() {
        var title = $('iTitle').value.trim();
        if (!title) { SL.warn('itemWarn', 'An item needs a title.'); return; }
        var due = SL.toIsoDate($('iDue').value);
        if (due === null) { SL.warn('itemWarn', 'The due date should look like 09/17/2026.'); return; }
        var body = { title: title, detail: $('iDetail').value, statusCode: $('iStatus').value,
                     assigneeCode: $('iAssignee').value, priority: +$('iPriority').value };
        body.dueDate = due;                // '' clears the date (Story 5766); left out it would be kept
        var r;
        if (mEditId) {
            r = await SL.put('/api/solutions/items/' + mEditId, body);
            var chosen = +$('iProject').value;
            if (r && r.ok && !$('iProjectFld').hidden && chosen && chosen !== r.data.projectId)
                r = await SL.post('/api/solutions/items/' + mEditId + '/move', { projectId: chosen });
        } else {
            var projectId = mEditParentId ? mEditProjectId : (+$('iProject').value || mEditProjectId);
            if (mEditParentId) body.parentItemId = mEditParentId;
            if (addTop(projectId)) body.atTop = true;                       // Story 7041: the band's arrow
            r = await SL.post('/api/solutions/projects/' + projectId + '/items', body);
        }
        if (!r || !r.ok) { SL.warn('itemWarn', SL.failText(r, 'The item could not be saved.')); return; }
        SL.close('itemOverlay');
        if (mEditParentId) Page.fold().set('item:' + mEditParentId, false);      // a new sub-item must be visible
        mFlashId = r.data.id;
        await refresh();
    }

    // ---- status, move, delete --------------------------------------------------------

    function openStatus(id) {
        var i = byId(id);
        if (!i) return;
        mStatusItemId = id;
        $('statusTitle').textContent = i.title;
        $('statusChoices').innerHTML = Page.lookups.statuses.map(function (s) {
            return '<li><button type="button" class="sl-pill" style="background:' + esc(s.colorHex || '#6B7280') + ';font-size:13px;padding:6px 14px" data-pick="' +
                esc(s.code) + '" data-testid="status-choice">' + esc(s.name) + '</button>' +
                (s.code === i.statusCode ? '<span class="sl-muted">now</span>' : '') + '</li>';
        }).join('');
        each('[data-pick]', function (b) { b.addEventListener('click', function () { setStatus(b.getAttribute('data-pick')); }); });
        SL.open('statusOverlay');
    }

    async function setStatus(code) {
        SL.close('statusOverlay');
        var r = await SL.post('/api/solutions/items/' + mStatusItemId + '/status', { statusCode: code });
        if (!r || !r.ok) { SL.toast(SL.failText(r, 'The status could not be changed.')); return; }
        mFlashId = mStatusItemId;
        await refresh();
    }

    // The tick: not done -> Done -> Skipped -> In progress.
    // Story 5653 (2026-11-09): an item WITH sub-items follows them (the server closes it when every sub-item is
    // closed and reopens it when one opens), so its own tick is the Check all / Uncheck all of its sub-items.
    // An item with none is the thing itself and ticks as before.
    async function tickItem(id) {
        var i = byId(id);
        if (!i) return;
        if (mItems.some(function (c) { return c.parentItemId === id; })) return tickMany('item', id);
        var t = tickState(i);
        var code = t === '' ? 'done' : (t === 'on' ? 'cancelled' : 'inprogress');
        var r = await SL.post('/api/solutions/items/' + id + '/status', { statusCode: code });
        if (!r || !r.ok) { SL.toast(SL.failText(r, 'The item could not be ' + (t === '' ? 'marked done.' : (t === 'on' ? 'skipped.' : 'reopened.')))); return; }
        // No message: the row turning green (or back) and its flash say it; a dialog on every tick
        // was one tap too many (Tony, 2026-10-08). Story 5653: the row stays where it is on screen.
        await keepSpot(id, refresh);
    }

    // Check all / Uncheck all: every item in a project, or every sub-item (any depth) under one
    // item -- the item itself is left alone. One dialog both asks which and names what it will
    // touch. It does what the tick does, one item at a time through the same status call, so the
    // server's wake-the-parents rule and the agent door are unchanged. Check all closes the open
    // ones (Done); Uncheck all reopens the closed ones (In progress). Items already in the asked
    // state are not sent, so pressing it twice changes nothing the second time.
    async function tickMany(scope, id) {
        var targets, what;
        if (scope === 'project') {
            var p = Page.projects.filter(function (x) { return x.id === id; })[0];
            targets = mItems.filter(function (i) { return i.projectId === id; });
            what = 'The project "' + (p ? p.name : '') + '" holds ';
        } else {
            var parent = byId(id);
            if (!parent) return;
            targets = descendants(id);
            // Story 5653: the item follows its sub-items -- all closed closes it, one reopened reopens it
            what = 'Under "' + parent.title + '" (it follows its sub-items: closed when they all are): ';
        }
        var open = targets.filter(function (i) { return !i.closed; });
        var closed = targets.filter(function (i) { return i.closed; });
        if (!targets.length) return;
        var buttons = [];
        if (open.length)   buttons.push({ label: 'Check all', value: 'check', style: 'primary', isDefault: true });
        if (closed.length) buttons.push({ label: 'Uncheck all', value: 'uncheck', style: open.length ? 'plain' : 'primary', isDefault: !open.length });
        buttons.push({ label: 'Cancel', value: 'cancel', style: 'plain' });
        var message = what + targets.length + (scope === 'item' ? (targets.length === 1 ? ' sub-item' : ' sub-items') : (targets.length === 1 ? ' item' : ' items')) +
            ' at every level: ' + open.length + ' open and ' + closed.length + ' closed.' +
            (open.length ? '\n\nCheck all closes the ' + open.length + ' open ' + (open.length === 1 ? 'one' : 'ones') + ' (Done).' : '') +
            (closed.length ? '\n\nUncheck all reopens the ' + closed.length + ' closed ' + (closed.length === 1 ? 'one' : 'ones') + ' (In progress).' : '');
        var answer;
        try {
            var dlg = await window.Picasso.dialog();
            answer = await dlg.show({ kind: 'question', title: 'Check or uncheck all', message: message, buttons: buttons, escape: 'cancel' });
        } catch (e) {
            SL.toast('The question could not be shown, so nothing was changed: ' + (e && e.message ? e.message : 'the dialog did not load.'));
            return;
        }
        if (answer !== 'check' && answer !== 'uncheck') return;
        var send = answer === 'check' ? open : closed;
        var code = answer === 'check' ? 'done' : 'inprogress';
        var verb = answer === 'check' ? 'Closing' : 'Reopening';
        for (var n = 0; n < send.length; n++) {
            SL.status(verb + ' ' + (n + 1) + ' of ' + send.length);
            var r = await SL.post('/api/solutions/items/' + send[n].id + '/status', { statusCode: code });
            if (!r || !r.ok) {
                await refresh();
                SL.toast(SL.failText(r, '"' + send[n].title + '" could not be ' + (answer === 'check' ? 'closed.' : 'reopened.')) +
                    '\n\n' + n + ' of ' + send.length + ' were changed before it stopped.');
                return;
            }
        }
        // Like the single tick, success says nothing: the rows turning green (or back) say it.
        if (scope === 'item') Page.fold().set('item:' + id, false);                // show what changed
        else Page.fold().set('band:' + id, false);
        // Story 5653: the item (or the project's band) tapped stays where it is on screen
        await keepSpot(scope === 'item' ? id : '[data-band="' + id + '"]', refresh, scope === 'item');
    }

    // ---- Story 7033: Resequence ---------------------------------------------------------------
    // Tony (2026-12-09): "Echo needs the feature, the icon that lets you resequence not done subitems to come before
    // done ones, but otherwise retain list order. It needs the same option for items themselves. Note: see the icon
    // used and how it is implemented in daily work." Daily Work's Resequence (Story 7006): one level only (an item's
    // own sub-items, or a project's top-level items), not done first, closed (done, skipped) last, each group in its
    // own order, confirmed first. The icon is Daily Work's: an open circle over a green tick, never an arrow.
    // Story 7033: an SVG, not two stacked font glyphs (their line boxes pushed the tick under the button's bottom edge)
    var RESEQ_ICON = '<svg class="sl-reseq-ico" aria-hidden="true" viewBox="0 0 12 16" width="12" height="16">' +
        '<circle cx="6" cy="4.5" r="3.2" fill="none" stroke="currentColor" stroke-width="1.4"/>' +
        '<path d="M2.4 11.4 L5 14 L9.8 9" fill="none" stroke="#15803D" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    function isTop(i) { return !i.parentItemId; }
    /** The siblings in their order, not done first, closed last (each group stable). */
    function resequenceOrder(kids) {
        return kids.filter(function (k) { return !k.closed; }).concat(kids.filter(function (k) { return k.closed; }));
    }
    function siblingsOf(scope, id) {
        var kids = mItems.filter(function (i) { return scope === 'item' ? i.parentItemId === id : (i.projectId === id && isTop(i)); });
        return kids.sort(function (a, b) { return (a.sortOrder - b.sortOrder) || (a.id - b.id); });
    }
    async function resequence(scope, id) {
        var kids = siblingsOf(scope, id), order = resequenceOrder(kids);
        var owner = scope === 'item' ? byId(id) : Page.projects.filter(function (p) { return p.id === id; })[0];
        var what = scope === 'item' ? 'sub-items of "' + (owner ? owner.title : 'this item') + '"' : 'items of ' + (owner ? '"' + owner.name + '"' : 'this project');
        var same = order.every(function (k, n) { return k.id === kids[n].id; });
        if (same) { await window.Picasso.message('The ' + what + ' are already in that order: not done first, done last.'); return; }
        var open = order.filter(function (k) { return !k.closed; }).length;
        var ok = await window.Picasso.yesNo('Resequence the ' + what + '?\n\nThe ' + open + ' not done go on top and the ' + (order.length - open) +
            ' done or skipped go to the bottom. Each group keeps its own order.', { title: 'Resequence' });
        if (!ok) return;
        var r = await SL.post(scope === 'item' ? '/api/solutions/items/' + id + '/resequence' : '/api/solutions/projects/' + id + '/items/resequence', {});
        if (!r || !r.ok) { SL.toast(SL.failText(r, 'The new order was not saved.')); return; }
        if (scope === 'item') Page.fold().set('item:' + id, false);                // show the new order
        else Page.fold().set('band:' + id, false);
        await keepSpot(scope === 'item' ? id : '[data-band="' + id + '"]', refresh, scope === 'item');
    }

    /** Every item under this one, at any depth, in tree order. */
    function descendants(id) {
        var out = [];
        mItems.forEach(function (c) { if (c.parentItemId === id) { out.push(c); out = out.concat(descendants(c.id)); } });
        return out;
    }

    // Drag a TOP-LEVEL item up or down among its siblings in the same project. Sub-items keep
    // the arrows. The rows are a flat list (a parent's sub-items follow it), so the DOM is not
    // shuffled while dragging; a line shows where it will land, and the drop calls the same
    // move the arrows use. Listeners go on the document, never pointer capture.
    function wireItemGrip(grip) {
        grip.addEventListener('click', function (e) { e.stopPropagation(); });
        grip.addEventListener('pointerdown', function (down) {
            var id = +grip.getAttribute('data-item-grip');
            var me = byId(id);
            var row = grip.closest('[data-item-row]');
            var band = row ? row.closest('[data-band]') : null;
            if (!me || !band) return;
            down.preventDefault(); down.stopPropagation();
            row.classList.add('dragging');
            var target = null, after = false;
            function tops() { return Array.prototype.filter.call(band.querySelectorAll('[data-item-row][data-depth="0"]'), function (r) { return r !== row; }); }
            function clearMark() { Array.prototype.forEach.call(band.querySelectorAll('.sl-drop-before, .sl-drop-after'), function (r) { r.classList.remove('sl-drop-before', 'sl-drop-after'); }); }
            function onMove(ev) {
                var scroller = $('slBody'), box = scroller.getBoundingClientRect();
                if (ev.clientY < box.top + 48) scroller.scrollTop -= 14;
                if (ev.clientY > box.bottom - 48) scroller.scrollTop += 14;
                var under = document.elementFromPoint(ev.clientX, ev.clientY);
                var over = under && under.closest ? under.closest('[data-item-row]') : null;
                if (over && over.closest('[data-band]') !== band) over = null;
                if (over && over.getAttribute('data-depth') !== '0') {
                    // over a sub-item: the drop point is its top-level ancestor
                    var anc = byId(+over.getAttribute('data-item-row'));
                    while (anc && anc.parentItemId) anc = byId(anc.parentItemId);
                    over = anc ? band.querySelector('[data-item-row="' + anc.id + '"]') : null;
                }
                clearMark();
                if (!over || over === row) { target = null; return; }
                var r = over.getBoundingClientRect();
                after = ev.clientY > r.top + r.height / 2;
                target = over;
                over.classList.add(after ? 'sl-drop-after' : 'sl-drop-before');
            }
            function onUp() {
                document.removeEventListener('pointermove', onMove);
                document.removeEventListener('pointerup', onUp);
                document.removeEventListener('pointercancel', onUp);
                row.classList.remove('dragging');
                clearMark();
                if (!target) return;
                // Final 1-based position among the top-level siblings, counted without the dragged row.
                var others = tops();
                var pos = others.indexOf(target) + (after ? 2 : 1);
                if (pos !== +row.getAttribute('data-index') + 1) moveItem(id, pos);
            }
            document.addEventListener('pointermove', onMove);
            document.addEventListener('pointerup', onUp);
            document.addEventListener('pointercancel', onUp);
        });
    }

    async function moveItem(id, toSortOrder) {
        var i = byId(id);
        if (!i) return;
        var r = await SL.post('/api/solutions/items/' + id + '/move', { parentItemId: i.parentItemId || 0, sortOrder: toSortOrder });
        if (!r || !r.ok) { SL.toast(SL.failText(r, 'The item could not be moved.')); return; }
        mFlashId = id;
        await load();
    }

    async function removeItem(id) {
        var i = byId(id);
        if (!i) return;
        var below = countDescendants(id);
        var question = 'Delete the item "' + i.title + '" (' + i.statusName + ')?' +
            (below ? '\n\nThis also deletes the ' + below + (below === 1 ? ' sub-item' : ' sub-items') + ' under it.' : '') +
            '\n\nLog entries about it are kept.\n\nThis cannot be undone.';
        if (!window.confirm(question)) return;
        var r = await SL.del('/api/solutions/items/' + id);
        if (!r || !r.ok) { SL.toast(SL.failText(r, 'The item could not be deleted.')); return; }
        await refresh();
    }

    function countDescendants(id) {
        var n = 0;
        mItems.forEach(function (c) { if (c.parentItemId === id) n += 1 + countDescendants(c.id); });
        return n;
    }

    /** Items changed: redraw the tree and let the header's counts catch up. */
    async function refresh() {
        await Promise.all([load(), Page.reload()]);
    }

    // Story 5653 (2026-11-09): Tony, ticking items: "as I check and uncheck items, the page jumps around and I lose
    // my spot." A tick used to flash the row through flashNow, which scrolls it to the MIDDLE of the screen. A tick
    // (and a check box, and Check all) now keeps the row it was tapped on exactly where it was on screen: measure the
    // row before, do the work and the redraw, then move the scroll by however far the row moved. The row still
    // flashes, without any scrolling.
    // `where` is an item id or a CSS selector (Check all on a project keeps its band head still); `flash` false for
    // the check boxes, which never flashed.
    async function keepSpot(where, work, flash) {
        function find() { return typeof where === 'number' ? $('item-' + where) : document.querySelector(where); }
        var before = find(), top = before ? before.getBoundingClientRect().top : null;
        await work();
        var row = find(), scroller = $('slBody');
        if (!row) return;
        if (top !== null && scroller) scroller.scrollTop += row.getBoundingClientRect().top - top;
        if (flash !== false) row.classList.add('flash');
    }

    function flashNow() {
        var id = mFlashId;
        mFlashId = 0;
        // Open the path to it -- its project band and every folded parent -- then draw. The row is in the DOM
        // even inside a folded band (display:none), so this cannot be skipped when the row is found (2026-10-16).
        reveal(id); draw();
        var row = $('item-' + id);
        if (!row) return;
        row.classList.add('flash');
        row.scrollIntoView({ block: 'center' });
    }

    // ---- filters ----------------------------------------------------------------------

    function fillFilters() {
        SL.fillSelect($('fItemProject'), Page.projectOptions('All projects'), mFilter.project);
        SL.fillSelect($('fItemStatus'), [{ value: '', label: 'Any status' }].concat(Page.statusOptions()), mFilter.status);
        SL.fillSelect($('fItemAssignee'), Page.memberOptions('Anyone'), mFilter.assignee);
        $('fItemHideClosed').checked = mFilter.hideClosed;
    }

    function readFilters() {
        mFilter = { project: $('fItemProject').value, status: $('fItemStatus').value,
                    assignee: $('fItemAssignee').value, hideClosed: $('fItemHideClosed').checked };
        saveFilter();
        draw();
    }

    // ---- the tab ------------------------------------------------------------------------

    Page.registerTab('items', {
        init: function () {
            loadFilter();
            ['fItemProject', 'fItemStatus', 'fItemAssignee', 'fItemHideClosed'].forEach(function (id) {
                $(id).addEventListener('change', readFilters);
            });
            $('btnAddItem').addEventListener('click', function () {
                var first = mFilter.project ? +mFilter.project : (Page.projects.length ? Page.projects[0].id : 0);
                if (!first) { SL.toast('Add a project on the Overview tab first.'); return; }
                Page.fold().set('band:' + first, false);
                openItem(0, first, null);
            });
            Array.prototype.forEach.call(document.querySelectorAll('[data-items-view]'), function (b) {
                b.addEventListener('click', function () { setView(b.getAttribute('data-items-view')); Page.tabs.items.show(); });
            });
            mFoldAll = window.PicassoFoldAll.attach($('btnItemsFoldAll'), {
                scope: $('pane-items'),
                next: function () { var n = nextFold(); return { fold: n === 'fold', tip: FOLD_TIP[n] }; },
                step: foldStep
            });
            $('btnItemsChecks').addEventListener('click', toggleChecks);
            paintChecksButton();
            if (window.PicassoViewState) window.PicassoViewState.sync(ADD_TOP_KEY).then(function (changed) {   // Story 7041
                if (changed && currentView() === 'tree' && !$('pane-items').hidden && mItems.length) draw();
            });
            if (window.PicassoViewState) window.PicassoViewState.sync(CHECKS_KEY).then(function (changed) {
                paintChecksButton();
                if (changed && currentView() === 'tree' && !$('pane-items').hidden && mItems.length) draw();
            });
            // Story 5653 (2026-11-09): the tools head row expands and collapses, remembered.
            window.Picasso.rollup.attach({ key: 'leo.sl.items.tools.collapsed', pane: $('toolbar-items'), toggle: $('itemToolsToggle') });
            $('itemCancel').addEventListener('click', function () { SL.close('itemOverlay'); });
            $('itemX').addEventListener('click', function () { SL.close('itemOverlay'); });     // Story 7036: the sepia sheet's X
            // Story 7037: the files sheet
            $('itemFilesX').addEventListener('click', function () { SL.close('itemFilesOverlay'); });
            $('itemFilesClose').addEventListener('click', function () { SL.close('itemFilesOverlay'); });
            $('itemFilesAdd').addEventListener('click', function () { $('itemFilesInput').click(); });
            $('itemFilesInput').addEventListener('change', function () { uploadToItem($('itemFilesInput').files); });
            $('itemFilesSearch').addEventListener('input', drawFilesSheet);
            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape' && $('itemFilesOverlay').classList.contains('open')) SL.close('itemFilesOverlay');
            });
            $('itemSave').addEventListener('click', function () { SL.guard($('itemSave'), saveItem); });
            $('statusCancel').addEventListener('click', function () { SL.close('statusOverlay'); });
            $('itemViewClose').addEventListener('click', closeItemView);
            $('itemViewEdit').addEventListener('click', editFromItemView);
            // Story 5695 (Echo), Release 5: an item made into a note.
            $('itemViewMake').addEventListener('click', function () {
                var id = mViewItemId; closeItemView(); window.SolutionChanges.promote('item', id, 'note');
            });
            $('itemViewCopy').addEventListener('click', function () {
                SL.guard($('itemViewCopy'), function () { return copyItem(mViewItemId); });
            });
            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape' && $('itemViewOverlay').classList.contains('open')) closeItemView();
            });
        },
        show: function () {
            var v = currentView();
            if (window.SolutionChanges && window.SolutionChanges.viewsLoadedFor() !== Page.id) window.SolutionChanges.loadViews();
            paintViewSwitch(v);
            if (v === 'now' && window.SolutionLens) { window.SolutionLens.show($('pane-items')); return; }
            if (window.SolutionLens) window.SolutionLens.hide();
            fillFilters(); load();
        },
        /** Story 5695 (Echo), Release 5: draw the tree again (Select on or off). */
        redraw: function () { if (currentView() === 'tree') draw(); },
        /** Story 5695 (Echo), Release 5: what a saved view keeps -- the filters and Projects or Now. */
        viewState: function () {
            return { project: mFilter.project, status: mFilter.status, assignee: mFilter.assignee, hideClosed: !!mFilter.hideClosed, view: currentView() };
        },
        /** Story 5695 (Echo), Release 5: a saved view chosen -- its filters and view, then the tab again. */
        applyView: function (f) {
            mFilter = { project: f.project || '', status: f.status || '', assignee: f.assignee || '', hideClosed: !!f.hideClosed };
            saveFilter(); setView(f.view === 'now' ? 'now' : 'tree');
            Page.tabs.items.show();
        },
        /** Story 5695 (Echo): the view the tab opens on next -- 'tree' or 'now'. */
        openView: function (v) { setView(v); },
        /** Story 5695 (Echo): from the lens or the Now band -- the item in its place in the tree, flashed. */
        showInTree: function (itemId) {
            // A filter could hide it: the project, status and person filters step aside (Hide closed stays, the item is open).
            mFilter.project = ''; mFilter.status = ''; mFilter.assignee = ''; saveFilter();
            setView('tree'); mFlashId = itemId; Page.go('items');
        },
        /** From the Overview: open Items narrowed to one project, with that band open. */
        openProject: function (projectId) {
            mFilter.project = String(projectId);
            Page.fold().set('band:' + projectId, false);
            Page.go('items');
        },
        /** From a deep link: scroll to one item and flash it. */
        flash: function (itemId) { mFlashId = itemId; }
    });
})();
