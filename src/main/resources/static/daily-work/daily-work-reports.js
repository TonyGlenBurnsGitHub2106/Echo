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
 *   DWReports.mountSaved(host, opts) draw the Saved Reports tab into host (Story 6961)
 *   DWReports.savedListHtml()        the Saved Reports tab on paper (Story 6961)
 *
 * Story 6961 (Tony, 2026-12-05): what each story shows (Who for and the rest), which stories (open, resolved or
 * both), an unobtrusive date range with ready-made ranges, More choices (only for a person / team / kind, group
 * by, a summary), Copy, and reports saved under a name with their choices (the Saved Reports tab).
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
        return get('/api/daily-work/items?' + ids.map(function (id) { return 'entryIds=' + id; }).join('&'), 'the action items');   // Story 6981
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

    // ---- Story 6961: what each story shows, which stories, filters, grouping, a summary -------------------------
    //
    // Tony (2026-12-05): "I should also have checkboxes, defaulted to how the reports work today, to show or not show
    // the following: Story, Story Title, Started, Who For ..., Kind of work, Jira, Needs a Follow up, Resolved, Not
    // resolved. For status, I would typically not care if it is resolved, so I would show both." The fields below are
    // those checkboxes (plus Team and Items done, which the details line already had). Every report starts with them
    // as it always looked: the one-line "stories worked on" reports show the number and title only, the rest show all.

    var FIELDS = [
        { k: 'num', label: 'Story number' }, { k: 'title', label: 'Story title' }, { k: 'started', label: 'Started' },
        { k: 'who', label: 'Who for' }, { k: 'team', label: 'Team' }, { k: 'kind', label: 'Kind of work' },
        { k: 'jira', label: 'Jira' }, { k: 'follow', label: 'Needs a follow-up' }, { k: 'status', label: 'Resolved or open' },
        { k: 'items', label: 'Items done' }
    ];
    var ALL_FIELDS = {}; FIELDS.forEach(function (x) { ALL_FIELDS[x.k] = true; });

    function fieldDefaults(kind) {
        var one = !!(kind && kind.oneLine), d = {};
        FIELDS.forEach(function (x) { d[x.k] = one ? (x.k === 'num' || x.k === 'title') : true; });
        return d;
    }
    /** The fields a run shows: what was ticked, else the report's defaults. */
    function fieldsOf(p, kind) {
        var d = fieldDefaults(kind), f = (p && p.fields) || {}, out = {};
        FIELDS.forEach(function (x) { out[x.k] = typeof f[x.k] === 'boolean' ? f[x.k] : d[x.k]; });
        return out;
    }

    /** The story's name as the fields say (the number stands in when both are off, so a line is never empty). */
    function headOf(e, F) {
        F = F || ALL_FIELDS;
        var n = F.num || !F.title ? num(e) : '', t = F.title ? esc(titleOf(e)) : '';
        return n && t ? n + ' ' + t : (n || t);
    }

    var WHICH = [{ v: 'both', label: 'Open and resolved' }, { v: 'open', label: 'Open only' }, { v: 'resolved', label: 'Resolved only' }];

    /** The stories a run keeps: open / resolved, and the Who for / Team / Kind filters. */
    function keepStory(e, p) {
        if (!p) return true;
        if (p.which === 'open' && e.resolvedDate) return false;
        if (p.which === 'resolved' && !e.resolvedDate) return false;
        if (p.fWho && !(e.contacts || []).some(function (c) { return String(c.id) === String(p.fWho); })) return false;
        if (p.fTeam && String(e.teamId) !== String(p.fTeam)) return false;
        if (p.fKind && String(e.kindId) !== String(p.fKind)) return false;
        return true;
    }
    function filterLabel(p) {
        var bits = [];
        if (p.which === 'open') bits.push('open stories only');
        if (p.which === 'resolved') bits.push('resolved stories only');
        if (p.fWho) bits.push('for ' + (p.fWhoName || 'one person'));
        if (p.fTeam) bits.push('team ' + (p.fTeamName || ''));
        if (p.fKind) bits.push(p.fKindName || 'one kind of work');
        return bits.length ? ' | ' + bits.join(', ') : '';
    }

    // Ready-made date ranges. A saved report keeps the NAME of the range, so "Last week" is always last week.
    var PRESETS = [
        { v: '', label: 'The dates below' }, { v: 'today', label: 'Today' }, { v: 'yesterday', label: 'Yesterday' },
        { v: 'thisweek', label: 'This week' }, { v: 'lastweek', label: 'Last week' }, { v: 'last7', label: 'The last 7 days' },
        { v: 'thismonth', label: 'This month' }, { v: 'lastmonth', label: 'Last month' }, { v: 'last30', label: 'The last 30 days' },
        { v: 'thisyear', label: 'This year' }
    ];
    function presetSpan(v) {
        var t = today(), m;
        switch (v) {
            case 'today': return { from: t, to: t };
            case 'yesterday': return { from: addDays(t, -1), to: addDays(t, -1) };
            case 'thisweek': m = monday(t); return { from: m, to: addDays(m, 6) };
            case 'lastweek': m = addDays(monday(t), -7); return { from: m, to: addDays(m, 6) };
            case 'last7': return { from: addDays(t, -6), to: t };
            case 'thismonth': return { from: new Date(t.getFullYear(), t.getMonth(), 1), to: new Date(t.getFullYear(), t.getMonth() + 1, 0) };
            case 'lastmonth': return { from: new Date(t.getFullYear(), t.getMonth() - 1, 1), to: new Date(t.getFullYear(), t.getMonth(), 0) };
            case 'last30': return { from: addDays(t, -29), to: t };
            case 'thisyear': return { from: new Date(t.getFullYear(), 0, 1), to: new Date(t.getFullYear(), 11, 31) };
        }
        return null;
    }
    function presetLabel(v) { var x = PRESETS.filter(function (p) { return p.v === v; })[0]; return x ? x.label : ''; }

    var GROUPS = [{ v: '', label: 'Nothing' }, { v: 'who', label: 'Who for' }, { v: 'team', label: 'Team' }, { v: 'kind', label: 'Kind of work' }];

    /** Stories under a heading per person, team or kind of work (a story for two people is under both). */
    function grouped(list, by, render) {
        if (!by) return list.map(render).join('');
        var groups = {}, none = by === 'who' ? '(no one named)' : by === 'team' ? '(no team)' : '(no kind of work)';
        list.forEach(function (e) {
            var keys = by === 'who' ? ((e.contacts || []).length ? e.contacts.map(function (c) { return c.name; }) : [none])
                : [(by === 'team' ? e.teamName : e.kindName) || none];
            keys.forEach(function (k) { (groups[k] = groups[k] || []).push(e); });
        });
        return Object.keys(groups).sort(function (a, b) {
            if (a === none) return 1; if (b === none) return -1;
            return a.toLowerCase() < b.toLowerCase() ? -1 : (a.toLowerCase() > b.toLowerCase() ? 1 : 0);
        }).map(function (k) {
            var n = groups[k].length;
            return '<h2 ' + S.h2 + '>' + esc(k) + ' (' + n + (n === 1 ? ' story' : ' stories') + ')</h2>' + groups[k].map(render).join('');
        }).join('');
    }

    /** A summary at the top: how many stories (open and resolved), and how many by person, kind of work and team. */
    function summaryHtml(list, extra) {
        if (!list.length) return '';
        function count(keysOf) {
            var m = {};
            list.forEach(function (e) { keysOf(e).forEach(function (k) { if (k) m[k] = (m[k] || 0) + 1; }); });
            return Object.keys(m).sort(function (a, b) { return m[b] - m[a] || (a < b ? -1 : 1); })
                .map(function (k) { return esc(k) + ' ' + m[k]; }).join(', ');
        }
        var resolved = list.filter(function (e) { return !!e.resolvedDate; }).length;
        var rows = [['Stories', list.length + ' (' + (list.length - resolved) + ' open, ' + resolved + ' resolved)']];
        (extra || []).forEach(function (x) { rows.push(x); });
        var who = count(function (e) { return (e.contacts || []).map(function (c) { return c.name; }); });
        var kind = count(function (e) { return [e.kindName]; });
        var team = count(function (e) { return [e.teamName]; });
        if (who) rows.push(['By who for', who]);
        if (kind) rows.push(['By kind of work', kind]);
        if (team) rows.push(['By team', team]);
        return '<div ' + S.story + ' data-dw-summary="1"><div ' + S.head + '>Summary</div>' +
            '<table style="border-collapse:collapse;font-size:10pt">' + rows.map(function (r) {
                return '<tr><td style="padding:2px 10px 2px 0;color:#555;vertical-align:top;white-space:nowrap">' + esc(r[0]) +
                    '</td><td style="padding:2px 0">' + r[1] + '</td></tr>';
            }).join('') + '</table></div>';
    }

    function metaLine(e, F) {
        F = F || ALL_FIELDS;
        var bits = [];
        var d = parse(e.workDate);
        if (F.status) bits.push(e.resolvedDate ? 'Resolved ' + us(parse(e.resolvedDate)) + (e.resolution ? ': ' + e.resolution : '') : 'Open');
        if (F.started && d) bits.push('started ' + us(d));
        if (F.who && e.contacts && e.contacts.length) bits.push('for ' + e.contacts.map(function (c) { return c.name; }).join(', '));
        if (F.team && e.teamName) bits.push('team ' + e.teamName);
        if (F.kind && e.kindName) bits.push(e.kindName);
        if (F.jira && e.storyRef) bits.push('Jira ' + e.storyRef);
        if (F.follow && e.followUp) bits.push('needs a follow-up');
        if (F.items && e.itemCount) bits.push((e.itemCount - e.itemOpenCount) + ' of ' + e.itemCount + ' items done');
        return esc(bits.join(' | '));
    }

    /** One story's block. o.notes / o.items: what to show; o.onlyOpen: only open items; o.noteDay: show the note days.
     *  o.fields (Story 6961): what the heading and the details line show. */
    function storyBlock(e, o) {
        o = o || {};
        var links = (e.webLinks || []).map(function (l) { return esc(l.name || l.url); }).join(', ');
        var cl = o.items && o.items.length ? checklistHtml(o.items, o.onlyOpen) : '';
        var meta = o.meta === false ? '' : metaLine(e, o.fields);
        return '<div ' + S.story + '>' +
            '<div ' + S.head + '>' + (e.resolvedDate ? '<span style="color:#1E7B34">&#10003;</span> ' : '') + headOf(e, o.fields) + '</div>' +
            (meta ? '<div ' + S.meta + '>' + meta + '</div>' : '') +
            (o.what !== false && e.workDone ? '<div ' + S.note + '>' + md(e.workDone) + '</div>' : '') +
            (links ? '<div ' + S.meta + '>Links: ' + links + '</div>' : '') +
            (cl ? '<div ' + S.label + '>' + (o.onlyOpen ? 'Still to do' : 'Action Items') + '</div>' + cl : '') +   // Story 6981: was 'Checklist'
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

    /** Story 6961: a day or week report can run over a date range instead (p.useRange), and any range can be a
     *  ready-made one (p.preset: last week, this month ...). A saved report made for today runs for the day it is
     *  opened (p.dayRel = 'today'). */
    function spanOf(kind, p) {
        var d = (p.dayRel === 'today' ? null : parse(p.day)) || today();
        if (kind.span === 'day' && !p.useRange) return { from: iso(d), to: iso(d), label: dayName(d) };
        if (kind.span === 'week' && !p.useRange) { var m = monday(d); return { from: iso(m), to: iso(addDays(m, 6)), label: 'the week of ' + us(m) + ' to ' + us(addDays(m, 6)) }; }
        if (kind.span === 'range' || kind.span === 'day' || kind.span === 'week') {
            var pr = p.preset ? presetSpan(p.preset) : null;
            var f = pr ? pr.from : (parse(p.from) || addDays(today(), -6)), t = pr ? pr.to : (parse(p.to) || today());
            if (t < f) { var x = f; f = t; t = x; }
            return { from: iso(f), to: iso(t), label: (pr ? presetLabel(p.preset) + ', ' : '') + us(f) + ' to ' + us(t) };
        }
        return null;
    }

    /** A checking-off note: the "Done: <item>" note Echo writes when an item is checked off. */
    function isDoneNote(n) { return !!n.itemId && /^Done: /.test(n.text || ''); }

    // ---- Leonardo Story 7114: meetings in the reports ----------------------------------------------------------------
    // Tony: "All reports that show work done, work to do, etc. will include meetings the same way that a note or an
    // action item is considered work done. A meeting will be considered done on the day the meeting is due, unless I say
    // it was cancelled." A held meeting (not cancelled, its day come) is work done on its day; a meeting still to come is
    // work to do. A meeting has a team but no person and no kind of work, so a Who for or Kind filter leaves meetings out.

    function meetingFilter(p) {
        return function (m) { return !p || !p.fTeam || String(m.teamId) === String(p.fTeam); };
    }
    async function meetingsHeld(sp, p) {
        if (!window.DWMeetings || !sp || (p && (p.fWho || p.fKind))) return [];
        return (await window.DWMeetings.held(sp.from, sp.to)).filter(meetingFilter(p))
            .sort(function (a, b) { return (a.meetingDate + (a.startTime || '99:99')) < (b.meetingDate + (b.startTime || '99:99')) ? -1 : 1; });
    }
    /** The meetings still to come in a span (from today on); with no span, the coming week. */
    async function meetingsComing(sp, p) {
        if (!window.DWMeetings || (p && (p.fWho || p.fKind))) return [];
        var t = iso(today()), from = sp && sp.from > t ? sp.from : t, to = sp ? sp.to : iso(addDays(today(), 7));
        if (to < from) return [];
        return (await window.DWMeetings.upcoming(from, to)).filter(meetingFilter(p));
    }
    function meetingsBlock(list, title, showDay) {
        if (!list.length) return '';
        return '<div ' + S.story + ' data-dw-meetings="1"><div ' + S.head + '>' + esc(title) + ' (' + list.length + ')</div>' +
            list.map(function (m) { return window.DWMeetings.printLine(m, { showDay: showDay }); }).join('') + '</div>';
    }
    function mtWord(n) { return n + (n === 1 ? ' meeting' : ' meetings'); }

    /** Meetings between dates: every one, grouped, with its value; cancelled ones say why. */
    async function meetingsReport(kind, p) {
        var sp = spanOf({ span: 'range' }, p);
        var list = (await get('/api/daily-work/meetings?' + q({ from: sp.from, to: sp.to, notes: p.optWhat !== false ? 'true' : '', top: 5000 }), 'the meetings'))
            .filter(meetingFilter(p))
            .sort(function (a, b) { return (a.meetingDate + (a.startTime || '99:99')) < (b.meetingDate + (b.startTime || '99:99')) ? -1 : 1; });
        var by = p.groupBy === 'team' ? 'teamName' : (p.groupBy === 'none' ? null : 'typeName');
        var groups = {};
        list.forEach(function (m) { var k = by ? (m[by] || (by === 'teamName' ? 'No team' : 'No type')) : 'Meetings'; (groups[k] = groups[k] || []).push(m); });
        var body = Object.keys(groups).sort().map(function (k) {
            return (by ? '<h2 ' + S.h2 + '>' + esc(k) + ' (' + groups[k].length + ')</h2>' : '') +
                groups[k].map(function (m) { return window.DWMeetings.printLine(m, { showDay: true, notes: p.optWhat !== false }); }).join('');
        }).join('');
        var held = list.filter(function (m) { return m.state === 'held' || m.state === 'attended'; }), off = list.filter(function (m) { return m.state === 'cancelled' || m.state === 'declined'; });   // 7118: declined counts as nothing
        var rated = list.filter(function (m) { return m.rating; });
        var summary = p.optSummary ? '<table style="border-collapse:collapse;font-size:10pt;margin:0 0 10px">' +
            [['Meetings', String(list.length)], ['Held or attended', String(held.length)], ['Cancelled or declined', String(off.length)],
             ['Still to come', String(list.length - held.length - off.length)],
             ['Average value', rated.length ? (rated.reduce(function (s, m) { return s + m.rating; }, 0) / rated.length).toFixed(1) + ' of 5 (' + rated.length + ' rated)' : 'none rated']]
                .map(function (r) { return '<tr><td style="padding:1px 12px 1px 0;color:#555">' + r[0] + '</td><td style="padding:1px 0"><b>' + esc(r[1]) + '</b></td></tr>'; }).join('') + '</table>' : '';
        return page(kind.title, sp.label + filterLabel(p), summary + (body || '<p>No meetings.</p>'), null);
    }

    /** What meetings are worth: for each type, how many, how many held or cancelled, and the average stars. */
    async function meetingValueReport(kind, p) {
        var sp = spanOf({ span: 'range' }, p);
        var list = (await get('/api/daily-work/meetings?' + q({ from: sp.from, to: sp.to, top: 5000 }), 'the meetings')).filter(meetingFilter(p));
        var by = {};
        list.forEach(function (m) { var k = m.typeName || 'No type'; (by[k] = by[k] || []).push(m); });
        function row(k, l) {
            var rated = l.filter(function (m) { return m.rating; });
            var avg = rated.length ? rated.reduce(function (s, m) { return s + m.rating; }, 0) / rated.length : 0;
            return { k: k, n: l.length, held: l.filter(function (m) { return m.state === 'held' || m.state === 'attended'; }).length,
                     off: l.filter(function (m) { return m.state === 'cancelled' || m.state === 'declined'; }).length, rated: rated.length, avg: avg };
        }
        var rows = Object.keys(by).map(function (k) { return row(k, by[k]); }).sort(function (a, b) { return b.avg - a.avg || b.n - a.n; });
        var all = row('All meetings', list);
        var TD = 'style="padding:3px 8px;border-bottom:1px solid #ddd"', TH = 'style="text-align:left;padding:3px 8px;border-bottom:1px solid #999"';
        function tr(r, bold) {
            return '<tr' + (bold ? ' style="font-weight:700"' : '') + '><td ' + TD + '>' + esc(r.k) + '</td><td ' + TD + '>' + r.n + '</td><td ' + TD + '>' + r.held +
                '</td><td ' + TD + '>' + r.off + '</td><td ' + TD + '>' + (r.avg ? window.DWMeetings.starsText(Math.round(r.avg)) + ' ' + r.avg.toFixed(1) : '') +
                '</td><td ' + TD + '>' + r.rated + '</td></tr>';
        }
        var body = list.length ? '<table style="border-collapse:collapse;font-size:10pt;width:100%"><thead><tr>' +
            ['Type', 'Meetings', 'Held or attended', 'Cancelled or declined', 'Average value', 'Rated'].map(function (h) { return '<th ' + TH + '>' + h + '</th>'; }).join('') +
            '</tr></thead><tbody>' + rows.map(function (r) { return tr(r); }).join('') + tr(all, true) + '</tbody></table>' : '<p>No meetings.</p>';
        return page(kind.title, sp.label + filterLabel(p) + ' | highest value first', body, null);
    }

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
        var checkedApart = p.optChecked !== false, labelsOnly = !!p.optLabels, F = fieldsOf(p, kind);
        var list = (await stories({ activity: true, from: sp.from, to: sp.to })).filter(function (e) { return keepStory(e, p); });   // Story 6961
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
            // Story 7019 (Tony, 2026-12-08: the story form's box "is what needs to be done, not what was done", and a story
            // with no notes and no items checked off "should NOT be on the summary or the detailed reports"): the story's
            // description is not work, on its first day or any day. Only notes and check-offs count. A story started on a
            // day it was also worked still says so.
            var d = parse(e.workDate);
            if (d && days[iso(d)] && days[iso(d)][e.id]) days[iso(d)][e.id].started = true;
        });
        list = list.filter(function (e) { return (notes[e.id] || []).length; });   // Story 6954 / 7019: stories worked
        function pathOf(n) {
            var i = itemById[n.itemId], names = [];
            if (!i) return String(n.text || '').replace(/^Done: /, '');
            for (var guard = 0; i && guard < 20; guard++) { names.unshift(i.title); i = i.parentId ? itemById[i.parentId] : null; }
            return names.join(' > ');
        }
        var meetings = group(await meetingsHeld(sp, p), 'meetingDate');   // Leonardo Story 7114: a held meeting is work that day
        Object.keys(meetings).forEach(function (k) { days[k] = days[k] || {}; });
        var keys = Object.keys(days).sort();
        var body = keys.map(function (k) {
            var all = Object.keys(days[k]).map(function (id) { return { e: byId[id], x: days[k][id] }; });
            // a story whose only work that day was checking items off shows only in the Checked off section
            var ents = all.filter(function (it) { return it.x.started || it.x.notes.length || !it.x.done.length; });
            var ticked = all.filter(function (it) { return it.x.done.length; });
            var nTicks = ticked.reduce(function (s, it) { return s + it.x.done.length; }, 0);
            var dm = meetings[k] || [];   // Leonardo Story 7114
            return '<h2 ' + S.h2 + '>' + esc(dayName(parse(k))) + ' (' + [all.length ? all.length + (all.length === 1 ? ' story' : ' stories') : '',
                    dm.length ? mtWord(dm.length) : ''].filter(Boolean).join(', ') + ')</h2>' +
                meetingsBlock(dm, 'Meetings', false) +
                ents.map(function (it) {
                    return storyBlock(it.e, { what: it.x.started && p.optWhat !== false, meta: p.optMeta !== false, labelsOnly: labelsOnly, fields: F,
                        notes: it.x.notes.sort(function (a, b) { return a.id - b.id; }), noteDay: false,
                        notesLabel: it.x.started ? 'Started this day; notes' : 'What I did' });
                }).join('') +
                (ticked.length ? '<div ' + S.story + ' data-dw-checked="1"><div ' + S.head + '>Checked off (' + nTicks + (nTicks === 1 ? ' item' : ' items') + ')</div>' +
                    ticked.map(function (it) {
                        return '<div ' + S.label + '>' + headOf(it.e, F) + '</div>' +
                            it.x.done.sort(function (a, b) { return a.id - b.id; }).map(function (n) {
                                return '<div ' + S.note + '><span style="color:#1E7B34;font-weight:700">&#10003;</span> ' + esc(pathOf(n)) + '</div>';
                            }).join('');
                    }).join('') + '</div>' : '');
        }).join('');
        var summary = '';
        if (p.optSummary) {   // Story 6961
            var nNotes = 0, nTicks = 0;
            keys.forEach(function (k) { Object.keys(days[k]).forEach(function (id) { nNotes += days[k][id].notes.length; nTicks += days[k][id].done.length; }); });
            var nMeet = 0; Object.keys(meetings).forEach(function (k) { nMeet += meetings[k].length; });   // Leonardo Story 7114
            summary = summaryHtml(list, [['Days worked', String(keys.length)], ['Notes', String(nNotes)], ['Items checked off', String(nTicks)], ['Meetings held', String(nMeet)]]);
        }
        return page(kind.title, sp.label + filterLabel(p), summary + body, list.length);
    }

    /**
     * Story 6949 (Tony: "I need a daily work report that prints the stories worked on, but nothing else"):
     * the stories worked on in the span, one line each (number and title), no notes, items or details.
     */
    async function workedReport(kind, p) {
        var sp = spanOf(kind, p);
        var F = fieldsOf(p, kind);
        var list = (await stories({ activity: true, from: sp.from, to: sp.to })).slice()
            .filter(function (e) { return keepStory(e, p); })   // Story 6961
            .sort(function (a, b) { return a.id - b.id; });
        list = await workedOnly(list, sp);   // Story 6954
        // Story 6961: the one line is the story's name; any other field ticked follows it, quieter.
        var body = grouped(list, p.groupBy, function (e) {
            var meta = metaLine(e, F);
            return '<div style="font-size:10.5pt;margin:0 0 4px 0">' + (e.resolvedDate && F.status ? '<span style="color:#1E7B34">&#10003;</span> ' : '') +
                headOf(e, F) + (meta ? ' <span style="color:#555;font-size:9.5pt">| ' + meta + '</span>' : '') + '</div>';
        });
        var held = await meetingsHeld(sp, p);   // Leonardo Story 7114
        return page(kind.title, sp.label + filterLabel(p), (p.optSummary ? summaryHtml(list, [['Meetings held', String(held.length)]]) : '') + body +
            meetingsBlock(held, 'Meetings', kind.span !== 'day'), list.length);
    }

    /**
     * Story 6954: the stories actually worked in the span -- a note written or an item checked off then (a check-off
     * writes its own "Done:" note). A story only started or opened in the span is not work by itself.
     */
    async function workedOnly(list, sp) {
        var has = group(await notesOf(list.map(function (e) { return e.id; }), sp.from, sp.to), 'entryId');
        return list.filter(function (e) { return (has[e.id] || []).length; });   // Story 7019: notes and check-offs only
    }

    /**
     * Story 7022 (Tony: "I need a summarized daily stand up report that reads like this: W-8 ND 7 day discharge rule
     * Review / W-18 DB Restore Skill Stopped Working Today / Bill Item - Create Confluence Documentation ... / Meg has an
     * ND Issue. See notes. ..."): one line per story worked that day (a note written on it), number and title, then one
     * line per action item checked off that day, its title only (a sub-item with its parent: Parent > Sub-item). Nothing
     * else: no status, no counts, no notes, no ticks. A story whose only work was checking items off shows as its items.
     * Copy puts just those lines on the clipboard (copyOf), ready for Teams or an email.
     */
    async function standupReport(kind, p) {
        var sp = spanOf(kind, p);
        var list = (await stories({ activity: true, from: sp.from, to: sp.to })).filter(function (e) { return keepStory(e, p); });
        var notes = await notesOf(list.map(function (e) { return e.id; }), sp.from, sp.to);
        var worked = {}, done = [];
        notes.forEach(function (n) { if (isDoneNote(n)) done.push(n); else worked[n.entryId] = true; });
        var stories7022 = list.filter(function (e) { return worked[e.id]; }).sort(function (a, b) { return a.id - b.id; });
        var itemById = {};
        var withDone = {}; done.forEach(function (n) { withDone[n.entryId] = true; });
        (await itemsOf(Object.keys(withDone).map(Number))).forEach(function (i) { itemById[i.id] = i; });
        function pathOf(n) {
            var i = itemById[n.itemId], names = [];
            if (!i) return String(n.text || '').replace(/^Done: /, '');
            for (var guard = 0; i && guard < 20; guard++) { names.unshift(i.title); i = i.parentId ? itemById[i.parentId] : null; }
            return names.join(' > ');
        }
        // A parent closes by itself when its last sub-item is checked off. Its line would only repeat the sub-item's
        // "Parent > Sub-item", so a parent with a sub-item listed here is left out.
        var shownAbove = {};
        done.forEach(function (n) {
            var i = itemById[n.itemId];
            for (var g = 0; i && i.parentId && g < 20; g++) { shownAbove[i.parentId] = true; i = itemById[i.parentId]; }
        });
        done = done.filter(function (n) { return !shownAbove[n.itemId]; });
        var line = 'style="margin:0 0 10px 0;font-size:11pt"';
        var lines = stories7022.map(function (e) { return '<p ' + line + ' data-dw-standup-story="' + e.id + '">' + esc(num(e) + ' ' + titleOf(e)) + '</p>'; })
            .concat(done.sort(function (a, b) { return a.id - b.id; }).map(function (n) {
                return '<p ' + line + ' data-dw-standup-item="' + n.itemId + '">' + esc(pathOf(n)) + '</p>';
            }));
        (await meetingsHeld(sp, p)).forEach(function (m) {   // Leonardo Story 7114: a meeting held is a line too
            lines.push('<p ' + line + ' data-dw-standup-meeting="' + m.id + '">Meeting: ' + esc(m.title) + '</p>');
        });
        var body = lines.length ? '<div data-dw-lines="1">' + lines.join('') + '</div>' : '<p>Nothing worked on ' + esc(sp.label) + '.</p>';
        return page(kind.title, sp.label + filterLabel(p), body, null);
    }

    /** Story 7022: Copy of a stand-up is just its lines; any other report is copied whole. */
    function copyOf(html) {
        var d = document.createElement('div');
        d.innerHTML = html;
        var lines = d.querySelector('[data-dw-lines]');
        return lines ? lines.outerHTML : html;
    }

    /** What is still open from a span: the open stories worked in it, with what is left to do. */
    async function openReport(kind, p) {
        var sp = spanOf(kind, p);
        var F = fieldsOf(p, kind);
        var list = (await stories({ activity: true, from: sp.from, to: sp.to, status: 'open' })).filter(function (e) { return keepStory(e, p); });
        var notes = group(await notesOf(list.map(function (e) { return e.id; }), sp.from, sp.to), 'entryId');
        list = list.filter(function (e) { return (notes[e.id] || []).length; });   // Story 6954 / 7019: worked only
        var ids = list.map(function (e) { return e.id; });
        var items = group(await itemsOf(ids), 'entryId');
        var body = grouped(list, p.groupBy, function (e) {
            return storyBlock(e, { items: items[e.id] || [], onlyOpen: true, notes: notes[e.id] || [], notesLabel: 'Notes from ' + sp.label, fields: F });
        });
        var coming = await meetingsComing(sp, p);   // Leonardo Story 7114: a meeting still to come is work to do
        return page(kind.title, sp.label + ' | open stories worked on then, with what is left' + filterLabel(p),
            (p.optSummary ? summaryHtml(list) : '') + meetingsBlock(coming, 'Meetings still to come', true) + body, list.length);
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
        var span = null;
        if (p.status === 'all' && (p.preset || p.from || p.to)) {   // Story 6961: a ready-made range works here too
            span = spanOf({ span: 'range' }, p);
            params.activity = true; params.from = span.from; params.to = span.to;
        }
        var F = fieldsOf(p, kind);
        var list = await stories(params);
        // Story 7019 (Tony: "the detail, the one that shows all the notes, still shows a story on opened, the W-16"):
        // with dates, "worked on" means what it means on every other report: a note written or an item checked off in
        // those dates. The search also matches the day a story was started, which is not work, so drop those here.
        if (span) list = await workedOnly(list, span);
        var ids = list.map(function (e) { return e.id; });
        var items = group(await itemsOf(ids), 'entryId');
        var notes = group(await notesOf(ids, null, null), 'entryId');
        var body = list.map(function (e) { return storyBlock(e, { items: items[e.id] || [], notes: notes[e.id] || [], fields: F }); }).join('');
        return page(kind.title + ': ' + label, params.status === 'open' ? 'Open stories' : 'Every story' +
            (span ? ' worked on ' + span.label : ''), (p.optSummary ? summaryHtml(list) : '') + body, list.length);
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
            sub = 'Action Items | ' + items.length   /* Story 6981 */ + (items.length === 1 ? ' item' : ' items') + ', ' + done + ' closed';
            body = items.length ? checklistHtml(items, false, true) : '<p>No action items.</p>';   // Story 6981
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

    async function todoReport(kind, p) {
        p = p || {};
        var F = fieldsOf(p, kind);
        var list = (await stories({ status: 'open', sort: 'todo' })).filter(function (e) { return keepStory(e, p); });   // Story 6961
        var ids = list.map(function (e) { return e.id; });
        var items = group(await itemsOf(ids), 'entryId');
        var body = list.map(function (e, i) {
            return '<div style="display:flex;gap:8px"><div style="font-weight:700;min-width:22px">' + (i + 1) + '.</div><div style="flex:1">' +
                storyBlock(e, { items: items[e.id] || [], onlyOpen: true, what: false, fields: F }) + '</div></div>';
        }).join('');
        var coming = await meetingsComing(null, p);   // Leonardo Story 7114: the coming week's meetings
        return page(kind.title, 'Open stories in To Do order, with what is left on each' + filterLabel(p),
            (p.optSummary ? summaryHtml(list) : '') + meetingsBlock(coming, 'Meetings coming up', true) + body, list.length);
    }

    /**
     * Story 7028 (Tony: "a to do list report that is similar to the recent story ... that is only print story header or
     * list items. I need a list of to do items without all of the other noise, a To Do Summary."): the To Do tab as
     * bare lines, like the stand-up (Story 7022). Each open story in To Do order is one line, number and title, with its
     * open action items under it, title only (a sub-item one step further in). Nothing else: no numbering, status,
     * marks, due days, people or counts. A story with no open items is still its one line. Copy gives just the lines.
     */
    async function todoSummaryReport(kind, p) {
        p = p || {};
        var list = (await stories({ status: 'open', sort: 'todo' })).filter(function (e) { return keepStory(e, p); });
        var items = group(await itemsOf(list.map(function (e) { return e.id; })), 'entryId');
        function closed(i) { return i.status === 'done' || i.status === 'skipped'; }
        var lines = [];
        list.forEach(function (e) {
            lines.push('<p style="margin:12px 0 3px 0;font-size:11pt;font-weight:700" data-dw-todo-story="' + e.id + '">' +
                esc(num(e) + ' ' + titleOf(e)) + '</p>');
            var byParent = {};
            (items[e.id] || []).forEach(function (i) { var k = i.parentId || 0; (byParent[k] = byParent[k] || []).push(i); });
            (function level(parent, depth) {
                (byParent[parent] || []).slice().sort(function (a, b) { return a.sortOrder - b.sortOrder || a.id - b.id; })
                    .forEach(function (i) {
                        if (closed(i)) return;   // a closed item's open sub-items cannot exist: a parent reopens with them
                        lines.push('<p style="margin:0 0 3px ' + (depth * 22) + 'px;font-size:10.5pt" data-dw-todo-item="' + i.id + '">' + esc(i.title) + '</p>');
                        if (depth < 20) level(i.id, depth + 1);
                    });
            })(0, 1);
        });
        var coming = await meetingsComing(null, p);   // Leonardo Story 7114
        if (coming.length) {
            lines.push('<p style="margin:12px 0 3px 0;font-size:11pt;font-weight:700">Meetings coming up</p>');
            coming.forEach(function (m) {
                var d = parse(m.meetingDate);
                lines.push('<p style="margin:0 0 3px 22px;font-size:10.5pt" data-dw-todo-meeting="' + m.id + '">' + esc(us(d) + ' ' + m.title) + '</p>');
            });
        }
        var body = lines.length ? '<div data-dw-lines="1">' + lines.join('') + '</div>' : '<p>Nothing open on the To Do list.</p>';
        return page(kind.title, 'Open stories in To Do order, with the action items still open' + filterLabel(p), body, null);
    }

    async function resolvedReport(kind, p) {
        var sp = spanOf({ span: 'range' }, p);
        var F = fieldsOf(p, kind);
        var list = (await stories({ status: 'resolved' })).filter(function (e) {
            var r = parse(e.resolvedDate); return r && iso(r) >= sp.from && iso(r) <= sp.to && keepStory(e, p);
        });
        list.sort(function (a, b) { return parse(a.resolvedDate) - parse(b.resolvedDate); });
        var items = group(await itemsOf(list.map(function (e) { return e.id; })), 'entryId');
        return page(kind.title, 'Resolved ' + sp.label + filterLabel(p), (p.optSummary ? summaryHtml(list) : '') +
            grouped(list, p.groupBy, function (e) { return storyBlock(e, { items: items[e.id] || [], fields: F }); }), list.length);
    }

    async function followReport(kind, p) {
        p = p || {};
        var F = fieldsOf(p, kind);
        var list = (await stories({ followUp: true, status: 'open' })).filter(function (e) { return keepStory(e, p); });   // Story 6961
        var items = group(await itemsOf(list.map(function (e) { return e.id; })), 'entryId');
        return page(kind.title, 'Open stories flagged for a follow-up' + filterLabel(p), (p.optSummary ? summaryHtml(list) : '') +
            grouped(list, p.groupBy, function (e) { return storyBlock(e, { items: items[e.id] || [], onlyOpen: true, fields: F }); }), list.length);
    }

    async function dueReport(kind, p) {
        p = p || {};
        var F = fieldsOf(p, kind);
        var list = (await stories({ status: 'open' })).filter(function (e) { return keepStory(e, p); });   // Story 6961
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
                '<td style="padding:3px 6px;border-bottom:1px solid #ddd">' + (e ? headOf(e, F) : '') + '</td></tr>';
        }).join('');
        return page(kind.title, 'Open action items with a due day, soonest first' + filterLabel(p),   // Story 6981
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

    // Story 6961: each report says which choices it takes -- oneLine (the one-line reports: their fields start as
    // number and title), which (open / resolved), filters (Who for / Team / Kind), group (group by), summary.
    var KINDS = [
        { key: 'day-done',   title: 'A day: what I did',          span: 'day',   run: didReport,     which: true, filters: true, summary: true, help: 'Every story worked on that day, with that day\'s notes and ticks.' },
        // Story 6949: just the stories worked on, one line each
        { key: 'day-worked', title: 'A day: stories worked on',    span: 'day',   run: workedReport,  oneLine: true, which: true, filters: true, group: true, summary: true, help: 'Only the stories worked on that day, one line each: number and title, nothing else.' },
        // Story 7022: the stand-up, one line per story worked and per item checked off
        { key: 'day-standup', title: 'A day: stand-up',            span: 'day',   run: standupReport, noFields: true, which: true, filters: true, help: 'For a daily stand-up: one line per story worked that day, then one line per item checked off. Copy gives just the lines.' },
        { key: 'day-open',   title: 'A day: what is not done',     span: 'day',   run: openReport,    filters: true, group: true, summary: true, help: 'The open stories worked on that day, with the action items still open.' },   // Story 6981
        { key: 'week-done',  title: 'A week: what I did',          span: 'week',  run: didReport,     which: true, filters: true, summary: true, help: 'Day by day, Monday to Sunday of the week the date falls in.' },
        { key: 'week-worked', title: 'A week: stories worked on',  span: 'week',  run: workedReport,  oneLine: true, which: true, filters: true, group: true, summary: true, help: 'Only the stories worked on that week, one line each: number and title, nothing else.' },
        { key: 'week-open',  title: 'A week: what is not done',    span: 'week',  run: openReport,    filters: true, group: true, summary: true, help: 'The open stories worked on that week, with what is left on each.' },
        { key: 'range-done', title: 'Any dates: what I did',       span: 'range', run: didReport,     which: true, filters: true, summary: true, help: 'Day by day across the dates you pick.' },
        { key: 'range-worked', title: 'Any dates: stories worked on', span: 'range', run: workedReport, oneLine: true, which: true, filters: true, group: true, summary: true, help: 'Only the stories worked on between the dates, one line each: number and title, nothing else.' },
        { key: 'range-standup', title: 'Any dates: stand-up',      span: 'range', run: standupReport, noFields: true, which: true, filters: true, help: 'The stand-up over the dates you pick: the stories worked, then the items checked off.' },   // Story 7022
        { key: 'range-open', title: 'Any dates: what is not done', span: 'range', run: openReport,    filters: true, group: true, summary: true, help: 'The open stories worked on between the dates, with what is left.' },
        { key: 'todo',       title: 'My To Do list',                              run: todoReport,    filters: true, summary: true, help: 'The To Do tab on paper: open stories in your order, open items under each.' },
        { key: 'todo-summary', title: 'To Do Summary',                           run: todoSummaryReport, noFields: true, filters: true, help: 'Just the to do lines: each open story (number and title) in your To Do order, with its open action items under it. No status, marks or counts. Copy gives just the lines.' },   // Story 7028
        { key: 'person',     title: 'By person',                   who: 'person', run: whoReport,     summary: true, help: 'Every story for one person: open ones, or all of them (optionally within dates).' },
        { key: 'team',       title: 'By team',                     who: 'team',   run: whoReport,     summary: true, help: 'Every story for one team.' },
        { key: 'story',      title: 'One story',                   story: true,   run: storyReport,   noFields: true, help: 'Everything on one story: details, action items and every note.' },   // Story 6981
        // Leonardo Story 7114: meetings
        { key: 'meetings',   title: 'Meetings between dates',      span: 'range', run: meetingsReport, noFields: true, filters: true, group: true, summary: true, help: 'Every meeting between the dates, grouped by type or team, with its value and notes. Cancelled ones say why.' },
        { key: 'meeting-value', title: 'What meetings are worth',  span: 'range', run: meetingValueReport, noFields: true, filters: true, help: 'For each type of meeting between the dates: how many, how many held or cancelled, and the average stars, highest value first.' },
        { key: 'due',        title: 'Items with a due day',                       run: dueReport,     filters: true, help: 'Open action items with a due day, soonest (and late) first.' },   // Story 6981
        { key: 'resolved',   title: 'Resolved between dates',      span: 'range', run: resolvedReport, filters: true, group: true, summary: true, help: 'What got finished: the stories resolved between the dates.' },
        { key: 'followups',  title: 'Follow-ups',                                 run: followReport,  filters: true, group: true, summary: true, help: 'Open stories flagged for a follow-up.' },
        // Story 6949: Time spent is hidden for now, with the minutes fields (Tony, 2026-12-04).
        { key: 'time', hidden: true, title: 'Time spent',                  span: 'range', run: timeReport,    noFields: true, help: 'Minutes spent on stories started between the dates, by day, with a total.' }
    ];

    // ---- the tab ------------------------------------------------------------------------------

    var mHost = null, mLookups = null, mStories = null, mLastHtml = '', mLastTitle = '';
    var mUseRange = false;        // Story 6961: a day or week report run over dates instead
    var mLoaded = null;           // Story 6961: the saved report the tab was opened with (Save changes goes to it)
    var VS_MORE = 'echo.dw.reports.more';   // the "More choices" fold, remembered

    function kindOf(key) { return KINDS.filter(function (k) { return k.key === key; })[0] || KINDS[0]; }

    function remembered() { try { return JSON.parse(vsGet(VS_KEY) || '{}') || {}; } catch (e) { return {}; } }

    function selText(id) { var s = mHost.querySelector('#' + id); return s && s.value && s.selectedOptions[0] ? s.selectedOptions[0].textContent : ''; }

    function readChoices() {
        function v(id) { var el = mHost.querySelector('#' + id); return el ? el.value : ''; }
        var c = { kind: v('dwRpKind'), day: v('dwRpDay'), from: v('dwRpFrom'), to: v('dwRpTo'), status: v('dwRpStatus'),
                  contactId: v('dwRpPerson'), teamId: v('dwRpTeam'), storyId: v('dwRpStory') };
        c.contactName = selText('dwRpPerson');
        c.teamName = selText('dwRpTeam');
        function on(id) { var el = mHost.querySelector('#' + id); return !el || el.checked; }   // Story 6949
        c.optChecked = on('dwRpOptChecked'); var lb = mHost.querySelector('#dwRpOptLabels'); c.optLabels = !!(lb && lb.checked);
        c.optWhat = on('dwRpOptWhat');
        // Story 6961
        c.useRange = mUseRange;
        c.preset = v('dwRpPreset');
        c.which = v('dwRpWhich') || 'both';
        c.fWho = v('dwRpFWho'); c.fWhoName = selText('dwRpFWho');
        c.fTeam = v('dwRpFTeam'); c.fTeamName = selText('dwRpFTeam');
        c.fKind = v('dwRpFKind'); c.fKindName = selText('dwRpFKind');
        c.groupBy = v('dwRpGroup');
        var sm = mHost.querySelector('#dwRpSummary'); c.optSummary = !!(sm && sm.checked);
        c.fields = {};
        FIELDS.forEach(function (x) { var el = mHost.querySelector('[data-field="' + x.k + '"]'); if (el) c.fields[x.k] = el.checked; });
        if (c.day === iso(today())) c.dayRel = 'today';
        return c;
    }

    /** Put a set of choices on the form (a saved report opened, or the remembered last one). */
    function applyChoices(c) {
        c = c || {};
        function set(id, val) { var el = mHost.querySelector('#' + id); if (el && val != null && val !== '') el.value = val; }
        var kind = mHost.querySelector('#dwRpKind');
        kind.value = c.kind && kindOf(c.kind).key === c.kind ? c.kind : kind.value;
        if (c.dayRel === 'today' || !c.day) mHost.querySelector('#dwRpDay').value = iso(today()); else set('dwRpDay', c.day);
        set('dwRpFrom', c.from); set('dwRpTo', c.to);
        mHost.querySelector('#dwRpPreset').value = c.preset || '';
        set('dwRpStatus', c.status);
        set('dwRpPerson', c.contactId); set('dwRpTeam', c.teamId); set('dwRpStory', c.storyId);
        mHost.querySelector('#dwRpWhich').value = c.which || 'both';
        mHost.querySelector('#dwRpFWho').value = c.fWho || '';
        mHost.querySelector('#dwRpFTeam').value = c.fTeam || '';
        mHost.querySelector('#dwRpFKind').value = c.fKind || '';
        mHost.querySelector('#dwRpGroup').value = c.groupBy || '';
        mHost.querySelector('#dwRpSummary').checked = !!c.optSummary;
        [['optChecked', 'dwRpOptChecked'], ['optLabels', 'dwRpOptLabels'], ['optWhat', 'dwRpOptWhat']].forEach(function (o) {
            if (typeof c[o[0]] === 'boolean') mHost.querySelector('#' + o[1]).checked = c[o[0]];
        });
        mUseRange = !!c.useRange;
        paintFields(c.fields);
        refreshSelects();
    }

    function refreshSelects() {
        if (window.PicassoSelect) Array.prototype.forEach.call(mHost.querySelectorAll('select'), function (s) { window.PicassoSelect.refresh(s); });
    }

    /** Show the choices the picked report takes. fields: the ticks to show (else the remembered or default ones). */
    function paintFields(fields) {
        var k = kindOf(mHost.querySelector('#dwRpKind').value);
        function show(id, on) { mHost.querySelector('[data-rp="' + id + '"]').hidden = !on; }
        var dayKind = k.span === 'day' || k.span === 'week';
        show('day', dayKind && !mUseRange);
        mHost.querySelector('[data-rp="day"] label').textContent = k.span === 'week' ? 'A day in the week' : 'The day';
        show('range', k.span === 'range' || !!k.who || (dayKind && mUseRange));
        mHost.querySelector('#dwRpToRange').textContent = k.span === 'week' ? 'Use dates instead of a week' : 'Use dates instead of a day';
        mHost.querySelector('#dwRpToDay').hidden = !dayKind;
        mHost.querySelector('#dwRpToDay').textContent = k.span === 'week' ? 'Use one week' : 'Use one day';
        mHost.querySelector('[data-rp="dates"]').hidden = !!mHost.querySelector('#dwRpPreset').value;
        show('person', k.who === 'person');
        show('team', k.who === 'team');
        show('status', !!k.who);
        show('story', !!k.story);
        show('opts', k.run === didReport);   // Story 6949
        show('which', !!k.which);
        show('fields', !k.noFields);
        show('more', !!(k.filters || k.group || k.summary));
        show('filters', !!k.filters);
        show('group', !!k.group);
        show('summary', !!k.summary);
        // the fields: the ticks given, else the ones remembered for this report, else how it always looked
        var f = fields || (remembered().fieldsByKind || {})[k.key] || null;
        var F = fieldsOf({ fields: f || {} }, k);
        FIELDS.forEach(function (x) { var el = mHost.querySelector('[data-field="' + x.k + '"]'); if (el) el.checked = F[x.k]; });
        mHost.querySelector('#dwRpHelp').textContent = k.help;
        paintLoaded();
    }

    function paintLoaded() {
        var b = mHost.querySelector('#dwRpSaveChanges');
        b.hidden = !mLoaded;
        if (mLoaded) b.textContent = 'Save changes to ' + mLoaded.name;
    }

    function options(list, label) {
        return '<option value="">' + esc(label) + '</option>' + list.map(function (x) { return '<option value="' + x.id + '">' + esc(x.name) + '</option>'; }).join('');
    }

    async function mount(host) {
        mHost = host;
        if (host.getAttribute('data-mounted')) return;
        host.setAttribute('data-mounted', '1');
        var last = remembered();
        var moreOpen = vsGet(VS_MORE) === '1';
        host.innerHTML =
            '<div class="dw-rp" data-testid="dw-reports">' +
              '<div class="dw-rp-form">' +
                '<div class="dw-fld"><label for="dwRpKind">Report</label><select id="dwRpKind" data-testid="dw-report-kind">' +
                    KINDS.filter(function (k) { return !k.hidden; }).map(function (k) { return '<option value="' + k.key + '">' + esc(k.title) + '</option>'; }).join('') + '</select></div>' +
                '<div class="dw-fld" data-rp="day"><label for="dwRpDay">The day</label><input type="date" id="dwRpDay" data-testid="dw-report-day">' +
                    // Story 6961 (Tony: "an unobtrusive option to run the report for a date range")
                    '<button type="button" class="dw-rp-link" id="dwRpToRange" data-testid="dw-report-use-range">Use dates instead</button></div>' +
                '<div class="dw-fld dw-rp-range" data-rp="range"><label for="dwRpPreset">Dates</label>' +
                    '<select id="dwRpPreset" data-testid="dw-report-preset">' + PRESETS.map(function (x) { return '<option value="' + x.v + '">' + esc(x.label) + '</option>'; }).join('') + '</select>' +
                    '<div class="dw-rp-two" data-rp="dates">' +
                    '<input type="date" id="dwRpFrom" data-testid="dw-report-from" aria-label="From"><span>to</span>' +
                    '<input type="date" id="dwRpTo" data-testid="dw-report-to" aria-label="To"></div>' +
                    '<button type="button" class="dw-rp-link" id="dwRpToDay" data-testid="dw-report-use-day">Use one day</button></div>' +
                '<div class="dw-fld" data-rp="person"><label for="dwRpPerson">Person</label><select id="dwRpPerson" data-testid="dw-report-person" data-ps-placeholder="Pick a person"></select></div>' +
                '<div class="dw-fld" data-rp="team"><label for="dwRpTeam">Team</label><select id="dwRpTeam" data-testid="dw-report-team" data-ps-placeholder="Pick a team"></select></div>' +
                '<div class="dw-fld" data-rp="status"><label for="dwRpStatus">Stories</label><select id="dwRpStatus" data-testid="dw-report-status">' +
                    '<option value="open">Open ones</option><option value="all">All of them</option></select></div>' +
                '<div class="dw-fld" data-rp="story"><label for="dwRpStory">Story</label><select id="dwRpStory" data-testid="dw-report-story" data-ps-placeholder="Pick a story, or type to find one"></select></div>' +
                // Story 6961: open, resolved or both (both by default: "I would typically not care if it is resolved")
                '<div class="dw-fld" data-rp="which"><label for="dwRpWhich">Which stories</label><select id="dwRpWhich" data-testid="dw-report-which">' +
                    WHICH.map(function (x) { return '<option value="' + x.v + '">' + esc(x.label) + '</option>'; }).join('') + '</select></div>' +
                // Story 6961: what each story shows
                '<div class="dw-fld dw-rp-opts dw-rp-fields" data-rp="fields"><label>Each story shows</label><div class="dw-rp-chips">' +
                    FIELDS.map(function (x) {
                        return '<label class="dw-rp-opt"><input type="checkbox" data-field="' + x.k + '" data-testid="dw-report-field-' + x.k + '"> ' + esc(x.label) + '</label>';
                    }).join('') +
                    '<button type="button" class="dw-rp-link" id="dwRpFieldsReset" data-testid="dw-report-fields-reset">As it always looked</button></div></div>' +
                // Story 6949: options for the What I did reports
                '<div class="dw-fld dw-rp-opts" data-rp="opts"><label>Show</label>' +
                    '<label class="dw-rp-opt"><input type="checkbox" id="dwRpOptChecked" data-testid="dw-report-opt-checked" checked> Checked-off items, in their own section</label>' +
                    '<label class="dw-rp-opt"><input type="checkbox" id="dwRpOptLabels" data-testid="dw-report-opt-labels"> Note labels only</label>' +
                    '<label class="dw-rp-opt"><input type="checkbox" id="dwRpOptWhat" data-testid="dw-report-opt-what" checked> The story description, on the day it started</label>' +
                '</div>' +
                // Story 6961: the other choices, folded so the form stays short
                '<div class="dw-rp-more" data-rp="more">' +
                    '<button type="button" class="dw-rp-link dw-rp-morebtn" id="dwRpMoreBtn" aria-expanded="' + moreOpen + '" data-testid="dw-report-more">' +
                        (moreOpen ? '&#9662;' : '&#9656;') + ' More choices</button>' +
                    '<div class="dw-rp-morebody" id="dwRpMoreBody"' + (moreOpen ? '' : ' hidden') + '>' +
                        '<div data-rp="filters" class="dw-rp-filters">' +
                            '<div class="dw-fld"><label for="dwRpFWho">Only for</label><select id="dwRpFWho" data-testid="dw-report-f-who" data-ps-placeholder="Anyone"></select></div>' +
                            '<div class="dw-fld"><label for="dwRpFTeam">Only team</label><select id="dwRpFTeam" data-testid="dw-report-f-team" data-ps-placeholder="Any team"></select></div>' +
                            '<div class="dw-fld"><label for="dwRpFKind">Only kind of work</label><select id="dwRpFKind" data-testid="dw-report-f-kind" data-ps-placeholder="Any kind"></select></div>' +
                        '</div>' +
                        '<div class="dw-fld" data-rp="group"><label for="dwRpGroup">Group by</label><select id="dwRpGroup" data-testid="dw-report-group">' +
                            GROUPS.map(function (x) { return '<option value="' + x.v + '">' + esc(x.label) + '</option>'; }).join('') + '</select></div>' +
                        '<label class="dw-rp-opt" data-rp="summary"><input type="checkbox" id="dwRpSummary" data-testid="dw-report-summary"> A summary at the top (how many stories, by person, kind of work and team)</label>' +
                    '</div>' +
                '</div>' +
                '<div class="dw-rp-help" id="dwRpHelp"></div>' +
                '<div class="dw-rp-btns">' +
                    '<button type="button" class="dw-btn" id="dwRpShow" data-testid="dw-report-show">Show it here</button>' +
                    '<button type="button" class="dw-btn primary" id="dwRpPrint" data-testid="dw-report-print">Print</button>' +
                    // Story 6961 (Tony: "make sure any report I can print, I can also print the clipboard")
                    '<button type="button" class="dw-btn" id="dwRpCopy" data-testid="dw-report-copy" title="Put the report on the clipboard, ready to paste into an email or Teams">Copy</button>' +
                    '<button type="button" class="dw-btn" id="dwRpSaveNew" data-testid="dw-report-save-new" title="Keep these choices under a name, on the Saved Reports tab">Save New Report</button>' +
                    '<button type="button" class="dw-btn" id="dwRpSaveChanges" data-testid="dw-report-save-changes" hidden></button>' +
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
        // Story 6949: the remembered report options; Story 6961: and the new ones
        [['optChecked', 'dwRpOptChecked'], ['optLabels', 'dwRpOptLabels'], ['optWhat', 'dwRpOptWhat']].forEach(function (o) {
            var el = host.querySelector('#' + o[1]);
            if (typeof last[o[0]] === 'boolean') el.checked = last[o[0]];
        });
        host.querySelector('#dwRpPreset').value = last.preset || '';
        host.querySelector('#dwRpWhich').value = last.which || 'both';
        host.querySelector('#dwRpGroup').value = last.groupBy || '';
        host.querySelector('#dwRpSummary').checked = !!last.optSummary;
        mUseRange = !!last.useRange;
        host.querySelector('.dw-rp-form').addEventListener('change', function (e) {
            if (e.target.id === 'dwRpKind') { paintFields(); }
            else if (e.target.id === 'dwRpPreset') { paintFields(readChoices().fields); }
            remember();
        });
        host.querySelector('#dwRpToRange').addEventListener('click', function () { mUseRange = true; paintFields(readChoices().fields); remember(); refreshSelects(); });
        host.querySelector('#dwRpToDay').addEventListener('click', function () { mUseRange = false; paintFields(readChoices().fields); remember(); });
        host.querySelector('#dwRpFieldsReset').addEventListener('click', function () {
            var d = fieldDefaults(kindOf(kind.value));
            FIELDS.forEach(function (x) { var el = host.querySelector('[data-field="' + x.k + '"]'); if (el) el.checked = d[x.k]; });
            remember();
        });
        host.querySelector('#dwRpMoreBtn').addEventListener('click', function () {
            var body = host.querySelector('#dwRpMoreBody'), open = body.hidden;
            body.hidden = !open;
            this.setAttribute('aria-expanded', open ? 'true' : 'false');
            this.innerHTML = (open ? '&#9662;' : '&#9656;') + ' More choices';
            vsSet(VS_MORE, open ? '1' : '0');
            if (open) refreshSelects();
        });
        host.querySelector('#dwRpShow').addEventListener('click', function () { run('show'); });
        host.querySelector('#dwRpPrint').addEventListener('click', function () { run('print'); });
        host.querySelector('#dwRpCopy').addEventListener('click', function () { run('copy'); });
        host.querySelector('#dwRpSaveNew').addEventListener('click', function () { saveSheet(null); });
        host.querySelector('#dwRpSaveChanges').addEventListener('click', function () { if (mLoaded) saveSheet(mLoaded); });
        paintFields();
        try {
            mLookups = await get('/api/daily-work/lookups', 'the people and teams');
            host.querySelector('#dwRpPerson').innerHTML = options(mLookups.contacts || [], '');
            host.querySelector('#dwRpTeam').innerHTML = options(mLookups.teams || [], '');
            host.querySelector('#dwRpFWho').innerHTML = options(mLookups.contacts || [], 'Anyone');
            host.querySelector('#dwRpFTeam').innerHTML = options(mLookups.teams || [], 'Any team');
            host.querySelector('#dwRpFKind').innerHTML = options(mLookups.kinds || [], 'Any kind');
            mStories = await stories({ status: 'all' });
            host.querySelector('#dwRpStory').innerHTML = options(mStories.map(function (e) { return { id: e.id, name: num(e) + ' ' + titleOf(e) + (e.resolvedDate ? ' (resolved)' : '') }; }), '');
            if (last.contactId) host.querySelector('#dwRpPerson').value = last.contactId;
            if (last.teamId) host.querySelector('#dwRpTeam').value = last.teamId;
            if (last.storyId) host.querySelector('#dwRpStory').value = last.storyId;
            if (last.fWho) host.querySelector('#dwRpFWho').value = last.fWho;
            if (last.fTeam) host.querySelector('#dwRpFTeam').value = last.fTeam;
            if (last.fKind) host.querySelector('#dwRpFKind').value = last.fKind;
        } catch (e) { host.querySelector('#dwRpHelp').textContent = e.message; }
        refreshSelects();
        if (mPending) { var p = mPending; mPending = null; openSaved(p.report, p.dates); }
    }

    function remember() {
        var c = readChoices();
        var old = remembered();
        var byKind = old.fieldsByKind || {};
        byKind[c.kind] = c.fields;   // Story 6961: each report keeps its own ticks
        vsSet(VS_KEY, JSON.stringify({ kind: c.kind, status: c.status, contactId: c.contactId, teamId: c.teamId, storyId: c.storyId,
            optChecked: c.optChecked, optLabels: c.optLabels, optWhat: c.optWhat,   // Story 6949
            useRange: c.useRange, preset: c.preset, which: c.which, fWho: c.fWho, fTeam: c.fTeam, fKind: c.fKind,
            groupBy: c.groupBy, optSummary: c.optSummary, fieldsByKind: byKind }));
    }

    /**
     * Make the report from a set of choices: Promise of {html, title}. Story 7013: name = a saved report's name,
     * which then heads the report in place of the kind ("Weekly for Heitor", not "A week: what I did").
     */
    async function make(c, name) {
        var k = kindOf(c.kind), title = String(name || '').trim();
        var use = title ? Object.assign({}, k, { title: title }) : k;
        return { html: await k.run(use, c), title: use.title };
    }

    /** what: show | print | copy. */
    async function run(what) {
        var c = readChoices();
        remember();
        var out = mHost.querySelector('#dwRpOut');
        var btns = mHost.querySelectorAll('.dw-rp-btns button');
        Array.prototype.forEach.call(btns, function (b) { b.disabled = true; });
        out.innerHTML = '<div class="dw-empty">Working on it...</div>';
        try {
            var r = await make(c, mLoaded && mLoaded.name);   // Story 7013: a saved report being run here keeps its name
            mLastHtml = r.html;
            mLastTitle = r.title;
            out.innerHTML = '<div class="dw-rp-paper" data-testid="dw-report-paper">' + mLastHtml + '</div>';
            if (what === 'print') printNow();
            if (what === 'copy') await window.Picasso.copyReport(copyOf(mLastHtml));   // Story 7022
        } catch (e) {
            out.innerHTML = '';
            await window.Picasso.error(e.message || 'The report could not be made.', { title: 'Reports' });
        } finally {
            Array.prototype.forEach.call(btns, function (b) { b.disabled = false; });
            paintLoaded();
        }
    }

    function printNow(html, title) {
        var holder = document.getElementById('dwReport');
        holder.innerHTML = html || mLastHtml;
        window.Picasso.printThisPage({ selector: '#dwReport', title: 'Daily Work - ' + (title || mLastTitle) });
    }

    // ---- Story 6961: saved reports -------------------------------------------------------------
    //
    // Tony (2026-12-05): "I need a tab that has Saved Reports on it. It will be a report that I name and it saves the
    // params I selected for it ... a modal would give me a report name, report description and would save the
    // parameters. That report would show on the Saved Reports Tab and if I wanted to run it, I could select it from
    // the menu to print." Saved in Echo's database (/api/daily-work/saved-reports), so every device sees them.

    var mSavedHost = null, mSavedOpts = {}, mSaved = [], mPending = null;

    /** The choices a saved report keeps: everything on the form but the day and the dates. Story 6974 (Tony: "The
     *  report saves the day also. This should still be supplied by the user"): the day or dates are picked each time
     *  it runs. A ready-made range ("Last week") is not a date and is kept. */
    var DATE_KEYS = ['day', 'from', 'to', 'dayRel'];
    function paramsOf(c) {
        var p = {};
        Object.keys(c).forEach(function (k) { if (c[k] !== '' && c[k] != null && DATE_KEYS.indexOf(k) < 0) p[k] = c[k]; });
        if (!p.useRange && (kindOf(p.kind).span === 'day' || kindOf(p.kind).span === 'week')) delete p.preset;
        return p;
    }

    /** Story 6974: does this saved report run over a day, a week or dates (so the run asks for them)? */
    function dateKind(p) {
        var k = kindOf(p.kind);
        if ((k.span === 'day' || k.span === 'week') && !p.useRange) return k.span;
        return k.span === 'range' || k.span === 'day' || k.span === 'week' ? 'range' : '';
    }

    /** Plain words for what a saved report runs: the report, its dates, and any filter or grouping. */
    function describe(p) {
        var k = kindOf(p.kind), bits = [k.title];
        // Story 6974: no saved report keeps a day or dates; they are picked when it runs
        if ((k.span === 'day' || k.span === 'week') && !p.useRange) bits.push(k.span === 'week' ? 'the week you pick when you run it' : 'the day you pick when you run it');
        else if (k.span || p.useRange || k.who) {
            if (p.preset) bits.push(presetLabel(p.preset).toLowerCase());
            else if (!k.who) bits.push('the dates you pick when you run it');
        }
        if (k.who === 'person' && p.contactName) bits.push(p.contactName);
        if (k.who === 'team' && p.teamName) bits.push(p.teamName);
        if (k.story && p.storyId) bits.push('W-' + p.storyId);
        var f = filterLabel(p); if (f) bits.push(f.replace(/^ \| /, ''));
        if (p.groupBy) bits.push('grouped by ' + GROUPS.filter(function (g) { return g.v === p.groupBy; })[0].label.toLowerCase());
        if (p.optSummary) bits.push('with a summary');
        if (!k.noFields && p.fields) {
            var F = fieldsOf(p, k), d = fieldDefaults(k);
            var on = FIELDS.filter(function (x) { return F[x.k] && !d[x.k]; }).map(function (x) { return x.label.toLowerCase(); });
            var off = FIELDS.filter(function (x) { return !F[x.k] && d[x.k]; }).map(function (x) { return x.label.toLowerCase(); });
            if (on.length) bits.push('also showing ' + on.join(', '));
            if (off.length) bits.push('without ' + off.join(', '));
        }
        return bits.join(' | ');
    }

    async function listSaved() {
        mSaved = await get('/api/daily-work/saved-reports', 'the saved reports');
        return mSaved;
    }

    /** A saved report's choices. Story 6974: a day or dates saved before 1.28.1 are ignored, so the run asks. */
    function savedParams(r) {
        var p; try { p = JSON.parse(r.params || '{}') || {}; } catch (e) { p = {}; }
        DATE_KEYS.forEach(function (k) { delete p[k]; });
        return p;
    }

    /** The Save New Report sheet (report null) or the Edit sheet of a saved report. keepParams: change only the
     *  name and description (the Saved Reports tab's Edit); otherwise the form's choices are saved too. */
    function saveSheet(report, keepParams) {
        var c = keepParams && report ? savedParams(report) : readChoices();
        var p = keepParams && report ? c : paramsOf(c);
        window.DWSheet.open({
            badge: 'Report',
            title: report ? (keepParams ? 'Rename saved report' : 'Save changes to ' + report.name) : 'Save New Report',   // Story 7030
            html: '<label class="dw-nm-label" for="dwSrName">Report name</label>' +
                  '<input type="text" class="dw-nm-input" id="dwSrName" maxlength="100" data-testid="dw-saved-name" value="' + esc(report ? report.name : '') + '">' +
                  '<label class="dw-nm-label" for="dwSrDesc">What it is for</label>' +
                  '<textarea class="dw-nm-text small" id="dwSrDesc" rows="3" maxlength="1000" data-testid="dw-saved-desc" placeholder="Optional: who it is for, when you run it">' +
                      esc(report && report.description || '') + '</textarea>' +
                  '<div class="dw-nm-hint" data-testid="dw-saved-what"><b>It runs:</b> ' + esc(describe(p)) + '</div>',
            saveLabel: 'Save',
            onOpen: function (sheet) { var n = sheet.querySelector('#dwSrName'); n.focus(); n.select(); },
            onSave: async function (sheet, warn) {
                var body = { name: sheet.querySelector('#dwSrName').value, description: sheet.querySelector('#dwSrDesc').value,
                             reportKey: p.kind || 'week-done', params: JSON.stringify(p) };
                if (!String(body.name).trim()) { warn('Give the report a name.'); return false; }
                var r = report ? await window.LWAuth.apiPost('/api/daily-work/saved-reports/' + report.id, body, 'PUT')
                               : await window.LWAuth.apiPost('/api/daily-work/saved-reports', body);
                if (!r || !r.ok) { warn(fail(r, 'The report could not be saved.')); return false; }
                if (!keepParams) {
                    mLoaded = r.data;
                    if (mHost) {
                        paintLoaded();
                        mHost.querySelector('#dwRpHelp').textContent = '"' + r.data.name + '" is saved. It is on the Saved Reports tab.';
                    }
                }
                if (mSavedHost && mSavedHost.isConnected && !mSavedHost.closest('[hidden]')) paintSaved();
                return true;
            }
        });
    }

    /** Open a saved report's choices in the Reports tab: every choice can be changed there, and the report run with
     *  them. Save changes then goes back to it (name and description too). dates: the day or dates picked on its row. */
    function openSaved(report, dates) {
        if (!mHost || !mHost.getAttribute('data-mounted') || !mLookups) { mPending = { report: report, dates: dates }; return; }
        mLoaded = report;
        var p = savedParams(report);
        Object.keys(dates || {}).forEach(function (k) { if (dates[k]) p[k] = dates[k]; });
        applyChoices(p);
        mHost.querySelector('#dwRpHelp').textContent = 'Editing "' + report.name + '". Its saved choices are filled in. Change any of them and run it, ' +
            'then Save changes to keep them (the name and description are there too), or Save New Report for a copy. The day or dates are never saved.';
    }

    /** Story 6974: the day or dates a saved report runs for, picked on its row (today, or its ready-made range, unless
     *  changed). */
    function runDatesHtml(r, p) {
        var dk = dateKind(p);
        if (!dk) return '';
        if (dk === 'day' || dk === 'week') {
            return '<div class="dw-sr-dates"><label for="dwSrDay' + r.id + '">' + (dk === 'week' ? 'A day in the week' : 'The day') + '</label>' +
                '<input type="date" id="dwSrDay' + r.id + '" data-sr-date="day" data-testid="dw-saved-day" value="' + iso(today()) + '"></div>';
        }
        return '<div class="dw-sr-dates"><label for="dwSrPreset' + r.id + '">Dates</label>' +
            '<select id="dwSrPreset' + r.id + '" data-sr-date="preset" data-testid="dw-saved-preset">' +
                PRESETS.map(function (x) { return '<option value="' + x.v + '"' + (x.v === (p.preset || '') ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('') + '</select>' +
            '<span class="dw-sr-two"' + (p.preset ? ' hidden' : '') + '>' +
                '<input type="date" data-sr-date="from" data-testid="dw-saved-from" aria-label="From" value="' + iso(addDays(today(), -6)) + '"><span>to</span>' +
                '<input type="date" data-sr-date="to" data-testid="dw-saved-to" aria-label="To" value="' + iso(today()) + '"></span></div>';
    }

    /** The day or dates picked on a saved report's row, as choices. */
    function rowDates(row, p) {
        function v(k) { var el = row.querySelector('[data-sr-date="' + k + '"]'); return el ? el.value : ''; }
        var dk = dateKind(p);
        if (dk === 'day' || dk === 'week') return { day: v('day') || iso(today()) };
        if (dk === 'range') return v('preset') ? { preset: v('preset') } : { preset: '', from: v('from'), to: v('to') };
        return {};
    }

    function savedRowHtml(r) {
        var p = savedParams(r);
        return '<div class="dw-sr" data-sr="' + r.id + '" data-testid="dw-saved-row">' +
            '<div class="dw-sr-head"><span class="dw-sr-grip" data-sr-grip title="Drag to put the report in a new place" aria-hidden="true">&#8942;&#8942;</span>' +
                '<span class="dw-sr-name">' + esc(r.name) + '</span>' +
                // Story 7030 (Tony: "make it such that I can edit the report name of a saved report")
                '<button type="button" class="dw-sr-rename" data-sr-act="rename" data-testid="dw-saved-rename" title="Rename this report (and change what it is for)">&#9998; Rename</button></div>' +
            (r.description ? '<div class="dw-sr-desc sl-md">' + (window.DWFormat ? window.DWFormat.md(r.description) : esc(r.description)) + '</div>' : '') +
            '<div class="dw-sr-what">' + esc(describe(p)) + '</div>' +
            runDatesHtml(r, p) +
            '<div class="dw-sr-btns">' +
                '<button type="button" class="dw-btn" data-sr-act="show" data-testid="dw-saved-show">Show it here</button>' +
                '<button type="button" class="dw-btn primary" data-sr-act="print" data-testid="dw-saved-print">Print</button>' +
                '<button type="button" class="dw-btn" data-sr-act="copy" data-testid="dw-saved-copy">Copy</button>' +
                // Story 6974 (Tony: "We should be able to edit all of the parameters on a saved report also")
                '<button type="button" class="dw-btn" data-sr-act="edit" data-testid="dw-saved-edit" title="Open it on the Reports tab with its saved choices filled in: change any of them, run it, and Save changes to keep them">Edit</button>' +
                '<button type="button" class="dw-btn" data-sr-act="delete" data-testid="dw-saved-delete">Delete</button>' +
            '</div>' +
            '<div class="dw-sr-out" data-testid="dw-saved-out"></div>' +
        '</div>';
    }

    async function paintSaved() {
        var list = mSavedHost.querySelector('#dwSrList');
        try { await listSaved(); }
        catch (e) { list.innerHTML = '<div class="dw-empty">' + esc(e.message) + '</div>'; return; }
        var count = mSavedHost.querySelector('#dwSrCount');
        if (count) count.textContent = mSaved.length ? mSaved.length + (mSaved.length === 1 ? ' report' : ' reports') : '';
        if (mSaved.length < 2) mSrArranging = false;
        list.classList.toggle('dw-sr-arranging', mSrArranging);
        list.innerHTML = mSaved.length ? srToolsHtml() + mSaved.map(savedRowHtml).join('')
            : '<div class="dw-empty" data-testid="dw-saved-empty">No saved reports yet. On the Reports tab, pick a report and its choices, then tap Save New Report.</div>';
        if (window.PicassoSelect) Array.prototype.forEach.call(list.querySelectorAll('select'), function (s) { window.PicassoSelect.refresh(s); });
    }

    // ---- Story 7023 (Tony: "Make saved reports sequencable, using the standard icon"): Arrange -------------------
    // The house's Arrange (Leonardo Terms "Arrange"): the button switches arranging on, every report shrinks to its
    // name with a grip, drag a grip (mouse or finger) to a new place, the order is saved at once; Done arranging or
    // Escape ends it. Never arrows. The order is kept in Echo's database (SortOrder), so the Saved Reports tab and
    // its print show it everywhere.
    var mSrArranging = false;

    // Story 7030 (Tony: "to the left ... on the far left", then "I meant to the right, out of the way"): the button lives in
    // the tab's title (#dwSrArrangeSlot); only the hint stays above the list while arranging. A page without the slot
    // keeps the button above the list.
    function srSlot() { return document.getElementById('dwSrArrangeSlot'); }

    function srToolsHtml() {
        var slot = srSlot();
        if (mSaved.length < 2) { if (slot) slot.innerHTML = ''; return ''; }
        var btn = '<button type="button" class="dw-btn' + (mSrArranging ? ' on' : '') + '" data-sr-arrange data-testid="dw-saved-arrange" aria-pressed="' +
            mSrArranging + '" title="Drag the saved reports into a new order">' + (mSrArranging ? '&#10003; Done arranging' : '&#8645; Arrange') + '</button>';
        var hint = mSrArranging ? '<span class="dw-sr-hint">Drag a report by its grip. The order is saved as you go.</span>' : '';
        if (slot) { slot.innerHTML = btn; return hint ? '<div class="dw-sr-tools">' + hint + '</div>' : ''; }
        return '<div class="dw-sr-tools">' + btn + hint + '</div>';
    }

    function setSrArranging(on) {
        mSrArranging = !!on;
        var list = mSavedHost.querySelector('#dwSrList');
        list.classList.toggle('dw-sr-arranging', mSrArranging);
        var tools = list.querySelector('.dw-sr-tools');
        if (tools) tools.parentNode.removeChild(tools);
        list.insertAdjacentHTML('afterbegin', srToolsHtml());
    }

    function startSrDrag(grip, down) {
        var row = grip.closest('.dw-sr'), list = row && row.parentNode;
        if (!row || !list) return;
        down.preventDefault();
        row.classList.add('dragging');
        function order() { return Array.prototype.map.call(list.querySelectorAll('.dw-sr[data-sr]'), function (x) { return +x.getAttribute('data-sr'); }); }
        var before = order().join(',');
        var scroller = document.scrollingElement;
        function onMove(ev) {
            if (ev.clientY < 48) scroller.scrollTop -= 14;
            if (ev.clientY > window.innerHeight - 48) scroller.scrollTop += 14;
            var under = document.elementFromPoint(ev.clientX, ev.clientY);
            var over = under && under.closest ? under.closest('.dw-sr[data-sr]') : null;
            if (!over || over === row || over.parentNode !== list) return;
            var r = over.getBoundingClientRect();
            var ref = ev.clientY > r.top + r.height / 2 ? over.nextSibling : over;
            if (ref === row || row.nextSibling === ref) return;
            list.insertBefore(row, ref);
        }
        async function onUp() {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.removeEventListener('pointercancel', onUp);
            row.classList.remove('dragging');
            var ids = order();
            if (ids.join(',') === before) return;
            var r = await window.LWAuth.apiPost('/api/daily-work/saved-reports/order', { ids: ids }, 'PUT');
            if (!r || !r.ok) { await window.Picasso.error(fail(r, 'The new order was not saved.'), { title: 'Saved Reports' }); }
            await paintSaved();
        }
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onUp);
    }

    async function mountSaved(host, opts) {
        mSavedHost = host;
        mSavedOpts = opts || {};
        if (!host.getAttribute('data-mounted')) {
            host.setAttribute('data-mounted', '1');
            host.innerHTML = '<div class="dw-sr-list" id="dwSrList" data-testid="dw-saved-list"><div class="dw-empty">Loading...</div></div>';
            host.addEventListener('click', onSavedClick);
            // Story 7023: Arrange
            host.addEventListener('click', function (e) { if (e.target.closest('[data-sr-arrange]')) setSrArranging(!mSrArranging); });
            var slot = srSlot();   // Story 7030: the button in the title
            if (slot) slot.addEventListener('click', function (e) { if (e.target.closest('[data-sr-arrange]')) setSrArranging(!mSrArranging); });
            host.addEventListener('pointerdown', function (e) {
                var g = e.target.closest('[data-sr-grip]');
                if (g && mSrArranging) startSrDrag(g, e);
            });
            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape' && mSrArranging && mSavedHost && mSavedHost.offsetParent !== null && !document.querySelector('.pdlg-backdrop')) setSrArranging(false);
            });
            // Story 6974: a ready-made range on a row hides its two dates
            host.addEventListener('change', function (e) {
                if (e.target.getAttribute('data-sr-date') !== 'preset') return;
                var two = e.target.closest('.dw-sr-dates').querySelector('.dw-sr-two');
                if (two) two.hidden = !!e.target.value;
            });
        }
        await paintSaved();
    }

    async function onSavedClick(e) {
        var b = e.target.closest('[data-sr-act]'); if (!b) return;
        var row = b.closest('[data-sr]'), id = +row.getAttribute('data-sr');
        var r = mSaved.filter(function (x) { return x.id === id; })[0]; if (!r) return;
        var act = b.getAttribute('data-sr-act');
        if (act === 'rename') { saveSheet(r, true); return; }   // Story 7030: name and description only, its choices kept
        if (act === 'edit') {
            if (mSavedOpts.goReports) mSavedOpts.goReports();
            openSaved(r, rowDates(row, savedParams(r)));
            return;
        }
        if (act === 'delete') {
            var yes = await window.Picasso.confirmDelete('Delete saved report: ' + r.name + '? The report itself is not touched, only this saved set of choices. This cannot be undone.', { title: 'Saved Reports' });
            if (!yes) return;
            var d = await window.LWAuth.apiPost('/api/daily-work/saved-reports/' + r.id, null, 'DELETE');
            if (!d || !d.ok) { await window.Picasso.error(fail(d, 'The saved report could not be deleted.'), { title: 'Saved Reports' }); return; }
            if (mLoaded && mLoaded.id === r.id) { mLoaded = null; if (mHost) paintLoaded(); }
            paintSaved();
            return;
        }
        var out = row.querySelector('.dw-sr-out');
        var btns = row.querySelectorAll('.dw-sr-btns button');
        Array.prototype.forEach.call(btns, function (x) { x.disabled = true; });
        if (act === 'show') out.innerHTML = '<div class="dw-empty">Working on it...</div>';
        try {
            var rp = savedParams(r), rd = rowDates(row, rp);   // Story 6974: the day or dates picked on the row
            Object.keys(rd).forEach(function (k) { rp[k] = rd[k]; });
            var made = await make(rp, r.name);   // Story 7013
            mLastHtml = made.html; mLastTitle = r.name;
            if (act === 'show') out.innerHTML = '<div class="dw-rp-paper" data-testid="dw-saved-paper">' + made.html + '</div>';
            if (act === 'print') printNow(made.html, r.name);
            if (act === 'copy') await window.Picasso.copyReport(copyOf(made.html));   // Story 7022
        } catch (err) {
            out.innerHTML = '';
            await window.Picasso.error(err.message || 'The report could not be made.', { title: 'Saved Reports' });
        } finally {
            Array.prototype.forEach.call(btns, function (x) { x.disabled = false; });
        }
    }

    /** The Saved Reports tab on paper: each report, what it is for and what it runs. */
    function savedListHtml() {
        var body = mSaved.map(function (r) {
            return '<div ' + S.story + '><div ' + S.head + '>' + esc(r.name) + '</div>' +
                (r.description ? md(r.description) : '') +
                '<div ' + S.meta + '>' + esc(describe(savedParams(r))) + '</div></div>';
        }).join('');
        var now = new Date();
        return '<h1 ' + S.h1 + '>Saved Reports</h1><p ' + S.sub + '>' + mSaved.length + (mSaved.length === 1 ? ' report' : ' reports') +
            ' | printed ' + esc(us(now) + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes())) + '</p>' + (body || '<p>No saved reports yet.</p>');
    }

    window.DWReports = {
        KINDS: KINDS,
        FIELDS: FIELDS,
        mount: mount,
        mountSaved: mountSaved,           // Story 6961
        savedListHtml: savedListHtml,     // Story 6961
        describe: describe,               // Story 6961
        storyHtml: storyHtml,
        storyTabHtml: storyTabHtml,   // Story 6949
        lastHtml: function () { return mLastHtml; },
        pure: { presetSpan: presetSpan, keepStory: keepStory, fieldsOf: fieldsOf, headOf: headOf, metaLine: metaLine, spanOf: spanOf, paramsOf: paramsOf, dateKind: dateKind }
    };
})();
