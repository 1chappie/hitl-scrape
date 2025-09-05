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