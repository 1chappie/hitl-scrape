var resultsBody = document.getElementById('resultsBody'); // <tbody> of results table
var theadRow = document.getElementById('theadRow'); // <tr> for table header (blank cells used for layout)
var foundBadge = document.getElementById('foundBadge');
var reorderBtn = document.getElementById('reorderBtn');
var reorderWarnEmoji = document.getElementById('reorderWarnEmoji');

var selectedRowEl = null; // current selected <tr> 

// rows = uid, score, fields
var tableRows = [];
var fieldCount = 0;
var customOrderActive = false;
var fieldOrder = [];
var isReorderOpen = false


// return a copy of the row's fields in the active order
function orderedFields(arr) {
    var out = [];
    if (!fieldOrder || fieldOrder.length === 0) {
        for (var i = 0; i < arr.length; i++) {
            out.push(arr[i]);
        }
    } else {
        for (var j = 0; j < fieldOrder.length; j++) {
            var idx = fieldOrder[j];
            var val = (idx >= 0 && idx < arr.length) ? arr[idx] : '';
            out.push(val);
        }
    }
    return out;
}

function getTableRows() {
    return new Promise(function (resolve) {
        function handler(e) {
            if (e && e.channel === 'table-rows') {
                webview.removeEventListener('ipc-message', handler);
                var payload = e.args && e.args[0] ? e.args[0] : null;
                if (!payload) {
                    resolve({ rows: [], fieldCount: 0 });
                    return;
                }
                resolve(payload);
            }
        }
        webview.addEventListener('ipc-message', handler);
        try {
            webview.send('get-table-rows');
        } catch (err) {
            resolve({ rows: [], fieldCount: 0 });
        }
    });
}

// de-duplication
function mergeRows(a, b) {
    const seen = new Set();
    const out = [];
    const joined = a.concat(b);
    joined.forEach(row => {
        const key = JSON.stringify(row.fields || []);
        if (!seen.has(key)) {
            seen.add(key);
            out.push({
                uid: row.uid,
                score: row.score,
                fields: row.fields || []
            });
        }
    });
    return out;
}

function renderTable() {
    theadRow.innerHTML = '';
    var blankCount = fieldCount + 2; // score and index
    for (var i = 0; i < blankCount; i++) {
        var th = document.createElement('th');
        th.textContent = '';
        theadRow.appendChild(th);
    }

    resultsBody.innerHTML = '';
    var index = 1;

    for (var r = 0; r < tableRows.length; r++) {
        (function renderRow(row, rowIndex) {
            var tr = document.createElement('tr');
            var ordered = orderedFields(row.fields);
            var cells = [];

            cells.push(String(index)); //frist column index
            index += 1;

            for (var c = 0; c < ordered.length; c++) {
                var val = ordered[c];
                if (val === null || val === undefined) { val = ''; } else { val = String(val); }
                cells.push(val);
            }

            // last column score
            var scoreText = '';
            if (row && typeof row.score === 'number' && row.score.toFixed) { scoreText = row.score.toFixed(2); }
            cells.push(scoreText);

            for (var cc = 0; cc < cells.length; cc++) {
                var td = document.createElement('td');
                td.textContent = cells[cc];
                tr.appendChild(td);
            }

            // selection for inspector
            tr.addEventListener('click', function () {
                if (selectedRowEl) { selectedRowEl.classList.remove('selected'); }
                tr.classList.add('selected');
                selectedRowEl = tr;
                try { webview.send('scroll-to-match', row.uid); } catch (err) { }
                requestPreview(row.uid).then(function (p) {
                    renderPreview(p);
                });
            });

            resultsBody.appendChild(tr);
        })(tableRows[r], r);
    }

    foundBadge.textContent = String(tableRows.length); // Update badge with row count. //
}

// sanitize + set field count + render + update action buttons
function applyTableRows(rows, fCount) {
    var next = [];
    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var obj = {
            uid: r.uid,
            score: r.score,
            fields: r.fields || []
        };
        next.push(obj);
    }
    tableRows = next;
    if (paginationMode === 'numbered') {
        var localFields = (rows[0] && rows[0].fields) ? rows[0].fields.length : 0;
        var newCount = fCount;
        if (localFields > newCount) { newCount = localFields; }
        if (newCount < fieldCount) { newCount = fieldCount; }
        fieldCount = newCount;
    } else {
        fieldCount = (fCount | 0);
    }

    renderTable();
    updateActionButtons();
}

// pull fresh rows from the webview and update everything
function rebuildFromWebview(mergeWithExisting) {
    return new Promise(function (resolve) {
        if (isReorderOpen) { resolve(); return; }
        resetFieldOrder();
        getTableRows().then(function (data) {
            var rows = (data && data.rows) ? data.rows : [];
            var fCount = (data && data.fieldCount) ? data.fieldCount : 0;
            if (mergeWithExisting) {
                var merged = mergeRows(tableRows, rows);
                applyTableRows(merged, fCount);
            } else {
                applyTableRows(rows, fCount);
            }
            resolve();
        });
    });
}

// results badge
function onFoundBadgeEnter() { foundBadge.setAttribute('data-hover', '1'); }
function onFoundBadgeLeave() { foundBadge.removeAttribute('data-hover'); }
function onFoundBadgeClick() { clearAll(); }

foundBadge.addEventListener('mouseenter', onFoundBadgeEnter);
foundBadge.addEventListener('mouseleave', onFoundBadgeLeave);
foundBadge.addEventListener('click', onFoundBadgeClick);