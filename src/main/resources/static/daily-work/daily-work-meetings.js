/* Leonardo Story 7114 (Echo, Story 5653): Daily Work's Meetings tab.
 *
 * Tony (2026-12-17): "Daily Work Needs a meetings tab ... All reports that show work done, work to do, etc. will
 * include meetings the same way that a note or an action item is considered work done. A meeting will be considered
 * done on the day the meeting is due, unless I say it was cancelled, which will have to be provided. Move meetings data
 * to the meetings tab ... Meetings need a star rating, 1 to 5, listing their value ... I do not have the capacity to
 * list the members of meetings ... A meeting type in a picasso.js style dropdown ... search, grouping, etc. Standard
 * features with rollup."
 *
 *   DWMeetings.mount(host, { teams })   draw the tab into host (the tools, the groups, the rows)
 *   DWMeetings.reportHtml()             the tab on paper: exactly what it shows now (Print)
 *   DWMeetings.held(from, to, q)        the meetings that count as work done between two days (Days tab, reports)
 *   DWMeetings.upcoming(from, to)       the meetings still to come between two days (To Do, "not done" reports)
 *   DWMeetings.lineHtml(m, opts)        one meeting as a line (the Days tab and the To Do band)
 *   DWMeetings.printLine(m)             one meeting as a printed line (reports)
 *   DWMeetings.todoBand(el)             the To Do tab's "Meetings coming up" band, drawn into el
 *   DWMeetings.view(id) / edit(id)      the View sheet and the Add / Edit sheet (Add and Edit are one form)
 *
 * State (folds, filters, grouping) lives in Echo's database through PicassoViewState, never localStorage.
 */
(function () {
    'use strict';
    if (window.DWMeetings) return;

    var API = '/api/daily-work/meetings';
    var K = {
        f: 'echo.dw.mt.filters',          // {when, q, typeId, teamId, group, cancelled, deleted, from, to}
        rolled: 'echo.dw.mt.tools.rolled',
        folded: 'echo.dw.mt.folded',      // group keys folded
        open: 'echo.dw.mt.open',          // meeting ids whose notes are showing
        todo: 'echo.dw.mt.todo.folded'    // the To Do band
    };
    var WHENS = [
        // Leonardo Story 7117 (Tony: "a remembered filter to only show meetings done in this workweek ... an option to only show
        // today or in the future"): Done this workweek = held (not cancelled, day come) Monday to Friday of this week.
        { v: 'workweek', label: 'Done this workweek (Mon to Fri)' },
        { v: 'upcoming', label: 'Today and later' },
        { v: 'past', label: 'Past' },
        { v: 'week', label: 'This week' },
        { v: 'last30', label: 'Last 30 days' },
        { v: 'dates', label: 'Between dates' },
        { v: 'all', label: 'All' }
    ];
    var GROUPS = [
        { v: 'day', label: 'Group by day' }, { v: 'week', label: 'Group by week' }, { v: 'month', label: 'Group by month' },
        { v: 'type', label: 'Group by type' }, { v: 'team', label: 'Group by team' }, { v: 'rating', label: 'Group by rating' },
        { v: 'none', label: 'No groups' }
    ];
    var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    var M = { host: null, list: [], types: [], teams: [], seq: 0 };

    // ---- small helpers --------------------------------------------------------------------------------------------

    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function parse(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
    function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
    function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
    function monday(d) { return addDays(d, -((d.getDay() + 6) % 7)); }
    function us(d) { return d ? pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear() : ''; }
    function dayLabel(d) { return d ? DAYS[d.getDay()] + ' ' + us(d) : ''; }
    function short(d) { return d ? DAYS[d.getDay()].slice(0, 3) + ' ' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) : ''; }
    function clock(t) {   // "14:30" -> "2:30 PM"
        var m = /^(\d{2}):(\d{2})$/.exec(t || '');
        if (!m) return '';
        var h = +m[1];
        return (h % 12 || 12) + ':' + m[2] + (h < 12 ? ' AM' : ' PM');
    }
    function num(m) { return 'M-' + m.id; }
    function fail(r, f) { return window.LWAuth.errorText(r, f); }
    function md(t) { return window.DWFormat ? window.DWFormat.md(t) : esc(t).replace(/\n/g, '<br>'); }
    function vsGet(k) { try { return window.PicassoViewState ? window.PicassoViewState.get(k) : null; } catch (e) { return null; } }
    function vsSet(k, v) { try { if (window.PicassoViewState) window.PicassoViewState.set(k, v); } catch (e) { /* next time */ } }
    function vsJson(k, d) { try { return JSON.parse(vsGet(k) || 'null') || d; } catch (e) { return d; } }
    function refresh(sel) { if (window.PicassoSelect && sel) window.PicassoSelect.refresh(sel); }

    /** The stars, as text (reports) or as buttons (the row and the form). */
    function starsText(r) {
        if (!r) return '';
        var s = '';
        for (var i = 1; i <= 5; i++) s += String.fromCharCode(i <= r ? 0x2605 : 0x2606);
        return s;
    }
    function starsHtml(m, testid) {
        var r = m.rating || 0, out = '<span class="dwm-stars" data-testid="' + (testid || 'dwm-stars') + '" title="' +
            (r ? r + ' of 5 stars. Tap a star to change, tap it again to clear' : 'Not rated. Tap a star to rate its value') + '">';
        for (var i = 1; i <= 5; i++) {
            out += '<button type="button" class="dwm-star' + (i <= r ? ' on' : '') + '" data-mt-star="' + i + '"' +
                (m.id ? ' data-mt="' + m.id + '"' : '') + ' aria-label="' + i + (i === 1 ? ' star' : ' stars') + '">' +
                (i <= r ? '&#9733;' : '&#9734;') + '</button>';
        }
        return out + '</span>';
    }

    async function get(url, what) {
        var r = await window.LWAuth.apiGet(url);
        if (!r || !r.ok) throw new Error(fail(r, 'Could not read ' + what + '.'));
        return r.data;
    }
    function q(params) {
        return Object.keys(params).filter(function (k) { return params[k] != null && params[k] !== ''; })
            .map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    }

    // ---- what other tabs and reports ask for -----------------------------------------------------------------------

    /** The meetings that count as work done between two days (held: not cancelled, its day today or before). */
    async function held(from, to, text) {
        return get(API + '?' + q({ when: 'held', from: from, to: to, q: text, top: 5000 }), 'the meetings');
    }

    /** The meetings still to come (today on, not cancelled) between two days. */
    async function upcoming(from, to) {
        var list = await get(API + '?' + q({ when: 'upcoming', from: from, to: to, cancelled: false, top: 5000 }), 'the meetings');
        return list.slice().sort(order(true));
    }

    function order(asc) {
        return function (a, b) {
            var x = (a.meetingDate || '') + ' ' + (a.startTime || '99:99'), y = (b.meetingDate || '') + ' ' + (b.startTime || '99:99');
            return (x < y ? -1 : (x > y ? 1 : a.id - b.id)) * (asc ? 1 : -1);
        };
    }

    /** One meeting as a line: time, number and title, type, stars; View opens it. */
    function lineHtml(m, opts) {
        opts = opts || {};
        var d = parse(m.meetingDate);
        return '<div class="dwm-line' + (m.state === 'cancelled' ? ' cancelled' : '') + '" data-testid="' + (opts.testid || 'dwm-line') + '" data-mt-id="' + m.id + '">' +
            '<span class="dwm-ico" aria-hidden="true">&#128101;</span>' +
            (opts.showDay ? '<span class="dwm-when">' + esc(short(d)) + '</span>' : '') +
            (m.startTime ? '<span class="dwm-when">' + esc(clock(m.startTime)) + '</span>' : '') +
            '<button type="button" class="dw-linkbtn dwm-line-title" data-mt-view="' + m.id + '" title="View the meeting"><span class="dw-num">' + num(m) + '</span> ' + esc(m.title) + '</button>' +
            (m.typeName ? '<span class="dwi-chip">' + esc(m.typeName) + '</span>' : '') +
            (m.rating ? '<span class="dwm-stars-text" title="' + m.rating + ' of 5">' + starsText(m.rating) + '</span>' : '') +
            (m.state === 'cancelled' ? '<span class="dwi-chip warn">Cancelled</span>' : '') +
        '</div>';
    }

    /** One meeting, printed (a report line). */
    function printLine(m, opts) {
        opts = opts || {};
        var d = parse(m.meetingDate);
        return '<div style="margin:2px 0 4px">&#8226; ' + (opts.showDay ? esc(us(d)) + ' ' : '') + (m.startTime ? esc(clock(m.startTime)) + ' ' : '') +
            '<b>' + esc(num(m) + ' ' + m.title) + '</b>' + (m.typeName ? ' (' + esc(m.typeName) + ')' : '') +
            (m.teamName ? ', ' + esc(m.teamName) : '') + (m.rating ? ' ' + starsText(m.rating) : '') +
            (m.state === 'cancelled' ? ' <i>cancelled: ' + esc(m.cancelledReason || '') + '</i>' : '') +
            (m.state === 'declined' ? ' <i>declined</i>' : '') + (m.state === 'attended' ? ' <i>attended</i>' : '') +
            (opts.notes && m.notes ? '<div style="margin:2px 0 0 14px">' + md(m.notes) + '</div>' : '') + '</div>';
    }

    // ---- the tab: filters ------------------------------------------------------------------------------------------

    function filters() {
        var f = vsJson(K.f, {});
        return {
            when: WHENS.some(function (w) { return w.v === f.when; }) ? f.when : 'upcoming',
            q: f.q || '', typeId: f.typeId || '', teamId: f.teamId || '',
            group: GROUPS.some(function (g) { return g.v === f.group; }) ? f.group : 'day',
            cancelled: f.cancelled !== false, deleted: !!f.deleted, from: f.from || '', to: f.to || ''
        };
    }
    function setFilters(f) { vsSet(K.f, JSON.stringify(f)); }

    function span(f) {
        var t = today();
        if (f.when === 'week') { var m = monday(t); return { from: iso(m), to: iso(addDays(m, 6)), label: 'this week' }; }
        if (f.when === 'workweek') { var mw = monday(t); return { from: iso(mw), to: iso(addDays(mw, 4)), label: 'done this workweek, ' + us(mw) + ' to ' + us(addDays(mw, 4)) }; }   // 7117
        if (f.when === 'last30') return { from: iso(addDays(t, -29)), to: iso(t), label: 'the last 30 days' };
        if (f.when === 'dates') {
            var a = parse(f.from) || addDays(t, -6), b = parse(f.to) || t;
            if (b < a) { var x = a; a = b; b = x; }
            return { from: iso(a), to: iso(b), label: us(a) + ' to ' + us(b) };
        }
        return { from: null, to: null, label: f.when === 'upcoming' ? 'today and later' : (f.when === 'past' ? 'past' : 'all') };
    }

    function summary(f) {
        var bits = [WHENS.filter(function (w) { return w.v === f.when; })[0].label];
        if (f.when === 'dates') bits[0] = span(f).label;
        if (f.q) bits.push('"' + f.q + '"');
        var t = M.types.filter(function (x) { return String(x.id) === String(f.typeId); })[0];
        if (t) bits.push(t.name);
        var tm = M.teams.filter(function (x) { return String(x.id) === String(f.teamId); })[0];
        if (tm) bits.push(tm.name);
        if (!f.cancelled) bits.push('no cancelled');
        if (f.deleted) bits.push('deleted');
        return bits.join(', ');
    }

    // ---- the tab: grouping and folds -------------------------------------------------------------------------------

    function groupKey(m, by) {
        var d = parse(m.meetingDate);
        if (by === 'day') return { key: m.meetingDate, label: dayLabel(d), sort: m.meetingDate, day: m.meetingDate };
        if (by === 'week') { var w = monday(d); return { key: 'w' + iso(w), label: 'Week of ' + us(w), sort: iso(w), day: iso(w) }; }
        if (by === 'month') return { key: 'm' + m.meetingDate.slice(0, 7), label: MONTHS[d.getMonth()] + ' ' + d.getFullYear(), sort: m.meetingDate.slice(0, 7), day: m.meetingDate.slice(0, 7) + '-01' };
        if (by === 'type') return { key: 't' + (m.typeId || 0), label: m.typeName || 'No type', sort: (m.typeName ? '0' : '1') + (m.typeName || '').toLowerCase(), typeId: m.typeId };
        if (by === 'team') return { key: 'g' + (m.teamId || 0), label: m.teamName || 'No team', sort: (m.teamName ? '0' : '1') + (m.teamName || '').toLowerCase(), teamId: m.teamId };
        if (by === 'rating') return { key: 'r' + (m.rating || 0), label: m.rating ? starsText(m.rating) + ' (' + m.rating + ')' : 'Not rated', sort: String(9 - (m.rating || 0)) };
        return { key: 'all', label: 'Meetings', sort: '' };
    }

    function groupsOf(list, by, asc) {
        var byKey = {}, out = [];
        list.forEach(function (m) {
            var g = groupKey(m, by);
            if (!byKey[g.key]) { byKey[g.key] = Object.assign({ items: [] }, g); out.push(byKey[g.key]); }
            byKey[g.key].items.push(m);
        });
        var dated = by === 'day' || by === 'week' || by === 'month';
        out.sort(function (a, b) { var r = a.sort < b.sort ? -1 : (a.sort > b.sort ? 1 : 0); return dated && !asc ? -r : r; });
        return out;
    }

    function idSet(k) { var s = {}; vsJson(k, []).forEach(function (x) { s[String(x)] = true; }); return s; }
    function setIds(k, set) { vsSet(k, JSON.stringify(Object.keys(set).filter(function (x) { return set[x]; }).slice(-400))); }

    /** House rule: Fold All steps through the levels -- all folded -> groups open, rows folded -> all open -> all folded. */
    function foldNext(groups) {
        var folded = idSet(K.folded), open = idSet(K.open);
        var anyRowOpen = M.list.some(function (m) { return open[String(m.id)] && (m.notes || m.fileCount); });   // 7116: files fold too
        if (anyRowOpen) return 'fold-all';
        var anyGroupOpen = groups.some(function (g) { return !folded[g.key]; });
        if (anyGroupOpen && groups.length) return 'open-all';
        return 'open-groups';
    }
    function foldHtml(groups) {
        var next = foldNext(groups);
        var look = next === 'fold-all' ? { sym: '&#9656;&#9656;', tip: 'Fold everything to one line' }
                 : next === 'open-all' ? { sym: '&#9662;&#9662;', tip: 'Open everything (the notes too)' }
                 : { sym: '&#9662;', tip: 'Open the groups (the meetings stay one line each)' };
        return '<button type="button" class="dw-btn dwi-foldall" data-mt-do="fold" data-next="' + next + '" data-testid="dwm-fold-all" title="' +
            look.tip + '" aria-label="' + look.tip + '">' + look.sym + '</button>';
    }
    function doFold(next, groups) {
        var folded = {}, open = {};
        if (next === 'fold-all') groups.forEach(function (g) { folded[g.key] = true; });
        if (next === 'open-all') M.list.forEach(function (m) { open[String(m.id)] = true; });
        setIds(K.folded, folded);
        setIds(K.open, open);
        draw();
    }

    // ---- the tab: drawing ------------------------------------------------------------------------------------------

    function opt(v, label, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(label) + '</option>'; }

    function toolsHtml(f, groups) {
        var rolled = vsGet(K.rolled) === '1';
        var roll = '<button type="button" class="dwi-roll" data-mt-do="roll" data-testid="dwm-tools-roll" aria-expanded="' + !rolled + '" title="' +
            (rolled ? 'Show the search and filters' : 'Roll up the search and filters') + '"><span class="ef-caret">' + (rolled ? '&#9656;' : '&#9662;') + '</span></button>';
        var add = '<button type="button" class="dw-btn primary" data-mt-do="add" data-testid="dwm-add" title="Add a meeting to this list">+ Add meeting</button>';
        if (rolled) {
            return '<div class="dwi-tools rolled" data-testid="dwm-tools">' + roll + add +
                '<span class="dwi-roll-label" data-testid="dwm-tools-summary">' + esc(summary(f)) + '</span>' +
                '<span class="dwi-spacer"></span>' + foldHtml(groups) + '</div>';
        }
        return '<div class="dwi-tools" data-testid="dwm-tools">' + roll + add +
            '<input type="search" class="dwm-search" data-mt-f="q" data-testid="dwm-search" placeholder="Search: words, or M-12" value="' + esc(f.q) + '" aria-label="Search the meetings">' +
            '<select class="dwi-filter" data-mt-f="when" data-testid="dwm-when" aria-label="When">' +
                WHENS.map(function (w) { return opt(w.v, w.label, f.when === w.v); }).join('') + '</select>' +
            (f.when === 'dates' ? '<input type="date" class="dwm-date" data-mt-f="from" data-testid="dwm-from" value="' + esc(f.from || iso(addDays(today(), -6))) + '" aria-label="From">' +
                '<input type="date" class="dwm-date" data-mt-f="to" data-testid="dwm-to" value="' + esc(f.to || iso(today())) + '" aria-label="To">' : '') +
            '<select class="dwi-filter" data-mt-f="typeId" data-testid="dwm-type" data-ps-placeholder="Any type" aria-label="Type">' + opt('', 'Any type', !f.typeId) +
                M.types.map(function (t) { return opt(t.id, t.name, String(f.typeId) === String(t.id)); }).join('') + '</select>' +
            '<select class="dwi-filter" data-mt-f="teamId" data-testid="dwm-team" data-ps-placeholder="Any team" aria-label="Team">' + opt('', 'Any team', !f.teamId) +
                M.teams.map(function (t) { return opt(t.id, t.name, String(f.teamId) === String(t.id)); }).join('') + '</select>' +
            '<select class="dwi-filter" data-mt-f="group" data-testid="dwm-group" aria-label="Group">' +
                GROUPS.map(function (g) { return opt(g.v, g.label, f.group === g.v); }).join('') + '</select>' +
            '<label class="dwi-check"><input type="checkbox" data-mt-f="cancelled" data-testid="dwm-show-cancelled"' + (f.cancelled ? ' checked' : '') + '> Cancelled</label>' +
            '<label class="dwi-check"><input type="checkbox" data-mt-f="deleted" data-testid="dwm-show-deleted"' + (f.deleted ? ' checked' : '') + '> Deleted</label>' +
            '<button type="button" class="dw-btn" data-mt-do="bring" data-testid="dwm-bring" title="Make meetings you logged as stories into meetings">Bring in from stories</button>' +
            '<span class="dwi-spacer"></span>' + foldHtml(groups) + '</div>';
    }

    function rowHtml(m, open) {
        var d = parse(m.meetingDate), cls = m.state === 'cancelled' || m.state === 'declined' ? ' cancelled' : (m.state === 'held' || m.state === 'attended' ? ' held' : ' upcoming');
        // Story 7116: a row with files folds too; open, it lists them, each with the one sepia View (files/file-viewer.js)
        var hasNotes = !!m.notes, hasFiles = !m.deleted && m.fileCount > 0, foldable = hasNotes || hasFiles, isOpen = open && foldable;
        var meta = [];
        if (m.typeName) meta.push('<span class="dwi-chip">' + esc(m.typeName) + '</span>');
        if (m.teamName) meta.push('<span class="dwi-chip person">' + esc(m.teamName) + '</span>');
        if (m.state === 'upcoming') meta.push('<span class="dwi-chip wait">Coming up</span>');
        if (m.state === 'cancelled') meta.push('<span class="dwi-chip warn" data-testid="dwm-cancelled">Cancelled: ' + esc(m.cancelledReason || '') + '</span>');
        if (m.state === 'declined') meta.push('<span class="dwi-chip warn" data-testid="dwm-declined" title="You did not go: it is left out of the reports">Declined</span>');   // Story 7118
        if (m.state === 'attended') meta.push('<span class="dwi-chip mt-held" data-testid="dwm-attended">&#10003; Attended</span>');
        if (m.entryId) meta.push('<a class="dwi-chip" href="/daily-work/story.html?id=' + m.entryId + '" title="The story it is about">W-' + m.entryId + ' ' + esc(m.storyTitle || '') + '</a>');
        if (m.fromEntryId) meta.push('<span class="dwi-muted" title="Brought in from a story">from W-' + m.fromEntryId + '</span>');
        // Leonardo Story 7115: what the meeting holds, at a glance
        if (m.fileCount) meta.push('<button type="button" class="dwi-chip dwm-chip-btn" data-mt-do="files" data-mt="' + m.id + '" title="Show its files" data-testid="dwm-files-count">&#128206; ' + m.fileCount + '</button>');
        if (m.noteCount) meta.push('<span class="dwi-chip" title="Notes" data-testid="dwm-notes-count">&#128221; ' + m.noteCount + '</span>');
        if (m.minuteCount) meta.push('<span class="dwi-chip' + (m.openActionCount ? ' wait' : '') + '" title="Lines in the minutes' + (m.openActionCount ? ', ' + m.openActionCount + ' open action items' : '') + '" data-testid="dwm-minutes-count">Minutes ' + m.minuteCount + (m.openActionCount ? ', ' + m.openActionCount + ' open' : '') + '</span>');
        if (m.attendeeCount) meta.push('<span class="dwi-chip person" title="Who was there">' + m.attendeeCount + (m.attendeeCount === 1 ? ' person' : ' people') + '</span>');
        if (m.linkCount) meta.push('<span class="dwi-chip" title="Web links">&#128279; ' + m.linkCount + '</span>');
        var acts = m.deleted
            ? '<button type="button" class="dw-hact" data-mt-do="restore" data-mt="' + m.id + '" data-testid="dwm-restore" title="Bring the meeting back">&#8634;<span>Restore</span></button>'
            : '<a class="dw-hact" href="/daily-work/meeting.html?id=' + m.id + '" data-testid="dwm-open" title="Open the meeting on its own page">&#128196;<span>Open</span></a>' +
              '<button type="button" class="dw-hact" data-mt-do="view" data-mt="' + m.id + '" data-testid="dwm-view" title="View the meeting">&#128065;<span>View</span></button>' +
              '<button type="button" class="dw-hact" data-mt-do="edit" data-mt="' + m.id + '" data-testid="dwm-edit" title="Edit the meeting">&#9998;<span>Edit</span></button>' +
              '<button type="button" class="dw-hact" data-mt-do="again" data-mt="' + m.id + '" data-testid="dwm-again" title="The same meeting a week later: opens a new one to save">&#10133;<span>Next week</span></button>' +
              attendanceButtons(m, 'dwm');
        return '<div class="dwm-row' + cls + (isOpen ? '' : ' folded') + (m.deleted ? ' deleted' : '') + '" data-mt-row="' + m.id + '" data-testid="dwm-row">' +
            '<div class="dwm-row-head">' +
                (foldable ? '<button type="button" class="dwm-fold" data-mt-do="row" data-mt="' + m.id + '" data-testid="dwm-row-fold" aria-expanded="' + isOpen + '" title="' + (isOpen ? 'Fold it' : 'Show its notes and files') + '">' +
                    '<span class="dwi-fold-chev">&#9660;</span></button>' : '<span class="dwm-fold-none"></span>') +
                '<span class="dwm-day" title="' + esc(dayLabel(d)) + '">' + esc(short(d)) + (m.startTime ? '<br><span class="dwm-time">' + esc(clock(m.startTime)) + '</span>' : '') + '</span>' +
                '<div class="dwm-main">' +
                    '<div class="dwm-title" data-testid="dwm-title">' + (m.deleted ? '<span class="dw-num">' + num(m) + '</span> ' + esc(m.title)
                        : '<a class="dwm-title-a" href="/daily-work/meeting.html?id=' + m.id + '" title="Open the meeting: notes, minutes, links, files" data-testid="dwm-open-title"><span class="dw-num">' + num(m) + '</span> ' + esc(m.title) + '</a>') + (m.state === 'held' || m.state === 'attended' ? ' <span class="dwm-done" title="It counts as work done that day">&#10003;</span>' : '') + '</div>' +
                    '<div class="dwi-meta">' + meta.join('') + '</div>' +
                '</div>' +
                (m.deleted ? '' : starsHtml(m)) +
                '<span class="dw-head-acts">' + acts + '</span>' +
            '</div>' +
            (hasNotes ? '<div class="dwm-notes sl-md" data-testid="dwm-notes">' + (isOpen ? md(m.notes) + (m.notesCut ? '<p class="dwi-muted">... (View shows all of it)</p>' : '') : '') + '</div>' : '') +
            (hasFiles && isOpen ? '<div class="dwm-files" data-mt-files="' + m.id + '" data-testid="dwm-files">' + filesHtml(m.id) + '</div>' : '') +
        '</div>';
    }

    /** House rule (Story 7102): a group holding two or more rows that fold has its own Fold All icon, acting on that group. */
    function groupFoldHtml(g, open) {
        var rows = g.items.filter(function (m) { return !!m.notes || m.fileCount > 0; });   // 7116: files fold too
        if (rows.length < 2) return '';
        var anyOpen = rows.some(function (m) { return open[String(m.id)]; });
        var tip = anyOpen ? 'Fold the meetings in this group' : 'Show the notes of every meeting in this group';
        return '<button type="button" class="dwi-iconbtn" data-mt-do="gfold" data-mt-g="' + esc(g.key) + '" data-next="' + (anyOpen ? 'fold' : 'open') +
            '" data-testid="dwm-group-fold" title="' + tip + '" aria-label="' + tip + '">' + (anyOpen ? '&#9656;&#9656;' : '&#9662;&#9662;') + '</button>';
    }

    // ---- Story 7116: a meeting's files on its row, each opened in the one sepia View (files/file-viewer.js) --------------
    // Tony: "Daily Work Stories has a View link in files ... I want that same modal, reused, anywhere Echo has files from
    // this point forward, starting with files on the meetings tab."
    var FILE_API = '/api/daily-work/meetings/files/';
    M.files = {};   // meeting id -> [file rows], read when its row opens

    function filesHtml(id) {
        var list = M.files[id];
        if (!list) return '<div class="dwi-muted">Reading its files&hellip;</div>';
        if (!list.length) return '<div class="dwi-muted">No files.</div>';
        return list.map(function (f) {
            var size = window.FileViewer ? window.FileViewer.size(f.sizeBytes) : '';
            return '<div class="dwm-file" data-testid="dwm-file"><span class="dwm-file-name">&#128206; ' + esc(f.title || f.originalFileName) + '</span>' +
                '<span class="dwi-muted">' + esc(size) + '</span>' +
                '<button type="button" class="dw-hact" data-mt-fview="' + f.id + '" data-mt="' + id + '" data-testid="dwm-file-view" title="View the file">&#128065;<span>View</span></button>' +
                '<button type="button" class="dw-hact" data-mt-fdown="' + f.id + '" data-mt="' + id + '" data-testid="dwm-file-download" title="Download the file">&#11015;<span>Download</span></button></div>';
        }).join('');
    }

    /** Read the files of every open row that has files and none read yet, then draw them in place. */
    function fillFiles() {
        if (!M.host) return;
        Array.prototype.forEach.call(M.host.querySelectorAll('[data-mt-files]'), function (el) {
            var id = +el.getAttribute('data-mt-files');
            if (M.files[id]) return;
            window.LWAuth.apiGet(API + '/' + id + '/files').then(function (r) {
                M.files[id] = r && r.ok && Array.isArray(r.data) ? r.data : [];
                var box = M.host.querySelector('[data-mt-files="' + id + '"]');
                if (box) box.innerHTML = filesHtml(id);
            });
        });
    }

    function fileAct(btn) {
        var id = +btn.getAttribute('data-mt'), list = M.files[id] || [];
        var fid = +(btn.getAttribute('data-mt-fview') || btn.getAttribute('data-mt-fdown'));
        var f = list.filter(function (x) { return x.id === fid; })[0];
        if (!f || !window.FileViewer) return;
        if (btn.hasAttribute('data-mt-fdown')) return window.FileViewer.download(f, FILE_API);
        return window.FileViewer.open(f, { fileApi: FILE_API, reload: async function (fileId) {
            var r = await window.LWAuth.apiGet(API + '/' + id + '/files');
            M.files[id] = r && r.ok && Array.isArray(r.data) ? r.data : [];
            return M.files[id].filter(function (x) { return x.id === fileId; })[0] || null;
        } });
    }

    // ---- Story 7118: did I attend? ------------------------------------------------------------------------------------
    // Tony: "a meeting resolved link or something, which means I attended the meeting. I also need a declined something,
    // meaning I did not attend it after all. Only resolved meetings or open meetings would show on reports. If open, you
    // would assume I did attend." One pair of buttons, the stories' Resolve look, used on the Meetings tab rows and on the
    // meeting's own page (meeting.js calls these, never a copy).

    /** Attended (resolved) and Declined, for one meeting. prefix names the testids (dwm-attend, meeting-attend ...). */
    function attendanceButtons(m, prefix, actAttr) {
        if (!m || m.deleted || m.state === 'cancelled') return '';
        var a = actAttr || 'data-mt-do="attend" data-mt="' + m.id + '"';
        var attended = m.attendance === 'attended', declined = m.attendance === 'declined';
        var future = m.meetingDate > iso(today());
        return (future && !attended ? '' :
                '<button type="button" class="dw-hact resolve' + (attended ? ' ready' : '') + '" ' + a + ' data-code="' + (attended ? '' : 'attended') +
                '" data-testid="' + prefix + '-attend" aria-pressed="' + attended + '" title="' + (attended ? 'Attended. Tap to make it open again' : 'I attended this meeting') + '">&#10003;<span>' +
                (attended ? 'Attended' : 'Attended?') + '</span></button>') +
            '<button type="button" class="dw-hact dwm-decline' + (declined ? ' on' : '') + '" ' + a + ' data-code="' + (declined ? '' : 'declined') +
                '" data-testid="' + prefix + '-decline" aria-pressed="' + declined + '" title="' + (declined ? 'Declined. Tap to make it open again' : 'I did not go after all: leave it out of the reports') + '">&#10005;<span>' +
                (declined ? 'Declined' : 'Decline') + '</span></button>';
    }

    /** Set attendance after asking (a change to what the reports count); answers the fresh meeting, or null. */
    async function setAttendance(m, code) {
        if (!m) return null;
        var what = code === 'attended' ? 'Mark ' + num(m) + ' ' + m.title + ' as attended?'
                 : code === 'declined' ? 'Decline ' + num(m) + ' ' + m.title + '?\n\nYou did not go after all. It leaves the Days tab and the reports, as a cancelled meeting does.'
                 : 'Make ' + num(m) + ' ' + m.title + ' open again?\n\nOnce its day has come, an open meeting counts as attended.';
        if (!(await window.Picasso.yesNo(what, { title: code === 'declined' ? 'Decline' : (code ? 'Attended' : 'Open again') }))) return null;
        var r = await window.LWAuth.apiPost(API + '/' + m.id + '/attendance', { attendance: code || null }, 'PUT');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'That was not saved.')); return null; }
        changed();
        return r.data;
    }

    function draw() {
        if (!M.host) return;
        var f = filters(), asc = f.when === 'upcoming';
        var list = M.list.slice().sort(order(asc));
        var groups = groupsOf(list, f.group, asc);
        var folded = idSet(K.folded), open = idSet(K.open);
        var html = toolsHtml(f, groups);
        if (!list.length) {
            html += '<div class="dw-empty" data-testid="dwm-empty">' + (f.deleted ? 'No deleted meetings here.'
                : (f.q ? 'No meeting matches.' : 'No meetings ' + esc(span(f).label) + '. + Add meeting adds one.')) + '</div>';
        }
        html += groups.map(function (g) {
            var isFolded = !!folded[g.key];
            var heldN = g.items.filter(function (m) { return m.state === 'held' || m.state === 'attended'; }).length;   // 7118
            var rated = g.items.filter(function (m) { return m.rating; });
            var avg = rated.length ? (rated.reduce(function (s, m) { return s + m.rating; }, 0) / rated.length) : 0;
            var bits = [g.items.length + (g.items.length === 1 ? ' meeting' : ' meetings')];
            if (heldN && heldN !== g.items.length) bits.push(heldN + ' held');
            if (avg) bits.push('average ' + avg.toFixed(1) + ' ' + String.fromCharCode(0x2605));
            return '<div class="dwi-band dwm-group' + (isFolded ? ' collapsed' : '') + '" data-mt-group="' + esc(g.key) + '" data-testid="dwm-group">' +
                '<div class="dwi-band-head" data-mt-gh="' + esc(g.key) + '" data-testid="dwm-group-head">' +
                    '<span class="dwi-chev" aria-hidden="true">&#9660;</span>' +
                    '<span class="dwi-band-name">' + esc(g.label) + '</span>' +
                    '<span class="dwi-prog">' + esc(bits.join(', ')) + '</span>' +
                    groupFoldHtml(g, open) +
                    (f.deleted ? '' : '<button type="button" class="dw-btn primary dwi-add" data-mt-do="add-here" data-mt-g="' + esc(g.key) + '" data-testid="dwm-group-add" title="Add a meeting to ' + esc(g.label) + '">+ Add</button>') +
                '</div>' +
                '<div class="dwi-band-body">' + g.items.map(function (m) { return rowHtml(m, !!open[String(m.id)]); }).join('') + '</div>' +
            '</div>';
        }).join('');
        M.host.innerHTML = html;
        Array.prototype.forEach.call(M.host.querySelectorAll('select'), refresh);
        fillFiles();   // Story 7116
        var c = document.getElementById('dwMeetingsCount');
        if (c) c.textContent = list.length ? '(' + list.length + (list.length === 1 ? ' meeting' : ' meetings') + ')' : '';
        var sb = document.getElementById('statusBar');
        if (sb) {
            var heldAll = list.filter(function (m) { return m.state === 'held' || m.state === 'attended'; }).length;
            sb.textContent = 'Echo | Daily Work | Meetings | ' + list.length + (list.length === 1 ? ' meeting' : ' meetings') +
                (heldAll ? ', ' + heldAll + ' held' : '') + (list.length >= 500 ? ' (the newest 500)' : '');
        }
        M.groups = groups;
    }

    async function load() {
        var f = filters(), sp = span(f), seq = ++M.seq;
        var when = f.when === 'upcoming' || f.when === 'past' ? f.when : (f.when === 'workweek' ? 'held' : 'all');   // 7117: done = held
        var r = await window.LWAuth.apiGet(API + '?' + q({ q: f.q, when: when, from: sp.from, to: sp.to, typeId: f.typeId, teamId: f.teamId,
            cancelled: f.cancelled ? '' : 'false', deleted: f.deleted ? 'true' : '', top: 500 }));
        if (seq !== M.seq) return;
        if (!r || !r.ok || !Array.isArray(r.data)) {
            M.list = [];
            draw();
            M.host.insertAdjacentHTML('beforeend', '<div class="dw-empty">' + esc(fail(r, 'Could not load the meetings.')) + '</div>');
            return;
        }
        M.list = r.data;
        M.files = {};   // Story 7116: read again when a row opens
        draw();
    }

    async function loadTypes() {
        try { M.types = await get(API + '/types', 'the kinds of meeting'); } catch (e) { M.types = []; }
    }

    // ---- the tab: taps ---------------------------------------------------------------------------------------------

    var mSearchTimer = null;

    function wire(host) {
        if (host.getAttribute('data-mt-wired')) return;
        host.setAttribute('data-mt-wired', '1');
        host.addEventListener('click', async function (e) {
            var fv = e.target.closest('[data-mt-fview], [data-mt-fdown]');   // Story 7116: a meeting's file, in the one viewer
            if (fv) { e.stopPropagation(); return fileAct(fv); }
            var star = e.target.closest('[data-mt-star]');
            if (star && star.getAttribute('data-mt')) { e.stopPropagation(); return rate(+star.getAttribute('data-mt'), +star.getAttribute('data-mt-star')); }
            var b = e.target.closest('[data-mt-do]');
            if (b) {
                var what = b.getAttribute('data-mt-do'), id = +b.getAttribute('data-mt');
                e.stopPropagation();
                if (what === 'roll') { vsSet(K.rolled, vsGet(K.rolled) === '1' ? '0' : '1'); return draw(); }
                if (what === 'fold') return doFold(b.getAttribute('data-next'), M.groups || []);
                if (what === 'add') return edit(0, aimed(null));
                if (what === 'add-here') return edit(0, aimed(b.getAttribute('data-mt-g')));
                if (what === 'gfold') {
                    var gk = b.getAttribute('data-mt-g'), grp = (M.groups || []).filter(function (x) { return x.key === gk; })[0], os = idSet(K.open);
                    if (grp) grp.items.forEach(function (m) { os[String(m.id)] = b.getAttribute('data-next') === 'open'; });
                    setIds(K.open, os);
                    return draw();
                }
                if (what === 'view') return view(id);
                if (what === 'edit') return edit(id);
                if (what === 'again') return again(id);
                if (what === 'attend') return setAttendance(M.list.filter(function (x) { return x.id === id; })[0], b.getAttribute('data-code'));
                if (what === 'restore') return restore(id);
                if (what === 'bring') return bring();
                if (what === 'files') {   // Story 7116: the paperclip count opens the row to its files
                    var of = idSet(K.open); of[String(id)] = true; setIds(K.open, of);
                    return draw();
                }
                if (what === 'row') {
                    var open = idSet(K.open);
                    open[String(id)] = !open[String(id)];
                    setIds(K.open, open);
                    return draw();
                }
                return;
            }
            var gh = e.target.closest('[data-mt-gh]');
            if (gh && !e.target.closest('button, a, select, input')) {
                var key = gh.getAttribute('data-mt-gh'), folded = idSet(K.folded);
                folded[key] = !folded[key];
                setIds(K.folded, folded);
                draw();
            }
        });
        host.addEventListener('change', function (e) {
            var el = e.target.closest('[data-mt-f]');
            if (!el) return;
            var f = filters(), k = el.getAttribute('data-mt-f');
            f[k] = el.type === 'checkbox' ? el.checked : el.value;
            if (k === 'when' && f.when === 'dates' && !f.from) { f.from = iso(addDays(today(), -6)); f.to = iso(today()); }
            setFilters(f);
            if (k === 'group') return draw();
            load();
        });
        host.addEventListener('input', function (e) {
            var el = e.target.closest('[data-mt-f="q"]');
            if (!el) return;
            clearTimeout(mSearchTimer);
            mSearchTimer = setTimeout(function () {
                var f = filters();
                f.q = el.value.trim();
                setFilters(f);
                var pos = el.selectionStart;
                load().then(function () {
                    var box = M.host.querySelector('[data-mt-f="q"]');
                    if (box) { box.focus(); try { box.setSelectionRange(pos, pos); } catch (x) { /* fine */ } }
                });
            }, 300);
        });
    }

    /** The narrowest context (house rule): a group's + Add fills in what that group is (its day, type, team, rating). */
    function aimed(key) {
        var f = filters(), pre = {};
        if (f.typeId) pre.typeId = +f.typeId;
        if (f.teamId) pre.teamId = +f.teamId;
        var g = key ? (M.groups || []).filter(function (x) { return x.key === key; })[0] : null;
        if (g) {
            if (g.day) {
                var d = parse(g.day), t = today();
                // A week or month group: its first day, or today when today is in it.
                if ((f.group === 'week' && t >= d && t <= addDays(d, 6)) || (f.group === 'month' && iso(t).slice(0, 7) === g.day.slice(0, 7))) d = t;
                pre.meetingDate = iso(d);
            }
            if (g.typeId) pre.typeId = g.typeId;
            if (g.teamId) pre.teamId = g.teamId;
            if (f.group === 'rating' && g.key !== 'r0') pre.rating = +g.key.slice(1);
            pre.where = g.label;
        }
        return pre;
    }

    async function rate(id, n) {
        var m = M.list.filter(function (x) { return x.id === id; })[0];
        var next = m && m.rating === n ? null : n;
        var r = await window.LWAuth.apiPost(API + '/' + id + '/rating', { rating: next }, 'PUT');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The rating was not saved.')); return; }
        if (m) m.rating = r.data.rating;
        draw();
    }

    async function restore(id) {
        var r = await window.LWAuth.apiPost(API + '/' + id + '/restore', null, 'POST');
        if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The meeting was not restored.')); return; }
        load();
    }

    // ---- View --------------------------------------------------------------------------------------------------------

    async function view(id) {
        var r = await window.LWAuth.apiGet(API + '/' + id);
        if (!r || !r.ok || !r.data) { await window.Picasso.error(fail(r, 'Could not open that meeting.')); return; }
        var m = r.data, d = parse(m.meetingDate);
        window.LWED.showRecordView({
            badge: 'Meeting ' + num(m),
            title: m.title,
            fields: [
                { label: 'When', value: dayLabel(d) + (m.startTime ? ', ' + clock(m.startTime) : '') },
                { label: 'State', value: m.state === 'cancelled' ? 'Cancelled: ' + (m.cancelledReason || '') : (m.state === 'declined' ? 'Declined (left out of the reports)'
                    : (m.state === 'attended' ? 'Attended' : (m.state === 'held' ? 'Held (taken as attended; counts as work done that day)' : 'Coming up'))) },
                { label: 'Type', value: m.typeName || '' },
                { label: 'Team', value: m.teamName || '' },
                { label: 'Value', value: m.rating ? starsText(m.rating) + ' (' + m.rating + ' of 5)' : 'Not rated' },
                { label: 'Story', type: 'html', html: m.entryId ? '<a href="/daily-work/story.html?id=' + m.entryId + '">W-' + m.entryId + ' ' + esc(m.storyTitle || '') + '</a>' : '' },
                { label: 'Notes', type: 'html', html: m.notes ? '<div class="sl-md">' + md(m.notes) + '</div>' : '' },
                { label: 'Brought in from', value: m.fromEntryId ? 'Story W-' + m.fromEntryId : '' }
            ],
            onEdit: m.deleted ? null : function () { edit(m.id); },
            onOpen: m.deleted ? null : function () { window.location.href = '/daily-work/meeting.html?id=' + m.id; }   // Story 7115
        });
    }

    // ---- Add / Edit (one form) ---------------------------------------------------------------------------------------

    var mStories = null;
    async function openStories() {
        if (mStories) return mStories;
        try { mStories = await get('/api/daily-work/entries?status=open&top=500', 'the open stories'); } catch (e) { mStories = []; }
        return mStories;
    }

    async function edit(id, pre) {
        var m = { id: 0, title: '', meetingDate: iso(today()), startTime: '', typeId: null, teamId: null, rating: null,
                  cancelled: false, cancelledReason: '', notes: '', entryId: null };
        if (id) {
            var r = await window.LWAuth.apiGet(API + '/' + id);
            if (!r || !r.ok || !r.data) { await window.Picasso.error(fail(r, 'Could not open that meeting.')); return; }
            m = r.data;
        } else if (pre) {
            Object.keys(pre).forEach(function (k) { if (k !== 'where') m[k] = pre[k]; });
        }
        if (!M.types.length) await loadTypes();
        var stories = await openStories();
        if (m.entryId && !stories.some(function (s) { return s.id === m.entryId; })) stories = stories.concat([{ id: m.entryId, title: m.storyTitle || '' }]);
        function opts(list, sel) {
            return '<option value=""></option>' + list.map(function (o) { return opt(o.id, o.name, String(sel) === String(o.id)); }).join('');
        }
        var heading = id ? 'Edit meeting ' + num(m) : (pre && pre.where ? 'Add a meeting to ' + pre.where : 'Add a meeting');
        window.DWSheet.open({
            badge: id ? 'Meeting ' + num(m) : 'New meeting',
            title: heading,
            saveLabel: 'Save',
            extraHtml: id ? '<button type="button" class="dw-btn danger" data-mt-sheet="delete" data-testid="dwm-delete">Delete</button>' : '',
            html:
                '<label class="dw-nm-label" for="dwmTitle">Title <span class="dw-req">*</span></label>' +
                '<input type="text" id="dwmTitle" class="dw-nm-input" maxlength="200" autocomplete="off" data-testid="dwm-f-title" value="' + esc(m.title) + '">' +
                '<div class="dwm-form-row">' +
                    '<div><label class="dw-nm-label" for="dwmDay">Day <span class="dw-req">*</span></label>' +
                        '<input type="date" id="dwmDay" class="dw-nm-date" data-testid="dwm-f-day" value="' + esc(m.meetingDate || '') + '"></div>' +
                    '<div><label class="dw-nm-label" for="dwmTime">Start time</label>' +
                        '<input type="time" id="dwmTime" class="dw-nm-date" data-testid="dwm-f-time" value="' + esc(m.startTime || '') + '"></div>' +
                    '<div><label class="dw-nm-label">Value</label><span id="dwmStars">' + starsHtml({ rating: m.rating }, 'dwm-f-stars') + '</span>' +
                        '<input type="hidden" id="dwmRating" value="' + (m.rating || '') + '"></div>' +
                '</div>' +
                '<div class="dw-lw-new-row dwm-form-row2">' +
                    '<div><label class="dw-nm-label" for="dwmType">Type</label>' +
                        '<select id="dwmType" data-testid="dwm-f-type" data-ps-add="Add type" data-ps-placeholder="Pick a type">' + opts(M.types, m.typeId) + '</select></div>' +
                    '<div><label class="dw-nm-label" for="dwmTeam">Team</label>' +
                        '<select id="dwmTeam" data-testid="dwm-f-team" data-ps-add="Add team" data-ps-placeholder="Pick a team">' + opts(M.teams, m.teamId) + '</select></div>' +
                    '<div><label class="dw-nm-label" for="dwmStory">About a story</label>' +
                        '<select id="dwmStory" data-testid="dwm-f-story" data-ps-placeholder="No story">' + '<option value=""></option>' +
                            stories.map(function (s) { return opt(s.id, 'W-' + s.id + ' ' + (s.title || s.workDone || ''), String(m.entryId) === String(s.id)); }).join('') + '</select></div>' +
                '</div>' +
                // Story 7115: a meeting has many dated notes (its own page, Notes tab); a new one may start with its first
                (id ? '' : '<label class="dw-nm-label" for="dwmNotes">First note (optional)</label>' +
                '<textarea id="dwmNotes" class="dw-nm-text" rows="6" data-testid="dwm-f-notes" placeholder="Agenda, what was decided, what you took away">' + esc(m.notes || '') + '</textarea>') +
                '<label class="dwi-check dwm-cancel-check"><input type="checkbox" id="dwmCancelled" data-testid="dwm-f-cancelled"' + (m.cancelled ? ' checked' : '') + '> It was cancelled (it then does not count as work done)</label>' +
                '<div id="dwmReasonBox"' + (m.cancelled ? '' : ' hidden') + '>' +
                    '<label class="dw-nm-label" for="dwmReason">Why it was cancelled <span class="dw-req">*</span></label>' +
                    '<input type="text" id="dwmReason" class="dw-nm-input" maxlength="500" data-testid="dwm-f-reason" value="' + esc(m.cancelledReason || '') + '">' +
                '</div>',
            onOpen: function (sh) {
                var type = sh.querySelector('#dwmType'), team = sh.querySelector('#dwmTeam'), story = sh.querySelector('#dwmStory');
                [type, team, story].forEach(refresh);
                sh.querySelector('#dwmStars').onclick = function (e) {
                    var s = e.target.closest('[data-mt-star]');
                    if (!s) return;
                    var box = sh.querySelector('#dwmRating'), n = +s.getAttribute('data-mt-star');
                    box.value = +box.value === n ? '' : String(n);
                    sh.querySelector('#dwmStars').innerHTML = starsHtml({ rating: +box.value || 0 }, 'dwm-f-stars');
                };
                sh.querySelector('#dwmCancelled').onchange = function () {
                    sh.querySelector('#dwmReasonBox').hidden = !this.checked;
                    if (this.checked) sh.querySelector('#dwmReason').focus();
                };
                type.addEventListener('ps-add', async function (ev) {
                    var r = await window.LWAuth.apiPost(API + '/types', { name: ev.detail && ev.detail.text }, 'POST');
                    if (!r || !r.ok) { window.DWSheet.warn(fail(r, 'The type was not added.')); return; }
                    M.types.push(r.data);
                    window.PicassoSelect.addOption(type, r.data.id, r.data.name);
                    type.value = String(r.data.id);
                    refresh(type);
                });
                team.addEventListener('ps-add', async function (ev) {
                    var r = await window.LWAuth.apiPost('/api/daily-work/teams', { name: ev.detail && ev.detail.text }, 'POST');
                    if (!r || !r.ok) { window.DWSheet.warn(fail(r, 'The team was not added.')); return; }
                    M.teams.push(r.data);
                    window.PicassoSelect.addOption(team, r.data.id, r.data.name);
                    team.value = String(r.data.id);
                    refresh(team);
                });
                sh.querySelector('#dwmTitle').focus();
            },
            onExtra: async function (b) {
                if (b.getAttribute('data-mt-sheet') !== 'delete') return;
                var ok = await window.Picasso.confirmDelete('Delete Meeting: ' + num(m) + ' ' + m.title + '?\n\nIt leaves the list, the Days tab and the reports. ' +
                    'Deleted (in the Meetings filters) lists it, with Restore.', { title: 'Delete meeting' });
                if (!ok) return;
                var r = await window.LWAuth.apiPost(API + '/' + m.id, null, 'DELETE');
                if (!r || !r.ok) { window.DWSheet.warn(fail(r, 'The meeting was not deleted.')); return; }
                window.DWSheet.close();
                changed();
            },
            onSave: async function (sh, warn) {
                var cancelled = sh.querySelector('#dwmCancelled').checked;
                var body = {
                    title: sh.querySelector('#dwmTitle').value.trim(),
                    meetingDate: sh.querySelector('#dwmDay').value,
                    startTime: sh.querySelector('#dwmTime').value,
                    typeId: +sh.querySelector('#dwmType').value || null,
                    teamId: +sh.querySelector('#dwmTeam').value || null,
                    rating: +sh.querySelector('#dwmRating').value || null,
                    cancelled: cancelled,
                    cancelledReason: sh.querySelector('#dwmReason').value.trim(),
                    notes: id ? null : sh.querySelector('#dwmNotes').value,
                    entryId: +sh.querySelector('#dwmStory').value || null
                };
                if (!body.title) { warn('Give the meeting a title.'); sh.querySelector('#dwmTitle').focus(); return false; }
                if (!body.meetingDate) { warn('Give the meeting its day.'); return false; }
                if (cancelled && !body.cancelledReason) { warn('Say why it was cancelled.'); sh.querySelector('#dwmReason').focus(); return false; }
                var r = await window.LWAuth.apiPost(id ? API + '/' + id : API, body, id ? 'PUT' : 'POST');
                if (!r || !r.ok) { warn(fail(r, 'The meeting was not saved.')); return false; }
                changed();
                return true;
            }
        });
    }

    /** The same meeting a week later, as a new one to look over and save (nothing is saved until Save). */
    async function again(id) {
        var r = await window.LWAuth.apiGet(API + '/' + id);
        if (!r || !r.ok || !r.data) { await window.Picasso.error(fail(r, 'Could not open that meeting.')); return; }
        var m = r.data, d = parse(m.meetingDate);
        edit(0, { title: m.title, meetingDate: iso(addDays(d, 7)), startTime: m.startTime, typeId: m.typeId, teamId: m.teamId,
                  entryId: m.entryId, where: 'the week after ' + us(d) });
    }

    function changed() {
        mStories = null;
        if (M.host && document.body.contains(M.host)) load();
        if (typeof M.onChange === 'function') M.onChange();
        try { document.dispatchEvent(new CustomEvent('dw-meetings-changed')); } catch (x) { /* old browser */ }
    }

    // ---- Bring in from stories ---------------------------------------------------------------------------------------

    async function bring() {
        var cands;
        try { cands = await get(API + '/story-candidates', 'the stories'); } catch (e) { await window.Picasso.error(e.message); return; }
        if (!M.types.length) await loadTypes();
        function listHtml(list) {
            if (!list.length) return '<div class="dwi-none">No stories found. Type words from a story\'s title (or W-12) and tap Find.</div>';
            return list.map(function (c) {
                var d = parse(c.workDate);
                return '<label class="dwm-cand" data-testid="dwm-cand"><input type="checkbox" data-cand="' + c.entryId + '" data-testid="dwm-cand-check">' +
                    '<span><b><span class="dw-num">W-' + c.entryId + '</span> ' + esc(c.title) + '</b><br><span class="dwi-muted">' +
                    esc([short(d), c.kindName, c.teamName, c.noteCount ? c.noteCount + (c.noteCount === 1 ? ' note' : ' notes') + ' on ' + c.noteDays + (c.noteDays === 1 ? ' day' : ' days') : 'no notes']
                        .filter(Boolean).join(', ')) + '</span></span></label>';
            }).join('');
        }
        window.DWSheet.open({
            badge: 'Meetings',
            title: 'Bring in meetings logged as stories',
            saveLabel: 'Save',
            html:
                '<p class="dwm-help">Each story you tick becomes meetings, with its title, team, notes and links. The story is then deleted ' +
                    '(Stories, Deleted, brings it back). Listed first: the stories whose kind of work or title says meeting.</p>' +
                '<div class="dwm-find"><input type="search" id="dwmFind" class="dw-nm-input" placeholder="Find other stories: words or W-12" data-testid="dwm-bring-find">' +
                    '<button type="button" class="dw-btn" id="dwmFindGo" data-testid="dwm-bring-find-go">Find</button></div>' +
                '<div class="dwm-cands" id="dwmCands" data-testid="dwm-bring-list">' + listHtml(cands) + '</div>' +
                '<label class="dw-nm-label">How</label>' +
                '<label class="dwi-check"><input type="radio" name="dwmPer" value="day" checked data-testid="dwm-bring-perday"> One meeting for each day the story has notes (a story you kept for a meeting that repeats)</label><br>' +
                '<label class="dwi-check"><input type="radio" name="dwmPer" value="one" data-testid="dwm-bring-one"> One meeting for the whole story, on its day</label>' +
                '<label class="dw-nm-label" for="dwmBringType" style="margin-top:10px">Type</label>' +
                '<select id="dwmBringType" data-testid="dwm-bring-type" data-ps-placeholder="Named like the story\'s kind of work"><option value=""></option>' +
                    M.types.map(function (t) { return opt(t.id, t.name, false); }).join('') + '</select>',
            onOpen: function (sh) {
                refresh(sh.querySelector('#dwmBringType'));
                async function find() {
                    var text = sh.querySelector('#dwmFind').value.trim();
                    try { cands = await get(API + '/story-candidates?' + q({ q: text }), 'the stories'); } catch (e) { window.DWSheet.warn(e.message); return; }
                    sh.querySelector('#dwmCands').innerHTML = listHtml(cands);
                }
                sh.querySelector('#dwmFindGo').onclick = find;
                sh.querySelector('#dwmFind').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); find(); } };
            },
            onSave: async function (sh, warn) {
                var ids = Array.prototype.map.call(sh.querySelectorAll('[data-cand]:checked'), function (c) { return +c.getAttribute('data-cand'); });
                if (!ids.length) { warn('Tick the stories to bring in.'); return false; }
                var perDay = sh.querySelector('input[name="dwmPer"]:checked').value === 'day';
                var n = ids.length + (ids.length === 1 ? ' story' : ' stories');
                // House rule (Story 7020): every mass change asks twice.
                var first = await window.Picasso.confirmDelete('Make ' + n + ' into meetings?\n\n' +
                    (perDay ? 'Each becomes one meeting for each day it has notes.' : 'Each becomes one meeting on its day.') +
                    '\n\nThe ' + (ids.length === 1 ? 'story is' : 'stories are') + ' then deleted from Daily Work (Stories, Deleted, has Restore; the meetings stay).',
                    { title: 'Bring in from stories', yes: 'Bring in ' + n });
                if (!first) return false;
                var second = await window.Picasso.confirmDelete('Are you sure?\n\n' + n + ' will leave the Stories list and become meetings.',
                    { title: 'Bring in from stories', yes: 'Yes, bring in ' + n });
                if (!second) return false;
                var r = await window.LWAuth.apiPost(API + '/from-stories', { entryIds: ids, perDay: perDay, typeId: +sh.querySelector('#dwmBringType').value || null }, 'POST');
                if (!r || !r.ok) { warn(fail(r, 'Nothing was brought in.')); return false; }
                var d = r.data;
                await loadTypes();
                changed();
                await window.Picasso.message(d.storiesMoved + (d.storiesMoved === 1 ? ' story became ' : ' stories became ') + d.meetingIds.length +
                    (d.meetingIds.length === 1 ? ' meeting.' : ' meetings.') + (d.refused.length ? '\n\nNot brought in:\n' + d.refused.join('\n') : ''),
                    { title: 'Bring in from stories' });
                return true;
            }
        });
    }

    // ---- the To Do tab's band ----------------------------------------------------------------------------------------

    /** "Meetings coming up": today and the next 7 days, not cancelled, folded and remembered like a story band. */
    async function todoBand(el) {
        if (!el) return;
        var t = today(), list;
        try { list = await upcoming(iso(t), iso(addDays(t, 7))); } catch (e) { el.innerHTML = ''; return; }
        if (!list.length) { el.innerHTML = ''; return; }
        var folded = vsGet(K.todo) === '1';
        var nToday = list.filter(function (m) { return m.meetingDate === iso(t); }).length;
        el.innerHTML = '<div class="dwi-band dwm-todo' + (folded ? ' collapsed' : '') + '" data-testid="dwm-todo-band">' +
            '<div class="dwi-band-head" data-mt-todo-head data-testid="dwm-todo-head">' +
                '<span class="dwi-chev" aria-hidden="true">&#9660;</span>' +
                '<span class="dwi-band-name">Meetings coming up</span>' +
                '<span class="dwi-prog">' + (nToday ? nToday + ' today, ' : '') + list.length + ' in the next week</span>' +
                '<button type="button" class="dw-btn primary dwi-add" data-mt-todo-add data-testid="dwm-todo-add" title="Add a meeting">+ Meeting</button>' +
            '</div>' +
            '<div class="dwi-band-body">' + list.map(function (m) { return lineHtml(m, { showDay: true, testid: 'dwm-todo-line' }); }).join('') + '</div></div>';
        el.onclick = function (e) {
            if (e.target.closest('[data-mt-view]')) return;   // the document's own handler opens it
            if (e.target.closest('[data-mt-todo-add]')) return edit(0);
            if (e.target.closest('[data-mt-todo-head]')) {
                vsSet(K.todo, folded ? '0' : '1');
                todoBand(el);
            }
        };
    }

    // ---- print -------------------------------------------------------------------------------------------------------

    function reportHtml() {
        var f = filters(), asc = f.when === 'upcoming';
        var list = M.list.slice().sort(order(asc));
        var groups = groupsOf(list, f.group, asc);
        var now = new Date();
        var held = list.filter(function (m) { return m.state === 'held' || m.state === 'attended'; }).length;
        var html = '<h1>Daily Work - Meetings</h1><p>' + esc(summary(f)) + ' | ' + list.length + (list.length === 1 ? ' meeting' : ' meetings') +
            (held ? ', ' + held + ' held' : '') + ' | printed ' + esc(us(now) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes())) + '</p>';
        if (!list.length) return html + '<p>Nothing to show.</p>';
        var CELL = 'style="vertical-align:top;border-bottom:1px solid #ddd;padding:3px 4px"', TH = 'style="text-align:left;border-bottom:1px solid #999;padding:3px 4px"';
        groups.forEach(function (g) {
            html += (f.group === 'none' ? '' : '<h2>' + esc(g.label) + ' (' + g.items.length + ')</h2>') +
                '<table style="width:100%;border-collapse:collapse;font-size:9.5pt"><thead><tr>' +
                ['When', 'Meeting', 'Type / team', 'Value', 'Notes'].map(function (h) { return '<th ' + TH + '>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
                g.items.map(function (m) {
                    var d = parse(m.meetingDate);
                    return '<tr><td ' + CELL + '>' + esc(short(d)) + (m.startTime ? '<br>' + esc(clock(m.startTime)) : '') + '</td>' +
                        '<td ' + CELL + '><b>' + esc(num(m) + ' ' + m.title) + '</b>' + (m.state === 'cancelled' ? '<br><i>Cancelled: ' + esc(m.cancelledReason || '') + '</i>' : '') +
                            (m.state === 'upcoming' ? '<br><i>Coming up</i>' : '') + (m.state === 'declined' ? '<br><i>Declined</i>' : '') + (m.state === 'attended' ? '<br><i>Attended</i>' : '') + '</td>' +
                        '<td ' + CELL + '>' + esc([m.typeName, m.teamName].filter(Boolean).join(', ')) + '</td>' +
                        '<td ' + CELL + '>' + (m.rating ? starsText(m.rating) : '') + '</td>' +
                        '<td ' + CELL + '>' + (m.notes ? md(m.notes) + (m.notesCut ? '...' : '') : '') + '</td></tr>';
                }).join('') + '</tbody></table>';
        });
        return html;
    }

    // ---- mount -------------------------------------------------------------------------------------------------------

    async function mount(host, opts) {
        opts = opts || {};
        M.host = host;
        M.teams = (opts.teams || []).slice();
        M.onChange = opts.onChange || null;
        wire(host);
        if (!M.types.length) await loadTypes();
        return load();
    }

    // A meeting's line anywhere (the Days tab, the To Do band, the Meetings tab) opens its View sheet.
    document.addEventListener('click', function (e) {
        var v = e.target.closest && e.target.closest('[data-mt-view]');
        if (!v) return;
        e.preventDefault();
        e.stopPropagation();
        view(+v.getAttribute('data-mt-view'));
    }, true);

    window.DWMeetings = {
        mount: mount, reload: load, reportHtml: reportHtml, held: held, upcoming: upcoming, lineHtml: lineHtml,
        printLine: printLine, starsText: starsText, todoBand: todoBand, view: view, edit: edit, bring: bring, again: again,
        attendanceButtons: attendanceButtons, setAttendance: setAttendance,   // Story 7118
        setTeams: function (t) { M.teams = (t || []).slice(); }
    };
})();
