/*
 * Story 7050: Settings, Backups. Echo backs itself up once a week (database, files, keys; one encrypted file in
 * the work OneDrive). This card shows where they go, the backups there, how the last one went, and Back up now.
 * The choices (folder, encrypted or not, the passphrase, on or off) are changed in a sepia sheet, which closes
 * only by its X, Close or Escape, and Escape never throws away typing. Uses the Update Echo sheet's classes
 * (update-echo.css), which Settings already loads.
 */
(function () {
    'use strict';

    var API = '/api/system/backup';
    var mPoll = null;
    var mLast = null;

    function $(id) { return document.getElementById(id); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function size(b) {
        if (b == null) return '';
        if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)).toLocaleString() + ' KB';
        return (b / (1024 * 1024)).toFixed(1) + ' MB';
    }
    function when(s) {
        if (!s) return '';
        var d = new Date(String(s).slice(0, 19));
        if (isNaN(d)) return String(s);
        return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) + ' ' +
               d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    }

    function stateLine(d) {
        if (d.running) return ['A backup is running now&hellip;', 'busy'];
        if (!d.enabled) return ['Backups are switched off. Echo makes none on its own.', 'bad'];
        if (d.waitingForPassphrase) return ['Backups are waiting for a passphrase. Choose one in Backup settings to start them.', 'bad'];
        var last = d.last || {};
        if (last.state === 'failed') return ['The last backup FAILED (' + esc(when(last.finished)) + '): ' + esc(last.message), 'bad'];
        if (!d.newest) return ['No backup yet. Echo makes the first one within minutes of starting, or tap Back up now.', 'bad'];
        var age = d.ageDays === 0 ? 'today' : d.ageDays === 1 ? 'yesterday' : d.ageDays + ' days ago';
        if (d.overdue) return ['The newest backup is ' + age + ', which is overdue. Tap Back up now.', 'bad'];
        return ['Backed up ' + age + ' (' + esc(when(d.newest)) + '). The next one comes when the newest is a week old.', 'ok'];
    }

    function paint(d) {
        mLast = d;
        var s = stateLine(d);
        var st = $('bkState');
        st.innerHTML = s[0];
        st.className = 'st-last' + (s[1] === 'ok' ? ' ok' : s[1] === 'bad' ? ' bad' : '');
        $('bkWhere').innerHTML = 'Folder: <b>' + esc(d.folder) + '</b>' + (d.customFolder ? '' : ' (the default)') +
            '<br>' + (d.encrypt ? 'Encrypted with your backup passphrase.' : '<b>Not encrypted</b> (switched off).') +
            ' Keeps the newest ' + esc(d.keep) + '; older ones go to the Recycle Bin.';
        var list = d.backups || [];
        $('bkList').innerHTML = list.length
            ? '<table class="st-about" data-testid="settings-backup-list">' + list.map(function (b) {
                return '<tr><td>' + esc(when(b.made)) + '</td><td>' + esc(size(b.sizeBytes)) + '</td><td>' + esc(b.name) + '</td></tr>';
              }).join('') + '</table>'
            : '';
        $('btnBackupNow').disabled = !!d.running || !!d.waitingForPassphrase;
    }

    async function load() {
        var r = await window.LWAuth.apiGet(API);
        if (!r || !r.ok || !r.data) { $('bkState').textContent = window.LWAuth.errorText(r, 'The backup status could not be read.'); return null; }
        paint(r.data);
        return r.data;
    }

    function pollWhileRunning() {
        if (mPoll) return;
        mPoll = setInterval(async function () {
            var d = await load();
            if (!d || !d.running) {
                clearInterval(mPoll); mPoll = null;
                if (d && d.last && d.last.state === 'done') {
                    await window.Picasso.message('Backed up: ' + size(d.last.sizeBytes) + (d.last.encrypted ? ', encrypted' : '') +
                        ', read back in full. It is in ' + d.folder + '.', { title: 'Backup done' });
                } else if (d && d.last && d.last.state === 'failed') {
                    await window.Picasso.error('The backup failed: ' + d.last.message, { title: 'Backup failed' });
                }
            }
        }, 2000);
    }

    async function backUpNow() {
        var btn = $('btnBackupNow');
        btn.disabled = true;
        var r = await window.LWAuth.apiPost(API + '/run', null, 'POST');
        if (!r || !r.ok) {
            btn.disabled = false;
            await window.Picasso.error(window.LWAuth.errorText(r, 'The backup could not start.'), { title: 'Back up now' });
            return;
        }
        paint(r.data);
        pollWhileRunning();
    }

    // ---- the settings sheet ---------------------------------------------------------------------------

    var mSheet = null;

    function sheetHtml(d) {
        return '<div class="eu-sheet" role="dialog" aria-modal="true" aria-labelledby="bkSheetTitle" data-testid="backup-sheet">' +
            '<div class="eu-head"><h2 id="bkSheetTitle">Backup settings</h2>' +
            '<button type="button" class="eu-x" data-bk="close" title="Close" aria-label="Close" data-testid="backup-sheet-x">&times;</button></div>' +
            '<div class="eu-body">' +
              '<div class="fld"><label for="bkFolder">Folder</label>' +
                '<input id="bkFolder" type="text" data-testid="backup-folder" value="' + esc(d.customFolder ? d.folder : '') + '" placeholder="' + esc(d.defaultFolder) + '">' +
                '<div class="bk-hint">Blank uses the default: ' + esc(d.defaultFolder) + '. A folder in your OneDrive carries the backups off this computer.</div></div>' +
              '<label class="st-check"><input type="checkbox" id="bkEnabled" data-testid="backup-enabled"' + (d.enabled ? ' checked' : '') + '>' +
                '<span>Back up on its own, once a week</span></label>' +
              '<label class="st-check"><input type="checkbox" id="bkEncrypt" data-testid="backup-encrypt"' + (d.encrypt ? ' checked' : '') + '>' +
                '<span>Encrypt every backup with a passphrase (recommended)</span></label>' +
              '<div class="fld"><label for="bkPass">' + (d.passphraseSet ? 'New passphrase (leave blank to keep the one you have)' : 'Choose a passphrase (12 characters at least)') + '</label>' +
                '<input id="bkPass" type="password" autocomplete="new-password" data-testid="backup-pass"></div>' +
              '<div class="fld"><label for="bkPass2">Type it again</label>' +
                '<input id="bkPass2" type="password" autocomplete="new-password" data-testid="backup-pass2">' +
                '<div class="bk-hint"><b>Keep a copy where you keep your secrets, off this computer.</b> A backup cannot be opened without it, and Echo never shows it again.</div></div>' +
            '</div>' +
            '<div class="eu-foot">' +
              '<button type="button" class="eu-btn" data-bk="close" data-testid="backup-sheet-close">Cancel</button>' +
              '<button type="button" class="eu-btn primary" data-bk="save" data-testid="backup-sheet-save">Save</button>' +
            '</div></div>';
    }

    function typed() {
        if (!mSheet) return false;
        return !!($('bkPass').value || $('bkPass2').value || $('bkFolder').value !== $('bkFolder').defaultValue ||
                  $('bkEncrypt').checked !== $('bkEncrypt').defaultChecked || $('bkEnabled').checked !== $('bkEnabled').defaultChecked);
    }

    async function closeSheet(ask) {
        if (!mSheet) return;
        if (ask && typed()) {
            var yes = await window.Picasso.yesNo('Throw away the changes you made to the backup settings?', { title: 'Backup settings' });
            if (!yes) return;
        }
        mSheet.remove();
        mSheet = null;
        document.removeEventListener('keydown', onKey, true);
    }

    function onKey(e) {
        if (e.key !== 'Escape' || !mSheet) return;
        if (document.querySelector('.pdlg-backdrop')) return;   // a question is up: it answers Escape
        e.preventDefault();
        closeSheet(true);
    }

    async function save() {
        var folder = $('bkFolder').value.trim();
        var pass = $('bkPass').value, pass2 = $('bkPass2').value;
        var encrypt = $('bkEncrypt').checked;
        if (pass || pass2) {
            if (pass !== pass2) { await window.Picasso.error('The two passphrases are not the same.', { title: 'Backup settings' }); return; }
            if (pass.length < 12) { await window.Picasso.error('Use at least 12 characters for the passphrase.', { title: 'Backup settings' }); return; }
        }
        if (mLast && mLast.encrypt && !encrypt) {
            var off = await window.Picasso.yesNo('Stop encrypting backups? New backups will be plain zip files that anyone who can open the folder can read. ' +
                'Backups already made stay encrypted.', { title: 'Turn off encryption' });
            if (!off) return;
        }
        if (encrypt && !pass && mLast && !mLast.passphraseSet) {
            await window.Picasso.error('Choose a passphrase, or untick Encrypt.', { title: 'Backup settings' });
            return;
        }
        var btn = mSheet.querySelector('[data-bk="save"]');
        btn.disabled = true;
        var body = { folder: folder, encrypt: encrypt, enabled: $('bkEnabled').checked };
        if (pass) body.passphrase = pass;
        var r = await window.LWAuth.apiPost(API, body, 'PUT');
        btn.disabled = false;
        if (!r || !r.ok) { await window.Picasso.error(window.LWAuth.errorText(r, 'The backup settings could not be saved.'), { title: 'Backup settings' }); return; }
        await closeSheet(false);
        paint(r.data);
    }

    async function openSheet() {
        var d = mLast || await load();
        if (!d) return;
        mSheet = document.createElement('div');
        mSheet.className = 'eu-overlay show bk-overlay';
        mSheet.innerHTML = sheetHtml(d);
        document.body.appendChild(mSheet);
        mSheet.addEventListener('click', function (e) {
            var b = e.target.closest('[data-bk]');
            if (!b) return;                       // a tap on the backdrop does nothing (house rule)
            if (b.getAttribute('data-bk') === 'close') closeSheet(true);
            else if (b.getAttribute('data-bk') === 'save') save();
        });
        document.addEventListener('keydown', onKey, true);
        (d.passphraseSet ? $('bkFolder') : $('bkPass')).focus();
    }

    function wire() {
        if (!$('bkState')) return;
        $('btnBackupNow').addEventListener('click', backUpNow);
        $('btnBackupSettings').addEventListener('click', openSheet);
    }

    /** Settings calls this once the sign-in is ready (an earlier read would be refused). */
    function start() {
        if (!$('bkState')) return;
        load().then(function (d) { if (d && d.running) pollWhileRunning(); });
    }

    window.EchoBackups = { start: start, load: load, open: openSheet, report: function () { return mLast; } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
