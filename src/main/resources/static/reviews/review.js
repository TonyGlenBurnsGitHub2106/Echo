/* Story 7051 (Echo, Story 5653): one review on its own page (reviews/review.html?id=N).
 *
 * Tabs, one kind of thing each:
 *   Rounds    every round (cycle 1, 2, 3 ...), each a fold with its verdict, summary and findings, grouped by how much
 *             they matter. + Start round carries the last round's open findings in. Copy this round puts a round on
 *             the clipboard, formatted, for Teams or an e-mail.
 *   Findings  the cycle: each finding once, with its status in every round it lived through.
 *   Details   the review's own fields.
 *   Links     its links, and the reviews related to it (same subject, same person's work, same area).
 *   Files     its files (Story 7091): Daily Work's Files tab (daily-work-files.js) on Reviews' own doors and tables.
 * The folds are remembered per review; so is the tab.
 */
(function () {
    'use strict';

    var RV = window.RV, esc = RV.esc;
    var KEY_TAB = 'echo.rv.review.tab';
    var mId = +(new URLSearchParams(window.location.search).get('id') || 0);
    var mFlash = +(new URLSearchParams(window.location.search).get('finding') || 0);
    var D = null;   // {review, rounds, findings, links}
    var mOpen = null;   // round id -> open

    function $(id) { return document.getElementById(id); }
    function keyOpen() { return 'echo.rv.rounds.' + mId; }
    function tab() { var on = document.querySelector('[data-tab].on'); return on ? on.getAttribute('data-tab') : 'details'; }
    function lastRound() { return D && D.rounds.length ? D.rounds[D.rounds.length - 1] : null; }
    function findingById(id) { return D.findings.filter(function (f) { return f.id === id; })[0] || null; }
    function roundById(id) { return D.rounds.filter(function (r) { return r.id === id; })[0] || null; }

    function setTab(t) {
        Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
            var on = b.getAttribute('data-tab') === t;
            b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-pane]'), function (p) { p.hidden = p.getAttribute('data-pane') !== t; });
        RV.vsSet(KEY_TAB, t);
        if (t === 'links') drawRelated();
        if (t === 'files' && window.DWFiles && mId) window.DWFiles.show();   // Story 7091: the Files tab draws when it is picked
    }

    // Story 7091: the Files tab's label carries the count
    async function countFiles() {
        var r = await RV.api('GET', '/api/reviews/' + mId + '/files/counts');
        var n = r && r.ok && r.data ? r.data.total || 0 : 0;
        document.querySelector('[data-tab="files"]').textContent = 'Files' + (n ? ' (' + n + ')' : '');
    }

    async function load() {
        var r = await RV.api('GET', '/api/reviews/' + mId);
        if (!r.ok) { $('rvTitle').textContent = 'Review not found'; $('rvRounds').innerHTML = '<div class="dw-empty">' + esc(r.error) + '</div>'; return false; }
        D = r.data;
        if (!mOpen) {
            mOpen = {};
            var saved = null;
            try { saved = JSON.parse(RV.vsGet(keyOpen()) || 'null'); } catch (e) { saved = null; }
            if (Array.isArray(saved)) saved.forEach(function (id) { mOpen[id] = true; });
            else if (lastRound()) mOpen[lastRound().id] = true;   // first visit: the newest round is open
        }
        draw();
        return true;
    }

    function saveOpen() { RV.vsSet(keyOpen(), JSON.stringify(Object.keys(mOpen).filter(function (k) { return mOpen[k]; }).map(Number))); }

    // ---- head --------------------------------------------------------------------------------------------------------
    function drawHead() {
        var x = D.review;
        document.title = RV.num(x) + ' ' + x.title + ' \u2014 Echo';
        $('rvTitle').textContent = RV.num(x) + ' ' + x.title;
        if (window.DWFiles) window.DWFiles.setName(RV.num(x) + ' ' + x.title);   // Story 7091: names the review in the file dialogs
        // Story 7061: the story it counts toward, one tap back to it from any tab
        $('rvStatusLine').innerHTML = RV.statusChip(x.status) +
            (x.dailyWorkEntryId ? ' <a class="rv-story-chip" href="/daily-work/story.html?id=' + x.dailyWorkEntryId + '" data-testid="review-story-chip" title="Open the Daily Work story this review counts toward">W-' +
                x.dailyWorkEntryId + (x.storyTitle ? ' ' + esc(x.storyTitle.length > 40 ? x.storyTitle.slice(0, 40) + '...' : x.storyTitle) : '') + '</a>' : '') +
            ' <span class="dw-chip kind">' + esc(x.kindName) + '</span>' +
            (x.authorName ? ' <span class="dw-chip plain">' + esc(x.authorName) + '</span>' : '') +
            (x.subjectUrl ? ' <a class="rv-subject" href="' + esc(window.DWSheet.hrefFor(x.subjectUrl)) + '" target="_blank" rel="noopener" data-testid="review-subject">' + esc(x.subjectKey || 'The work') + ' &#8599;</a>'
                          : (x.subjectKey ? ' <span class="rv-subject">' + esc(x.subjectKey) + '</span>' : '')) +
            ' <span class="dw-sub">' + x.roundCount + (x.roundCount === 1 ? ' round' : ' rounds') + ', ' + x.openFindings + ' open</span>';
        $('btnCopy').disabled = !lastRound();
    }

    // ---- Rounds ------------------------------------------------------------------------------------------------------
    function findingRow(f, round) {
        var carried = f.status === 'carried';
        return '<div class="rv-f' + (carried ? ' carried' : '') + ' rv-f-' + esc(f.status) + '" data-finding="' + f.id + '" data-testid="finding-' + f.id + '">' +
            // praise needs no answer, so it shows no status while it is "open"
            '<div class="rv-f-head">' + RV.sevChip(f.severity) + (f.severity === 'praise' && f.status === 'open' ? '' : RV.fstatChip(f.status)) +
                (f.location ? '<span class="rv-where">' + esc(f.location) + '</span>' : '') +
                (f.carriedFromId ? '<span class="dw-sub">from round ' + (round.number - 1) + '</span>' : '') +
                '<span class="dw-spacer"></span>' +
                (carried ? '<span class="dw-sub">carried on to round ' + (round.number + 1) + '</span>' :
                    '<span class="rv-f-acts">' +
                        '<button type="button" class="dw-act" data-answer="' + f.id + '" data-testid="finding-answer-' + f.id + '"><span class="dw-act-ico">&#128172;</span>Answer</button>' +
                        '<button type="button" class="dw-act" data-fedit="' + f.id + '" data-testid="finding-edit-' + f.id + '"><span class="dw-act-ico">&#9998;</span>Edit</button>' +
                        '<button type="button" class="dw-act" data-fdel="' + f.id + '" data-testid="finding-delete-' + f.id + '" title="Delete this finding">&#128465;</button>' +
                    '</span>') +
            '</div>' +
            '<div class="rv-what">' + esc(f.what) + '</div>' +
            (f.why ? '<div class="rv-why"><b>Why:</b> ' + esc(f.why) + '</div>' : '') +
            (f.answer ? '<div class="rv-answer"><b>Their answer:</b> ' + esc(f.answer) + '</div>' : '') +
            '</div>';
    }

    function roundCard(r) {
        var open = !!mOpen[r.id], isLast = lastRound() && lastRound().id === r.id;
        var mine = D.findings.filter(function (f) { return f.roundId === r.id; });
        var body = '';
        if (open) {
            body = '<div class="rv-round-body" data-testid="round-body-' + r.number + '">' + (r.summary ? RV.md(r.summary) : '<div class="dw-empty small">No summary.</div>');
            RV.SEV_ORDER.forEach(function (s) {
                var list = mine.filter(function (f) { return f.severity === s; });
                if (list.length) body += '<h4 class="rv-sev-head">' + RV.SEV[s] + ' <span class="dw-sub">(' + list.length + ')</span></h4>' + list.map(function (f) { return findingRow(f, r); }).join('');
            });
            if (!mine.length) body += '<div class="dw-empty small">No findings in this round yet.</div>';
            body += '</div>';
        }
        return '<article class="rv-round' + (open ? ' open' : '') + '" data-round="' + r.id + '" data-testid="round-' + r.number + '">' +
            '<div class="rv-round-head">' +
                '<button type="button" class="rv-fold" data-rfold="' + r.id + '" aria-expanded="' + open + '" data-testid="round-fold-' + r.number + '">' + (open ? '&#9662;' : '&#9656;') + '</button>' +
                '<span class="rv-round-name">Round ' + r.number + '</span>' +
                '<span class="dw-sub">' + esc(RV.day(r.roundDate)) + '</span>' +
                '<span class="rv-verdict rv-v-' + esc(r.verdict || 'none') + '" data-testid="round-verdict-' + r.number + '">' + esc(RV.VERDICT[r.verdict || '']) + '</span>' +
                '<span class="dw-sub">' + r.findingCount + (r.findingCount === 1 ? ' finding' : ' findings') + (r.openCount ? ', ' + r.openCount + ' open' : '') + '</span>' +
                '<span class="dw-spacer"></span>' +
                '<span class="rv-head-acts">' +
                    (isLast ? '<button type="button" class="dw-act" data-fadd="' + r.id + '" data-testid="round-add-finding-' + r.number + '"><span class="dw-act-ico">+</span>Finding</button>' : '') +
                    '<button type="button" class="dw-act" data-redit="' + r.id + '" data-testid="round-edit-' + r.number + '"><span class="dw-act-ico">&#9998;</span>Verdict</button>' +
                    '<button type="button" class="dw-act" data-rcopy="' + r.id + '" data-testid="round-copy-' + r.number + '" title="Copy this round for Teams or an e-mail"><span class="dw-act-ico">&#128203;</span><span>Copy</span></button>' +
                    (isLast ? '<button type="button" class="dw-act" data-rdel="' + r.id + '" data-testid="round-delete-' + r.number + '" title="Delete this round">&#128465;</button>' : '') +
                '</span>' +
            '</div>' + body + '</article>';
    }

    function drawRounds() {
        var n = D.rounds.length;
        $('rvRoundCount').textContent = n ? '(' + n + ')' : '';
        var last = lastRound();
        $('btnStartRound').textContent = last ? '+ Start round ' + (last.number + 1) : '+ Start round 1';
        $('rvRounds').innerHTML = n ? D.rounds.map(roundCard).join('')
            : '<div class="dw-empty" data-testid="rounds-empty">No rounds yet. + Start round 1 begins the review.</div>';
        var all = $('btnRoundsAll');
        all.hidden = n < 2;
        // Story 7127: the Fold All icon, never the words
        var shut = D.rounds.some(function (r) { return !mOpen[r.id]; });
        window.PicassoFoldAll.paint(all, !shut, shut ? 'Open every round' : 'Fold every round');
    }

    // ---- Findings: the cycle ----------------------------------------------------------------------------------------
    function chains() {
        var by = {}, order = [];
        D.findings.forEach(function (f) {
            if (!by[f.originId]) { by[f.originId] = []; order.push(f.originId); }
            by[f.originId].push(f);
        });
        return order.map(function (o) {
            var list = by[o].sort(function (a, b) { return a.roundNumber - b.roundNumber; });
            return { origin: o, list: list, live: list[list.length - 1] };
        });
    }

    function drawCycle() {
        var C = chains(), rounds = D.rounds;
        $('rvCycleCount').textContent = C.length ? '(' + C.length + ')' : '';
        if (!C.length) { $('rvCycle').innerHTML = '<div class="dw-empty">No findings yet.</div>'; return; }
        var head = '<tr><th>How much</th><th>Finding</th>' + rounds.map(function (r) { return '<th class="rv-cyc-r">Round ' + r.number + '</th>'; }).join('') + '</tr>';
        var rows = C.map(function (c) {
            var f = c.live;
            var cells = rounds.map(function (r) {
                var at = c.list.filter(function (x) { return x.roundId === r.id; })[0];
                return '<td class="rv-cyc-r">' + (at ? RV.fstatChip(at.status) : '') + '</td>';
            }).join('');
            return '<tr class="rv-cyc-row' + (mFlash === c.origin ? ' flash' : '') + '" data-cycle="' + f.id + '" data-testid="cycle-' + c.origin + '">' +
                '<td>' + RV.sevChip(f.severity) + '</td>' +
                '<td><div class="rv-what">' + (f.location ? '<b>' + esc(f.location) + ':</b> ' : '') + esc(f.what) + '</div>' +
                (f.why ? '<div class="rv-why"><b>Why:</b> ' + esc(f.why) + '</div>' : '') +
                (f.answer ? '<div class="rv-answer"><b>Their answer:</b> ' + esc(f.answer) + '</div>' : '') + '</td>' + cells + '</tr>';
        }).join('');
        $('rvCycle').innerHTML = '<div class="rv-scroll"><table class="rv-table rv-cycle" data-testid="cycle-table"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>';
    }

    // ---- Details, Links, Related ------------------------------------------------------------------------------------
    function drawDetails() {
        var x = D.review;
        function row(label, html) { return '<dt>' + label + '</dt>' + (html ? '<dd>' + html + '</dd>' : '<dd class="none">None</dd>'); }
        $('rvDetails').innerHTML =
            row('Review', RV.num(x) + ' ' + esc(x.title)) +
            row('Status', esc(RV.RSTAT[x.status]) + (x.closedDate ? ', closed ' + esc(RV.day(x.closedDate)) : '')) +
            row('Kind', esc(x.kindName)) +
            row('Whose work', esc(x.authorName || '')) +
            row('Team', esc(x.teamName || '')) +
            row('Second reviewer', esc(x.secondReviewerName || '')) +
            row('Subject key', esc(x.subjectKey || '')) +
            row('Link to the work', x.subjectUrl ? '<a href="' + esc(window.DWSheet.hrefFor(x.subjectUrl)) + '" target="_blank" rel="noopener">' + esc(x.subjectUrl) + '</a>' : '') +
            row('Daily Work story', x.dailyWorkEntryId ? '<a href="/daily-work/story.html?id=' + x.dailyWorkEntryId + '" data-testid="review-story-link">W-' + x.dailyWorkEntryId + ' ' + esc(x.storyTitle || '') + '</a>' : '') +
            row('Description', x.description ? RV.md(x.description) : '') +
            row('Started', esc(RV.day(x.createdDate)) + (x.createdBy ? ' by ' + esc(x.createdBy) : ''));
    }

    function drawLinks() {
        var L = D.links;
        $('rvLinkCount').textContent = L.length ? '(' + L.length + ')' : '';
        $('rvLinks').innerHTML = L.length ? L.map(function (l) {
            return '<div class="rv-link" data-testid="review-link-' + l.id + '"><a href="' + esc(window.DWSheet.hrefFor(l.url)) + '" target="_blank" rel="noopener">' + esc(l.name || l.url) + '</a>' +
                (l.name ? ' <span class="dw-sub">' + esc(l.url) + '</span>' : '') +
                ' <button type="button" class="dw-act" data-ldel="' + l.id + '" title="Take this link off" data-testid="review-link-delete-' + l.id + '">&#128465;</button></div>';
        }).join('') : '<div class="dw-empty small">No links yet.</div>';
    }

    async function drawRelated() {
        if (!D) return;
        var r = await RV.api('GET', '/api/reviews/' + mId + '/related');
        var list = r.ok ? r.data || [] : [];
        $('rvRelated').innerHTML = list.length ? list.map(function (x) {
            return '<div class="rv-rel" data-testid="related-' + x.id + '"><a href="review.html?id=' + x.id + '">R-' + x.id + ' ' + esc(x.title) + '</a> ' +
                RV.statusChip(x.status) + ' <span class="dw-sub">' + esc(x.reason) + (x.authorName ? ', ' + esc(x.authorName) : '') + '</span></div>';
        }).join('') : '<div class="dw-empty small">' + (r.ok ? 'Nothing related yet.' : esc(r.error)) + '</div>';
    }

    function draw() {
        drawHead(); drawRounds(); drawCycle(); drawDetails(); drawLinks();
        if (tab() === 'links') drawRelated();
        if (mFlash) {
            var row = document.querySelector('[data-cycle].flash');
            if (row) row.scrollIntoView({ block: 'center' });
        }
    }

    // ---- actions -----------------------------------------------------------------------------------------------------
    function reload() { var s = $('rvBody').scrollTop; return load().then(function () { $('rvBody').scrollTop = s; }); }

    function startRound() {
        var last = lastRound();
        if (last && !last.verdict) {
            window.Picasso.message('Round ' + last.number + ' has no verdict yet. Give it one (Verdict on the round) before starting round ' + (last.number + 1) + '.', { title: 'Start round' });
            return;
        }
        var carry = last ? D.findings.filter(function (f) { return f.roundId === last.id && f.severity !== 'praise' && (f.status === 'open' || f.status === 'disputed'); }).length : 0;
        window.DWSheet.open({
            badge: 'Round ' + (last ? last.number + 1 : 1),
            title: 'Start round ' + (last ? last.number + 1 : 1) + ' of ' + RV.num(D.review),
            saveLabel: 'Start round',
            html: '<label class="dw-nm-label" for="rvSRDay">Day</label>' +
                '<input type="date" id="rvSRDay" class="dw-nm-date" data-testid="start-round-day" value="' + RV.iso(new Date()) + '">' +
                '<div class="rv-hint" data-testid="start-round-carry">' + (last ? (carry ? carry + (carry === 1 ? ' open finding' : ' open findings') + ' from round ' + last.number + ' will come with it.' : 'Nothing is open from round ' + last.number + '.') : 'The summary starts from the ' + esc(D.review.kindName) + ' template.') + '</div>',
            onSave: async function (sh, warn) {
                var r = await RV.api('POST', '/api/reviews/' + mId + '/rounds', { roundDate: sh.querySelector('#rvSRDay').value });
                if (!r.ok) { warn(r.error); return false; }
                D = r.data;
                var nr = lastRound();
                if (nr) { mOpen[nr.id] = true; saveOpen(); }
                await reload();
                return true;
            }
        });
    }

    function setStatus() {
        var x = D.review;
        window.DWSheet.open({
            badge: 'Status', title: RV.num(x) + ' ' + x.title,
            html: '<label class="dw-nm-label" for="rvSt">Status</label><select id="rvSt" data-testid="review-status-pick">' +
                Object.keys(RV.RSTAT).map(function (k) { return '<option value="' + k + '"' + (x.status === k ? ' selected' : '') + '>' + RV.RSTAT[k] + '</option>'; }).join('') +
                '</select><div class="rv-hint">A round\'s verdict sets this on its own. Close the review when it is finished.</div>',
            onSave: async function (sh, warn) {
                var r = await RV.api('PUT', '/api/reviews/' + mId + '/status', { status: sh.querySelector('#rvSt').value });
                if (!r.ok) { warn(r.error); return false; }
                await reload();
                return true;
            }
        });
    }

    async function deleteReview() {
        var x = D.review;
        var first = await window.Picasso.confirmDelete('Delete review: ' + RV.num(x) + ' ' + x.title + '?\n\n' +
            'Its ' + x.roundCount + (x.roundCount === 1 ? ' round' : ' rounds') + ', ' + D.findings.length + ' findings and ' + D.links.length +
            ' links go with it' + (window.DWFiles && window.DWFiles.total() ? ', and its ' + window.DWFiles.total() + (window.DWFiles.total() === 1 ? ' file' : ' files') + ' (moved to the trash folder)' : '') +   // Story 7091
            '. Notes it left on a Daily Work story stay there.\n\nThis cannot be undone.');
        if (!first) return;
        var second = await window.Picasso.confirmDelete('Are you sure? ' + RV.num(x) + ' and everything in it will be gone.');
        if (!second) return;
        var r = await RV.api('DELETE', '/api/reviews/' + mId);
        if (!r.ok) { window.Picasso.error(r.error); return; }
        window.location.href = 'reviews.html';
    }

    function addLink() {
        window.DWSheet.open({
            badge: 'Link', title: 'Add a link to ' + RV.num(D.review),
            html: '<label class="dw-nm-label" for="rvLName">Name</label>' +
                '<input type="text" id="rvLName" class="dw-nm-input" maxlength="200" autocomplete="off" data-testid="review-link-name" placeholder="The PR, the ticket, the build">' +
                '<label class="dw-nm-label" for="rvLUrl">Address</label>' +
                '<input type="text" id="rvLUrl" class="dw-nm-input" maxlength="1000" autocomplete="off" data-testid="review-link-url" placeholder="https://...">',
            onSave: async function (sh, warn) {
                var url = sh.querySelector('#rvLUrl').value.trim();
                if (!url) { warn('Give the link its address.'); return false; }
                var r = await RV.api('POST', '/api/reviews/' + mId + '/links', { url: url, name: sh.querySelector('#rvLName').value.trim() });
                if (!r.ok) { warn(r.error); return false; }
                await reload();
                return true;
            }
        });
    }

    async function print() {
        var t = tab(), x = D.review, html;
        if (t === 'rounds') html = D.rounds.length ? D.rounds.map(function (r) { return RV.roundHtml(x, r, D.findings); }).join('<hr>') : '<p>No rounds yet.</p>';
        else if (t === 'findings') html = '<h3>' + esc(RV.num(x) + ' ' + x.title) + ': the cycle</h3>' + $('rvCycle').innerHTML;
        else if (t === 'files') html = await filesPrintHtml(x);   // Story 7091
        else if (t === 'details') html = '<h3>' + esc(RV.num(x) + ' ' + x.title) + '</h3><dl class="st-details">' + $('rvDetails').innerHTML + '</dl>';
        else html = '<h3>' + esc(RV.num(x) + ' ' + x.title) + ': links</h3>' + D.links.map(function (l) { return '<p>' + esc(l.name || '') + ' ' + esc(l.url) + '</p>'; }).join('') + '<h4>Related reviews</h4>' + $('rvRelated').innerHTML;
        $('rvPrint').innerHTML = '<div class="rv-printed">' + html + '</div>';
        window.Picasso.printThisPage({ selector: '#rvPrint', title: RV.num(x) + ' ' + x.title + (t === 'rounds' ? '' : ' - ' + t.charAt(0).toUpperCase() + t.slice(1)) });
    }

    // Story 7091: the Files tab prints the review's files as a table
    async function filesPrintHtml(x) {
        var r = await RV.api('GET', '/api/reviews/' + mId + '/files');
        var rows = (r && r.ok && r.data) || [];
        var kb = function (b) { return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; };
        return '<h3>' + esc(RV.num(x) + ' ' + x.title) + ': files</h3><p>' + rows.length + (rows.length === 1 ? ' file' : ' files') + '</p>' +
            (rows.length ? '<table class="rv-print-files"><thead><tr><th>Title</th><th>File</th><th>Size</th><th>Added</th></tr></thead><tbody>' +
                rows.map(function (f) {
                    return '<tr><td>' + esc(f.title) + '</td><td>' + esc(f.originalFileName) + '</td><td>' + kb(f.sizeBytes || 0) + '</td><td>' +
                        esc(String(f.createdDate || '').slice(0, 10)) + '</td></tr>';
                }).join('') + '</tbody></table>' : '');
    }

    async function onClick(e) {
        var b;
        if ((b = e.target.closest('[data-rfold]'))) { var id = +b.getAttribute('data-rfold'); mOpen[id] = !mOpen[id]; saveOpen(); drawRounds(); return; }
        if ((b = e.target.closest('[data-fadd]'))) { RV.editFinding(null, roundById(+b.getAttribute('data-fadd')), reload); return; }
        if ((b = e.target.closest('[data-redit]'))) { RV.editRound(roundById(+b.getAttribute('data-redit')), D.review, reload); return; }
        if ((b = e.target.closest('[data-rcopy]'))) { RV.copyRound(D.review, roundById(+b.getAttribute('data-rcopy')), D.findings, b); return; }
        if ((b = e.target.closest('[data-rdel]'))) {
            var r = roundById(+b.getAttribute('data-rdel'));
            var n = D.findings.filter(function (f) { return f.roundId === r.id; }).length;
            if (!(await window.Picasso.confirmDelete('Delete round ' + r.number + ' of ' + RV.num(D.review) + '?\n\nIts ' + n + (n === 1 ? ' finding goes' : ' findings go') +
                ' with it, and the findings it carried in go back to round ' + (r.number - 1) + '. Its note on the Daily Work story goes too.\n\nThis cannot be undone.'))) return;
            var res = await RV.api('DELETE', '/api/reviews/rounds/' + r.id);
            if (!res.ok) { window.Picasso.error(res.error); return; }
            await reload(); return;
        }
        if ((b = e.target.closest('[data-answer]'))) { RV.answerFinding(findingById(+b.getAttribute('data-answer')), reload); return; }
        if ((b = e.target.closest('[data-fedit]'))) { var f = findingById(+b.getAttribute('data-fedit')); RV.editFinding(f, roundById(f.roundId), reload); return; }
        if ((b = e.target.closest('[data-fdel]'))) {
            var fd = findingById(+b.getAttribute('data-fdel'));
            if (!(await window.Picasso.confirmDelete('Delete finding: ' + String(fd.what).split(/\r?\n/)[0].slice(0, 100) + '?\n\nThis cannot be undone.'))) return;
            var rd = await RV.api('DELETE', '/api/reviews/findings/' + fd.id);
            if (!rd.ok) { window.Picasso.error(rd.error); return; }
            await reload(); return;
        }
        if ((b = e.target.closest('[data-cycle]'))) { RV.answerFinding(findingById(+b.getAttribute('data-cycle')), reload); return; }
        if ((b = e.target.closest('[data-ldel]'))) {
            var l = D.links.filter(function (x) { return x.id === +b.getAttribute('data-ldel'); })[0];
            if (!(await window.Picasso.confirmDelete('Take the link off: ' + (l.name || l.url) + '?'))) return;
            var rl = await RV.api('DELETE', '/api/reviews/links/' + l.id);
            if (!rl.ok) { window.Picasso.error(rl.error); return; }
            await reload();
        }
    }

    (async function () {
        var t = await window.LWAuth.ensureAuth();
        if (!t) return;
        if (window.PicassoViewState && window.PicassoViewState.sync) { try { await window.PicassoViewState.sync('echo.'); } catch (e) { /* the cache will do */ } }
        if (window.PicassoCrumbs) window.PicassoCrumbs.render($('rvCrumbs'), [
            { label: 'Echo', href: '/', testid: 'review-crumb-echo' },
            { label: 'Reviews', href: '/reviews/reviews.html', testid: 'review-crumb-reviews' }
        ], { page: 'reviews.review', stubBefore: '#rvTitle' });
        Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
            b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
        });
        $('rvBody').addEventListener('click', onClick);
        $('btnStartRound').addEventListener('click', startRound);
        $('btnRoundsAll').addEventListener('click', function () {
            var anyShut = D.rounds.some(function (r) { return !mOpen[r.id]; });
            D.rounds.forEach(function (r) { mOpen[r.id] = anyShut; });
            saveOpen(); drawRounds();
        });
        var edit = function () { RV.editReview(D.review, reload); };
        $('btnEdit').addEventListener('click', edit);
        $('btnEdit2').addEventListener('click', edit);
        $('btnCopy').addEventListener('click', function () { var r = lastRound(); if (r) RV.copyRound(D.review, r, D.findings, this); });
        $('btnSetStatus').addEventListener('click', setStatus);
        $('btnDelete').addEventListener('click', deleteReview);
        $('btnAddLink').addEventListener('click', addLink);
        $('btnPrint').addEventListener('click', function (e) { e.preventDefault(); print(); });
        // Story 7091: the Files tab (Daily Work's Files tab on Reviews' own doors and tables)
        if (window.DWFiles && mId) {
            window.DWFilesHost = { reload: function () { countFiles(); return Promise.resolve(); } };
            window.DWFiles.init();
            countFiles();
            // Ctrl+V with a picture on the clipboard, anywhere but a box being typed in, saves it to the review's Files
            document.addEventListener('paste', function (e) {
                var tg = e.target, typing = tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || ''));
                if (typing || !window.DWFiles.pasteEvent) return;
                if (window.DWSheet && window.DWSheet.isOpen && window.DWSheet.isOpen()) return;
                var has = e.clipboardData && Array.prototype.some.call(e.clipboardData.items || [], function (it) { return it.kind === 'file' && /^image\//.test(it.type); });
                if (!has) return;
                setTab('files');
                window.DWFiles.pasteEvent(e);
            });
        }
        // Story 7057 (Tony: "after I open it, the Details tab should be first"): a review opens on Details, or on Findings
        // when it was opened to show one finding. The last tab is no longer carried from one review to the next.
        setTab(mFlash ? 'findings' : 'details');
        if (!mId) { $('rvTitle').textContent = 'No review named'; return; }
        await load();
    })();
})();
