/* Story 7015 (Echo, 2026-12-08): "What's new in Echo" on the main menu.
 *
 * Shown only when there are versions you have not read (EchoReleaseNotes.unread). It is FOLDED every time it
 * appears (Tony: "show in an expand that defaults to collapsed"), so the menu looks as it always does until you
 * open it. Open: each new version's notes, newest first, "I've read these" (you have read up to the running
 * version; it goes away until the next update) and "All release notes" (the Release Notes page).
 *
 *   EchoWhatsNew.show(host)   draws it into host (an empty element), or leaves host empty
 */
(function () {
    'use strict';
    if (window.EchoWhatsNew) return;
    var RN = function () { return window.EchoReleaseNotes; };

    async function show(host) {
        if (!host || !RN()) return;
        var d = await RN().load();
        var list = RN().unread(d);
        if (!list.length) { host.innerHTML = ''; host.hidden = true; return; }
        var esc = RN().esc;
        var title = 'What\'s new in Echo ' + esc(d.current) +
            (list.length > 1 ? ' <span class="rn-count">(' + list.length + ' updates)</span>' : '');
        host.innerHTML =
            '<section class="rn-whats-new collapsed" data-testid="whats-new">' +
              '<h2 class="rn-wn-head" data-testid="whats-new-head" role="button" tabindex="0" aria-expanded="false">' +
                '<span class="rn-wn-icon" aria-hidden="true">&#127881;</span>' +
                '<span class="rn-wn-title">' + title + '</span>' +
                '<span class="rn-wn-chev" aria-hidden="true">&#9662;</span>' +
              '</h2>' +
              '<div class="rn-wn-body" data-testid="whats-new-body">' +
                list.map(function (v) { return '<div class="rn-ver" data-version="' + esc(v.version) + '" data-testid="whats-new-version">' + RN().versionHtml(v, { copy: true }) + '</div>'; }).join('') +   // Story 7016: copy buttons
                '<div class="rn-wn-tools">' +
                  '<button type="button" class="rn-btn primary" data-act="read" data-testid="whats-new-read">I\'ve read these</button>' +
                  '<a class="rn-link" href="/release-notes/release-notes.html" data-testid="whats-new-all">All release notes</a>' +
                '</div>' +
              '</div>' +
            '</section>';
        host.hidden = false;
        var sec = host.querySelector('.rn-whats-new');
        var head = sec.querySelector('.rn-wn-head');
        function toggle() {
            var folded = sec.classList.toggle('collapsed');
            head.setAttribute('aria-expanded', folded ? 'false' : 'true');
        }
        head.addEventListener('click', toggle);
        head.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
        sec.querySelector('[data-act="read"]').addEventListener('click', function () {
            RN().markRead(d);
            host.innerHTML = '';
            host.hidden = true;
        });
    }

    window.EchoWhatsNew = { show: show };
})();
