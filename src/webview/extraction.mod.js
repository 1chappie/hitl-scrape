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