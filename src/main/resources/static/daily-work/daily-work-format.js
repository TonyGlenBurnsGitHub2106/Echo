/* Story 6958 (Echo notes, step 1 of SPIKE 6952): bullets, bold and indents in Daily Work.
 *
 * Tony (2026-12-05): "Ok. Let's do 1 and 2." Step 1 = Daily Work's notes, item details and What I did show
 * their formatting, and every box that takes one gets a small toolbar (Bold, Italic, Bullets, Numbers, Indent,
 * Outdent, Link). Enter keeps a list going, Tab indents a list line, and pasting from Outlook, Teams, Word or a
 * web page keeps the bullets and bold.
 *
 * A formatted note is saved as ordinary text with marks in it (**bold**, "- " bullets, four spaces to indent),
 * so search, print and the API keep working and old notes show as they always did. The box stays a plain
 * TEXTAREA on purpose: phone typing, autocorrect and dictation behave exactly as before.
 *
 * The text functions under "pure" are Leonardo Codex's writing helpers (codex/codex-insert.js, Story 3510),
 * copied under the same names so a later fix there can be carried across. Echo takes only these; the Codex
 * slash menu, page links and blocks have no place in Daily Work.
 *
 *   DWFormat.attach(textarea)   the toolbar and the smart typing for one box (twice is harmless)
 *   DWFormat.enhance(root)      attach to every note box inside root
 *   DWFormat.md(text, cut)      formatted, safe HTML for a template (put it in an element with class sl-md)
 *   DWFormat.plain(text, max)   the words with the marks taken out, for a one-line place
 *
 * Every note box on a Daily Work page is found on its own (a watcher on the page), so a sheet built later
 * gets its toolbar without being wired: a TEXTAREA with class dw-nm-text or dw-note-text, id fldWorkDone,
 * or the attribute data-dw-format.
 */
(function () {
    'use strict';
    if (window.DWFormat) return;

    // A no-break space, built so this file stays ASCII. (\s already matches it.)
    var SPACE_RUN = new RegExp('[ \\t' + String.fromCharCode(160) + ']+', 'g');

    // =====================================================================
    // Pure text functions (from codex-insert.js, Story 3510)
    // =====================================================================

    function lineStartOf(v, pos) { return v.lastIndexOf('\n', pos - 1) + 1; }
    function lineEndOf(v, pos) { var i = v.indexOf('\n', pos); return i < 0 ? v.length : i; }
    function res(value, start, end) { return { value: value, start: start, end: (end == null ? start : end) }; }

    /** True when pos sits inside a fenced code block (``` or ~~~). */
    function inFence(v, pos) {
        var lines = v.slice(0, lineStartOf(v, pos)).split('\n');
        var open = null;
        for (var i = 0; i < lines.length; i++) {
            var m = /^\s*(```+|~~~+)/.exec(lines[i]);
            if (!m) continue;
            var ch = m[1].charAt(0);
            if (open === null) open = ch;
            else if (open === ch) open = null;
        }
        return open !== null;
    }

    /** Wrap the selection (or a placeholder) in before/after; unwrap when already wrapped. */
    function wrap(v, s, e, before, after, placeholder) {
        if (after == null) after = before;
        var sel = v.slice(s, e);
        if (sel && v.slice(s - before.length, s) === before && v.slice(e, e + after.length) === after) {
            return res(v.slice(0, s - before.length) + sel + v.slice(e + after.length),
                       s - before.length, e - before.length);
        }
        if (sel.length >= before.length + after.length && sel.slice(0, before.length) === before &&
            sel.slice(sel.length - after.length) === after && before !== '') {
            var inner = sel.slice(before.length, sel.length - after.length);
            return res(v.slice(0, s) + inner + v.slice(e), s, s + inner.length);
        }
        var body = sel || placeholder || '';
        return res(v.slice(0, s) + before + body + after + v.slice(e),
                   s + before.length, s + before.length + body.length);
    }

    var PREFIX_STRIP = /^(\s*)(#{1,6} |> |[-*+] \[[ xX]\] |[-*+] |\d+[.)] )?/;

    /** Toggle a line prefix over every line the selection touches. kind: h1 h2 h3 ul ol quote action */
    function prefixLines(v, s, e, kind) {
        var ls = lineStartOf(v, s);
        var le = lineEndOf(v, (e > s && v.charAt(e - 1) === '\n') ? e - 1 : e);
        var lines = v.slice(ls, le).split('\n');
        function want(i) {
            switch (kind) {
                case 'h1': return '# ';
                case 'h2': return '## ';
                case 'h3': return '### ';
                case 'ul': return '- ';
                case 'ol': return (i + 1) + '. ';
                case 'quote': return '> ';
                case 'action': return '- [ ] ';
            }
            return '';
        }
        function has(line, i) {
            var m = PREFIX_STRIP.exec(line);
            var cur = m[2] || '';
            if (kind === 'ol') return /^\d+[.)] $/.test(cur);
            if (kind === 'action') return /^[-*+] \[[ xX]\] $/.test(cur);
            if (kind === 'ul') return /^[-*+] $/.test(cur);
            return cur === want(i);
        }
        var nonBlank = lines.filter(function (l) { return l.trim() !== ''; });
        var allHave = nonBlank.length > 0 && lines.every(function (l, i) { return l.trim() === '' || has(l, i); });
        var n = 0;
        var out = lines.map(function (line) {
            if (line.trim() === '' && lines.length > 1) return line;
            var m = PREFIX_STRIP.exec(line);
            var indent = m[1] || '';
            var rest = line.slice(m[0].length);
            if (allHave) return indent + rest;
            var p = want(n); n++;
            return indent + p + rest;
        });
        var text = out.join('\n');
        var nv = v.slice(0, ls) + text + v.slice(le);
        if (s === e) {
            var delta = text.length - (le - ls);
            return res(nv, Math.max(ls, s + delta));
        }
        return res(nv, ls, ls + text.length);
    }

    function insertInline(v, s, e, text, selFrom, selTo) {
        var nv = v.slice(0, s) + text + v.slice(e);
        if (selFrom != null) return res(nv, s + selFrom, s + (selTo == null ? selFrom : selTo));
        return res(nv, s + text.length);
    }

    /** Insert a block on its own lines, with a blank line either side where needed. */
    function insertBlock(v, s, e, text, selFrom, selTo) {
        var before = v.slice(0, s), after = v.slice(e);
        var lead = '';
        if (before.length) {
            if (/\n\s*\n$/.test(before) || /^\s*$/.test(before)) lead = '';
            else if (/\n$/.test(before)) lead = '\n';
            else lead = '\n\n';
        }
        var trail = '';
        if (!after.length) trail = '\n';
        else if (/^\n\s*\n/.test(after) || /^\n$/.test(after)) trail = '';
        else if (/^\n/.test(after)) trail = '\n';
        else trail = '\n\n';
        var nv = before + lead + text + trail + after;
        var base = before.length + lead.length;
        if (selFrom != null) return res(nv, base + selFrom, base + (selTo == null ? selFrom : selTo));
        var caret = base + text.length + (trail ? 1 : 0);
        if (!trail && after.charAt(0) === '\n') caret = base + text.length + 1;
        return res(nv, Math.min(caret, nv.length));
    }

    var LIST_LINE = /^(\s*(?:>\s?)*)(?:([-*+]) (\[[ xX]\] )?|(\d+)([.)]) )?(.*)$/;

    /** Enter pressed at caret (collapsed): continue a list, numbered list, task line or quote.
     *  An empty item ends the list. null = not ours. */
    function continueList(v, caret) {
        if (inFence(v, caret)) return null;
        var ls = lineStartOf(v, caret), le = lineEndOf(v, caret);
        var line = v.slice(ls, le);
        var m = LIST_LINE.exec(line);
        if (!m) return null;
        var lead = m[1] || '';
        var isQuote = lead.indexOf('>') >= 0;
        var bullet = m[2], box = m[3], num = m[4], numSep = m[5], rest = m[6] || '';
        if (!isQuote && !bullet && !num) return null;
        var prefixLen = line.length - rest.length;
        if (caret - ls < prefixLen) return null;
        if (rest.trim() === '') {
            var keep = '';
            if (isQuote && (bullet || num)) keep = lead;
            return res(v.slice(0, ls) + keep + v.slice(le), ls + keep.length);
        }
        var next = lead;
        if (isQuote && !/\s$/.test(next)) next += ' ';
        if (bullet) next += bullet + ' ' + (box ? '[ ] ' : '');
        else if (num) next += (parseInt(num, 10) + 1) + numSep + ' ';
        var ins = '\n' + next;
        return res(v.slice(0, caret) + ins + v.slice(caret), caret + ins.length);
    }

    var INDENT = '    ';
    var LIST_ITEM = /^\s*(?:>\s?)*(?:[-*+] |\d+[.)] )/;

    /** Indent / outdent list lines. null when the caret is not on a list line (the key keeps its meaning). */
    function indentLines(v, s, e, outdent) {
        var ls = lineStartOf(v, s);
        var le = lineEndOf(v, (e > s && v.charAt(e - 1) === '\n') ? e - 1 : e);
        var lines = v.slice(ls, le).split('\n');
        var multi = lines.length > 1;
        if (!multi && !LIST_ITEM.test(lines[0])) return null;
        var firstDelta = 0, total = 0;
        var out = lines.map(function (line, i) {
            var nl = line;
            if (outdent) {
                var m = /^(\t| {1,4})/.exec(line);
                if (m) nl = line.slice(m[0].length);
            } else if (line.trim() !== '' || !multi) {
                nl = INDENT + line;
            }
            var d = nl.length - line.length;
            if (i === 0) firstDelta = d;
            total += d;
            return nl;
        });
        var nv = v.slice(0, ls) + out.join('\n') + v.slice(le);
        if (total === 0) return res(v, s, e);
        var ns = Math.max(ls, s + firstDelta);
        var ne = Math.max(ns, e + total);
        return res(nv, ns, ne);
    }

    function cell(text) {
        return String(text == null ? '' : text).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
    }

    /** A markdown table from a grid of strings. The first row is the header. */
    function tableFromCells(rows, header) {
        rows = (rows || []).filter(function (r) { return r && r.length; });
        if (!rows.length) return '';
        var cols = 0;
        rows.forEach(function (r) { if (r.length > cols) cols = r.length; });
        function line(r) {
            var out = [];
            for (var i = 0; i < cols; i++) out.push(cell(r[i]));
            return '| ' + out.join(' | ') + ' |';
        }
        var sep = [];
        for (var i = 0; i < cols; i++) sep.push('---');
        var lines = [];
        var body = rows;
        if (header === false) {
            var blank = []; for (var b = 0; b < cols; b++) blank.push('');
            lines.push(line(blank));
        } else {
            lines.push(line(rows[0]));
            body = rows.slice(1);
        }
        lines.push('| ' + sep.join(' | ') + ' |');
        body.forEach(function (r) { lines.push(line(r)); });
        return lines.join('\n');
    }

    /** Spreadsheet cells (tab separated) -> a markdown table, or null when the text is not a grid. */
    function tsvToTable(text) {
        if (!text || text.indexOf('\t') < 0) return null;
        var lines = String(text).replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
        if (!lines.length) return null;
        var allLeadTab = true, cols = 0;
        for (var i = 0; i < lines.length; i++) {
            if (lines[i].indexOf('\t') < 0) return null;
            if (lines[i].charAt(0) !== '\t') allLeadTab = false;
            var n = lines[i].split('\t').length;
            if (n > cols) cols = n;
        }
        if (allLeadTab) return null;
        if (cols < 2) return null;
        var rows = lines.map(function (l) { return l.split('\t'); });
        return tableFromCells(rows, true);
    }

    function isUrl(text) {
        return /^(https?:\/\/|mailto:)[^\s]+$/i.test(String(text || '').trim());
    }

    function emitLink(text, url) {
        var u = String(url || '').trim().replace(/\s/g, '%20').replace(/\)/g, '%29');
        var t = String(text || '').replace(/[\[\]]/g, '').trim() || u;
        return '[' + t + '](' + u + ')';
    }

    // ---- HTML -> markdown (a paste from Outlook, Teams, Word or a web page) ----------------------

    var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, HEAD: 1, META: 1, LINK: 1, TITLE: 1, NOSCRIPT: 1, IFRAME: 1, OBJECT: 1, SVG: 1, BUTTON: 1, INPUT: 1, SELECT: 1, TEXTAREA: 1 };
    var BLOCK_TAGS = { P: 1, DIV: 1, SECTION: 1, ARTICLE: 1, HEADER: 1, FOOTER: 1, MAIN: 1, ASIDE: 1, NAV: 1, FIGURE: 1, FIGCAPTION: 1, ADDRESS: 1, DL: 1, DT: 1, DD: 1, FORM: 1, FIELDSET: 1, DETAILS: 1, SUMMARY: 1, TR: 1 };

    function hasStructure(html) {
        return /<(h[1-6]|ul|ol|li|table|a\s|strong|b|em|i|blockquote|pre|code)[\s>]/i.test(String(html || ''));
    }

    function styleOf(node) { return (node.getAttribute && node.getAttribute('style') || '').toLowerCase(); }

    function inlineText(node) {
        return mdInline(node).replace(/\s*\n\s*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();
    }

    function wrapMark(text, mark) {
        var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
        if (!m[2]) return text;
        return m[1] + mark + m[2] + mark + m[3];
    }

    function mdInline(node) {
        var out = '';
        for (var c = node.firstChild; c; c = c.nextSibling) out += mdNodeInline(c);
        return out;
    }

    function mdNodeInline(n) {
        if (n.nodeType === 3) return n.nodeValue.replace(/\s+/g, ' ');
        if (n.nodeType !== 1) return '';
        var tag = n.tagName.toUpperCase();
        if (SKIP_TAGS[tag]) return '';
        var st = styleOf(n);
        switch (tag) {
            case 'BR': return '\n';
            case 'STRONG': case 'B':
                if (/font-weight:\s*(normal|400)/.test(st)) return mdInline(n);
                return wrapMark(mdInline(n), '**');
            case 'EM': case 'I': return wrapMark(mdInline(n), '*');
            case 'CODE': case 'KBD': case 'SAMP': case 'TT':
                var t = n.textContent.replace(/\s+/g, ' ');
                return t.trim() ? '`' + t.replace(/`/g, '\'') + '`' : '';
            case 'A':
                var href = n.getAttribute('href') || '';
                var text = inlineText(n);
                if (!text) return '';
                if (!/^(https?:|mailto:)/i.test(href)) return text;
                return emitLink(text, href);
            case 'IMG':
                return '';   // Echo: a pasted picture is not carried into a note (Story 6958)
            case 'SPAN': case 'FONT':
                var inner = mdInline(n);
                if (/font-weight:\s*(bold|[6-9]00)/.test(st)) inner = wrapMark(inner, '**');
                if (/font-style:\s*italic/.test(st)) inner = wrapMark(inner, '*');
                return inner;
            default:
                return mdInline(n);
        }
    }

    function isBlockEl(n) {
        if (n.nodeType !== 1) return false;
        var t = n.tagName.toUpperCase();
        return !!BLOCK_TAGS[t] || /^(H[1-6]|UL|OL|LI|TABLE|PRE|BLOCKQUOTE|HR)$/.test(t);
    }

    function hasBlockChild(n) {
        for (var c = n.firstChild; c; c = c.nextSibling) if (isBlockEl(c)) return true;
        return false;
    }

    function mdList(listEl, depth) {
        var ordered = listEl.tagName.toUpperCase() === 'OL';
        var i = parseInt(listEl.getAttribute('start'), 10) || 1;
        var lines = [];
        for (var li = listEl.firstChild; li; li = li.nextSibling) {
            if (li.nodeType !== 1) continue;
            var tag = li.tagName.toUpperCase();
            if (tag === 'UL' || tag === 'OL') { lines.push(mdList(li, depth + 1)); continue; }
            if (tag !== 'LI') continue;
            var text = '', nested = [];
            for (var c = li.firstChild; c; c = c.nextSibling) {
                if (c.nodeType === 1 && /^(UL|OL)$/i.test(c.tagName)) nested.push(mdList(c, depth + 1));
                else if (c.nodeType === 1 && isBlockEl(c) && !/^(UL|OL)$/i.test(c.tagName)) text += ' ' + inlineText(c);
                else text += mdNodeInline(c);
            }
            text = text.replace(/\s*\n\s*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();
            var pad = ''; for (var d = 0; d < depth; d++) pad += INDENT;
            lines.push(pad + (ordered ? (i++) + '. ' : '- ') + text);
            nested.forEach(function (x) { if (x) lines.push(x); });
        }
        return lines.join('\n');
    }

    function mdTable(tableEl) {
        var rows = [];
        var trs = tableEl.querySelectorAll('tr');
        for (var i = 0; i < trs.length; i++) {
            if (trs[i].closest('table') !== tableEl) continue;
            var cells = [];
            for (var c = trs[i].firstChild; c; c = c.nextSibling) {
                if (c.nodeType === 1 && /^(TD|TH)$/i.test(c.tagName)) cells.push(inlineText(c));
            }
            if (cells.length) rows.push(cells);
        }
        return tableFromCells(rows, true);
    }

    function mdBlocks(node, out) {
        var run = '';
        function flush() {
            var t = run.replace(/[ \t]*\n[ \t]*/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
            if (t) out.push(t);
            run = '';
        }
        for (var c = node.firstChild; c; c = c.nextSibling) {
            if (c.nodeType === 3) { run += c.nodeValue.replace(/\s+/g, ' '); continue; }
            if (c.nodeType !== 1) continue;
            var tag = c.tagName.toUpperCase();
            if (SKIP_TAGS[tag]) continue;
            if (!isBlockEl(c)) { run += mdNodeInline(c); continue; }
            flush();
            var hm = /^H([1-6])$/.exec(tag);
            if (hm) {
                var ht = inlineText(c).replace(/\*\*/g, '');
                if (ht) out.push(new Array(parseInt(hm[1], 10) + 1).join('#') + ' ' + ht);
            } else if (tag === 'UL' || tag === 'OL') {
                var l = mdList(c, 0); if (l) out.push(l);
            } else if (tag === 'TABLE') {
                var tb = mdTable(c); if (tb) out.push(tb);
            } else if (tag === 'PRE') {
                var code = c.textContent.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
                if (code.trim()) out.push('```\n' + code + '\n```');
            } else if (tag === 'BLOCKQUOTE') {
                var inner = []; mdBlocks(c, inner);
                if (inner.length) out.push(inner.join('\n\n').split('\n').map(function (x) { return x ? '> ' + x : '>'; }).join('\n'));
            } else if (tag === 'HR') {
                out.push('---');
            } else if (hasBlockChild(c)) {
                mdBlocks(c, out);
            } else {
                var t = mdInline(c).replace(/[ \t]*\n[ \t]*/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
                if (t) out.push(t);
            }
        }
        flush();
    }

    /** Rich HTML (a browser page, Outlook, Word) -> clean markdown. */
    function htmlToMarkdown(html) {
        if (!html) return '';
        var doc;
        try { doc = new DOMParser().parseFromString(String(html), 'text/html'); } catch (e) { return ''; }
        if (!doc || !doc.body) return '';
        var out = [];
        mdBlocks(doc.body, out);
        return out.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
    }

    function plainOfHtml(html) {
        try {
            var doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
            return (doc.body.textContent || '').replace(SPACE_RUN, ' ').trim();
        } catch (e) { return ''; }
    }

    /** Apply {value,start,end} to the textarea as ONE undoable edit where the browser allows it. */
    function applyEdit(ta, r) {
        if (!r) return;
        var old = ta.value, nv = r.value;
        if (old !== nv) {
            var p = 0, max = Math.min(old.length, nv.length);
            while (p < max && old.charCodeAt(p) === nv.charCodeAt(p)) p++;
            var so = old.length, sn = nv.length;
            while (so > p && sn > p && old.charCodeAt(so - 1) === nv.charCodeAt(sn - 1)) { so--; sn--; }
            var ins = nv.slice(p, sn);
            var done = false;
            try {
                ta.focus();
                ta.setSelectionRange(p, so);
                if (document.queryCommandSupported && document.queryCommandSupported('insertText')) {
                    done = ins === '' ? document.execCommand('delete', false, null)
                                      : document.execCommand('insertText', false, ins);
                }
            } catch (e) { done = false; }
            if (!done || ta.value !== nv) {
                ta.value = nv;
                try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) { /* old browser */ }
            }
        }
        try { ta.focus(); ta.setSelectionRange(r.start, r.end); } catch (e3) { /* detached */ }
    }

    // =====================================================================
    // Echo's own (Story 6958)
    // =====================================================================

    /** Indent from the toolbar. A list line moves in one level, as Tab does. A plain line cannot be shown
     *  indented in this kind of text (four spaces would turn it into a code box), so it becomes a bullet. */
    function indentAny(v, s, e) {
        return indentLines(v, s, e, false) || prefixLines(v, s, e, 'ul');
    }

    /** The Link button: [the selected words](address), with "address" selected to type over. A selected web
     *  address becomes its own link. */
    function linkAt(v, s, e) {
        var sel = v.slice(s, e);
        if (isUrl(sel)) return insertInline(v, s, e, emitLink(sel, sel));
        var text = String(sel || 'link text').replace(/[\[\]]/g, '').replace(/\s*\n\s*/g, ' ');
        var md = '[' + text + '](address)';
        return insertInline(v, s, e, md, text.length + 3, text.length + 3 + 'address'.length);
    }

    /** The keyboard set: Ctrl (Cmd) + B bold, I italic, K link; Ctrl+Shift+7 numbers, Ctrl+Shift+8 bullets. */
    function hotkeyAction(e) {
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return '';
        var k = String(e.key || '').toLowerCase(), code = String(e.code || '');
        if (!e.shiftKey) return { b: 'bold', i: 'italic', k: 'link' }[k] || '';
        return { Digit7: 'ol', Digit8: 'ul' }[code] || '';
    }

    function act(ta, key) {
        var s = ta.selectionStart || 0, e = ta.selectionEnd || 0, v = ta.value, r = null;
        switch (key) {
            case 'bold': r = wrap(v, s, e, '**', '**', 'bold words'); break;
            case 'italic': r = wrap(v, s, e, '*', '*', 'words'); break;
            case 'ul': r = prefixLines(v, s, e, 'ul'); break;
            case 'ol': r = prefixLines(v, s, e, 'ol'); break;
            case 'indent': r = indentAny(v, s, e); break;
            case 'outdent': r = indentLines(v, s, e, true) || res(v, s, e); break;
            case 'link': r = linkAt(v, s, e); break;
        }
        if (r) applyEdit(ta, r);
    }

    var BUTTONS = [
        { key: 'bold', html: '<b>B</b>', title: 'Bold (Ctrl+B)' },
        { key: 'italic', html: '<i>I</i>', title: 'Italic (Ctrl+I)' },
        { key: 'ul', html: '&#8226;&#8226;', title: 'Bullets (Ctrl+Shift+8)' },
        { key: 'ol', html: '1.', title: 'Numbered list (Ctrl+Shift+7)' },
        { key: 'outdent', html: '&#8676;', title: 'Outdent (Shift+Tab on a bullet)' },
        { key: 'indent', html: '&#8677;', title: 'Indent (Tab on a bullet; a plain line becomes a bullet)' },
        { key: 'link', html: '&#128279;', title: 'Link (Ctrl+K)' },
        { key: 'look', html: 'Aa', title: 'Font and size (remembered)', cls: ' dwf-look' },
        { key: 'raw', html: '&lt;/&gt;', title: 'Show the marks (the text exactly as it is saved)', cls: ' dwf-raw' }
    ];

    // ---- Story 6958 (Tony, 2026-12-05 comment): "I also want the ability to change and "remember" font type
    // and size." The Aa button picks the font and the size of note text in Daily Work: the boxes you write in and
    // every formatted note, detail and What I did on the page. Remembered for the person in Echo's database
    // (PicassoViewState), so the PC and the phone agree.

    var LOOK_FONT = 'echo.dw.noteFont', LOOK_SIZE = 'echo.dw.noteSize';
    var FONTS = [
        { v: '', label: 'Normal font' },
        { v: 'Arial, Helvetica, sans-serif', label: 'Arial' },
        { v: 'Calibri, Carlito, sans-serif', label: 'Calibri' },
        { v: 'Cambria, Caladea, Georgia, serif', label: 'Cambria' },
        { v: 'Consolas, Menlo, monospace', label: 'Consolas' },
        { v: 'Georgia, serif', label: 'Georgia' },
        { v: '"Segoe UI", Roboto, sans-serif', label: 'Segoe UI' },
        { v: '"Times New Roman", Times, serif', label: 'Times New Roman' },
        { v: 'Verdana, Geneva, sans-serif', label: 'Verdana' }
    ];
    var SIZES = ['', '12', '13', '14', '15', '16', '18', '20', '22', '24'];

    function vsGet(k) { try { return (window.PicassoViewState && window.PicassoViewState.get(k)) || ''; } catch (e) { return ''; } }
    function vsSet(k, v) { try { if (window.PicassoViewState) window.PicassoViewState.set(k, v); } catch (e) { /* next time */ } }

    function lookFont() { var f = vsGet(LOOK_FONT); return FONTS.some(function (x) { return x.v === f; }) ? f : ''; }
    function lookSize() { var s = vsGet(LOOK_SIZE); return SIZES.indexOf(s) >= 0 ? s : ''; }

    /** Put the remembered font and size on the page (two variables on the page root, used by daily-work-items.css). */
    function applyLook() {
        var root = document.documentElement, f = lookFont(), s = lookSize();
        if (f) root.style.setProperty('--dwf-font', f); else root.style.removeProperty('--dwf-font');
        if (s) root.style.setProperty('--dwf-size', s + 'px'); else root.style.removeProperty('--dwf-size');
        root.classList.toggle('dwf-has-font', !!f);
        root.classList.toggle('dwf-has-size', !!s);
    }

    function setLook(font, size) {
        if (font != null) vsSet(LOOK_FONT, font);
        if (size != null) vsSet(LOOK_SIZE, size);
        applyLook();
    }

    function lookRowHtml() {
        return '<div class="dwf-lookrow" hidden data-testid="dwf-lookrow">' +
            '<select class="dwf-font" aria-label="Font" data-testid="dwf-font">' +
                FONTS.map(function (f) { return '<option value="' + esc(f.v || 'normal') + '">' + esc(f.label) + '</option>'; }).join('') +
            '</select>' +
            '<select class="dwf-size" aria-label="Size" data-testid="dwf-size">' +
                SIZES.map(function (s) { return '<option value="' + (s || 'normal') + '">' + (s ? 'Size ' + s : 'Normal size') + '</option>'; }).join('') +
            '</select>' +
        '</div>';
    }

    // ---- Story 6959: edit what you see --------------------------------------------------------------
    //
    // Tony (2026-12-05): "those are codes I don't want see. Instead, ideally, I just want to see the text I am
    // editing as its effect, so bold. Under the hood, the codes would save."
    //
    // Each note box becomes an editable area showing the formatting (bold looks bold, bullets are bullets). The
    // TEXTAREA stays in the page, hidden, and always holds the marked text: every edit is turned back into marks
    // (htmlToMarkdown) and written there, so every page that reads box.value, the sheets' "anything typed?" check
    // and the save calls work unchanged. A page that SETS box.value (opening a sheet, clearing a box) redraws the
    // editable area, because the box's value property is wrapped for that one box. The </> button shows the marks
    // themselves in the old plain box, for the rare fix by hand; tap it again to go back.

    var VALUE = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');

    function rawValue(ta) { return VALUE.get.call(ta); }

    /** The marked text the editable area stands for. */
    function richToMarks(div) {
        var md = htmlToMarkdown(div.innerHTML);
        return md;
    }

    function inside(node, tag, stop) {
        for (var n = node; n && n !== stop; n = n.parentNode) if (n.nodeType === 1 && n.tagName === tag) return n;
        return null;
    }

    function selectionIn(div) {
        var s = window.getSelection();
        return s && s.rangeCount && div.contains(s.anchorNode) ? s : null;
    }

    function exec(cmd, arg) {
        try { return document.execCommand(cmd, false, arg == null ? null : arg); } catch (e) { return false; }
    }

    function attach(ta) {
        if (!ta || ta.tagName !== 'TEXTAREA' || ta.getAttribute('data-dwf') || !ta.parentNode) return;
        ta.setAttribute('data-dwf', '1');
        var raw = false, syncing = false, savedRange = null;

        var bar = document.createElement('div');
        bar.className = 'dwf-bar';
        bar.setAttribute('role', 'toolbar');
        bar.setAttribute('aria-label', 'Formatting');
        bar.setAttribute('data-testid', 'dwf-bar');
        bar.innerHTML = BUTTONS.map(function (b) {
            return '<button type="button" class="dwf-btn' + (b.cls || '') + '" tabindex="-1" data-dwf-act="' + b.key + '" title="' + b.title +
                '" aria-label="' + b.title + '" data-testid="dwf-' + b.key + '">' + b.html + '</button>';
        }).join('') +
            '<div class="dwf-linkrow" hidden data-testid="dwf-linkrow">' +
                '<input type="text" class="dwf-linkurl" placeholder="Web address (https://...)" autocomplete="off" data-testid="dwf-link-url" data-voice-skip="true">' +
                '<button type="button" class="dwf-btn" data-dwf-link="add" data-testid="dwf-link-add">Add</button>' +
                '<button type="button" class="dwf-btn" data-dwf-link="cancel" data-testid="dwf-link-cancel">Cancel</button>' +
            '</div>' + lookRowHtml();
        ta.parentNode.insertBefore(bar, ta);

        var div = document.createElement('div');
        div.className = String(ta.className || '').replace(/\bdw-note-text\b/, 'dw-note-rich') + ' dwf-rich sl-md';
        div.contentEditable = 'true';
        div.setAttribute('role', 'textbox');
        div.setAttribute('aria-multiline', 'true');
        div.setAttribute('data-testid', 'dwf-rich');
        if (ta.id) div.setAttribute('data-for', ta.id);
        if (ta.placeholder) div.setAttribute('data-placeholder', ta.placeholder);
        var testid = ta.getAttribute('data-testid'); if (testid) div.setAttribute('data-testid', testid + '-rich');
        div.style.minHeight = Math.max(2, ta.rows || 3) * 1.6 + 'em';
        ta.parentNode.insertBefore(div, ta.nextSibling);
        ta.style.display = 'none';

        function render() {
            var v = rawValue(ta);
            div.innerHTML = v && v.trim() ? md(v) : '';
        }
        function caretToEnd() {
            try {
                div.focus();
                var r = document.createRange(); r.selectNodeContents(div); r.collapse(false);
                var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
            } catch (e) { /* fine */ }
        }
        /** The editable area changed: write its marks into the box, as typing into the box would. */
        function sync() {
            if (!div.textContent.trim() && !div.querySelector('li, img, table')) div.innerHTML = '';
            syncing = true;
            VALUE.set.call(ta, richToMarks(div));
            syncing = false;
            try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* old browser */ }
        }

        // A page that sets the box's value redraws the editable area.
        Object.defineProperty(ta, 'value', {
            configurable: true,
            get: function () { return rawValue(ta); },
            set: function (v) { VALUE.set.call(ta, v); if (!syncing && !raw) render(); }
        });
        var nativeFocus = ta.focus;
        ta.focus = function () { if (raw) nativeFocus.apply(ta, arguments); else caretToEnd(); };
        ta.addEventListener('focus', function () { if (!raw) caretToEnd(); });   // a tap on the box's label

        render();
        if (document.activeElement === ta) caretToEnd();   // the sheet focused the box before it was found

        try { exec('styleWithCSS', false); exec('defaultParagraphSeparator', 'p'); } catch (e) { /* fine */ }
        div.addEventListener('input', sync);

        function setRaw(on) {
            raw = on;
            ta.style.display = on ? '' : 'none';
            div.style.display = on ? 'none' : '';
            Array.prototype.forEach.call(bar.querySelectorAll('.dwf-btn[data-dwf-act]'), function (b) {
                var k = b.getAttribute('data-dwf-act');
                if (k === 'raw') b.classList.toggle('on', on);
            });
            if (on) { nativeFocus.call(ta); }
            else { render(); caretToEnd(); }
        }

        function inList() {
            var s = selectionIn(div);
            return !!(s && inside(s.anchorNode, 'LI', div));
        }

        function openLink() {
            var s = selectionIn(div);
            savedRange = s ? s.getRangeAt(0).cloneRange() : null;
            var text = s ? String(s.toString()).trim() : '';
            if (isUrl(text)) { exec('createLink', text); sync(); return; }
            var row = bar.querySelector('.dwf-linkrow');
            row.hidden = false;
            var inp = row.querySelector('.dwf-linkurl'); inp.value = ''; inp.focus();
        }
        function addLink() {
            var row = bar.querySelector('.dwf-linkrow'), inp = row.querySelector('.dwf-linkurl');
            var url = String(inp.value || '').trim();
            row.hidden = true;
            if (!url) { caretToEnd(); return; }
            if (!/^(https?:|mailto:)/i.test(url)) url = 'https://' + url.replace(/^\/+/, '');
            div.focus();
            var s = window.getSelection();
            if (savedRange) { s.removeAllRanges(); s.addRange(savedRange); } else caretToEnd();
            if (s.rangeCount && !s.getRangeAt(0).collapsed) exec('createLink', url);
            else exec('insertHTML', '<a href="' + esc(url) + '">' + esc(url) + '</a>&#160;');
            savedRange = null;
            sync();
        }

        function toggleLook() {
            var row = bar.querySelector('.dwf-lookrow');
            row.hidden = !row.hidden;
            bar.querySelector('.dwf-look').classList.toggle('on', !row.hidden);
            if (row.hidden) return;
            var f = row.querySelector('.dwf-font'), z = row.querySelector('.dwf-size');
            f.value = lookFont() || 'normal'; z.value = lookSize() || 'normal';   // a Picasso list shows an empty value as Select
            if (window.PicassoSelect && window.PicassoSelect.refresh) { window.PicassoSelect.refresh(f); window.PicassoSelect.refresh(z); }
        }
        bar.querySelector('.dwf-font').addEventListener('change', function (e) { setLook(e.target.value === 'normal' ? '' : e.target.value, null); });
        bar.querySelector('.dwf-size').addEventListener('change', function (e) { setLook(null, e.target.value === 'normal' ? '' : e.target.value); });

        function richAct(key) {
            if (key === 'raw') { setRaw(!raw); return; }
            if (key === 'look') { toggleLook(); return; }
            if (raw) { act(ta, key); return; }
            if (!selectionIn(div)) caretToEnd();
            switch (key) {
                case 'bold': exec('bold'); break;
                case 'italic': exec('italic'); break;
                case 'ul': exec('insertUnorderedList'); break;
                case 'ol': exec('insertOrderedList'); break;
                case 'indent': if (inList()) exec('indent'); else exec('insertUnorderedList'); break;
                case 'outdent': if (inList()) exec('outdent'); break;
                case 'link': openLink(); return;
            }
            sync();
        }

        // mousedown keeps the selection in the area; the click does the work (a finger fires both).
        bar.addEventListener('mousedown', function (e) {
            if (e.target.closest('.dwf-btn') && !e.target.closest('.dwf-linkrow')) e.preventDefault();
        });
        bar.addEventListener('click', function (e) {
            var l = e.target.closest('[data-dwf-link]');
            if (l) {
                e.preventDefault(); e.stopPropagation();
                if (l.getAttribute('data-dwf-link') === 'add') addLink();
                else { bar.querySelector('.dwf-linkrow').hidden = true; caretToEnd(); }
                return;
            }
            var b = e.target.closest('.dwf-btn[data-dwf-act]'); if (!b || ta.readOnly || ta.disabled) return;
            e.preventDefault();
            e.stopPropagation();
            richAct(b.getAttribute('data-dwf-act'));
        });
        bar.querySelector('.dwf-linkurl').addEventListener('keydown', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); addLink(); }
            else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); bar.querySelector('.dwf-linkrow').hidden = true; caretToEnd(); }
        });

        div.addEventListener('keydown', function (e) {
            if (e.isComposing) return;
            if (e.ctrlKey || e.metaKey) {
                var hot = hotkeyAction(e);
                if (hot === 'bold' || hot === 'italic') { e.preventDefault(); richAct(hot); return; }
                if (hot) { e.preventDefault(); richAct(hot); }
                return;
            }
            if (e.key === 'Tab' && inList()) {
                e.preventDefault();
                exec(e.shiftKey ? 'outdent' : 'indent');
                sync();
            }
        });

        // A paste keeps bullets, bold and links and nothing else (no fonts, colors or pictures).
        div.addEventListener('paste', function (e) {
            var cd = e.clipboardData; if (!cd) return;
            var text = cd.getData('text/plain') || '', html = cd.getData('text/html') || '';
            var s = selectionIn(div);
            if (s && !s.getRangeAt(0).collapsed && isUrl(text)) {
                e.preventDefault(); exec('createLink', text.trim()); sync(); return;
            }
            var marks = tsvToTable(text) || (html && hasStructure(html) ? htmlToMarkdown(html) : '');
            e.preventDefault();
            if (marks) exec('insertHTML', md(marks));
            else exec('insertText', text || plainOfHtml(html));
            sync();
        });
        div.addEventListener('drop', function (e) { e.preventDefault(); });   // no dragged-in pictures or markup

        // The old plain box (shown by </>) keeps the marks helpers: Enter continues a list, Tab indents, paste.
        ta.addEventListener('keydown', function (e) {
            if (!raw || e.isComposing || ta.readOnly) return;
            if (e.ctrlKey || e.metaKey || e.altKey) {
                var hot = hotkeyAction(e);
                if (hot) { e.preventDefault(); act(ta, hot); }
                return;
            }
            var s = ta.selectionStart, en = ta.selectionEnd, v = ta.value;
            if (e.key === 'Enter' && !e.shiftKey && s === en) {
                var r = continueList(v, s);
                if (r) { e.preventDefault(); e.stopPropagation(); applyEdit(ta, r); }
                return;
            }
            if (e.key === 'Tab') {
                var r2 = indentLines(v, s, en, e.shiftKey);
                if (r2) { e.preventDefault(); if (r2.value !== v) applyEdit(ta, r2); }
            }
        });
        ta.addEventListener('paste', function (e) {
            if (!raw || ta.readOnly) return;
            var cd = e.clipboardData; if (!cd) return;
            var text = cd.getData('text/plain') || '', html = cd.getData('text/html') || '';
            var s = ta.selectionStart, en = ta.selectionEnd, v = ta.value;
            if (inFence(v, s)) return;
            if (s !== en && isUrl(text)) {
                e.preventDefault();
                applyEdit(ta, insertInline(v, s, en, emitLink(v.slice(s, en), text.trim())));
                return;
            }
            var table = tsvToTable(text);
            if (table) { e.preventDefault(); applyEdit(ta, insertBlock(v, s, en, table)); return; }
            if (html && hasStructure(html)) {
                var m = htmlToMarkdown(html);
                if (m && m !== text.trim()) {
                    e.preventDefault();
                    applyEdit(ta, /\n/.test(m) ? insertBlock(v, s, en, m) : insertInline(v, s, en, m));
                }
            }
        });
    }

    var SELECTOR = 'textarea.dw-nm-text, textarea.dw-note-text, textarea#fldWorkDone, textarea[data-dw-format]';

    function enhance(root) {
        root = root || document;
        if (root.nodeType !== 1 && root.nodeType !== 9) return;
        if (root.matches && root.matches(SELECTOR)) attach(root);
        Array.prototype.forEach.call(root.querySelectorAll(SELECTOR), attach);
    }

    // ---- showing formatted text ------------------------------------------------------------------

    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function SC() { return window.SolutionsCommon; }

    /** Formatted, safe HTML for a template (the Solutions renderer: marked, then the sanitizer). With no
     *  renderer on the page the words show escaped, line for line; they never vanish. */
    function md(text, cut) {
        if (text == null || text === '') return '';
        var S = SC();
        if (S && S.md) return S.md(String(text), cut);
        return esc(text).replace(/\n/g, '<br>');
    }

    /** The words without the marks, for one line (a note's label, a list row). */
    function plain(text, max, allLines) {
        var S = SC();
        if (S && S.plain) return S.plain(String(text == null ? '' : text), max, allLines);
        var t = String(text == null ? '' : text).replace(/[*_`#>]/g, '').replace(/^\s*(?:[-+]|\d+[.)])\s+/gm, '').trim();
        if (!allLines) t = t.split(/\r?\n/).filter(function (l) { return l.trim(); })[0] || '';
        t = t.replace(/\s+/g, ' ');
        max = max || 140;
        return t.length > max ? t.slice(0, max - 3) + '...' : t;
    }

    window.DWFormat = {
        attach: attach, enhance: enhance, md: md, plain: plain, plainOfHtml: plainOfHtml, applyLook: applyLook, setLook: setLook,
        pure: {
            wrap: wrap, prefixLines: prefixLines, continueList: continueList, indentLines: indentLines,
            indentAny: indentAny, linkAt: linkAt, inFence: inFence, insertBlock: insertBlock, insertInline: insertInline,
            tsvToTable: tsvToTable, tableFromCells: tableFromCells, isUrl: isUrl, emitLink: emitLink,
            htmlToMarkdown: htmlToMarkdown, hasStructure: hasStructure, hotkeyAction: hotkeyAction
        }
    };

    // Every note box is found on its own: the ones on the page now and every one a sheet builds later.
    function start() {
        applyLook();   // Story 6958: the remembered font and size
        try {
            if (window.PicassoViewState && window.PicassoViewState.sync)
                window.PicassoViewState.sync('echo.dw.note').then(function () { applyLook(); }, function () { /* the cache stands */ });
        } catch (e) { /* the cache stands */ }
        enhance(document);
        if (!window.MutationObserver) return;
        new MutationObserver(function (list) {
            list.forEach(function (m) {
                Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) enhance(n); });
            });
        }).observe(document.body, { childList: true, subtree: true });
    }
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
