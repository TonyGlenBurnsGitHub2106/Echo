/* Story 7051 (Echo, Story 5653): Reviews -- what the list page and the review page share.
 *
 * Tony (2026-12-09): "Just make it all so if you think it is valuable. I rely on you for first drafts and prototypes."
 * Born of SPIKE 7042: a review (R-12) of someone's work, its rounds (cycle 1, 2, 3, 4), and the findings of each round,
 * every finding with WHY it was asked for in a field of its own.
 *
 *   RV.api(method, url, body)         -> {ok, data, error}
 *   RV.editReview(review|null, done, prefill)   ONE sepia modal for New review and Edit (an add is an edit of a new one);
 *                                      prefill (Story 7061) starts a NEW one with fields filled in, e.g. {dailyWorkEntryId}
 *   RV.setStory(review, entryId|null)  ties a review to a Daily Work story, or unties it (Story 7061)
 *   RV.editRound(round, review, done)  a round's day, verdict and summary
 *   RV.editFinding(finding|null, round, done)   ONE modal for + Finding and Edit
 *   RV.answerFinding(finding, done)    their answer and the status, in one small sheet
 *   RV.editTemplates(done)             the kinds of review and the template each starts a round with
 *   RV.roundHtml(review, round, findings, {copy})   a round as a message (Copy this round, and Print)
 *   RV.copyRound(...)                  puts it on the clipboard, formatted, for Teams or e-mail
 *
 * The modals are Daily Work's sepia sheet (DWSheet): X and Cancel ask before throwing typing away, never a tap outside.
 */
(function () {
    'use strict';
    if (window.RV) return;

    var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var SEV = { must: 'Must fix', should: 'Should', question: 'Question', nit: 'Nit', praise: 'Praise' };
    var SEV_ORDER = ['must', 'should', 'question', 'nit', 'praise'];
    var FSTAT = { open: 'Open', fixed: 'Fixed', wontfix: "Won't fix", disputed: 'Disputed', carried: 'Carried on' };
    var RSTAT = { open: 'Open', changes: 'Changes requested', approved: 'Approved', closed: 'Closed' };
    var VERDICT = { '': 'Under way', changes: 'Changes requested', 'approved-comments': 'Approved with comments', approved: 'Approved' };

    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function parse(s) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
        return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
    }
    function day(s) { var d = parse(s); return d ? DAYS[d.getDay()] + ' ' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear() : ''; }
    function num(r) { return 'R-' + r.id; }
    function md(text) {
        if (!text) return '';
        if (window.DWFormat && window.DWFormat.md) return '<div class="sl-md">' + window.DWFormat.md(text) + '</div>';
        return '<div class="rv-pre">' + esc(text) + '</div>';
    }
    function vsGet(k) { try { return window.PicassoViewState ? window.PicassoViewState.get(k) : null; } catch (e) { return null; } }
    function vsSet(k, v) { try { if (window.PicassoViewState) window.PicassoViewState.set(k, v); } catch (e) { /* next time */ } }

    async function api(method, url, body) {
        var A = window.LWAuth;
        var r = method === 'GET' ? await A.apiGet(url) : await A.apiPost(url, body === undefined ? {} : body, method);
        if (!r) return { ok: false, error: 'Echo did not answer.' };
        return { ok: !!r.ok, data: r.data, error: r.ok ? null : A.errorText(r, 'That did not work.') };
    }

    // ---- lookups (people, teams, Daily Work stories, kinds) --------------------------------------------------------
    var mLookups = null, mKinds = null;
    async function lookups(fresh) {
        if (mLookups && !fresh) return mLookups;
        var r = await api('GET', '/api/daily-work/lookups');
        mLookups = r.ok && r.data ? r.data : { teams: [], contacts: [], kinds: [] };
        return mLookups;
    }
    async function kinds(fresh) {
        if (mKinds && !fresh) return mKinds;
        var r = await api('GET', '/api/reviews/kinds');
        mKinds = r.ok && Array.isArray(r.data) ? r.data : [];
        return mKinds;
    }
    async function openStories() {
        var r = await api('GET', '/api/daily-work/entries?status=open&top=500');
        return r.ok && Array.isArray(r.data) ? r.data : [];
    }
    function storyTitle(e) { return String(e.title || '').trim() || String(e.workDone || '').split(/\r?\n/)[0].trim() || '(no title)'; }

    function options(list, picked, blank) {
        return '<option value="">' + esc(blank || '') + '</option>' + (list || []).map(function (x) {
            return '<option value="' + x.id + '"' + (+picked === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>';
        }).join('');
    }
    function refresh(sel) { if (window.PicassoSelect && window.PicassoSelect.refresh) window.PicassoSelect.refresh(sel); }

    /** + Add on a person or team list: makes it in Daily Work's own tables (so it sits with your people) and picks it. */
    function wireAdd(sel, kind, teamSel) {
        sel.addEventListener('ps-add', async function (ev) {
            var name = String((ev.detail && ev.detail.text) || '').trim();
            if (!name) { window.DWSheet.warn('Type the name first, then + Add.'); return; }
            var body = { name: name };
            if (kind === 'contacts' && teamSel && teamSel.value) body.teamId = +teamSel.value;
            var r = await api('POST', '/api/daily-work/' + kind, body);
            if (!r.ok || !r.data) { window.DWSheet.warn(r.error); return; }
            await lookups(true);
            window.PicassoSelect.addOption(sel, r.data.id, r.data.name);
            sel.value = String(r.data.id);
            refresh(sel);
            sel.dispatchEvent(new Event('change', { bubbles: true }));
        });
    }

    // ---- Story 7061: tie a review to a Daily Work story, or untie it -------------------------------------------------
    // Tony (2026-12-10): "From Daily work we need to be able to tie a reviews entity to a story in daily work and click
    // into them and such. move back and forth." A review holds one story; tying it to another story moves it.
    function draftOf(x) {
        return { title: x.title, subjectKey: x.subjectKey || '', subjectUrl: x.subjectUrl || '', kindId: x.kindId,
                 authorContactId: x.authorContactId || null, secondReviewerContactId: x.secondReviewerContactId || null,
                 teamId: x.teamId || null, description: x.description || '', dailyWorkEntryId: x.dailyWorkEntryId || null };
    }
    async function setStory(review, entryId) {
        var body = draftOf(review);
        body.dailyWorkEntryId = entryId || null;
        return api('PUT', '/api/reviews/' + review.id, body);
    }

    // ---- New review / Edit: ONE modal ------------------------------------------------------------------------------
    async function editReview(review, done, prefill) {
        var L = await lookups(), K = await kinds(), S = await openStories();
        var r = review || prefill || {};
        var kindList = K.filter(function (k) { return k.active || k.id === r.kindId; });
        if (r.dailyWorkEntryId && !S.some(function (e) { return e.id === r.dailyWorkEntryId; }))
            S.unshift({ id: r.dailyWorkEntryId, title: r.storyTitle || '' });
        var storyOpts = '<option value="">None</option>' + S.map(function (e) {
            return '<option value="' + e.id + '"' + (e.id === r.dailyWorkEntryId ? ' selected' : '') + '>' + esc('W-' + e.id + ' ' + storyTitle(e)) + '</option>';
        }).join('');
        window.DWSheet.open({
            badge: false,                                                         // Story 7057: more room for the form
            title: review ? num(review) + ' ' + review.title : 'New review',       // still names it in a question about lost typing
            heading: review ? true : false,                                        // an edit says which review; a new one needs no heading
            html:
                '<label class="dw-nm-label" for="rvTitle">Title <span class="dw-req">*</span></label>' +
                '<input type="text" id="rvTitle" class="dw-nm-input" maxlength="200" autocomplete="off" data-testid="rv-form-title" value="' + esc(r.title) + '" placeholder="What is being reviewed">' +
                '<div class="rv-form-row">' +
                    '<div><label class="dw-nm-label" for="rvKind">Kind <span class="dw-req">*</span></label>' +
                        '<select id="rvKind" data-testid="rv-form-kind" data-ps-placeholder="Pick the kind">' +
                        kindList.map(function (k) { return '<option value="' + k.id + '"' + ((r.kindId || kindList[0].id) === k.id ? ' selected' : '') + '>' + esc(k.name) + '</option>'; }).join('') +
                        '</select></div>' +
                    '<div><label class="dw-nm-label" for="rvAuthor">Whose work</label>' +
                        '<select id="rvAuthor" data-testid="rv-form-author" data-ps-add="Add person" data-ps-placeholder="Pick a person">' + options(L.contacts, r.authorContactId, '') + '</select></div>' +
                    '<div><label class="dw-nm-label" for="rvTeam">Team</label>' +
                        '<select id="rvTeam" data-testid="rv-form-team" data-ps-add="Add team" data-ps-placeholder="Pick a team">' + options(L.teams, r.teamId, '') + '</select></div>' +
                '</div>' +
                '<div class="rv-form-row">' +
                    '<div><label class="dw-nm-label" for="rvKey">Subject key</label>' +
                        '<input type="text" id="rvKey" class="dw-nm-input" maxlength="100" autocomplete="off" data-testid="rv-form-key" value="' + esc(r.subjectKey) + '" placeholder="The ticket or PR number"></div>' +
                    '<div class="rv-wide"><label class="dw-nm-label" for="rvUrl">Link to the work</label>' +
                        '<input type="text" id="rvUrl" class="dw-nm-input" maxlength="1000" autocomplete="off" data-testid="rv-form-url" value="' + esc(r.subjectUrl) + '" placeholder="https://... the PR, the doc"></div>' +
                '</div>' +
                '<div class="rv-form-row">' +
                    '<div><label class="dw-nm-label" for="rvSecond">Second reviewer</label>' +
                        '<select id="rvSecond" data-testid="rv-form-second" data-ps-add="Add person" data-ps-placeholder="Nobody">' + options(L.contacts, r.secondReviewerContactId, '') + '</select></div>' +
                    '<div class="rv-wide"><label class="dw-nm-label" for="rvStory">Daily Work story</label>' +
                        '<select id="rvStory" data-testid="rv-form-story" data-ps-placeholder="None">' + storyOpts + '</select></div>' +
                '</div>' +
                '<div class="rv-hint">With a story picked, each round with a verdict leaves a note on it, so Days and the Daily Work reports count the review.</div>' +
                '<label class="dw-nm-label" for="rvDesc">Description</label>' +
                '<textarea id="rvDesc" class="dw-nm-text" rows="6" data-dw-format data-testid="rv-form-desc">' + esc(r.description) + '</textarea>',
            onOpen: function (sh) {
                wireAdd(sh.querySelector('#rvAuthor'), 'contacts', sh.querySelector('#rvTeam'));
                wireAdd(sh.querySelector('#rvSecond'), 'contacts', sh.querySelector('#rvTeam'));
                wireAdd(sh.querySelector('#rvTeam'), 'teams');
                var who = sh.querySelector('#rvAuthor'), team = sh.querySelector('#rvTeam');
                who.addEventListener('change', function () {   // a person brings their team when none is picked
                    var c = (mLookups.contacts || []).filter(function (x) { return x.id === +who.value; })[0];
                    if (c && c.teamId && !team.value) { team.value = String(c.teamId); refresh(team); }
                });
                sh.querySelector('#rvTitle').focus();
            },
            onSave: async function (sh, warn) {
                var v = function (id) { return sh.querySelector(id).value; };
                var body = {
                    title: v('#rvTitle').trim(), kindId: +v('#rvKind') || null, authorContactId: +v('#rvAuthor') || null,
                    teamId: +v('#rvTeam') || null, subjectKey: v('#rvKey').trim(), subjectUrl: v('#rvUrl').trim(),
                    secondReviewerContactId: +v('#rvSecond') || null, dailyWorkEntryId: +v('#rvStory') || null,
                    description: v('#rvDesc')
                };
                if (!body.title) { warn('Give the review a title.'); sh.querySelector('#rvTitle').focus(); return false; }
                var res = await api(review ? 'PUT' : 'POST', '/api/reviews' + (review ? '/' + review.id : ''), body);
                if (!res.ok) { warn(res.error); return false; }
                if (done) await done(res.data);
                return true;
            }
        });
    }

    // ---- a round: day, verdict, summary ----------------------------------------------------------------------------
    function editRound(round, review, done) {
        window.DWSheet.open({
            badge: 'Round ' + round.number,
            title: num(review) + ' ' + review.title + ', round ' + round.number,
            html:
                '<div class="rv-form-row">' +
                    '<div><label class="dw-nm-label" for="rvRdDay">Day</label>' +
                        '<input type="date" id="rvRdDay" class="dw-nm-date" data-testid="rv-round-day" value="' + esc(round.roundDate || iso(new Date())) + '"></div>' +
                    '<div class="rv-wide"><label class="dw-nm-label" for="rvRdVerdict">Verdict</label>' +
                        '<select id="rvRdVerdict" data-testid="rv-round-verdict">' +
                        Object.keys(VERDICT).map(function (k) { return '<option value="' + (k || 'none') + '"' + ((round.verdict || '') === k ? ' selected' : '') + '>' + esc(VERDICT[k]) + '</option>'; }).join('') +
                        '</select></div>' +
                '</div>' +
                '<label class="dw-nm-label" for="rvRdSummary">Summary</label>' +
                '<textarea id="rvRdSummary" class="dw-nm-text" data-dw-format data-testid="rv-round-summary">' + esc(round.summary) + '</textarea>',
            onSave: async function (sh, warn) {
                var verdict = sh.querySelector('#rvRdVerdict').value;
                var res = await api('PUT', '/api/reviews/rounds/' + round.id, {
                    roundDate: sh.querySelector('#rvRdDay').value, verdict: verdict === 'none' ? '' : verdict,
                    summary: sh.querySelector('#rvRdSummary').value
                });
                if (!res.ok) { warn(res.error); return false; }
                if (done) await done();
                return true;
            }
        });
    }

    // ---- + Finding / Edit: ONE modal -------------------------------------------------------------------------------
    function editFinding(f, round, done) {
        var x = f || { severity: 'should', status: 'open' };
        window.DWSheet.open({
            badge: 'Finding',
            title: f ? 'Finding, round ' + (f.roundNumber || round.number) : 'New finding, round ' + round.number,
            html:
                '<div class="rv-form-row">' +
                    '<div><label class="dw-nm-label" for="rvFSev">How much it matters</label>' +
                        '<select id="rvFSev" data-testid="rv-finding-severity">' +
                        SEV_ORDER.map(function (k) { return '<option value="' + k + '"' + (x.severity === k ? ' selected' : '') + '>' + SEV[k] + '</option>'; }).join('') +
                        '</select></div>' +
                    '<div class="rv-wide"><label class="dw-nm-label" for="rvFLoc">Where</label>' +
                        '<input type="text" id="rvFLoc" class="dw-nm-input" maxlength="400" autocomplete="off" data-testid="rv-finding-where" value="' + esc(x.location) + '" placeholder="A file and line, a section, an area"></div>' +
                '</div>' +
                '<label class="dw-nm-label" for="rvFWhat">What to change <span class="dw-req">*</span></label>' +
                '<textarea id="rvFWhat" class="rv-text" data-testid="rv-finding-what">' + esc(x.what) + '</textarea>' +
                '<label class="dw-nm-label" for="rvFWhy">Why <span class="dw-req" id="rvFWhyReq">*</span></label>' +
                '<textarea id="rvFWhy" class="rv-text" data-testid="rv-finding-why" placeholder="The reason, so a later you knows why this was asked">' + esc(x.why) + '</textarea>' +
                '<label class="dw-nm-label" for="rvFAns">Their answer</label>' +
                '<textarea id="rvFAns" class="rv-text small" data-testid="rv-finding-answer">' + esc(x.answer) + '</textarea>' +
                '<label class="dw-nm-label" for="rvFStatus">Status</label>' +
                '<select id="rvFStatus" data-testid="rv-finding-status">' +
                ['open', 'fixed', 'wontfix', 'disputed'].map(function (k) { return '<option value="' + k + '"' + ((x.status || 'open') === k ? ' selected' : '') + '>' + FSTAT[k] + '</option>'; }).join('') +
                '</select>',
            onOpen: function (sh) {
                var sev = sh.querySelector('#rvFSev'), req = sh.querySelector('#rvFWhyReq');
                function paint() { req.hidden = !(sev.value === 'must' || sev.value === 'should'); }
                sev.addEventListener('change', paint); paint();
                sh.querySelector(f ? '#rvFWhat' : '#rvFLoc').focus();
            },
            onSave: async function (sh, warn) {
                var body = {
                    severity: sh.querySelector('#rvFSev').value, location: sh.querySelector('#rvFLoc').value.trim(),
                    what: sh.querySelector('#rvFWhat').value, why: sh.querySelector('#rvFWhy').value,
                    answer: sh.querySelector('#rvFAns').value, status: sh.querySelector('#rvFStatus').value
                };
                if (!body.what.trim()) { warn('Say what to change.'); sh.querySelector('#rvFWhat').focus(); return false; }
                if (!body.why.trim() && (body.severity === 'must' || body.severity === 'should')) {
                    warn('Say why. A must fix or a should always carries its reason.'); sh.querySelector('#rvFWhy').focus(); return false;
                }
                var res = f ? await api('PUT', '/api/reviews/findings/' + f.id, body)
                            : await api('POST', '/api/reviews/rounds/' + round.id + '/findings', body);
                if (!res.ok) { warn(res.error); return false; }
                if (done) await done();
                return true;
            }
        });
    }

    /** Their answer and the status, the two things that change most once a finding is written. */
    function answerFinding(f, done) {
        window.DWSheet.open({
            badge: SEV[f.severity] || 'Finding',
            title: String(f.what || '').split(/\r?\n/)[0].slice(0, 120),
            html:
                (f.why ? '<div class="rv-why-show"><b>Why:</b> ' + esc(f.why) + '</div>' : '') +
                '<label class="dw-nm-label" for="rvAStatus">Status</label>' +
                '<select id="rvAStatus" data-testid="rv-answer-status">' +
                ['open', 'fixed', 'wontfix', 'disputed'].map(function (k) { return '<option value="' + k + '"' + (f.status === k ? ' selected' : '') + '>' + FSTAT[k] + '</option>'; }).join('') +
                '</select>' +
                '<label class="dw-nm-label" for="rvAAns">Their answer</label>' +
                '<textarea id="rvAAns" class="rv-text" data-testid="rv-answer-text">' + esc(f.answer) + '</textarea>',
            onOpen: function (sh) { sh.querySelector('#rvAAns').focus(); },
            onSave: async function (sh, warn) {
                var res = await api('PUT', '/api/reviews/findings/' + f.id, {
                    severity: f.severity, location: f.location, what: f.what, why: f.why,
                    answer: sh.querySelector('#rvAAns').value, status: sh.querySelector('#rvAStatus').value
                });
                if (!res.ok) { warn(res.error); return false; }
                if (done) await done();
                return true;
            }
        });
    }

    // ---- Templates: the kinds of review ----------------------------------------------------------------------------
    async function editTemplates(done) {
        var K = await kinds(true);
        var pick = K[0] ? K[0].id : 0;
        window.DWSheet.open({
            badge: 'Templates',
            title: 'Kinds of review and their templates',
            saveLabel: 'Save',
            html:
                '<div class="rv-hint">Each kind of review starts a new round with its template in the summary. Change one here, or add a kind.</div>' +
                '<label class="dw-nm-label" for="rvTKind">Kind</label>' +
                '<select id="rvTKind" data-testid="rv-template-kind">' +
                K.map(function (k) { return '<option value="' + k.id + '">' + esc(k.name) + (k.active ? '' : ' (not offered)') + '</option>'; }).join('') +
                '<option value="0">+ A new kind</option></select>' +
                '<label class="dw-nm-label" for="rvTName">Name</label>' +
                '<input type="text" id="rvTName" class="dw-nm-input" maxlength="100" autocomplete="off" data-testid="rv-template-name">' +
                '<label class="dw-nm-label"><input type="checkbox" id="rvTActive" data-testid="rv-template-active"> Offered for new reviews</label>' +
                '<label class="dw-nm-label" for="rvTText">Round template</label>' +
                '<textarea id="rvTText" class="rv-text tall" data-testid="rv-template-text"></textarea>',
            onOpen: function (sh) {
                var sel = sh.querySelector('#rvTKind');
                function fill() {
                    var k = K.filter(function (x) { return x.id === +sel.value; })[0] || { name: '', roundTemplate: '', active: true };
                    sh.querySelector('#rvTName').value = k.name || '';
                    sh.querySelector('#rvTText').value = k.roundTemplate || '';
                    sh.querySelector('#rvTActive').checked = k.active !== false;
                    window.DWSheet.settle();
                }
                sel.value = String(pick);
                sel.addEventListener('change', fill);
                fill();
            },
            onSave: async function (sh, warn) {
                var id = +sh.querySelector('#rvTKind').value;
                var body = { name: sh.querySelector('#rvTName').value.trim(), roundTemplate: sh.querySelector('#rvTText').value,
                             active: sh.querySelector('#rvTActive').checked };
                if (!body.name) { warn('Give the kind a name.'); return false; }
                var res = await api(id ? 'PUT' : 'POST', '/api/reviews/kinds' + (id ? '/' + id : ''), body);
                if (!res.ok) { warn(res.error); return false; }
                await kinds(true);
                if (done) await done();
                return true;
            }
        });
    }

    // ---- a round as a message: Copy this round and Print -----------------------------------------------------------
    function findingLine(f) {
        return '<li>' + (f.location ? '<b>' + esc(f.location) + ':</b> ' : '') + esc(f.what).replace(/\r?\n/g, '<br>') +
            (f.why ? '<br><i>Why:</i> ' + esc(f.why).replace(/\r?\n/g, '<br>') : '') +
            (f.answer ? '<br><i>Answer:</i> ' + esc(f.answer).replace(/\r?\n/g, '<br>') : '') +
            (f.status && f.status !== 'open' && f.status !== 'carried' ? ' <i>(' + esc(FSTAT[f.status]) + ')</i>' : '') +
            (f.carriedFromId ? ' <i>(from round ' + (f.roundNumber - 1) + ')</i>' : '') + '</li>';
    }
    function roundHtml(review, round, findings) {
        var mine = (findings || []).filter(function (f) { return f.roundId === round.id; });
        var html = '<h3>' + esc(num(review) + ' ' + review.title) + ', round ' + round.number + ' (' + esc(day(round.roundDate)) + ')</h3>' +
            '<p><b>' + esc(VERDICT[round.verdict || '']) + '</b>' +
            (review.subjectUrl ? ' &middot; <a href="' + esc(review.subjectUrl) + '">' + esc(review.subjectKey || review.subjectUrl) + '</a>' : (review.subjectKey ? ' &middot; ' + esc(review.subjectKey) : '')) + '</p>';
        if (round.summary) html += md(round.summary);
        SEV_ORDER.forEach(function (s) {
            var list = mine.filter(function (f) { return f.severity === s; });
            if (!list.length) return;
            html += '<h4>' + SEV[s] + ' (' + list.length + ')</h4><ol>' + list.map(findingLine).join('') + '</ol>';
        });
        if (!mine.length) html += '<p><i>No findings.</i></p>';
        return html;
    }
    /** Echo's clipboard (the Print menu's Clipboard) says "Copied to the clipboard" itself; the status bar keeps which
     *  round it was. */
    async function copyRound(review, round, findings) {
        try {
            await window.Picasso.copyReport(roundHtml(review, round, findings));
            var bar = document.getElementById('statusBar');
            if (bar) bar.textContent = 'Copied ' + num(review) + ', round ' + round.number + '. Paste it into Teams or an e-mail.';
        } catch (e) { window.Picasso.error('The round could not be copied: ' + ((e && e.message) || e)); }
    }

    // ---- chips -----------------------------------------------------------------------------------------------------
    function statusChip(st) { return '<span class="rv-st rv-st-' + esc(st) + '">' + esc(RSTAT[st] || st) + '</span>'; }
    function sevChip(s) { return '<span class="rv-sev rv-sev-' + esc(s) + '">' + esc(SEV[s] || s) + '</span>'; }
    function fstatChip(s) { return '<span class="rv-fst rv-fst-' + esc(s) + '">' + esc(FSTAT[s] || s) + '</span>'; }

    window.RV = {
        SEV: SEV, SEV_ORDER: SEV_ORDER, FSTAT: FSTAT, RSTAT: RSTAT, VERDICT: VERDICT,
        esc: esc, iso: iso, day: day, num: num, md: md, vsGet: vsGet, vsSet: vsSet, api: api,
        lookups: lookups, kinds: kinds, storyTitle: storyTitle,
        editReview: editReview, editRound: editRound, editFinding: editFinding, answerFinding: answerFinding,
        editTemplates: editTemplates, roundHtml: roundHtml, copyRound: copyRound, setStory: setStory,
        statusChip: statusChip, sevChip: sevChip, fstatChip: fstatChip
    };
})();
