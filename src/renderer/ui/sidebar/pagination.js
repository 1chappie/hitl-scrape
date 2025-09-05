var paginationMode = 'none'; // none, scroll, numbered
var numberedWarnEmoji = document.getElementById('numberedWarnEmoji');

var isLockedNumbered = false;

// used when leaving numbered mode
function clearOutputOnly() {
    resetFieldOrder('leave numbered');
    applyTableRows([], 0);
    renderPreview(null, true);
    showToast('info', 'Output cleared due to leaving Numbered.');
    numberedWarnEmoji.classList.remove('active');
    updateActionButtons();
}

// scroll = append on DOM growth, numbered = append on selection, none = replace on update
(function bindPaginationRadios() {
    var radios = document.querySelectorAll('input[name="paginationMode"]');
    for (var i = 0; i < radios.length; i++) {
        (function (r) {
            r.addEventListener('change', function () {
                var previous = paginationMode;
                paginationMode = r.value;

                if (paginationMode === 'scroll') {
                    try { webview.send('set-update-on-scroll', true); } catch (err) { }
                    showToast('info', 'Pagination: Scroll - appending as you scroll');
                    setLocked(false);
                    if (previous === 'numbered') { clearOutputOnly(); } // leaving Numbered clears output
                } else if (paginationMode === 'numbered') {
                    try { webview.send('set-update-on-scroll', false); } catch (err) { }
                    showToast('info', 'Pagination: Numbered - each new selection appends (controls locked for consistency)');
                    setLocked(true);
                    numberedWarnEmoji.classList.add('active');
                } else {
                    try { webview.send('set-update-on-scroll', false); } catch (err) { }
                    showToast('info', 'Pagination: None');
                    setLocked(false);
                    if (previous === 'numbered') { clearOutputOnly(); }
                }
            });
        })(radios[i]);
    }
})();

// enable/ disable ui sections when numbered is active to prevent odd behaviour
function setLocked(on) {
    isLockedNumbered = !!on;
    numberedWarnEmoji.classList.toggle('active', isLockedNumbered);
    depthRange.disabled = on;
    thresholdRange.disabled = on;
    var radios = document.querySelectorAll('input[name="textMode"]');
    for (var i = 0; i < radios.length; i++) { radios[i].disabled = on; }
    var checks = document.querySelectorAll('.attrChk');
    for (var j = 0; j < checks.length; j++) { checks[j].disabled = on; }
    var inputs = leafListEl.querySelectorAll('input[type="checkbox"]');
    for (var k = 0; k < inputs.length; k++) { inputs[k].disabled = on; }
    leafSelectAllBtn.disabled = on;
    leafClearAllBtn.disabled = on;
    scopeSelectBtn.disabled = on;
    scopeClearBtn.disabled = on;
    scopeDepthRange.disabled = (on || !scopeActive);
    if (on) { document.body.classList.add('locked'); } else {
        document.body.classList.remove('locked');
    }
}

function lockedForNumbered() { return isLockedNumbered; }

function blockLocked(msg) { showToast('pending', msg); } // toast when user tries to click on locked stuff

// intercept pointer events 
(function setupLockedPointerSwallow() {
    var sections = [selectionFs, extractionFs];
    for (var i = 0; i < sections.length; i++) {
        (function (fs) {
            fs.addEventListener('pointerdown', function (e) {
                if (!lockedForNumbered()) { return; }
                var target = e.target;
                if (target && target.closest && target.closest('input,button,label,.helpIcon')) {
                    e.preventDefault();
                    e.stopPropagation();
                    blockLocked('Locked in Numbered mode - switch pagination to edit (table will be cleared)'); // Explain. //
                }
            }, true);
        })(sections[i]);
    }
})();