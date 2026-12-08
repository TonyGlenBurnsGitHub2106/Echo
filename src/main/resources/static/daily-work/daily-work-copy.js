(function () {
    'use strict';

    // Story 7014 (Echo, 2026-12-08). Tony: "On echo stories, I need a copy button, such that I can copy the story
    // number and name, kind of like Leonardo stories work." Leonardo's Copy title gives "Countdowns: story #2456";
    // Echo's gives "Countdowns: story W-142".
    //
    // Any button with data-dw-copy="<id>" and data-dw-copy-title="<title>" copies that text. One listener on the
    // document, in the capture phase, so a button sitting in a story's fold head copies without folding the story.
    //
    //   DWCopy.text(id, title)    the copied text
    //   DWCopy.button(id, title, testid)    the button's HTML (icon + "Copy", like the other title-line actions)

    function text(id, title) {
        var t = String(title || '').trim();
        return (t ? t + ': story ' : 'Story ') + 'W-' + id;
    }

    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function button(id, title, testid) {
        return '<button type="button" class="dw-hact" data-dw-copy="' + id + '" data-dw-copy-title="' + esc(title) +
            '" title="Copy the story number and name" data-testid="' + (testid || 'dw-head-copy') + '">&#128203;<span>Copy</span></button>';
    }

    async function copy(b) {
        var t = text(b.getAttribute('data-dw-copy'), b.getAttribute('data-dw-copy-title'));
        try {
            if (window.Picasso && window.Picasso.copyText) await window.Picasso.copyText(t);
            else await navigator.clipboard.writeText(t);
            // A no-action confirmation may fade (house rule): show it on the button itself for a moment.
            var span = b.querySelector('span:last-child'), was = span ? span.textContent : '';
            if (span) { span.textContent = 'Copied'; window.setTimeout(function () { span.textContent = was; }, 1500); }
            var bar = document.getElementById('statusBar');
            if (bar) bar.textContent = 'Copied: ' + t;
        } catch (e) {
            if (window.Picasso && window.Picasso.error) window.Picasso.error('Copying failed. The clipboard was not available.');
        }
    }

    document.addEventListener('click', function (ev) {
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-dw-copy]') : null;
        if (!b) return;
        ev.preventDefault();
        ev.stopPropagation();
        copy(b);
    }, true);

    window.DWCopy = { text: text, button: button };
})();
