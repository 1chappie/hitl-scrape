var urlInput = document.getElementById('urlInput');
var goBtn = document.getElementById('goBtn');
var backBtn = document.getElementById('backBtn');
var refreshBtn = document.getElementById('refreshBtn');

var currentURL = '';


// add https, set webview
function navigate() {
    var raw = (urlInput.value || '').trim();
    if (!raw) { return; }
    var hasProto = /^https?:\/\//i.test(raw);
    var full = hasProto ? raw : ('https://' + raw);
    try { webview.src = full; } catch (err) { }
    showToast('info', 'Loading URL…');
}

//get new url when page updates
function safeURL() {
    try {
        if (typeof webview.getURL === 'function') { return webview.getURL() || ''; }
    } catch (err) { }
    return '';
}

function onDidFinishLoad() {
    try { webview.send('set-threshold', currentThreshold); } catch (err) { }
    try { webview.send('set-depth', currentDepth); } catch (err) { }
    try { webview.send('set-export-options', exportOptionsPayload()); } catch (err) { }
    try { webview.setZoomFactor(zoomFactor); } catch (err) { }
    try { webview.send('set-update-on-scroll', paginationMode === 'scroll'); } catch (err) { }

    currentURL = safeURL();
    if (currentURL) { urlInput.value = currentURL; }

    resetFieldOrder();

    getTableRows().then(function (data) {
        var incomingRows = (data && data.rows) ? data.rows : [];
        var incomingFieldCount = (data && data.fieldCount) ? data.fieldCount : 0;

        if (paginationMode === 'numbered') {
            var merged = mergeRows(tableRows, incomingRows);
            applyTableRows(merged, incomingFieldCount);
        } else {
            applyTableRows(incomingRows, incomingFieldCount);
        }

        showToast('success', 'Page ready');

        if (exportOptions.textMode === 'leaf') {
            refreshLeafFilterUI(false).then(function () {
                updateActionButtons();
            });
        } else {
            updateActionButtons();
        }
    });
}

function onBackClick() {
    try { webview.goBack(); } catch (err) { }
}

function onRefreshClick() {
    try { webview.reload(); } catch (err) { }
}

function onGoClick() { navigate(); }

function onUrlKeydown(e) {
    if (e && e.key === 'Enter') { navigate(); }
}

function onDidNavigate(e) {
    if (e && e.url) { urlInput.value = e.url; }
}

function onDidNavigateInPage(e) {
    if (e && e.url) { urlInput.value = e.url; }
}

goBtn.addEventListener('click', onGoClick);
urlInput.addEventListener('keydown', onUrlKeydown);
backBtn.addEventListener('click', onBackClick);
refreshBtn.addEventListener('click', onRefreshClick);

webview.addEventListener('did-finish-load', onDidFinishLoad);
webview.addEventListener('did-navigate', onDidNavigate);
webview.addEventListener('did-navigate-in-page', onDidNavigateInPage);

