// centralization of outbound and inbound IPC (from webview to host electron window)
// works as a de-facto controller

ipcRenderer.on('get-leaf-schema', function () {
    var entries = [];
    if (selectedNode !== null) { entries = buildLeafSchemaEntries(selectedNode); }
    try { ipcRenderer.sendToHost('leaf-schema', { entries: entries, total: entries.length }); } catch (err) { }
});

ipcRenderer.on('get-table-rows', function () {
    var seen = new Set();
    var rows = [];
    var i = 0;
    while (i < globalMatches.length) {
        var r = globalMatches[i];
        var f = buildFieldsForElement(r.el);
        var key = '';
        if (exportOptions && exportOptions.dedupe) {
            try { key = JSON.stringify(f); } catch (err) { key = String(i) + '-' + String(r.uid); }
            if (seen.has(key)) { i = i + 1; continue; }
            seen.add(key);
        } else {
            key = String(i) + '-' + String(r.uid);
        }
        rows.push({ uid: r.uid, score: r.score, fields: f });
        i = i + 1;
    }
    var fieldCount = 0;
    if (rows.length > 0 && rows[0].fields) { fieldCount = rows[0].fields.length; }
    try { ipcRenderer.sendToHost('table-rows', { rows: rows, fieldCount: fieldCount }); } catch (err) { }
});

ipcRenderer.on('get-match-preview', function (_e, uid) {
    var rec = null;
    var i = 0;
    while (i < globalMatches.length) {
        if (globalMatches[i].uid === uid) { rec = globalMatches[i]; break; }
        i = i + 1;
    }
    if (rec === null) {
        var j = 0;
        while (j < lastComputedMatches.length) {
            if (lastComputedMatches[j].uid === uid) { rec = lastComputedMatches[j]; break; }
            j = j + 1;
        }
    }
    if (rec === null) { return; }

    var el = rec.el;
    var text = null;
    var leafItems = null;
    if (exportOptions && exportOptions.textMode === 'full') {
        text = sanitizeString((el.innerText || '').trim());
    } else {
        var lines = [];
        var keys = (exportOptions && exportOptions.leafKeepKeys) ? exportOptions.leafKeepKeys : [];
        var map = collectLeafTextMapFor(el);
        var k = 0;
        while (k < keys.length) {
            var key = keys[k];
            var val = map.hasOwnProperty(key) ? map[key] : '';
            lines.push({ key: key, text: sanitizeString(val) });
            k = k + 1;
        }
        leafItems = lines;
    }

    var rawAttrs = harvestAttributesFor(el);
    var attrs = {};
    var names = Object.keys(rawAttrs);
    var m = 0;
    while (m < names.length) {
        var nm = names[m];
        attrs[nm] = rawAttrs[nm];
        m = m + 1;
    }

    var info = captureNodeInfo(el);
    var parts = partsByUid.get(uid) || null;

    try {
        ipcRenderer.sendToHost('match-preview', {
            uid: uid,
            tag: info.tag,
            classes: info.classes,
            text: text,
            leafItems: leafItems,
            attrs: attrs,
            selector: buildSimpleCssPath(el),
            parts: parts,
            score: rec.score
        });
    } catch (err) { }
});


ipcRenderer.on('set-update-on-scroll', function (_e, on) {
    updateOnScroll = !!on;
    if (mo !== null) {
        try { mo.disconnect(); } catch (err) { }
        mo = null;
    }
    if (updateOnScroll === true) {
        mo = new MutationObserver(function () { scheduleAppendDebounced(); });
        try { mo.observe(document, { childList: true, subtree: true }); } catch (err2) { }
        window.addEventListener('scroll', scheduleAppendDebounced, { passive: true, capture: true });
    } else {
        window.removeEventListener('scroll', scheduleAppendDebounced, true);
    }
});

ipcRenderer.on('set-accumulate-once', function () {
    accumulateOnce = true;
});

ipcRenderer.on('recompute-now', function () {
    if (selectedNode !== null) {
        computeMatchesPipeline(selectedNode, currentThreshold);
    }
});

ipcRenderer.on('set-depth', function (_e, depth) {
    var v = (depth | 0);
    if (v < 0) { v = 0; }
    currentDepth = v;
    if (currentClickedEl !== null) {
        selectedNode = getNthAncestor(currentClickedEl, currentDepth);
        setOverlayRectForNodeOrRect(selectedNode, null, ensureSelectionOverlay());
        computeMatchesPipeline(selectedNode, currentThreshold);
    }
});

ipcRenderer.on('set-threshold', function (_e, thr) {
    var v = Number(thr);
    if (!isFinite(v)) { v = 0.65; }
    if (v < 0) { v = 0; }
    if (v > 1) { v = 1; }
    currentThreshold = v;
    if (selectedNode !== null) {
        computeMatchesPipeline(selectedNode, currentThreshold);
    }
});

ipcRenderer.on('set-export-options', function (_e, opts) {
    if (!opts) { return; }
    if (typeof opts.textMode === 'string') { exportOptions.textMode = opts.textMode; }
    if (typeof opts.dedupe === 'boolean') { exportOptions.dedupe = opts.dedupe; }
    if (opts.attrs && opts.attrs.length >= 0) {
        exportOptions.attrs = [];
        var i = 0;
        while (i < opts.attrs.length) { exportOptions.attrs.push(opts.attrs[i]); i = i + 1; }
    }
    if (opts.leafKeepKeys && opts.leafKeepKeys.length >= 0) {
        exportOptions.leafKeepKeys = [];
        var j = 0;
        while (j < opts.leafKeepKeys.length) { exportOptions.leafKeepKeys.push(opts.leafKeepKeys[j]); j = j + 1; }
    }
    if (opts.sanitize && typeof opts.sanitize === 'object') {
        if (!exportOptions.sanitize) { exportOptions.sanitize = { trim: true, normalize: true }; }
        if (typeof opts.sanitize.trim === 'boolean') { exportOptions.sanitize.trim = opts.sanitize.trim; }
        if (typeof opts.sanitize.normalize === 'boolean') { exportOptions.sanitize.normalize = opts.sanitize.normalize; }
    }
});

ipcRenderer.on('clear-all', function () {
    selectedNode = null;
    currentClickedEl = null;
    clearMatchOverlays();
    if (overlay !== null) { overlay.style.width = '0'; overlay.style.height = '0'; }
    if (hoverOverlay !== null) { hoverOverlay.style.width = '0'; hoverOverlay.style.height = '0'; }
    globalEls = new WeakSet();
    globalMatches = [];
    lastComputedMatches = [];
    try { ipcRenderer.sendToHost('matches-updated', {}); } catch (err) { }
});


ipcRenderer.on('begin-scope-pick', function () {
    scopePickMode = true;
});

ipcRenderer.on('cancel-scope-pick', function () {
    if (scopePickMode !== true) { return; }
    scopePickMode = false;
    try { ipcRenderer.sendToHost('scope-cancelled', {}); } catch (err) { }
});

ipcRenderer.on('set-scope-depth', function (_e, depth) {
    var v = (depth | 0);
    if (v < 0) { v = 0; }
    scopeDepth = v;
    if (scopeBaseEl !== null) {
        scopeRoot = getNthAncestor(scopeBaseEl, scopeDepth);
        updateScopeOverlayRect();
    }
});

ipcRenderer.on('clear-scope', function () {
    scopePickMode = false;
    scopeBaseEl = null;
    scopeRoot = null;
    scopeDepth = 0;
    if (scopeOverlay !== null) { scopeOverlay.style.width = '0'; scopeOverlay.style.height = '0'; }
    try { ipcRenderer.sendToHost('scope-cleared', {}); } catch (err) { }
});


ipcRenderer.on('scroll-to-match', function (_e, uid) {
    var rec = null;
    var i = 0;
    while (i < globalMatches.length) {
        if (globalMatches[i].uid === uid) { rec = globalMatches[i]; break; }
        i = i + 1;
    }
    if (rec === null) {
        var j = 0;
        while (j < lastComputedMatches.length) {
            if (lastComputedMatches[j].uid === uid) { rec = lastComputedMatches[j]; break; }
            j = j + 1;
        }
    }
    if (rec === null) { return; }
    try { rec.el.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' }); } catch (err) { }
    setTimeout(function () {
        setOverlayRectForNodeOrRect(rec.el, null, ensureSelectionOverlay());
    }, 120);
});

ipcRenderer.on('generate-selector', function () {
    var nodes = [];
    if (globalMatches.length > 0) {
        var i = 0;
        while (i < globalMatches.length) {
            nodes.push(globalMatches[i].el);
            i = i + 1;
        }
    } else if (selectedNode !== null) {
        nodes.push(selectedNode);
    }
    if (nodes.length === 0) {
        try { ipcRenderer.sendToHost('selector-generated', { selector: '', hits: 0, coverage: 0 }); } catch (err) { }
        return;
    }

    var first = nodes[0];
    var tag = first.tagName ? first.tagName.toLowerCase() : '';

    var classFreq = new Map();
    var a = 0;
    while (a < nodes.length) {
        var el = nodes[a];
        if (el.classList) {
            var b = 0;
            while (b < el.classList.length) {
                var c = el.classList[b];
                var prev = classFreq.get(c);
                if (prev === undefined) { classFreq.set(c, 1); }
                else { classFreq.set(c, prev + 1); }
                b = b + 1;
            }
        }
        a = a + 1;
    }

    var threshold = Math.ceil(nodes.length * 0.6);
    var keep = [];
    var entries = Array.from(classFreq.entries());
    var e = 0;
    while (e < entries.length) {
        var kv = entries[e];
        var cname = kv[0];
        var count = kv[1];
        if (count >= threshold) { keep.push(cname); }
        e = e + 1;
    }

    var selector = tag;
    var i2 = 0;
    while (i2 < keep.length) {
        var cls = keep[i2];
        var safe = cls;
        if (typeof CSS !== 'undefined' && CSS && typeof CSS.escape === 'function') {
            try { safe = CSS.escape(cls); } catch (err2) { safe = cls; }
        }
        selector = selector + '.' + safe;
        i2 = i2 + 1;
    }

    var hits = 0;
    try { hits = document.querySelectorAll(selector).length; } catch (err3) { hits = 0; }

    try { ipcRenderer.sendToHost('selector-generated', { selector: selector, hits: hits, coverage: 0 }); } catch (err4) { }
});