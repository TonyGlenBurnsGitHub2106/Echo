/* Story 7043 (Echo): the Reading Nook's counts on the main menu, like Leonardo's unread notifications.
 * Fills every [data-nook-count="<nook>"] with how many files wait there (empty when none), once signed in,
 * then every minute while the page is open. Quick Launch tiles whose address names "notification" get their
 * own count from quick-launch.js, as in Leonardo. */
(function () {
    'use strict';
    var tries = 0;
    async function paint() {
        var A = window.LWAuth;
        if (!A || !A.apiGet || !document.querySelector('[data-nook-count]')) return;
        var dash = document.getElementById('dashView');                  // the menu shows only once signed in
        if (dash && dash.style.display === 'none') return;
        try {
            var r = await A.apiGet('/api/reading-nook/counts');
            if (!r || !r.ok || !r.data) return;
            Array.prototype.forEach.call(document.querySelectorAll('[data-nook-count]'), function (s) {
                var n = r.data[s.getAttribute('data-nook-count')] || 0;
                s.textContent = n ? String(n) : '';
                s.title = n ? n + (n === 1 ? ' file waits here' : ' files wait here') : '';
            });
        } catch (e) { /* the menu works without the counts */ }
    }
    function start() {
        if (!window.LWAuth || !window.LWAuth.apiGet) { if (++tries < 100) setTimeout(start, 100); return; }
        [800, 2500, 6000].forEach(function (ms) { setTimeout(paint, ms); });   // the sign-in may still be settling
        setInterval(paint, 60000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
