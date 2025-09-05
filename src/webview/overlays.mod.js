var overlay = null;
var hoverOverlay = null;
var scopeOverlay = null;
var matchOverlays = [];

// main selection overlay - solid red
function ensureSelectionOverlay() {
    if (overlay !== null) { return overlay; }
    overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.border = '2px solid red';
    overlay.style.background = 'rgba(255,0,0,0.08)';
    overlay.style.zIndex = '2147483647';
    overlay.style.pointerEvents = 'none';
    overlay.style.top = '0'; overlay.style.left = '0';
    overlay.style.width = '0'; overlay.style.height = '0';
    overlay.style.boxSizing = 'border-box';
    overlay.style.transition = 'all 60ms ease-out';
    document.documentElement.appendChild(overlay); // WEBVIEW DOM!! - as these scripts are self-contained to the guest webview
    return overlay;
}

// hover overyaly - dashed line
function ensureHoverOverlay() {
    if (hoverOverlay !== null) { return hoverOverlay; }
    hoverOverlay = document.createElement('div');
    hoverOverlay.style.position = 'fixed';
    hoverOverlay.style.border = '1px dashed red';
    hoverOverlay.style.background = 'transparent';
    hoverOverlay.style.zIndex = '2147483646';
    hoverOverlay.style.pointerEvents = 'none';
    hoverOverlay.style.top = '0'; hoverOverlay.style.left = '0';
    hoverOverlay.style.width = '0'; hoverOverlay.style.height = '0';
    hoverOverlay.style.boxSizing = 'border-box';
    document.documentElement.appendChild(hoverOverlay);
    return hoverOverlay;
}

// scope overlay - yellow
function ensureScopeOverlay() {
    if (scopeOverlay !== null) { return scopeOverlay; }
    scopeOverlay = document.createElement('div');
    scopeOverlay.style.position = 'fixed';
    scopeOverlay.style.border = '1px solid rgba(255,196,0,0.7)';
    scopeOverlay.style.background = 'rgba(255,213,0,0.12)';
    scopeOverlay.style.zIndex = '2147483644';
    scopeOverlay.style.pointerEvents = 'none';
    scopeOverlay.style.top = '0'; scopeOverlay.style.left = '0';
    scopeOverlay.style.width = '0'; scopeOverlay.style.height = '0';
    scopeOverlay.style.boxSizing = 'border-box';
    document.documentElement.appendChild(scopeOverlay);
    return scopeOverlay;
}

// precisely position the overlay on the appropriate element
function setOverlayRectForNodeOrRect(node, rect, overlayNode) {
    if (overlayNode === null) { return; }
    if (node === null && rect === null) {
        overlayNode.style.width = '0'; overlayNode.style.height = '0';
        return;
    }
    var r = null;
    if (rect !== null) {
        r = rect;
    } else if (node !== null && typeof node.getBoundingClientRect === 'function') {
        r = node.getBoundingClientRect();
    } else {
        return;
    }
    var x = Math.floor((r.x !== undefined ? r.x : r.left) || 0);
    var y = Math.floor((r.y !== undefined ? r.y : r.top) || 0);
    var w = Math.ceil((r.width !== undefined ? r.width : (r.right - r.left)) || 0);
    var h = Math.ceil((r.height !== undefined ? r.height : (r.bottom - r.top)) || 0);
    overlayNode.style.transform = 'translate(' + String(x) + 'px, ' + String(y) + 'px)';
    overlayNode.style.width = String(w) + 'px';
    overlayNode.style.height = String(h) + 'px';
}

function clearMatchOverlays() {
    var i = 0;
    while (i < matchOverlays.length) {
        try { matchOverlays[i].remove(); } catch (err) { }
        i = i + 1;
    }
    matchOverlays = [];
}

function drawMatchOverlays(matches) {
    clearMatchOverlays();
    var i = 0;
    while (i < matches.length) {
        var d = document.createElement('div');
        d.style.position = 'fixed';
        d.style.border = '1px solid red';
        d.style.background = 'rgba(255,0,0,0.05)';
        d.style.zIndex = '2147483645';
        d.style.pointerEvents = 'none';
        setOverlayRectForNodeOrRect(matches[i].el, null, d);
        document.documentElement.appendChild(d);
        matchOverlays.push(d);
        i = i + 1;
    }
}

function updateScopeOverlayRect() {
    if (scopeRoot === null) {
        if (scopeOverlay !== null) {
            scopeOverlay.style.width = '0';
            scopeOverlay.style.height = '0';
        }
        return;
    }
    var ov = ensureScopeOverlay();
    setOverlayRectForNodeOrRect(scopeRoot, null, ov);
}

function refreshAllOverlays() {
    if (selectedNode !== null) { setOverlayRectForNodeOrRect(selectedNode, null, ensureSelectionOverlay()); }
    if (scopeRoot !== null) { updateScopeOverlayRect(); }
    drawMatchOverlays(lastComputedMatches);
}
window.addEventListener('resize', refreshAllOverlays, true);
window.addEventListener('scroll', refreshAllOverlays, true);
