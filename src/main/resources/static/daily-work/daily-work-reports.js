/* Story 6947: Daily Work reports -- the Reports tab, and the one-story report the story page prints.
 *
 * Tony (2026-12-04): "very sophisticated reporting options. We need to be able to print a day, print
 * a day that is not done, print a week, print what is not done in a week ... also print by resource,
 * print a story, etc, and anything else you can think of. Print - display or print, of course."
 *
 * Every report is built here from the API (stories, their notes, their checklists) as one clean HTML
 * report: Show draws it in the tab, Print or display hands it to the Leonardo Print menu (print,
 * display, download). Nothing here changes data.
 *
 *   DWReports.mount(host)            draw the Reports tab into host (once)
 *   DWReports.storyHtml(id)          Promise of the one-story report (the story page's Print)
 *   DWReports.KINDS                  the reports, for a probe
 */
(function () {
    'use strict';
    if (window.DWReports) return;

    var VS_KEY = 'echo.dw.reports.last';   // the last report chosen and its choices (this user, the DB)
    var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    // ---- small helpers ------------------------------------------------------------------------
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    /** Story 6958: notes, details and What I did print with their formatting. */
    function md(t) {
        return '<div class="sl-md" style="white-space:normal">' + (window.DWFormat ? window.DWFormat.md(t) : esc(t).replace(/\n/g, '<br>')) + '</div>';
    }
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function parse(s) {
        if (!s) return null;
        var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(s));
        return m ? new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0) : null;
    }
    function us(d) { return d ? pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear() : ''; }
    function dayName(d) { return d ? DAYS[d.getDay()] + ' ' + us(d) : ''; }
    function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
    function monday(d) { return addDays(d, -((d.getDay() + 6) % 7)); }
    function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
    function num(e) { return 'W-' + e.id; }
    function kb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : (n || 0) + ' bytes'; }   // Story 6949
    function titleOf(e) { return String(e.title || '').trim() || String(e.workDone || '').split(/\r?\n/)[0].trim() || '(no title)'; }
    function fail(r, f) { return window.LWAuth.errorText(r, f); }
    function vsGet(k) { try { return window.PicassoViewState ? window.PicassoViewState.get(k) : null; } catch (e) { return null; } }
    function vsSet(k, v) { try { if (window.PicassoViewState) window.PicassoViewState.set(k, v); } catch (e) { /* next time */ } }

    async function get(url, what) {
        var r = await window.LWAuth.apiGet(url);
        if (!r || !r.ok) throw new Error(fail(r, 'Could not read ' + what + '.'));
        return r.data;
    }
    function q(params) {
        return Object.keys(params).filter(function (k) { return params[k] != null && params[k] !== ''; })
            .map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    }
    async function stories(params) { return get('/api/daily-work/entries?' + q(Object.assign({ top: 2000 }, params)), 'the stories'); }
    async function notesOf(ids, from, to) {
        if (!ids.length) return [];
        return get('/api/daily-work/notes?' + ids.map(function (id) { return 'entryIds=' + id; }).join('&') +
            (from ? '&from=' + from : '') + (to ? '&to=' + to : '') + '&top=5000', 'the notes');
    }
    async function itemsOf(ids) {
        if (!ids.length) return [];
        return get('/api/daily-work/items?' + ids.map(function (id) { return 'entryIds=' + id; }).join('&'), 'the checklists');
    }
    function group(list, key) { var m = {}; list.forEach(function (x) { (m[x[key]] = m[x[key]] || []).push(x); }); return m; }

    // ---- the pieces of a report ---------------------------------------------------------------
    var S = {
        h1: 'style="font-size:17pt;margin:0 0 4px"',
        sub: 'style="color:#555;margin:0 0 14px;font-size:10pt"',
        h2: 'style="font-size:12.5pt;margin:18px 0 6px;padding-bottom:3px;border-bottom:2px solid #333"',
        story: 'style="margin:0 0 14px;padding:8px 10px;border:1px solid #ccc;border-radius:4px;page-break-inside:avoid"',
        head: 'style="font-size:11.5pt;font-weight:700;margin:0 0 3px"',
        meta: 'style="color:#555;font-size:9.5pt;margin:0 0 5px"',
        label: 'style="font-size:8.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:#666;margin:7px 0 2px"',
        note: 'style="font-size:10pt;margin:2px 0;white-space:pre-wrap"'
    };

    /** full (Story 6949, the story page's Checklist print): also the person, priority, closed day and detail. */
    function checklistHtml(items, onlyOpen, full) {
        var byParent = {};
        items.forEach(function (i) { var k = i.parentId || 0; (byParent[k] = byParent[k] || []).push(i); });
        Object.keys(byParent).forEach(function (k) { byParent[k].sort(function (a, b) { return a.sortOrder - b.sortOrder || a.id - b.id; }); });
        // Story 6949: closed = done or skipped; Not started, In progress and Blocked are all still open.
        function closed(i) { return i.status === 'done' || i.status === 'skipped'; }
        function level(parent, depth) {
            return (byParent[parent] || []).filter(function (i) { return !onlyOpen || !closed(i); }).map(function (i) {
                var mark = i.status === 'done' ? '<span style="color:#1E7B34;font-weight:700">&#10003;</span>'
                    : (i.status === 'skipped' ? '<span style="color:#777">&#8211;</span>' : '<span style="color:#999">&#9675;</span>');
                var bits = [];
                if (full) {
                    if (i.assigneeName) bits.push(esc(i.assigneeName));
                    if (i.priority && i.priority !== 3) bits.push('P' + i.priority);
                    if (i.completedDate) bits.push('closed ' + esc(us(parse(i.completedDate))));
                }
                return '<div style="margin-left:' + (depth * 16) + 'px;font-size:10pt;' + (full ? 'margin-bottom:3px' : '') + '">' + mark + ' ' +
                    '<span style="' + (closed(i) ? 'color:#555' : '') + '">' + esc(i.title) + '</span>' +
                    (i.status === 'skipped' ? ' <i style="color:#777">(skipped)</i>' : '') +
                    (i.status === 'inprogress' ? ' <b style="color:#2563EB">(in progress)</b>' : '') +
                    (i.status === 'blocked' ? ' <b style="color:#DC2626">(blocked)</b>' : '') +
                    (i.dueDate && !closed(i) ? ' <span style="color:#a00">(due ' + esc(us(parse(i.dueDate))) + ')</span>' : '') +
                    (bits.length ? ' <span style="color:#555;font-size:9pt">| ' + bits.join(' | ') + '</span>' : '') +
                    (full && i.detail ? '<div style="margin:1px 0 0 16px;color:#444;font-size:9.5pt">' + md(i.detail) +
                        (i.detailCut ? '...' : '') + '</div>' : '') +
                    '</div>' + level(i.id, depth + 1);
            }).join('');
        }
        return level(0, 0);
    }

    function notesHtml(notes, showDay, labelsOnly) {
        return (notes || []).map(function (n) {
            if (labelsOnly && window.DWNotes) {   // Story 6949: the report option "Note labels only"
                return '<div ' + S.note + '>' + (showDay ? '<b>' + esc(dayName(parse(n.noteDate))) + ':</b> ' : '') +
                    esc(window.DWNotes.labelOf(n)) + '</div>';
            }
            var done = n.itemId && /^Done: /.test(n.text || '');
            return '<div ' + S.note + '>' + (showDay ? '<b>' + esc(dayName(parse(n.noteDate))) + ':</b> ' : '') +
                (done ? '<span style="color:#1E7B34">&#10003; ' : '') +
                (n.itemId && !done ? '<i>' + esc(n.itemTitle || 'An item') + ':</i> ' : '') +
                (window.DWNotes && !done ? window.DWNotes.printHtml(n) : esc(n.text)) + (n.cut ? '...' : '') + (done ? '</span>' : '') + '</div>';   // Story 6949
        }).join('');
    }

    function metaLine(e) {
        var bits = [];
        var d = parse(e.workDate);
        bits.push(e.resolvedDate ? 'Resolved ' + us(parse(e.resolvedDate)) + (e.resolution ? ': ' + e.resolution : '') : 'Open');
        if (d) bits.push('started ' + us(d));
        if (e.contacts && e.contacts.length) bits.push('for ' + e.contacts.map(function (c) { return c.name; }).join(', '));
        if (e.teamName) bits.push('team ' + e.teamName);
        if (e.kindName) bits.push(e.kindName);
        if (e.storyRef) bits.push('Jira ' + e.storyRef);
        if (e.followUp) bits.push('needs a follow-up');
        if (e.itemCount) bits.push((e.itemCount - e.itemOpenCount) + ' of ' + e.itemCount + ' items done');
        return esc(bits.join(' | '));
    }

    /** One story's block. o.notes / o.items: what to show; o.onlyOpen: only open items; o.noteDay: show the note days. */
    function storyBlock(e, o) {
        o = o || {};
        var links = (e.webLinks || []).map(function (l) { return esc(l.name || l.url); }).join(', ');
        var cl = o.items && o.items.length ? checklistHtml(o.items, o.onlyOpen) : '';
        return '<div ' + S.story + '>' +
            '<div ' + S.head + '>' + (e.resolvedDate ? '<span style="color:#1E7B34">&#10003;</span> ' : '') + num(e) + ' ' + esc(titleOf(e)) + '</div>' +
            (o.meta === false ? '' : '<div ' + S.meta + '>' + metaLine(e) + '</div>') +
            (o.what !== false && e.workDone ? '<div ' + S.note + '>' + md(e.workDone) + '</div>' : '') +
            (links ? '<div ' + S.meta + '>Links: ' + links + '</div>' : '') +
            (cl ? '<div ' + S.label + '>' + (o.onlyOpen ? 'Still to do' : 'Checklist') + '</div>' + cl : '') +
            (o.notes && o.notes.length ? '<div ' + S.label + '>' + esc(o.notesLabel || 'Notes') + '</div>' + notesHtml(o.notes, o.noteDay !== false, o.labelsOnly) : '') +
        '</div>';
    }

    function page(title, subtitle, body, count) {
        var now = new Date();
        return '<h1 ' + S.h1 + '>' + esc(title) + '</h1>' +
            '<p ' + S.sub + '>' + esc(subtitle) + (count != null ? ' | ' + count + (count === 1 ? ' story' : ' stories') : '') +
            ' | printed ' + esc(us(now) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes())) + '</p>' +
            (body || '<p>Nothing to show.</p>');
    }

    // ---- the reports --------------------------------------------------------------------------

    function spanOf(kind, p) {
        var d = parse(p.day) || today();
        if (kind.span === 'day') return { from: iso(d), to: iso(d), label: dayName(d) };
        if (kind.span === 'week') { var m = monday(d); return { from: iso(m), to: iso(addDays(m, 6)), label: 'the week of ' + us(m) + ' to ' + us(addDays(m, 6)) }; }
        if (kind.span === 'range') {
            var f = parse(p.from) || addDays(today(), -6), t = parse(p.to) || today();
            return { from: iso(f), to: iso(t), label: us(f) + ' to ' + us(t) };
        }
        return null;
    }

    /** A checking-off note: the "Done: <item>" note Echo writes when an item is checked off. */
    function isDoneNote(n) { return !!n.itemId && /^Done: /.test(n.text || ''); }

    /**
     * What I did in a span: day by day, each story with that day's notes (and whether it started then).
     * Story 6949 (Tony: "should also show all of the items and sub items I checked off (perhaps in its own section
     * after regular stuff" ... "a report with options, such as show these or do not, show only note labels"):
     * p.optChecked (default on) puts the items checked off that day in their own Checked off section after the
     * stories, each with its parent items (Parent > Sub-item); off, they stay among the notes as before.
     * p.optLabels shows only each note's label; p.optMeta / p.optWhat show the details line / What I did (default on).
     */
    async function didReport(kind, p) {
        var sp = spanOf(kind, p);
        var checkedApart = p.optChecked !== false, labelsOnly = !!p.optLabels;
        var list = await stories({ activity: true, from: sp.from, to: sp.to });
        var ids = list.map(function (e) { return e.id; });
        var notes = group(await notesOf(ids, sp.from, sp.to), 'entryId');
        var itemById = {};
        if (checkedApart) (await itemsOf(ids)).forEach(function (i) { itemById[i.id] = i; });
        var byId = {}; list.forEach(function (e) { byId[e.id] = e; });
        var days = {};
        function slot(k, id, started) {
            days[k] = days[k] || {};
            return (days[k][id] = days[k][id] || { started: started, notes: [], done: [] });
        }
        list.forEach(function (e) {
            (notes[e.id] || []).forEach(function (n) {
                var x = slot(n.noteDate, e.id, false);
                if (checkedApart && isDoneNote(n)) x.done.push(n); else x.notes.push(n);
            });
            // Story 6954 (Tony: "what I did in a day needs to be the sum of the notes I added for that day and the items
            // and subitems I checked off that day ... opening a story ... will not make it show on the reports"): a story
            // started that day shows only when it has notes or check-offs that day; starting it is not work by itself.
            // What did you do?, typed when the story was made, is work on its first day (the story's first note).
            var d = parse(e.workDate);
            if (startedWork(e, sp)) slot(iso(d), e.id, true).started = true;
            else if (d && days[iso(d)] && days[iso(d)][e.id]) days[iso(d)][e.id].started = true;
        });
        list = list.filter(function (e) { return (notes[e.id] || []).length || startedWork(e, sp); });   // Story 6954: stories worked
        function pathOf(n) {
            var i = itemById[n.itemId], names = [];
            if (!i) return String(n.text || '').replace(/^Done: /, '');
            for (var guard = 0; i && guard < 20; guard++) { names.unshift(i.title); i = i.parentId ? itemById[i.parentId] : null; }
            return names.join(' > ');
        }
        var keys = Object.keys(days).sort();
        var body = keys.map(function (k) {
            var all = Object.keys(days[k]).map(function (id) { return { e: byId[id], x: days[k][id] }; });
            // a story whose only work that day was checking items off shows only in the Checked off section
            var ents = all.filter(function (it) { return it.x.started || it.x.notes.length || !it.x.done.length; });
            var ticked = all.filter(function (it) { return it.x.done.length; });
            var nTicks = ticked.reduce(function (s, it) { return s + it.x.done.length; }, 0);
            return '<h2 ' + S.h2 + '>' + esc(dayName(parse(k))) + ' (' + all.length + (all.length === 1 ? ' story' : ' stories') + ')</h2>' +
                ents.map(function (it) {
                    return storyBlock(it.e, { what: it.x.started && p.optWhat !== false, meta: p.optMeta !== false, labelsOnly: labelsOnly,
                        notes: it.x.notes.sort(function (a, b) { return a.id - b.id; }), noteDay: false,
                        notesLabel: it.x.started ? 'Started this day; notes' : 'What I did' });
                }).join('') +
                (ticked.length ? '<div ' + S.story + ' data-dw-checked="1"><div ' + S.head + '>Checked off (' + nTicks + (nTicks === 1 ? ' item' : ' items') + ')</div>' +
                    ticked.map(function (it) {
                        return '<div ' + S.label + '>' + esc(num(it.e) + ' ' + titleOf(it.e)) + '</div>' +
                            it.x.done.sort(function (a, b) { return a.id - b.id; }).map(function (n) {
                                return '<div ' + S.note + '><span style="color:#1E7B34;font-weight:700">&#10003;</span> ' + esc(pathOf(n)) + '</div>';
                            }).join('');
                    }).join('') + '</div>' : '');
        }).join('');
        return page(kind.title, sp.label, body, list.length);
    }

    /**
     * Story 6949 (Tony: "I need a daily work report that prints the stories worked on, but nothing else"):
     * the stories worked on in the span, one line each (number and title), no notes, items or details.
     */
    async function workedReport(kind, p) {
        var sp = spanOf(kind, p);
        var list = (await stories({ activity: true, from: sp.from, to: sp.to })).slice()
            .sort(function (a, b) { return a.id - b.id; });
        list = await workedOnly(list, sp);   // Story 6954
        var body = list.map(function (e) {
            return '<div style="font-size:10.5pt;margin:0 0 4px 0">' + num(e) + ' ' + esc(titleOf(e)) + '</div>';
        }).join('');
        return page(kind.title, sp.label, body, list.length);
    }

    /**
     * Story 6954: the stories actually worked in the span -- a note written or an item checked off then (a check-off
     * writes its own "Done:" note). A story only started or opened in the span is not work by itself.
     */
    async function workedOnly(list, sp) {
        var has = group(await notesOf(list.map(function (e) { return e.id; }), sp.from, sp.to), 'entryId');
        return list.filter(function (e) { return (has[e.id] || []).length || startedWork(e, sp); });
    }

    /** Story 6954: started in the span with What did you do? filled in -- that line is the day's work. */
    function startedWork(e, sp) {
        var d = parse(e.workDate);
        return !!d && iso(d) >= sp.from && iso(d) <= sp.to && !!String(e.workDone || '').trim();
    }

    /** What is still open from a span: the open stories worked in it, with what is left to do. */
    async function openReport(kind, p) {
        var sp = spanOf(kind, p);
        var list = await stories({ activity: true, from: sp.from, to: sp.to, status: 'open' });
        var notes = group(await notesOf(list.map(function (e) { return e.id; }), sp.from, sp.to), 'entryId');
        list = list.filter(function (e) { return (notes[e.id] || []).length || startedWork(e, sp); });   // Story 6954: worked only
        var ids = list.map(function (e) { return e.id; });
        var items = group(await itemsOf(ids), 'entryId');
        var body = list.map(function (e) {
            return storyBlock(e, { items: items[e.id] || [], onlyOpen: true, notes: notes[e.id] || [], notesLabel: 'Notes from ' + sp.label });
        }).join('');
        return page(kind.title, sp.label + ' | open stories worked on then, with what is left', body, list.length);
    }

    async function whoReport(kind, p) {
        var params = { status: p.status === 'all' ? 'all' : 'open' };
        var label;
        if (kind.key === 'person') {
            if (!p.contactId) throw new Error('Pick the person.');
            params.contactId = p.contactId; label = p.contactName || 'the person';
        } else {
            if (!p.teamId) throw new Error('Pick the team.');
            params.teamId = p.teamId; label = p.teamName || 'the team';
        }
        if (p.status === 'all' && (p.from || p.to)) { params.activity = true; params.from = p.from; params.to = p.to; }
        var list = await stories(params);
        var ids = list.map(function (e) { return e.id; });
        var items = group(await itemsOf(ids), 'entryId');
        var notes = group(await notesOf(ids, null, null), 'entryId');
        var body = list.map(function (e) { return storyBlock(e, { items: items[e.id] || [], notes: notes[e.id] || [] }); }).join('');
        return page(kind.title + ': ' + label, params.status === 'open' ? 'Open stories' : 'Every story' +
            (params.from || params.to ? ' worked on ' + (params.from || '') + ' to ' + (params.to || '') : ''), body, list.length);
    }

    async function storyHtml(id) {
        var e = await get('/api/daily-work/entries/' + id, 'the story');
        return page(num(e) + ' ' + titleOf(e), 'One story, everything on it',
            storyBlock(e, { items: e.items || [], notes: e.noteItems || [] }), null);
    }

    /**
     * Story 6949 (Tony: "If I am on the details tab and I print, the story should print. If I am on one of the other
     * tabs, only the data on that tab should print, with a header that says what story it belongs to."):
     * tab = details | checklist | notes | links.
     */
    async function storyTabHtml(id, tab) {
        if (tab !== 'checklist' && tab !== 'notes' && tab !== 'links' && tab !== 'files') return storyHtml(id);
        var e = await get('/api/daily-work/entries/' + id, 'the story');
        var head = num(e) + ' ' + titleOf(e), body = '', sub;
        if (tab === 'checklist') {
            var items = await itemsOf([id]);
            var done = items.filter(function (i) { return i.status === 'done' || i.status === 'skipped'; }).length;
            sub = 'Checklist | ' + items.length + (items.length === 1 ? ' item' : ' items') + ', ' + done + ' closed';
            body = items.length ? checklistHtml(items, false, true) : '<p>No items.</p>';
        } else if (tab === 'notes') {
            var notes = (e.noteItems || []).slice().sort(function (a, b) { return a.noteDate < b.noteDate ? 1 : (a.noteDate > b.noteDate ? -1 : b.id - a.id); });
            sub = 'Notes, newest first | ' + notes.length + (notes.length === 1 ? ' note' : ' notes');
            body = notes.length ? notes.map(function (n) { return '<div style="margin-bottom:7px">' + notesHtml([n], true) + '</div>'; }).join('') : '<p>No notes.</p>';
        } else if (tab === 'files') {
            // Story 6949: the Files tab -- each file with its category (or Staging), size, dates, version and notes
            var files = await get('/api/daily-work/entries/' + id + '/files/filed?group=category&sort=added&desc=true&size=500', 'the files');
            var rows = files.rows || [];
            sub = 'Files | ' + rows.length + (rows.length === 1 ? ' file' : ' files') + (files.staged ? ', ' + files.staged + ' in Staging' : '');
            var lastGroup = null;
            body = rows.length ? rows.map(function (f) {
                var g = f.groupLabel || 'Staging', h = '';
                if (g !== lastGroup) { lastGroup = g; h = '<div ' + S.label + '>' + esc(g) + '</div>'; }
                var bits = [f.originalFileName, kb(f.sizeBytes), 'added ' + us(parse(f.createdDate))];
                if (f.documentDate) bits.push('dated ' + us(parse(f.documentDate)));
                if (f.currentVersion > 1) bits.push('version ' + f.currentVersion);
                return h + '<div ' + S.note + '>' + (f.important ? '<b style="color:#B45309">&#9733;</b> ' : '') + '<b>' + esc(f.title) + '</b>' +
                    '<div style="color:#555;font-size:9.5pt">' + esc(bits.join(' | ')) + '</div>' +
                    (f.notesPreview ? '<div style="white-space:pre-wrap;font-size:9.5pt">' + esc(f.notesPreview) + '</div>' : '') + '</div>';
            }).join('') : '<p>No files.</p>';
        } else {
            var links = e.webLinks || [];
            sub = 'Links | ' + (links.length + (e.storyRef ? 1 : 0)) + ((links.length + (e.storyRef ? 1 : 0)) === 1 ? ' link' : ' links');
            body = (e.storyRef ? '<div ' + S.note + '><b>Jira:</b> ' + esc(e.storyRef) + '</div>' : '') +
                links.map(function (l) {
                    return '<div ' + S.note + '>' + (l.name ? '<b>' + esc(l.name) + '</b><br>' : '') + esc(l.url) + '</div>';
                }).join('') || '<p>No links.</p>';
        }
        return '<div ' + S.meta + '>Daily Work story</div>' + page(head, sub, '<h2 ' + S.h2 + '>' + esc(tab.charAt(0).toUpperCase() + tab.slice(1)) + '</h2>' + body, null);
    }

    async function storyReport(kind, p) {
        if (!p.storyId) throw new Error('Pick the story.');
        return storyHtml(p.storyId);
    }

    async function todoReport(kind) {
        var list = await stories({ status: 'open', sort: 'todo' });
        var ids = list.map(function (e) { return e.id; });
        var items = group(await itemsOf(ids), 'entryId');
        var body = list.map(function (e, i) {
            return '<div style="display:flex;gap:8px"><div style="font-weight:700;min-width:22px">' + (i + 1) + '.</div><div style="flex:1">' +
                storyBlock(e, { items: items[e.id] || [], onlyOpen: true, what: false }) + '</div></div>';
        }).join('');
        return page(kind.title, 'Open stories in To Do order, with what is left on each', body, list.length);
    }

    async function resolvedReport(kind, p) {
        var sp = spanOf({ span: 'range' }, p);
        var list = (await stories({ status: 'resolved' })).filter(function (e) {
            var r = parse(e.resolvedDate); return r && iso(r) >= sp.from && iso(r) <= sp.to;
        });
        list.sort(function (a, b) { return parse(a.resolvedDate) - parse(b.resolvedDate); });
        var items = group(await itemsOf(list.map(function (e) { return e.id; })), 'entryId');
        return page(kind.title, 'Resolved ' + sp.label, list.map(function (e) { return storyBlock(e, { items: items[e.id] || [] }); }).join(''), list.length);
    }

    async function followReport(kind) {
        var list = await stories({ followUp: true, status: 'open' });
        var items = group(await itemsOf(list.map(function (e) { return e.id; })), 'entryId');
        return page(kind.title, 'Open stories flagged for a follow-up', list.map(function (e) { return storyBlock(e, { items: items[e.id] || [], onlyOpen: true }); }).join(''), list.length);
    }

    async function dueReport(kind) {
        var list = await stories({ status: 'open' });
        var items = await itemsOf(list.map(function (e) { return e.id; }));
        var byId = {}; list.forEach(function (e) { byId[e.id] = e; });
        var due = items.filter(function (i) { return i.status === 'open' && i.dueDate; })
            .sort(function (a, b) { return a.dueDate < b.dueDate ? -1 : (a.dueDate > b.dueDate ? 1 : 0); });
        var t = iso(today());
        var rows = due.map(function (i) {
            var e = byId[i.entryId], late = i.dueDate < t;
            return '<tr><td style="padding:3px 6px;border-bottom:1px solid #ddd;white-space:nowrap;' + (late ? 'color:#a00;font-weight:700' : '') + '">' +
                esc(dayName(parse(i.dueDate))) + (late ? ' (late)' : '') + '</td>' +
                '<td style="padding:3px 6px;border-bottom:1px solid #ddd">' + esc(i.title) + '</td>' +
                '<td style="padding:3px 6px;border-bottom:1px solid #ddd">' + (e ? num(e) + ' ' + esc(titleOf(e)) : '') + '</td></tr>';
        }).join('');
        return page(kind.title, 'Open checklist items with a due day, soonest first',
            due.length ? '<table style="width:100%;border-collapse:collapse;font-size:10pt"><thead><tr>' +
                '<th style="text-align:left;padding:3px 6px;border-bottom:2px solid #333">Due</th><th style="text-align:left;padding:3px 6px;border-bottom:2px solid #333">Item</th>' +
                '<th style="text-align:left;padding:3px 6px;border-bottom:2px solid #333">Story</th></tr></thead><tbody>' + rows + '</tbody></table>' : '', null);
    }

    async function timeReport(kind, p) {
        var sp = spanOf({ span: 'range' }, p);
        var list = (await stories({ from: sp.from, to: sp.to })).filter(function (e) { return e.minutesSpent; });
        var total = 0, byDay = {};
        list.forEach(function (e) { total += e.minutesSpent; var k = iso(parse(e.workDate)); (byDay[k] = byDay[k] || []).push(e); });
        function hm(m) { return Math.floor(m / 60) + 'h ' + pad(m % 60) + 'm'; }
        var body = Object.keys(byDay).sort().map(function (k) {
            var sum = byDay[k].reduce(function (s, e) { return s + e.minutesSpent; }, 0);
            return '<h2 ' + S.h2 + '>' + esc(dayName(parse(k))) + ' (' + hm(sum) + ')</h2>' + byDay[k].map(function (e) {
                return '<div ' + S.note + '>' + hm(e.minutesSpent) + ' -- ' + num(e) + ' ' + esc(titleOf(e)) + '</div>';
            }).join('');
        }).join('') + (list.length ? '<h2 ' + S.h2 + '>Total ' + hm(total) + '</h2>' : '');
        return page(kind.title, sp.label + ' | the Minutes spent on stories started then', body, list.length);
    }

    var KINDS = [
        { key: 'day-done',   title: 'A day: what I did',          span: 'day',   run: didReport,     help: 'Every story worked on that day, with that day\'s notes and ticks.' },
        // Story 6949: just the stories worked on, one line each
        { key: 'day-worked', title: 'A day: stories worked on',    span: 'day',   run: workedReport,  help: 'Only the stories worked on that day, one line each: number and title, nothing else.' },
        { key: 'day-open',   title: 'A day: what is not done',     span: 'day',   run: openReport,    help: 'The open stories worked on that day, with the checklist items still open.' },
        { key: 'week-done',  title: 'A week: what I did',          span: 'week',  run: didReport,     help: 'Day by day, Monday to Sunday of the week the date falls in.' },
        { key: 'week-worked', title: 'A week: stories worked on',  span: 'week',  run: workedReport,  help: 'Only the stories worked on that week, one line each: number and title, nothing else.' },
        { key: 'week-open',  title: 'A week: what is not done',    span: 'week',  run: openReport,    help: 'The open stories worked on that week, with what is left on each.' },
        { key: 'range-done', title: 'Any dates: what I did',       span: 'range', run: didReport,     help: 'Day by day across the dates you pick.' },
        { key: 'range-worked', title: 'Any dates: stories worked on', span: 'range', run: workedReport, help: 'Only the stories worked on between the dates, one line each: number and title, nothing else.' },
        { key: 'range-open', title: 'Any dates: what is not done', span: 'range', run: openReport,    help: 'The open stories worked on between the dates, with what is left.' },
        { key: 'todo',       title: 'My To Do list',                              run: todoReport,    help: 'The To Do tab on paper: open stories in your order, open items under each.' },
        { key: 'person',     title: 'By person',                   who: 'person', run: whoReport,     help: 'Every story for one person: open ones, or all of them (optionally within dates).' },
        { key: 'team',       title: 'By team',                     who: 'team',   run: whoReport,     help: 'Every story for one team.' },
        { key: 'story',      title: 'One story',                   story: true,   run: storyReport,   help: 'Everything on one story: details, checklist and every note.' },
        { key: 'due',        title: 'Items with a due day',                       run: dueReport,     help: 'Open checklist items with a due day, soonest (and late) first.' },
        { key: 'resolved',   title: 'Resolved between dates',      span: 'range', run: resolvedReport, help: 'What got finished: the stories resolved between the dates.' },
        { key: 'followups',  title: 'Follow-ups',                                 run: followReport,  help: 'Open stories flagged for a follow-up.' },
        // Story 6949: Time spent is hidden for now, with the minutes fields (Tony, 2026-12-04).
        { key: 'time', hidden: true, title: 'Time spent',                  span: 'range', run: timeReport,    help: 'Minutes spent on stories started between the dates, by day, with a total.' }
    ];

    // ---- the tab ------------------------------------------------------------------------------

    var mHost = null, mLookups = null, mStories = null, mLastHtml = '', mLastTitle = '';

    function kindOf(key) { return KINDS.filter(function (k) { return k.key === key; })[0] || KINDS[0]; }

    function remembered() { try { return JSON.parse(vsGet(VS_KEY) || '{}') || {}; } catch (e) { return {}; } }

    function readChoices() {
        function v(id) { var el = mHost.querySelector('#' + id); return el ? el.value : ''; }
        var c = { kind: v('dwRpKind'), day: v('dwRpDay'), from: v('dwRpFrom'), to: v('dwRpTo'), status: v('dwRpStatus'),
                  contactId: v('dwRpPerson'), teamId: v('dwRpTeam'), storyId: v('dwRpStory') };
        var ps = mHost.querySelector('#dwRpPerson'), ts = mHost.querySelector('#dwRpTeam');
        c.contactName = ps && ps.selectedOptions[0] ? ps.selectedOptions[0].textContent : '';
        c.teamName = ts && ts.selectedOptions[0] ? ts.selectedOptions[0].textContent : '';
        function on(id) { var el = mHost.querySelector('#' + id); return !el || el.checked; }   // Story 6949
        c.optChecked = on('dwRpOptChecked'); var lb = mHost.querySelector('#dwRpOptLabels'); c.optLabels = !!(lb && lb.checked);
        c.optMeta = on('dwRpOptMeta'); c.optWhat = on('dwRpOptWhat');
        return c;
    }

    function paintFields() {
        var k = kindOf(mHost.querySelector('#dwRpKind').value);
        function show(id, on) { mHost.querySelector('[data-rp="' + id + '"]').hidden = !on; }
        show('day', k.span === 'day' || k.span === 'week');
        mHost.querySelector('[data-rp="day"] label').textContent = k.span === 'week' ? 'A day in the week' : 'The day';
        show('range', k.span === 'range' || !!k.who);
        show('person', k.who === 'person');
        show('team', k.who === 'team');
        show('status', !!k.who);
        show('story', !!k.story);
        show('opts', k.run === didReport);   // Story 6949
        mHost.querySelector('#dwRpHelp').textContent = k.help;
    }

    function options(list, label) {
        return '<option value="">' + esc(label) + '</option>' + list.map(function (x) { return '<option value="' + x.id + '">' + esc(x.name) + '</option>'; }).join('');
    }

    async function mount(host) {
        mHost = host;
        if (host.getAttribute('data-mounted')) return;
        host.setAttribute('data-mounted', '1');
        var last = remembered();
        host.innerHTML =
            '<div class="dw-rp" data-testid="dw-reports">' +
              '<div class="dw-rp-form">' +
                '<div class="dw-fld"><label for="dwRpKind">Report</label><select id="dwRpKind" data-testid="dw-report-kind">' +
                    KINDS.filter(function (k) { return !k.hidden; }).map(function (k) { return '<option value="' + k.key + '">' + esc(k.title) + '</option>'; }).join('') + '</select></div>' +
                '<div class="dw-fld" data-rp="day"><label for="dwRpDay">The day</label><input type="date" id="dwRpDay" data-testid="dw-report-day"></div>' +
                '<div class="dw-fld dw-rp-range" data-rp="range"><label>Dates</label><div class="dw-rp-two">' +
                    '<input type="date" id="dwRpFrom" data-testid="dw-report-from" aria-label="From"><span>to</span>' +
                    '<input type="date" id="dwRpTo" data-testid="dw-report-to" aria-label="To"></div></div>' +
                '<div class="dw-fld" data-rp="person"><label for="dwRpPerson">Person</label><select id="dwRpPerson" data-testid="dw-report-person" data-ps-placeholder="Pick a person"></select></div>' +
                '<div class="dw-fld" data-rp="team"><label for="dwRpTeam">Team</label><select id="dwRpTeam" data-testid="dw-report-team" data-ps-placeholder="Pick a team"></select></div>' +
                '<div class="dw-fld" data-rp="status"><label for="dwRpStatus">Stories</label><select id="dwRpStatus" data-testid="dw-report-status">' +
                    '<option value="open">Open ones</option><option value="all">All of them</option></select></div>' +
                '<div class="dw-fld" data-rp="story"><label for="dwRpStory">Story</label><select id="dwRpStory" data-testid="dw-report-story" data-ps-placeholder="Pick a story, or type to find one"></select></div>' +
                // Story 6949: options for the What I did reports
                '<div class="dw-fld dw-rp-opts" data-rp="opts"><label>Show</label>' +
                    '<label class="dw-rp-opt"><input type="checkbox" id="dwRpOptChecked" data-testid="dw-report-opt-checked" checked> Checked-off items, in their own section</label>' +
                    '<label class="dw-rp-opt"><input type="checkbox" id="dwRpOptLabels" data-testid="dw-report-opt-labels"> Note labels only</label>' +
                    '<label class="dw-rp-opt"><input type="checkbox" id="dwRpOptMeta" data-testid="dw-report-opt-meta" checked> Each story\'s details line</label>' +
                    '<label class="dw-rp-opt"><input type="checkbox" id="dwRpOptWhat" data-testid="dw-report-opt-what" checked> What I did, on the day a story started</label>' +
                '</div>' +
                '<div class="dw-rp-help" id="dwRpHelp"></div>' +
                '<div class="dw-rp-btns">' +
                    '<button type="button" class="dw-btn" id="dwRpShow" data-testid="dw-report-show">Show it here</button>' +
                    '<button type="button" class="dw-btn primary" id="dwRpPrint" data-testid="dw-report-print">Print</button>' +
                '</div>' +
              '</div>' +
              '<div class="dw-rp-out" id="dwRpOut" data-testid="dw-report-out"><div class="dw-empty">Pick a report and tap Show it here, or Print.</div></div>' +
            '</div>';
        var kind = host.querySelector('#dwRpKind');
        kind.value = last.kind && kindOf(last.kind).key === last.kind ? last.kind : 'week-done';
        host.querySelector('#dwRpDay').value = iso(today());
        host.querySelector('#dwRpFrom').value = iso(addDays(today(), -6));
        host.querySelector('#dwRpTo').value = iso(today());
        if (last.status) host.querySelector('#dwRpStatus').value = last.status;
        // Story 6949: the remembered report options
        [['optChecked', 'dwRpOptChecked'], ['optLabels', 'dwRpOptLabels'], ['optMeta', 'dwRpOptMeta'], ['optWhat', 'dwRpOptWhat']].forEach(function (o) {
            var el = host.querySelector('#' + o[1]);
            if (typeof last[o[0]] === 'boolean') el.checked = last[o[0]];
            el.addEventListener('change', remember);
        });
        kind.addEventListener('change', function () { paintFields(); remember(); });
        host.querySelector('#dwRpShow').addEventListener('click', function () { run(false); });
        host.querySelector('#dwRpPrint').addEventListener('click', function () { run(true); });
        paintFields();
        try {
            mLookups = await get('/api/daily-work/lookups', 'the people and teams');
            host.querySelector('#dwRpPerson').innerHTML = options(mLookups.contacts || [], '');
            host.querySelector('#dwRpTeam').innerHTML = options(mLookups.teams || [], '');
            mStories = await stories({ status: 'all' });
            host.querySelector('#dwRpStory').innerHTML = options(mStories.map(function (e) { return { id: e.id, name: num(e) + ' ' + titleOf(e) + (e.resolvedDate ? ' (resolved)' : '') }; }), '');
            if (last.contactId) host.querySelector('#dwRpPerson').value = last.contactId;
            if (last.teamId) host.querySelector('#dwRpTeam').value = last.teamId;
            if (last.storyId) host.querySelector('#dwRpStory').value = last.storyId;
        } catch (e) { host.querySelector('#dwRpHelp').textContent = e.message; }
        if (window.PicassoSelect) Array.prototype.forEach.call(host.querySelectorAll('select'), function (s) { window.PicassoSelect.refresh(s); });
    }

    function remember() {
        var c = readChoices();
        vsSet(VS_KEY, JSON.stringify({ kind: c.kind, status: c.status, contactId: c.contactId, teamId: c.teamId, storyId: c.storyId,
            optChecked: c.optChecked, optLabels: c.optLabels, optMeta: c.optMeta, optWhat: c.optWhat }));   // Story 6949
    }

    async function run(print) {
        var c = readChoices(), k = kindOf(c.kind);
        remember();
        var out = mHost.querySelector('#dwRpOut');
        var btns = mHost.querySelectorAll('.dw-rp-btns button');
        Array.prototype.forEach.call(btns, function (b) { b.disabled = true; });
        out.innerHTML = '<div class="dw-empty">Working on it...</div>';
        try {
            mLastHtml = await k.run(k, c);
            mLastTitle = k.title;
            out.innerHTML = '<div class="dw-rp-paper" data-testid="dw-report-paper">' + mLastHtml + '</div>';
            if (print) printNow();
        } catch (e) {
            out.innerHTML = '';
            await window.Picasso.error(e.message || 'The report could not be made.', { title: 'Reports' });
        } finally {
            Array.prototype.forEach.call(btns, function (b) { b.disabled = false; });
        }
    }

    function printNow() {
        var holder = document.getElementById('dwReport');
        holder.innerHTML = mLastHtml;
        window.Picasso.printThisPage({ selector: '#dwReport', title: 'Daily Work - ' + mLastTitle });
    }

    window.DWReports = {
        KINDS: KINDS,
        mount: mount,
        storyHtml: storyHtml,
        storyTabHtml: storyTabHtml,   // Story 6949
        lastHtml: function () { return mLastHtml; }
    };
})();
