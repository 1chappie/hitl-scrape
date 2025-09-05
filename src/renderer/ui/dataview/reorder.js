var reorderBackdrop = document.getElementById('reorderBackdrop');
var reorderListWrap = document.getElementById('reorderListWrap'); //scroll container
var reorderList = document.getElementById('reorderList'); // actual list
var reorderCancelBtn = document.getElementById('reorderCancelBtn');
var reorderConfirmBtn = document.getElementById('reorderConfirmBtn');
var dropIndicator = document.getElementById('dropIndicator'); // horizontal green bar

var dragIdx = -1; // index of item being dragged
var hoverIdx = -1; // insertion index based on pointer

// DnD handlers
var pointerMoveHandler = null;
var pointerUpHandler = null;
var dragGhost = null; // floating clone of the dragged item
var dragStartY = 0;
var dragStartX = 0;

// remove drag listeners, ghost, drop indicator
function teardownPointerDnD() {
    document.removeEventListener('mousemove', pointerMoveHandler);
    document.removeEventListener('mouseup', pointerUpHandler);
    pointerMoveHandler = null;
    pointerUpHandler = null;
    if (dragGhost) {
        dragGhost.remove();
        dragGhost = null;
    }
    dropIndicator.style.display = 'none';
}

// makes the reorder list based on field order
function rebuildReorderList() {
    teardownPointerDnD();
    reorderList.innerHTML = '';

    var sample = [];
    if (tableRows && tableRows.length > 0 && tableRows[0].fields) {
        for (var i = 0; i < tableRows[0].fields.length; i++) {
            sample.push(tableRows[0].fields[i]);
        }
    }

    for (var k = 0; k < fieldOrder.length; k++) {
        var fieldIdx = fieldOrder[k];
        var div = document.createElement('div');
        div.className = 'reItem'; // draggable
        div.setAttribute('data-index', String(k)); // set list index

        var val = '';
        if (fieldIdx >= 0 && fieldIdx < sample.length) {
            val = String(sample[fieldIdx] == null ? '' : sample[fieldIdx]);
        }

        var short = escapeHtml(val);
        var isLong = (val.length > 80);
        if (isLong) {
            short = short.slice(0, 80) + '…';
        }

        var inner = ''
            + '<div class="grip">⠿</div>'
            + '<div class="reText" title="' + escapeHtml(val) + '">'
            + short
            + '</div>';

        div.innerHTML = inner;

        (function bindDrag(idx) {
            div.addEventListener('mousedown', function (ev) {
                startPointerDnD(ev, idx);
            });
        })(k);

        reorderList.appendChild(div);
    }
}


function openReorderModal() {
    if (reorderBtn.disabled) { return; }
    isReorderOpen = true; // to block table rebuilds

    if (!fieldOrder || fieldOrder.length === 0) {
        fieldOrder = [];
        for (var i = 0; i < fieldCount; i++) {
            fieldOrder.push(i);
        }
    }

    rebuildReorderList();

    reorderBackdrop.style.display = 'flex'; // show modal
    dropIndicator.style.display = 'none';
    dragIdx = -1;
    hoverIdx = -1;
}

function closeReorderModal() {
    isReorderOpen = false;
    hideToast();
    teardownPointerDnD();
    reorderBackdrop.style.display = 'none';
}

// to place the green bar between items
function positionDropIndicator(idx, items) {
    var wrapRect = reorderListWrap.getBoundingClientRect();
    var top;

    if (idx < items.length) { // dropping before item at idx?
        var r = items[idx].getBoundingClientRect();
        top = (r.top - wrapRect.top) + reorderListWrap.scrollTop; // convert to container coords + account for scroll
    } else if (items.length > 0) { // dropping after the last item
        var r2 = items[items.length - 1].getBoundingClientRect(); // last item rect
        top = (r2.bottom - wrapRect.top) + reorderListWrap.scrollTop; // line goes at the bottom of last item
    } else {
        top = 0;
    }

    if (typeof top !== 'number' || isNaN(top)) { top = 0; }

    dropIndicator.style.top = String(Math.max(0, top - 2)) + 'px';
    dropIndicator.style.display = 'block';
}


// given the pointer Y and the item list, return the insertion index such that
// the drop indicator appears before the first item whose midpoint is below the pointer
function getHoverIndexAtY(clientY, items) {
    for (var i = 0; i < items.length; i++) {
        var r = items[i].getBoundingClientRect();
        var mid = r.top + (r.height / 2);
        if (clientY < mid) { return i; }
    }
    return items.length; // insert at the end by default
}

// update the floating ghost position and compute the candidate insertion
// index by comparing pointer Y to item midlines and moves the drop indicator
function onPointerDrag(e) {
    if (!dragGhost) { return; }

    var dy = e.clientY - dragStartY;
    var dx = e.clientX - dragStartX;

    var currentTop = parseFloat(dragGhost.style.top || '0');
    var currentLeft = parseFloat(dragGhost.style.left || '0');

    var nextTop = currentTop + dy;
    var nextLeft = currentLeft + dx;

    dragGhost.style.top = String(nextTop) + 'px';
    dragGhost.style.left = String(nextLeft) + 'px';

    dragStartY = e.clientY;
    dragStartX = e.clientX;

    var items = Array.prototype.slice.call(reorderList.querySelectorAll('.reItem')); // convert nodelist to array
    if (!items || items.length === 0) { return; }

    var idx = getHoverIndexAtY(e.clientY, items);
    hoverIdx = idx; // save for endpointerdnd

    positionDropIndicator(idx, items);
}

function startPointerDnD(ev, index) {
    if (!ev || ev.button !== 0) { return; }
    ev.preventDefault();

    dragIdx = index;
    hoverIdx = index;

    var items = reorderList.querySelectorAll('.reItem');
    var src = items[index];
    if (!src) { return; }

    var r = src.getBoundingClientRect(); // for initial ghost placement
    dragStartY = ev.clientY;
    dragStartX = ev.clientX;

    dragGhost = src.cloneNode(true);
    dragGhost.style.position = 'fixed';
    dragGhost.style.left = String(r.left) + 'px';
    dragGhost.style.top = String(r.top) + 'px';
    dragGhost.style.width = String(r.width) + 'px';
    dragGhost.style.zIndex = '99999999';
    dragGhost.style.pointerEvents = 'none';
    dragGhost.style.opacity = '0.75';
    dragGhost.style.transform = 'scale(1.02)';
    dragGhost.style.boxShadow = '0 8px 18px rgba(0,0,0,.25)';

    document.body.appendChild(dragGhost);
    src.classList.add('dragging');

    pointerMoveHandler = function (e) { onPointerDrag(e); };
    pointerUpHandler = function (e) { endPointerDnD(e); };

    document.addEventListener('mousemove', pointerMoveHandler);
    document.addEventListener('mouseup', pointerUpHandler);
}

function endPointerDnD() {
    document.removeEventListener('mousemove', pointerMoveHandler);
    document.removeEventListener('mouseup', pointerUpHandler);
    pointerMoveHandler = null;
    pointerUpHandler = null;

    var items = reorderList.querySelectorAll('.reItem');
    var src = items[dragIdx];
    if (src) { src.classList.remove('dragging'); }
    if (dragGhost) { dragGhost.remove(); }
    dragGhost = null;

    dropIndicator.style.display = 'none';

    if (dragIdx < 0 || hoverIdx < 0) { // somehow
        dragIdx = -1; hoverIdx = -1;
        return;
    }

    var current = [];
    for (var i = 0; i < fieldOrder.length; i++) {
        current.push(fieldOrder[i]);
    }

    var to = hoverIdx;
    var from = dragIdx;
    if (to > from) { to -= 1; }
    if (to < 0) { to = 0; }
    if (to > current.length) { to = current.length; }

    var moved = current.splice(from, 1)[0]; // remove the item at "from", keep the value
    current.splice(to, 0, moved); // insert it at "to"
    fieldOrder = current;

    rebuildReorderList();

    dragIdx = -1;
    hoverIdx = -1;
}

function onReorderClick() {
    if (paginationMode === 'scroll') {
        var noneRadio = document.querySelector('input[name="paginationMode"][value="none"]');
        if (noneRadio) { noneRadio.checked = true; }
        paginationMode = 'none';
        try { webview.send('set-update-on-scroll', false); } catch (err) { }
        setLocked(false);
        showToast('pending', 'Temporarily disabled Scroll pagination to reorder fields - you can re-enable it after confirming', { persist: true });
    }
    openReorderModal();
}

function onReorderCancelClick() {
    closeReorderModal();
}

function onReorderBackdropClick(e) {
    if (!e.target.closest || !e.target.closest('#reorderModal')) {
        closeReorderModal();
    }
}

function onReorderConfirmClick() {
    customOrderActive = true;
    reorderWarnEmoji.classList.add('active');
    renderTable();
    closeReorderModal();
    showToast('success', 'Field order updated - any new selection or data change will reset this order');
}


reorderBtn.addEventListener('click', onReorderClick);
reorderCancelBtn.addEventListener('click', onReorderCancelClick);
reorderBackdrop.addEventListener('click', onReorderBackdropClick);
reorderConfirmBtn.addEventListener('click', onReorderConfirmClick);