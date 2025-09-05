var selectorValueEl = document.getElementById('selectorValue');

function requestSelectorGenerated() {
    return new Promise(function (resolve) {
        function handler(e) {
            if (e && e.channel === 'selector-generated') {
                webview.removeEventListener('ipc-message', handler);
                var payload = e.args && e.args[0] ? e.args[0] : null;
                resolve(payload);
            }
        }
        webview.addEventListener('ipc-message', handler);
        try { webview.send('generate-selector'); } catch (err) { resolve(null); }
    });
}