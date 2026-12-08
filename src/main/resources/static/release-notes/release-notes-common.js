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

    // opts.heading: 'h3' (default) or another tag; opts.isNew: mark it New.
    function versionHtml(v, opts) {
        opts = opts || {};
        var tag = opts.heading || 'h3';
        var when = longDate(v.date);
        return '<' + tag + ' class="rn-ver-title">Echo ' + esc(v.version) + (when ? '<span class="rn-ver-date">' + esc(when) + '</span>' : '') +
                   (opts.isNew ? '<span class="rn-new">New</span>' : '') + '</' + tag + '>' +
               '<ul class="rn-notes">' + (v.notes || []).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
    }

    window.EchoReleaseNotes = {
        READ_KEY: READ_KEY,
        load: load,
        unread: unread,
        markRead: markRead,
        readUpTo: readUpTo,
        versionHtml: versionHtml,
        compare: compare,
        longDate: longDate,
        esc: esc
    };
})();
