(function () {
    'use strict';

    // Questions and Decisions (Story 5695, Echo first). From the Solutions deep review of 11/02: "Questions and
    // decisions live apart ... The charset question was settled in log entry 505 on October 23. The items
    // 'Decide 837/835 charset' and 'Review charset findings' are still to do." So a question is a record that
    // stays open until it is answered, and a decision is a record that can CLOSE things -- the questions and
    // items linked to it.
    //
    // No new tab: both are views of the Log tab (the journal is where decisions were already being written),
    // switched by Journal | Questions | Decisions on its tool row (solution-log.js asks this file to draw).
    // Each record has a sepia View (Edit, Delete, and for a decision Replace with a newer one and Close what it
    // settles) and the shared Linked section. The lists page, count and search on the server; each card folds,
    // remembered in the database (PicassoGroupState).
    //
    //   SolutionDecisions.show(kind)        draw the Questions ('question') or Decisions ('decision') list into pane-log
    //   SolutionDecisions.openQuestion(id)  /  openDecision(id)   the record's View
    //   SolutionDecisions.ask(linkTo)       /  decide(linkTo)     the editor for a new one, linked to linkTo [{kind,id}]
    //   SolutionDecisions.fromLog(logId, kind)                    a journal entry becomes a question or a decision
    //
    // Story 7054 (Echo, Story 5653), from Rex's ADR proposal: decisions have their own Decisions tab (questions stay
    // on the Log tab). Each decision has a number, D-n. Its View reads like an Architecture Decision Record: Context
    // and problem, Options considered, Decision, Consequences, then the Amendments. Its words are locked once it
    // leaves proposed: Accept / Reject a proposal, Deprecate an accepted one, Replace it with a newer one, or Amend
    // it (a dated note added below). Print on the tab prints the Decision Log; Print in the View prints that record.

    var SL = window.SolutionsCommon, $ = SL.$, esc = SL.esc, Page = window.SolutionPage;

    var PAGE_SIZE = 50, TYPING_PAUSE_MS = 500;
    var STATUS = {
        question: { open: ['Open', 'wait'], answered: ['Answered', 'resolved'], dropped: ['Dropped', ''] },
        decision: { proposed: ['Proposed', 'wait'], accepted: ['Accepted', 'resolved'], rejected: ['Rejected', ''],
                    deprecated: ['Deprecated', ''], superseded: ['Replaced', ''] }
    };
    var FILTERS = {
        question: [{ value: 'open', label: 'Open' }, { value: 'answered', label: 'Answered' }, { value: 'dropped', label: 'Dropped' }, { value: '', label: 'Every question' }],
        decision: [{ value: 'current', label: 'Current' }, { value: 'proposed', label: 'Proposed' }, { value: 'accepted', label: 'Accepted' },
                   { value: 'rejected', label: 'Rejected' }, { value: 'deprecated', label: 'Deprecated' },
                   { value: 'superseded', label: 'Replaced' }, { value: '', label: 'Every decision' }]
    };
    var NOUN = { question: ['question', 'questions'], decision: ['decision', 'decisions'] };
    // Story 7054: questions draw on the Log tab, decisions on their own tab -- each with its own tool row.
    var EL = {
        question: { tab: 'log', pane: 'pane-log', status: 'fDqStatus', search: 'fDqSearch', add: 'btnDqAdd', list: 'dqList', more: 'dqMore', moreBtn: 'btnDqMore' },
        decision: { tab: 'decisions', pane: 'pane-decisions', status: 'fDecStatus', search: 'fDecSearch', add: 'btnDecAdd', list: 'decList', more: 'decMore', moreBtn: 'btnDecMore' }
    };
    function num(rec) { return rec && rec.number ? 'D-' + rec.number : ''; }

    var mKind = 'question';
    var mList = { question: fresh(), decision: fresh() };
    var mFolds = {}, mSynced = {};
    var mView = null;          // { kind, rec } -- the record in the View sheet
    var mEdit = null;          // { kind, id, supersedes, linkTo }
    var mTimer = null;

    function fresh() { return { rows: [], counts: {}, offset: 0, more: false, ask: 0, loading: false }; }

    function folds(kind) {
        var key = 'leo.sl.' + kind + 's.' + Page.id;
        if (!mFolds[key]) mFolds[key] = window.PicassoGroupState.create({ key: key, defaultOpen: true });
        return mFolds[key];
    }

    function statusChip(kind, code) {
        var s = STATUS[kind][code] || [code, ''];
        return '<span class="sl-chip' + (s[1] ? ' ' + s[1] : '') + '" data-testid="dq-status">' +
            (code === 'answered' || code === 'accepted' ? '&#10003; ' : '') + esc(s[0]) + '</span>';
    }

    function filterKey(kind) { return 'sl.' + kind + 's.filter.' + Page.id; }

    function readFilter(kind) {
        try { var s = JSON.parse(sessionStorage.getItem(filterKey(kind)) || 'null'); if (s) return s; } catch (e) { /* private mode */ }
        return { status: FILTERS[kind][0].value, search: '' };
    }

    function saveFilter(kind) {
        try { sessionStorage.setItem(filterKey(kind), JSON.stringify({ status: $(EL[kind].status).value, search: $(EL[kind].search).value })); }
        catch (e) { /* private mode */ }
    }

    // ---- the list -----------------------------------------------------------------------------

    async function show(kind) {
        mKind = kind;
        var e = EL[kind], f = readFilter(kind);
        SL.fillSelect($(e.status), FILTERS[kind], f.status);
        $(e.search).value = f.search || '';
        if (kind === 'question') { $(e.search).placeholder = 'Search the questions'; $(e.add).textContent = '+ Question'; }
        $(e.pane).innerHTML =
            '<div id="' + e.list + '" data-testid="dq-list"><div class="sl-empty">Loading&hellip;</div></div>' +
            '<div class="sl-more" id="' + e.more + '" hidden><button type="button" class="sl-btn" id="' + e.moreBtn + '" data-testid="dq-more-btn">Load more</button></div>';
        $(e.moreBtn).addEventListener('click', function () { if (!mList[kind].loading) loadPage(kind); });
        $(e.list).addEventListener('click', onListClick);
        if (!mSynced[kind + Page.id]) { mSynced[kind + Page.id] = true; try { await folds(kind).sync(); } catch (e) { /* the device copy stands */ } }
        await loadFirst(kind);
    }

    async function loadFirst(kind) {
        mList[kind] = fresh();
        await loadPage(kind);
    }

    async function loadPage(kind) {
        var l = mList[kind], ask = ++l.ask;
        l.loading = true;
        var e = EL[kind], status = $(e.status) ? $(e.status).value : '', q = $(e.search) ? $(e.search).value.trim() : '';
        var r = await SL.get('/api/solutions/' + Page.id + '/' + kind + 's?offset=' + l.offset + '&pageSize=' + PAGE_SIZE +
            (status ? '&status=' + encodeURIComponent(status) : '') + (q ? '&search=' + encodeURIComponent(q) : ''));
        if (ask !== l.ask) return;
        l.loading = false;
        if (!r || !r.ok || !r.data) {
            if ($(e.list)) $(e.list).innerHTML = '<div class="sl-empty">' + esc(SL.failText(r, 'Could not load the ' + NOUN[kind][1] + '.')) + '</div>';
            return;
        }
        var page = r.data[kind + 's'] || [];
        l.rows = l.rows.concat(page);
        l.counts = r.data.counts || {};
        l.offset += page.length;
        l.more = l.rows.length < (r.data.total || 0);
        if (mKind === kind) draw(kind);
    }

    function draw(kind) {
        var list = $(EL[kind].list);
        if (!list) return;
        var l = mList[kind], total = l.counts.total || 0, all = l.counts.all || 0;
        list.innerHTML = l.rows.length ? l.rows.map(function (rec) { return card(kind, rec); }).join('')
            : '<div class="sl-empty">' + (all ? 'Nothing here matches.' : (kind === 'question' ? 'No questions yet. + Question asks one.' : 'No decisions yet. + Decision records one.')) + '</div>';
        $(EL[kind].more).hidden = !l.more;
        if (kind === 'decision') paintFoldAll();
        SL.status(total + ' ' + NOUN[kind][total === 1 ? 0 : 1] + (all !== total ? ' shown (' + all + ' in all)' : ''));
    }

    function card(kind, rec) {
        var open = folds(kind).isOpen(String(rec.id));
        var title = kind === 'question' ? rec.text : rec.title;
        var head = '<div class="sl-topic-head">' +
            '<button type="button" class="sl-topic-name" data-act="fold" aria-expanded="' + (open ? 'true' : 'false') + '" data-testid="dq-card-toggle">' +
                '<span class="chev' + (open ? '' : ' folded') + '">&#9660;</span>' + statusChip(kind, rec.statusCode) +
                (kind === 'decision' && rec.number ? '<span class="sl-dq-num" data-testid="dq-card-number">' + num(rec) + '</span>' : '') +
                '<span class="sl-dq-title" data-testid="dq-card-title">' + esc(SL.plain(title || '', 200)) + '</span></button>' +
            '<span class="tools">' +
                '<button type="button" class="sl-iconbtn" data-act="view" title="View" aria-label="View" data-testid="dq-view-btn">&#128065;</button>' +
                (kind === 'decision' && rec.statusCode !== 'proposed' ? '' :      // Story 7054: a locked decision is amended, not edited
                '<button type="button" class="sl-iconbtn" data-act="edit" title="Edit" aria-label="Edit" data-testid="dq-edit-btn">&#9998;</button>') +
                '<button type="button" class="sl-iconbtn" data-act="delete" title="Delete" aria-label="Delete" data-testid="dq-delete-btn">&#10005;</button>' +
            '</span></div>';
        var body = '';
        if (open) {
            var text = kind === 'question' ? rec.detail : rec.outcome;
            body = '<div class="sl-topic-body">' +
                (text ? '<div class="sl-md" data-testid="dq-card-text">' + SL.md(text, rec.truncated && kind === 'question') + '</div>' : '') +
                '<div class="sl-muted" data-testid="dq-card-meta">' + esc(metaLine(kind, rec)) + '</div></div>';
        }
        var cls = (rec.statusCode === 'answered' || rec.statusCode === 'accepted') ? ' sl-dq-done'
            : (rec.statusCode === 'dropped' || rec.statusCode === 'superseded' || rec.statusCode === 'rejected' || rec.statusCode === 'deprecated' ? ' sl-dq-quiet' : '');
        return '<div class="sl-topic sl-dq' + cls + (open ? '' : ' folded') + '" data-dq="' + rec.id + '" data-testid="dq-card">' + head + body + '</div>';
    }

    // Story 7054 follow-up (Tony, 2026-12-10: "the expand collapse all icon toggle in the header"): one tap folds every
    // decision card, the next opens them all. The icon says what the next tap does. Remembered (PicassoGroupState).
    function anyDecisionOpen() { return mList.decision.rows.some(function (r) { return folds('decision').isOpen(String(r.id)); }); }
    function paintFoldAll() {
        var b = $('btnDecFoldAll');
        if (!b) return;
        var open = anyDecisionOpen();
        b.innerHTML = open ? '&#9656;&#9656;' : '&#9662;&#9662;';
        b.title = open ? 'Fold every decision' : 'Open every decision';
        b.setAttribute('aria-label', b.title);
        b.disabled = !mList.decision.rows.length;
    }
    function foldAllDecisions() {
        if (anyDecisionOpen()) folds('decision').collapseAll(); else folds('decision').expandAll();
        draw('decision');
    }

    function metaLine(kind, rec) {
        var bits = [];
        if (kind === 'question') {
            bits.push('Asked' + (rec.askedByName ? ' by ' + rec.askedByName : '') + ' ' + SL.date(rec.createdDate));
            if (rec.ownerName) bits.push('for ' + rec.ownerName);
            if (rec.answeredByTitle) bits.push('Answered by: ' + SL.plain(rec.answeredByTitle, 80) + (rec.answeredDate ? ' ' + SL.date(rec.answeredDate) : ''));
            else if (rec.statusCode === 'answered' && rec.answeredDate) bits.push('Answered ' + SL.date(rec.answeredDate));
        } else {
            if (rec.decidedDate) bits.push('Decided ' + SL.date(rec.decidedDate) + (rec.decidedByName ? ' by ' + rec.decidedByName : ''));
            else bits.push('Proposed' + (rec.decidedByName ? ' by ' + rec.decidedByName : '') + ' ' + SL.date(rec.createdDate));
            if (rec.answeredCount) bits.push('answered ' + rec.answeredCount + (rec.answeredCount === 1 ? ' question' : ' questions'));
            if (rec.supersededByTitle) bits.push('Replaced by ' + (rec.supersededByNumber ? 'D-' + rec.supersededByNumber + ': ' : ': ') + SL.plain(rec.supersededByTitle, 80));
        }
        if (rec.logSequenceNumber) bits.push('Log #' + rec.logSequenceNumber);
        if (rec.linkCount) bits.push(rec.linkCount + (rec.linkCount === 1 ? ' link' : ' links'));
        return bits.join(' | ');
    }

    function rowById(kind, id) { return mList[kind].rows.filter(function (r) { return r.id === id; })[0] || null; }

    function onListClick(e) {
        var b = e.target.closest('[data-act]');
        if (!b) return;
        var id = +b.closest('[data-dq]').getAttribute('data-dq');
        var act = b.getAttribute('data-act');
        if (act === 'fold') { folds(mKind).toggle(String(id)); draw(mKind); }
        else if (act === 'view') openRecord(mKind, id);
        else if (act === 'edit') openEditor(mKind, id);
        else if (act === 'delete') remove(mKind, id);
    }

    function refreshList() {
        if (Page.active === EL[mKind].tab && $(EL[mKind].list)) loadFirst(mKind);
        if (Page.tabs.log && Page.tabs.log.paintBadge) Page.tabs.log.paintBadge();
    }

    // ---- the View ----------------------------------------------------------------------------

    async function fetchRec(kind, id) {
        var r = await SL.get('/api/solutions/' + kind + 's/' + id);
        if (!r || !r.ok || !r.data) { SL.toast(SL.failText(r, 'That ' + NOUN[kind][0] + ' could not be opened.')); return null; }
        return r.data;
    }

    async function openRecord(kind, id) {
        var rec = await fetchRec(kind, id);
        if (rec) showView(kind, rec);
    }

    function section(title, markdown, testid) {
        if (!markdown) return '';
        return '<h3 class="sl-sepia-h">' + esc(title) + '</h3><div class="sl-md" data-testid="' + testid + '">' + SL.md(markdown) + '</div>';
    }

    function showView(kind, rec) {
        mView = { kind: kind, rec: rec };
        $('dqViewTitle').textContent = kind === 'question' ? rec.text : (rec.number ? num(rec) + '  ' : '') + rec.title;
        $('dqViewMeta').innerHTML = statusChip(kind, rec.statusCode) + ' ' + esc(metaLine(kind, rec));
        var body = '';
        if (kind === 'question') {
            body = rec.detail ? '<div class="sl-md" data-testid="dq-view-detail">' + SL.md(rec.detail) + '</div>' : '<p class="sl-sepia-empty">Nothing more written about it.</p>';
            if (rec.answeredByDecisionId) body += '<h3 class="sl-sepia-h">Answered by</h3><button type="button" class="sl-link-open" data-dq-go="decision" data-dq-id="' +
                rec.answeredByDecisionId + '" data-testid="dq-view-answered-by"><span class="sl-kind decision">Decision</span><span class="sl-link-title">' +
                esc(SL.plain(rec.answeredByTitle || '', 160)) + '</span></button>';
        } else {
            // Story 7054: laid out as an Architecture Decision Record.
            body = section('Context and problem', rec.context, 'dq-view-context') + section('Options considered', rec.options, 'dq-view-options') +
                section('Decision', rec.outcome, 'dq-view-outcome') + section('Consequences', rec.consequences, 'dq-view-consequences');
            if (!body) body = '<p class="sl-sepia-empty">Only the title is written.</p>';
            body += section('Amendments', rec.amendments, 'dq-view-amendments');
            if (rec.supersedesId) body += '<h3 class="sl-sepia-h">Replaces</h3>' + goButton('decision', rec.supersedesId, numbered(rec.supersedesNumber, rec.supersedesTitle), 'dq-view-replaces');
            if (rec.supersededById) body += '<h3 class="sl-sepia-h">Replaced by</h3>' + goButton('decision', rec.supersededById, numbered(rec.supersededByNumber, rec.supersededByTitle), 'dq-view-replaced-by');
        }
        $('dqViewBody').innerHTML = body;
        $('dqViewOpen').innerHTML = '';
        var dec = kind === 'decision', st = rec.statusCode;
        // Story 7054: what each status may do next. A proposal is edited, accepted or rejected; an accepted decision
        // is deprecated, replaced or amended; every status but proposed can be amended and printed.
        $('dqViewSupersede').hidden = !dec || !(st === 'proposed' || st === 'accepted');
        $('dqViewAccept').hidden = !dec || st !== 'proposed';
        $('dqViewReject').hidden = !dec || st !== 'proposed';
        $('dqViewDeprecate').hidden = !dec || st !== 'accepted';
        $('dqViewAmend').hidden = !dec || st === 'proposed';
        $('dqViewPrint').hidden = !dec;
        $('dqViewEdit').hidden = dec && st !== 'proposed';
        $('dqViewAnswer').hidden = kind !== 'question' || rec.statusCode !== 'open';
        $('dqViewDrop').hidden = kind !== 'question';
        $('dqViewDrop').textContent = rec.statusCode === 'open' ? 'Drop' : 'Reopen';
        SL.open('dqViewOverlay');
        $('dqViewScroll').scrollTop = 0;
        window.SolutionLinks.mount($('dqViewLinks'), kind, rec.id, kind === 'question' ? rec.text : rec.title);
        if (kind === 'decision' && rec.statusCode === 'accepted') drawOpenLinks(rec);
    }

    function goButton(kind, id, title, testid) {
        return '<button type="button" class="sl-link-open" data-dq-go="' + kind + '" data-dq-id="' + id + '" data-testid="' + testid + '">' +
            '<span class="sl-kind ' + kind + '">' + (kind === 'decision' ? 'Decision' : 'Question') + '</span>' +
            '<span class="sl-link-title">' + esc(SL.plain(title || '', 160)) + '</span></button>';
    }

    function closeView() { SL.close('dqViewOverlay'); mView = null; }

    function numbered(n, title) { return (n ? 'D-' + n + ': ' : '') + (title || ''); }

    // ---- Story 7054: status moves, amendments, print ----------------------------------------------

    var MOVES = {
        accepted:   ['Accept', 'Once accepted, its words are kept as written: a correction becomes an amendment, a changed mind a newer decision.'],
        rejected:   ['Reject', 'It stays on record as rejected, so the same question is not argued again.'],
        deprecated: ['Deprecate', 'It stays on record. It no longer applies, and nothing replaces it.']
    };

    async function moveStatus(to) {
        if (!mView || mView.kind !== 'decision') return;
        var rec = mView.rec, m = MOVES[to];
        var ok = await window.Picasso.yesNo(m[1], { title: m[0] + ' Decision ' + num(rec) + ': ' + SL.plain(rec.title, 70) + '?' });
        if (!ok) return;
        var r = await SL.put('/api/solutions/decisions/' + rec.id, { statusCode: to });
        if (!r || !r.ok || !r.data) { window.Picasso.error(SL.failText(r, 'The decision could not be changed.')); return; }
        showView('decision', r.data);
        refreshList();
        await Page.reload();
    }

    function openAmend() {
        if (!mView || mView.kind !== 'decision') return;
        SL.warn('amendWarn', '');
        $('amendTitleBar').textContent = 'Amend ' + num(mView.rec) + ': ' + SL.plain(mView.rec.title, 60);
        $('amendText').value = '';
        SL.open('amendOverlay');
        if (window.Picasso.autosizeTextarea) window.Picasso.autosizeTextarea($('amendText'));
        $('amendText').focus();
    }

    async function saveAmend() {
        if (!mView) return;
        var text = $('amendText').value.trim();
        if (!text) { SL.warn('amendWarn', 'Write the amendment: what is corrected or added.'); $('amendText').focus(); return; }
        var r = await SL.post('/api/solutions/decisions/' + mView.rec.id + '/amend', { text: text });
        if (!r || !r.ok || !r.data) { SL.warn('amendWarn', SL.failText(r, 'The amendment could not be saved.')); return; }
        SL.close('amendOverlay');
        showView('decision', r.data);
        refreshList();
        await Page.reload();
    }

    /** Typing in the amendment is never thrown away by Escape or Cancel without asking. */
    async function cancelAmend() {
        if ($('amendText').value.trim() && !(await window.Picasso.yesNo('Throw away the amendment you typed?', { title: 'Discard the amendment?' }))) return;
        SL.close('amendOverlay');
    }

    function mdBlock(title, text) { return text ? '<h3>' + esc(title) + '</h3><div class="md">' + SL.md(text) + '</div>' : ''; }

    function recordHtml(rec) {
        var st = (STATUS.decision[rec.statusCode] || [rec.statusCode])[0];
        var meta = [st];
        if (rec.decidedDate) meta.push('Decided ' + SL.date(rec.decidedDate) + (rec.decidedByName ? ' by ' + rec.decidedByName : ''));
        else meta.push('Proposed ' + SL.date(rec.createdDate) + (rec.decidedByName ? ' by ' + rec.decidedByName : ''));
        if (rec.supersedesId) meta.push('Replaces ' + numbered(rec.supersedesNumber, rec.supersedesTitle));
        if (rec.supersededById) meta.push('Replaced by ' + numbered(rec.supersededByNumber, rec.supersededByTitle));
        return '<h1>' + esc((rec.number ? num(rec) + '  ' : '') + rec.title) + '</h1><p class="sub">' + esc(meta.join(' | ')) + '</p>' +
            mdBlock('Context and problem', rec.context) + mdBlock('Options considered', rec.options) + mdBlock('Decision', rec.outcome) +
            mdBlock('Consequences', rec.consequences) + mdBlock('Amendments', rec.amendments);
    }

    /** Print in the View: this one decision record, through the Print Menu. */
    function printRecord() {
        if (!mView || mView.kind !== 'decision') return;
        var rec = mView.rec;
        $('printArea').innerHTML = '<div class="sub">' + esc(Page.solution ? Page.solution.name : '') + '</div>' + recordHtml(rec);
        window.Picasso.printThisPage({ selector: '#printArea', title: (Page.solution ? Page.solution.name + ' - ' : '') + (num(rec) || 'Decision'),
            extraCss: window.SolutionReport ? window.SolutionReport.CSS : '' });
    }

    /** Print on the Decisions tab: the Decision Log -- every decision the filter and search show, as a table. */
    async function printLog() {
        var e = EL.decision, status = $(e.status).value, q = $(e.search).value.trim(), rows = [], offset = 0, total = 1;
        SL.status('Building the decision log');
        while (rows.length < total && offset < 5000) {
            var r = await SL.get('/api/solutions/' + Page.id + '/decisions?offset=' + offset + '&pageSize=500' +
                (status ? '&status=' + encodeURIComponent(status) : '') + (q ? '&search=' + encodeURIComponent(q) : ''));
            if (!r || !r.ok || !r.data) break;
            var page = r.data.decisions || [];
            rows = rows.concat(page); total = r.data.total || 0; offset += page.length;
            if (!page.length) break;
        }
        var shown = (FILTERS.decision.filter(function (x) { return x.value === status; })[0] || { label: 'Every decision' }).label;
        $('printArea').innerHTML = '<h1>Decision Log</h1><p class="sub">' + esc((Page.solution ? Page.solution.name + ' | ' : '') + shown +
            (q ? ' | search "' + q + '"' : '') + ' | ' + rows.length + (rows.length === 1 ? ' decision' : ' decisions') + ' | printed ' + SL.date(new Date().toISOString())) + '</p>' +
            (rows.length ? '<table><thead><tr><th>No.</th><th>Decision</th><th>Status</th><th>Decided</th><th>By</th><th>Replaced by</th></tr></thead><tbody>' +
                rows.map(function (d) {
                    return '<tr><td class="nw">' + esc(num(d)) + '</td><td>' + esc(d.title) + '</td><td class="nw">' + esc((STATUS.decision[d.statusCode] || [d.statusCode])[0]) +
                        '</td><td class="nw">' + esc(d.decidedDate ? SL.date(d.decidedDate) : '') + '</td><td>' + esc(d.decidedByName || '') +
                        '</td><td>' + esc(d.supersededById ? numbered(d.supersededByNumber, d.supersededByTitle) : '') + '</td></tr>';
                }).join('') + '</tbody></table>' : '<p>No decisions match.</p>');
        window.Picasso.printThisPage({ selector: '#printArea', title: (Page.solution ? Page.solution.name + ' - ' : '') + 'Decision Log',
            extraCss: window.SolutionReport ? window.SolutionReport.CSS : '' });
        SL.status('Decision log ready');
    }

    // "Still open": what an accepted decision could close, each with a tick, and Close them.
    async function drawOpenLinks(rec) {
        var r = await SL.get('/api/solutions/decisions/' + rec.id + '/open-links');
        if (!mView || mView.rec.id !== rec.id) return;
        var rows = r && r.ok && Array.isArray(r.data) ? r.data : [];
        if (!rows.length) { $('dqViewOpen').innerHTML = ''; return; }
        $('dqViewOpen').innerHTML = '<div class="sl-dq-open" data-testid="dq-open-links">' +
            '<div class="sl-dq-open-head"><strong>Still open</strong> <span class="sl-muted">(linked to this decision)</span></div>' +
            rows.map(function (o) {
                return '<label class="sl-dq-open-row" data-testid="dq-open-row"><input type="checkbox" checked data-open-kind="' + esc(o.kind) + '" data-open-id="' + o.id + '" data-testid="dq-open-check">' +
                    '<span class="sl-kind ' + esc(o.kind) + '">' + (o.kind === 'question' ? 'Question' : 'Item') + '</span>' +
                    '<span class="sl-link-title">' + esc(SL.plain(o.title || '', 160)) + '</span>' +
                    (o.sub && o.kind === 'item' ? '<span class="sl-link-sub">' + esc(o.sub) + '</span>' : '') + '</label>';
            }).join('') +
            '<div class="sl-dq-open-foot"><button type="button" class="sl-btn primary small" id="btnDqSettle" data-testid="dq-settle-btn">Close them</button></div></div>';
        $('btnDqSettle').addEventListener('click', function () { SL.guard($('btnDqSettle'), function () { return settle(rec, rows); }); });
    }

    async function settle(rec, rows) {
        var picked = Array.prototype.filter.call(document.querySelectorAll('[data-open-kind]'), function (b) { return b.checked; }).map(function (b) {
            var id = +b.getAttribute('data-open-id'), kind = b.getAttribute('data-open-kind');
            return rows.filter(function (o) { return o.kind === kind && o.id === id; })[0];
        }).filter(Boolean);
        if (!picked.length) { SL.toast('Tick what this decision closes first.'); return; }
        var q = picked.filter(function (o) { return o.kind === 'question'; }), it = picked.filter(function (o) { return o.kind === 'item'; });
        var lines = picked.map(function (o) { return (o.kind === 'question' ? 'Question: ' : 'Item: ') + SL.plain(o.title, 90); }).join('\n');
        var ok = await window.Picasso.yesNo(
            'The ' + (q.length ? q.length + (q.length === 1 ? ' question is' : ' questions are') + ' marked answered by it' : '') +
            (q.length && it.length ? ', and the ' : '') + (it.length ? it.length + (it.length === 1 ? ' item is' : ' items are') + ' marked done' : '') +
            '. One log entry records it.\n\n' + lines,
            { title: 'Close ' + picked.length + (picked.length === 1 ? ' record' : ' records') + ' with the decision: ' + SL.plain(rec.title, 70) + '?' });
        if (!ok) return;
        var r = await SL.post('/api/solutions/decisions/' + rec.id + '/settle', {
            questionIds: q.map(function (o) { return o.id; }), itemIds: it.map(function (o) { return o.id; }) });
        if (!r || !r.ok || !r.data) { window.Picasso.error(SL.failText(r, 'Nothing could be closed.')); return; }
        showView('decision', r.data.decision);
        refreshList();
        await Page.reload();
    }

    // ---- add / edit / replace -------------------------------------------------------------------

    function memberOptions(blank, keepCode) { return Page.memberOptions(blank, keepCode); }   // Story 5653 (5766: keep an inactive owner)

    /** kind 'question' or 'decision'; id 0 = new; opts: { linkTo: [{kind,id}], supersedes: decision, prefill: {} } */
    async function openEditor(kind, id, opts) {
        opts = opts || {};
        var rec = null;
        if (id) { rec = await fetchRec(kind, id); if (!rec) return; }
        mEdit = { kind: kind, id: id || 0, supersedes: opts.supersedes || null, linkTo: opts.linkTo || [] };
        var pre = opts.prefill || {};
        if (kind === 'question') {
            SL.warn('questionWarn', '');
            $('questionTitleBar').textContent = id ? 'Edit question' : 'New question';
            $('qText').value = rec ? rec.text : (pre.text || '');
            $('qDetail').value = rec ? (rec.detail || '') : (pre.detail || '');
            SL.fillSelect($('qOwner'), memberOptions('Anyone', rec ? rec.ownerCode : null), rec ? (rec.ownerCode || '') : '');
            $('questionContext').textContent = contextLine(opts);
            SL.open('questionOverlay');
            if (window.Picasso.autosizeTextarea) window.Picasso.autosizeTextarea($('qDetail'));
            $('qText').focus();
        } else {
            SL.warn('decisionWarn', '');
            $('decisionTitleBar').textContent = id ? 'Edit decision ' + num(rec) : (opts.supersedes ? 'Replace decision ' + num(opts.supersedes) : 'New decision');
            $('decTitle').value = rec ? rec.title : (pre.title || '');
            $('decContext').value = rec ? (rec.context || '') : (pre.context || '');
            $('decOptions').value = rec ? (rec.options || '') : (pre.options || '');
            $('decOutcome').value = rec ? (rec.outcome || '') : (pre.outcome || '');
            $('decConsequences').value = rec ? (rec.consequences || '') : (pre.consequences || '');
            var statuses = [{ value: 'accepted', label: 'Accepted: it is decided' }, { value: 'proposed', label: 'Proposed: still to be agreed' },
                            { value: 'rejected', label: 'Rejected: decided against, kept so it is not argued again' }];
            SL.fillSelect($('decStatus'), statuses, rec ? (rec.statusCode === 'superseded' ? 'accepted' : rec.statusCode) : 'accepted');
            $('decStatusFld').hidden = !!opts.supersedes || (rec && rec.statusCode === 'superseded');
            $('decisionContext').textContent = contextLine(opts);
            SL.open('decisionOverlay');
            ['decContext', 'decOptions', 'decOutcome', 'decConsequences'].forEach(function (f) { if (window.Picasso.autosizeTextarea) window.Picasso.autosizeTextarea($(f)); });
            $('decTitle').focus();
        }
    }

    function contextLine(opts) {
        if (opts.supersedes) return 'Replaces ' + numbered(opts.supersedes.number, SL.plain(opts.supersedes.title, 140)) + '. The old one is kept, marked replaced.';
        if (opts.linkTo && opts.linkTo.length && opts.linkTitle) return 'Linked to: ' + SL.plain(opts.linkTitle, 140);
        return '';
    }

    async function saveQuestion() {
        var text = $('qText').value.trim();
        if (!text) { SL.warn('questionWarn', 'Write the question.'); $('qText').focus(); return; }
        var body = { text: text, detail: $('qDetail').value, ownerCode: $('qOwner').value };
        var r;
        if (mEdit.id) r = await SL.put('/api/solutions/questions/' + mEdit.id, body);
        else { body.links = mEdit.linkTo; r = await SL.post('/api/solutions/' + Page.id + '/questions', body); }
        if (!r || !r.ok || !r.data) { SL.warn('questionWarn', SL.failText(r, 'The question could not be saved.')); return; }
        SL.close('questionOverlay');
        afterSave('question', r.data);
    }

    async function saveDecision() {
        var title = $('decTitle').value.trim();
        if (!title) { SL.warn('decisionWarn', 'Say what was decided, in a line.'); $('decTitle').focus(); return; }
        var body = { title: title, context: $('decContext').value, options: $('decOptions').value, outcome: $('decOutcome').value,
                     consequences: $('decConsequences').value };
        var r;
        if (mEdit.id) { body.statusCode = $('decStatus').value; r = await SL.put('/api/solutions/decisions/' + mEdit.id, body); }
        else if (mEdit.supersedes) { body.links = mEdit.linkTo; r = await SL.post('/api/solutions/decisions/' + mEdit.supersedes.id + '/supersede', body); }
        else { body.statusCode = $('decStatus').value; body.links = mEdit.linkTo; r = await SL.post('/api/solutions/' + Page.id + '/decisions', body); }
        if (!r || !r.ok || !r.data) { SL.warn('decisionWarn', SL.failText(r, 'The decision could not be saved.')); return; }
        SL.close('decisionOverlay');
        afterSave('decision', r.data);
    }

    async function afterSave(kind, rec) {
        refreshList();
        if (window.SolutionLinks) window.SolutionLinks.refresh();
        // A new decision opens straight away, so what it can close is in front of the reader.
        if (kind === 'decision' || (mView && mView.rec.id === rec.id)) showView(kind, rec);
        await Page.reload();
    }

    async function remove(kind, id) {
        var rec = rowById(kind, id) || (mView && mView.kind === kind && mView.rec.id === id ? mView.rec : null);
        if (!rec) rec = await fetchRec(kind, id);
        if (!rec) return;
        var what = kind === 'question'
            ? 'Its links go with it. A decision that answered it stays.'
            : 'Its links go with it. ' + (rec.answeredCount ? 'The ' + rec.answeredCount + (rec.answeredCount === 1 ? ' question it answered opens' : ' questions it answered open') + ' again. ' : '') +
              (rec.supersedesId ? 'The decision it replaced becomes the current one again. ' : '') + 'Its log entry stays.';
        var ok = await window.Picasso.confirmDelete(what + '\n\n' + (STATUS[kind][rec.statusCode] || [rec.statusCode])[0] + ', ' + SL.date(rec.createdDate) +
            '\n\nThis cannot be undone.', { title: 'Delete ' + (kind === 'question' ? 'Question' : 'Decision') + ': ' + SL.plain(kind === 'question' ? rec.text : rec.title, 80) + '?' });
        if (!ok) return;
        var r = await SL.del('/api/solutions/' + kind + 's/' + id);
        if (!r || !r.ok) { window.Picasso.error(SL.failText(r, 'It could not be deleted.')); return; }
        if (mView && mView.kind === kind && mView.rec.id === id) closeView();
        refreshList();
        await Page.reload();
    }

    async function dropOrReopen() {
        if (!mView || mView.kind !== 'question') return;
        var q = mView.rec, next = q.statusCode === 'open' ? 'dropped' : 'open';
        var ok = await window.Picasso.yesNo(next === 'dropped' ? 'It stays in the list, marked dropped, and you can reopen it.' : 'It goes back on the open list' +
            (q.answeredByTitle ? ', and no longer counts as answered by "' + SL.plain(q.answeredByTitle, 60) + '"' : '') + '.',
            { title: (next === 'dropped' ? 'Drop' : 'Reopen') + ' Question: ' + SL.plain(q.text, 80) + '?' });
        if (!ok) return;
        var r = await SL.post('/api/solutions/questions/' + q.id + '/status', { statusCode: next });
        if (!r || !r.ok || !r.data) { window.Picasso.error(SL.failText(r, 'The question could not be changed.')); return; }
        showView('question', r.data);
        refreshList();
    }

    /** A journal entry becomes a question or a decision, in place (the entry is not changed). */
    async function fromLog(logId, kind) {
        var r = await SL.post('/api/solutions/log/' + logId + '/' + kind, {});
        if (!r || !r.ok || !r.data) { window.Picasso.error(SL.failText(r, 'The log entry could not be made a ' + NOUN[kind][0] + '.')); return null; }
        showView(kind, r.data);
        return r.data;
    }

    // ---- wiring ---------------------------------------------------------------------------------

    function init() {
        $('fDqStatus').addEventListener('change', function () { saveFilter('question'); loadFirst('question'); });
        $('fDqSearch').addEventListener('input', function () { clearTimeout(mTimer); mTimer = setTimeout(function () { saveFilter('question'); loadFirst('question'); }, TYPING_PAUSE_MS); });
        $('fDqSearch').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(mTimer); saveFilter('question'); loadFirst('question'); } });
        $('btnDqAdd').addEventListener('click', function () { openEditor('question', 0); });
        // Story 7054: the Decisions tab's own tool row.
        $('fDecStatus').addEventListener('change', function () { saveFilter('decision'); loadFirst('decision'); });
        $('fDecSearch').addEventListener('input', function () { clearTimeout(mTimer); mTimer = setTimeout(function () { saveFilter('decision'); loadFirst('decision'); }, TYPING_PAUSE_MS); });
        $('fDecSearch').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(mTimer); saveFilter('decision'); loadFirst('decision'); } });
        $('btnDecAdd').addEventListener('click', function () { openEditor('decision', 0); });
        $('btnDecFoldAll').addEventListener('click', foldAllDecisions);
        // The tool row rolls up and stays the way it was left.
        window.Picasso.rollup.attach({ key: 'leo.sl.decisions.tools.collapsed', pane: $('toolbar-decisions'), toggle: $('decToolsToggle') });
        $('dqViewAccept').addEventListener('click', function () { SL.guard($('dqViewAccept'), function () { return moveStatus('accepted'); }); });
        $('dqViewReject').addEventListener('click', function () { SL.guard($('dqViewReject'), function () { return moveStatus('rejected'); }); });
        $('dqViewDeprecate').addEventListener('click', function () { SL.guard($('dqViewDeprecate'), function () { return moveStatus('deprecated'); }); });
        $('dqViewAmend').addEventListener('click', openAmend);
        $('dqViewPrint').addEventListener('click', printRecord);
        $('amendCancel').addEventListener('click', cancelAmend);
        $('amendSave').addEventListener('click', function () { SL.guard($('amendSave'), saveAmend); });

        $('questionCancel').addEventListener('click', function () { SL.close('questionOverlay'); });
        $('questionSave').addEventListener('click', function () { SL.guard($('questionSave'), saveQuestion); });
        $('decisionCancel').addEventListener('click', function () { SL.close('decisionOverlay'); });
        $('decisionSave').addEventListener('click', function () { SL.guard($('decisionSave'), saveDecision); });

        $('dqViewClose').addEventListener('click', closeView);
        $('dqViewEdit').addEventListener('click', function () { if (mView) { var v = mView; closeView(); openEditor(v.kind, v.rec.id); } });
        $('dqViewDelete').addEventListener('click', function () { if (mView) remove(mView.kind, mView.rec.id); });
        $('dqViewDrop').addEventListener('click', function () { SL.guard($('dqViewDrop'), dropOrReopen); });
        $('dqViewSupersede').addEventListener('click', function () {
            if (!mView || mView.kind !== 'decision') return;
            var old = mView.rec; closeView();
            openEditor('decision', 0, { supersedes: old, prefill: { context: old.context || '', options: old.options || '', consequences: old.consequences || '' } });
        });
        $('dqViewAnswer').addEventListener('click', function () {
            if (!mView || mView.kind !== 'question') return;
            var q = mView.rec; closeView();
            openEditor('decision', 0, { linkTo: [{ kind: 'question', id: q.id }], linkTitle: 'Question: ' + q.text, prefill: { context: q.detail || '' } });
        });
        $('dqViewBody').addEventListener('click', function (e) {
            var b = e.target.closest('[data-dq-go]');
            if (b) openRecord(b.getAttribute('data-dq-go'), +b.getAttribute('data-dq-id'));
        });
        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape') return;
            if ($('linkOverlay').classList.contains('open')) return;           // the picker closes first
            if ($('amendOverlay').classList.contains('open')) { cancelAmend(); return; }
            if ($('questionOverlay').classList.contains('open')) SL.close('questionOverlay');
            else if ($('decisionOverlay').classList.contains('open')) SL.close('decisionOverlay');
            else if ($('dqViewOverlay').classList.contains('open')) closeView();
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();

    // Story 7054: the Decisions tab.
    Page.registerTab('decisions', { show: function () { return show('decision'); }, print: printLog });

    window.SolutionDecisions = {
        show: show,
        openQuestion: function (id) { return openRecord('question', id); },
        openDecision: function (id) { return openRecord('decision', id); },
        ask: function (linkTo, linkTitle) { return openEditor('question', 0, { linkTo: linkTo, linkTitle: linkTitle }); },
        decide: function (linkTo, linkTitle) { return openEditor('decision', 0, { linkTo: linkTo, linkTitle: linkTitle }); },
        fromLog: fromLog,
        refresh: refreshList
    };
})();
