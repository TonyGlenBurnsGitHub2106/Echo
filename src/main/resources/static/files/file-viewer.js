/* The file viewer: the sepia View of one file, ONE module for every place Echo shows files.
 *
 * Leonardo Story 7116 (Echo, Story 5653). Tony (2026-12-17): "Daily Work Stories has a View link in files. If I click it,
 * those files open in a sepia modal. I want that same modal, reused, anywhere Echo has files from this point forward,
 * starting with files on the meetings tab ... reuse the code from the last, not a copy, but make the code reusable."
 * It was born inside daily-work-files.js (the Files tab, Story 6949, itself from Solutions); it lives here now, and the
 * Files tab calls it like everyone else.
 *
 *   FileViewer.open(file, opts)      View one file (resolves true once drawn). file = a file row as the files APIs answer it:
 *                                    {id, title, originalFileName, sizeBytes, createdDate, categoryName, contentType}.
 *                                    opts.fileApi = the file door ending in '/' (e.g. '/api/daily-work/meetings/files/');
 *                                    opts.reload(id) -> Promise of the fresh row, after a new version (optional);
 *                                    opts.newVersion / opts.folder = false hide those buttons.
 *   FileViewer.close() / print() / isOpen() / currentId()
 *   FileViewer.download(file, fileApi)  FileViewer.reader(file, fileApi)  FileViewer.folder(id, fileApi)
 *   FileViewer.draw(body, kind, blob, file, current, keepUrl, keepPdf, testid)   draw bytes safely (the Files tab's preview)
 *   FileViewer.renderPdf(doc, body, current, testid)   FileViewer.kindOf / ext / canPrint / readerOk / size
 *
 * Its window is built on first use when the page has none, so a page needs only this script and file-viewer.css (and
 * solutions-common.js, marked, auth). Nothing in a file runs: pictures as images, PDFs as pictures of pages (pdf.js),
 * web pages in a frame with no scripts and no same-origin, text as text.
 */
(function () {
    'use strict';
    if (window.FileViewer) return;

    var TEXT_CAP = 2 * 1024 * 1024;
    var HTML_EXT  = { html: 1, htm: 1, xhtml: 1 };
    var MD_EXT    = { md: 1, markdown: 1 };
    var TEXT_EXT  = { txt: 1, log: 1, json: 1, xml: 1, csv: 1, tsv: 1, sql: 1, yml: 1, yaml: 1, properties: 1, ini: 1, cfg: 1,
                      conf: 1, java: 1, js: 1, ts: 1, css: 1, ps1: 1, bat: 1, cmd: 1, sh: 1, py: 1, cs: 1, groovy: 1, gradle: 1,
                      kt: 1, edi: 1, x12: 1, '835': 1, '837': 1 };
    var IMAGE_EXT = { png: 1, jpg: 1, jpeg: 1, gif: 1, webp: 1, bmp: 1, svg: 1 };
    // Leonardo Story 7119 (Tony: "How come the .docx does not have a view link on it?"): a Word file is read from its
    // text, which the file door pulls out (GET .../files/{id}/plain, WordDocText.java) -- Leonardo's way (its Story 6820).
    var WORD_EXT  = { docx: 1 };
    // Story 5653 / 5695 (Echo): the Reader is offered only where its own renderer cannot be steered by the file's content:
    // PDFs, pictures and plain text. Markdown and web pages are read with View, drawn the safe way.
    var READER_EXT = { pdf: 1, png: 1, jpg: 1, jpeg: 1, gif: 1, webp: 1, bmp: 1, txt: 1, log: 1, csv: 1 };

    var V = { file: null, opts: null, seq: 0, url: null, pdf: null, versionFor: 0, wired: false };
    var _pdfReady = null;

    function $(id) { return document.getElementById(id); }
    function SL() { return window.SolutionsCommon; }
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function toast(t) { if (SL() && SL().toast) SL().toast(t); else if (window.Picasso) window.Picasso.message(t); }
    function failText(r, f) { return SL() && SL().failText ? SL().failText(r, f) : window.LWAuth.errorText(r, f); }
    function dateTime(v) { return SL() && SL().dateTime ? SL().dateTime(v) : String(v || ''); }

    function size(bytes) {
        if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
        if (bytes >= 1024) return Math.round(bytes / 1024) + ' KB';
        return (bytes || 0) + ' bytes';
    }
    function ext(f) {
        var m = /\.([A-Za-z0-9]+)$/.exec(f.originalFileName || '');
        return m ? m[1].toLowerCase() : String(f.ext || '').toLowerCase();
    }
    function kindOf(f) {
        var e = ext(f);
        if (e === 'pdf') return 'pdf';
        if (HTML_EXT[e]) return 'html';
        if (MD_EXT[e]) return 'md';
        if (TEXT_EXT[e]) return 'text';
        if (IMAGE_EXT[e]) return 'image';
        if (WORD_EXT[e]) return 'word';   // Story 7119
        var t = String(f.contentType || '').toLowerCase();
        if (t.indexOf('application/pdf') === 0) return 'pdf';
        if (t.indexOf('text/html') === 0) return 'html';
        if (t.indexOf('text/') === 0) return 'text';
        if (t.indexOf('image/') === 0) return 'image';
        return '';
    }
    function canPrint(f) { var k = kindOf(f); return k === 'pdf' || k === 'image' || k === 'text' || k === 'md' || k === 'word'; }
    function readerOk(f) { return !!READER_EXT[ext(f)] || kindOf(f) === 'word'; }   // Story 7119: the Reader reads its text

    function noPreviewHtml(msg) {
        return '<div class="ef-pv-none" data-testid="entity-file-preview-none"><div>' + esc(msg) + '</div></div>';
    }

    /** pdf.js -- the Reader's own copy -- loaded the first time a PDF is drawn. It draws pictures of the pages. */
    function pdfAssets() {
        if (_pdfReady) return _pdfReady;
        _pdfReady = new Promise(function (resolve) {
            function ready() {
                if (!window.pdfjsLib) { resolve(false); return; }
                window.pdfjsLib.GlobalWorkerOptions.workerSrc = '/reader/pdf.worker.min.js?v=1';
                window.pdfjsLib.GlobalWorkerOptions.isEvalSupported = false;
                resolve(true);
            }
            if (window.pdfjsLib) { ready(); return; }
            var sc = document.createElement('script');
            sc.src = '/reader/pdf.min.js?v=1';
            sc.onload = ready;
            sc.onerror = function () { _pdfReady = null; resolve(false); };
            document.head.appendChild(sc);
        });
        return _pdfReady;
    }

    /** Draw the bytes of a file into an element, by kind, so that nothing in it can run. keepUrl / keepPdf hand back what
     *  the caller must let go of later; testid prefixes the drawn element's test id. */
    function draw(body, kind, blob, f, current, keepUrl, keepPdf, testid) {
        if (kind === 'image') {
            var url = URL.createObjectURL(blob);
            keepUrl(url);
            body.innerHTML = '';
            var wrap = document.createElement('div');
            wrap.className = 'ef-pv-img';
            var img = document.createElement('img');
            img.alt = f.title || '';
            img.src = url;
            img.setAttribute('data-testid', testid + '-image');
            wrap.appendChild(img);
            body.appendChild(wrap);
            return Promise.resolve();
        }
        if (kind === 'pdf') {
            return Promise.all([pdfAssets(), blob.arrayBuffer()]).then(function (res) {
                if (!current()) return;
                if (!res[0]) { body.innerHTML = noPreviewHtml('The PDF viewer could not load. Download the file to read it.'); return; }
                return window.pdfjsLib.getDocument({ data: res[1], isEvalSupported: false }).promise.then(function (doc) {
                    if (!current()) { try { doc.destroy(); } catch (e) {} return; }
                    keepPdf(doc);
                    return renderPdf(doc, body, current, testid);
                });
            }).catch(function () {
                if (current()) body.innerHTML = noPreviewHtml('Could not show this PDF. Download it to read it.');
            });
        }
        return blob.text().then(function (text) {
            if (!current()) return;
            if (kind === 'word') { drawWord(body, text, testid); return; }   // Story 7119
            var cut = text.length > TEXT_CAP;
            if (cut) text = text.slice(0, TEXT_CAP);
            body.innerHTML = '';
            if (kind === 'html') {
                var frame = document.createElement('iframe');
                frame.className = 'ef-pv-frame';
                frame.setAttribute('sandbox', '');
                frame.setAttribute('referrerpolicy', 'no-referrer');
                frame.setAttribute('title', f.title || 'File');
                frame.setAttribute('data-testid', testid + '-frame');
                frame.srcdoc = text;
                body.appendChild(frame);
            } else if (kind === 'md') {
                var md = document.createElement('div');
                md.className = 'sl-md sl-fileview-md';
                md.setAttribute('data-testid', testid + '-text');
                if (SL() && SL().renderMarkdown) SL().renderMarkdown(md, text); else md.textContent = text;
                body.appendChild(md);
            } else {
                var pre = document.createElement('pre');
                pre.className = 'ef-pv-text sl-fileview-pre';
                pre.setAttribute('data-testid', testid + '-text');
                pre.textContent = text;
                body.appendChild(pre);
            }
            if (cut) {
                var note = document.createElement('div');
                note.className = 'ef-pv-none';
                note.textContent = 'Only the first part is shown. Download the file to read all of it.';
                body.appendChild(note);
            }
        });
    }

    /** Story 7119: a Word file's text, paragraph by paragraph (a list paragraph as a bullet), as text -- nothing in it runs. */
    function drawWord(body, text, testid) {
        body.innerHTML = '';
        var wrap = document.createElement('div');
        wrap.className = 'sl-fileview-md fv-word';
        wrap.setAttribute('data-testid', testid + '-word');
        var list = null;
        String(text || '').split(/\n{2,}/).forEach(function (para) {
            if (!para.trim()) return;
            if (/^- /.test(para)) {
                if (!list) { list = document.createElement('ul'); wrap.appendChild(list); }
                var li = document.createElement('li');
                li.textContent = para.slice(2);
                list.appendChild(li);
                return;
            }
            list = null;
            var p = document.createElement('p');
            p.textContent = para;
            wrap.appendChild(p);
        });
        if (!wrap.children.length) { body.innerHTML = noPreviewHtml('This Word file has no text to show. Download it to open it.'); return; }
        body.appendChild(wrap);
    }

    /** Every page of a PDF drawn to the element's width, one under the next. */
    function renderPdf(doc, body, current, testid) {
        var top = body.scrollTop;
        var wrap = document.createElement('div');
        wrap.className = 'ef-pv-pages';
        wrap.setAttribute('data-testid', testid + '-pdf');
        body.innerHTML = '';
        body.appendChild(wrap);
        var width = Math.max(200, body.clientWidth - 24);
        var dpr = window.devicePixelRatio || 1;
        var chain = Promise.resolve();
        for (var i = 1; i <= doc.numPages; i++) {
            (function (n) {
                chain = chain.then(function () {
                    if (!current()) return null;
                    return doc.getPage(n).then(function (page) {
                        if (!current()) return null;
                        var vp = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
                        var canvas = document.createElement('canvas');
                        canvas.width = Math.floor(vp.width * dpr);
                        canvas.height = Math.floor(vp.height * dpr);
                        canvas.style.width = Math.floor(vp.width) + 'px';
                        canvas.setAttribute('aria-label', 'Page ' + n);
                        var ctx = canvas.getContext('2d');
                        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                        wrap.appendChild(canvas);
                        if (n === 1 && top) body.scrollTop = top;
                        return page.render({ canvasContext: ctx, viewport: vp }).promise;
                    });
                });
            })(i);
        }
        return chain.catch(function () {
            if (current() && !wrap.children.length) body.innerHTML = noPreviewHtml('Could not show this PDF.');
        });
    }

    // ---- the bytes ---------------------------------------------------------------------------------------------------

    /** The bytes to draw. f (optional) is the file row: a Word file is drawn from its text (Story 7119). */
    async function fetchBlob(fileApi, id, f) {
        var r = await window.LWAuth.apiGetForBlob(fileApi + id + (f && kindOf(f) === 'word' ? '/plain' : '/content'));
        return (r && r.ok && r.blob) ? r.blob : null;
    }

    async function download(f, fileApi) {
        var blob = await fetchBlob(fileApi, f.id);
        if (!blob) { toast('That file could not be downloaded.'); return; }
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = f.originalFileName || 'file';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }

    /** The Reader, for PDFs, pictures and plain text (READER_EXT). It fetches the file with the session. */
    function reader(f, fileApi) {
        var word = kindOf(f) === 'word';   // Story 7119: the Reader reads a Word file's text, as Leonardo's does
        var url = '/reader/reader.html?src=' + encodeURIComponent(fileApi + f.id + (word ? '/plain' : '/content'))
                + '&type=' + encodeURIComponent(word ? 'txt' : ext(f)) + '&title=' + encodeURIComponent(f.title || f.originalFileName || 'File');
        window.open(url, '_blank');
    }

    async function folder(id, fileApi) {
        var r = await window.LWAuth.apiPost(fileApi + id + '/open-folder', {}, 'POST');
        if (!r || !r.ok) { toast(failText(r, 'The folder could not be opened.')); return; }
        toast('Opened in Explorer on the computer: ' + r.data.folder);
    }

    // ---- the window --------------------------------------------------------------------------------------------------

    /** The page's own View window when it has one (the Files tab's pages), else one built here, the same. */
    function ensureMarkup() {
        if (!$('fileViewOverlay')) {
            var d = document.createElement('div');
            d.innerHTML =
                '<div class="sl-overlay" id="fileViewOverlay" data-testid="file-view-overlay">' +
                  '<div class="sl-modal sl-fileview" role="dialog" aria-labelledby="fvTitle">' +
                    '<h2 id="fvTitle" data-testid="file-view-title"></h2>' +
                    '<div class="sl-muted" id="fvMeta" data-testid="file-view-meta" style="margin:-8px 0 10px"></div>' +
                    '<div class="sl-fileview-body" id="fvBody" data-testid="file-view-body"></div>' +
                    '<div class="sl-fileview-links" id="fvLinks" data-testid="file-view-links"></div>' +
                    '<div id="fvVersions" data-testid="file-view-versions-host"></div>' +
                    '<div class="foot"><span class="left">' +
                      '<button type="button" class="sl-btn" id="fvDownload" data-testid="file-view-download">Download</button>' +
                      '<button type="button" class="sl-btn" id="fvFolder" data-testid="file-view-open-folder">Open folder</button>' +
                      '<button type="button" class="sl-btn" id="fvNewVersion" title="Upload a new version of this file. The old one is kept." data-testid="file-view-new-version">New version</button>' +
                      '<button type="button" class="sl-btn" id="fvReader" hidden data-testid="file-view-reader">Reader</button>' +
                      '<button type="button" class="sl-btn" id="fvPrint" hidden data-testid="file-view-print">Print</button>' +
                    '</span><button type="button" class="sl-btn primary" id="fvClose" data-testid="file-view-close">Close</button></div>' +
                  '</div>' +
                '</div>';
            document.body.appendChild(d.firstChild);
        }
        if (!$('newVersionOverlay')) {
            var n = document.createElement('div');
            n.innerHTML =
                '<div class="sl-overlay" id="newVersionOverlay" data-testid="new-version-overlay">' +
                  '<div class="sl-modal" style="width:min(520px,100%)">' +
                    '<h2>New version</h2>' +
                    '<div class="sl-muted" style="margin:-8px 0 8px">The file keeps its title and filing. The version it has now stays, under Earlier versions.</div>' +
                    '<div class="warn" id="nvWarn" data-testid="new-version-warn"></div>' +
                    '<div class="fld"><label for="nvFile">The new file</label><input type="file" id="nvFile" data-testid="new-version-file"></div>' +
                    '<div class="fld"><label for="nvNote">What changed</label><input type="text" id="nvNote" maxlength="500" data-testid="new-version-note" placeholder="QA numbers added"></div>' +
                    '<div class="foot"><button type="button" class="sl-btn" id="nvCancel" data-testid="new-version-cancel">Cancel</button>' +
                    '<button type="button" class="sl-btn primary" id="nvSave" data-testid="new-version-save">Upload</button></div>' +
                  '</div>' +
                '</div>';
            document.body.appendChild(n.firstChild);
        }
        // the module's own look, so a page without solutions.css shows the same sepia window
        $('fileViewOverlay').classList.add('fv-root');
        $('newVersionOverlay').classList.add('fv-root');
        if (!V.wired) wire();
    }

    function show(id) { $(id).classList.add('open'); }
    function hide(id) { $(id).classList.remove('open'); }
    function warn(text) { var w = $('nvWarn'); if (w) w.textContent = text || ''; }

    function release() {
        V.seq++;
        if (V.url) { URL.revokeObjectURL(V.url); V.url = null; }
        if (V.pdf) { try { V.pdf.destroy(); } catch (e) {} V.pdf = null; }
    }

    /** View one file; resolves true once it is drawn (Print waits for that). */
    async function open(f, opts) {
        if (!f) return false;
        ensureMarkup();
        opts = opts || {};
        if (!opts.fileApi) throw new Error('FileViewer.open needs opts.fileApi');
        release();
        V.file = f; V.opts = opts;
        var seq = V.seq, id = f.id;
        function current() { return seq === V.seq && V.file && V.file.id === id; }
        var kind = kindOf(f);
        $('fvTitle').textContent = f.title || f.originalFileName || 'File';
        $('fvMeta').textContent = [f.originalFileName, size(f.sizeBytes), dateTime(f.createdDate), f.categoryName || (f.categoryName === undefined ? '' : 'Staging')]
            .filter(Boolean).join(' | ');
        $('fvReader').hidden = !readerOk(f);
        $('fvPrint').hidden = !canPrint(f);
        $('fvNewVersion').hidden = opts.newVersion === false;
        $('fvFolder').hidden = opts.folder === false;
        var body = $('fvBody');
        body.className = 'sl-fileview-body' + (kind === 'image' ? ' image' : kind === 'html' ? ' frame' : '');
        body.innerHTML = '<div class="sl-empty">Opening&hellip;</div>';
        show('fileViewOverlay');
        $('fvLinks').innerHTML = '';
        versions(id, $('fvVersions'));
        if (!kind) { body.innerHTML = noPreviewHtml('There is no preview for ' + (ext(f) ? 'a .' + ext(f) + ' file' : 'this file') + '. Download it to open it.'); return true; }
        var blob = await fetchBlob(opts.fileApi, id, f);
        if (!current()) return false;
        if (!blob) { body.innerHTML = '<div class="sl-empty">That file could not be opened.</div>'; return false; }
        await draw(body, kind, blob, f, current, function (url) { V.url = url; }, function (doc) { V.pdf = doc; }, 'files-view');
        return current();
    }

    function close() {
        V.file = null;
        if ($('fileViewOverlay')) hide('fileViewOverlay');
        if ($('fvBody')) $('fvBody').innerHTML = '';
        if ($('fvLinks')) $('fvLinks').innerHTML = '';
        release();
    }

    /** Print what View drew, through the Leonardo Print menu. A PDF's pages are canvases, which a copy of the page would
     *  lose, so they become images first. Web pages are never printed this way. */
    function print() {
        var f = V.file;
        if (!f || !canPrint(f)) return;
        var area = document.createElement('div');
        area.id = 'slFilePrintArea';
        area.style.display = 'none';
        var head = document.createElement('h2');
        head.textContent = f.title || f.originalFileName;
        area.appendChild(head);
        var copy = $('fvBody').cloneNode(true);
        var live = $('fvBody').querySelectorAll('canvas');
        Array.prototype.forEach.call(copy.querySelectorAll('canvas'), function (c, i) {
            var img = document.createElement('img');
            try { img.src = live[i].toDataURL('image/png'); } catch (e) { return; }
            img.style.width = '100%';
            c.parentNode.replaceChild(img, c);
        });
        area.appendChild(copy);
        document.body.appendChild(area);
        window.Picasso.printThisPage({ selector: '#slFilePrintArea', title: f.title || 'File' });
        setTimeout(function () { if (area.parentNode) area.parentNode.removeChild(area); }, 2000);
    }

    // ---- versions ----------------------------------------------------------------------------------------------------

    async function versions(fileId, host) {
        host.innerHTML = '';
        var api = V.opts.fileApi;
        var r = await window.LWAuth.apiGet(api + fileId + '/versions');
        if (!r || !r.ok || !r.data || !host.isConnected) return;
        var d = r.data;
        host.innerHTML = '<div class="sl-fv-versions" data-testid="file-view-versions">' +
            '<div class="sl-fv-versions-head"><strong>Version ' + d.currentVersion + '</strong>' +
            (d.versions.length ? ' <span class="sl-muted">| ' + d.versions.length + (d.versions.length === 1 ? ' earlier version' : ' earlier versions') + '</span>' : '') + '</div>' +
            d.versions.map(function (v) {
                return '<div class="sl-fv-version" data-testid="file-version-row">' +
                    '<a href="#" data-version-get="' + v.id + '" data-version-name="' + esc(v.originalFileName || 'file') + '" data-testid="file-version-download">Version ' + v.versionNumber + '</a> ' +
                    '<span class="sl-muted">' + esc([v.originalFileName, size(v.sizeBytes), dateTime(v.uploadedDate), v.uploadedByName].filter(Boolean).join(' | ')) + '</span>' +
                    (v.changeNote ? '<div class="sl-fv-change">Then: ' + esc(v.changeNote) + '</div>' : '') + '</div>';
            }).join('') + '</div>';
        Array.prototype.forEach.call(host.querySelectorAll('[data-version-get]'), function (a) {
            a.addEventListener('click', function (e) { e.preventDefault(); downloadVersion(api, +a.getAttribute('data-version-get'), a.getAttribute('data-version-name')); });
        });
    }

    async function downloadVersion(api, versionId, name) {
        var r = await window.LWAuth.apiGetForBlob(api + 'versions/' + versionId + '/content');
        if (!r || !r.ok || !r.blob) { window.Picasso.error('That version could not be downloaded.'); return; }
        var url = URL.createObjectURL(r.blob);
        var a = document.createElement('a'); a.href = url; a.download = name || 'file';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    }

    function newVersion() {
        if (!V.file) return;
        V.versionFor = V.file.id;
        $('nvFile').value = ''; $('nvNote').value = '';
        warn('');
        show('newVersionOverlay');
    }

    async function saveVersion() {
        var file = $('nvFile').files && $('nvFile').files[0];
        if (!file) { warn('Choose the file.'); return; }
        var fd = new FormData();
        fd.append('file', file);
        if ($('nvNote').value.trim()) fd.append('changeNote', $('nvNote').value.trim());
        var opts = V.opts, id = V.versionFor;
        var r = await window.LWAuth.apiPostForm(opts.fileApi + id + '/versions', fd);
        if (!r || !r.ok) { warn(failText(r, 'The new version was not saved.')); return; }
        hide('newVersionOverlay');
        var fresh = null;
        if (opts.reload) { try { fresh = await opts.reload(id); } catch (e) { fresh = null; } }
        if (!fresh) { var g = await window.LWAuth.apiGet(opts.fileApi + id); fresh = g && g.ok ? g.data : null; }
        if (fresh) await open(fresh, opts);
    }

    function guard(btn, work) {
        if (SL() && SL().guard) return SL().guard(btn, work);
        btn.disabled = true;
        return Promise.resolve(work()).finally(function () { btn.disabled = false; });
    }

    function wire() {
        V.wired = true;
        $('fvClose').addEventListener('click', close);
        $('fvDownload').addEventListener('click', function () { if (V.file) download(V.file, V.opts.fileApi); });
        $('fvNewVersion').addEventListener('click', newVersion);
        $('fvFolder').addEventListener('click', function () { if (V.file) guard($('fvFolder'), function () { return folder(V.file.id, V.opts.fileApi); }); });
        $('fvReader').addEventListener('click', function () { if (V.file) reader(V.file, V.opts.fileApi); });
        $('fvPrint').addEventListener('click', print);
        $('nvCancel').addEventListener('click', function () { hide('newVersionOverlay'); });
        $('nvSave').addEventListener('click', function () { guard($('nvSave'), saveVersion); });
        // Escape closes the newest window first (a modal closes only by its own buttons or Escape)
        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape') return;
            if ($('newVersionOverlay').classList.contains('open')) { hide('newVersionOverlay'); return; }
            if ($('fileViewOverlay').classList.contains('open')) close();
        });
    }

    window.FileViewer = {
        open: open, close: close, print: print, download: download, reader: reader, folder: folder,
        draw: draw, renderPdf: renderPdf, noPreviewHtml: noPreviewHtml, fetchBlob: fetchBlob,
        kindOf: kindOf, ext: ext, canPrint: canPrint, readerOk: readerOk, size: size,
        isOpen: function () { return !!($('fileViewOverlay') && $('fileViewOverlay').classList.contains('open')); },
        currentId: function () { return V.file ? V.file.id : 0; }
    };
})();
