/* Story 6936: a Daily Work story's checklist -- items with sub-items, as a Solutions project has.
 *
 * Tony (2026-12-04): "In solutions, I have projects, which have items, which have sub items. That is
 * the checklist. Each checklist has features, such as notes ... I want the same kind of thing here,
 * only it is story, which has list items as options. List items can have sub items. This would allow
 * me to not create a whole solution for each story."
 *
 * What it does on a story card (the Stories view):
 *   - the items as a tree; a sub-item list rolls up under its item (remembered per item, in the DB)
 *   - the round tick: open -> done; done or skipped -> open. Ticking writes "Done: <item>" as a note
 *     on the story for today, so the Days view shows it as work done that day. An item with sub-items
 *     follows them; ticking it ticks them all (as Solutions' Check all does).
 *   - tap an item's title: the item's sheet (title, due day, a note on it, its notes so far, Skip,
 *     Delete); the + on a row adds a sub-item under it
 *   - Arrange (house rule: never arrows): grips appear; drag an item among its siblings
 * The data comes from daily-work.js (GET /api/daily-work/items); every change goes through the API
 * and then the host reloads the list keeping the tapped row where it was on screen.
 *
 * Needs daily-work-sheet.js (DWSheet) and a host: DWChecklist.setHost({ reload(entryId, anchorSel),
 * esc, shortDay, today, fail, notesOf(entryId) }).
 *
 * Story 6981: the user sees "Action Items" now, never "Checklist" (Tony: "It Leonardo it should not be
 * called checklists ... as we have that concept already ... It should also be renamed in echo to match.").
 * Names in code, test ids, CSS classes and view-state keys keep "checklist" so nothing breaks.
 */
(function () {
    'use strict';
    if (window.DWChecklist) return;

    var KEY_FOLDED = 'echo.dw.items.folded';   // item ids whose sub-items are rolled up
    var MAX_FOLDED = 400;
    var H = null;                              // the host
    var mItemsByEntry = {};                    // entryId -> [item] (flat, in order)
    var mArranging = {};                       // entryId -> true while Arrange is on

    function VS() { return window.PicassoViewState; }
    function folded() {
        var raw = ''; try { raw = VS() ? (VS().get(KEY_FOLDED) || '') : ''; } catch (e) { raw = ''; }
        return raw ? raw.split(',') : [];
    }
    function setFolded(list) { try { if (VS()) VS().set(KEY_FOLDED, list.slice(-MAX_FOLDED).join(',')); } catch (e) { /* next time */ } }

    /** Story 6949: the story's add arrow (daily-work-items.js keeps it): true = new items go first. */
    function addTopFor(entryId) {
        try { return !!(window.PicassoViewState && window.PicassoViewState.get('echo.dw.items.addTop.' + entryId) === '1'); } catch (e) { return false; }
    }

    /** Story 6949: an item is closed when it is done or skipped; Not started, In progress and Blocked are open. */
    function isClosedItem(i) { return i.status === 'done' || i.status === 'skipped'; }

    function itemsOf(entryId) { return mItemsByEntry[entryId] || []; }
    function itemById(id) {
        var all = Object.keys(mItemsByEntry).reduce(function (a, k) { return a.concat(mItemsByEntry[k]); }, []);
        return all.filter(function (i) { return i.id === id; })[0] || null;
    }
    function kidsOf(entryId, parentId) {
        return itemsOf(entryId).filter(function (i) { return (i.parentId || null) === (parentId || null); });
    }

    /** Keep the items of the stories on the list (daily-work.js calls this after each load). */
    function setItems(list) {
        mItemsByEntry = {};
        (list || []).forEach(function (i) { (mItemsByEntry[i.entryId] = mItemsByEntry[i.entryId] || []).push(i); });
    }

    function counts(entryId) {
        var all = itemsOf(entryId);
        return { total: all.length, closed: all.filter(function (i) { return isClosedItem(i); }).length };
    }

    function tickHtml(i, hasKids) {
        var sym = i.status === 'done' ? '&#10003;' : (i.status === 'skipped' ? '&#8211;' : '');
        var tip = hasKids ? 'Follows its sub-items. Tap to ' + (!isClosedItem(i) ? 'tick them all' : 'open them all again')
                          : (!isClosedItem(i) ? 'Tick it: logs it as done today' : 'Open it again');
        return '<button type="button" class="dw-tick ' + i.status + '" data-cl="tick" data-item="' + i.id + '"' +
            ' data-testid="dw-item-tick" title="' + H.esc(tip) + '" aria-label="' + H.esc(tip) + '">' + sym + '</button>';
    }

    function rowHtml(entryId, i, foldedIds, onlyOpen) {
        var kids = kidsOf(entryId, i.id).filter(function (k) { return !onlyOpen || !isClosedItem(k); });
        var isFolded = kids.length && foldedIds.indexOf(String(i.id)) >= 0;
        var due = i.dueDate ? '<span class="dw-ci-due' + (!isClosedItem(i) && i.dueDate < H.today() ? ' late' : '') +
            '" title="Due">' + H.esc(H.shortDay(i.dueDate)) + '</span>' : '';
        var notes = i.noteCount ? '<span class="dw-ci-notes" title="Notes on it">&#128221; ' + i.noteCount + '</span>' : '';
        var doneKids = kids.filter(function (k) { return isClosedItem(k); }).length;
        return '<div class="dw-ci ' + i.status + (kids.length ? ' has-kids' : '') + (isFolded ? ' is-folded' : '') +
                '" data-item="' + i.id + '" data-testid="dw-item">' +
            '<div class="dw-ci-row">' +
                '<span class="dw-grip" data-cl="grip" title="Drag to arrange" aria-hidden="true">&#8942;&#8942;</span>' +
                (kids.length ? '<button type="button" class="dw-ci-chev" data-cl="fold" data-item="' + i.id + '" data-testid="dw-item-fold"' +
                    ' aria-expanded="' + (isFolded ? 'false' : 'true') + '" title="Show or hide its sub-items">&#9662;</button>'
                    : '<span class="dw-ci-chev none"></span>') +
                tickHtml(i, kids.length > 0) +
                '<a class="dw-ci-title" data-cl="open" data-item="' + i.id + '" data-testid="dw-item-title">' + H.esc(i.title) + '</a>' +
                (kids.length ? '<span class="dw-ci-count">' + doneKids + '/' + kids.length + '</span>' : '') +
                due + notes +
                // Story 6947 (Tony: "I cannot imagine how I would add a sub item"): the button says so.
                '<button type="button" class="dw-ci-sub" data-cl="sub" data-item="' + i.id + '" data-testid="dw-item-add-sub"' +
                    ' title="Add a sub-item under ' + H.esc(i.title) + '">+ Sub-item</button>' +
            '</div>' +
            (kids.length ? '<div class="dw-ci-kids" data-parent="' + i.id + '">' +
                kids.map(function (k) { return rowHtml(entryId, k, foldedIds, onlyOpen); }).join('') + '</div>' : '') +
        '</div>';
    }

    /**
     * The checklist block for a story. o.always = draw it even with no items (the story page);
     * o.onlyOpen = only what is still open (the To Do tab); o.title = the heading ('Action Items', Story 6981).
     * Story 6947: the heading carries + Add item, so adding is where the list is.
     */
    function html(entry, o) {
        o = o || {};
        var all = itemsOf(entry.id);
        if (!all.length && !o.always) return '';
        var c = counts(entry.id);
        var f = folded();
        var arranging = !!mArranging[entry.id];
        var shown = kidsOf(entry.id, null).filter(function (i) { return !o.onlyOpen || !isClosedItem(i); });
        return '<div class="dw-cl' + (arranging ? ' arranging' : '') + '" data-entry="' + entry.id + '" data-testid="dw-checklist">' +
            '<div class="dw-cl-head">' +
                '<span class="dw-cl-name">' + H.esc(o.title || 'Action Items') + '</span>' +   // Story 6981: was 'Checklist'
                '<span class="dw-sub" data-testid="dw-checklist-count">' + (c.total ? c.closed + ' of ' + c.total + ' done' : 'no action items yet') + '</span>' +
                '<span class="dw-spacer"></span>' +
                '<button type="button" class="dw-btn dw-cl-btn add" data-cl="add-item" data-entry="' + entry.id + '" data-testid="dw-checklist-add">+ Add item</button>' +
                (all.length > 1 ? '<button type="button" class="dw-btn dw-cl-btn' + (arranging ? ' on' : '') + '" data-cl="arrange" data-testid="dw-checklist-arrange"' +
                    ' aria-pressed="' + (arranging ? 'true' : 'false') + '" title="' + (arranging ? 'Done arranging' : 'Arrange the items') + '">&#8645; ' +
                    (arranging ? 'Done' : 'Arrange') + '</button>' : '') +
            '</div>' +
            '<div class="dw-ci-kids" data-parent="">' +
                shown.map(function (i) { return rowHtml(entry.id, i, f, o.onlyOpen); }).join('') +
            '</div>' +
        '</div>';
    }

    // ---- actions ----------------------------------------------------------------------------

    async function tick(id) {
        var i = itemById(id);
        if (!i) return;
        var next = !isClosedItem(i) ? 'done' : 'open';   // Story 6949: any open status ticks to done
        var r = await window.LWAuth.apiPost('/api/daily-work/items/' + id + '/status', { status: next, day: H.today() }, 'PUT');
        if (!r || !r.ok) { await window.Picasso.error(H.fail(r, 'The item was not changed.')); return; }
        await H.reload(i.entryId, '.dw-ci[data-item="' + id + '"]');
    }

    function toggleFold(id, el) {
        var row = el.closest('.dw-ci');
        var now = !row.classList.contains('is-folded');
        row.classList.toggle('is-folded', now);
        el.setAttribute('aria-expanded', now ? 'false' : 'true');
        var list = folded().filter(function (k) { return k !== String(id); });
        if (now) list.push(String(id));
        setFolded(list);
    }

    function fieldsHtml(i) {
        return '<label class="dw-nm-label" for="dwItTitle">Item</label>' +
            '<input type="text" id="dwItTitle" class="dw-nm-input" maxlength="300" autocomplete="off" data-testid="dw-item-sheet-title"' +
                ' placeholder="What needs doing" value="' + H.esc(i ? i.title : '') + '">' +
            '<label class="dw-nm-label" for="dwItDue">Due (optional)</label>' +
            '<input type="date" id="dwItDue" class="dw-nm-date" data-testid="dw-item-sheet-due" value="' + H.esc(i && i.dueDate ? i.dueDate : '') + '">';
    }

    /** + Item (parentId null) or the + on a row (a sub-item under it). */
    function addItem(entryId, parentId) {
        var parent = parentId ? itemById(parentId) : null;
        var story = H.entryTitle(entryId);
        window.DWSheet.open({
            badge: 'Item',
            title: parent ? 'Add a sub-item under: ' + parent.title : 'Add an action item to: ' + story,   // Story 6981
            html: fieldsHtml(null),
            onOpen: function (sh) { sh.querySelector('#dwItTitle').focus(); },
            onSave: async function (sh, warn) {
                var title = sh.querySelector('#dwItTitle').value.trim();
                if (!title) { warn('Give the item a title.'); sh.querySelector('#dwItTitle').focus(); return false; }
                var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + entryId + '/items',
                    { parentId: parentId || null, title: title, dueDate: sh.querySelector('#dwItDue').value || null, day: H.today(),
                      atTop: addTopFor(entryId) }, 'POST');   // Story 6949: the story's arrow (set on its To Do band)
                if (!r || !r.ok) { warn(H.fail(r, 'The item was not added.')); return false; }
                if (parentId) setFolded(folded().filter(function (k) { return k !== String(parentId); }));   // show where it went
                await H.reload(entryId, '.dw-cl[data-entry="' + entryId + '"]');
                return true;
            }
        });
    }

    /** Tap an item's title: its sheet -- change it, add a note on it, read its notes, skip it, delete it. */
    function openItem(id) {
        var i = itemById(id);
        if (!i) return;
        var notes = (H.notesOf(i.entryId) || []).filter(function (n) { return n.itemId === i.id; });
        var kids = kidsOf(i.entryId, i.id);
        var notesHtml = notes.length ? '<div class="dw-nm-label">Notes on it</div><div class="dw-it-notes" data-testid="dw-item-sheet-notes">' +
            notes.map(function (n) {
                return '<div class="dw-it-note"><b>' + H.esc(H.shortDay(n.noteDate)) + '</b>' +   // Story 6958: formatted
                    (window.DWFormat ? '<div class="sl-md">' + window.DWFormat.md(n.text) + '</div>' : ' ' + H.esc(n.text)) + '</div>';
            }).join('') + '</div>' : '';
        var skipLabel = i.status === 'skipped' ? 'Not skipped' : 'Skip';
        window.DWSheet.open({
            badge: 'Item',
            title: i.title,
            html: fieldsHtml(i) +
                // Story 6954: a closed item's closed day can be moved (paperwork done late)
                (isClosedItem(i) ? '<label class="dw-nm-label" for="dwItClosed">Closed on</label>' +
                    '<input type="date" id="dwItClosed" class="dw-nm-date" data-testid="dw-item-sheet-closed" max="' + H.today() + '" value="' +
                    H.esc(i.completedDate ? String(i.completedDate).slice(0, 10) : H.today()) + '">' : '') +
                '<label class="dw-nm-label" for="dwItNote">Add a note on it (optional)</label>' +
                '<textarea id="dwItNote" class="dw-nm-text small" rows="3" data-testid="dw-item-sheet-note" placeholder="What happened with it today"></textarea>' +
                notesHtml,
            extraHtml: '<button type="button" class="dw-btn danger" data-act="delete" data-testid="dw-item-sheet-delete">Delete</button>' +
                (kids.length ? '' : '<button type="button" class="dw-btn" data-act="skip" data-testid="dw-item-sheet-skip"' +
                    ' title="' + (i.status === 'skipped' ? 'Open it again' : 'Not needed after all: it counts as dealt with, with no Done note') + '">' + skipLabel + '</button>'),
            onOpen: function (sh) { var t = sh.querySelector('#dwItTitle'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); },
            onExtra: function (b) {
                var act = b.getAttribute('data-act');
                if (act === 'delete') deleteItem(i, kids.length);
                if (act === 'skip') skip(i);
            },
            onSave: async function (sh, warn) {
                var title = sh.querySelector('#dwItTitle').value.trim();
                var due = sh.querySelector('#dwItDue').value || null;
                var note = sh.querySelector('#dwItNote').value.trim();
                if (!title) { warn('Give the item a title.'); return false; }
                if (title !== i.title || (due || null) !== (i.dueDate || null)) {
                    var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + i.entryId + '/items/' + i.id,
                        { title: title, dueDate: due }, 'PUT');
                    if (!r || !r.ok) { warn(H.fail(r, 'The item was not saved.')); return false; }
                }
                if (note) {
                    var rn = await window.LWAuth.apiPost('/api/daily-work/entries/' + i.entryId + '/notes',
                        { noteDate: H.today(), text: note, itemId: i.id }, 'POST');
                    if (!rn || !rn.ok) { warn(H.fail(rn, 'The note was not saved.')); return false; }
                }
                var closed = sh.querySelector('#dwItClosed');   // Story 6954
                if (closed && closed.value && closed.value !== String(i.completedDate || '').slice(0, 10)) {
                    var rc = await window.LWAuth.apiPost('/api/daily-work/items/' + i.id + '/closed-date', { day: closed.value }, 'PUT');
                    if (!rc || !rc.ok) { warn(H.fail(rc, 'The closed date was not changed.')); return false; }
                }
                await H.reload(i.entryId, '.dw-ci[data-item="' + i.id + '"]');
                return true;
            }
        });
    }

    async function skip(i) {
        var next = i.status === 'skipped' ? 'open' : 'skipped';
        var r = await window.LWAuth.apiPost('/api/daily-work/items/' + i.id + '/status', { status: next, day: H.today() }, 'PUT');
        if (!r || !r.ok) { window.DWSheet.warn(H.fail(r, 'The item was not changed.')); return; }
        window.DWSheet.close();
        await H.reload(i.entryId, '.dw-ci[data-item="' + i.id + '"]');
    }

    async function deleteItem(i, kidCount) {
        var ok = await window.Picasso.confirmDelete('Delete action item: ' + i.title   /* Story 6981 */ + '?\n\n' +
            (kidCount ? 'Its ' + kidCount + (kidCount === 1 ? ' sub-item goes' : ' sub-items go') + ' with it, and so do their Done notes. ' : 'Its Done note goes with it. ') +
            'Notes written on it stay on the story. This cannot be undone.');
        if (!ok) return;
        var r = await window.LWAuth.apiPost('/api/daily-work/items/' + i.id + '?day=' + H.today(), null, 'DELETE');
        if (!r || !r.ok) { window.DWSheet.warn(H.fail(r, 'The item was not deleted.')); return; }
        window.DWSheet.close();
        await H.reload(i.entryId, '.dw-cl[data-entry="' + i.entryId + '"]');
    }

    // ---- Arrange: drag a grip; the order of that level is saved on drop ----------------------

    function toggleArrange(entryId) {
        mArranging[entryId] = !mArranging[entryId];
        H.repaint(entryId);
    }

    function startDrag(grip, down) {
        var row = grip.closest('.dw-ci');
        var host = row ? row.parentNode : null;
        var cl = grip.closest('.dw-cl');
        if (!row || !host || !cl) return;
        down.preventDefault();
        down.stopPropagation();
        row.classList.add('dragging');
        function order() {
            return Array.prototype.filter.call(host.children, function (c) { return c.classList.contains('dw-ci'); })
                .map(function (c) { return +c.getAttribute('data-item'); });
        }
        var before = order().join(',');
        var scroller = document.getElementById('dwBody') || document.scrollingElement;
        function onMove(ev) {
            var r0 = scroller.getBoundingClientRect ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
            if (ev.clientY < r0.top + 40) scroller.scrollTop -= 14;
            if (ev.clientY > r0.bottom - 40) scroller.scrollTop += 14;
            var under = document.elementFromPoint(ev.clientX, ev.clientY);
            var over = under && under.closest ? under.closest('.dw-ci') : null;
            if (!over || over === row || over.parentNode !== host) return;
            var r = over.getBoundingClientRect();
            var ref = ev.clientY > r.top + r.height / 2 ? over.nextSibling : over;
            if (ref === row || row.nextSibling === ref) return;
            host.insertBefore(row, ref);
        }
        async function onUp() {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.removeEventListener('pointercancel', onUp);
            row.classList.remove('dragging');
            var ids = order();
            if (ids.join(',') === before) return;
            var entryId = +cl.getAttribute('data-entry');
            var parent = host.getAttribute('data-parent');
            var r = await window.LWAuth.apiPost('/api/daily-work/entries/' + entryId + '/items/order',
                { parentId: parent ? +parent : null, itemIds: ids }, 'PUT');
            if (!r || !r.ok) await window.Picasso.error(H.fail(r, 'The new order was not saved.'));
            await H.reload(entryId, '.dw-cl[data-entry="' + entryId + '"]');
        }
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onUp);
    }

    /** One delegated listener on the list. Returns true when the click was the checklist's. */
    function handleClick(e) {
        var t = e.target.closest('[data-cl]');
        if (!t || !t.closest('.dw-cl, .dw-acts, .dw-tabtools')) return false;
        var what = t.getAttribute('data-cl');
        var id = +t.getAttribute('data-item');
        if (what === 'tick') tick(id);
        else if (what === 'fold') toggleFold(id, t);
        else if (what === 'open') openItem(id);
        else if (what === 'sub') { var it = itemById(id); if (it) addItem(it.entryId, id); }
        else if (what === 'arrange') toggleArrange(+t.closest('.dw-cl').getAttribute('data-entry'));
        else if (what === 'add-item') addItem(+t.getAttribute('data-entry'), null);
        else if (what === 'grip') return true;
        else return false;
        return true;
    }

    function wire(list) {
        list.addEventListener('pointerdown', function (e) {
            var grip = e.target.closest && e.target.closest('.dw-cl.arranging [data-cl="grip"]');
            if (grip) startDrag(grip, e);
        });
    }

    /** For print and the View sheet: the checklist as nested lines (a green tick on a done item). */
    function printHtml(entryId, esc, list) {
        var src = list || itemsOf(entryId);
        function kids(parentId) { return src.filter(function (i) { return (i.parentId || null) === (parentId || null); }); }
        function level(parentId, depth) {
            return kids(parentId).map(function (i) {
                var mark = i.status === 'done' ? '<span style="color:#1E7B34;font-weight:700">&#10003;</span>'
                         : (i.status === 'skipped' ? '<span style="color:#777">&#8211;</span>' : '<span style="color:#999">&#9675;</span>');
                return '<div style="margin-left:' + (depth * 16) + 'px">' + mark + ' ' +
                    '<span style="' + (!isClosedItem(i) ? '' : 'color:#555') + '">' + esc(i.title) + '</span>' +
                    (i.status === 'skipped' ? ' <i style="color:#777">(skipped)</i>' : '') +
                    (i.dueDate && !isClosedItem(i) ? ' <span style="color:#555">(due ' + esc(H.shortDay(i.dueDate)) + ')</span>' : '') +
                    '</div>' + level(i.id, depth + 1);
            }).join('');
        }
        return level(null, 0);
    }

    window.DWChecklist = {
        setHost: function (h) { H = h; },
        setItems: setItems,
        itemsOf: itemsOf,
        counts: counts,
        html: html,
        handleClick: handleClick,
        wire: wire,
        addItem: addItem,
        printHtml: printHtml
    };
})();
