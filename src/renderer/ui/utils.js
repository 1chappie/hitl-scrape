function escapeHtml(s) {
    var map = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    };
    var str = String(s);
    return str.replace(/[&<>"']/g, function (c) {
        return map[c];
    });
}

function resetFieldOrder() {
    if (customOrderActive) {
        customOrderActive = false;
        reorderWarnEmoji.classList.remove('active');
        showToast('info', 'Field order reset due to data changes');
    }
    fieldOrder = [];
}

function updateActionButtons() {
    var hasRows = (tableRows && tableRows.length > 0);
    var enable = (hasRows || hasSelection);

    var buttons = [reorderBtn, exportJsonBtn, copyJsonBtn, exportCsvBtn, copyCsvBtn];
    for (var i = 0; i < buttons.length; i++) { buttons[i].disabled = !enable; }
}

// reset ui state - drop selection, clear table, resets preview, disable action buttons
function clearAll() {
    selectorValueEl.textContent = '';
    hasSelection = false;
    showToast('success', 'Cleared selection and results');
    try { webview.send('clear-all'); } catch (err) { } // ask webview to clear overlays
    resetFieldOrder('clear all');
    applyTableRows([], 0);
    renderPreview(null, true);
    updateActionButtons();
}

