/* page-themes.js -- Page Themes: a Theme Concept worn by a real page (2026-11-07, after Story 5717).

   Tony: "Can you pick the 12 most commonly used things and make it such that I can apply a theme
   to them? ... have a default theme, which is how things look now ... in global or somewhere I
   can reset all pages back to default theme ... a modal that can popup that has a dropdown for
   each page that has a theme ... I could check all and then set to theme X."

   WHAT A PAGE THEME IS. A page keeps every line of its own CSS. When a Theme Concept is chosen
   for it, this file reads the page's stylesheets, works out what each color is FOR (the page
   behind the cards, the cards, a rule, quiet writing, the writing, the page's own accent, a
   green / amber / red state, a pastel wash, a deep shade) and writes one more stylesheet that
   says the same thing in the concept's colors and typefaces. Every rewritten rule keeps its
   own selector, so what wins on the page still wins. DEFAULT is no stylesheet at all: the page
   exactly as it was built. Nothing about a page has to change to wear a theme except the two
   script tags below.

   THE CHOICES are one remembered value, 'leo.pagethemes' in PicassoViewState (the database,
   with this browser's copy for a first paint with no flash): { "<page key>": "<concept key>" }.
   A page missing from it is Default. Resetting every page is writing {}.

   A page joins by loading, in <head>, AFTER its own stylesheets (a script waits for the
   stylesheets above it, so the theme paints before the page is first drawn):

       <script src="/theme-concepts/theme-concepts-data.js?v=1"></script>
       <script src="/page-themes/page-themes.js?v=2"></script>

   and by having a row in PAGES below (its address names it). That puts a palette icon in the
   Main Menu Tool Bar Strip which opens the Page Themes sheet. The sheet also opens from Admin ->
   Global Settings -> Page Themes, and from a concept's full example in Theme Concepts.
   (Echo, Story 6946: from Settings -> Page themes; Echo has no Theme Concepts gallery.)

       PicassoPageThemes.PAGES              the pages that can wear a theme
       PicassoPageThemes.choices()          { pageKey: conceptKey } (Default pages are absent)
       PicassoPageThemes.current()          this page's key and its concept key ('' = Default)
       PicassoPageThemes.paint(conceptKey)  dress this page now ('' = Default); not saved
       PicassoPageThemes.save(map)          remember a whole map, repaint this page
       PicassoPageThemes.resetAll()         every page back to Default (asks first)
       PicassoPageThemes.openManager(o)     the sheet; o.concept preselects "Set the checked
                                            pages to", o.onSaved(map) after Save
       PicassoPageThemes.mapColor(css)      the color a CSS color becomes in the theme (probes)

   ASCII only (house rule). */
(function () {
    'use strict';

    var KEY = 'leo.pagethemes';
    var STYLE_ID = 'pageThemeRules';
    var KEEP = 'data-ptc-keep';            // a stylesheet or element the theme must leave alone
    var ORIG = 'data-ptc-orig';            // an element's own style attribute, kept while themed
    var V = { data: 1, css: 1, select: 5, selectCss: 5, viewState: 4 };   // Story 6946 (Echo): Echo's versions

    // ---- the pages that can wear a theme --------------------------------------------------------
    // Chosen 2026-11-07 from Tony's Quick Launch order and the pages whose remembered settings
    // change most in UserViewState. Health Records II and the Gmail Client are left out on
    // purpose: each already has a Theme button of its own.
    // Story 6946 (Echo): Echo's own pages. Everything else in this file is Leonardo's, unchanged.
    var PAGES = [
        { key: 'dashboard',   name: 'Dashboard',            url: '/',                               paths: ['/', '/index.html'] },
        { key: 'solutions',   name: 'Solutions',            url: '/solutions/solutions.html',       paths: ['/solutions/solutions.html', '/solutions/solution.html'], also: 'every solution' },
        { key: 'daily-work',  name: 'Daily Work',           url: '/daily-work/daily-work.html',     paths: ['/daily-work/daily-work.html', '/daily-work/story.html', '/daily-work/meeting.html'], also: 'every story and meeting page' },   // Story 7115: meeting pages
        { key: 'quick-launch', name: 'Manage Quick Launch', url: '/quick-launch/manage.html',       paths: ['/quick-launch/manage.html'] },
        { key: 'api-clients', name: 'API Clients',          url: '/admin/api-clients.html',         paths: ['/admin/api-clients.html'] },
        { key: 'settings',    name: 'Settings',             url: '/settings/settings.html',         paths: ['/settings/settings.html'] },
        { key: 'help',        name: 'Help',                 url: '/help/help.html',                 paths: ['/help/help.html'] }
    ];

    function pageFor(path) {
        path = (path || '/').replace(/\/+$/, '') || '/';
        for (var i = 0; i < PAGES.length; i++) {
            if (PAGES[i].paths.indexOf(path) >= 0) return PAGES[i];
        }
        return null;
    }
    var HERE = pageFor(window.location.pathname);

    // ---- the remembered choices -----------------------------------------------------------------

    function concepts() { return window.ThemeConcepts || null; }
    function knownConcept(key) { return !!(key && concepts() && concepts().get(key)); }
    function knownPage(key) { return PAGES.some(function (p) { return p.key === key; }); }

    function readRaw() {
        var raw = null;
        if (window.PicassoViewState) raw = window.PicassoViewState.get(KEY);
        else { try { raw = window.localStorage ? window.localStorage.getItem(KEY) : null; } catch (e) { raw = null; } }
        return raw;
    }
    function choices() {
        var out = {}, map = {};
        try { map = JSON.parse(readRaw() || '{}') || {}; } catch (e) { map = {}; }
        Object.keys(map).forEach(function (p) {
            if (knownPage(p) && typeof map[p] === 'string' && map[p] && (!concepts() || knownConcept(map[p]))) out[p] = map[p];
        });
        return out;
    }

    // ---- color arithmetic -----------------------------------------------------------------------

    var NAMED = {
        white: '#ffffff', black: '#000000', gray: '#808080', grey: '#808080', silver: '#c0c0c0',
        red: '#ff0000', green: '#008000', blue: '#0000ff', navy: '#000080', teal: '#008080',
        orange: '#ffa500', yellow: '#ffff00', purple: '#800080', maroon: '#800000', olive: '#808000',
        lime: '#00ff00', aqua: '#00ffff', fuchsia: '#ff00ff', gold: '#ffd700', brown: '#a52a2a',
        pink: '#ffc0cb', whitesmoke: '#f5f5f5', gainsboro: '#dcdcdc', lightgray: '#d3d3d3',
        lightgrey: '#d3d3d3', darkgray: '#a9a9a9', darkgrey: '#a9a9a9', dimgray: '#696969',
        dimgrey: '#696969', ghostwhite: '#f8f8ff', aliceblue: '#f0f8ff', ivory: '#fffff0',
        beige: '#f5f5dc', crimson: '#dc143c', tomato: '#ff6347', coral: '#ff7f50', salmon: '#fa8072',
        darkred: '#8b0000', darkgreen: '#006400', darkblue: '#00008b', steelblue: '#4682b4',
        slategray: '#708090', slategrey: '#708090', royalblue: '#4169e1', dodgerblue: '#1e90ff',
        seagreen: '#2e8b57', forestgreen: '#228b22', indigo: '#4b0082', violet: '#ee82ee',
        tan: '#d2b48c', khaki: '#f0e68c', wheat: '#f5deb3', linen: '#faf0e6', snow: '#fffafa',
        honeydew: '#f0fff0', mintcream: '#f5fffa', azure: '#f0ffff', lavender: '#e6e6fa',
        lightyellow: '#ffffe0', lightblue: '#add8e6', lightgreen: '#90ee90', lightpink: '#ffb6c1',
        orangered: '#ff4500', goldenrod: '#daa520', darkorange: '#ff8c00', firebrick: '#b22222',
        chocolate: '#d2691e', sienna: '#a0522d', cornflowerblue: '#6495ed', skyblue: '#87ceeb',
        midnightblue: '#191970', darkslategray: '#2f4f4f', darkslategrey: '#2f4f4f',
        lightslategray: '#778899', slateblue: '#6a5acd'
    };
    var COLOR_RE = new RegExp('#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z_-])|rgba?\\([^()]*\\)|hsla?\\([^()]*\\)|(?<![-\\w.#])(?:'
        + Object.keys(NAMED).sort(function (a, b) { return b.length - a.length; }).join('|') + ')(?![-\\w])', 'gi');

    function num(s, scale) {
        s = String(s).trim();
        if (/%$/.test(s)) return parseFloat(s) / 100 * scale;
        return parseFloat(s);
    }
    function parseColor(s) {
        s = String(s || '').trim().toLowerCase();
        if (!s) return null;
        if (NAMED[s]) s = NAMED[s];
        var m;
        if (s.charAt(0) === '#') {
            var h = s.slice(1);
            if (!/^[0-9a-f]+$/.test(h)) return null;
            if (h.length === 3 || h.length === 4) h = h.split('').map(function (c) { return c + c; }).join('');
            if (h.length !== 6 && h.length !== 8) return null;
            return { r: parseInt(h.substr(0, 2), 16), g: parseInt(h.substr(2, 2), 16), b: parseInt(h.substr(4, 2), 16),
                     a: h.length === 8 ? parseInt(h.substr(6, 2), 16) / 255 : 1 };
        }
        if ((m = /^rgba?\(([^)]*)\)$/.exec(s))) {
            var p = m[1].split(/[\s,\/]+/).filter(Boolean);
            if (p.length < 3) return null;
            return { r: num(p[0], 255), g: num(p[1], 255), b: num(p[2], 255), a: p.length > 3 ? num(p[3], 1) : 1 };
        }
        if ((m = /^hsla?\(([^)]*)\)$/.exec(s))) {
            var q = m[1].split(/[\s,\/]+/).filter(Boolean);
            if (q.length < 3) return null;
            var c = fromHsl(parseFloat(q[0]) || 0, num(q[1], 1), num(q[2], 1));
            c.a = q.length > 3 ? num(q[3], 1) : 1;
            return c;
        }
        return null;
    }
    function fromHsl(h, s, l) {
        h = ((h % 360) + 360) % 360 / 360;
        function f(p, q, t) {
            if (t < 0) t += 1; if (t > 1) t -= 1;
            if (t < 1 / 6) return p + (q - p) * 6 * t;
            if (t < 1 / 2) return q;
            if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
            return p;
        }
        if (s === 0) return { r: l * 255, g: l * 255, b: l * 255, a: 1 };
        var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
        return { r: f(p, q, h + 1 / 3) * 255, g: f(p, q, h) * 255, b: f(p, q, h - 1 / 3) * 255, a: 1 };
    }
    function hsl(c) {
        var r = c.r / 255, g = c.g / 255, b = c.b / 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min, h = 0, s = 0;
        if (d > 0) {
            s = d / (1 - Math.abs(2 * l - 1));
            if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
            h = (h * 60 + 360) % 360;
        }
        return { h: h, s: Math.min(1, s), l: l, c: d };
    }
    function withL(c, l) { var x = hsl(c), out = fromHsl(x.h, x.s, l); out.a = c.a; return out; }
    function mix(a, b, t) {
        return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: a.a };
    }
    function copy(c, a) { return { r: c.r, g: c.g, b: c.b, a: a == null ? c.a : a }; }
    function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
    function css(c, alpha) {
        var a = alpha == null ? c.a : alpha;
        var r = Math.round(clamp(c.r, 0, 255)), g = Math.round(clamp(c.g, 0, 255)), b = Math.round(clamp(c.b, 0, 255));
        if (a < 0.999) return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + (Math.round(a * 1000) / 1000) + ')';
        return '#' + [r, g, b].map(function (v) { var h = v.toString(16); return h.length < 2 ? '0' + h : h; }).join('');
    }
    function lum(c) {
        var v = [c.r, c.g, c.b].map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    }
    function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    function hueGap(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
    function neutral(x) { return x.c < 0.035 || x.s < 0.34; }
    var WHITE = parseColor('#ffffff'), BLACK = parseColor('#000000');

    // ---- the mapper: what each of the page's colors becomes in the concept ----------------------
    // Neutral colors run along an axis from the cards (white) through the page, the rules and the
    // quiet writing to the writing (near black), so a dark concept turns every pair of them over
    // together and what was readable stays readable. Colored ones keep their job: the page's own
    // accent becomes the concept's accent, green / amber / red become its ok / warn / bad, any
    // other hue keeps its hue, and a pastel wash stays a wash of the concept's paper.

    function makeMapper(k, primary) {
        var T = {};
        ['page', 'surface', 'line', 'muted', 'ink', 'accent', 'ok', 'warn', 'bad', 'headInk', 'head', 'onAccent'].forEach(function (n) {
            T[n] = parseColor(k[n]) || (k.dark ? WHITE : BLACK);
        });
        var deep = mix(T.ink, k.dark ? WHITE : BLACK, 0.35);
        var anchors = [[1.0, T.surface], [0.965, T.page], [0.885, T.line], [0.45, T.muted], [0.15, T.ink], [0.0, deep]];

        function axis(l) {
            for (var i = 0; i < anchors.length - 1; i++) {
                var hi = anchors[i], lo = anchors[i + 1];
                if (l <= hi[0] && l >= lo[0]) return mix(hi[1], lo[1], (hi[0] - l) / (hi[0] - lo[0]));
            }
            return l > 1 ? T.surface : deep;
        }
        function family(x) {
            if (primary && hueGap(x.h, primary.h) <= 22) return 'accent';
            if (x.c < 0.28 && x.s < 0.5) return null;
            if (x.h >= 345 || x.h < 15) return 'bad';
            if (x.h >= 15 && x.h < 66) return 'warn';
            if (x.h >= 80 && x.h < 170) return 'ok';
            return null;
        }
        function colored(c, x) {
            var fam = family(x), tone = fam ? T[fam] : c, ref = fam === 'accent' ? primary.l : (fam ? 0.42 : x.l);
            var mid = fam ? tone : withL(c, 0.47);
            var out;
            if (x.l >= 0.8) {
                out = mix(axis(x.l), mid, 0.06 + 0.22 * clamp((1 - x.l) / 0.2, 0, 1));
            } else if (x.l <= 0.24) {
                out = mix(mid, T.ink, clamp(0.25 + (0.24 - x.l) * 2, 0.25, 0.7));
            } else if (!fam) {
                out = k.dark ? mix(c, WHITE, 0.28) : c;
            } else {
                var d = x.l - ref;
                out = d < 0 ? mix(tone, T.ink, clamp(-d * 1.3, 0, 0.6)) : mix(tone, T.surface, clamp(d * 1.3, 0, 0.6));
            }
            out.a = c.a;
            return out;
        }
        /** ctx: '' or 'head-text' (writing that sits on the page header). Returns null to keep c. */
        function map(c, ctx) {
            var x = hsl(c);
            // a see-through black or white is a shade or a highlight: it works on any paper
            if (c.a < 0.98 && x.c < 0.1 && (x.l < 0.12 || x.l > 0.9)) {
                if (ctx === 'head-text' && x.l > 0.9) return copy(T.headInk, c.a);
                return null;
            }
            if (ctx === 'head-text' && x.l > 0.74) {
                return copy((neutral(x) && x.l > 0.9) ? T.headInk : mix(T.headInk, T.head, 0.22), c.a);
            }
            return copy(neutral(x) ? axis(x.l) : colored(c, x), c.a);
        }
        return { map: map, T: T };
    }

    // ---- reading the page's stylesheets ---------------------------------------------------------

    var COLOR_PROP = /^(--|color$|background|border(?!.*(width|style|radius|spacing|collapse|image-(slice|width|outset|repeat)))|outline(-color)?$|fill$|stroke$|text-decoration(-color)?$|caret-color$|column-rule(-color)?$|box-shadow$|text-shadow$|accent-color$|scrollbar-color$|text-emphasis-color$)/;
    var RADIUS_PROP = /^border(-(top|bottom)-(left|right))?-radius$/;
    var MONO = /mono|consolas|courier|cascadia|menlo/i;
    var HEADISH = /(^|[\s>+~,.#:-])(h1|h2|h3|title|heading|header|head|brand)(?![\w])/i;
    // The page header. Leonardo's headers share one dark gray (#3C3C3C) under many class names; these
    // are the ones the twelve pages use, and measure() adds whatever it finds on the page itself.
    var HEAD_CLASSES = ['ct-header', 'ed-header', 'picasso-header', 'cl-header', 'cld-header', 'qe-header', 'res-header',
                        'due-header', 'task-header', 'cal-toolbar', 'story-header', 'epic-header', 'ed-tabs', 'lw-nav'];
    var HEAD_MARK = 'ptc-head';
    var HEAD_ANY = '.ct-header, .ed-header, .picasso-header, .' + HEAD_MARK;
    var HEADER_SEL = headRegex(HEAD_CLASSES);
    function headRegex(classes) {
        return new RegExp('\\.(' + classes.map(function (c) { return c.replace(/[^\w-]/g, ''); }).filter(Boolean).join('|') + ')(?![\\w-])');
    }
    var SKIP_SHEET = /picasso-dialog\.css|page-themes\.css|theme-concepts\.css/;
    // the Main Menu Tool Bar Strip keeps its own dark look on every page
    var SKIP_SEL = /lw-iconband|lw-nav-|lw-band|ql-pin-btn|lw-urlbar|#lwIconBand|#lwNav/;
    var FIXES = ['ptc-ink-head', 'ptc-ink-ink', 'ptc-ink-paper', 'ptc-ink-accent'];

    function sheetUsable(sheet) {
        var node = sheet.ownerNode;
        if (node && (node.id === STYLE_ID || (node.hasAttribute && node.hasAttribute(KEEP)))) return false;
        if (sheet.href && SKIP_SHEET.test(sheet.href)) return false;
        if (sheet.media && sheet.media.mediaText && /^print$/i.test(sheet.media.mediaText.trim())) return false;
        try { return !!sheet.cssRules; } catch (e) { return false; }   // another origin: not ours to read
    }

    /** Split "a: b; c: d !important" into [{name, value, important}], minding brackets and quotes. */
    function declarations(text) {
        var out = [], depth = 0, quote = '', start = 0;
        function take(end) {
            var part = text.slice(start, end), i = part.indexOf(':');
            if (i > 0) {
                var name = part.slice(0, i).trim(), value = part.slice(i + 1).trim(), important = false;
                if (/!\s*important\s*$/i.test(value)) { important = true; value = value.replace(/!\s*important\s*$/i, '').trim(); }
                if (name) out.push({ name: name.toLowerCase().indexOf('--') === 0 ? name : name.toLowerCase(), value: value, important: important });
            }
        }
        for (var i = 0; i < text.length; i++) {
            var ch = text.charAt(i);
            if (quote) { if (ch === quote && text.charAt(i - 1) !== '\\') quote = ''; continue; }
            if (ch === '"' || ch === '\'') quote = ch;
            else if (ch === '(') depth++;
            else if (ch === ')') depth = Math.max(0, depth - 1);
            else if (ch === ';' && depth === 0) { take(i); start = i + 1; }
        }
        take(text.length);
        return out;
    }

    function eachStyleRule(rules, visit, wrap) {
        for (var i = 0; i < rules.length; i++) {
            var r = rules[i];
            if (r.type === 1) visit(r, wrap);
            else if (r.type === 4) {                                    // @media
                var m = r.media ? r.media.mediaText : '';
                if (/^\s*print\s*$/i.test(m)) continue;
                eachStyleRule(r.cssRules, visit, (wrap || []).concat(['@media ' + m]));
            } else if (r.type === 12) {                                 // @supports
                eachStyleRule(r.cssRules, visit, (wrap || []).concat(['@supports ' + r.conditionText]));
            } else if (r.cssRules && r.cssRules.length && !(r.type === 7)) {   // a layer or container: plain
                eachStyleRule(r.cssRules, visit, wrap);
            }
        }
    }

    function forEachRule(visit) {
        var sheets = document.styleSheets;
        for (var i = 0; i < sheets.length; i++) {
            if (!sheetUsable(sheets[i])) continue;
            var wrap = [];
            var mt = sheets[i].media && sheets[i].media.mediaText;
            if (mt && !/^\s*(all|screen)?\s*$/i.test(mt)) wrap.push('@media ' + mt);
            try { eachStyleRule(sheets[i].cssRules, visit, wrap); } catch (e) { /* a sheet that went away mid-read */ }
        }
    }

    /** The page's own accent: the colored hue its stylesheets use most. */
    function findPrimary() {
        var buckets = {}, best = null;
        forEachRule(function (rule) {
            var text = rule.style.cssText, m;
            COLOR_RE.lastIndex = 0;
            while ((m = COLOR_RE.exec(text))) {
                var c = parseColor(m[0]);
                if (!c || c.a < 0.5) continue;
                var x = hsl(c);
                if (neutral(x) || x.c < 0.2 || x.l < 0.15 || x.l > 0.75) continue;
                var weight = HEADER_SEL.test(rule.selectorText) ? 4 : 1;
                var b = Math.round(x.h / 20) % 18;
                var e = buckets[b] || (buckets[b] = { n: 0, colors: {} });
                e.n += weight;
                var key = css(c, 1);
                e.colors[key] = (e.colors[key] || 0) + weight;
            }
        });
        Object.keys(buckets).forEach(function (b) { if (!best || buckets[b].n > buckets[best].n) best = b; });
        if (best == null) return null;
        var top = null, cs = buckets[best].colors;
        Object.keys(cs).forEach(function (c) { if (!top || cs[c] > cs[top]) top = c; });
        return hsl(parseColor(top));
    }

    // ---- writing the theme ----------------------------------------------------------------------

    var state = { key: '', k: null, mapper: null, primary: null, radiusScale: 1 };

    function recolor(value, ctx) {
        if (!value || /^\s*(inherit|initial|unset|revert|currentcolor|transparent|none)\s*$/i.test(value)) return value;
        // an address inside url(...) is never a color, even when it says white.png
        return value.split(/(url\([^)]*\))/i).map(function (part) {
            if (/^url\(/i.test(part)) return part;
            COLOR_RE.lastIndex = 0;
            return part.replace(COLOR_RE, function (m) {
                var c = parseColor(m);
                if (!c) return m;
                var out = state.mapper.map(c, ctx);
                return out ? css(out) : m;
            });
        }).join('');
    }
    function refont(value, heading) {
        if (!value || MONO.test(value) || /^\s*(inherit|initial|unset|revert)\s*$/i.test(value)) return null;
        if (/^\s*var\(/.test(value)) return null;
        return heading ? state.k.fontHead : state.k.fontBody;
    }
    function reshape(value) {
        if (state.radiusScale === 1) return null;
        var changed = false;
        var out = value.replace(/(\d*\.?\d+)px/g, function (m, n) {
            var v = parseFloat(n);
            if (v <= 0 || v >= 40) return m;
            changed = true;
            return (Math.round(v * state.radiusScale * 10) / 10) + 'px';
        });
        return changed ? out : null;
    }

    /** The opaque color a rule paints behind its writing, mapped into the theme, or null. */
    function ruleBackground(decls) {
        for (var i = 0; i < decls.length; i++) {
            var d = decls[i];
            if (d.name !== 'background' && d.name !== 'background-color') continue;
            COLOR_RE.lastIndex = 0;
            var m = COLOR_RE.exec(d.value.replace(/url\([^)]*\)/gi, ''));
            var c = m && parseColor(m[0]);
            if (c && c.a >= 0.9) return state.mapper.map(c, '') || c;
        }
        return null;
    }
    /** Writing on a rule's own background must still read once both are in the theme. */
    function readableOn(textValue, bg) {
        var c = parseColor(textValue);
        if (!c || !bg || c.a < 0.9 || contrast(c, bg) >= 3.6) return textValue;
        var T = state.mapper.T, best = null, bestRatio = 0;
        [c, T.onAccent, T.headInk, T.ink, T.surface, WHITE, parseColor('#111111')].forEach(function (x) {
            var r = contrast(x, bg);
            if (r > bestRatio + 0.01) { best = x; bestRatio = r; }
        });
        return css(copy(best, c.a));
    }

    function rewriteRule(rule) {
        var sel = rule.selectorText || '';
        if (SKIP_SEL.test(sel)) return '';
        var inHead = HEADER_SEL.test(sel);
        var heading = HEADISH.test(sel);
        var decls = declarations(rule.style.cssText), out = [];
        var ownBg = ruleBackground(decls);
        decls.forEach(function (d) {
            var v = null, n = d.name;
            if (n === 'font-family') v = refont(d.value, heading);
            else if (n === 'font') {
                var m = /^(.*?\d(?:px|pt|em|rem|%)(?:\s*\/\s*[\d.]+(?:px|em|rem|%)?)?\s+)(.+)$/.exec(d.value);
                if (m && !MONO.test(m[2]) && !/var\(/.test(m[2])) v = m[1] + (heading ? state.k.fontHead : state.k.fontBody);
            } else if (RADIUS_PROP.test(n)) v = reshape(d.value);
            else if (COLOR_PROP.test(n)) {
                var isText = n === 'color' || n === '-webkit-text-fill-color';
                var r = recolor(d.value, (inHead && isText && !ownBg) ? 'head-text' : '');
                if (isText && ownBg) r = readableOn(r, ownBg);
                if (r !== d.value) v = r;
            }
            if (v != null && v !== d.value) out.push(n + ': ' + v + (d.important ? ' !important' : ''));
        });
        return out.length ? sel + ' { ' + out.join('; ') + '; }' : '';
    }

    function chromeCss(k, mapper) {
        var T = mapper.T, lines = [];
        var band = k.dark ? mix(parseColor(k.page) || BLACK, BLACK, 0.35) : mix(T.ink, BLACK, 0.12);
        if (lum(band) > 0.09) band = mix(band, BLACK, 0.45);
        lines.push(':root { color-scheme: ' + (k.dark ? 'dark' : 'light') + '; }');
        lines.push('body { background-color: ' + k.page + '; color: ' + k.ink + '; font-family: ' + k.fontBody + '; }');
        lines.push(':where(h1, h2, h3) { font-family: ' + k.fontHead + '; }');
        lines.push(':where(a) { color: ' + k.accent + '; }');
        lines.push(':where(input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]), textarea, select) { background-color: '
                   + k.surface + '; color: ' + k.ink + '; border-color: ' + k.line + '; }');
        return {
            base: lines.join('\n'),
            after: [
                'html body .ct-header, html body .ed-header, html body .picasso-header, html body .' + HEAD_MARK + ' { background: ' + k.headBg + ' !important; color: ' + k.headInk + ' !important; text-shadow: none !important; }',
                'html body .ct-header h1, html body .ed-header h1, html body .picasso-header h1, html body .' + HEAD_MARK + ' h1 { color: ' + k.headInk + '; font-family: ' + k.fontHead
                    + '; font-weight: ' + k.headWeight + '; text-transform: ' + k.headCase + '; letter-spacing: ' + k.headTrack + '; font-variant: ' + k.headVariant + '; }',
                k.header === 'rule' ? 'html body .ct-header, html body .' + HEAD_MARK + ':not(.lw-nav) { border-bottom: 2px solid ' + k.accent + ' !important; }' : '',
                'html body #lwIconBand { background: ' + css(band) + '; }',
                (k.textureImage && k.textureImage.image !== 'none')
                    ? 'html body { background-image: ' + k.textureImage.image + '; background-size: ' + k.textureImage.size + '; }' : '',
                '.ptc-ink-head { color: ' + k.headInk + ' !important; }',
                '.ptc-ink-ink { color: ' + k.ink + ' !important; }',
                '.ptc-ink-paper { color: ' + k.surface + ' !important; }',
                '.ptc-ink-accent { color: ' + k.onAccent + ' !important; }'
            ].filter(Boolean).join('\n')
        };
    }

    function buildCss() {
        var k = state.k, chrome = chromeCss(k, state.mapper), groups = {}, order = [];
        forEachRule(function (rule, wrap) {
            var text = rewriteRule(rule);
            if (!text) return;
            var w = (wrap || []).join(' { ');
            if (!groups[w]) { groups[w] = []; order.push(w); }
            groups[w].push(text);
        });
        var body = order.map(function (w) {
            if (!w) return groups[w].join('\n');
            var depth = w.split(' { ').length;
            return w + ' {\n' + groups[w].join('\n') + '\n' + new Array(depth + 1).join('}');
        }).join('\n');
        return '/* Page Theme: ' + state.key + ' (page-themes.js) */\n' + chrome.base + '\n' + body + '\n' + chrome.after;
    }

    function styleEl() { return document.getElementById(STYLE_ID); }

    function placeStyle(text) {
        var el = styleEl();
        if (!el) {
            el = document.createElement('style');
            el.id = STYLE_ID;
            el.media = 'screen';                 // a printed page is always the page's own look
        }
        el.textContent = text;
        var host = document.body || document.head;
        if (el.parentNode !== host || el !== host.lastElementChild) host.appendChild(el);
    }

    // ---- inline styles a page writes for itself (style="color: ...") ---------------------------

    var mine = new WeakMap();          // element -> the style text this file wrote

    function inlineOne(el) {
        if (!state.mapper || !el.getAttribute) return;
        if (el.closest && el.closest('[' + KEEP + '], #lwIconBand')) return;
        var now = el.getAttribute('style');
        if (now == null || mine.get(el) === now) return;
        if (!/(#|rgb|hsl|color|background|border)/i.test(now)) return;
        var decls = declarations(now), changed = false;
        var text = decls.map(function (d) {
            var v = d.value;
            if (COLOR_PROP.test(d.name)) { var r = recolor(v, ''); if (r !== v) { v = r; changed = true; } }
            return d.name + ': ' + v + (d.important ? ' !important' : '');
        }).join('; ');
        if (!changed) return;
        el.setAttribute(ORIG, now);
        mine.set(el, text);
        el.setAttribute('style', text);
    }
    function inlineAll(root) {
        if (!root || !root.querySelectorAll) return;
        if (root.nodeType === 1 && root.hasAttribute('style')) inlineOne(root);
        var list = root.querySelectorAll('[style]');
        for (var i = 0; i < list.length; i++) inlineOne(list[i]);
    }
    function inlineRestore() {
        var list = document.querySelectorAll('[' + ORIG + ']');
        for (var i = 0; i < list.length; i++) {
            var el = list[i], orig = el.getAttribute(ORIG);
            el.removeAttribute(ORIG);
            if (mine.get(el) === el.getAttribute('style')) el.setAttribute('style', orig);
            mine.delete(el);
        }
    }

    // ---- writing on the header must read --------------------------------------------------------
    // Crumbs, counts and buttons inside the header may be styled by sheets that never name the
    // header. Anything that ends up too faint against what is behind it gets the header's ink.

    function backgroundOf(el) {
        for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
            var c = parseColor(getComputedStyle(n).backgroundColor);
            if (c && c.a > 0.6) return c;
            if (n.matches && n.matches(HEAD_ANY)) return parseColor(state.k.head) || state.mapper.T.head;
        }
        return parseColor(state.k.page);
    }
    function guardHeaders() {
        if (!state.mapper) return;
        var T = state.mapper.T, inks = [['ptc-ink-head', T.headInk], ['ptc-ink-ink', T.ink], ['ptc-ink-paper', T.surface], ['ptc-ink-accent', T.onAccent]];
        var heads = document.querySelectorAll(HEAD_ANY);
        for (var h = 0; h < heads.length; h++) {
            var els = heads[h].querySelectorAll('*');
            for (var i = 0; i < els.length && i < 400; i++) {
                var el = els[i];
                if (el.closest('[' + KEEP + '], #lwIconBand')) continue;
                var own = false;
                for (var t = el.firstChild; t; t = t.nextSibling) { if (t.nodeType === 3 && t.nodeValue.trim()) { own = true; break; } }
                if (!own && !/^(BUTTON|A|INPUT|SELECT)$/.test(el.tagName)) continue;
                FIXES.forEach(function (f) { el.classList.remove(f); });
                if (el.offsetParent === null) continue;
                var fg = parseColor(getComputedStyle(el).color);
                if (!fg) continue;
                var bg = backgroundOf(el);
                if (contrast(fg, bg) >= 3.6) continue;
                var best = inks[0];
                inks.forEach(function (x) { if (contrast(x[1], bg) > contrast(best[1], bg) + 0.01) best = x; });
                el.classList.add(best[0]);
            }
        }
    }

    /** Read the page as it was built: the theme is switched off for a moment (no paint happens in
        between), so what is measured is the page's own look. Finds the header bars (a dark gray band
        across the top) and the page's accent (the colored hue that covers most of what is on screen).
        Returns the accent, or null when nothing on screen is colored. */
    function measure() {
        var el = styleEl(), sheet = el && el.sheet;
        if (sheet) sheet.disabled = true;
        inlineRestore();
        var found = [], classes = HEAD_CLASSES.slice(), band = document.getElementById('lwIconBand');
        var old = document.querySelectorAll('.' + HEAD_MARK);
        for (var o = 0; o < old.length; o++) old[o].classList.remove(HEAD_MARK);
        var cand = document.querySelectorAll('body header, body [class*="header"], body [class*="toolbar"], body [class*="nav"], body [class*="tabs"]');
        for (var i = 0; i < cand.length && found.length < 4; i++) {
            var c = cand[i];
            if (c.closest('#lwIconBand, [' + KEEP + ']') || found.some(function (f) { return f.contains(c); })) continue;
            var r = c.getBoundingClientRect();
            if (r.top > 280 || r.width < window.innerWidth * 0.6 || r.height < 20 || r.height > 240) continue;
            var bg = parseColor(getComputedStyle(c).backgroundColor);
            if (!bg || bg.a < 0.9) continue;
            var x = hsl(bg);
            if (!neutral(x) || x.l > 0.3) continue;
            found.push(c);
        }

        var buckets = {}, all = document.body.getElementsByTagName('*'), vh = window.innerHeight * 2;
        function add(value, weight) {
            var c = parseColor(value);
            if (!c || c.a < 0.6) return;
            var x = hsl(c);
            if (neutral(x) || x.c < 0.2 || x.l < 0.15 || x.l > 0.75) return;
            var b = Math.round(x.h / 20) % 18;
            var e = buckets[b] || (buckets[b] = { n: 0, colors: {} });
            e.n += weight;
            var key = css(c, 1);
            e.colors[key] = (e.colors[key] || 0) + weight;
        }
        for (var n = 0; n < all.length && n < 5000; n++) {
            var node = all[n];
            if (band && band.contains(node)) continue;
            var box = node.getBoundingClientRect();
            if (!box.width || !box.height || box.bottom < 0 || box.top > vh) continue;
            var cs = getComputedStyle(node);
            if (cs.visibility === 'hidden') continue;
            add(cs.backgroundColor, Math.min(box.width * box.height, 60000) / 300);
            for (var tn = node.firstChild; tn; tn = tn.nextSibling) {
                if (tn.nodeType === 3 && tn.nodeValue.trim()) { add(cs.color, 30); break; }
            }
            if (parseFloat(cs.borderLeftWidth) >= 2) add(cs.borderLeftColor, 20);
        }
        if (sheet) sheet.disabled = false;

        found.forEach(function (f) {
            f.classList.add(HEAD_MARK);
            Array.prototype.forEach.call(f.classList, function (cn) { if (cn !== HEAD_MARK && classes.indexOf(cn) < 0) classes.push(cn); });
        });
        HEADER_SEL = headRegex(classes);

        var best = null;
        Object.keys(buckets).forEach(function (b) { if (!best || buckets[b].n > buckets[best].n) best = b; });
        if (best == null) return null;
        var top = null, cs2 = buckets[best].colors;
        Object.keys(cs2).forEach(function (c) { if (!top || cs2[c] > cs2[top]) top = c; });
        return hsl(parseColor(top));
    }

    // ---- painting -------------------------------------------------------------------------------

    var watching = null, rebuildTimer = null, guardTimer = null;

    function paint(conceptKey) {
        var TC = concepts();
        if (!conceptKey || !TC || !TC.get(conceptKey)) { unpaint(); return; }
        state.key = conceptKey;
        state.k = TC.tokens(conceptKey);
        var onScreen = (document.body && document.readyState !== 'loading') ? measure() : null;
        state.primary = onScreen || findPrimary();
        state.mapper = makeMapper(state.k, state.primary);
        var r = state.k.radius;
        state.radiusScale = (r / 7 > 0.8 && r / 7 < 1.3) ? 1 : clamp(r / 7, 0, 2.4);
        document.documentElement.setAttribute('data-page-theme', conceptKey);
        placeStyle(buildCss());
        if (!onScreen) inlineRestore();
        if (document.body) { inlineAll(document.body); scheduleGuard(); }
        watch();
        paintButton();
        if (window.LeoDiag && window.LeoDiag.enabled && window.console) {
            console.log('[page-themes] ' + conceptKey + ' on ' + (HERE ? HERE.key : '?') + ': ' + styleEl().textContent.length + ' characters of CSS');
        }
    }
    function unpaint() {
        state.key = ''; state.k = null; state.mapper = null;
        var el = styleEl();
        if (el && el.parentNode) el.parentNode.removeChild(el);
        document.documentElement.removeAttribute('data-page-theme');
        inlineRestore();
        var fixed = document.querySelectorAll('.' + FIXES.join(', .') + ', .' + HEAD_MARK);
        for (var i = 0; i < fixed.length; i++) { fixed[i].classList.remove(HEAD_MARK); FIXES.forEach(function (f) { fixed[i].classList.remove(f); }); }
        paintButton();
    }
    function scheduleRebuild() {
        clearTimeout(rebuildTimer);
        rebuildTimer = setTimeout(function () { if (state.key) { placeStyle(buildCss()); scheduleGuard(); } }, 60);
    }
    function scheduleGuard() {
        clearTimeout(guardTimer);
        guardTimer = setTimeout(guardHeaders, 120);
    }
    function watch() {
        if (watching || !window.MutationObserver || !document.body) return;
        watching = new MutationObserver(function (list) {
            if (!state.key) return;
            var sheets = false, head = false;
            list.forEach(function (m) {
                if (m.type === 'attributes') { inlineOne(m.target); return; }
                for (var i = 0; i < m.addedNodes.length; i++) {
                    var n = m.addedNodes[i];
                    if (n.nodeType !== 1 || n.id === STYLE_ID) continue;
                    if (n.tagName === 'STYLE' || (n.tagName === 'LINK' && /stylesheet/i.test(n.rel))) {
                        if (!n.hasAttribute(KEEP)) { sheets = true; if (n.tagName === 'LINK') n.addEventListener('load', scheduleRebuild); }
                    } else inlineAll(n);
                }
                if (m.target && m.target.closest && m.target.closest(HEAD_ANY)) head = true;
            });
            if (sheets) scheduleRebuild();
            if (head) scheduleGuard();
        });
        watching.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    }

    // ---- the band icon --------------------------------------------------------------------------

    function paintButton() {
        var b = document.getElementById('lwPageThemeBtn');
        if (!b) return;
        var label = 'Page theme: ' + (state.key && concepts() && concepts().get(state.key) ? concepts().get(state.key).name : 'Default');
        b.title = label + '. Tap to choose themes for this and other pages';
        b.setAttribute('aria-label', label);
    }
    function injectButton(tries) {
        if (!HERE || document.getElementById('lwPageThemeBtn')) return;
        var left = document.getElementById('lwIconBandLeft');
        if (!left) { if (tries < 30) setTimeout(function () { injectButton(tries + 1); }, 250); return; }
        if (!document.getElementById('ptcBandRule')) {
            var st = document.createElement('style');
            st.id = 'ptcBandRule';
            st.setAttribute(KEEP, '');
            st.textContent = '@media (max-width: 359px) { #lwPageThemeBtn { display: none; } }';
            document.head.appendChild(st);
        }
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'lwPageThemeBtn';
        btn.className = 'lw-nav-btn';
        btn.setAttribute('data-testid', 'nav-page-theme');
        btn.innerHTML = '<span class="lw-nav-ico">&#x1F3A8;</span>';
        btn.addEventListener('click', function (e) { e.preventDefault(); openManager({}); });
        var print = document.getElementById('btnPrint');
        if (print && print.parentNode === left) left.insertBefore(btn, print);
        else left.appendChild(btn);
        paintButton();
    }

    // ---- loading what the sheet needs -----------------------------------------------------------

    var loading = {};
    function loadScript(src, ready) {
        if (ready()) return Promise.resolve();
        if (loading[src]) return loading[src];
        loading[src] = new Promise(function (resolve, reject) {
            var s = document.createElement('script');
            s.src = src;
            s.onload = function () { resolve(); };
            s.onerror = function () { reject(new Error('Could not load ' + src)); };
            document.head.appendChild(s);
        });
        return loading[src];
    }
    function loadCss(href, keep) {
        var base = href.split('?')[0];
        var have = Array.prototype.some.call(document.querySelectorAll('link[rel=stylesheet]'), function (l) { return l.href.indexOf(base) >= 0; });
        if (have) return Promise.resolve();
        return new Promise(function (resolve) {
            var l = document.createElement('link');
            l.rel = 'stylesheet';
            l.href = href;
            if (keep) l.setAttribute(KEEP, '');
            l.onload = l.onerror = function () { resolve(); };
            document.head.appendChild(l);
        });
    }
    function needs() {
        return Promise.all([
            loadScript('/theme-concepts/theme-concepts-data.js?v=' + V.data, function () { return !!window.ThemeConcepts; }),
            loadScript('/picasso-view-state.js?v=' + V.viewState, function () { return !!window.PicassoViewState; }),
            loadCss('/page-themes/page-themes.css?v=' + V.css, true),
            loadCss('/picasso-select.css?v=' + V.selectCss, false)
        ]).then(function () {
            return loadScript('/picasso-select.js?v=' + V.select, function () { return !!window.PicassoSelect; });
        });
    }

    // ---- saving ---------------------------------------------------------------------------------

    function save(map) {
        var clean = {};
        Object.keys(map || {}).forEach(function (p) { if (knownPage(p) && knownConcept(map[p])) clean[p] = map[p]; });
        var text = JSON.stringify(clean);
        if (window.PicassoViewState) window.PicassoViewState.set(KEY, text);
        else { try { window.localStorage.setItem(KEY, text); } catch (e) { /* the sheet still shows it */ } }
        if (HERE) paint(clean[HERE.key] || '');
        return clean;
    }

    function resetAll(o) {
        o = o || {};
        return needs().then(function () {
            var now = choices(), names = PAGES.filter(function (p) { return now[p.key]; }).map(function (p) {
                return p.name + ' (' + concepts().get(now[p.key]).name + ')';
            });
            if (!names.length) {
                return window.Picasso && Picasso.message
                    ? Picasso.message('Every page already wears Default, the way it was built.', { title: 'Page Themes' }).then(function () { return false; })
                    : false;
            }
            var ask = 'Reset every page theme to Default?\n\n' + names.join('\n') + '\n\n'
                    + (names.length === 1 ? 'That page goes' : 'Those pages go') + ' back to the way it was built.';
            return Promise.resolve(window.Picasso && Picasso.yesNo ? Picasso.yesNo(ask, { title: 'Reset page themes', yes: 'Reset to Default', no: 'Cancel' }) : window.confirm(ask))
                .then(function (yes) {
                    if (!yes) return false;
                    save({});
                    if (o.onSaved) o.onSaved({});
                    return true;
                });
        });
    }

    // ---- the sheet ------------------------------------------------------------------------------

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c];
        });
    }
    function conceptOptions(chosen, defaultLabel) {
        var TC = concepts(), fams = {};
        TC.FAMILIES.forEach(function (f) { fams[f.key] = f.name; });
        // Default has a value of its own: the Picasso dropdown shows an empty value as "nothing picked yet"
        return '<option value="' + DEFAULT + '"' + (chosen === DEFAULT ? ' selected' : '') + '>' + esc(defaultLabel) + '</option>'
            + TC.list().map(function (c) {
                return '<option value="' + esc(c.key) + '"' + (c.key === chosen ? ' selected' : '') + '>'
                     + esc(c.name + ' (' + (fams[c.family] || c.family) + ')') + '</option>';
            }).join('');
    }
    function swatch(key) {
        var TC = concepts(), k = key ? TC.tokens(key) : null;
        if (!k) return '<span class="ptm-sw ptm-sw-default" title="Default: the page as it was built">Aa</span>';
        return '<span class="ptm-sw" title="' + esc(TC.get(key).name) + '" style="background:' + esc(k.page) + ';border-color:' + esc(k.line) + '">'
             + '<i style="background:' + esc(k.head) + '"></i><i style="background:' + esc(k.surface) + '"></i>'
             + '<i style="background:' + esc(k.accent) + '"></i><b style="color:' + esc(k.ink) + ';font-family:' + esc(k.fontHead) + '">Aa</b></span>';
    }

    var openSheet = null;
    var DEFAULT = 'default';
    function picked(sel) { return sel.value === DEFAULT ? '' : sel.value; }

    function openManager(o) {
        o = o || {};
        if (openSheet) return Promise.resolve();
        return needs().then(function () {
            var TC = concepts();
            var saved = choices(), pending = {};
            Object.keys(saved).forEach(function (p) { pending[p] = saved[p]; });
            var before = HERE ? (saved[HERE.key] || '') : '';
            var rows = PAGES.slice();
            if (HERE) rows.sort(function (a, b) { return (a.key === HERE.key ? -1 : 0) - (b.key === HERE.key ? -1 : 0); });

            var bg = document.createElement('div');
            bg.className = 'ptm-bg';
            bg.setAttribute(KEEP, '');
            bg.setAttribute('data-testid', 'page-themes-sheet');
            bg.innerHTML =
                  '<div class="ptm-sheet" role="dialog" aria-modal="true" aria-labelledby="ptmTitle">'
                + '  <div class="ptm-head">'
                + '    <div><h2 id="ptmTitle">Page Themes</h2>'
                + '    <p class="ptm-sub">Choose a look for each page. <b>Default</b> is the page exactly as it was built.</p></div>'
                + '    <button type="button" class="ptm-x" data-ptm="close" data-testid="page-themes-x" aria-label="Close" title="Close">&times;</button>'
                + '  </div>'
                + '  <div class="ptm-bulk">'
                + '    <label class="ptm-all"><input type="checkbox" data-ptm-all data-testid="page-themes-check-all"> Check all</label>'
                + '    <span class="ptm-bulk-to">Set the checked pages to</span>'
                + '    <span class="ptm-bulk-pick"><select data-ptm-bulk data-testid="page-themes-bulk" data-ps-placeholder="Pick a theme">'
                +        conceptOptions(o.concept || 'none', 'Default') + '</select></span>'
                + '    <button type="button" class="ptm-btn primary" data-ptm="apply" data-testid="page-themes-apply" disabled>Set</button>'
                + '  </div>'
                + '  <div class="ptm-body">'
                +      rows.map(function (p) {
                          var here = HERE && HERE.key === p.key;
                          return '<div class="ptm-row' + (here ? ' is-here' : '') + '" data-ptm-page="' + esc(p.key) + '" data-testid="page-themes-row-' + esc(p.key) + '">'
                               + '<label class="ptm-check"><input type="checkbox" data-ptm-check="' + esc(p.key) + '" data-testid="page-themes-check-' + esc(p.key) + '" aria-label="Check ' + esc(p.name) + '"></label>'
                               + '<span class="ptm-sw-slot">' + swatch(pending[p.key] || '') + '</span>'
                               + '<span class="ptm-name">' + esc(p.name) + (here ? ' <em>This page</em>' : '')
                               +   (p.also ? '<small>' + esc(p.also) + '</small>' : '') + '</span>'
                               + '<span class="ptm-pick"><select data-ptm-pick="' + esc(p.key) + '" data-testid="page-themes-pick-' + esc(p.key) + '">'
                               +   conceptOptions(pending[p.key] || DEFAULT, 'Default') + '</select></span>'
                               + '<button type="button" class="ptm-btn ptm-reset" data-ptm-reset="' + esc(p.key) + '" data-testid="page-themes-reset-' + esc(p.key) + '"'
                               +   (pending[p.key] ? '' : ' disabled') + ' title="Put ' + esc(p.name) + ' back to Default">Default</button>'
                               + '</div>';
                      }).join('')
                + '  </div>'
                + '  <div class="ptm-foot">'
                + '    <button type="button" class="ptm-btn" data-ptm="default-all" data-testid="page-themes-default-all">Every page to Default</button>'
                + '    <span class="ptm-count" data-ptm-count></span>'
                + '    <button type="button" class="ptm-btn" data-ptm="close" data-testid="page-themes-cancel">Cancel</button>'
                + '    <button type="button" class="ptm-btn primary" data-ptm="save" data-testid="page-themes-save">Save</button>'
                + '  </div>'
                + '</div>';
            document.body.appendChild(bg);
            openSheet = bg;
            var asking = false;

            function q(sel) { return bg.querySelector(sel); }
            function qa(sel) { return Array.prototype.slice.call(bg.querySelectorAll(sel)); }
            function dirty() {
                return PAGES.some(function (p) { return (pending[p.key] || '') !== (saved[p.key] || ''); });
            }
            function checked() { return qa('[data-ptm-check]').filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-ptm-check'); }); }
            function paintRow(key) {
                var row = q('[data-ptm-page="' + key + '"]');
                if (!row) return;
                row.querySelector('.ptm-sw-slot').innerHTML = swatch(pending[key] || '');
                var sel = row.querySelector('select');
                if (sel.value !== (pending[key] || DEFAULT)) sel.value = pending[key] || DEFAULT;
                row.querySelector('.ptm-reset').disabled = !pending[key];
                row.classList.toggle('is-changed', (pending[key] || '') !== (saved[key] || ''));
            }
            function paintFoot() {
                var n = PAGES.filter(function (p) { return pending[p.key]; }).length;
                q('[data-ptm-count]').textContent = n ? (n + ' of ' + PAGES.length + ' wear a theme') : 'Every page is Default';
                var c = checked().length, all = q('[data-ptm-all]');
                all.checked = c === PAGES.length;
                all.indeterminate = c > 0 && c < PAGES.length;
                q('[data-ptm="apply"]').disabled = c === 0 || !q('[data-ptm-bulk]').value;
                q('[data-ptm="apply"]').textContent = c ? ('Set ' + c) : 'Set';
            }
            function setPending(key, concept) {
                if (concept) pending[key] = concept; else delete pending[key];
                paintRow(key);
                if (HERE && key === HERE.key) paint(concept || '');      // this page shows it at once
                paintFoot();
            }
            function close(keep) {
                document.removeEventListener('keydown', onKey);
                if (!keep && HERE) paint(before);
                if (bg.parentNode) bg.parentNode.removeChild(bg);
                openSheet = null;
            }
            function cancel() {
                if (!dirty()) { close(false); return; }
                asking = true;
                Promise.resolve(window.Picasso && Picasso.yesNo
                    ? Picasso.yesNo('Throw away the theme changes you made here?', { title: 'Page Themes', yes: 'Throw away', no: 'Keep choosing' })
                    : window.confirm('Throw away the theme changes you made here?'))
                    .then(function (yes) { asking = false; if (yes) close(false); });
            }
            function onKey(e) {
                if (e.key !== 'Escape' || e.defaultPrevented || asking) return;
                if (document.querySelector('.ps-popup')) return;                 // a dropdown is open: it closes first
                e.preventDefault();
                cancel();
            }
            document.addEventListener('keydown', onKey);

            bg.addEventListener('change', function (e) {
                var t = e.target;
                if (t.hasAttribute('data-ptm-pick')) setPending(t.getAttribute('data-ptm-pick'), picked(t));
                else if (t.hasAttribute('data-ptm-bulk')) paintFoot();
                else if (t.hasAttribute('data-ptm-all')) { qa('[data-ptm-check]').forEach(function (c) { c.checked = t.checked; }); paintFoot(); }
                else if (t.hasAttribute('data-ptm-check')) paintFoot();
            });
            bg.addEventListener('click', function (e) {
                var b = e.target.closest('button');
                if (!b || !bg.contains(b)) return;                              // a tap on the backdrop never closes it
                var act = b.getAttribute('data-ptm');
                if (b.hasAttribute('data-ptm-reset')) setPending(b.getAttribute('data-ptm-reset'), '');
                else if (act === 'apply') {
                    var to = picked(q('[data-ptm-bulk]'));
                    checked().forEach(function (key) { setPending(key, to); });
                } else if (act === 'default-all') PAGES.forEach(function (p) { setPending(p.key, ''); });
                else if (act === 'close') cancel();
                else if (act === 'save') {
                    var map = save(pending);
                    close(true);
                    if (o.onSaved) o.onSaved(map);
                }
            });

            if (!o.concept) q('[data-ptm-bulk]').selectedIndex = -1;
            PAGES.forEach(function (p) { paintRow(p.key); });
            paintFoot();
            if (window.PicassoSelect) qa('select').forEach(function (s) { window.PicassoSelect.enhance(s); });
            var first = q('[data-ptm-pick]');
            if (first && first.nextElementSibling && first.nextElementSibling.focus) first.nextElementSibling.focus();
        }).catch(function (err) {
            if (window.Picasso && Picasso.error) Picasso.error('Page Themes could not open: ' + (err && err.message ? err.message : err));
        });
    }

    // ---- start ----------------------------------------------------------------------------------

    function syncLater() {
        if (!HERE) return;
        loadScript('/picasso-view-state.js?v=' + V.viewState, function () { return !!window.PicassoViewState; }).then(function () {
            var tries = 0;
            (function attempt() {
                if (!window.LWAuth) { if (++tries < 20) setTimeout(attempt, 300); return; }
                window.PicassoViewState.sync(KEY).then(function (changed) {
                    if (changed) paint(choices()[HERE.key] || '');
                });
            })();
        }).catch(function () { /* this browser's copy stands */ });
    }

    if (HERE) {
        var first = choices()[HERE.key];
        if (first) paint(first);                         // in <head>: before the page is drawn
        document.addEventListener('DOMContentLoaded', function () {
            if (state.key) paint(state.key);             // measured off the page, with stylesheets further down
            injectButton(0);
        });
        window.addEventListener('load', function () {
            // the page draws its records after it loads: look again once, and repaint only if the
            // header or the page's accent turned out different from the first look
            setTimeout(function () {
                if (!state.key) return;
                var head = HEADER_SEL.source, hue = state.primary ? Math.round(state.primary.h / 20) : -1;
                var marks = document.querySelectorAll('.' + HEAD_MARK).length;
                var now = measure();
                if (HEADER_SEL.source !== head || (now ? Math.round(now.h / 20) : -1) !== hue || document.querySelectorAll('.' + HEAD_MARK).length !== marks) {
                    paint(state.key);
                } else {
                    inlineAll(document.body);
                    scheduleGuard();
                }
            }, 1200);
            syncLater();
        });
    }

    /** Everything the sheet needs, with the database's copy of the choices pulled in. */
    function load() {
        return needs().then(function () {
            if (!window.LWAuth || !window.PicassoViewState) return false;
            return window.PicassoViewState.sync(KEY).catch(function () { return false; });
        }).then(function () { return choices(); });
    }
    /** The pages wearing a theme, in menu order: [{ page, name, concept, conceptName }]. */
    function describe(map) {
        map = map || choices();
        return PAGES.filter(function (p) { return map[p.key] && concepts() && concepts().get(map[p.key]); }).map(function (p) {
            return { page: p.key, name: p.name, concept: map[p.key], conceptName: concepts().get(map[p.key]).name };
        });
    }

    window.PicassoPageThemes = {
        PAGES: PAGES,
        load: load,
        describe: describe,
        choices: choices,
        current: function () { return { page: HERE ? HERE.key : '', concept: state.key }; },
        paint: paint,
        save: save,
        resetAll: resetAll,
        openManager: openManager,
        mapColor: function (s, ctx) {
            if (!state.mapper) return s;
            var c = parseColor(s);
            if (!c) return s;
            var out = state.mapper.map(c, ctx || '');
            return out ? css(out) : s;
        }
    };
})();
