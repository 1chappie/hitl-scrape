var depthRange = document.getElementById('depthRange');
var depthVal = document.getElementById('depthVal');
var thresholdRange = document.getElementById('thresholdRange');
var thresholdVal = document.getElementById('thresholdVal');
var selectionFs = document.getElementById('selectionFs');

var scopeSelectBtn = document.getElementById('scopeSelectBtn');
var scopeClearBtn = document.getElementById('scopeClearBtn');
var scopeDepthRange = document.getElementById('scopeDepthRange');
var scopeDepthVal = document.getElementById('scopeDepthVal');
var scopeWarnEmoji = document.getElementById('scopeWarnEmoji');

var currentThreshold = parseFloat(thresholdRange.value);
var currentDepth = parseInt(depthRange.value, 10);
var hasSelection = false;
var scopeActive = false;

// update "ancestor lift" depth
function onDepthInput() {
    if (lockedForNumbered()) {
        blockLocked('Depth is locked in Numbered - change pagination to edit (table will be cleared)');
        return;
    }
    var v = parseInt(depthRange.value, 10);
    if (isNaN(v)) { v = 0; }
    currentDepth = v;
    depthVal.textContent = String(v);
    try { webview.send('set-depth', currentDepth); } catch (err) { }
    showToast('info', 'Depth → ' + String(currentDepth));
}

function onThresholdInput() {
    if (lockedForNumbered()) {
        blockLocked('Similarity is locked in Numbered - change pagination to edit (table will be cleared)');
        return;
    }
    var v = parseFloat(thresholdRange.value);
    if (isNaN(v)) { v = currentThreshold; }
    currentThreshold = v;
    thresholdVal.textContent = currentThreshold.toFixed(2);
    try { webview.send('set-threshold', currentThreshold); } catch (err) { }
    showToast('info', 'Similarity → ' + currentThreshold.toFixed(2));
}

function onScopeSelectClick() {
    if (lockedForNumbered()) {
        blockLocked('Scope controls are locked in Numbered - change pagination to edit (table will be cleared)');
        return;
    }
    try { webview.send('begin-scope-pick'); } catch (err) { }
    showToast('pending', 'Scope selection: RIGHT-CLICK the container to limit the search. Press Esc to cancel.', { persist: true });
}

function onScopeClearClick() {
    if (lockedForNumbered()) {
        blockLocked('Scope controls are locked in Numbered - change pagination to edit (table will be cleared)');
        return;
    }
    try { webview.send('clear-scope'); } catch (err) { }
}

function onScopeDepthInput() {
    if (lockedForNumbered()) {
        scopeDepthRange.value = scopeDepthVal.textContent;
        blockLocked('Scope controls are locked in Numbered - change pagination to edit (table will be cleared)'); // Toast. //
        return;
    }
    if (!scopeActive) { return; }
    var v = parseInt(scopeDepthRange.value, 10);
    if (isNaN(v)) { v = 0; }
    scopeDepthVal.textContent = String(v);
    try { webview.send('set-scope-depth', v); } catch (err) { }
    try { webview.send('recompute-now'); } catch (err) { }
}

function onEscCancelScope(e) {
    if (e && e.key === 'Escape') { try { webview.send('cancel-scope-pick'); } catch (err) { } }
}

depthRange.addEventListener('input', onDepthInput);
thresholdRange.addEventListener('input', onThresholdInput);
scopeSelectBtn.addEventListener('click', onScopeSelectClick);
scopeClearBtn.addEventListener('click', onScopeClearClick);
scopeDepthRange.addEventListener('input', onScopeDepthInput);
document.addEventListener('keydown', onEscCancelScope);