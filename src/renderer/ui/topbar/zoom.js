var zoomInBtn = document.getElementById('zoomInBtn');
var zoomOutBtn = document.getElementById('zoomOutBtn');
var zoomFactor = 1.0;

function getZoom() {
    return new Promise(function (resolve) {
        try {
            webview.getZoomFactor(function (z) {
                if (typeof z === 'number' && !isNaN(z)) { resolve(z); } else { resolve(zoomFactor); }
            });
        } catch (err) {
            resolve(zoomFactor);
        }
    });
}

function onZoomInClick() {
    getZoom().then(function (z) {
        var next = z + 0.1;
        if (next > 3) { next = 3; } // 3 max
        zoomFactor = next;
        try { webview.setZoomFactor(zoomFactor); } catch (err) { }
    });
}

function onZoomOutClick() {
    getZoom().then(function (z) {
        var next = z - 0.1;
        if (next < 0.25) { next = 0.25; } // min 0.25
        zoomFactor = next;
        try { webview.setZoomFactor(zoomFactor); } catch (err) { }
    });
}

zoomInBtn.addEventListener('click', onZoomInClick);
zoomOutBtn.addEventListener('click', onZoomOutClick);