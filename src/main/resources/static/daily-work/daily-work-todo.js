/* Story 6947: the To Do tab -- open stories in one standing order, the items left under each.
 *
 * Tony (2026-12-04): "some tab or other view that lets me sort stories and then tasks (items) within
 * story ... so I can sequence the order in which I need to address things on a given day. That would be
 * the equivalent of a task list or to do list." His choice: ONE standing order that carries over from day
 * to day (DailyWorkEntry.TodoRank), in its own tab; the items inside a story keep the checklist's order.
 *
 *   - Arrange (house rule: never arrows): grips appear on the stories; drag one to its new place; the
 *     order is saved on the drop (PUT /api/daily-work/entries/todo-order). The checklist's own Arrange
 *     orders the items inside a story.
 *   - Each story shows only what is still open on its checklist; tick an item here and it is done (a
 *     Done note for today, as anywhere else). A story with nothing left says so and offers Resolve.
 *   - The number and title open the story's own page.
 *
 *   DWTodo.load(host)   draw the tab; host = { reload(), openStory(id), resolve(id), logWork(), today(), esc, fail }
 */
(function () {
    'use strict';
    if (window.DWTodo) return;

    var H = null, mArranging = false, mStories = [];

    function esc(s) { return H.esc(s); }
    function titleOf(e) { return String(e.title || '').trim() || String(e.workDone || '').split(/\r?\n/)[0].trim() || '(no title)'; }

    async function load(host) {
        H = host;
        var box = document.getElementById('dwTodo');
        var r = await window.LWAuth.apiGet('/api/daily-work/entries?status=open&sort=todo&top=2000');
        if (!r || !r.ok || !Array.isArray(r.data)) { box.innerHTML = '<div class="dw-empty">' + esc(H.fail(r, 'Could not load the To Do list.')) + '</div>'; return; }
        mStories = r.data;
        var withItems = mStories.filter(function (e) { return e.itemCount > 0; });
        var items = [];
        if (withItems.length) {
            var ri = await window.LWAuth.apiGet('/api/daily-work/items?' + withItems.map(function (e) { return 'entryIds=' + e.id; }).join('&'));
            if (ri && ri.ok && Array.isArray(ri.data)) items = ri.data;
        }
        window.DWChecklist.setItems(items);
        render();
    }

    function render() {
        var box = document.getElementById('dwTodo');
        var n = mStories.length;
        document.getElementById('dwTodoCount').textContent = n ? '(' + n + (n === 1 ? ' open story' : ' open stories') + ')' : '';
        var btn = document.getElementById('btnTodoArrange');
        btn.hidden = n < 2;
        btn.classList.toggle('on', mArranging);
        btn.setAttribute('aria-pressed', mArranging ? 'true' : 'false');
        btn.innerHTML = mArranging ? '&#10003; Done arranging' : '&#8645; Arrange';
        box.classList.toggle('arranging', mArranging);
        if (!n) {
            box.innerHTML = '<div class="dw-empty" data-testid="dw-todo-empty">Nothing open. + Log work starts a story.</div>';
            return;
        }
        box.innerHTML = mStories.map(function (e, i) {
            var c = window.DWChecklist.counts(e.id);
            var left = c.total - c.closed;
            var body = c.total
                ? (left ? window.DWChecklist.html(e, { onlyOpen: true, title: 'Still to do' })
                        : '<div class="dw-td-done" data-testid="dw-todo-all-done">&#10003; Every action item is done. ' +   // Story 6981 (this file is no longer loaded; kept in step)
                          '<button type="button" class="dw-act resolve ready" data-td-resolve="' + e.id + '" data-testid="dw-todo-resolve"><span class="dw-act-ico">&#10003;</span>Resolve</button></div>')
                : '<div class="dw-td-none">No action items yet. <button type="button" class="dw-act" data-cl="add-item" data-entry="' + e.id + '" data-testid="dw-todo-add-item"><span class="dw-act-ico">&#9745;</span>Add an item</button></div>';
            return '<div class="dw-td' + (e.followUp ? ' follow' : '') + '" data-id="' + e.id + '" data-testid="dw-todo-story">' +
                '<div class="dw-td-head">' +
                    '<span class="dw-td-grip" data-td-grip title="Drag to put it in a new place" aria-hidden="true">&#8942;&#8942;</span>' +
                    '<span class="dw-td-rank" data-testid="dw-todo-rank">' + (i + 1) + '</span>' +
                    '<a class="dw-td-title" data-td-open="' + e.id + '" data-testid="dw-todo-title" href="/daily-work/story.html?id=' + e.id + '">' +
                        '<span class="dw-num">W-' + e.id + '</span> ' + esc(titleOf(e)) + '</a>' +
                    (e.followUp ? '<span class="dw-mark" title="Needs a follow-up">&#9873;</span>' : '') +
                    (c.total ? '<span class="dw-progress" title="Action items done">' + c.closed + '/' + c.total + '</span>' : '') +
                '</div>' +
                '<div class="dw-td-body">' + body + '</div>' +
            '</div>';
        }).join('');
    }

    // ---- Arrange the stories ------------------------------------------------------------------

    function startDrag(grip, down) {
        var row = grip.closest('.dw-td');
        var host = row ? row.parentNode : null;
        if (!row || !host) return;
        down.preventDefault();
        down.stopPropagation();
        row.classList.add('dragging');
        function order() { return Array.prototype.map.call(host.querySelectorAll(':scope > .dw-td'), function (r) { return +r.getAttribute('data-id'); }); }
        var before = order().join(',');
        var scroller = document.getElementById('dwBody');
        function onMove(ev) {
            var b = scroller.getBoundingClientRect();
            if (ev.clientY < b.top + 40) scroller.scrollTop -= 14;
            if (ev.clientY > b.bottom - 40) scroller.scrollTop += 14;
            var under = document.elementFromPoint(ev.clientX, ev.clientY);
            var over = under && under.closest ? under.closest('.dw-td') : null;
            if (!over || over === row || over.parentNode !== host) return;
            var rr = over.getBoundingClientRect();
            var ref = ev.clientY > rr.top + rr.height / 2 ? over.nextSibling : over;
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
            var r = await window.LWAuth.apiPost('/api/daily-work/entries/todo-order', { entryIds: ids }, 'PUT');
            if (!r || !r.ok) await window.Picasso.error(H.fail(r, 'The new order was not saved.'));
            var byId = {}; mStories.forEach(function (e) { byId[e.id] = e; });
            mStories = ids.map(function (id) { return byId[id]; }).filter(Boolean);
            render();
        }
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onUp);
    }

    function wire() {
        var box = document.getElementById('dwTodo');
        box.addEventListener('pointerdown', function (e) {
            var grip = mArranging && e.target.closest && e.target.closest('[data-td-grip]');
            if (grip) startDrag(grip, e);
        });
        box.addEventListener('click', function (e) {
            if (window.DWChecklist.handleClick(e)) return;
            var res = e.target.closest('[data-td-resolve]');
            if (res) { H.resolve(+res.getAttribute('data-td-resolve')); return; }
            var add = e.target.closest('.dw-td-none [data-cl="add-item"]');
            if (add) { window.DWChecklist.addItem(+add.getAttribute('data-entry'), null); }
        });
        document.getElementById('btnTodoArrange').addEventListener('click', function () { mArranging = !mArranging; render(); });
        document.getElementById('btnTodoLog').addEventListener('click', function () { H.logWork(); });
        window.DWChecklist.wire(box);
    }

    var wired = false;
    window.DWTodo = {
        load: function (host) { if (!wired) { wired = true; H = host; wire(); } return load(host); },
        reportHtml: function () { return document.getElementById('dwTodo').innerHTML; }
    };
})();
