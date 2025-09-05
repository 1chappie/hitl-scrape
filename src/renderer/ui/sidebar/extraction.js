var extractionFs = document.getElementById('extractionFs'); // all fields

var leafFilterBox = document.getElementById('leafFilter'); // container
var leafListEl = document.getElementById('leafList'); // checkboaxes
var leafSelectAllBtn = document.getElementById('leafSelectAllBtn');
var leafClearAllBtn = document.getElementById('leafClearAllBtn');

var leafSchema = [];
var leafKeepKeys = new Set();

// build payload to send to the engine
function exportOptionsPayload() {
    var payload = {
        textMode: exportOptions.textMode,
        dedupe: !!exportOptions.dedupe
    };
    var attrsArray = [];
    exportOptions.attrs.forEach(function (v) { attrsArray.push(v); });
    payload.attrs = attrsArray;
    if (leafKeepKeys && leafKeepKeys.size > 0) {
        var keys = [];
        leafKeepKeys.forEach(function (k) { keys.push(k); });
        payload.leafKeepKeys = keys;
    }
    payload.sanitize = {
        trim: !!sanitizeOptions.trim,
        normalize: !!sanitizeOptions.normalize
    };
    return payload;
}

(function bindTextModeRadios() {
    var radios = document.querySelectorAll('input[name="textMode"]');
    for (var i = 0; i < radios.length; i++) {
        (function (r) {
            r.addEventListener('change', function () {
                if (lockedForNumbered()) {
                    r.checked = (exportOptions.textMode === r.value);
                    blockLocked('Text mode is locked in Numbered');
                    return;
                }

                exportOptions.textMode = r.value;
                try { webview.send('set-export-options', exportOptionsPayload()); } catch (err) { }

                resetFieldOrder();

                if (exportOptions.textMode === 'leaf') {
                    leafKeepKeys.clear();
                    refreshLeafFilterUI(true).then(function () {
                        rebuildFromWebview(paginationMode === 'numbered').then(function () {
                            showToast('info', 'Text mode: ' + exportOptions.textMode);
                        });
                    });
                } else {
                    leafFilterBox.style.display = 'none';
                    rebuildFromWebview(paginationMode === 'numbered').then(function () {
                        showToast('info', 'Text mode: ' + exportOptions.textMode);
                    });
                }
            });
        })(radios[i]);
    }
})();

(function bindAttrCheckboxes() {
    var checks = document.querySelectorAll('.attrChk');
    for (var i = 0; i < checks.length; i++) {
        (function (chk) {
            chk.addEventListener('change', function () {
                if (lockedForNumbered()) {
                    chk.checked = exportOptions.attrs.has(chk.value);
                    blockLocked('Extraction attributes are locked in Numbered');
                    return;
                }

                if (chk.checked) { exportOptions.attrs.add(chk.value); }
                else { exportOptions.attrs.delete(chk.value); }

                try { webview.send('set-export-options', exportOptionsPayload()); } catch (err) { }
                resetFieldOrder();

                rebuildFromWebview(paginationMode === 'numbered').then(function () {
                    showToast('info', 'Attribute ' + chk.value + ' ' + (chk.checked ? 'on' : 'off'));
                });
            });
        })(checks[i]);
    }
})();


// from engine
function getLeafSchema() {
    return new Promise(function (resolve) {
        function handler(e) {
            if (e && e.channel === 'leaf-schema') {
                webview.removeEventListener('ipc-message', handler);
                var payload = e.args && e.args[0] ? e.args[0] : null;
                if (!payload) { resolve({ entries: [], total: 0 }); return; }
                resolve(payload);
            }
        }
        webview.addEventListener('ipc-message', handler);
        try {
            webview.send('get-leaf-schema');

        } catch (err) {
            resolve({ entries: [], total: 0 });
        }
    });
}

// syncs ui with internal state
function syncLeafCheckboxesFromState() {
    var boxes = leafListEl.querySelectorAll('input[type="checkbox"]');
    for (var i = 0; i < boxes.length; i++) {
        var cb = boxes[i];
        var k = cb.getAttribute('data-key');
        cb.checked = leafKeepKeys.has(k);
    }
}

// send leaf payload to trigger recomputation
function pushLeafFilterToWebview() {
    var opts = exportOptionsPayload();
    var keys = [];
    leafKeepKeys.forEach(function (k) { keys.push(k); });
    opts.leafKeepKeys = keys;
    try { webview.send('set-export-options', opts); } catch (err) { }
}

// get leaf schema from engine, render the list in the sidebar
function refreshLeafFilterUI(forceReset) {
    return new Promise(function (resolve) {
        if (exportOptions.textMode !== 'leaf') {
            leafFilterBox.style.display = 'none';
            resolve();
            return;
        }
        leafFilterBox.style.display = '';

        getLeafSchema().then(function (schema) {
            leafSchema = (schema && schema.entries) ? schema.entries : [];
            if (!lockedForNumbered()) {
                if (forceReset) {
                    leafKeepKeys.clear();
                } else {
                    var valid = new Set();
                    for (var i = 0; i < leafSchema.length; i++) {
                        valid.add(leafSchema[i].key);
                    }
                    var next = new Set(); // filter prior state by current schema
                    leafKeepKeys.forEach(function (k) {
                        if (valid.has(k)) next.add(k);
                    }); // retain only valid keys
                    leafKeepKeys = next; // replace with filtered set
                }
            }

            leafListEl.innerHTML = '';

            if (leafSchema.length === 0) { // user hasnt selected
                var div = document.createElement('div');
                div.className = 'label';
                div.textContent = 'Right-click an element to populate leaf lines.';
                leafListEl.appendChild(div);
            } else {
                for (var j = 0; j < leafSchema.length; j++) {
                    (function renderLeafRow(entry, idx) {
                        var id = 'leafk_' + String(idx);
                        var row = document.createElement('div');
                        row.className = 'row';
                        row.style.marginBottom = '4px';

                        var tagLabel = (entry.tag === '#text') ? '&lt;text&gt;' : ('&lt;' + entry.tag + '&gt;'); // show tag or text
                        var checkedAttr = leafKeepKeys.has(entry.key) ? 'checked' : '';

                        var html =
                            '<label for="' + id + '" class="grow" style="display:flex; gap:8px; align-items:center; min-width:0;">' +
                            '  <input type="checkbox" id="' + id + '" data-key="' + entry.key + '" ' + checkedAttr + ' />' +
                            '  <span class="mono">' + tagLabel + '</span>' +
                            '  <span class="leafText" title="' + entry.path + '">' + escapeHtml(entry.text) + '</span>' +
                            '</label>';

                        row.innerHTML = html;

                        var cb = row.querySelector('input'); // checkboxes
                        cb.addEventListener('change', function (ev) {
                            if (lockedForNumbered()) {
                                ev.preventDefault();
                                cb.checked = !cb.checked;
                                blockLocked('Leaf Filter is locked in Numbered - switch pagination to edit (table will be cleared)'); // Toast. //
                                return;
                            }
                            var key = cb.getAttribute('data-key');
                            if (cb.checked) {
                                leafKeepKeys.add(key);
                            } else {
                                leafKeepKeys.delete(key);
                            }
                            pushLeafFilterToWebview(); // send new leaves to engine
                            rebuildFromWebview(paginationMode === 'numbered');
                        });

                        leafListEl.appendChild(row);
                    })(leafSchema[j], j);
                }
            }

            syncLeafCheckboxesFromState();

            if (lockedForNumbered()) {
                var inputs = leafListEl.querySelectorAll('input[type="checkbox"]');
                for (var k = 0; k < inputs.length; k++) { inputs[k].disabled = true; }
                leafSelectAllBtn.disabled = true;
                leafClearAllBtn.disabled = true;
            }

            pushLeafFilterToWebview();
            resolve();
        });
    });
}

function onLeafSelectAllClick(e) {
    e.preventDefault();
    if (lockedForNumbered()) {
        blockLocked('Leaf Filter is locked in Numbered - switch pagination to edit (table will be cleared)');
        return;
    }
    var keys = [];
    for (var i = 0; i < leafSchema.length; i++) {
        keys.push(leafSchema[i].key);
    }
    leafKeepKeys = new Set(keys);
    syncLeafCheckboxesFromState();
    pushLeafFilterToWebview();
    rebuildFromWebview(paginationMode === 'numbered');
}

function onLeafClearAllClick(e) {
    e.preventDefault();
    if (lockedForNumbered()) {
        blockLocked('Leaf Filter is locked in Numbered - switch pagination to edit (table will be cleared)');
        return;
    }
    leafKeepKeys.clear();
    syncLeafCheckboxesFromState();
    pushLeafFilterToWebview();
    rebuildFromWebview(paginationMode === 'numbered');
}

leafSelectAllBtn.addEventListener('click', onLeafSelectAllClick);
leafClearAllBtn.addEventListener('click', onLeafClearAllClick);