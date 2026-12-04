/* ------------------------------------------------------------------------
   PicassoCrumbs -- "Hansel - Breadcrumb Trail" (Leonardo Terms: Breadcrumb
   Trail, alias Hansel). 2026-10-28, first built for Health Records II.

   Tony: "Each page in the health system needs to be able to get back to the
   home page/pages." Then: "I like the bread crumb links at the top ... Make
   it as reusable as you can. Make a way to hide it in a page also, as it
   could wrap and take up cell phone space."

   What it is: the short line of links over a page's title that names every
   page above this one, home first --  Health Records II > Samantha Burns.
   Each name is a link back. It is always in sight (never under a roll-up).

   Hiding: the trail ends in a small hide button. Hidden, it shrinks to one
   small round back button (a single angle) -- set beside the title when the
   page says where (opts.stubBefore), so a hidden trail takes no line at all.
   Tapping that brings the trail back. The choice is remembered in the
   database per page AND per device (PicassoViewState.deviceKey), so the
   phone can hide it while the desk keeps it.

   Two ways to use it:

     1. Markup, no script of your own (auto-enhanced on load, like
        PicassoSelect):
          <nav class="pcr" data-crumbs-page="vehicles.vehicle">
              <a href="/vehicles/vehicles.html">Vehicles</a>
          </nav>
        data-crumbs-stub-before="#id" names the element the hidden button
        sits before (optional).

     2. Script, when the names come from data:
          PicassoCrumbs.render(host, [
              { label: 'Health Records II', href: '/health-ii/index.html', testid: 'hii-path-home' },
              { label: 'Samantha Burns',   href: '/health-ii/person.html?id=2' }
          ], { page: 'health-ii.issue', stubBefore: titleEl });
        host is any element (a <nav class="pcr"> is best). An empty list
        hides it. Call again whenever the names change.

   Colors: the links take the color of what they sit on (currentColor), so
   the trail reads on a dark header and on a light page alike. A page can
   set --pcr-ink / --pcr-ink-hover on the nav to tint it.

   Needs picasso-crumbs.css. Works without PicassoViewState (then it simply
   is not remembered). ASCII only.
   ------------------------------------------------------------------------ */
(function () {
    'use strict';

    var PREFIX = 'crumbs.hidden.';

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function stateKey(page) {
        var VS = window.PicassoViewState;
        return VS ? VS.deviceKey(PREFIX + page) : null;
    }
    function isHidden(page) {
        var VS = window.PicassoViewState, k = page && stateKey(page);
        return !!(k && VS.get(k) === '1');
    }
    function remember(page, hidden) {
        var VS = window.PicassoViewState, k = page && stateKey(page);
        if (k) VS.set(k, hidden ? '1' : '0');
    }

    function testidOf(s, i, page) {
        return s.testid || ('pcr-' + (page ? page.replace(/[^a-z0-9]+/gi, '-') + '-' : '') + i);
    }

    /** Draws (or redraws) the trail. steps = [{ label, href, testid }], home first. */
    function render(host, steps, opts) {
        if (!host) return;
        opts = opts || {};
        var page = opts.page || host.getAttribute('data-crumbs-page') || '';
        host._pcr = { steps: steps || [], opts: opts, page: page };
        host.classList.add('pcr');
        if (!host.getAttribute('aria-label')) host.setAttribute('aria-label', 'Back to');
        if (page) host.setAttribute('data-crumbs-page', page);
        paint(host);
    }

    function stubFor(host) {
        if (host._pcrStub) return host._pcrStub;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'pcr-stub';
        b.innerHTML = '&lsaquo;';
        b.setAttribute('data-testid', 'pcr-show');
        b.addEventListener('click', function () { setHidden(host, false); });
        host._pcrStub = b;
        return b;
    }

    function paint(host) {
        var st = host._pcr;
        var steps = st.steps;
        var hidden = isHidden(st.page);
        var stub = stubFor(host);
        var names = steps.map(function (s) { return s.label; }).join(' > ');
        stub.title = 'Show the way back' + (names ? ': ' + names : '');
        stub.setAttribute('aria-label', stub.title);

        if (!steps.length) {
            host.innerHTML = '';
            host.hidden = true;
            if (stub.parentNode) stub.parentNode.removeChild(stub);
            return;
        }
        // Hidden: the trail goes; the round back button stands where the page asked (or in the trail's place).
        var before = st.opts.stubBefore;
        if (typeof before === 'string') before = document.querySelector(before);
        if (hidden) {
            host.innerHTML = '';
            if (before && before.parentNode) {
                host.hidden = true;
                if (stub.nextSibling !== before) before.parentNode.insertBefore(stub, before);
            } else {
                host.hidden = false;
                host.appendChild(stub);
            }
            return;
        }
        if (stub.parentNode) stub.parentNode.removeChild(stub);
        host.hidden = false;
        host.innerHTML = steps.map(function (s, i) {
            return (i ? '<span class="pcr-sep" aria-hidden="true">&rsaquo;</span>' : '')
                 + '<a href="' + esc(s.href) + '" data-testid="' + esc(testidOf(s, i, st.page)) + '">' + esc(s.label) + '</a>';
        }).join('')
            + '<button type="button" class="pcr-hide" data-testid="pcr-hide" title="Hide the way back on this page (on this device)"'
            + ' aria-label="Hide the way back on this page">&times;</button>';
        host.querySelector('.pcr-hide').addEventListener('click', function () { setHidden(host, true); });
    }

    function setHidden(host, hidden) {
        if (!host._pcr) return;
        remember(host._pcr.page, hidden);
        paint(host);
        if (hidden) { var s = host._pcrStub; if (s && s.focus) s.focus(); }
    }

    /** Markup form: <nav class="pcr" data-crumbs-page="..."><a href>..</a>...</nav> */
    function enhance(nav) {
        if (nav._pcr || nav.hasAttribute('data-crumbs-manual')) return;
        var steps = Array.prototype.map.call(nav.querySelectorAll('a[href]'), function (a, i) {
            return { label: a.textContent.trim(), href: a.getAttribute('href'), testid: a.getAttribute('data-testid') || '' };
        });
        render(nav, steps, { page: nav.getAttribute('data-crumbs-page') || '',
                             stubBefore: nav.getAttribute('data-crumbs-stub-before') || null });
    }
    function enhanceAll(root) {
        Array.prototype.forEach.call((root || document).querySelectorAll('nav.pcr[data-crumbs-page]'), enhance);
    }

    /** After PicassoViewState.sync(...) brings the device's choices down, redraw so they take effect. */
    function refresh() {
        Array.prototype.forEach.call(document.querySelectorAll('.pcr'), function (h) { if (h._pcr) paint(h); });
    }

    window.PicassoCrumbs = { render: render, enhanceAll: enhanceAll, refresh: refresh, isHidden: isHidden };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { enhanceAll(); });
    else enhanceAll();
    // The device's remembered choice may arrive from the server after the first draw.
    if (window.PicassoViewState) {
        window.PicassoViewState.sync(window.PicassoViewState.deviceKey(PREFIX)).then(function (changed) { if (changed) refresh(); }, function () {});
    }
})();
