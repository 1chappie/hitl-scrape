// The files will be concatenated into a single bundle, as i found this to be the path of "least resistance"
// towards modularising the logic. I decided to go with this "primitive" approach, because the alternatives
// involved way too much boilerplate and tooling for the scope of this project

var ipcRenderer = require('electron').ipcRenderer;

// right click for selection
window.addEventListener('contextmenu', function (ev) {
    ev.preventDefault();
    if (scopePickMode === true) {
        scopePickMode = false;
        scopeBaseEl = ev.target;
        scopeRoot = getNthAncestor(scopeBaseEl, scopeDepth);
        updateScopeOverlayRect();
        try { ipcRenderer.sendToHost('scope-picked', {}); } catch (err) { }
        try { ipcRenderer.sendToHost('scope-ready', { depth: scopeDepth }); } catch (err2) { }
        return;
    }

    currentClickedEl = ev.target;
    selectedNode = getNthAncestor(currentClickedEl, currentDepth);
    setOverlayRectForNodeOrRect(selectedNode, null, ensureSelectionOverlay());

    if (updateOnScroll !== true) {
        globalEls = new WeakSet();
        globalMatches = [];
    }

    computeMatchesPipeline(selectedNode, currentThreshold);

    try {
        var rect = (selectedNode && typeof selectedNode.getBoundingClientRect === 'function') ? selectedNode.getBoundingClientRect() : null;
        ipcRenderer.sendToHost('element-selected', {
            depth: currentDepth,
            rect: rect,
            nodeInfo: captureNodeInfo(selectedNode)
        });
    } catch (err3) { }
}, true);

window.addEventListener('mousemove', function (ev) {
    var target = getNthAncestor(ev.target, currentDepth);
    var hov = ensureHoverOverlay(); // dashed live preview
    setOverlayRectForNodeOrRect(target, null, hov);
}, true);