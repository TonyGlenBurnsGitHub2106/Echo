/*
 * picasso-capture.js -- the shared "make a file right here" tools.
 *
 * One copy of the Reading Nook's capture tools, so every place that takes a
 * file offers the same ones and they never drift apart:
 *
 *   PicassoCapture.scan(opts)       full-screen camera scanner (rear camera,
 *                                   full-resolution still, preview, Retake /
 *                                   Save, Files and phone-Camera fallbacks)
 *   PicassoCapture.pasteText(opts)  the clipboard's text, saved as a .txt
 *   PicassoCapture.newNote(opts)    type a note, saved as a .txt
 *   PicassoCapture.promptFilename(opts) -> Promise<string|null>
 *
 * The caller decides where a captured file GOES. Every tool hands a real File
 * to opts.save(file), which returns a Promise; resolve when it is stored,
 * throw an Error whose message says what went wrong (the tool shows it and
 * stays open so nothing typed or shot is lost).
 *
 *   opts.save(file)      required -- store the file
 *   opts.title           optional -- heading on the scanner / note
 *   opts.where           optional -- words for the hint ("this record")
 *   opts.onClose(count)  optional -- scanner closed; count = files saved
 *   opts.onSaved(file)   optional -- paste / note stored
 *
 * Users today: the Reading Nook toolbar (Scan, Paste text), the Add a file
 * menu on every record's Files tab (Entity Manager IV and the record pages,
 * contacts/entity-detail.js), and a Research project's Add a file menu.
 *
 * Modals close only by their own buttons or Escape -- never a tap outside.
 * Loads picasso-capture.css itself.
 */
(function () {
    'use strict';
    if (window.PicassoCapture) return;

    var CSS_HREF = '/picasso-capture.css?v=1';

    function ensureCss() {
        if (document.querySelector('link[data-pcap-css]')) return;
        var l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = CSS_HREF;
        l.setAttribute('data-pcap-css', '1');
        document.head.appendChild(l);
    }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function pad(n) { return (n < 10 ? '0' : '') + n; }

    function datePart(d) {
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }

    function scanFilename() {
        var d = new Date();
        return 'Scan ' + datePart(d) + ' ' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + '.jpg';
    }

    function noteFilename() {
        var d = new Date();
        return 'Note ' + datePart(d) + ' ' + pad(d.getHours()) + pad(d.getMinutes()) + '.txt';
    }

    function ensureTxtExt(name) {
        if (!name) return 'paste.txt';
        return /\.[A-Za-z0-9]{1,8}$/.test(name) ? name : (name + '.txt');
    }

    function textFile(text, name) {
        return new File([text], name, { type: 'text/plain;charset=utf-8' });
    }

    function showError(text) {
        if (window.Picasso && Picasso.error) return Picasso.error(text);
        if (window.PicassoDialog && PicassoDialog.error) return PicassoDialog.error(text);
        alert(text);
        return Promise.resolve();
    }

    /** True while a name prompt or a Picasso message sits above the tool. */
    function somethingOnTop() {
        return !!document.querySelector('.pcap-top, .pdlg-backdrop');
    }

    function busy(label) { if (window.Picasso && Picasso.busy) Picasso.busy(label); }
    function idle()      { if (window.Picasso && Picasso.idle) Picasso.idle(); }

    function errText(e, what) {
        var m = e && e.message ? e.message : String(e || '');
        return m || (what + ' failed (no reason was given)');
    }

    function requireSave(opts) {
        if (!opts || typeof opts.save !== 'function') {
            throw new Error('PicassoCapture needs opts.save(file)');
        }
    }

    // ---- filename prompt ----------------------------------------------------

    /**
     * Ask for a file name. Shows the whole name with its extension and selects
     * just the stem, so typing replaces the base name and keeps ".txt".
     * Resolves to the trimmed name (the suggestion when left blank), or null
     * on Cancel / Escape.
     */
    function promptFilename(opts) {
        opts = opts || {};
        ensureCss();
        var suggested = opts.suggested || noteFilename();
        return new Promise(function (resolve) {
            var bd = document.createElement('div');
            bd.className = 'pcap-backdrop pcap-top';
            bd.setAttribute('data-testid', 'pcap-name-modal');
            bd.innerHTML =
                '<div class="pcap-sheet pcap-sheet-small" role="dialog" aria-modal="true">' +
                  '<div class="pcap-title">' + esc(opts.title || 'Save as') + '</div>' +
                  '<div class="pcap-hint">' + esc(opts.hint || 'A .txt extension is added if you do not type one.') + '</div>' +
                  '<input type="text" class="pcap-input" autocomplete="off" data-voice-skip="true"' +
                        ' data-testid="pcap-name-input">' +
                  '<div class="pcap-actions">' +
                    '<button type="button" class="pcap-btn" data-act="cancel" data-testid="pcap-name-cancel">Cancel</button>' +
                    '<button type="button" class="pcap-btn primary" data-act="save" data-testid="pcap-name-save">Save</button>' +
                  '</div>' +
                '</div>';
            document.body.appendChild(bd);
            var input = bd.querySelector('.pcap-input');
            input.value = suggested;

            function done(val) {
                document.removeEventListener('keydown', onKey, true);
                if (bd.parentNode) bd.parentNode.removeChild(bd);
                resolve(val);
            }
            function save() {
                var v = (input.value || '').trim();
                done(v || suggested);
            }
            function onKey(e) {
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); }
                else if (e.key === 'Enter' && document.activeElement === input) { e.preventDefault(); save(); }
            }
            document.addEventListener('keydown', onKey, true);
            bd.querySelector('[data-act="cancel"]').addEventListener('click', function () { done(null); });
            bd.querySelector('[data-act="save"]').addEventListener('click', save);
            // setSelectionRange after a paint tick is what works on iOS Safari
            // and Android Chrome.
            setTimeout(function () {
                input.focus();
                var dot = suggested.lastIndexOf('.');
                try { input.setSelectionRange(0, dot > 0 ? dot : suggested.length); }
                catch (e) { input.select(); }
            }, 60);
        });
    }

    // ---- paste text -----------------------------------------------------------

    /** Read the clipboard, ask for a name, hand a .txt File to opts.save. */
    async function pasteText(opts) {
        requireSave(opts);
        if (!navigator.clipboard || !navigator.clipboard.readText) {
            await showError('This browser does not let a page read the clipboard. Use New text note and paste into it instead.');
            return false;
        }
        var text;
        try {
            text = await navigator.clipboard.readText();
        } catch (e) {
            await showError('Reading the clipboard was refused (' + (e && e.name ? e.name : 'no reason given')
                + '). Allow clipboard access for this site, or use New text note and paste into it.');
            return false;
        }
        if (text == null || text === '') {
            await showError('The clipboard has no text in it.');
            return false;
        }
        var chosen = await promptFilename({
            title: opts.title || 'Save pasted text as',
            suggested: noteFilename(),
            hint: opts.where ? ('It is added to ' + opts.where + '. A .txt extension is added if you do not type one.') : null
        });
        if (chosen == null) return false;
        var file = textFile(text, ensureTxtExt(chosen));
        busy('Saving ' + file.name + '...');
        try {
            await opts.save(file);
        } catch (e) {
            idle();
            await showError(errText(e, 'Saving ' + file.name));
            return false;
        }
        idle();
        if (opts.onSaved) opts.onSaved(file);
        return true;
    }

    // ---- new text note --------------------------------------------------------

    /** Type a note, name it, hand a .txt File to opts.save. Stays open on failure. */
    function newNote(opts) {
        requireSave(opts);
        ensureCss();
        var bd = document.createElement('div');
        bd.className = 'pcap-backdrop';
        bd.setAttribute('data-testid', 'pcap-note-modal');
        bd.innerHTML =
            '<div class="pcap-sheet" role="dialog" aria-modal="true">' +
              '<div class="pcap-title">' + esc(opts.title || 'New text note') + '</div>' +
              '<div class="pcap-hint">' + esc('Type below. Tap Save to name it' +
                    (opts.where ? ' and add it to ' + opts.where : '') + '.') + '</div>' +
              '<textarea class="pcap-textarea" rows="12" spellcheck="true" placeholder="Start typing"' +
                       ' data-testid="pcap-note-body"></textarea>' +
              '<div class="pcap-err" data-testid="pcap-note-error"></div>' +
              '<div class="pcap-actions">' +
                '<button type="button" class="pcap-btn" data-act="cancel" data-testid="pcap-note-cancel">Cancel</button>' +
                '<button type="button" class="pcap-btn primary" data-act="save" data-testid="pcap-note-save">Save</button>' +
              '</div>' +
            '</div>';
        document.body.appendChild(bd);
        var body = bd.querySelector('.pcap-textarea');
        var err = bd.querySelector('.pcap-err');
        var btnSave = bd.querySelector('[data-act="save"]');
        var saving = false;

        function close() {
            document.removeEventListener('keydown', onKey, true);
            if (bd.parentNode) bd.parentNode.removeChild(bd);
        }
        async function cancel() {
            if (saving) return;
            if ((body.value || '').trim()) {
                var ok = window.Picasso && Picasso.yesNo
                    ? await Picasso.yesNo('Throw away this note? What you typed is not saved.',
                                          { title: 'Discard Note?', yes: 'Discard', no: 'Keep typing' })
                    : confirm('Throw away this note? What you typed is not saved.');
                if (!ok) { body.focus(); return; }
            }
            close();
        }
        async function save() {
            if (saving) return;
            var text = body.value || '';
            if (!text.trim()) { err.textContent = 'Type something first.'; body.focus(); return; }
            err.textContent = '';
            var chosen = await promptFilename({ title: 'Save note as', suggested: noteFilename() });
            if (chosen == null) { body.focus(); return; }
            var file = textFile(text, ensureTxtExt(chosen));
            saving = true;
            btnSave.disabled = true;
            busy('Saving ' + file.name + '...');
            try {
                await opts.save(file);
            } catch (e) {
                err.textContent = errText(e, 'Saving ' + file.name);
                return;
            } finally {
                idle();
                saving = false;
                btnSave.disabled = false;
            }
            close();
            if (opts.onSaved) opts.onSaved(file);
        }
        function onKey(e) {
            if (e.key === 'Escape' && !somethingOnTop()) {
                e.preventDefault(); e.stopPropagation(); cancel();
            }
        }
        document.addEventListener('keydown', onKey, true);
        bd.querySelector('[data-act="cancel"]').addEventListener('click', cancel);
        btnSave.addEventListener('click', save);
        setTimeout(function () { body.focus(); }, 60);
    }

    // ---- scanner --------------------------------------------------------------

    var S = null;   // { el, stream, blob, count, opts, busy }

    function q(sel) { return S.el.querySelector(sel); }

    function buildScanner() {
        ensureCss();
        var el = document.createElement('div');
        el.className = 'pcap-scan';
        el.setAttribute('data-testid', 'pcap-scan');
        el.style.display = 'none';
        el.innerHTML =
            '<div class="pcap-scan-top">' +
              '<span class="pcap-scan-title"></span>' +
              '<button type="button" class="pcap-scan-close" data-act="close" data-testid="scan-close-btn"' +
                    ' aria-label="Close scanner">&#10005;</button>' +
            '</div>' +
            '<div class="pcap-scan-view">' +
              '<video autoplay playsinline muted></video>' +
              '<img alt="Scanned image" style="display:none">' +
            '</div>' +
            '<div class="pcap-scan-error" style="display:none" data-testid="scan-error"></div>' +
            '<div class="pcap-scan-status" data-testid="scan-status"></div>' +
            '<div class="pcap-scan-bottom">' +
              '<div class="pcap-scan-camera">' +
                '<button type="button" class="pcap-scan-btn" data-act="files" data-testid="scan-files-btn">Files</button>' +
                '<button type="button" class="pcap-scan-shutter" data-act="shutter" data-testid="scan-shutter-btn"' +
                      ' aria-label="Capture photo"></button>' +
                '<button type="button" class="pcap-scan-btn" data-act="phone" data-testid="scan-phone-camera-btn"' +
                      ' title="Use the phone\'s own camera app">Camera</button>' +
              '</div>' +
              '<div class="pcap-scan-preview" style="display:none">' +
                '<button type="button" class="pcap-scan-btn" data-act="retake" data-testid="scan-retake-btn">Retake</button>' +
                '<button type="button" class="pcap-scan-btn save" data-act="save" data-testid="scan-save-btn">Save</button>' +
              '</div>' +
            '</div>';
        document.body.appendChild(el);
        el.addEventListener('click', function (e) {
            var b = e.target.closest('[data-act]');
            if (!b || !S) return;
            var act = b.getAttribute('data-act');
            if (act === 'close')   closeScanner();
            if (act === 'shutter') capturePhoto();
            if (act === 'phone')   scanWithPhoneCamera();
            if (act === 'files')   scanFromFiles();
            if (act === 'retake')  retake();
            if (act === 'save')    saveScan();
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && S && S.el.style.display !== 'none' && !somethingOnTop()) {
                e.preventDefault();
                e.stopPropagation();
                closeScanner();
            }
        }, true);
        return el;
    }

    function showError2(msg) {
        var e = q('.pcap-scan-error');
        e.textContent = msg;
        e.style.display = msg ? '' : 'none';
        q('video').style.display = msg ? 'none' : '';
    }

    function setMode(preview) {
        q('.pcap-scan-camera').style.display = preview ? 'none' : 'flex';
        q('.pcap-scan-preview').style.display = preview ? 'flex' : 'none';
        q('video').style.display = preview ? 'none' : '';
        q('img').style.display = preview ? '' : 'none';
    }

    function applyContinuousFocus(stream) {
        var track = stream && stream.getVideoTracks()[0];
        if (!track || !track.getCapabilities) return;
        try {
            var caps = track.getCapabilities();
            if (caps.focusMode && caps.focusMode.indexOf('continuous') >= 0) {
                track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () {});
            }
        } catch (_) {}
    }

    async function startCamera() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            showError2('Camera is not supported in this browser. Tap Files to pick an image.');
            return;
        }
        try {
            // Ask for the sensor's full resolution. With no width / height the
            // browser hands back its 640x480 default.
            var stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' }, width: { ideal: 4096 }, height: { ideal: 3072 } },
                audio: false
            });
            if (!S || S.el.style.display === 'none') {   // closed while the permission prompt was up
                stream.getTracks().forEach(function (t) { t.stop(); });
                return;
            }
            S.stream = stream;
            applyContinuousFocus(stream);
            q('video').srcObject = stream;
            showError2('');
        } catch (e) {
            showError2(e && e.name === 'NotAllowedError'
                ? 'Camera permission denied. Tap Files to pick from your device instead.'
                : 'Camera unavailable: ' + ((e && (e.message || e.name)) || 'no reason given'));
        }
    }

    function stopCamera() {
        if (S && S.stream) {
            S.stream.getTracks().forEach(function (t) { t.stop(); });
            S.stream = null;
        }
        if (S) q('video').srcObject = null;
    }

    function clearPreview() {
        var img = q('img');
        if (img.src && img.src.indexOf('blob:') === 0) { try { URL.revokeObjectURL(img.src); } catch (_) {} }
        img.removeAttribute('src');
        S.blob = null;
    }

    function showPreview(blob, label) {
        clearPreview();
        S.blob = blob;
        q('img').src = URL.createObjectURL(blob);
        q('.pcap-scan-status').textContent = label;
        setMode(true);
        stopCamera();
    }

    // ImageCapture.takePhoto() runs the camera's real still-photo pipeline
    // (full resolution, autofocus, exposure). iOS Safari lacks it, so the
    // fallback grabs one frame of the preview.
    async function takeFullResPhoto() {
        var track = S.stream && S.stream.getVideoTracks()[0];
        if (!track || typeof window.ImageCapture !== 'function') return null;
        try {
            var ic = new window.ImageCapture(track);
            var settings = {};
            try {
                var pc = await ic.getPhotoCapabilities();
                if (pc && pc.imageWidth && pc.imageWidth.max) {
                    settings.imageWidth = pc.imageWidth.max;
                    settings.imageHeight = pc.imageHeight.max;
                }
            } catch (_) {}
            return await ic.takePhoto(settings);
        } catch (_) {
            return null;
        }
    }

    function grabVideoFrame(video) {
        return new Promise(function (resolve) {
            var canvas = document.createElement('canvas');
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            canvas.getContext('2d').drawImage(video, 0, 0);
            canvas.toBlob(resolve, 'image/jpeg', 0.95);
        });
    }

    async function capturePhoto() {
        var video = q('video');
        if (!video.videoWidth) { await showError('The camera is not ready yet. Wait for the picture to appear, then tap the shutter.'); return; }
        var btn = q('[data-act="shutter"]');
        btn.disabled = true;
        busy('Capturing...');
        try {
            var blob = await takeFullResPhoto();
            if (!blob) blob = await grabVideoFrame(video);
            if (!blob) { await showError('The camera did not hand back a picture. Try again, or tap Camera to use the phone camera app.'); return; }
            showPreview(blob, scanFilename());
        } finally {
            btn.disabled = false;
            idle();
        }
    }

    // The phone's own camera app (capture=environment): full quality, one tap
    // in, one tap back.
    function scanWithPhoneCamera() {
        pickImage(true);
    }

    function scanFromFiles() {
        pickImage(false);
    }

    function pickImage(camera) {
        var input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        if (camera) input.setAttribute('capture', 'environment');
        input.addEventListener('change', function () {
            if (!input.files || !input.files.length || !S) return;
            var f = input.files[0];
            showPreview(f, camera ? scanFilename() : f.name);
            S.pickedName = camera ? null : f.name;
        });
        input.click();
    }

    function retake() {
        clearPreview();
        S.pickedName = null;
        setMode(false);
        q('.pcap-scan-status').textContent = S.count > 0 ? (S.count + ' saved so far') : '';
        startCamera();
    }

    async function saveScan() {
        if (!S.blob || S.saving) return;
        var name = S.pickedName || (q('.pcap-scan-status').textContent || '').trim() || scanFilename();
        var file = (S.blob instanceof File && S.blob.name === name)
            ? S.blob
            : new File([S.blob], name, { type: S.blob.type || 'image/jpeg' });
        var btn = q('[data-act="save"]');
        S.saving = true;
        btn.disabled = true;
        busy('Saving ' + name + '...');
        try {
            await S.opts.save(file);
        } catch (e) {
            idle();
            S.saving = false;
            btn.disabled = false;
            await showError(errText(e, 'Saving ' + name));
            return;
        }
        idle();
        S.saving = false;
        btn.disabled = false;
        S.count++;
        closeScanner();
    }

    function closeScanner() {
        if (!S || S.saving) return;
        stopCamera();
        clearPreview();
        S.el.style.display = 'none';
        var count = S.count, onClose = S.opts && S.opts.onClose;
        S.count = 0;
        S.opts = null;
        if (onClose) onClose(count);
    }

    /** Open the full-screen scanner. Save hands a JPEG File to opts.save. */
    function scan(opts) {
        requireSave(opts);
        if (!S) S = { el: buildScanner(), stream: null, blob: null, count: 0, opts: null };
        S.opts = opts;
        S.count = 0;
        S.saving = false;
        S.pickedName = null;
        q('.pcap-scan-title').textContent = opts.title || 'Scan';
        q('.pcap-scan-status').textContent = '';
        clearPreview();
        setMode(false);
        showError2('');
        S.el.style.display = 'flex';
        startCamera();
    }

    window.PicassoCapture = {
        scan: scan,
        pasteText: pasteText,
        newNote: newNote,
        promptFilename: promptFilename,
        scanFilename: scanFilename,
        noteFilename: noteFilename
    };
})();
