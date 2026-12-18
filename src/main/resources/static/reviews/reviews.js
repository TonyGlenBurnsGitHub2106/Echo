/* Story 7051 (Echo, Story 5653): the Reviews page. Tabs: Reviews (the list), Findings (why did I ask for X, across every
 * review) and Reports (Reviews by person, Open findings, Why I asked by area). The filters sit under the header's
 * roll-up and are remembered; so are the tab and which review cards are open. A review opens on its own page
 * (review.html?id=N). New review and Edit are ONE sepia modal (RV.editReview).
 */
(function () {
    'use strict';

    var KEY_TAB = 'echo.rv.list.tab', KEY_FILTERS = 'echo.rv.list.filters', KEY_OPEN = 'echo.rv.list.open', KEY_TOOLS = 'echo.rv.rollup.head';   // Story 7057: a new key, so the filters start rolled up once for everyone
    var RV = window.RV, esc = RV.esc;
    var mReviews = [], mFindings = [], mReport = 'person', mOpen = {}, mTimer = 0, mLoaded = {};

    function $(id) { return document.getElementById(id); }
    function tab() { var on = document.querySelector('[data-tab].on'); return on ? on.getAttribute('data-tab') : 'reviews'; }

    function filters() {
        return { q: $('rvSearch').value.trim(), status: $('rvStatus').value || 'active', person: $('rvPerson').value || '',
                 kind: $('rvKindF').value || '', sev: $('rvSev').value === 'any' ? '' : $('rvSev').value, fOpen: !!mFOpen };
    }
    var mFOpen = true;   // the Findings tab: only open ones (open or disputed), or every live finding
    function saveFilters() { RV.vsSet(KEY_FILTERS, JSON.stringify(filters())); }

    // Story 7057 (Tony, 2026-12-10: "reviews needs full header rollup. The filters alone take up half the page."): the
    // filters start rolled up, and the Filters button says what they are set to, so a rolled-up filter is never a surprise.
    function paintToolsSummary() {
        var f = filters(), bits = [($('rvStatus').selectedOptions[0] || {}).text || 'Active'];
        if (f.q) bits.push('""' + (f.q.length > 24 ? f.q.slice(0, 24) + '...' : f.q) + '""');
        if (f.person) bits.push(($('rvPerson').selectedOptions[0] || {}).text);
        if (f.kind) bits.push(($('rvKindF').selectedOptions[0] || {}).text);
        if (f.sev) bits.push(($('rvSev').selectedOptions[0] || {}).text);
        $('rvToolsSum').textContent = 'Filters: ' + bits.join(', ');
        $('btnTools').title = 'Show or hide the filters (' + bits.join(', ') + ')';
    }
    function refresh(sel) { if (window.PicassoSelect && window.PicassoSelect.refresh) window.PicassoSelect.refresh(sel); }

    function setTab(t) {
        Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
            var on = b.getAttribute('data-tab') === t;
            b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-pane]'), function (p) { p.hidden = p.getAttribute('data-pane') !== t; });
        RV.vsSet(KEY_TAB, t);
        $('statusBar').textContent = 'Echo | Reviews | ' + t.charAt(0).toUpperCase() + t.slice(1);
        load();
    }

    async function load() {
        var t = tab();
        if (t === 'reviews') return loadReviews();
        if (t === 'findings') return loadFindings();
        return drawReport();
    }

    // ---- Reviews ---------------------------------------------------------------------------------------------------
    async function loadReviews() {
        var f = filters();
        var url = '/api/reviews?status=' + encodeURIComponent(f.status) + (f.q ? '&q=' + encodeURIComponent(f.q) : '') +
            (f.person ? '&contactId=' + f.person : '') + (f.kind ? '&kindId=' + f.kind : '');
        var r = await RV.api('GET', url);
        if (!r.ok) { $('rvList').innerHTML = '<div class="dw-empty">' + esc(r.error) + '</div>'; return; }
        mReviews = r.data || [];
        drawReviews();
    }

    function reviewCard(x) {
        var open = !!mOpen[x.id];
        var counts = x.roundCount + (x.roundCount === 1 ? ' round' : ' rounds') +
            (x.openFindings ? ', <b>' + x.openFindings + ' open</b>' + (x.openMust ? ' (' + x.openMust + ' must fix)' : '') : (x.findingCount ? ', all handled' : ''));
        return '<article class="rv-card' + (open ? ' open' : '') + '" data-review="' + x.id + '" data-testid="review-card-' + x.id + '">' +
            '<div class="rv-card-head">' +
                '<button type="button" class="rv-fold" data-fold="' + x.id + '" aria-expanded="' + open + '" title="' + (open ? 'Fold' : 'Open') + '" data-testid="review-fold-' + x.id + '">' + (open ? '&#9662;' : '&#9656;') + '</button>' +
                '<span class="rv-num">' + RV.num(x) + '</span>' +
                '<a class="rv-title" href="review.html?id=' + x.id + '" data-testid="review-link-' + x.id + '">' + esc(x.title) + '</a>' +
                RV.statusChip(x.status) +
                '<span class="dw-chip kind">' + esc(x.kindName) + '</span>' +
                (x.authorName ? '<span class="dw-chip plain">' + esc(x.authorName) + '</span>' : '') +
                '<span class="rv-counts">' + counts + '</span>' +
                '<span class="dw-spacer"></span>' +
                '<span class="rv-head-acts">' +
                    '<a class="dw-act" href="review.html?id=' + x.id + '" data-testid="review-open-' + x.id + '"><span class="dw-act-ico">&#8599;</span>Open</a>' +
                    '<button type="button" class="dw-act" data-edit="' + x.id + '" data-testid="review-edit-' + x.id + '"><span class="dw-act-ico">&#9998;</span>Edit</button>' +
                '</span>' +
            '</div>' +
            (open ? '<div class="rv-card-body" data-testid="review-body-' + x.id + '">' +
                '<dl class="st-details">' +
                    (x.subjectKey || x.subjectUrl ? '<dt>Subject</dt><dd>' + (x.subjectUrl ? '<a href="' + esc(window.DWSheet.hrefFor(x.subjectUrl)) + '" target="_blank" rel="noopener">' + esc(x.subjectKey || x.subjectUrl) + '</a>' : esc(x.subjectKey)) + '</dd>' : '') +
                    (x.teamName ? '<dt>Team</dt><dd>' + esc(x.teamName) + '</dd>' : '') +
                    (x.secondReviewerName ? '<dt>Second reviewer</dt><dd>' + esc(x.secondReviewerName) + '</dd>' : '') +
                    (x.lastRoundNumber ? '<dt>Last round</dt><dd>Round ' + x.lastRoundNumber + ', ' + esc(RV.day(x.lastRoundDate)) + ', ' + esc(RV.VERDICT[x.lastVerdict || '']) + '</dd>' : '<dt>Rounds</dt><dd class="none">None yet</dd>') +
                    (x.dailyWorkEntryId ? '<dt>Daily Work</dt><dd><a href="/daily-work/story.html?id=' + x.dailyWorkEntryId + '">W-' + x.dailyWorkEntryId + ' ' + esc(x.storyTitle || '') + '</a></dd>' : '') +
                '</dl>' + (x.description ? RV.md(x.description) : '') +
            '</div>' : '') +
            '</article>';
    }

    function drawReviews() {
        var n = mReviews.length;
        $('rvCount').textContent = n ? n + (n === 1 ? ' review' : ' reviews') : '';
        $('rvList').innerHTML = n ? mReviews.map(reviewCard).join('')
            : '<div class="dw-empty" data-testid="reviews-empty">No reviews match. + New review starts one.</div>';
        var fa = $('btnFoldAll');
        fa.hidden = n < 2;
        var anyShut = mReviews.some(function (x) { return !mOpen[x.id]; });
        // Story 7127: the Fold All icon, never the words
        window.PicassoFoldAll.paint(fa, !anyShut, anyShut ? 'Open every review' : 'Fold every review');
    }

    function saveOpen() { RV.vsSet(KEY_OPEN, JSON.stringify(Object.keys(mOpen).filter(function (k) { return mOpen[k]; }).map(Number))); }

    // ---- Findings: why did I ask for X ------------------------------------------------------------------------------
    async function loadFindings() {
        var f = filters();
        var url = '/api/reviews/findings?status=' + (mFOpen ? 'open' : 'live') + (f.q ? '&q=' + encodeURIComponent(f.q) : '') +
            (f.sev ? '&severity=' + f.sev : '') + (f.person ? '&contactId=' + f.person : '');
        var r = await RV.api('GET', url);
        if (!r.ok) { $('rvFindings').innerHTML = '<div class="dw-empty">' + esc(r.error) + '</div>'; return; }
        mFindings = r.data || [];
        drawFindings();
    }

    function findingHit(h) {
        return '<div class="rv-hit" data-testid="finding-hit-' + h.id + '">' +
            '<div class="rv-hit-head">' + RV.sevChip(h.severity) + RV.fstatChip(h.status) +
                '<a class="rv-hit-review" href="review.html?id=' + h.reviewId + '&finding=' + h.originId + '">R-' + h.reviewId + ' ' + esc(h.reviewTitle) + '</a>' +
                '<span class="dw-sub">round ' + h.roundNumber + (h.firstRoundNumber && h.firstRoundNumber !== h.roundNumber ? ' (asked in round ' + h.firstRoundNumber + ')' : '') +
                ', ' + esc(RV.day(h.roundDate)) + (h.authorName ? ', ' + esc(h.authorName) : '') + '</span>' +
            '</div>' +
            (h.location ? '<div class="rv-where">' + esc(h.location) + '</div>' : '') +
            '<div class="rv-what">' + esc(h.what) + '</div>' +
            (h.why ? '<div class="rv-why"><b>Why:</b> ' + esc(h.why) + '</div>' : '<div class="rv-why none">No reason written.</div>') +
            (h.answer ? '<div class="rv-answer"><b>Their answer:</b> ' + esc(h.answer) + '</div>' : '') +
            '</div>';
    }

    function drawFindings() {
        var n = mFindings.length;
        $('rvFCount').innerHTML = (n ? n + (n === 1 ? ' finding' : ' findings') : 'No findings') +
            ' <button type="button" class="dw-btn rv-small' + (mFOpen ? ' on' : '') + '" id="btnFOpen" data-testid="findings-only-open">' + (mFOpen ? 'Only open' : 'Every finding') + '</button>';
        $('rvFindings').innerHTML = n ? mFindings.map(findingHit).join('') : '<div class="dw-empty" data-testid="findings-empty">Nothing matches.</div>';
        $('btnFOpen').addEventListener('click', function () { mFOpen = !mFOpen; saveFilters(); loadFindings(); });
    }

    // ---- Reports ---------------------------------------------------------------------------------------------------
    async function reportHtml(kind) {
        var f = filters();
        if (kind === 'person') {
            var r = await RV.api('GET', '/api/reviews?status=all&top=2000' + (f.kind ? '&kindId=' + f.kind : '') + (f.person ? '&contactId=' + f.person : ''));
            if (!r.ok) return '<div class="dw-empty">' + esc(r.error) + '</div>';
            var by = {};
            (r.data || []).forEach(function (x) {
                var k = x.authorName || '(nobody named)';
                var g = by[k] = by[k] || { name: k, reviews: 0, active: 0, rounds: 0, findings: 0, open: 0, must: 0, approved: 0 };
                g.reviews++; g.rounds += x.roundCount; g.findings += x.findingCount; g.open += x.openFindings; g.must += x.openMust;
                if (x.status !== 'closed') g.active++;
                if (x.status === 'approved') g.approved++;
            });
            var rows = Object.keys(by).sort().map(function (k) { return by[k]; });
            if (!rows.length) return '<div class="dw-empty">No reviews yet.</div>';
            return '<h2 class="rv-rep-title">Reviews by person</h2><p class="dw-sub">' + rows.length + (rows.length === 1 ? ' person, ' : ' people, ') + (r.data || []).length + ' reviews.</p>' +
                '<table class="rv-table" data-testid="report-person-table"><thead><tr><th>Whose work</th><th>Reviews</th><th>Active</th><th>Approved</th><th>Rounds</th><th>Rounds per review</th><th>Findings</th><th>Open</th><th>Must fix open</th></tr></thead><tbody>' +
                rows.map(function (g) {
                    return '<tr><td>' + esc(g.name) + '</td><td>' + g.reviews + '</td><td>' + g.active + '</td><td>' + g.approved + '</td><td>' + g.rounds +
                        '</td><td>' + (g.reviews ? (g.rounds / g.reviews).toFixed(1) : '') + '</td><td>' + g.findings + '</td><td>' + g.open + '</td><td>' + g.must + '</td></tr>';
                }).join('') + '</tbody></table>';
        }
        var status = kind === 'open' ? 'open' : 'live';
        var r2 = await RV.api('GET', '/api/reviews/findings?status=' + status + '&top=2000' + (f.person ? '&contactId=' + f.person : '') + (f.sev ? '&severity=' + f.sev : ''));
        if (!r2.ok) return '<div class="dw-empty">' + esc(r2.error) + '</div>';
        var list = r2.data || [];
        if (!list.length) return '<div class="dw-empty">' + (kind === 'open' ? 'No open findings.' : 'No findings yet.') + '</div>';
        var groups = {}, order = [];
        list.forEach(function (h) {
            var k = kind === 'open' ? 'R-' + h.reviewId + ' ' + h.reviewTitle : (h.location || '(no area named)');
            if (!groups[k]) { groups[k] = []; order.push(k); }
            groups[k].push(h);
        });
        if (kind === 'why') order.sort();
        var title = kind === 'open' ? 'Open findings' : 'Why I asked, by area';
        return '<h2 class="rv-rep-title">' + title + '</h2><p class="dw-sub">' + list.length + ' findings in ' + order.length + (kind === 'open' ? ' reviews.' : ' areas.') + '</p>' +
            order.map(function (k) {
                return '<h3 class="rv-rep-group">' + esc(k) + ' <span class="dw-sub">(' + groups[k].length + ')</span></h3>' +
                    '<table class="rv-table"><thead><tr><th>How much</th>' + (kind === 'open' ? '<th>Where</th>' : '<th>Review</th>') +
                    '<th>What</th><th>Why</th><th>Round</th><th>Status</th></tr></thead><tbody>' +
                    groups[k].map(function (h) {
                        return '<tr><td>' + esc(RV.SEV[h.severity]) + '</td><td>' + (kind === 'open' ? esc(h.location || '') : 'R-' + h.reviewId + ' ' + esc(h.reviewTitle)) +
                            '</td><td>' + esc(h.what) + '</td><td>' + esc(h.why || '') + '</td><td>' + h.roundNumber + ', ' + esc(RV.day(h.roundDate)) +
                            '</td><td>' + esc(RV.FSTAT[h.status]) + '</td></tr>';
                    }).join('') + '</tbody></table>';
            }).join('');
    }

    async function drawReport() {
        Array.prototype.forEach.call(document.querySelectorAll('[data-report]'), function (b) { b.classList.toggle('on', b.getAttribute('data-report') === mReport); });
        $('rvReport').innerHTML = '<div class="dw-empty">Working...</div>';
        $('rvReport').innerHTML = await reportHtml(mReport);
    }

    // ---- Print: exactly what the tab shows -------------------------------------------------------------------------
    async function print() {
        var t = tab(), f = filters(), html, title;
        var said = [];
        if (f.q) said.push('Search: ' + f.q);
        if (f.person) said.push('Person: ' + ($('rvPerson').selectedOptions[0] || {}).text);
        if (f.kind) said.push('Kind: ' + ($('rvKindF').selectedOptions[0] || {}).text);
        if (t === 'reviews') {
            said.unshift('Showing: ' + ($('rvStatus').selectedOptions[0] || {}).text);
            title = 'Reviews';
            html = '<h2>Reviews</h2><p>' + esc(said.join(' | ')) + '. ' + mReviews.length + ' reviews.</p>' +
                '<table class="rv-table"><thead><tr><th>Review</th><th>Title</th><th>Status</th><th>Kind</th><th>Whose work</th><th>Subject</th><th>Rounds</th><th>Open findings</th><th>Last round</th></tr></thead><tbody>' +
                mReviews.map(function (x) {
                    return '<tr><td>' + RV.num(x) + '</td><td>' + esc(x.title) + '</td><td>' + esc(RV.RSTAT[x.status]) + '</td><td>' + esc(x.kindName) +
                        '</td><td>' + esc(x.authorName || '') + '</td><td>' + esc(x.subjectKey || '') + '</td><td>' + x.roundCount + '</td><td>' + x.openFindings +
                        '</td><td>' + (x.lastRoundNumber ? x.lastRoundNumber + ', ' + esc(RV.day(x.lastRoundDate)) + ', ' + esc(RV.VERDICT[x.lastVerdict || '']) : '') + '</td></tr>';
                }).join('') + '</tbody></table>';
        } else if (t === 'findings') {
            if (f.sev) said.push('Severity: ' + RV.SEV[f.sev]);
            said.unshift(mFOpen ? 'Only open findings' : 'Every finding');
            title = 'Review findings';
            html = '<h2>Review findings</h2><p>' + esc(said.join(' | ')) + '. ' + mFindings.length + ' findings.</p>' + mFindings.map(findingHit).join('');
        } else {
            title = ({ person: 'Reviews by person', open: 'Open findings', why: 'Why I asked, by area' })[mReport];
            html = (said.length ? '<p>' + esc(said.join(' | ')) + '</p>' : '') + await reportHtml(mReport);
        }
        $('rvPrint').innerHTML = '<div class="rv-printed">' + html + '</div>';
        window.Picasso.printThisPage({ selector: '#rvPrint', title: title });
    }

    // ---- start -----------------------------------------------------------------------------------------------------
    async function fillPickers() {
        var L = await RV.lookups(), K = await RV.kinds();
        $('rvPerson').innerHTML = '<option value="">Anyone</option>' + (L.contacts || []).map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + '</option>'; }).join('');
        $('rvKindF').innerHTML = '<option value="">Any kind</option>' + K.map(function (k) { return '<option value="' + k.id + '">' + esc(k.name) + '</option>'; }).join('');
    }

    function later() { paintToolsSummary(); clearTimeout(mTimer); mTimer = setTimeout(function () { saveFilters(); load(); }, 300); }

    (async function () {
        var t = await window.LWAuth.ensureAuth();
        if (!t) return;
        if (window.PicassoViewState && window.PicassoViewState.sync) { try { await window.PicassoViewState.sync('echo.'); } catch (e) { /* the cache will do */ } }
        if (window.PicassoCrumbs) window.PicassoCrumbs.render($('rvCrumbs'), [{ label: 'Echo', href: '/', testid: 'reviews-crumb-echo' }],
            { page: 'reviews', stubBefore: '#rvTitle' });
        if (window.Picasso.rollup) {
            // Rolled up until it is opened once; after that, the way it was left (Story 7057).
            var was = RV.vsGet(KEY_TOOLS);
            if (was !== '0' && was !== '1') window.Picasso.rollup.set(KEY_TOOLS, $('rvHeadTools'), $('btnTools'), true);
            window.Picasso.rollup.attach({ key: KEY_TOOLS, pane: $('rvHeadTools'), toggle: $('btnTools') });
        }
        await fillPickers();
        try {
            var saved = JSON.parse(RV.vsGet(KEY_FILTERS) || '{}');
            if (saved.q) $('rvSearch').value = saved.q;
            if (saved.status) $('rvStatus').value = saved.status;
            if (saved.person) $('rvPerson').value = saved.person;
            if (saved.kind) $('rvKindF').value = saved.kind;
            if (saved.sev) $('rvSev').value = saved.sev;
            if (saved.fOpen === false) mFOpen = false;
        } catch (e) { /* start clean */ }
        try { (JSON.parse(RV.vsGet(KEY_OPEN) || '[]') || []).forEach(function (id) { mOpen[id] = true; }); } catch (e) { /* none open */ }
        ['rvStatus', 'rvPerson', 'rvKindF', 'rvSev'].forEach(function (id) { refresh($(id)); $(id).addEventListener('change', later); });
        paintToolsSummary();
        $('rvSearch').addEventListener('input', later);

        Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
            b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-report]'), function (b) {
            b.addEventListener('click', function () { mReport = b.getAttribute('data-report'); drawReport(); });
        });
        $('rvList').addEventListener('click', function (e) {
            var fb = e.target.closest('[data-fold]');
            if (fb) { var id = +fb.getAttribute('data-fold'); mOpen[id] = !mOpen[id]; saveOpen(); drawReviews(); return; }
            var eb = e.target.closest('[data-edit]');
            if (eb) {
                var x = mReviews.filter(function (r) { return r.id === +eb.getAttribute('data-edit'); })[0];
                if (x) RV.editReview(x, function () { return loadReviews(); });
            }
        });
        $('btnFoldAll').addEventListener('click', function () {
            var anyShut = mReviews.some(function (x) { return !mOpen[x.id]; });
            mReviews.forEach(function (x) { mOpen[x.id] = anyShut; });
            saveOpen(); drawReviews();
        });
        $('btnNew').addEventListener('click', function () {
            RV.editReview(null, function (saved) { window.location.href = 'review.html?id=' + saved.id; });
        });
        $('btnTemplates').addEventListener('click', function () { RV.editTemplates(); });
        $('btnPrint').addEventListener('click', function (e) { e.preventDefault(); print(); });
        var st = RV.vsGet(KEY_TAB);
        setTab(st === 'findings' || st === 'reports' ? st : 'reviews');
    })();
})();
