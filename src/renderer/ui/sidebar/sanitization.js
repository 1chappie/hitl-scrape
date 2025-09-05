var dedupeToggle = document.getElementById('dedupeToggle');
var trimToggle = document.getElementById('trimToggle');
var normalizeSpaceToggle = document.getElementById('normalizeSpaceToggle');

var sanitizeOptions = {
    trim: true,
    normalize: true
};

function onDedupeToggleChange() {
    exportOptions.dedupe = !!dedupeToggle.checked;
    try { webview.send('set-export-options', exportOptionsPayload()); } catch (err) { }
    resetFieldOrder();
    rebuildFromWebview(paginationMode === 'numbered').then(function () {
        showToast('info', 'De-duplicate: ' + (exportOptions.dedupe ? 'on' : 'off'));
    });
}

function onTrimToggleChange() {
    sanitizeOptions.trim = !!trimToggle.checked;
    resetFieldOrder('sanitization change');
    rebuildFromWebview(true).then(function () {
        showToast('info', 'Trim whitespace: ' + (sanitizeOptions.trim ? 'on' : 'off'));
    });
}

function onNormalizeSpaceToggleChange() {
    sanitizeOptions.normalize = !!normalizeSpaceToggle.checked;
    resetFieldOrder('sanitization change');
    rebuildFromWebview(true).then(function () {
        showToast('info', 'Normalize spaces: ' + (sanitizeOptions.normalize ? 'on' : 'off'));
    });
}

dedupeToggle.addEventListener('change', onDedupeToggleChange);
trimToggle.addEventListener('change', onTrimToggleChange);
normalizeSpaceToggle.addEventListener('change', onNormalizeSpaceToggleChange);