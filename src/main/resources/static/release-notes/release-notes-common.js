/* Story 7015 (Echo, 2026-12-08): release notes, shared by the main menu's "What's new in Echo" and the Release
 * Notes page.
 *
 * Tony: "Need release notes that stay on the system and show in an expand that defaults to collapsed, so the user
 * can see what updates they just got. If they were three versions behind, then the release notes should show for
 * those three versions."
 *
 * The notes come from GET /api/system/release-notes (they travel inside the program). Which ones are NEW to you:
 * every version after the one you last read (view state echo.releaseNotes.read, in the database, so every browser
 * agrees) up to the one running. Before you have read any, "after" means after the version the last update came
 * from. A fresh install (no version before it) announces nothing.
 *
 *   EchoReleaseNotes.load()              -> {current, previous, since, versions} or null
 *   EchoReleaseNotes.unread(data)        -> the versions new to you, newest first
 *   EchoReleaseNotes.markRead(data)      -> you have read up to the running version
 *   EchoReleaseNotes.versionHtml(v, opts) -> one version's notes as HTML
 *   EchoReleaseNotes.compare(a, b)       -> 1.9.0 before 1.10.0
 */
(function () {
    'use strict';
    if (window.EchoReleaseNotes) return;

    var READ_KEY = 'echo.releaseNotes.read';
    var PREFIX = 'echo.releaseNotes.';
    var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

    function compare(a, b) {
        var x = String(a || '').split('.'), y = String(b || '').split('.');
        for (var i = 0; i < Math.max(x.length, y.length); i++) {
            var p = parseInt(x[i] || '0', 10) || 0, q = parseInt(y[i] || '0', 10) || 0;
            if (p !== q) return p < q ? -1 : 1;
        }
        return 0;
    }

    function longDate(iso) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
        if (!m) return '';
        return MONTHS[parseInt(m[2], 10) - 1] + ' ' + parseInt(m[3], 10) + ', ' + m[1];
    }

    async function load() {
        var VS = window.PicassoViewState;
        if (VS) { try { await VS.sync(PREFIX); } catch (e) { /* the cache holds */ } }
        var r = await window.LWAuth.apiGet('/api/system/release-notes');
        return r && r.ok && r.data ? r.data : null;
    }

    function readUpTo() {
        var VS = window.PicassoViewState;
        return VS ? (VS.get(READ_KEY) || '') : '';
    }

    function unread(d) {
        if (!d || !d.versions) return [];
        var floor = readUpTo() || d.previous || '';
        if (!floor) return [];
        return d.versions.filter(function (v) {
            return compare(v.version, floor) > 0 && compare(v.version, d.current) <= 0;
        });
    }

    function markRead(d) {
        var VS = window.PicassoViewState;
        if (VS && d && d.current) VS.set(READ_KEY, d.current);
    }

    // ---- Story 7016 (Echo, 2026-12-08): copy. Tony: "Release notes need copy icons or buttons or links for release
    // note header (version number) and also detail." The heading copies "Echo 1.36.0", each note line copies itself,
    // and "Copy this version" copies the heading with every line. One document listener in the CAPTURE phase, so a
    // copy button inside a card's fold head copies without folding the card (the Daily Work Copy's way, 7014).
    function versionText(v) {
        var when = longDate(v.date);
        return 'Echo ' + v.version + (when ? ' (' + when + ')' : '') + '\n' +
               (v.notes || []).map(function (n) { return '- ' + n; }).join('\n');
    }

    // kind: 'version' (the heading), 'line' (one note) or 'all' (the whole version); testid names it for probes.
    function copyButton(text, kind, testid) {
        var tip = kind === 'version' ? 'Copy the version number' : kind === 'line' ? 'Copy this line' : 'Copy this version and its notes';
        var label = kind === 'all' ? '<span class="rn-copy-label">Copy this version</span>' : kind === 'version' ? '<span class="rn-copy-label">Copy</span>' : '';
        return '<button type="button" class="rn-copy rn-copy-' + kind + '" data-rn-copy="' + esc(text) + '" title="' + tip +
               '" aria-label="' + tip + '" data-testid="' + (testid || 'rn-copy-' + kind) + '"><span class="rn-copy-icon" aria-hidden="true">&#128203;</span>' + label + '</button>';
    }

    function lineHtml(n, copy) {
        return '<li><span class="rn-line">' + esc(n) + '</span>' + (copy ? copyButton(n, 'line') : '') + '</li>';
    }

    async function copy(b) {
        var t = b.getAttribute('data-rn-copy') || '';
        try {
            if (window.Picasso && window.Picasso.copyText) await window.Picasso.copyText(t);
            else await navigator.clipboard.writeText(t);
            // A no-action confirmation may fade (house rule): a tick on the button for a moment, and the status bar.
            var icon = b.querySelector('.rn-copy-icon');
            if (icon) { icon.innerHTML = '&#10003;'; window.setTimeout(function () { icon.innerHTML = '&#128203;'; }, 1500); }
            b.classList.add('copied');
            window.setTimeout(function () { b.classList.remove('copied'); }, 1500);
            var bar = document.getElementById('statusBar');
            if (bar) bar.textContent = 'Copied: ' + t.split('\n')[0] + (t.indexOf('\n') >= 0 ? ' (with its notes)' : '');
        } catch (e) {
            if (window.Picasso && window.Picasso.error) window.Picasso.error('Copying failed. The clipboard was not available.');
        }
    }

    function onCopy(ev) {
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-rn-copy]') : null;
        if (!b) return;
        ev.preventDefault();
        ev.stopPropagation();
        copy(b);
    }
    document.addEventListener('click', onCopy, true);
    // Enter / Space on a copy button copies here and stops, so the card's fold head never sees the key.
    document.addEventListener('keydown', function (ev) {
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-rn-copy]') : null;
        if (!b || (ev.key !== 'Enter' && ev.key !== ' ')) return;
        ev.preventDefault();
        ev.stopPropagation();
        copy(b);
    }, true);

    // opts.heading: 'h3' (default) or another tag; opts.isNew: mark it New; opts.copy: copy buttons (Story 7016).
    function versionHtml(v, opts) {
        opts = opts || {};
        var tag = opts.heading || 'h3';
        var when = longDate(v.date);
        return '<' + tag + ' class="rn-ver-title">Echo ' + esc(v.version) + (when ? '<span class="rn-ver-date">' + esc(when) + '</span>' : '') +
                   (opts.isNew ? '<span class="rn-new">New</span>' : '') +
                   (opts.copy ? copyButton('Echo ' + v.version, 'version') : '') + '</' + tag + '>' +
               notesHtml(v, opts.copy);
    }

    function notesHtml(v, copy) {
        return '<ul class="rn-notes">' + (v.notes || []).map(function (n) { return lineHtml(n, copy); }).join('') + '</ul>' +
               (copy ? '<div class="rn-copy-row">' + copyButton(versionText(v), 'all') + '</div>' : '');
    }

    window.EchoReleaseNotes = {
        READ_KEY: READ_KEY,
        load: load,
        unread: unread,
        markRead: markRead,
        readUpTo: readUpTo,
        versionHtml: versionHtml,
        notesHtml: notesHtml,
        versionText: versionText,
        compare: compare,
        longDate: longDate,
        esc: esc
    };
})();
