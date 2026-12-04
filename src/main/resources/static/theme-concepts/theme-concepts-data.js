/* theme-concepts-data.js -- the Theme Concepts catalog (Story 5717, 2026-11-07).

   Tony: "These are not very specifically styled themes, because we don't know what they apply
   to ... These are concepts, meaning, a menu of themes for any vertical could be created from
   the concepts." So a concept is not a page's CSS. It is a LOOK, written as data: a palette,
   a pair of typefaces, a shape (corners, borders, rules), a depth (flat, soft, stamped, glow),
   a texture (paper grain, ruled lines, halftone dots) and a way of drawing the header. Any page
   can turn a concept into CSS variables and dress itself in it.

   This file is the catalog and the arithmetic. It draws nothing:

     ThemeConcepts.FAMILIES            the families, in tab order
     ThemeConcepts.list()              every concept, catalog order
     ThemeConcepts.get(key)            one concept, or null
     ThemeConcepts.tokens(key|c)       every token resolved (defaults filled in)
     ThemeConcepts.vars(key|c)         { '--tc-page': '#...', ... } for style attributes
     ThemeConcepts.styleText(key|c)    the same as one "a: b; c: d" string
     ThemeConcepts.classes(key|c)      the modifier classes (hs-*, dp-*, tx-*, dn-*)
     ThemeConcepts.cssBlock(key|c, sel) a ready-to-paste CSS block for a vertical
     ThemeConcepts.apply(el, key|c)    put the variables and classes on an element
     ThemeConcepts.contrast(a, b)      WCAG contrast ratio of two #RRGGBB colors

   theme-concepts-specimen.js draws a concept (cards, forms, reading, tables) from these
   tokens; theme-concepts.js is the gallery page.

   Adding a concept: one row below. Keys are lowercase with hyphens and are stored in
   ThemeConceptMark (Tony's stars and notes), so never rename a key once it may be starred.
   After adding, open the page and look at its contrast check in the full example.
   ASCII only (house rule). */
(function () {
    'use strict';

    // ---- typefaces (stacks that land on something good on Windows AND on a phone) ----------
    var F = {
        serif:      'Georgia, "Iowan Old Style", "Times New Roman", serif',
        book:       '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif',
        garamond:   'Garamond, "EB Garamond", "Palatino Linotype", Georgia, serif',
        cambria:    'Cambria, Georgia, serif',
        constantia: 'Constantia, Georgia, serif',
        sans:       '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif',
        human:      'Candara, Calibri, "Segoe UI", Roboto, sans-serif',
        geom:       '"Century Gothic", "Avenir Next", Futura, "Segoe UI", sans-serif',
        treb:       '"Trebuchet MS", "Segoe UI", Roboto, sans-serif',
        verdana:    'Verdana, Tahoma, Roboto, sans-serif',
        narrow:     'Bahnschrift, "Arial Narrow", "Roboto Condensed", "Segoe UI", sans-serif',
        mono:       'ui-monospace, "Cascadia Mono", Consolas, "Courier New", monospace',
        typewriter: '"Courier New", Courier, ui-monospace, monospace',
        hand:       '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive',
        comic:      '"Comic Sans MS", "Comic Neue", "Segoe Print", cursive',
        display:    'Impact, "Arial Black", "Franklin Gothic Medium", sans-serif',
        deco:       '"Copperplate Gothic Light", Copperplate, Bahnschrift, "Century Gothic", sans-serif',
        slab:       'Rockwell, "Roboto Slab", "Courier New", serif'
    };

    var FAMILIES = [
        { key: 'sepia',     name: 'Sepia',     blurb: 'Old paper, brown ink, the look of the archive.' },
        { key: 'light',     name: 'Light',     blurb: 'Pale pages for daytime work.' },
        { key: 'sunny',     name: 'Sunny',     blurb: 'Warm yellows and oranges, the windows open.' },
        { key: 'dark',      name: 'Dark',      blurb: 'Dark pages for the evening and the eyes.' },
        { key: 'character', name: 'Character', blurb: 'Looks with a strong personality: retro, playful, bold.' },
        { key: 'metallic',  name: 'Metallic',  blurb: 'Polished, brushed and anodized metals, as on the Health II Theme button.' }
    ];

    /*
     * One row per concept.
     *   key, name, family     the catalog key (stored), the name, a FAMILIES key
     *   origin                where in Leonardo it came from (only the ones born here)
     *   twin                  the key of its light / dark companion
     *   tagline, mood, suits  what it feels like and what it would suit
     *   about                 a few sentences: the idea, and how to use it well
     *   t  colors   page surface raised ink muted line accent onAccent head headInk headBg
     *               chip chipInk ok warn bad
     *   f  type     head body mono weight case track size
     *   s  shape    radius btn chip border rule depth texture density headStyle
     */
    var CONCEPTS = [

        // ======================= SEPIA =======================
        { key: 'sepia-modal', name: 'Sepia Modal', family: 'sepia', twin: 'sepia-night',
          origin: 'The Sepia Modal (Leonardo Term, alias Daguerreotype): the View sheet every record opens',
          tagline: 'Cream paper, brown ink, small capital labels over serif answers.',
          mood: ['calm', 'archival', 'readable'], suits: 'Any record View, Library shelves, Health notes, Writing',
          about: 'The sheet Leonardo already uses to show a record. The label sits in small spaced capitals and the answer in a serif under it, with a dotted rule between rows. A rust pill names the kind of record. It reads like a filed index card, so it suits anything you look up rather than work in.',
          t: { page: '#ece2cb', surface: '#f7f0df', raised: '#f3ead6', ink: '#3b3323', muted: '#6f6144', line: '#d8c9a6',
               accent: '#9a6b2f', onAccent: '#ffffff', head: '#f3ead6', headInk: '#3b3323', chip: '#efe4c8', chipInk: '#6f4e1f' },
          f: { head: F.sans, body: F.serif, weight: 800, labelCase: 'uppercase' },
          s: { radius: 8, btn: 6, chip: 12, rule: 'dotted', depth: 'raised', texture: 'none', headStyle: 'rule' } },

        { key: 'sepia-night', name: 'Sepia Night', family: 'sepia', twin: 'sepia-modal',
          tagline: 'The Sepia Modal after dark: lamplight on old paper.',
          mood: ['calm', 'warm', 'evening'], suits: 'Reading at night, the Writing reader, long notes',
          about: 'The Sepia Modal turned down for the evening. The paper goes to a deep walnut, the ink to cream, and the rust badge brightens to brass so it still reads. Keep the dotted rules and the small capital labels so the two feel like one family.',
          t: { page: '#1c1712', surface: '#2a231b', raised: '#332a20', ink: '#eadfc8', muted: '#b8a684', line: '#4a3f30',
               accent: '#d4a35a', onAccent: '#1c1712', head: '#211b14', headInk: '#eadfc8', chip: '#3d3224', chipInk: '#e6c58f' },
          f: { head: F.sans, body: F.serif, weight: 800, labelCase: 'uppercase' },
          s: { radius: 8, btn: 6, chip: 12, rule: 'dotted', depth: 'soft', texture: 'grain', headStyle: 'rule' } },

        { key: 'gmail-sepia', name: 'Gmail Sepia', family: 'sepia',
          origin: 'The Gmail Client, Theme button, Sepia',
          tagline: 'A working sepia: chocolate header, cream rows, Georgia throughout.',
          mood: ['warm', 'busy', 'archival'], suits: 'Mail, lists you work through, inboxes',
          about: 'Built for a page you work in all day. A dark chocolate header holds the tools, the rows are cream on a tan page, and the accent is a saddle brown. Everything is set in Georgia, which makes even a busy list feel like correspondence.',
          t: { page: '#E9DFC9', surface: '#F6EEDC', raised: '#EFE4CC', ink: '#3E2F22', muted: '#8A7458', line: '#D9C9A8',
               accent: '#8B5A2B', onAccent: '#FFF8EC', head: '#4A3728', headInk: '#F4ECD8', chip: '#EADFC4', chipInk: '#5B4636' },
          f: { head: F.serif, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'flat', headStyle: 'solid' } },

        { key: 'gmail-parchment', name: 'Gmail Parchment', family: 'sepia',
          origin: 'The Gmail Client, Theme button, Parchment',
          tagline: 'Yellowed parchment with a leather-brown header.',
          mood: ['warm', 'old', 'scholarly'], suits: 'Correspondence, history, family records',
          about: 'A yellower, lighter sepia than Gmail Sepia. The page has the color of a parchment deed and the header the brown of a leather binding. Good where the content itself is old: letters, family history, the archive.',
          t: { page: '#EDE3C7', surface: '#F9F2DC', raised: '#F1E7CB', ink: '#3B2C1A', muted: '#8C7350', line: '#DCCB9E',
               accent: '#7A4E1D', onAccent: '#FFF9E8', head: '#5C4022', headInk: '#F9F2DC', chip: '#EEE2C0', chipInk: '#5A4428' },
          f: { head: F.serif, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'flat', texture: 'grain', headStyle: 'solid' } },

        { key: 'gmail-leather', name: 'Gmail Leather', family: 'sepia',
          origin: 'The Gmail Client, Theme button, Leather',
          tagline: 'A leather-bound ledger: dark hide, cream ink, a gold accent.',
          mood: ['rich', 'evening', 'clubby'], suits: 'Finance, the Library at night, collections',
          about: 'The dark side of sepia. The page is tanned leather, the writing is cream and the accent is gold leaf, like the tooling on a book spine. Messages and documents still sit on light paper so anything written for white stays readable.',
          t: { page: '#241A13', surface: '#33261C', raised: '#3D2E22', ink: '#EFE2CC', muted: '#B09A7C', line: '#4E3A2C',
               accent: '#D0A24E', onAccent: '#241A13', head: '#1A120D', headInk: '#EFE2CC', chip: '#46352A', chipInk: '#E6D3B3' },
          f: { head: F.serif, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'soft', texture: 'grain', headStyle: 'solid' } },

        { key: 'archive-box', name: 'Archive Box', family: 'sepia',
          tagline: 'Kraft cardboard, typewriter labels and a rust rubber stamp.',
          mood: ['plain', 'filed', 'honest'], suits: 'Files, scans, receipts, anything boxed and kept',
          about: 'The banker\'s box on the closet shelf. Brown kraft board, labels typed on a typewriter, and the one strong color is a rust stamp mark. Headings are stamped capitals with a thick border. Use it where the point is that the thing is kept, not pretty.',
          t: { page: '#cdb48a', surface: '#e6d4b0', raised: '#dcc79f', ink: '#2e2416', muted: '#5f4d33', line: '#a88d62',
               accent: '#8a3412', onAccent: '#fbefdc', head: '#e6d4b0', headInk: '#2e2416', chip: '#d3bc93', chipInk: '#6b2a0f' },
          f: { head: F.typewriter, body: F.typewriter, weight: 700, case: 'uppercase', track: '1px' },
          s: { radius: 2, btn: 2, chip: 2, border: 2, rule: 'dashed', depth: 'stamped', texture: 'grain', headStyle: 'stamped' } },

        { key: 'tintype', name: 'Tintype', family: 'sepia',
          tagline: 'A cool, smoky sepia, like a photograph on a sheet of metal.',
          mood: ['moody', 'quiet', 'historic'], suits: 'Photographs, people, genealogy',
          about: 'Older and cooler than the warm sepias. The page is a smoky umber with a slight gray in it, the writing is a pale bone color and the accent a burnished copper. A soft vignette darkens the edges like an old plate. Lovely for people and photographs, too somber for a to-do list.',
          t: { page: '#2f2a24', surface: '#3b352d', raised: '#453e35', ink: '#e7ddca', muted: '#b3a68e', line: '#575044',
               accent: '#c48a52', onAccent: '#1f1a15', head: '#26221d', headInk: '#e7ddca', chip: '#4d4539', chipInk: '#e2c19a' },
          f: { head: F.book, body: F.book, weight: 700, case: 'small-caps', track: '0.5px' },
          s: { radius: 4, btn: 3, chip: 8, depth: 'soft', texture: 'vignette', headStyle: 'solid' } },

        { key: 'old-map', name: 'Old Map', family: 'sepia',
          tagline: 'A sea chart: buff paper, contour lines and a deep teal sea.',
          mood: ['exploring', 'curious', 'calm'], suits: 'Places, trips, houses, vehicles',
          about: 'The colors of an old chart. Buff paper with faint contour lines, ink lettering in small capitals, and a teal that stands in for the sea. Use it where a record is about a place: houses, trips, where things are.',
          t: { page: '#e6d6ab', surface: '#f2e6c4', raised: '#ecdcb3', ink: '#2f2a1e', muted: '#6a5c3c', line: '#c9b27c',
               accent: '#2e5e6b', onAccent: '#f4ecd6', head: '#2e5e6b', headInk: '#f4ecd6', chip: '#dfe3cf', chipInk: '#24505b' },
          f: { head: F.book, body: F.book, weight: 700, case: 'small-caps', track: '1px' },
          s: { radius: 4, btn: 3, chip: 10, rule: 'double', depth: 'flat', texture: 'contour', headStyle: 'band' } },

        { key: 'library-card', name: 'Library Card', family: 'sepia',
          tagline: 'A catalog card: blue ruled lines, a red margin, typed entries.',
          mood: ['orderly', 'nostalgic', 'precise'], suits: 'Books, quotes, the dictionary, any catalog',
          about: 'The card in the drawer at the old library. Pale card stock, blue ruled lines, a red margin rule down the left, and entries typed in Courier. Headings are plain and underlined. It makes a list of records feel like a card catalog.',
          t: { page: '#e9e2cf', surface: '#fbf6e6', raised: '#f4eedb', ink: '#26262a', muted: '#5e5b54', line: '#a9bfdc',
               accent: '#b23a2e', onAccent: '#ffffff', head: '#fbf6e6', headInk: '#26262a', chip: '#eef1f6', chipInk: '#2f4f80' },
          f: { head: F.typewriter, body: F.typewriter, weight: 700 },
          s: { radius: 2, btn: 2, chip: 2, depth: 'soft', texture: 'card', headStyle: 'rule' } },

        { key: 'coffee-house', name: 'Coffee House', family: 'sepia',
          tagline: 'Espresso, crema and steamed milk.',
          mood: ['cozy', 'warm', 'social'], suits: 'Contacts, conversations, the House Log',
          about: 'A softer, browner sepia that feels like a cafe. An espresso header, crema cards on a latte page, and a cinnamon accent. Corners are rounder and shadows softer than the archival sepias. Friendly for people and conversations.',
          t: { page: '#e8d8c4', surface: '#f6ece0', raised: '#efe1d0', ink: '#3a271c', muted: '#7a5e4b', line: '#d8c2a8',
               accent: '#a0522d', onAccent: '#fff6ec', head: '#3f2619', headInk: '#f6ece0', chip: '#efdcc8', chipInk: '#7a3d1f' },
          f: { head: F.serif, body: F.human, weight: 700 },
          s: { radius: 12, btn: 18, chip: 14, depth: 'soft', headStyle: 'solid' } },

        { key: 'faded-photograph', name: 'Faded Photograph', family: 'sepia',
          tagline: 'A rose-tinted print left in the sun.',
          mood: ['gentle', 'nostalgic', 'soft'], suits: 'Family, memories, anniversaries, the diary',
          about: 'Sepia with a blush in it, like a color print gone soft with age. Low contrast on purpose, rounded corners, a faint vignette. Use it for gentle things. It is too quiet for anything urgent.',
          t: { page: '#ecdfd3', surface: '#f7efe7', raised: '#f1e6dc', ink: '#4a3a31', muted: '#765c4e', line: '#ddcabc',
               accent: '#9c5f50', onAccent: '#fffaf6', head: '#d8c2b2', headInk: '#3f3029', chip: '#f0ded5', chipInk: '#7d4638' },
          f: { head: F.garamond, body: F.garamond, weight: 600 },
          s: { radius: 14, btn: 10, chip: 14, depth: 'soft', texture: 'vignette', headStyle: 'solid' } },

        { key: 'ledger', name: 'Ledger', family: 'sepia',
          tagline: 'A bookkeeper\'s ledger: green rules, red for negatives, figures in a column.',
          mood: ['exact', 'businesslike', 'old'], suits: 'GL accounts, bills, paychecks, debt',
          about: 'The green-ruled account book. Ruled lines in a faded green, a bottle-green accent, money in a monospaced column and red for anything below zero. Headings in small capitals. It makes numbers look kept, not computed.',
          t: { page: '#e6e0c6', surface: '#f6f1dc', raised: '#eee8cf', ink: '#24291f', muted: '#5d644f', line: '#b9c7a6',
               accent: '#2f5a37', onAccent: '#f6f1dc', head: '#2f5a37', headInk: '#f3efda', chip: '#e2ead4', chipInk: '#2f5a37',
               bad: '#a32d2d' },
          f: { head: F.book, body: F.cambria, weight: 700, case: 'small-caps', track: '0.5px', numbers: 'mono' },
          s: { radius: 2, btn: 3, chip: 4, rule: 'double', depth: 'flat', texture: 'ledger', headStyle: 'band' } },

        { key: 'letterpress', name: 'Letterpress', family: 'sepia',
          tagline: 'Thick cotton paper, black ink pressed in, one red.',
          mood: ['crafted', 'formal', 'confident'], suits: 'Invitations, a title page, the Fishtank, certificates',
          about: 'Ink pressed into thick cream cotton paper. Black writing, one printer\'s red, buttons that look pressed in rather than raised, and small capital headings with wide spacing. Formal and handsome. Use it for a few important things, not for a busy list.',
          t: { page: '#efe8d8', surface: '#faf6ec', raised: '#f3ecdd', ink: '#1c1a17', muted: '#5c564c', line: '#d9cfba',
               accent: '#b0281c', onAccent: '#fffaf0', head: '#faf6ec', headInk: '#1c1a17', chip: '#f1e3dc', chipInk: '#8f1f15' },
          f: { head: F.book, body: F.book, weight: 700, case: 'small-caps', track: '2px' },
          s: { radius: 3, btn: 3, chip: 3, depth: 'inset', texture: 'grain', headStyle: 'rule' } },

        // ======================= LIGHT =======================
        { key: 'leonardo-classic', name: 'Leonardo Classic', family: 'light',
          origin: 'The house style: the dashboard, most pages, and the Gmail Client\'s Classic theme',
          tagline: 'Charcoal header, white cards on soft gray, one Leonardo blue.',
          mood: ['familiar', 'neutral', 'efficient'], suits: 'Anything; the default',
          about: 'Leonardo as it is today. A charcoal header with white type, white cards on a pale gray page, Segoe UI throughout and one strong blue for the main action. Nothing to learn, nothing in the way. The baseline every other concept is measured against.',
          t: { page: '#F2F2F4', surface: '#FFFFFF', raised: '#F8FAFC', ink: '#111111', muted: '#64748B', line: '#E2E2E5',
               accent: '#0A66C2', onAccent: '#FFFFFF', head: '#3C3C3C', headInk: '#FFFFFF', chip: '#EEF2F7', chipInk: '#334155' },
          f: { head: F.sans, body: F.sans, weight: 600 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'soft', headStyle: 'solid' } },

        { key: 'stories-board', name: 'Stories Board', family: 'light',
          origin: 'The Stories page',
          tagline: 'A work board: pill filters, colored section edges, status chips.',
          mood: ['organized', 'busy', 'clear'], suits: 'Stories, tasks, checklists, anything with a status',
          about: 'The way Stories is drawn. Filter chips are pills that turn charcoal when chosen, each section has a colored left edge (orange open, blue in progress, green done), cards alternate white and a whisper of gray, and every status is a small colored chip. The story number sits in a dark monospaced chip. Best where many things move through stages.',
          t: { page: '#F2F2F4', surface: '#FFFFFF', raised: '#F9F9FB', ink: '#111111', muted: '#555555', line: '#E6E6E8',
               accent: '#0A66C2', onAccent: '#FFFFFF', head: '#3C3C3C', headInk: '#FFFFFF', chip: '#D6E7FF', chipInk: '#0A4575',
               ok: '#1A7A3C', warn: '#B86000' },
          f: { head: F.sans, body: F.sans, weight: 600 },
          s: { radius: 3, btn: 16, chip: 10, depth: 'flat', headStyle: 'solid', stripes: true, edges: true } },

        { key: 'ude-epic-report', name: 'Epic Report', family: 'light', twin: 'ude-epic-report-night',
          origin: 'The UDE Handling notification (Epic 8, 2026-11-06)',
          tagline: 'A warm off-white report: folding sections, colored status tags, Georgia.',
          mood: ['clear', 'warm', 'thorough'], suits: 'Notifications, reports, spikes, summaries',
          about: 'The look of the UDE Handling report. Warm off-white paper, Georgia at a comfortable size, each section a rounded card that folds open on its title, and small pill tags in green (done), orange (open) and blue (a question for you). A plain Collapse all button at the top right. It reads like a well-made letter that happens to be organized.',
          t: { page: '#f6f3ec', surface: '#fffdf8', raised: '#faf6ee', ink: '#2b2620', muted: '#7a7064', line: '#e2dacb',
               accent: '#4a6fa5', onAccent: '#ffffff', head: '#f6f3ec', headInk: '#2b2620', chip: '#e8eef7', chipInk: '#3a5a8a',
               ok: '#2f7a4f', warn: '#b5651d', bad: '#aa3333' },
          f: { head: F.serif, body: F.serif, weight: 700, size: 15 },
          s: { radius: 10, btn: 8, chip: 10, depth: 'flat', headStyle: 'rule', tags: true } },

        { key: 'ude-epic-report-night', name: 'Epic Report Night', family: 'dark', twin: 'ude-epic-report',
          origin: 'The UDE Handling notification, as it draws on a phone in dark mode',
          tagline: 'The Epic Report after dark, the way the phone already shows it.',
          mood: ['clear', 'evening', 'thorough'], suits: 'Reports and notifications read at night',
          about: 'The UDE Handling report carries its own dark colors, used when the phone is in dark mode. Brown-black paper, warm cream writing, and the same three tags brightened so they still read.',
          t: { page: '#1d1b18', surface: '#262320', raised: '#2e2a26', ink: '#ece6da', muted: '#a39886', line: '#3a352f',
               accent: '#86a8db', onAccent: '#1d1b18', head: '#1d1b18', headInk: '#ece6da', chip: '#2c3442', chipInk: '#a9c4ea',
               ok: '#6cc08f', warn: '#e39a52', bad: '#e87a7a' },
          f: { head: F.serif, body: F.serif, weight: 700, size: 15 },
          s: { radius: 10, btn: 8, chip: 10, depth: 'flat', headStyle: 'rule', tags: true } },

        { key: 'gmail-vellum', name: 'Gmail Vellum', family: 'light',
          origin: 'The Gmail Client, Theme button, Vellum',
          tagline: 'Fine white vellum with ink-navy type and header.',
          mood: ['refined', 'quiet', 'literary'], suits: 'Writing, letters, the Codex',
          about: 'Nearly white, with the faintest warmth, like good writing paper. The header and the accent are an ink navy and the type is Georgia. Calm and literary without looking old.',
          t: { page: '#EFEBE0', surface: '#FFFDF6', raised: '#F7F3E8', ink: '#1F2433', muted: '#6E7187', line: '#E0D9C6',
               accent: '#2F3E64', onAccent: '#FFFDF6', head: '#22283A', headInk: '#F5F1E6', chip: '#ECEAF3', chipInk: '#39405A' },
          f: { head: F.serif, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'flat', headStyle: 'solid' } },

        { key: 'gmail-library', name: 'Gmail Library', family: 'light',
          origin: 'The Gmail Client, Theme button, Library',
          tagline: 'The reading room: bottle-green header, stone page, Georgia.',
          mood: ['studious', 'calm', 'traditional'], suits: 'The Leonardo Library, research, study',
          about: 'A university reading room. A deep bottle-green header like the shades on the lamps, stone and cream for the page, and Georgia for everything. Quiet enough to think in.',
          t: { page: '#E6E2D3', surface: '#F7F4E9', raised: '#EEEADC', ink: '#23281F', muted: '#6F725F', line: '#D6D0BC',
               accent: '#2F5D3A', onAccent: '#F7F4E9', head: '#22392A', headInk: '#EFEBDD', chip: '#E3EBDF', chipInk: '#2F4A35' },
          f: { head: F.serif, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'flat', headStyle: 'solid' } },

        { key: 'gmail-oxblood', name: 'Gmail Oxblood', family: 'light',
          origin: 'The Gmail Client, Theme button, Oxblood',
          tagline: 'Oxblood leather against warm white.',
          mood: ['serious', 'rich', 'formal'], suits: 'Matters, legal papers, debt resolution',
          about: 'A deep oxblood red for the header and the accent on a warm white page. It feels like a law office or a leather briefcase: serious, a little grand. Good for matters that are not to be taken lightly.',
          t: { page: '#EFE5DE', surface: '#FBF6F1', raised: '#F4ECE5', ink: '#2E1A1A', muted: '#85645F', line: '#E0D0C6',
               accent: '#7B1E28', onAccent: '#FBF6F1', head: '#4A1018', headInk: '#F5E9E2', chip: '#F3E2E0', chipInk: '#5E2A2F' },
          f: { head: F.serif, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'flat', headStyle: 'solid' } },

        { key: 'gmail-verdigris', name: 'Gmail Verdigris', family: 'light',
          origin: 'The Gmail Client, Theme button, Verdigris',
          tagline: 'The blue-green of old copper, cool and clean.',
          mood: ['fresh', 'cool', 'clean'], suits: 'Health, the house, anything that should feel fresh',
          about: 'The patina on an old copper roof. A deep verdigris header and accent on a cool, faintly green page. It keeps the Leonardo sans-serif, so it reads as fresh rather than old.',
          t: { page: '#E3ECE8', surface: '#F5FAF8', raised: '#EAF2EF', ink: '#1D2B28', muted: '#627A74', line: '#CFDFD9',
               accent: '#2E7D6E', onAccent: '#F5FAF8', head: '#234C45', headInk: '#EAF4F1', chip: '#DDEDE8', chipInk: '#2F4A44' },
          f: { head: F.sans, body: F.sans, weight: 600 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'flat', headStyle: 'solid' } },

        { key: 'clinic', name: 'Clinic', family: 'light',
          origin: 'The teal of the Health Records pages',
          tagline: 'Clean white, calm teal, clear signals for what needs attention.',
          mood: ['calm', 'trustworthy', 'clean'], suits: 'Health Records, insurance, medicines',
          about: 'A clinic\'s calm. White cards, a teal accent and header, generous spacing, and very clear signal colors: green for fine, amber for watch, red for act now. The type is a friendly humanist sans. It should never feel alarming until something is.',
          t: { page: '#eef5f4', surface: '#ffffff', raised: '#f5faf9', ink: '#15302d', muted: '#5b7471', line: '#d4e4e1',
               accent: '#0f766e', onAccent: '#ffffff', head: '#0f766e', headInk: '#ffffff', chip: '#dcefec', chipInk: '#0b5a54',
               ok: '#15803d', warn: '#b45309', bad: '#b91c1c' },
          f: { head: F.human, body: F.human, weight: 700 },
          s: { radius: 12, btn: 10, chip: 12, depth: 'soft', density: 'airy', headStyle: 'solid' } },

        { key: 'gallery-white', name: 'Gallery White', family: 'light',
          tagline: 'A museum wall: white space, hairlines, black type, nothing else.',
          mood: ['minimal', 'elegant', 'spacious'], suits: 'Photos, art, a showcase, the Codex',
          about: 'A white gallery wall. Lots of space, hairline rules, square corners, black buttons and spaced capital labels. There is no accent color at all: the content is the color. It is beautiful with pictures and stark with plain lists.',
          t: { page: '#fafafa', surface: '#ffffff', raised: '#f4f4f4', ink: '#111111', muted: '#6b6b6b', line: '#e6e6e6',
               accent: '#111111', onAccent: '#ffffff', head: '#ffffff', headInk: '#111111', chip: '#f0f0f0', chipInk: '#333333' },
          f: { head: F.sans, body: F.sans, weight: 300, case: 'uppercase', track: '3px' },
          s: { radius: 0, btn: 0, chip: 0, depth: 'flat', density: 'airy', headStyle: 'rule' } },

        { key: 'nordic-frost', name: 'Nordic Frost', family: 'light',
          tagline: 'Cool blue-white, like a clear winter morning.',
          mood: ['crisp', 'calm', 'modern'], suits: 'Dashboards, settings, admin pages',
          about: 'Pale blue-gray page, crisp white cards with soft shadows, a fjord blue accent and rounded corners. Clean and modern without being cold. A good choice for pages full of settings and numbers.',
          t: { page: '#eaf0f4', surface: '#fbfdfe', raised: '#f2f6f9', ink: '#1c2a36', muted: '#5f7282', line: '#d3dee6',
               accent: '#2f6f9a', onAccent: '#ffffff', head: '#24384a', headInk: '#eef4f8', chip: '#e1ecf4', chipInk: '#2a5679' },
          f: { head: F.sans, body: F.sans, weight: 600 },
          s: { radius: 10, btn: 8, chip: 12, depth: 'soft', headStyle: 'solid' } },

        { key: 'blueprint', name: 'Blueprint', family: 'light',
          tagline: 'Drafting paper: a fine blue grid, technical lettering.',
          mood: ['technical', 'precise', 'planning'], suits: 'Solutions, projects, specs, the house plans',
          about: 'An engineer\'s drafting sheet. A faint blue grid under everything, labels in a narrow technical face, numbers in mono and a drafting-pencil blue accent. Corners are sharp. It makes a plan look like a plan.',
          t: { page: '#f1f5fb', surface: '#fbfcfe', raised: '#eef3fa', ink: '#14263f', muted: '#4f6584', line: '#c7d6ea',
               accent: '#1f5fa8', onAccent: '#ffffff', head: '#14385f', headInk: '#e8f0fb', chip: '#e2ecf8', chipInk: '#1b4f8c' },
          f: { head: F.narrow, body: F.sans, weight: 600, case: 'uppercase', track: '1px', numbers: 'mono' },
          s: { radius: 2, btn: 2, chip: 2, rule: 'dashed', depth: 'flat', texture: 'grid', headStyle: 'band' } },

        { key: 'linen', name: 'Linen', family: 'light',
          tagline: 'Natural linen and sage, soft and handmade.',
          mood: ['natural', 'soft', 'homey'], suits: 'Recipes, the house, checklists for home',
          about: 'Unbleached linen with a faint woven texture, a sage green accent and a soft humanist type. It feels like a kitchen towel or a garden journal: practical and warm.',
          t: { page: '#eeeae1', surface: '#f8f6f0', raised: '#f1eee6', ink: '#2f312b', muted: '#6c6f63', line: '#ddd8cb',
               accent: '#5f7a52', onAccent: '#ffffff', head: '#d9d3c4', headInk: '#2f312b', chip: '#e4e9dc', chipInk: '#46603b' },
          f: { head: F.human, body: F.human, weight: 700 },
          s: { radius: 10, btn: 8, chip: 12, depth: 'soft', texture: 'linen', headStyle: 'solid' } },

        { key: 'newsprint', name: 'Newsprint', family: 'light',
          tagline: 'The morning paper: gray stock, black headlines, a red masthead.',
          mood: ['urgent', 'informative', 'dense'], suits: 'News, articles, the Overnight Look, feeds',
          about: 'A broadsheet. Slightly gray newsprint, big bold serif headlines, a red masthead rule, double rules between sections and a dense, efficient body. Good for anything you skim for what is new.',
          t: { page: '#e9e8e2', surface: '#f6f5ef', raised: '#efeee7', ink: '#161616', muted: '#555550', line: '#c9c7bd',
               accent: '#b00020', onAccent: '#ffffff', head: '#f6f5ef', headInk: '#161616', chip: '#e6e4dc', chipInk: '#2d2d2d' },
          f: { head: F.serif, body: F.serif, weight: 900, track: '-0.5px' },
          s: { radius: 0, btn: 2, chip: 2, rule: 'double', depth: 'flat', density: 'compact', headStyle: 'masthead' } },

        { key: 'pastel-sorbet', name: 'Pastel Sorbet', family: 'light',
          tagline: 'Strawberry, mint and lavender scoops on white.',
          mood: ['playful', 'light', 'sweet'], suits: 'Games, Jocie\'s things, birthdays, fun lists',
          about: 'Pastel scoops: a lavender accent, mint and peach chips, strawberry for the header, big round corners and a rounded type. Cheerful and soft. Too sweet for money, perfect for anything fun.',
          t: { page: '#fdf3f7', surface: '#ffffff', raised: '#fff7fa', ink: '#3b2b40', muted: '#7d6a84', line: '#f0dbe6',
               accent: '#7c3aed', onAccent: '#ffffff', head: '#f9c6d9', headInk: '#4a2440', chip: '#d9f5e8', chipInk: '#256a4c' },
          f: { head: F.treb, body: F.treb, weight: 700 },
          s: { radius: 18, btn: 20, chip: 20, depth: 'soft', headStyle: 'solid' } },

        // ======================= SUNNY =======================
        { key: 'sunny-morning', name: 'Sunny Morning', family: 'sunny', twin: 'golden-hour',
          tagline: 'Sunlight on a white table: gold header, warm cream, orange accent.',
          mood: ['cheerful', 'bright', 'energetic'], suits: 'The dashboard, the day\'s agenda, the calendar',
          about: 'The windows open at eight in the morning. A sun-gold header with dark brown type, cream cards with rounded corners, an orange accent and faint rays behind the page. It makes the start of a day feel like a good idea.',
          t: { page: '#fff6dc', surface: '#fffdf6', raised: '#fff8e6', ink: '#3b2a00', muted: '#7a6430', line: '#f2e1a8',
               accent: '#c2410c', onAccent: '#ffffff', head: '#f9b81a', headInk: '#3b2a00', chip: '#ffeeb8', chipInk: '#7a4b00' },
          f: { head: F.sans, body: F.sans, weight: 700 },
          s: { radius: 14, btn: 12, chip: 14, depth: 'soft', texture: 'rays', headStyle: 'solid' } },

        { key: 'lemonade', name: 'Lemonade', family: 'sunny',
          tagline: 'A glass of lemonade with a pink straw.',
          mood: ['playful', 'fresh', 'summery'], suits: 'Shopping lists, summer plans, Picasso Games',
          about: 'Pale lemon page, a butter-yellow header, white cards and a pink straw for the accent. The type is rounded and friendly. A summer afternoon of a page.',
          t: { page: '#fffbd5', surface: '#ffffff', raised: '#fffde8', ink: '#3a3300', muted: '#6e6630', line: '#f1e9a1',
               accent: '#d6336c', onAccent: '#ffffff', head: '#ffe45c', headInk: '#3a3300', chip: '#ffe0ec', chipInk: '#9c1f4d' },
          f: { head: F.treb, body: F.treb, weight: 700 },
          s: { radius: 16, btn: 20, chip: 20, depth: 'soft', headStyle: 'solid' } },

        { key: 'citrus-grove', name: 'Citrus Grove', family: 'sunny',
          tagline: 'Orange trees: leaf green, ripe orange, bright white.',
          mood: ['fresh', 'lively', 'healthy'], suits: 'Food Eaten, exercise, health goals',
          about: 'A grove in the sun. A leaf-green header, white cards on a pale lime page, and a ripe orange for the main action. Lively and healthy, without the sugar of the pastels.',
          t: { page: '#f3f8e6', surface: '#ffffff', raised: '#f8fbef', ink: '#21300f', muted: '#5b6b44', line: '#dbe8c1',
               accent: '#b8470b', onAccent: '#ffffff', head: '#4d7c1f', headInk: '#f6fbe9', chip: '#ffe8d6', chipInk: '#a2420a' },
          f: { head: F.human, body: F.human, weight: 700 },
          s: { radius: 12, btn: 10, chip: 14, depth: 'soft', headStyle: 'solid' } },

        { key: 'beach-day', name: 'Beach Day', family: 'sunny',
          tagline: 'Warm sand, a turquoise sea and a coral towel.',
          mood: ['relaxed', 'bright', 'vacation'], suits: 'Trips, time off, the countdowns',
          about: 'Sand for the page, the sea for the header, coral for the accent. Rounded corners and plenty of space. It is the look of a page you open to plan something you are looking forward to.',
          t: { page: '#fbf1dd', surface: '#fffaf0', raised: '#fdf5e6', ink: '#1f3438', muted: '#5f7376', line: '#efdfbd',
               accent: '#c63f2b', onAccent: '#ffffff', head: '#087380', headInk: '#f2fdfe', chip: '#d5f1f4', chipInk: '#0a6470' },
          f: { head: F.treb, body: F.sans, weight: 700 },
          s: { radius: 16, btn: 22, chip: 16, depth: 'soft', density: 'airy', headStyle: 'solid' } },

        { key: 'sunflower-field', name: 'Sunflower Field', family: 'sunny',
          tagline: 'Sunflower gold against seed brown.',
          mood: ['warm', 'earthy', 'bright'], suits: 'The garden, the house, Hearth-like family pages',
          about: 'A field of sunflowers. Seed brown for the header and the writing, petal gold for the accent and chips, a warm pale page. Sunny but grounded, so it can carry real work.',
          t: { page: '#fdf4d4', surface: '#fffcf0', raised: '#fdf7e0', ink: '#3b2714', muted: '#735a3c', line: '#efe0ad',
               accent: '#a6620a', onAccent: '#ffffff', head: '#4e3420', headInk: '#ffe6a3', chip: '#fde79a', chipInk: '#6a4310' },
          f: { head: F.constantia, body: F.sans, weight: 700 },
          s: { radius: 10, btn: 8, chip: 12, depth: 'soft', headStyle: 'band' } },

        { key: 'golden-hour', name: 'Golden Hour', family: 'sunny', twin: 'sunny-morning',
          tagline: 'The last hour of sun: an apricot-to-coral sky over warm paper.',
          mood: ['warm', 'glowing', 'relaxed'], suits: 'Evening summaries, the diary, the weekend agenda',
          about: 'The hour before sunset. The header is a sky that runs from apricot to coral, the page is warm peach paper and the accent a burnt orange. Soft shadows. Sunny Morning\'s other end of the day.',
          t: { page: '#fbe8d2', surface: '#fff6ea', raised: '#fdeedc', ink: '#43220f', muted: '#7d5a44', line: '#f0d3b4',
               accent: '#b8400b', onAccent: '#ffffff', head: '#e8764a', headInk: '#2e1406',
               headBg: 'linear-gradient(90deg, #f6b25e 0%, #ee8a52 55%, #e0654a 100%)', chip: '#fde0c8', chipInk: '#8a3409' },
          f: { head: F.serif, body: F.sans, weight: 700 },
          s: { radius: 14, btn: 12, chip: 14, depth: 'soft', headStyle: 'gradient' } },

        { key: 'tangerine-kitchen', name: 'Tangerine Kitchen', family: 'sunny',
          tagline: 'A bright kitchen: tangerine, basil green, white tile.',
          mood: ['busy', 'cheerful', 'practical'], suits: 'Recipes, shopping, meal plans',
          about: 'A sunny kitchen. Tangerine for the header, basil green for the main action, white tile cards with a thin border. Practical and cheerful. Busy pages stay readable.',
          t: { page: '#fff2e6', surface: '#ffffff', raised: '#fff8f1', ink: '#33220f', muted: '#7a5f45', line: '#f3dcc6',
               accent: '#2b7a3a', onAccent: '#ffffff', head: '#bf4a0e', headInk: '#fff6ee', chip: '#e3f3e6', chipInk: '#22612e' },
          f: { head: F.treb, body: F.sans, weight: 700 },
          s: { radius: 10, btn: 8, chip: 12, border: 1, depth: 'flat', headStyle: 'solid' } },

        // ======================= DARK =======================
        { key: 'gmail-midnight', name: 'Gmail Midnight', family: 'dark',
          origin: 'The Gmail Client, Theme button, Midnight',
          tagline: 'Slate and navy with a sky-blue accent.',
          mood: ['focused', 'modern', 'evening'], suits: 'Mail at night, dashboards, admin',
          about: 'A modern dark theme. Navy page, slate cards, near-black header, soft blue-white writing and a sky-blue accent. Mail and documents still sit on white paper so they stay readable.',
          t: { page: '#0F172A', surface: '#1E293B', raised: '#243247', ink: '#E2E8F0', muted: '#94A3B8', line: '#334155',
               accent: '#60A5FA', onAccent: '#0F172A', head: '#020617', headInk: '#E2E8F0', chip: '#1E3A5F', chipInk: '#BFDBFE' },
          f: { head: F.sans, body: F.sans, weight: 600 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'flat', headStyle: 'solid' } },

        { key: 'charcoal-studio', name: 'Charcoal Studio', family: 'dark',
          tagline: 'A dark studio with one amber work lamp.',
          mood: ['focused', 'professional', 'quiet'], suits: 'Programming pages, Solutions, the Query Runner',
          about: 'Neutral charcoal everywhere, so nothing competes with the work, and one amber accent like a desk lamp. Square-ish corners and thin borders. A working room for long sessions.',
          t: { page: '#17191d', surface: '#22252a', raised: '#2a2e34', ink: '#e8e8e8', muted: '#a0a4ab', line: '#353940',
               accent: '#f5b82e', onAccent: '#17191d', head: '#111215', headInk: '#e8e8e8', chip: '#33302a', chipInk: '#f7cf6e' },
          f: { head: F.sans, body: F.sans, weight: 600, numbers: 'mono' },
          s: { radius: 4, btn: 4, chip: 6, border: 1, depth: 'flat', headStyle: 'solid' } },

        { key: 'deep-ocean', name: 'Deep Ocean', family: 'dark',
          tagline: 'Deep water, with a bioluminescent glow.',
          mood: ['calm', 'deep', 'mysterious'], suits: 'Reading at night, the Thinker, research',
          about: 'The deep sea. Blue-black water, cards a shade lighter, pale sea-foam writing and a teal accent that glows faintly like something alive down there. Calm and a little mysterious.',
          t: { page: '#071a26', surface: '#0e2838', raised: '#133244', ink: '#d6ebf5', muted: '#8fb0c2', line: '#1d4157',
               accent: '#2ec4b6', onAccent: '#04141d', head: '#04121b', headInk: '#d6ebf5', chip: '#10394a', chipInk: '#8ff0e6' },
          f: { head: F.sans, body: F.sans, weight: 600 },
          s: { radius: 12, btn: 10, chip: 12, depth: 'glow', headStyle: 'solid' } },

        { key: 'terminal', name: 'Terminal', family: 'dark',
          tagline: 'A green phosphor screen and a blinking cursor.',
          mood: ['technical', 'retro', 'focused'], suits: 'Logs, the House Health Check, scheduled services',
          about: 'An old green-screen terminal. Black glass, phosphor green writing, faint scan lines, everything in a monospaced face and no rounded corners at all. Good for logs and machinery. Unkind for long reading.',
          t: { page: '#050805', surface: '#0b120b', raised: '#101a10', ink: '#9cf59c', muted: '#5fa85f', line: '#1d3a1d',
               accent: '#39ff14', onAccent: '#031203', head: '#000000', headInk: '#9cf59c', chip: '#0f2a0f', chipInk: '#7dff6a',
               ok: '#39ff14', warn: '#ffd23f', bad: '#ff5f56' },
          f: { head: F.mono, body: F.mono, weight: 700, case: 'uppercase', track: '1px' },
          s: { radius: 0, btn: 0, chip: 0, border: 1, depth: 'glow', texture: 'scan', density: 'compact', headStyle: 'rule' } },

        { key: 'velvet-night', name: 'Velvet Night', family: 'dark',
          tagline: 'Plum velvet with gold thread.',
          mood: ['luxurious', 'evening', 'dramatic'], suits: 'Writing, poems, the Ninth Draft, debates',
          about: 'A theater at night. Deep plum velvet for the page, an orchid accent and a thread of gold for the chips and rules. Serif headings. Dramatic, made for words that are meant to be performed.',
          t: { page: '#1a1024', surface: '#251733', raised: '#2e1d3f', ink: '#efe4f7', muted: '#b9a5c9', line: '#3d2a52',
               accent: '#c084fc', onAccent: '#1a1024', head: '#120a1a', headInk: '#efe4f7', chip: '#3a2c22', chipInk: '#e8c873' },
          f: { head: F.garamond, body: F.sans, weight: 700, case: 'small-caps', track: '1px' },
          s: { radius: 8, btn: 18, chip: 12, depth: 'soft', headStyle: 'band' } },

        { key: 'graphite', name: 'Graphite', family: 'dark',
          tagline: 'A plain, high-contrast dark mode.',
          mood: ['neutral', 'clear', 'modern'], suits: 'Any page that just needs a dark mode',
          about: 'The plainest dark concept: near-black page, dark gray cards, bright white writing and a clear blue accent. No texture, no personality to get in the way. The dark twin of Leonardo Classic.',
          t: { page: '#121212', surface: '#1e1e1e', raised: '#262626', ink: '#f1f1f1', muted: '#a6a6a6', line: '#333333',
               accent: '#5aa2ff', onAccent: '#0b1626', head: '#0a0a0a', headInk: '#f1f1f1', chip: '#22324a', chipInk: '#b8d6ff' },
          f: { head: F.sans, body: F.sans, weight: 600 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'flat', headStyle: 'solid' } },

        { key: 'forest-night', name: 'Forest Night', family: 'dark',
          tagline: 'Pine forest after dusk, with fireflies.',
          mood: ['calm', 'natural', 'evening'], suits: 'Health at night, the garden, nature notes',
          about: 'Dark pine green for the page, a moss accent like fireflies, warm off-white writing. Natural and restful. A dark mode that does not feel like a computer.',
          t: { page: '#0e1912', surface: '#16251c', raised: '#1c2e23', ink: '#dfeadf', muted: '#9db3a2', line: '#28402f',
               accent: '#86cf74', onAccent: '#0b160e', head: '#08110b', headInk: '#dfeadf', chip: '#1f3a26', chipInk: '#b5e8a6' },
          f: { head: F.serif, body: F.sans, weight: 700 },
          s: { radius: 10, btn: 8, chip: 12, depth: 'soft', texture: 'grain', headStyle: 'solid' } },

        { key: 'ember', name: 'Ember', family: 'dark',
          tagline: 'Coals in a fireplace: dark ash and a glowing orange.',
          mood: ['warm', 'intense', 'evening'], suits: 'The countdowns, alerts, the debt plan',
          about: 'A fire burning down. Ash-dark page, warm brown cards, and a glowing ember orange for anything that needs you. Warmer than the other dark concepts, and good at making one thing stand out.',
          t: { page: '#1a110e', surface: '#271915', raised: '#30201a', ink: '#f4e3da', muted: '#bf9f90', line: '#432c24',
               accent: '#ff7a45', onAccent: '#1a0d07', head: '#120b09', headInk: '#f4e3da', chip: '#40251a', chipInk: '#ffb38f' },
          f: { head: F.sans, body: F.sans, weight: 700 },
          s: { radius: 8, btn: 6, chip: 10, depth: 'glow', headStyle: 'solid' } },

        // ======================= CHARACTER =======================
        { key: 'art-deco', name: 'Art Deco', family: 'character',
          tagline: 'Navy lacquer, gold fans and tall spaced capitals.',
          mood: ['glamorous', 'formal', 'geometric'], suits: 'A title page, the Library, a showcase',
          about: 'A 1920s lobby. Midnight navy, gold for the accent and every rule, tall capital headings with wide spacing and doubled gold lines. Glamorous and geometric. Use it where a page should feel like an occasion.',
          t: { page: '#0f1a2c', surface: '#15233a', raised: '#1b2c47', ink: '#f2e8cc', muted: '#b9ad8c', line: '#a8893a',
               accent: '#d4af37', onAccent: '#0f1a2c', head: '#0a1220', headInk: '#e9cf7a', chip: '#2a3550', chipInk: '#e9cf7a' },
          f: { head: F.deco, body: F.geom, weight: 400, case: 'uppercase', track: '4px' },
          s: { radius: 0, btn: 0, chip: 0, border: 1, rule: 'double', depth: 'flat', texture: 'deco', headStyle: 'band' } },

        { key: 'mid-century', name: 'Mid-Century', family: 'character',
          tagline: 'Teak, teal and mustard: a 1958 living room.',
          mood: ['retro', 'warm', 'stylish'], suits: 'The house, furniture, Built-in Systems',
          about: 'A mid-century living room. Deep teal header, a warm cream page, a coral accent with mustard and olive chips, round corners and a geometric sans. Retro without being silly.',
          t: { page: '#f3ead6', surface: '#fbf6ea', raised: '#f6efdf', ink: '#2b2a24', muted: '#6b6656', line: '#e2d5b9',
               accent: '#b4442e', onAccent: '#ffffff', head: '#2f5d5b', headInk: '#f6eedb', chip: '#f2d48a', chipInk: '#5c4510' },
          f: { head: F.geom, body: F.geom, weight: 700 },
          s: { radius: 16, btn: 20, chip: 16, depth: 'soft', headStyle: 'solid' } },

        { key: 'comic-book', name: 'Comic Book', family: 'character',
          tagline: 'Halftone dots, thick black outlines and a POW of red.',
          mood: ['loud', 'fun', 'bold'], suits: 'Picasso Games, Masked Hero, kids\' things',
          about: 'A comic page. Halftone dots in the background, thick black outlines on everything, hard offset shadows, a red and a yellow straight out of a four-color press, and loud capital headings. Fun, and too loud for anything you have to read for long.',
          t: { page: '#fff3c4', surface: '#ffffff', raised: '#fff9e0', ink: '#111111', muted: '#3d3d3d', line: '#111111',
               accent: '#d0263a', onAccent: '#ffffff', head: '#ffd60a', headInk: '#111111', chip: '#d9ecff', chipInk: '#0b3d91' },
          f: { head: F.display, body: F.comic, label: F.comic, weight: 400, case: 'uppercase', track: '1px' },
          s: { radius: 6, btn: 6, chip: 6, border: 3, depth: 'stamped', texture: 'halftone', headStyle: 'stamped' } },

        { key: 'arcade', name: 'Arcade', family: 'character',
          tagline: 'Neon on black: pink, cyan and a scoreboard.',
          mood: ['electric', 'playful', 'night'], suits: 'Picasso Games, scores, a fun dashboard',
          about: 'An arcade at midnight. A deep violet-black, neon pink for the main action and electric cyan for the chips, everything glowing a little. Square corners, capital labels. Pure fun.',
          t: { page: '#0d0221', surface: '#190a3a', raised: '#22104a', ink: '#f4f0ff', muted: '#b8a8e0', line: '#3a2370',
               accent: '#ff2a6d', onAccent: '#14001f', head: '#07010f', headInk: '#05d9e8', chip: '#06313d', chipInk: '#05d9e8' },
          f: { head: F.narrow, body: F.sans, weight: 700, case: 'uppercase', track: '2px' },
          s: { radius: 2, btn: 2, chip: 2, border: 1, depth: 'glow', texture: 'scan', headStyle: 'solid' } },

        { key: 'chalkboard', name: 'Chalkboard', family: 'character',
          tagline: 'Green slate, white chalk and a yellow stick for the important part.',
          mood: ['teaching', 'friendly', 'handmade'], suits: 'The Language Tutor, lessons, quizzes',
          about: 'A schoolroom chalkboard. Green slate with chalk dust, handwritten headings, white chalk writing and yellow chalk for what matters. Friendly, made for teaching and practice.',
          t: { page: '#2c3a30', surface: '#33433a', raised: '#3a4b41', ink: '#f1f1e8', muted: '#c1c8bb', line: '#56685c',
               accent: '#ffd166', onAccent: '#24301f', head: '#243128', headInk: '#f1f1e8', chip: '#46584c', chipInk: '#ffe29a' },
          f: { head: F.hand, body: F.sans, label: F.sans, weight: 700 },
          s: { radius: 4, btn: 6, chip: 10, rule: 'dashed', depth: 'flat', texture: 'grain', headStyle: 'rule' } },

        { key: 'brutalist', name: 'Brutalist', family: 'character',
          tagline: 'Raw: black borders, white page, one blue, no decoration.',
          mood: ['raw', 'honest', 'loud'], suits: 'Admin tools, diagnostics, a page that must be blunt',
          about: 'The web with the paint stripped off. White page, thick black borders, hard black shadows, square corners, a monospaced face and pure blue for the one action. It is honest and blunt, and it will never be mistaken for anything else.',
          t: { page: '#ffffff', surface: '#ffffff', raised: '#f2f2f2', ink: '#000000', muted: '#333333', line: '#000000',
               accent: '#0000ff', onAccent: '#ffffff', head: '#ffffff', headInk: '#000000', chip: '#ffff00', chipInk: '#000000' },
          f: { head: F.mono, body: F.mono, weight: 700, case: 'uppercase' },
          s: { radius: 0, btn: 0, chip: 0, border: 2, depth: 'stamped', headStyle: 'stamped' } },

        { key: 'botanical', name: 'Botanical', family: 'character',
          tagline: 'A pressed-flower album: leaf greens, terracotta, italic names.',
          mood: ['natural', 'gentle', 'refined'], suits: 'The garden, plants, recipes, nature notes',
          about: 'A Victorian botanical album. Pale sage paper, deep leaf-green header, terracotta for the accent, and every heading in an italic serif like a Latin plant name. Gentle and refined.',
          t: { page: '#edf1e4', surface: '#f8faf2', raised: '#f1f5e8', ink: '#22301f', muted: '#5f6e56', line: '#d3dcc2',
               accent: '#a4512b', onAccent: '#ffffff', head: '#2f4a2f', headInk: '#eef3e2', chip: '#f3e1d3', chipInk: '#7f3c1e' },
          f: { head: F.garamond, body: F.sans, weight: 600, style: 'italic' },
          s: { radius: 10, btn: 18, chip: 14, depth: 'soft', headStyle: 'solid' } },

        { key: 'stained-glass', name: 'Stained Glass', family: 'character',
          tagline: 'Jewel colors in dark leading.',
          mood: ['rich', 'colorful', 'reverent'], suits: 'Faith and philosophy shelves, the Thinker, debates',
          about: 'A cathedral window. Every card is outlined in dark leading, the chips are sapphire, ruby and emerald glass, the page is a dim stone. Rich and colorful but held in by the dark lines.',
          t: { page: '#1f1d24', surface: '#2a2731', raised: '#33303b', ink: '#f2eee6', muted: '#b9b2a6', line: '#0d0c10',
               accent: '#e8a33d', onAccent: '#14131a', head: '#14131a', headInk: '#f3d77a', chip: '#173a6b', chipInk: '#cfe2ff' },
          f: { head: F.book, body: F.book, weight: 700, case: 'small-caps', track: '1px' },
          s: { radius: 4, btn: 4, chip: 4, border: 3, depth: 'flat', headStyle: 'band', jewels: true } },

        // ======================= METALLIC =======================
        // Born in Health II's Theme button (Metallic family), added 2026-11-07 at Tony's ask.
        { key: 'metal-gold', name: 'Gold', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Gold',
          tagline: 'Polished gold leaf across the header, ivory paper below.',
          mood: ['rich', 'celebratory', 'formal'], suits: 'Awards, milestones, finance summaries, anything worth framing',
          about: 'The header is a sheet of polished gold that catches the light from the corner. Under it the page is warm ivory and the accent a deep old gold. Use it where the page should feel like an honor. Too much gold on every screen turns gaudy, so keep it for the ones that deserve it.',
          t: { page: '#F7F5EF', surface: '#FAF7EC', raised: '#F6EED8', ink: '#3B2B0A', muted: '#7D5E1A', line: '#E3CF95',
               accent: '#84661E', onAccent: '#FFFFFF', head: '#8D6F25', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #5B420F 0%, #8D6F25 50%, #A08235 70%, #6B4E12 100%)', chip: '#FBF4E1', chipInk: '#6B4E12' },
          f: { head: F.serif, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-silver', name: 'Silver', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Silver',
          tagline: 'A bright silver bar with dark engraved type.',
          mood: ['clean', 'cool', 'quiet'], suits: 'Health records, settings, lists that should stay calm',
          about: 'A light, bright metal. The header shines from gray to nearly white and the type on it is dark, as if engraved. The page is a cool pale gray with slate accents. It is the most restful of the metals and works for everyday records.',
          t: { page: '#F4F5F7', surface: '#FDFEFE', raised: '#FBFCFD', ink: '#3C4044', muted: '#6B7076', line: '#C3CAD2',
               accent: '#4B5563', onAccent: '#FFFFFF', head: '#C9D0D7', headInk: '#383B3F',
               headBg: 'linear-gradient(135deg, #C9D0D7 0%, #F0F3F6 40%, #F8F9FB 55%, #C9D0D7 100%)', chip: '#EEF1F4', chipInk: '#374151' },
          f: { head: F.geom, body: F.sans, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-bronze', name: 'Bronze', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Bronze',
          tagline: 'Cast bronze, like a plaque on an old building.',
          mood: ['solid', 'warm', 'historic'], suits: 'Family history, houses, vehicles, long-lived records',
          about: 'A cast bronze header, dark at the edges and warm brown in the middle, over a soft cream page. It reads like a dedication plaque. Sturdy and warm, it suits records that last for years.',
          t: { page: '#F8F5F1', surface: '#F7F1EB', raised: '#EFE2D5', ink: '#2B1C0C', muted: '#613E1C', line: '#DDBF9E',
               accent: '#8C5A2B', onAccent: '#FFFFFF', head: '#8C5A2B', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #422B13 0%, #8C5A2B 50%, #996636 70%, #4E3216 100%)', chip: '#F6EDE3', chipInk: '#6B421D' },
          f: { head: F.serif, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-copper', name: 'Copper', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Copper',
          tagline: 'New copper, bright orange-brown, on a pale peach page.',
          mood: ['warm', 'lively', 'handmade'], suits: 'The kitchen, recipes, projects, the house',
          about: 'Copper before it weathers: a bright orange-brown header with a shine down the middle, a pale peach page and a copper accent. Livelier than bronze, it feels like a good pan or new roof flashing.',
          t: { page: '#F9F5F2', surface: '#FBF1EC', raised: '#F6E2D7', ink: '#3D1A0D', muted: '#7F3A1E', line: '#EBB79B',
               accent: '#9D4E2A', onAccent: '#FFFFFF', head: '#A8522E', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #5E2814 0%, #A8522E 50%, #B5613B 70%, #6E2F17 100%)', chip: '#FBEDE6', chipInk: '#7C3A1D' },
          f: { head: F.human, body: F.sans, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-rose-gold', name: 'Rose Gold', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Rose gold',
          tagline: 'Soft pink metal with dark rose type.',
          mood: ['soft', 'elegant', 'warm'], suits: 'Personal pages, family, gifts, the calendar',
          about: 'Gold with a blush of copper. The header glows pink and pale and the type on it is a dark rose. The page is barely pink. Gentle without being a pastel, it suits personal pages more than work.',
          t: { page: '#FAF6F5', surface: '#FDF9F8', raised: '#FCF3F1', ink: '#553634', muted: '#90615B', line: '#E7BFB8',
               accent: '#965751', onAccent: '#FFFFFF', head: '#CF9A90', headInk: '#261816',
               headBg: 'linear-gradient(135deg, #CF9A90 0%, #F1CFC6 40%, #F8E7E3 55%, #CF9A90 100%)', chip: '#FBEFEC', chipInk: '#834741' },
          f: { head: F.geom, body: F.sans, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-gunmetal', name: 'Gunmetal', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Gunmetal',
          tagline: 'Dark blue-gray steel over a cool light page.',
          mood: ['serious', 'strong', 'focused'], suits: 'Admin pages, logs, the machine, anything technical',
          about: 'A dark, blued steel header with a dull sheen, over a cool light gray page. Condensed type makes it feel engineered. It is serious without being gloomy, which suits the technical side of Leonardo.',
          t: { page: '#EFF1F4', surface: '#ECEEEF', raised: '#D8DBDF', ink: '#0F1216', muted: '#252B33', line: '#B8C0CA',
               accent: '#3D4651', onAccent: '#FFFFFF', head: '#3A434E', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #181C22 0%, #3A434E 50%, #454E5A 70%, #1C2128 100%)', chip: '#E9ECF0', chipInk: '#262C34' },
          f: { head: F.narrow, body: F.sans, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-platinum', name: 'Platinum', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Platinum',
          tagline: 'Brushed platinum: a soft white metal with a gray edge.',
          mood: ['refined', 'quiet', 'precise'], suits: 'Reports, summaries, dashboards',
          about: 'Whiter and softer than silver. The header is brushed platinum with a gray edge, the type is dark and light in weight, and the page nearly white. Understated, the way expensive things often are.',
          t: { page: '#F7F8F9', surface: '#FDFDFD', raised: '#FBFBFC', ink: '#3D3F43', muted: '#6D7277', line: '#E1E3E6',
               accent: '#696C6F', onAccent: '#FFFFFF', head: '#BCC1C7', headInk: '#303235',
               headBg: 'linear-gradient(135deg, #BCC1C7 0%, #EEF0F2 40%, #F7F8F9 55%, #BCC1C7 100%)', chip: '#F9FAFA', chipInk: '#64696E' },
          f: { head: F.geom, body: F.sans, weight: 600 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-chrome', name: 'Chrome', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Chrome',
          tagline: 'Mirror chrome with a hard white highlight.',
          mood: ['bright', 'modern', 'bold'], suits: 'Cars, gadgets, the Computers and Phones pages',
          about: 'Chrome on a bumper: a hard white highlight cut across a blue-gray shine. The header has more contrast than any other metal. Bold type, cool page. It has a fifties showroom feel.',
          t: { page: '#FFFFFF', surface: '#FFFFFF', raised: '#FFFFFF', ink: '#32363E', muted: '#6A727E', line: '#DBDFE4',
               accent: '#686E74', onAccent: '#FFFFFF', head: '#AEB7C2', headInk: '#24282D',
               headBg: 'linear-gradient(135deg, #AEB7C2 0%, #FFFFFF 40%, #FFFFFF 55%, #AEB7C2 100%)', chip: '#FFFFFF', chipInk: '#5A6370' },
          f: { head: F.geom, body: F.sans, weight: 800 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-titanium', name: 'Titanium', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Titanium',
          tagline: 'Matte titanium gray, faintly brushed.',
          mood: ['tough', 'plain', 'modern'], suits: 'Tools, equipment, maintenance logs',
          about: 'A dull, matte gray metal with fine brushed lines across the page. Nothing shines much. It looks like a good tool case, which is what it suits: equipment and the work done on it.',
          t: { page: '#DDDFE1', surface: '#F6F6F7', raised: '#ECEDEF', ink: '#222427', muted: '#50545A', line: '#C3C5C9',
               accent: '#62666B', onAccent: '#FFFFFF', head: '#70757B', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #35383C 0%, #70757B 50%, #81868C 70%, #3E4247 100%)', chip: '#E5E6E8', chipInk: '#3E4247' },
          f: { head: F.narrow, body: F.sans, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', texture: 'scan', headStyle: 'gradient' } },

        { key: 'metal-pewter', name: 'Pewter', family: 'metallic', twin: 'metal-iron',
          origin: 'Health II, Theme button, Metallic: Pewter',
          tagline: 'Soft old pewter, a tankard gray with no shine.',
          mood: ['homely', 'calm', 'old'], suits: 'Notes, reading, the diary, old records',
          about: 'Pewter is the metal of plates and tankards. The header is a soft gray with only a little shine, the type a book serif, the page a warm light gray. Quieter and older than silver.',
          t: { page: '#E2E4E5', surface: '#F7F8F8', raised: '#EFF0F1', ink: '#292B2D', muted: '#5D6266', line: '#CACDCF',
               accent: '#63676B', onAccent: '#FFFFFF', head: '#6E7276', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #3F4246 0%, #6E7276 50%, #82868A 70%, #4A4E52 100%)', chip: '#E8EAEB', chipInk: '#4A4E52' },
          f: { head: F.book, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-blue-steel', name: 'Blue Steel', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Blue steel',
          tagline: 'Heat-blued steel, a cold navy sheen.',
          mood: ['cool', 'strong', 'steady'], suits: 'Finance, bills, the GL, structured data',
          about: 'Steel that has been heated until it turns blue. The header is a deep navy metal with a cool sheen, the page a pale steel blue with fine brushed lines. Steady and businesslike.',
          t: { page: '#D3DDE8', surface: '#F3F6F9', raised: '#E7ECF2', ink: '#141D27', muted: '#31445B', line: '#AFBCC9',
               accent: '#4E6A88', onAccent: '#FFFFFF', head: '#4E6A88', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #1F2C3C 0%, #4E6A88 50%, #627D99 70%, #243447 100%)', chip: '#DDE5ED', chipInk: '#243447' },
          f: { head: F.narrow, body: F.sans, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', texture: 'scan', headStyle: 'gradient' } },

        { key: 'metal-iron', name: 'Iron', family: 'metallic', twin: 'metal-pewter',
          origin: 'Health II, Theme button, Metallic: Iron',
          tagline: 'Black cast iron after dark: a heavy dark page.',
          mood: ['heavy', 'dark', 'evening'], suits: 'Night use, logs, the machine room',
          about: 'The one dark metal. The page is black cast iron, the writing a pale gray and the header a heavier iron with a dull gleam. Capital, spaced headings like letters cast in a stove door. Pewter is its light partner.',
          t: { page: '#141414', surface: '#1B1B1C', raised: '#29292A', ink: '#CBCBCC', muted: '#848486', line: '#333335',
               accent: '#86868A', onAccent: '#121213', head: '#1E1E1F', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #151516 0%, #1E1E1F 45%, #48484A 75%, #1E1E1F 100%)', chip: '#2D2D2E', chipInk: '#969699' },
          f: { head: F.narrow, body: F.sans, weight: 700, track: '1px', case: 'uppercase' },
          s: { radius: 6, btn: 4, chip: 10, depth: 'soft', headStyle: 'gradient' } },

        { key: 'metal-brass', name: 'Brass', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Brass',
          tagline: 'Brass fittings and an old ship\'s instrument.',
          mood: ['nautical', 'warm', 'crafted'], suits: 'Travel, maps, collections, instruments',
          about: 'Yellower and plainer than gold. The header is a polished brass plate, the headings in a deco face like the lettering on an old compass. Warm cream page. It suits collections and things with dials.',
          t: { page: '#EDE3BE', surface: '#FAF8EE', raised: '#F5F0DB', ink: '#34290A', muted: '#715A1A', line: '#D2C5A1',
               accent: '#7D6625', onAccent: '#FFFFFF', head: '#897028', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #503F0F 0%, #897028 50%, #9D843A 70%, #5E4A12 100%)', chip: '#F1E9CC', chipInk: '#5E4A12' },
          f: { head: F.deco, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-champagne', name: 'Champagne', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Champagne',
          tagline: 'Pale champagne gold, soft and festive.',
          mood: ['soft', 'festive', 'light'], suits: 'Events, invitations, anniversaries, the calendar',
          about: 'The palest of the golds, the color of the drink. The header is a soft beige gold with dark type, the page a warm cream. Festive without shouting, it suits events and celebrations.',
          t: { page: '#FAF4E8', surface: '#FEFCF9', raised: '#FCF9F2', ink: '#483D2B', muted: '#827151', line: '#E9E0CD',
               accent: '#736850', onAccent: '#FFFFFF', head: '#CDB98F', headInk: '#342D1F',
               headBg: 'linear-gradient(135deg, #CDB98F 0%, #F3E7CC 40%, #F9F3E6 55%, #CDB98F 100%)', chip: '#FBF7ED', chipInk: '#776546' },
          f: { head: F.serif, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-antique-gold', name: 'Antique Gold', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Antique gold',
          tagline: 'Gold gone dull with age, on grained paper.',
          mood: ['old', 'scholarly', 'rich'], suits: 'The Library, books, writing, history',
          about: 'Gold that has been handled for a century and lost its shine. The header is a dim olive gold, the page carries a faint grain, the type is a book serif. Closer to the Sepia family than any other metal.',
          t: { page: '#DDD2B3', surface: '#F6F3EB', raised: '#ECE6D5', ink: '#29200A', muted: '#5A481A', line: '#C5BCA0',
               accent: '#79662A', onAccent: '#FFFFFF', head: '#7E6A2C', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #3F310F 0%, #7E6A2C 50%, #8B7636 70%, #4A3A12 100%)', chip: '#E4DCC4', chipInk: '#4A3A12' },
          f: { head: F.book, body: F.serif, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', texture: 'grain', headStyle: 'gradient' } },

        { key: 'metal-rose-copper', name: 'Rose Copper', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Rose copper',
          tagline: 'Copper with a rosy blush.',
          mood: ['warm', 'gentle', 'personal'], suits: 'Health, family, personal notes',
          about: 'Between copper and rose gold: a dusky red-brown header with a pink shine, over a pale blush page. Warmer than rose gold and softer than copper.',
          t: { page: '#F2D7D1', surface: '#FCF4F3', raised: '#F8E9E5', ink: '#3D201C', muted: '#7F453C', line: '#D7B7B1',
               accent: '#99564B', onAccent: '#FFFFFF', head: '#A65E52', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #5E312B 0%, #A65E52 50%, #B57064 70%, #6E3A33 100%)', chip: '#F5E0DB', chipInk: '#6E3A33' },
          f: { head: F.human, body: F.sans, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-green-gold', name: 'Green Gold', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Green gold',
          tagline: 'Olive green gold, like an old coin.',
          mood: ['earthy', 'calm', 'unusual'], suits: 'The garden, food, the outdoors',
          about: 'Gold alloyed with silver turns greenish. The header is an olive metal with a pale gold gleam, the page a light sage cream. Earthy and a little unusual. It suits the garden and things that grow.',
          t: { page: '#E4E7C3', surface: '#F8F9EF', raised: '#F0F2DE', ink: '#23290E', muted: '#515C22', line: '#C3C9A5',
               accent: '#626B2B', onAccent: '#FFFFFF', head: '#6B7630', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #363F16 0%, #6B7630 50%, #818B43 70%, #3F4A1A 100%)', chip: '#EAECD0', chipInk: '#3F4A1A' },
          f: { head: F.serif, body: F.sans, weight: 700 },
          s: { radius: 6, btn: 4, chip: 10, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-anodized-blue', name: 'Anodized Blue', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Anodized blue',
          tagline: 'Bright colored aluminum, the blue of a good flashlight.',
          mood: ['bright', 'sporty', 'modern'], suits: 'Phones, computers, gadgets, fitness',
          about: 'Anodized aluminum takes a vivid color and keeps a metal sheen. A saturated blue header with a bright highlight, rounded corners and a pale blue page. Modern and a bit sporty.',
          t: { page: '#CCDDF6', surface: '#F1F6FD', raised: '#E3ECFA', ink: '#081733', muted: '#183973', line: '#A1B6D9',
               accent: '#2E5DAA', onAccent: '#FFFFFF', head: '#2E5DAA', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #0C244E 0%, #2E5DAA 50%, #4673BB 70%, #0E2A5C 100%)', chip: '#D7E4F8', chipInk: '#0E2A5C' },
          f: { head: F.geom, body: F.sans, weight: 700 },
          s: { radius: 10, btn: 8, chip: 14, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-anodized-violet', name: 'Anodized Violet', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Anodized violet',
          tagline: 'Violet anodized metal with a lilac gleam.',
          mood: ['playful', 'vivid', 'modern'], suits: 'Games, hobbies, music, the kids\' pages',
          about: 'The same colored aluminum in violet. A deep purple header with a lilac shine, rounded shapes and a pale lavender page. Playful, but the metal keeps it from turning childish.',
          t: { page: '#E0D5F4', surface: '#F7F4FC', raised: '#EEE8F9', ink: '#190C2C', muted: '#3E2368', line: '#B9AAD4',
               accent: '#6342A0', onAccent: '#FFFFFF', head: '#6342A0', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #271344 0%, #6342A0 50%, #795AB2 70%, #2E1650 100%)', chip: '#E7DEF6', chipInk: '#2E1650' },
          f: { head: F.geom, body: F.sans, weight: 700 },
          s: { radius: 10, btn: 8, chip: 14, depth: 'raised', headStyle: 'gradient' } },

        { key: 'metal-anodized-red', name: 'Anodized Red', family: 'metallic',
          origin: 'Health II, Theme button, Metallic: Anodized red',
          tagline: 'Candy red anodized metal.',
          mood: ['bold', 'urgent', 'energetic'], suits: 'Alerts, deadlines, money pages, sports',
          about: 'A deep red header with a rosy metal gleam, over a pale pink page. It carries energy and some urgency, so keep it for pages where that helps: deadlines, alerts, the things that must not slip.',
          t: { page: '#F1C7CA', surface: '#FBF0F1', raised: '#F7E0E2', ink: '#2A080B', muted: '#64161C', line: '#D29DA2',
               accent: '#9A2530', onAccent: '#FFFFFF', head: '#9A2530', headInk: '#FFFFFF',
               headBg: 'linear-gradient(135deg, #410D11 0%, #9A2530 50%, #AC3C47 70%, #4D0F14 100%)', chip: '#F4D3D6', chipInk: '#4D0F14' },
          f: { head: F.geom, body: F.sans, weight: 700 },
          s: { radius: 10, btn: 8, chip: 14, depth: 'raised', headStyle: 'gradient' } }
    ];

    // ---- color arithmetic ---------------------------------------------------------------------

    var HEX = /^#[0-9A-Fa-f]{6}$/;
    function rgbOf(hex) {
        return [parseInt(hex.substr(1, 2), 16), parseInt(hex.substr(3, 2), 16), parseInt(hex.substr(5, 2), 16)];
    }
    function hexOf(rgb) {
        return '#' + rgb.map(function (v) {
            var h = Math.max(0, Math.min(255, Math.round(v))).toString(16);
            return h.length < 2 ? '0' + h : h;
        }).join('');
    }
    /** a moved amount (0..1) of the way to b. */
    function mix(a, b, amount) {
        if (!HEX.test(a) || !HEX.test(b)) return a;
        var x = rgbOf(a), y = rgbOf(b);
        return hexOf(x.map(function (v, i) { return v + (y[i] - v) * amount; }));
    }
    function rgba(hex, alpha) {
        if (!HEX.test(hex)) return 'rgba(0,0,0,' + alpha + ')';
        var c = rgbOf(hex);
        return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + alpha + ')';
    }
    function luminance(hex) {
        var c = rgbOf(hex).map(function (v) {
            v = v / 255;
            return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }
    /** WCAG contrast ratio, 1 to 21. */
    function contrast(a, b) {
        if (!HEX.test(a) || !HEX.test(b)) return 0;
        var x = luminance(a), y = luminance(b);
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    }
    function isDark(hex) { return HEX.test(hex) && luminance(hex) < 0.2; }

    // ---- the catalog --------------------------------------------------------------------------

    var BY_KEY = {};
    CONCEPTS.forEach(function (c, i) { c.order = i; BY_KEY[c.key] = c; });

    function list() { return CONCEPTS.slice(); }
    function get(key) { return BY_KEY[key] || null; }
    function conceptOf(x) { return (x && typeof x === 'object') ? x : get(x); }
    function familyOf(key) { return FAMILIES.filter(function (f) { return f.key === key; })[0] || null; }

    /** Every token, with the defaults worked out from the colors given. */
    function tokens(x) {
        var c = conceptOf(x);
        if (!c) return null;
        var t = c.t || {}, f = c.f || {}, s = c.s || {};
        var dark = isDark(t.page || '#ffffff');
        var out = {
            page:     t.page,
            surface:  t.surface || t.page,
            raised:   t.raised || mix(t.surface || t.page, t.page, 0.5),
            ink:      t.ink,
            muted:    t.muted || mix(t.ink, t.surface || t.page, 0.45),
            line:     t.line || mix(t.ink, t.surface || t.page, 0.82),
            accent:   t.accent,
            onAccent: t.onAccent || (isDark(t.accent) ? '#ffffff' : '#111111'),
            head:     t.head || t.accent,
            headInk:  t.headInk || (isDark(t.head || t.accent) ? '#ffffff' : '#111111'),
            chip:     t.chip || mix(t.accent, t.surface || t.page, 0.85),
            chipInk:  t.chipInk || t.accent,
            ok:       t.ok || (dark ? '#6cc08f' : '#2f7a4f'),
            warn:     t.warn || (dark ? '#e3a552' : '#b5651d'),
            bad:      t.bad || (dark ? '#f08080' : '#b42323'),
            fontHead: f.head || F.sans,
            fontBody: f.body || F.sans,
            fontMono: F.mono,
            fontLabel: f.label || f.head || F.sans,
            headWeight: f.weight || 700,
            headCase:   f.case === 'small-caps' ? 'none' : (f.case || 'none'),
            headVariant: f.case === 'small-caps' ? 'small-caps' : 'normal',
            headTrack:  f.track || 'normal',
            headStyle:  f.style || 'normal',
            labelCase:  f.labelCase || 'none',
            size:       f.size || 14,
            numbers:    f.numbers || 'body',
            radius:   s.radius == null ? 6 : s.radius,
            btn:      s.btn == null ? 4 : s.btn,
            chipRad:  s.chip == null ? 10 : s.chip,
            border:   s.border == null ? 1 : s.border,
            rule:     s.rule || 'solid',
            depth:    s.depth || 'flat',
            texture:  s.texture || 'none',
            density:  s.density || 'normal',
            header:   s.headStyle || 'solid',
            dark:     dark
        };
        out.headBg = t.headBg || out.head;
        out.shadow = shadowOf(out);
        out.textureImage = textureOf(out);
        return out;
    }

    function shadowOf(k) {
        switch (k.depth) {
            case 'soft':    return k.dark ? '0 2px 8px rgba(0,0,0,.45)' : '0 1px 3px rgba(0,0,0,.06), 0 4px 14px rgba(0,0,0,.07)';
            case 'raised':  return k.dark ? '0 10px 26px rgba(0,0,0,.6)' : '0 8px 24px rgba(0,0,0,.18)';
            case 'stamped': return '4px 4px 0 ' + k.ink;
            case 'inset':   return 'inset 0 1px 3px ' + rgba(k.ink, 0.18);
            case 'glow':    return '0 0 0 1px ' + rgba(k.accent, 0.35) + ', 0 0 18px ' + rgba(k.accent, 0.22);
            default:        return 'none';
        }
    }

    /** The page texture as a background-image (and its size), drawn from the concept's colors. */
    function textureOf(k) {
        var ink = k.ink, line = k.line;
        switch (k.texture) {
            case 'grain':    return { image: 'radial-gradient(' + rgba(ink, k.dark ? 0.08 : 0.05) + ' 1px, transparent 1.2px)', size: '4px 4px' };
            case 'halftone': return { image: 'radial-gradient(' + rgba(k.accent, 0.22) + ' 1.6px, transparent 1.9px)', size: '9px 9px' };
            case 'grid':     return { image: 'linear-gradient(' + rgba(line, 0.9) + ' 1px, transparent 1px), linear-gradient(90deg, ' + rgba(line, 0.9) + ' 1px, transparent 1px)', size: '16px 16px' };
            case 'contour':  return { image: 'repeating-radial-gradient(circle at 30% 40%, transparent 0 18px, ' + rgba(line, 0.55) + ' 18px 19px)', size: 'auto' };
            case 'ledger':   return { image: 'repeating-linear-gradient(0deg, transparent 0 23px, ' + rgba(line, 0.8) + ' 23px 24px)', size: 'auto' };
            case 'card':     return { image: 'linear-gradient(90deg, transparent 26px, ' + rgba('#c0392b', 0.45) + ' 26px 27px, transparent 27px), repeating-linear-gradient(0deg, transparent 0 21px, ' + rgba(line, 0.85) + ' 21px 22px)', size: 'auto' };
            case 'linen':    return { image: 'repeating-linear-gradient(45deg, ' + rgba(ink, 0.025) + ' 0 2px, transparent 2px 4px), repeating-linear-gradient(-45deg, ' + rgba(ink, 0.025) + ' 0 2px, transparent 2px 4px)', size: 'auto' };
            case 'scan':     return { image: 'repeating-linear-gradient(0deg, ' + rgba(k.ink, 0.05) + ' 0 1px, transparent 1px 3px)', size: 'auto' };
            case 'rays':     return { image: 'repeating-conic-gradient(from 0deg at 50% -10%, ' + rgba(k.head, 0.10) + ' 0 6deg, transparent 6deg 14deg)', size: 'auto' };
            case 'vignette': return { image: 'radial-gradient(ellipse at center, transparent 55%, ' + rgba(k.dark ? '#000000' : '#5a3f28', k.dark ? 0.35 : 0.14) + ' 100%)', size: 'auto' };
            case 'deco':     return { image: 'repeating-linear-gradient(90deg, transparent 0 22px, ' + rgba(k.accent, 0.08) + ' 22px 23px)', size: 'auto' };
            default:         return { image: 'none', size: 'auto' };
        }
    }

    /** The CSS custom properties for a concept. */
    function vars(x) {
        var k = tokens(x);
        if (!k) return {};
        return {
            '--tc-page': k.page, '--tc-surface': k.surface, '--tc-raised': k.raised,
            '--tc-ink': k.ink, '--tc-muted': k.muted, '--tc-line': k.line,
            '--tc-accent': k.accent, '--tc-on-accent': k.onAccent,
            '--tc-head': k.head, '--tc-head-bg': k.headBg, '--tc-head-ink': k.headInk,
            '--tc-chip': k.chip, '--tc-chip-ink': k.chipInk,
            '--tc-ok': k.ok, '--tc-warn': k.warn, '--tc-bad': k.bad,
            '--tc-font-head': k.fontHead, '--tc-font-body': k.fontBody, '--tc-font-mono': k.fontMono, '--tc-font-label': k.fontLabel,
            '--tc-head-weight': String(k.headWeight), '--tc-head-case': k.headCase,
            '--tc-head-variant': k.headVariant, '--tc-head-track': k.headTrack, '--tc-head-style': k.headStyle,
            '--tc-label-case': k.labelCase, '--tc-size': k.size + 'px',
            '--tc-radius': k.radius + 'px', '--tc-btn-radius': k.btn + 'px', '--tc-chip-radius': k.chipRad + 'px',
            '--tc-border': k.border + 'px', '--tc-rule': k.rule, '--tc-shadow': k.shadow,
            '--tc-texture': k.textureImage.image, '--tc-texture-size': k.textureImage.size
        };
    }

    function styleText(x) {
        var v = vars(x), out = [];
        Object.keys(v).forEach(function (name) { out.push(name + ': ' + v[name]); });
        return out.join('; ');
    }

    /** The modifier classes that switch on a concept's shape (header, depth, texture, density). */
    function classes(x) {
        var c = conceptOf(x), k = tokens(c);
        if (!k) return '';
        var s = c.s || {};
        var list = ['hs-' + k.header, 'dp-' + k.depth, 'tx-' + k.texture, 'dn-' + k.density];
        if (k.numbers === 'mono') list.push('num-mono');
        if (s.stripes) list.push('fx-stripes');
        if (s.edges) list.push('fx-edges');
        if (s.tags) list.push('fx-tags');
        if (s.jewels) list.push('fx-jewels');
        if (k.dark) list.push('is-dark');
        return list.join(' ');
    }

    /** A ready-to-paste block for a vertical that wants to wear the concept. */
    function cssBlock(x, selector) {
        var c = conceptOf(x), v = vars(c);
        if (!c) return '';
        var lines = ['/* Theme Concept: ' + c.name + ' (' + c.key + ') -- from Leonardo Theme Concepts */',
                     (selector || ':root') + ' {'];
        Object.keys(v).forEach(function (name) { lines.push('    ' + name + ': ' + v[name] + ';'); });
        lines.push('}');
        lines.push('/* Shape: header ' + tokens(c).header + ', depth ' + tokens(c).depth + ', texture ' + tokens(c).texture
                 + ', density ' + tokens(c).density + '. Classes: ' + classes(c) + ' */');
        return lines.join('\n');
    }

    function apply(el, x) {
        if (!el) return;
        var v = vars(x);
        Object.keys(v).forEach(function (name) { el.style.setProperty(name, v[name]); });
        el.setAttribute('data-tc-concept', conceptOf(x) ? conceptOf(x).key : '');
    }

    /**
     * Story 6946 (Echo): more concepts from another file (theme-concepts-more.js), added after this
     * catalog in the same shape. A family that is not in FAMILIES yet is added after the others.
     * A key that is already here is skipped, so Leonardo's own concepts always win.
     */
    function add(families, concepts) {
        (families || []).forEach(function (f) { if (!familyOf(f.key)) FAMILIES.push(f); });
        (concepts || []).forEach(function (c) {
            if (!c || !c.key || BY_KEY[c.key]) return;
            c.order = CONCEPTS.length;
            CONCEPTS.push(c);
            BY_KEY[c.key] = c;
        });
    }

    window.ThemeConcepts = {
        add: add,   // Story 6946 (Echo)
        FAMILIES: FAMILIES, FONTS: F,
        list: list, get: get, family: familyOf,
        tokens: tokens, vars: vars, styleText: styleText, classes: classes,
        cssBlock: cssBlock, apply: apply,
        contrast: contrast, mix: mix, isDark: isDark
    };
})();
