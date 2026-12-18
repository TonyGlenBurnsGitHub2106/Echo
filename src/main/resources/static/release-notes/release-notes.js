/* Story 7015 (Echo, 2026-12-08): the Release Notes page.
 *
 * Tony: "there should be a page the user can go to, pinned to Quick Launch, with all release notes collapsed, that
 * can be opened up." So every version is a card that opens FOLDED on every visit (his ask outranks the house habit
 * of remembering folds). Versions you have not read carry a green New mark; "I've read these" puts the main menu's
 * What's new away, as its own button does. Open all / Fold all works every card.
 *
 * Print is a report: the versions you have opened, or every version when none is open.
 */
(function () {
    'use strict';
    var RN = window.EchoReleaseNotes;
    var mData = null;

    function $(id) { return document.getElementById(id); }
    function esc(s) { return RN.esc(s); }
    function cards() { return Array.prototype.slice.call(document.querySelectorAll('.rn-card')); }

    function paintFoldAll() {
        var anyOpen = cards().some(function (c) { return !c.classList.contains('folded'); });
        // Story 7127: the Fold All icon, never the words
        window.PicassoFoldAll.paint($('btnFoldAll'), anyOpen, anyOpen ? 'Fold every version' : 'Open every version');
    }

    function setFold(card, folded) {
        card.classList.toggle('folded', folded);
        card.querySelector('.rn-card-head').setAttribute('aria-expanded', folded ? 'false' : 'true');
    }

    function paintIntro() {
        var d = mData, bits = [];
        bits.push('You are running Echo ' + d.current + (d.since ? ', here since ' + RN.longDate(d.since) : '') + '.');
        if (d.previous) bits.push('Before it, this Echo ran ' + d.previous + '.');
        var n = RN.unread(d).length;
        if (n) bits.push(n === 1 ? 'One version is new to you, marked New.' : n + ' versions are new to you, marked New.');
        bits.push('Tap a version to read its notes.');
        $('rnIntro').textContent = bits.join(' ');
        $('btnRead').hidden = !n;
    }

    function paint() {
        var d = mData;
        if (!d || !d.versions || !d.versions.length) {
            $('rnList').innerHTML = '<div class="rn-empty" data-testid="rn-empty">This Echo carries no release notes.</div>';
            $('rnIntro').textContent = '';
            return;
        }
        var fresh = {};
        RN.unread(d).forEach(function (v) { fresh[v.version] = 1; });
        $('rnList').innerHTML = d.versions.map(function (v) {
            var n = (v.notes || []).length;
            return '<div class="rn-card folded' + (fresh[v.version] ? ' is-new' : '') + '" data-version="' + esc(v.version) + '" data-testid="rn-card">' +
                     '<div class="rn-card-head" role="button" tabindex="0" aria-expanded="false" data-testid="rn-card-head">' +
                       RN.versionHtml(v, { heading: 'h2', isNew: !!fresh[v.version], copy: true }).replace(/<ul[\s\S]*$/, '') +
                       '<span class="rn-card-count">' + n + (n === 1 ? ' change' : ' changes') + '</span>' +
                       '<span class="rn-chev" aria-hidden="true">&#9662;</span>' +
                     '</div>' +
                     '<div class="rn-card-body" data-testid="rn-card-body">' +
                       RN.notesHtml(v, true) +   // Story 7016: a copy button on every line, and Copy this version
                     '</div>' +
                   '</div>';
        }).join('');
        cards().forEach(function (c) {
            var head = c.querySelector('.rn-card-head');
            function toggle() { setFold(c, !c.classList.contains('folded')); paintFoldAll(); }
            head.addEventListener('click', toggle);
            head.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
        });
        paintIntro();
        paintFoldAll();
        $('statusBar').textContent = 'Echo | Release Notes | ' + d.versions.length + ' versions | running ' + d.current;
    }

    // ---- Print: a report of the open versions, or of every version when none is open ----------------
    function reportHtml() {
        var d = mData;
        if (!d || !d.versions) return '<p>No release notes.</p>';
        var open = {};
        cards().forEach(function (c) { if (!c.classList.contains('folded')) open[c.getAttribute('data-version')] = 1; });
        var some = Object.keys(open).length > 0;
        var list = d.versions.filter(function (v) { return !some || open[v.version]; });
        return '<p>Echo ' + esc(d.current) + ' is running. ' + list.length + (list.length === 1 ? ' version' : ' versions') +
                   (some ? ' (the ones opened on the page)' : '') + '.</p>' +
               list.map(function (v) { return RN.versionHtml(v, { heading: 'h2' }); }).join('');
    }

    $('btnPrint').addEventListener('click', function (e) {
        e.preventDefault();
        $('rnReport').innerHTML = reportHtml();
        window.Picasso.printThisPage({ selector: '#rnReport', title: 'Echo Release Notes' });
    });

    $('btnFoldAll').addEventListener('click', function () {
        var fold = this.getAttribute('data-fold-next') === 'fold';
        cards().forEach(function (c) { setFold(c, fold); });
        paintFoldAll();
    });

    $('btnRead').addEventListener('click', function () {
        RN.markRead(mData);
        cards().forEach(function (c) {
            c.classList.remove('is-new');
            var mark = c.querySelector('.rn-new');
            if (mark) mark.remove();
        });
        paintIntro();
    });

    function paintCrumbs() {
        if (!window.PicassoCrumbs || !$('rnCrumbs')) return;
        window.PicassoCrumbs.render($('rnCrumbs'), [{ label: 'Echo', href: '/', testid: 'rn-crumb-echo' }],
            { page: 'release-notes', stubBefore: '#rnTitle' });
    }

    (async function () {
        var t = await window.LWAuth.ensureAuth();
        if (!t) return;
        paintCrumbs();
        mData = await RN.load();
        if (!mData) {
            $('rnIntro').textContent = 'The release notes could not be read. Reload the page in a moment.';
            return;
        }
        paint();
    })();
})();
