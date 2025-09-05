var previewEl = document.getElementById('preview');

function escapeAttr(s) { // escaping double quotes
    return String(s).replace(/"/g, "&quot;");
}

// Asking the engine for the match preview
// Getting back: uid, tag, classes, textm, leafitems, attrs, selector, parts, score
function requestPreview(uid) {
    return new Promise(function (resolve) {
        function handler(e) {
            if (e && e.channel === 'match-preview') {
                webview.removeEventListener('ipc-message', handler);
                var payload = e.args && e.args[0] ? e.args[0] : null;
                resolve(payload);
            }
        }
        webview.addEventListener('ipc-message', handler);
        try {
            webview.send('get-match-preview', uid);
        } catch (err) {
            resolve(null);
        }
    });
}

// Returning the HTML itself because it's easier
function renderPreview(p, showPlaceholder) {
    if (!p) { // show placeholder if no payload
        if (showPlaceholder) {
            previewEl.innerHTML = '<div class="placeholder">Select a table entry to preview.</div>';
        } else {
            previewEl.innerHTML = '';
        }
        return;
    }

    // tags
    var tagText = escapeHtml(p.tag) + (p.classes && p.classes.length ? ('.' + p.classes.map(escapeHtml).join('.')) : '');
    var tagTableHtml = ''
        + '<div class="section">'
        + '  <h4>Tag</h4>'
        + '  <table class="kvTable"><tbody>'
        + '    <tr><td class="mono">' + tagText + '</td></tr>'
        + '  </tbody></table>'
        + '</div>';

    // text
    var textTableHtml = '';
    if (p.leafItems && Array.isArray(p.leafItems)) {
        var rowsHtml = '';
        if (p.leafItems.length > 0) {
            for (var i = 0; i < p.leafItems.length; i++) {
                var item = p.leafItems[i];
                var safe = escapeHtml(item.text || '');
                rowsHtml += '<tr><td><span class="copyable" data-copy="' + escapeAttr(item.text || '') + '">' + safe + '</span></td></tr>';
            }
        } else {
            rowsHtml = '<tr><td class="label">No leaf lines selected.</td></tr>';
        }
        textTableHtml = ''
            + '<div class="section">'
            + '  <h4>Text</h4>'
            + '  <table class="kvTable"><tbody>' + rowsHtml + '</tbody></table>'
            + '</div>';
    } else if (typeof p.text === 'string') {
        textTableHtml = ''
            + '<div class="section">'
            + '  <h4>Text</h4>'
            + '  <table class="kvTable"><tbody>'
            + '    <tr><td><span class="copyable" data-copy="' + escapeAttr(p.text || '') + '">' + escapeHtml(p.text || '') + '</span></td></tr>'
            + '  </tbody></table>'
            + '</div>';
    } else {
        textTableHtml = ''
            + '<div class="section">'
            + '  <h4>Text</h4>'
            + '  <table class="kvTable"><tbody><tr><td class="label">None</td></tr></tbody></table>'
            + '</div>';
    }

    // attributes
    var attrsHtmlRows = '';
    if (p.attrs && typeof p.attrs === 'object') {
        var keys = Object.keys(p.attrs);
        for (var k = 0; k < keys.length; k++) {
            var key = keys[k];
            if (key === 'data' && p.attrs.data && typeof p.attrs.data === 'object') { // special case for data-* serialized object
                var jsonVal = JSON.stringify(p.attrs.data); // show as JSON text
                attrsHtmlRows += '<tr><th class="mono" style="width:28%">'
                    + key + '</th><td><span class="copyable" data-copy="'
                    + escapeAttr(jsonVal) + '">' + escapeHtml(jsonVal) + '</span></td></tr>';
            } else {
                var val = String(p.attrs[key]);
                attrsHtmlRows += '<tr><th class="mono" style="width:28%">'
                    + key + '</th><td><span class="copyable" data-copy="'
                    + escapeAttr(val) + '">' + escapeHtml(val) + '</span></td></tr>';
            }
        }
    }
    if (attrsHtmlRows.length === 0) { attrsHtmlRows = '<tr><td class="label">None</td></tr>'; } // Empty state. //
    var attrsTableHtml = ''
        + '<div class="section">'
        + '  <h4>Attributes</h4>'
        + '  <table class="kvTable"><tbody>'
        + attrsHtmlRows
        + '  </tbody></table>'
        + '</div>';

    // debug
    var partsHtml = '';
    if (p.parts && typeof p.parts === 'object') {
        var entries = Object.keys(p.parts);
        var buff = [];
        for (var m = 0; m < entries.length; m++) {
            var nm = entries[m];
            var val = p.parts[nm];
            var line = '<div class="kv">' + nm + ': '
                + (typeof val === 'number' ? val.toFixed(3) : String(val)) + '</div>';
            buff.push(line);
        }
        partsHtml = buff.join('');
    }

    var scoreLine = '';
    if (typeof p.score === 'number') {
        scoreLine = '<div class="kv"><b>similarity</b>: ' + p.score.toFixed(3) + '</div>';
    }
    var selectorLine = '<div class="kv"><b>selector</b>: ' + escapeHtml(p.selector || '') + '</div>';

    var debugHtml = ''
        + '<details class="section"><summary>Debug</summary>'
        + '  <div class="mono" style="margin-top:6px">'
        + scoreLine
        + selectorLine
        + (partsHtml ? ('<div style="margin-top:6px"><b>parts</b><div style="padding-left:12px">' + partsHtml + '</div></div>') : '')
        + '  </div>'
        + '</details>';

    previewEl.innerHTML = tagTableHtml + textTableHtml + attrsTableHtml + debugHtml;
}

// copy on click
previewEl.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) { return; }
    var c = target.closest('.copyable');
    if (!c) { return; }
    e.preventDefault();
    var val = c.getAttribute('data-copy') || '';
    navigator.clipboard.writeText(val).then(function () {
        showToast('success', 'Copied to clipboard');
    }).catch(function () { });
});
