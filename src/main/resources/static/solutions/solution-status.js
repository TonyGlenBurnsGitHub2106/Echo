(function () {
    'use strict';

    // The Status tab (Story 7011, Echo only, 2026-12-08). Tony: "We need a tab in echo solutions, such as
    // 835 work, so we could print a status report." The Overview / Items Print is the whole solution, every
    // item and every log entry: a binder, not a status report. This tab answers what a manager asks: where
    // does it stand, what got done in the period, what is moving, what is stuck, what is coming, what was
    // decided. It is built in the page from the API the other tabs already read -- no new endpoint, no table.
    //
    // The choices (period, project, sections) sit in the tab's roll-up and are remembered per solution in the
    // database (PicassoViewState 'leo.sl.status.<id>'). The report shows on the tab exactly as it prints;
    // the page's Print hands it to the Print Menu, Copy puts it on the clipboard for an email or Teams.
    //
    //   Page.tabs.status = { show, print }        window.SolutionStatus.reportHtml() (for probes)

    var SL = window.SolutionsCommon, $ = SL.$, esc = SL.esc, Page = window.SolutionPage;
    if (!Page) return;

    var SECTIONS = [
        { key: 'summary',   label: 'Where things stand' },
        { key: 'glance',    label: 'At a glance' },
        { key: 'projects',  label: 'Projects' },
        { key: 'done',      label: 'Done in the period' },
        { key: 'doing',     label: 'In progress' },
        { key: 'waiting',   label: 'Blocked or waiting' },
        { key: 'coming',    label: 'Coming up' },
        { key: 'decisions', label: 'Decisions and questions' },
        { key: 'log',       label: 'Work logged', off: true }
    ];
    var PERIODS = [
        { value: 'week',   label: 'This week' },
        { value: '7',      label: 'Last 7 days' },
        { value: '14',     label: 'Last 14 days' },
        { value: '30',     label: 'Last 30 days' },
        { value: 'month',  label: 'This month' },
        { value: 'custom', label: 'From a date' }
    ];
    var COMING_DAYS = 14, IDLE_DAYS = 7, LOG_CAP = 2000;

    // Extra print rules on top of the solution report's (SolutionReport.CSS): no page break before each h2,
    // since a status report is meant to read as one or two pages.
    var CSS = '.str h2{page-break-before:auto;margin-top:18px;font-size:13pt;} .str .glance td{padding:4px 10px;}' +
        '.str .glance .big{font-size:15pt;font-weight:bold;} .str .warn{color:#B91C1C;font-weight:bold;} .str .ok{color:#15803D;}';

    var mWired = false, mSynced = false, mAsk = 0, mHtml = '', mChoices = null;

    // ---- choices ------------------------------------------------------------------------

    function key() { return 'leo.sl.status.' + Page.id; }

    function defaults() {
        var on = {};
        SECTIONS.forEach(function (s) { on[s.key] = !s.off; });
        return { period: 'week', from: '', to: '', project: '', on: on };
    }

    function loadChoices() {
        var c = defaults();
        try {
            var saved = window.PicassoViewState ? JSON.parse(window.PicassoViewState.get(key()) || 'null') : null;
            if (saved && typeof saved === 'object') {
                if (saved.period) c.period = saved.period;
                c.from = saved.from || ''; c.to = saved.to || ''; c.project = saved.project || '';
                if (saved.on) Object.keys(c.on).forEach(function (k) { if (typeof saved.on[k] === 'boolean') c.on[k] = saved.on[k]; });
            }
        } catch (e) { /* a damaged value falls back to the defaults */ }
        return c;
    }

    function saveChoices() { if (window.PicassoViewState) window.PicassoViewState.set(key(), JSON.stringify(mChoices)); }

    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }

    /** {from, to} as yyyy-mm-dd, both days included. */
    function range(c) {
        var today = new Date(), t = iso(today);
        if (c.period === 'custom') {
            var f = SL.toIsoDate(c.from) || iso(addDays(today, -6)), to = SL.toIsoDate(c.to) || t;
            return f <= to ? { from: f, to: to } : { from: to, to: f };
        }
        if (c.period === 'week') {
            var back = (today.getDay() + 6) % 7;                       // Monday starts the week
            return { from: iso(addDays(today, -back)), to: t };
        }
        if (c.period === 'month') return { from: t.substring(0, 8) + '01', to: t };
        var days = +c.period || 7;
        return { from: iso(addDays(today, -(days - 1))), to: t };
    }

    function inRange(value, r) {
        if (!value) return false;
        var d = String(value).substring(0, 10);
        return d >= r.from && d <= r.to;
    }

    function periodText(r) {
        return r.from === r.to ? SL.date(r.from + 'T00:00:00') : SL.date(r.from + 'T00:00:00') + ' to ' + SL.date(r.to + 'T00:00:00');
    }

    // ---- data ---------------------------------------------------------------------------

    function list(r, field) {
        if (!r || !r.ok || !r.data) return [];
        if (field) return Array.isArray(r.data[field]) ? r.data[field] : [];
        return Array.isArray(r.data) ? r.data : [];
    }

    /** Log entries from the newest back to the start of the period (the API pages newest first). */
    async function logSince(from, projectId) {
        var out = [], offset = 0;
        while (offset < LOG_CAP) {
            var r = await SL.get('/api/solutions/' + Page.id + '/log?pageSize=500&offset=' + offset + (projectId ? '&projectId=' + projectId : ''));
            var page = list(r, 'entries');
            if (!page.length) break;
            var older = false;
            page.forEach(function (e) {
                if (String(e.logDate || '').substring(0, 10) >= from) out.push(e); else older = true;
            });
            if (older || page.length < 500) break;
            offset += page.length;
        }
        return out;
    }

    async function gather(c, r) {
        var pid = +c.project || 0;
        var got = await Promise.all([
            SL.get('/api/solutions/' + Page.id + '/items'),
            SL.get('/api/solutions/' + Page.id + '/lens?bucket=waiting&pageSize=500'),
            SL.get('/api/solutions/' + Page.id + '/decisions?status=current&pageSize=500'),
            SL.get('/api/solutions/' + Page.id + '/questions?status=open&pageSize=500'),
            SL.get('/api/solutions/' + Page.id + '/questions?status=answered&pageSize=500'),
            c.on.log ? logSince(r.from, pid) : Promise.resolve([])
        ]);
        if (!got[0] || !got[0].ok) throw new Error(SL.failText(got[0], 'Could not read the items.'));
        var items = list(got[0]).filter(function (i) { return !pid || i.projectId === pid; });
        return {
            pid: pid,
            items: items,
            waiting: list(got[1], 'items').filter(function (i) { return !pid || i.projectId === pid; }),
            decisions: list(got[2], 'decisions'),
            openQuestions: list(got[3], 'questions'),
            answered: list(got[4], 'questions'),
            log: got[5]
        };
    }

    // ---- the report ---------------------------------------------------------------------

    /** "Parent > Child" for a sub-item, so a line read alone still says what it belongs to. */
    function pathOf(i, byId) {
        var names = [i.title], p = i.parentItemId ? byId[i.parentItemId] : null, guard = 0;
        while (p && guard++ < 6) { names.unshift(p.title); p = p.parentItemId ? byId[p.parentItemId] : null; }
        return names.map(esc).join(' &gt; ');
    }

    function daysSince(value) {
        if (!value) return 0;
        var d = new Date(value);
        return isNaN(d.getTime()) ? 0 : Math.floor((Date.now() - d.getTime()) / 86400000);
    }

    function table(head, rows, empty) {
        if (!rows.length) return '<p class="muted">' + esc(empty) + '</p>';
        return '<table><thead><tr>' + head.map(function (h) {
            return '<th' + (h.n ? ' class="n"' : '') + '>' + esc(h.t) + '</th>';
        }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
    }

    function byProjectThenTitle(a, b) {
        return (a.projectName || '').localeCompare(b.projectName || '') || (a.title || '').localeCompare(b.title || '');
    }

    function build(c, r, d) {
        var s = Page.solution, byId = {}, today = iso(new Date()), soon = iso(addDays(new Date(), COMING_DAYS));
        d.items.forEach(function (i) { byId[i.id] = i; });
        var project = d.pid ? Page.projects.filter(function (p) { return p.id === d.pid; })[0] : null;
        var open = d.items.filter(function (i) { return !i.closed; });
        var done = d.items.filter(function (i) { return i.closed && inRange(i.completedDate, r); })
            .sort(function (a, b) { return String(b.completedDate).localeCompare(String(a.completedDate)); });
        var started = d.items.filter(function (i) { return inRange(i.createdDate, r); });
        var doing = open.filter(function (i) { return i.statusCode === 'inprogress'; }).sort(byProjectThenTitle);
        var overdue = open.filter(function (i) { return i.dueDate && String(i.dueDate).substring(0, 10) < today; });
        var coming = open.filter(function (i) { return i.dueDate && String(i.dueDate).substring(0, 10) <= soon; })
            .sort(function (a, b) { return String(a.dueDate).localeCompare(String(b.dueDate)); });
        var closedAll = d.items.filter(function (i) { return i.closed; }).length;
        var pct = d.items.length ? Math.round(closedAll * 100 / d.items.length) : 0;
        var decided = d.decisions.filter(function (x) { return inRange(x.decidedDate || x.createdDate, r); });
        var answered = d.answered.filter(function (q) { return inRange(q.answeredDate, r); });

        var out = '<div class="str">';
        out += '<h1>' + esc(s.name) + (project ? ' - ' + esc(project.name) : '') + '</h1>' +
            '<p class="sub">Status report for ' + esc(periodText(r)) + ' | ' + esc(project ? project.statusName : s.statusName) +
            ((project ? project.ownerName : s.ownerName) ? ' | Owner: ' + esc(project ? project.ownerName : s.ownerName) : '') +
            (!project && s.targetDate ? ' | Target ' + SL.date(s.targetDate) : '') +
            ' | Printed ' + SL.dateTime(new Date().toISOString()) + '</p>';

        if (c.on.summary) {
            out += '<h2 data-testid="status-sec-summary">Where things stand</h2>' + (s.statusSummary
                ? '<div class="box md">' + SL.md(s.statusSummary) + '</div>'
                : '<p class="muted">No summary written yet. Edit the solution to write where things stand.</p>');
        }

        if (c.on.glance) {
            out += '<h2 data-testid="status-sec-glance">At a glance</h2><table class="glance"><tbody><tr>' +
                cell(done.length, 'closed in the period', 'ok') + cell(started.length, 'added in the period') +
                cell(doing.length, 'in progress') + cell(d.waiting.length, 'blocked or waiting', d.waiting.length ? 'warn' : '') +
                cell(overdue.length, 'overdue', overdue.length ? 'warn' : '') + cell(d.openQuestions.length, 'open questions') +
                '</tr></tbody></table><p class="muted">' + closedAll + ' of ' + d.items.length + ' items closed in all (' + pct + '%), ' +
                open.length + ' still open.</p>';
        }

        if (c.on.projects && !project) {
            var rows = Page.projects.map(function (p) {
                var its = d.items.filter(function (i) { return i.projectId === p.id; });
                var shut = its.filter(function (i) { return i.closed; }).length;
                var now = its.filter(function (i) { return i.closed && inRange(i.completedDate, r); }).length;
                var stuck = its.filter(function (i) { return !i.closed && i.statusCode === 'blocked'; }).length;
                return '<tr><td>' + esc(p.name) + '</td><td class="nw">' + esc(p.statusName) + '</td><td>' + esc(p.ownerName || '') +
                    '</td><td class="n">' + its.length + '</td><td class="n">' + shut + '</td><td class="n">' +
                    (its.length ? Math.round(shut * 100 / its.length) + '%' : '-') + '</td><td class="n">' + now +
                    '</td><td class="n' + (stuck ? ' warn' : '') + '">' + stuck + '</td></tr>';
            });
            out += '<h2 data-testid="status-sec-projects">Projects</h2>' + table([{ t: 'Project' }, { t: 'Status' }, { t: 'Owner' },
                { t: 'Items', n: 1 }, { t: 'Closed', n: 1 }, { t: 'Done', n: 1 }, { t: 'This period', n: 1 }, { t: 'Blocked', n: 1 }], rows, 'No projects yet.');
        }

        if (c.on.done) {
            out += '<h2 data-testid="status-sec-done">Done in the period</h2>' + table(
                [{ t: 'Item' }, { t: 'Project' }, { t: 'Who' }, { t: 'Closed' }],
                done.map(function (i) {
                    return '<tr><td><span class="done">&#10003;</span> ' + pathOf(i, byId) + (i.statusCode === 'skipped' ? ' <span class="muted">(skipped)</span>' : '') +
                        '</td><td>' + esc(i.projectName || '') + '</td><td class="nw">' + esc(i.assigneeName || '') + '</td><td class="nw">' + SL.date(i.completedDate) + '</td></tr>';
                }), 'Nothing was closed in the period.');
        }

        if (c.on.doing) {
            out += '<h2 data-testid="status-sec-doing">In progress</h2>' + table(
                [{ t: 'Item' }, { t: 'Project' }, { t: 'Who' }, { t: 'Due' }, { t: 'Last change' }],
                doing.map(function (i) {
                    var idle = daysSince(i.modifiedDate);
                    return '<tr><td>' + pathOf(i, byId) + '</td><td>' + esc(i.projectName || '') + '</td><td class="nw">' + esc(i.assigneeName || '') +
                        '</td><td class="nw">' + SL.date(i.dueDate) + '</td><td class="nw' + (idle >= IDLE_DAYS ? ' warn' : '') + '">' + SL.date(i.modifiedDate) +
                        (idle >= IDLE_DAYS ? ' (idle ' + idle + ' days)' : '') + '</td></tr>';
                }), 'Nothing is marked in progress.');
        }

        if (c.on.waiting) {
            out += '<h2 data-testid="status-sec-waiting">Blocked or waiting</h2>' + table(
                [{ t: 'Item' }, { t: 'Project' }, { t: 'Who' }, { t: 'Why' }],
                d.waiting.map(function (i) {
                    var whole = byId[i.id];
                    var why = [];
                    if (i.statusCode === 'blocked') why.push('Blocked');
                    if (i.openWaits) why.push('Waits on ' + i.openWaits + (i.openWaits === 1 ? ' open item' : ' open items'));
                    return '<tr><td>' + (whole ? pathOf(whole, byId) : esc(i.title)) + '</td><td>' + esc(i.projectName || '') + '</td><td class="nw">' +
                        esc(i.assigneeName || '') + '</td><td>' + esc(why.join(', ')) + '</td></tr>';
                }), 'Nothing is blocked or waiting.');
        }

        if (c.on.coming) {
            out += '<h2 data-testid="status-sec-coming">Coming up</h2><p class="muted">Open items due in the next ' + COMING_DAYS + ' days, and anything overdue.</p>' + table(
                [{ t: 'Due' }, { t: 'Item' }, { t: 'Project' }, { t: 'Who' }, { t: 'Status' }],
                coming.map(function (i) {
                    var late = String(i.dueDate).substring(0, 10) < today;
                    return '<tr><td class="nw' + (late ? ' warn' : '') + '">' + SL.date(i.dueDate) + (late ? ' (overdue)' : '') + '</td><td>' + pathOf(i, byId) +
                        '</td><td>' + esc(i.projectName || '') + '</td><td class="nw">' + esc(i.assigneeName || '') + '</td><td class="nw">' + esc(i.statusName) + '</td></tr>';
                }), 'Nothing is due in the next ' + COMING_DAYS + ' days.');
        }

        if (c.on.decisions) {
            out += '<h2 data-testid="status-sec-decisions">Decisions and questions</h2>' +
                (d.pid ? '<p class="muted">Decisions and questions belong to the whole solution.</p>' : '') +
                '<h3>Decided in the period</h3>' + table([{ t: 'When' }, { t: 'Decision' }, { t: 'Outcome' }],
                    decided.map(function (x) {
                        return '<tr><td class="nw">' + SL.date(x.decidedDate || x.createdDate) + '</td><td>' + esc(x.title) +
                            (x.statusCode === 'proposed' ? ' <span class="muted">(proposed)</span>' : '') + '</td><td>' + esc(SL.plain(x.outcome || '', 300)) + '</td></tr>';
                    }), 'No decisions in the period.') +
                (answered.length ? '<h3>Answered in the period</h3>' + table([{ t: 'Question' }, { t: 'Answered by' }],
                    answered.map(function (q) { return '<tr><td>' + esc(q.text) + '</td><td>' + esc(q.answeredByTitle || '') + '</td></tr>'; }), '') : '') +
                '<h3>Still open</h3>' + table([{ t: 'Question' }, { t: 'Owner' }, { t: 'Asked' }],
                    d.openQuestions.map(function (q) {
                        return '<tr><td>' + esc(q.text) + '</td><td class="nw">' + esc(q.ownerName || '') + '</td><td class="nw">' + SL.date(q.createdDate) + '</td></tr>';
                    }), 'No open questions.');
        }

        if (c.on.log) {
            var entries = d.log.slice().sort(function (a, b) { return String(a.logDate).localeCompare(String(b.logDate)); });
            out += '<h2 data-testid="status-sec-log">Work logged</h2>' + table([{ t: 'When' }, { t: 'Who' }, { t: 'What' }],
                entries.map(function (e) {
                    return '<tr><td class="nw">' + SL.date(e.logDate) + '</td><td class="nw">' + esc(e.authorName || '') + '</td><td>' +
                        (e.itemTitle ? '<span class="muted">' + esc(e.itemTitle) + ':</span> ' : '') + esc(SL.plain(e.text || '', 240)) + '</td></tr>';
                }), 'Nothing was logged in the period.');
        }
        return out + '</div>';
    }

    function cell(n, label, cls) {
        return '<td><div class="big' + (cls ? ' ' + cls : '') + '">' + n + '</div><div class="muted">' + esc(label) + '</div></td>';
    }

    // ---- the tab ------------------------------------------------------------------------

    function paintChoices() {
        SL.fillSelect($('fStatusPeriod'), PERIODS, mChoices.period);
        SL.fillSelect($('fStatusProject'), Page.projectOptions('All projects'), mChoices.project);
        $('fStatusFrom').value = mChoices.from || '';
        $('fStatusTo').value = mChoices.to || '';
        $('statusDates').hidden = mChoices.period !== 'custom';
        $('statusSections').innerHTML = SECTIONS.map(function (s) {
            return '<label class="check"><input type="checkbox" data-status-sec="' + s.key + '"' + (mChoices.on[s.key] ? ' checked' : '') +
                ' data-testid="status-sec-' + s.key + '-check"> ' + esc(s.label) + '</label>';
        }).join('');
    }

    function readChoices() {
        mChoices.period = $('fStatusPeriod').value || 'week';
        mChoices.project = $('fStatusProject').value || '';
        mChoices.from = $('fStatusFrom').value || '';
        mChoices.to = $('fStatusTo').value || '';
        Array.prototype.forEach.call(document.querySelectorAll('[data-status-sec]'), function (b) {
            mChoices.on[b.getAttribute('data-status-sec')] = b.checked;
        });
        $('statusDates').hidden = mChoices.period !== 'custom';
    }

    function summaryText() {
        var r = range(mChoices), p = +mChoices.project ? Page.projects.filter(function (x) { return x.id === +mChoices.project; })[0] : null;
        return periodText(r) + (p ? ' | ' + p.name : ' | All projects');
    }

    function wire() {
        if (mWired) return;
        mWired = true;
        var changed = function () { readChoices(); saveChoices(); draw(); };
        ['fStatusPeriod', 'fStatusProject', 'fStatusFrom', 'fStatusTo'].forEach(function (id) { $(id).addEventListener('change', changed); });
        $('statusSections').addEventListener('change', changed);
        $('btnStatusRefresh').addEventListener('click', function () { SL.guard($('btnStatusRefresh'), draw); });
        $('btnStatusSummary').addEventListener('click', function () { $('btnEditSolution').click(); });
        $('btnStatusCopy').addEventListener('click', async function () {
            if (!mHtml) return;
            try { await window.Picasso.copyReport('<style>' + window.SolutionReport.CSS + CSS + '</style>' + mHtml); SL.status('Status report copied'); }
            catch (e) { window.Picasso.error('The report could not be copied.'); }
        });
        if (window.Picasso && window.Picasso.rollup) {
            window.Picasso.rollup.attach({ key: 'leo.sl.status.tools.collapsed', pane: $('toolbar-status'), toggle: $('statusToolsToggle') });
        }
    }

    async function show() {
        var pane = $('pane-status');
        if (!mSynced) {
            mSynced = true;
            if (window.PicassoViewState) { try { await window.PicassoViewState.sync('leo.sl.status.'); } catch (e) { /* the device copy stands */ } }
        }
        if (!mChoices || mChoices.id !== Page.id) { mChoices = loadChoices(); mChoices.id = Page.id; }
        wire();
        paintChoices();
        if (!pane.innerHTML) pane.innerHTML = '<div class="sl-empty">Building the status report&hellip;</div>';
        await draw();
    }

    async function draw() {
        var pane = $('pane-status'), ask = ++mAsk, c = mChoices, r = range(c);
        $('statusToolsSummary').textContent = summaryText();
        SL.status('Building the status report');
        var d;
        try { d = await gather(c, r); }
        catch (e) { if (ask === mAsk) pane.innerHTML = '<div class="sl-empty">' + esc(e.message || 'Could not build the report.') + '</div>'; return; }
        if (ask !== mAsk) return;
        mHtml = build(c, r, d);
        pane.innerHTML = '<div class="sl-status-report" data-testid="status-report">' + mHtml + '</div>';
        SL.status('Status report for ' + periodText(r));
    }

    function print() {
        if (!mHtml) { SL.toast('The report is still being built.'); return; }
        $('printArea').innerHTML = mHtml;
        window.Picasso.printThisPage({ selector: '#printArea', title: Page.solution.name + ' - Status report', extraCss: window.SolutionReport.CSS + CSS });
    }

    Page.registerTab('status', { show: show, print: print });
    window.SolutionStatus = { reportHtml: function () { return mHtml; }, range: function () { return mChoices ? range(mChoices) : null; } };
})();
