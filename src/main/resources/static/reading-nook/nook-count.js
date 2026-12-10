/* Story 7043 / 7047 (Echo): the Reading Nook on the main menu, like Leonardo's unread notifications.
 * Once signed in, it draws one link per nook into [data-nook-links] (Inbox, Notifications, Archive, the nooks you
 * added such as the Rex Inbox, Trash), each with how many files wait there (empty when none; amber for unread
 * Notifications and for the Rex Inbox), then refreshes the counts every minute. Quick Launch tiles whose address
 * names "notification" get their own count from quick-launch.js, as in Leonardo. */
(function () {
    'use strict';
    var tries = 0;
    var HOT = { notifications: 1, 'rex-inbox': 1 };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    async function paint() {
        var A = window.LWAuth;
        var host = document.querySelector('[data-nook-links]');
        if (!A || !A.apiGet || !host) return;
        var dash = document.getElementById('dashView');                  // the menu shows only once signed in
        if (dash && dash.style.display === 'none') return;
        try {
            var r = await A.apiGet('/api/reading-nook/nooks');
            if (!r || !r.ok || !Array.isArray(r.data)) return;
            host.innerHTML = r.data.map(function (n) {
                return '<a href="/reading-nook/reading-nook.html?view=' + encodeURIComponent(n.key) + '" data-testid="nav-nook-' + esc(n.key) + '">' + esc(n.label) +
                    ' <span class="nav-count' + (HOT[n.key] ? ' hot' : '') + '" data-nook-count="' + esc(n.key) + '" title="' +
                    (n.count ? n.count + (n.count === 1 ? ' file waits here' : ' files wait here') : '') + '">' + (n.count ? n.count : '') + '</span></a>';
            }).join('');
        } catch (e) { /* the menu works without the counts */ }
    }
    function start() {
        if (!window.LWAuth || !window.LWAuth.apiGet) { if (++tries < 100) setTimeout(start, 100); return; }
        [800, 2500, 6000].forEach(function (ms) { setTimeout(paint, ms); });   // the sign-in may still be settling
        setInterval(paint, 60000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
