/* Story 7012 (Echo, 2026-12-08): say so in plain words when Echo is running but cannot reach its database.
 *
 * After a restart SQL Server can be slower to start than Echo. Echo then runs, but signing in and every list
 * fail with errors that say nothing useful. This asks the open /api/system/health when the page opens and
 * whenever the window comes back into view; while the database is down it shows a red band at the top of the
 * page and asks again every 10 seconds, and the band goes away by itself once SQL Server answers.
 *
 * Loaded by the main menu (index.html), which is also the sign-in page.
 */
(function () {
    'use strict';
    if (window.EchoDatabaseDown) return;

    var BAND_ID = 'echoDbDown';
    var RETRY_MS = 10000;
    var timer = null;

    function band() {
        var el = document.getElementById(BAND_ID);
        if (el) return el;
        el = document.createElement('div');
        el.id = BAND_ID;
        el.setAttribute('data-testid', 'db-down');
        el.setAttribute('role', 'alert');
        el.style.cssText = 'position:sticky;top:0;z-index:9000;background:#8B1A1A;color:#FFFFFF;padding:10px 16px;' +
            'font:11pt/1.45 Segoe UI,Arial,sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.25)';
        el.innerHTML = '<strong>Echo cannot reach its database.</strong> Echo is running, but SQL Server is not answering, ' +
            'so signing in and your lists will not work yet. After a restart SQL Server can take a few minutes to start. ' +
            'Echo keeps trying, and this note goes away by itself when it answers. ' +
            '<span style="opacity:.85">If it stays, look in the Echo folder at logs\\start.log.</span>';
        document.body.insertBefore(el, document.body.firstChild);
        return el;
    }

    function hide() {
        var el = document.getElementById(BAND_ID);
        if (el) el.parentNode.removeChild(el);
    }

    async function check() {
        if (timer) { clearTimeout(timer); timer = null; }
        var down = false;
        try {
            var r = await fetch('/api/system/health', { cache: 'no-store' });
            if (r.status === 503) down = true;
            else if (r.ok) { var d = await r.json(); down = !!(d && d.ok === false); }
        } catch (e) {
            return;   // Echo itself is not answering: the browser already says so
        }
        if (down) { band(); timer = setTimeout(check, RETRY_MS); }
        else hide();
    }

    function start() {
        check();
        document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
    }

    window.EchoDatabaseDown = { check: check };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
