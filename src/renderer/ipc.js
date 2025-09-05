// central inbound IPC handler for messages from the webview
function onWebviewIpc(e) {
    var channel = e && e.channel ? e.channel : '';
    var args = e && e.args ? e.args : [];

    if (channel === 'element-selected') { // user clicked on anchor
        hasSelection = true;

        requestSelectorGenerated().then(function (gen) {
            var selector = (gen && gen.selector) ? gen.selector : '';
            selectorValueEl.textContent = selector;

            if (exportOptions.textMode === 'leaf') {
                var shouldReset = !isLockedNumbered;
                refreshLeafFilterUI(shouldReset).then(function () {
                    rebuildFromWebview(paginationMode === 'numbered').then(function () {
                        if (selector && selector.length > 0) {
                            showToast('success', 'Selected. Synthesized selector: ' + selector);
                        } else {
                            showToast('success', 'Element selected');
                        }
                        updateActionButtons();
                    });
                });
            } else { // full text
                rebuildFromWebview(paginationMode === 'numbered').then(function () {
                    if (selector && selector.length > 0) {
                        showToast('success', 'Selected. Synthesized selector: ' + selector);
                    } else {
                        showToast('success', 'Element selected');
                    }
                    updateActionButtons();
                });
            }
        });
        return;
    }

    if (channel === 'matches-updated') { // engine found matches
        if (!isReorderOpen) {
            var merge = (paginationMode !== 'none');
            rebuildFromWebview(merge);
        }
        return;
    }

    if (channel === 'matches-appended') { // matches were appended
        if (!isReorderOpen && paginationMode === 'scroll') { // only on scroll
            rebuildFromWebview(true);
        }
        return;
    }

    if (channel === 'scope-picked') { // webview confirmed scope picked
        hideToast();
        scopeActive = true;
        scopeWarnEmoji.classList.add('active');
        scopeClearBtn.disabled = false;
        scopeDepthRange.disabled = true;
        showToast('success', 'Scope set. Matching is now limited inside the yellow container');
        try { webview.send('recompute-now'); } catch (err) { } // ask to recompute under the new scope
        return;
    }

    if (channel === 'scope-ready') { // webview confirms scope calculated
        var payload = (args && args[0]) ? args[0] : {};
        var depth = (typeof payload.depth === 'number') ? payload.depth : 0;
        scopeDepthRange.disabled = false;
        scopeDepthRange.value = String(depth);
        scopeDepthVal.textContent = String(depth);
        return;
    }

    if (channel === 'scope-cleared') { // webview confirmed scope cleared
        hideToast();
        scopeActive = false;
        scopeWarnEmoji.classList.remove('active');
        scopeClearBtn.disabled = true;
        scopeDepthRange.disabled = true;
        scopeDepthRange.value = '0';
        scopeDepthVal.textContent = '0';
        showToast('info', 'Scope cleared. Matching considers the whole page again');
        try { webview.send('recompute-now'); } catch (err) { } // recompute without scope
        return;
    }

    if (channel === 'scope-cancelled') {
        hideToast();
        showToast('info', 'Scope selection cancelled');
        return;
    }
}

webview.addEventListener('ipc-message', onWebviewIpc);