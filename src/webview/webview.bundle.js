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

function sanitizeString(value) {
    if (typeof value !== 'string') { return value; }
    var out = value;
    if (exportOptions && exportOptions.sanitize && exportOptions.sanitize.trim) {
        out = out.trim();
    }
    if (exportOptions && exportOptions.sanitize && exportOptions.sanitize.normalize) {
        out = out.replace(/\s+/g, ' ');
    }
    return out;
}

function scheduleAppendDebounced() { // smooth out bursts
    if (selectedNode === null) { return; }
    if (appendTimer !== null) { clearTimeout(appendTimer); appendTimer = null; }
    appendTimer = setTimeout(function () {
        computeMatchesPipeline(selectedNode, currentThreshold);
    }, 180);
}

// lift a node by n parent steps (depth generalization)
function getNthAncestor(node, steps) {
    var current = node;
    var i = 0;
    while (i < steps && current !== null && current.parentElement !== null) {
        current = current.parentElement; // climb a parent up
        i = i + 1;
    }
    if (current === null) { return node; } // if we got out, return original node
    return current;
}

// build a short path that can be easily read (for preview and debug, not used for matching)
function buildSimpleCssPath(node) {
    if (node === null) { return ''; }
    var parts = [];
    var cur = node;
    var limit = 0;
    while (cur !== null && cur.nodeType === 1 && limit < 6) {// stop at 6 segments
        var tagName = cur.tagName ? cur.tagName.toLowerCase() : '';
        var cls = '';
        if (cur.className && typeof cur.className === 'string') {
            var tokens = cur.className.trim().split(/\s+/);
            var chosen = [];
            var i = 0;
            while (i < tokens.length && chosen.length < 2) { // picking only 2 class names
                if (tokens[i]) { chosen.push(tokens[i]); }
                i = i + 1;
            }
            if (chosen.length > 0) {
                cls = '.' + chosen.join('.'); // join with dots
            }
        }
        parts.unshift(tagName + cls); // add the new segment at the beginning of the array
        cur = cur.parentElement;
        limit = limit + 1;
    }
    return parts.join(' > '); // and show ancestry
}

// build :nth-of-type based path from ancestor to descendant element
// https://developer.mozilla.org/en-US/docs/Web/CSS/:nth-of-type
function pathFromAncestor(ancestor, node) { // LOCAL css path
    var parts = [];
    var cur = node;
    while (cur !== null && cur !== ancestor) {
        if (!cur.tagName) { break; }
        var tag = cur.tagName.toLowerCase();

        // count how many previous siblings have the same tag
        var idx = 1;
        var sib = cur;
        while (sib !== null && sib.previousElementSibling !== null) {
            sib = sib.previousElementSibling;
            if (sib && sib.tagName && sib.tagName.toLowerCase() === tag) { // if sibling ahs the same tag
                idx = idx + 1;
            }
        }

        parts.unshift(tag + ':nth-of-type(' + String(idx) + ')');
        cur = cur.parentElement;
    }
    return parts.join('>');
}

// push innerTaxt split lines for a leaf element into the schema entries
function pushElementLeafLines(entries, root, leafEl) {// adds {key, path, lineIndex, tag, text} for each non-empty line
    var path = pathFromAncestor(root, leafEl); // compute local :nth-of-type path from root to leafEl
    var txt = (leafEl.innerText || ''); // read user-visible text from the element
    txt = txt.trim();
    if (txt.length === 0) { return; }
    var lines = txt.split(/\r?\n/); // split by lines
    var i = 0;
    while (i < lines.length) {
        var s = lines[i] ? lines[i].trim() : '';
        if (s.length > 0) {
            var obj = {
                key: path + '::L' + String(i), // unique key = path + line index
                path: path,
                lineIndex: i,
                tag: leafEl.tagName ? leafEl.tagName.toLowerCase() : '',
                text: s
            };
            entries.push(obj);
        }
        i = i + 1;
    }
}

function pushTextNodeLeafLines(entries, root, textNode) { // adds entries for raw text nodes
    var raw = (textNode.nodeValue || '');
    raw = raw.replace(/\s+/g, ' ');
    raw = raw.trim();
    if (raw.length === 0) { return; }
    var parent = textNode.parentElement ? textNode.parentElement : root;
    var p = pathFromAncestor(root, parent);
    var lines = raw.split(/\r?\n/);
    var i = 0;
    while (i < lines.length) {
        var s = lines[i] ? lines[i].trim() : '';
        if (s.length > 0) {
            var obj = {
                key: p + '/text()::T' + String(i), // includes '/text()' plus T-index marker
                path: p + '/text()',
                lineIndex: i,
                tag: '#text', // pseudo-tag marker for text nodes
                text: s
            };
            entries.push(obj);
        }
        i = i + 1;
    }
}

// produces an array of leaf entries for the selected block. 
// for element leaves (no element-children) split the innerText by lines
// for text nodes, split nodeValue by lines
// each line is assigned a key part+per-line index
function buildLeafSchemaEntries(root) {
    var entries = [];
    if (root === null) { return entries; }
    if (!root.children || root.children.length === 0) { // if the root has no element-children, it is itself a leaf element
        pushElementLeafLines(entries, root, root); // push lines for the root’s innerText as leaf entries.
    }

    var walkerEl = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null); // create a TreeWalker to visit all element nodes below root
    var ok = walkerEl.nextNode(); // position the walker at the first element node
    while (ok) { // iterate until there are no more element nodes
        var node = walkerEl.currentNode;
        if (!node.children || node.children.length === 0) {
            pushElementLeafLines(entries, root, node);
        }
        ok = walkerEl.nextNode();
    }

    var walkerText = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null); // create a TreeWalker to visit all TEXT nodes under root
    var ok2 = walkerText.nextNode();
    while (ok2) {
        var tn = walkerText.currentNode;
        pushTextNodeLeafLines(entries, root, tn);
        ok2 = walkerText.nextNode();
    }

    return entries;
}


// mirror buildLeafSchemaEntries but returns a dictionary keyed by the same keys
function collectLeafTextMapFor(root) {
    var map = {};
    if (root === null) { return map; }

    if (!root.children || root.children.length === 0) {
        var path = pathFromAncestor(root, root);
        var txt = (root.innerText || '');
        txt = txt.trim();
        if (txt.length > 0) {
            var lines = txt.split(/\r?\n/);
            var i = 0;
            while (i < lines.length) {
                var line = lines[i] ? lines[i].trim() : '';
                if (line.length > 0) {
                    map[path + '::L' + String(i)] = line;
                }
                i = i + 1;
            }
        }
    }

    var walkerEl = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
    var ok = walkerEl.nextNode();
    while (ok) {
        var node = walkerEl.currentNode;
        if (!node.children || node.children.length === 0) {
            var p = pathFromAncestor(root, node);
            var t = (node.innerText || '');
            t = t.trim();
            if (t.length > 0) {
                var linesEl = t.split(/\r?\n/);
                var j = 0;
                while (j < linesEl.length) {
                    var s = linesEl[j] ? linesEl[j].trim() : '';
                    if (s.length > 0) { map[p + '::L' + String(j)] = s; }
                    j = j + 1;
                }
            }
        }
        ok = walkerEl.nextNode();
    }

    var walkerText = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var ok2 = walkerText.nextNode();
    while (ok2) {
        var tn = walkerText.currentNode;
        var raw = (tn.nodeValue || '');
        raw = raw.replace(/\s+/g, ' ');
        raw = raw.trim();
        if (raw.length > 0) {
            var parent = tn.parentElement ? tn.parentElement : root;
            var path2 = pathFromAncestor(root, parent);
            var linesTx = raw.split(/\r?\n/);
            var k = 0;
            while (k < linesTx.length) {
                var s2 = linesTx[k] ? linesTx[k].trim() : '';
                if (s2.length > 0) { map[path2 + '/text()::T' + String(k)] = s2; }
                k = k + 1;
            }
        }
        ok2 = walkerText.nextNode();
    }

    return map;
}

// build a an attribute map for the requested attributes in exportOptions.attrs
function harvestAttributesFor(element) {
    var selection = new Set();
    if (exportOptions && exportOptions.attrs && exportOptions.attrs.length) {
        var i = 0;
        while (i < exportOptions.attrs.length) {
            selection.add(exportOptions.attrs[i]);
            i = i + 1;
        }
    }

    var out = {};

    if (selection.has('href')) {
        var ownHref = (typeof element.getAttribute === 'function') ? element.getAttribute('href') : null;
        var linkEl = null;
        if (ownHref) { linkEl = element; }
        else { linkEl = element.querySelector ? element.querySelector('a[href]') : null; }
        if (linkEl) { out.href = sanitizeString(linkEl.getAttribute('href')); }
    }

    if (selection.has('src')) {
        var ownSrc = (typeof element.getAttribute === 'function') ? element.getAttribute('src') : null;
        var srcEl = null;
        if (ownSrc) { srcEl = element; }
        else { srcEl = element.querySelector ? element.querySelector('[src]') : null; }
        if (srcEl) { out.src = sanitizeString(srcEl.getAttribute('src')); }
    }

    if (selection.has('alt')) {
        var ownAlt = (typeof element.getAttribute === 'function') ? element.getAttribute('alt') : null;
        var imgEl = null;
        if (ownAlt) { imgEl = element; }
        else { imgEl = element.querySelector ? element.querySelector('img[alt]') : null; }
        if (imgEl) { out.alt = sanitizeString(imgEl.getAttribute('alt')); }
    }

    if (selection.has('aria-label')) {
        var ownAria = (typeof element.getAttribute === 'function') ? element.getAttribute('aria-label') : null;
        if (ownAria) {
            out['aria-label'] = sanitizeString(ownAria);
        } else {
            var ar = element.querySelector ? element.querySelector('[aria-label]') : null;
            if (ar) { out['aria-label'] = sanitizeString(ar.getAttribute('aria-label')); }
        }
    }

    if (selection.has('data-*')) {
        var dataObj = {};
        if (element && element.attributes) {
            var j = 0;
            while (j < element.attributes.length) {
                var a = element.attributes[j];
                if ((a.name || '').indexOf('data-') === 0) {
                    dataObj[a.name] = sanitizeString(a.value);
                }
                j = j + 1;
            }
        }
        if (Object.keys(dataObj).length > 0) {
            try { out['data'] = JSON.stringify(dataObj); } catch (err) { /* ignore */ }
        }
    }

    return out;
}


function buildFieldsForElement(element) {
    var fields = [];

    if (exportOptions && exportOptions.textMode === 'full') {
        var t = (element.innerText || '');
        t = t.trim();
        fields.push(sanitizeString(t));
    } else {
        var keys = (exportOptions && exportOptions.leafKeepKeys) ? exportOptions.leafKeepKeys : [];
        var map = collectLeafTextMapFor(element);
        var i = 0;
        while (i < keys.length) {
            var key = keys[i];
            var val = (map.hasOwnProperty(key) ? map[key] : '');
            fields.push(sanitizeString(val));
            i = i + 1;
        }
    }

    var attrsOrder = (exportOptions && exportOptions.attrs) ? exportOptions.attrs : [];
    var bag = harvestAttributesFor(element);
    var j = 0;
    while (j < attrsOrder.length) {
        var name = attrsOrder[j];
        if (name === 'data-*') {
            fields.push(bag.hasOwnProperty('data') ? bag['data'] : '');
        } else {
            fields.push(bag.hasOwnProperty(name) ? bag[name] : '');
        }
        j = j + 1;
    }

    return fields;
}
var currentClickedEl = null;
var currentDepth = 0;
var currentThreshold = 0.65;

var exportOptions = {
  textMode: 'leaf', // leaf/ full
  dedupe: true,
  attrs: ['href'],
  leafKeepKeys: [],
  sanitize: { trim: true, normalize: true }
};

var selectedNode = null;
var uidCounter = 1;
var lastComputedMatches = [];
var partsByUid = new Map();

var updateOnScroll = false;
var accumulateOnce = false;
var globalEls = new WeakSet();
var globalMatches = [];

var mo = null; // mutation observer for scroll mode
var appendTimer = null; // debounce timer

var scopePickMode = false; // if true right click picks scope
var scopeBaseEl = null;
var scopeDepth = 0;
var scopeRoot = null;

// importance of parts overlap in matching
var WEIGHTS = {
  classes: 0.25,
  attrs: 0.20,
  ancestry: 0.20,  // shared ancestry
  structure: 0.15, // rough "shape" similarity
  text: 0.10,  // text length
  tag: 0.10
};

// extract a normalized vector for an element
function buildFeatureVector(element) {
  var tag = element.tagName ? element.tagName.toLowerCase() : '';
  var classSet = new Set();
  if (element.classList) {
    var iClass = 0; // index
    while (iClass < element.classList.length) {
      classSet.add(element.classList[iClass]);
      iClass += 1;
    }
  }

  var importantAttrs = ['role', 'aria-label', 'data-testid', 'data-test', 'data-qa', 'type', 'name', 'rel', 'title'];
  var attrPairs = new Set();
  if (element.attributes) {
    var iAttr = 0;
    while (iAttr < element.attributes.length) {
      var attr = element.attributes[iAttr];
      var nm = (attr.name || '').toLowerCase();
      var isData = (nm.indexOf('data-') === 0); // on data-* attribute
      if (importantAttrs.includes(nm) || isData) {
        attrPairs.add(nm + '=' + String(attr.value));
      }
      iAttr += 1;
    }
  }

  var childCount = (element.children && element.children.length) ? element.children.length : 0;
  var childCountBucket = childCount;
  if (childCountBucket > 10) { childCountBucket = 10; } // cap at 10

  var txt = (element.innerText || '');
  txt = txt.trim();
  var len = txt.length;
  var textBucket = 0;
  if (len === 0) { // using rough sizes. using the exact len would be counterproductive
    textBucket = 0;
  } else if (len < 20) {
    textBucket = 1;
  } else if (len < 80) {
    textBucket = 2;
  } else if (len < 200) {
    textBucket = 3;
  } else {
    textBucket = 4;
  }

  var ancestry = [];
  var cur = element;
  var steps = 0;
  while (steps < 4) { // we only go up 4 levels
    if (cur === null || cur.parentElement === null) { break; }
    cur = cur.parentElement;
    ancestry.push(cur.tagName ? cur.tagName.toLowerCase() : '');
    steps += 1;
  }

  return { tag: tag, classSet: classSet, attrPairs: attrPairs, childCountBucket: childCountBucket, textBucket: textBucket, ancestry: ancestry }; // a bit messy but works
}


function jaccardSimilarity(setA, setB) { // returns a value between [0,1]
  var aSize = setA.size || 0;
  var bSize = setB.size || 0;
  if (aSize === 0 && bSize === 0) { return 1; }

  var unionSet = new Set();
  var intersectCount = 0;

  var itA = setA.values();
  var stepA = itA.next();
  while (!stepA.done) {
    unionSet.add(stepA.value);
    stepA = itA.next();
  }

  var itB = setB.values();
  var stepB = itB.next();
  while (!stepB.done) {
    if (setA.has(stepB.value)) { intersectCount = intersectCount + 1; }
    unionSet.add(stepB.value);
    stepB = itB.next();
  }

  var unionSize = unionSet.size || 0;
  if (unionSize === 0) { return 0; }
  return intersectCount / unionSize;
}


// how many prefix tags overlap
function ancestryPrefixOverlap(aAnc, bAnc) {
  if (!aAnc || !bAnc) { return 0; }
  if (aAnc.length === 0 && bAnc.length === 0) { return 1; }

  var minLen = aAnc.length < bAnc.length ? aAnc.length : bAnc.length;
  var i = 0;
  var matched = 0;
  while (i < minLen) {
    if (aAnc[i] === bAnc[i]) { matched = matched + 1; }
    else { break; } // stops at first difference
    i = i + 1;
  }
  if (minLen === 0) { return 0; }
  return matched / minLen;
}

// SIMILARITY MODEL
// High level idea: We compare two elements (the anchor selected by the user and a candidate) by looking at a few simple properties: 
// tag, CSS classes, the attributes, number of children ("shape"), general text length, and nearby ancestors
// Each of these comparisons produces a number between 0 and 1 (how similar they are in that aspect). We then blend those numbers
// together using fixed weights to get a final score. If the score is above the slider’s threshold, we treat the candidate as “similar enough”
function computeSimilarityWithParts(anchorEl, candidateEl) {
  var a = buildFeatureVector(anchorEl);// extract φ(anchor)
  var b = buildFeatureVector(candidateEl); // extract φ(candidate)

  // part 1: Same tag
  var sameTag = (a.tag === b.tag) ? 1 : 0;

  // part 2: Class Jaccard similarity (overlap of css classes)
  var classSim = jaccardSimilarity(a.classSet, b.classSet);

  // part 3: Attribute Jaccard similarity (role, aria-*, data-*)
  var attrSim = jaccardSimilarity(a.attrPairs, b.attrPairs);

  // part 4: Ancestry prefix overlap (Shared leading parent tags ratio)
  var ancOverlap = ancestryPrefixOverlap(a.ancestry, b.ancestry);

  // part 5: Structural child-count proximity (convert |Δ| to [0,1])
  var diff = Math.abs(a.childCountBucket - b.childCountBucket); // absolute difference of buckets
  if (diff > 10) { diff = 10; } // cap at 10 because buckets live in [0..10]
  var childCountSim = 1 - (diff / 10); // 1 when identical, 0 when maximally different

  // part 6: Text bucket equality (binary)
  var textBucketSim = (a.textBucket === b.textBucket) ? 1 : 0;

  // wight and sum contributions (transparent linear model)
  var partClasses = WEIGHTS.classes * classSim;
  var partAttrs = WEIGHTS.attrs * attrSim;
  var partAncestry = WEIGHTS.ancestry * ancOverlap;
  var partStructure = WEIGHTS.structure * childCountSim;
  var partText = WEIGHTS.text * textBucketSim;
  var partTag = WEIGHTS.tag * sameTag;

  var score = partClasses + partAttrs + partAncestry + partStructure + partText + partTag; // final Σ w_i * part_i

  return {
    score: score,
    parts: {
      classes: partClasses,
      attrs: partAttrs,
      ancestry: partAncestry,
      structure: partStructure,
      text: partText,
      tag: partTag
    }
  };
}

// CANDIDATE ENUMERATION
// We don't want to compare every single element on the page because that 
// would be slow and noisy. Instead, we pre-filter the page to keep only elements
// that look "cotent-y" abd visible. Then among those we build an even shorter list of
// candidates that are likely to be similar (either they have the same HTML tag or they
// share at least one CSS class). This reduces calculations a lot
// We use a TreeWalker for that rejects script/ style/ meta/ svg/ head and zero-sizec boxes

function isRejectedTagName(tagLower) {
  const rejectedTags = ['script', 'style', 'link', 'meta', 'noscript', 'svg', 'path', 'head'];
  return tagLower === '' || rejectedTags.includes(tagLower);
}

function isRectVisibleEnough(node) {
  if (typeof node.getBoundingClientRect !== 'function') { return true; }
  var r = node.getBoundingClientRect();
  var w = (r.width !== undefined ? r.width : (r.right - r.left));
  var h = (r.height !== undefined ? r.height : (r.bottom - r.top));
  if ((w || 0) < 1 || (h || 0) < 1) { return false; }
  return true;
}

function enumerateCandidates(startRoot) {
  var start = scopeRoot !== null ? scopeRoot : (startRoot !== null ? startRoot : document.body);
  var results = [];
  var filter = {
    acceptNode: function (node) {
      var tn = node.tagName ? node.tagName.toLowerCase() : '';
      if (isRejectedTagName(tn)) { return NodeFilter.FILTER_REJECT; }
      if (!isRectVisibleEnough(node)) { return NodeFilter.FILTER_REJECT; }
      return NodeFilter.FILTER_ACCEPT;
    }
  };
  // using https://developer.mozilla.org/en-US/docs/Web/API/TreeWalker
  // with https://developer.mozilla.org/en-US/docs/Web/API/TreeWalker/filter
  var walker = document.createTreeWalker(start, NodeFilter.SHOW_ELEMENT, filter);
  var hasNode = walker.nextNode();
  while (hasNode) { // loop until finished
    results.push(walker.currentNode);
    hasNode = walker.nextNode();
  }
  return results;
}

// further trimming of candidates
function buildShortlist(anchor, candidates) {
  var out = [];
  var baseTag = anchor.tagName ? anchor.tagName.toLowerCase() : '';
  var baseClasses = new Set();
  if (anchor.classList) {
    var i = 0;
    while (i < anchor.classList.length) {
      baseClasses.add(anchor.classList[i]);
      i = i + 1;
    }
  }

  var k = 0;
  while (k < candidates.length) {
    var el = candidates[k];
    var tag = el.tagName ? el.tagName.toLowerCase() : '';
    if (tag === baseTag) {
      out.push(el);
      k = k + 1; continue;
    }
    var hasOverlap = false;
    if (el.classList) {
      var j = 0;
      while (j < el.classList.length) {
        if (baseClasses.has(el.classList[j])) {
          hasOverlap = true;
          break;
        }
        j = j + 1;
      }
    }
    if (hasOverlap) { out.push(el); }
    k = k + 1;
  }
  return out;
}


function replaceAccumulatedWith(results) {
  globalEls = new WeakSet();
  globalMatches = [];
  var i = 0;
  while (i < results.length) {
    globalEls.add(results[i].el);
    globalMatches.push(results[i]);
    i = i + 1;
  }
}

function appendNewResults(results) {
  var newlyAdded = [];
  var i = 0;
  while (i < results.length) {
    var rec = results[i];
    if (!globalEls.has(rec.el)) {
      globalEls.add(rec.el);
      globalMatches.push(rec);
      newlyAdded.push(rec);
    }
    i = i + 1;
  }
  if (newlyAdded.length > 0) { // notify if something changed
    try { ipcRenderer.sendToHost('matches-appended', { count: newlyAdded.length }); } catch (err) { }
  }
}

// the end to end select > shortlist > score > threshold > accumulate
function computeMatchesPipeline(anchorEl, threshold) {
  if (anchorEl === null) { return []; }

  // step 1: Enumerate candidates under scopeRoot (or body) with early filters
  var candidates = enumerateCandidates(document.body);

  // step 2: Shortlist by cheap signals (same tag OR class overlap)
  var shortlist = buildShortlist(anchorEl, candidates); // strongly reduces |C| before heavy scoring

  // step 3: Score every candidate, retain those >= threshold τ, track parts
  var results = []; // will hold { uid, score, el } triplets
  partsByUid.clear();
  var i = 0;
  while (i < shortlist.length) {
    var cand = shortlist[i];
    var sim = computeSimilarityWithParts(anchorEl, cand);
    if (sim.score >= threshold) {
      var uid = 'm' + String(uidCounter++);
      results.push({ uid: uid, score: sim.score, el: cand });
      partsByUid.set(uid, sim.parts);
    }
    i = i + 1;
  }

  // step 4: Sort matches best-first by score
  results.sort((a, b) => b.score - a.score);
  lastComputedMatches = results;

  // step 5: Accumulate depending on mode
  if (updateOnScroll === true || accumulateOnce === true) {
    appendNewResults(results);
    accumulateOnce = false;
  } else {
    replaceAccumulatedWith(results);
  }

  // step 6: Draw overlays around each match
  drawMatchOverlays(results);

  // step 7: Notify the host renderer that matches changed (table refresh)
  try { ipcRenderer.sendToHost('matches-updated', {}); } catch (err) { }

  return results;
}

// produce a compact snapshot of the node for the inspector
function captureNodeInfo(node) {
  var classes = [];
  if (node.classList) {
    var i = 0;
    while (i < node.classList.length) {
      classes.push(node.classList[i]);
      i = i + 1;
    }
  }

  var attrs = [];
  if (node.attributes) {
    var j = 0;
    while (j < node.attributes.length) {
      var a = node.attributes[j];
      var nm = (a.name || '').toLowerCase();
      if (nm === 'style' || nm === 'onclick' || nm === 'onmouseover') {
        j = j + 1;
        continue;
      }
      attrs.push({ name: a.name, value: a.value });
      j = j + 1;
    }
  }

  var text = (node.innerText || '');
  text = text.replace(/\s+/g, ' ').trim();
  var tag = node.tagName ? node.tagName.toLowerCase() : '';
  return { tag: tag, classes: classes, attrs: attrs, textSnippet: text.slice(0, 80) };
}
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
