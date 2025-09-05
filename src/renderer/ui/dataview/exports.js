var exportJsonBtn = document.getElementById('exportJsonBtn');
var copyJsonBtn = document.getElementById('copyJsonBtn');
var exportCsvBtn = document.getElementById('exportCsvBtn');
var copyCsvBtn = document.getElementById('copyCsvBtn');

var exportOptions = {
    textMode: 'leaf',
    dedupe: true,
    attrs: new Set(['href'])
};

function csvEscapeCell(value) { // we clean and normalize a little bit
    var s = '';
    if (value === null || value === undefined) { s = ''; } else { s = String(value); }
    if (sanitizeOptions.trim) { s = s.trim(); }
    if (sanitizeOptions.normalize) { s = s.replace(/\s+/g, ' '); }
    if (/[",\n]/.test(s)) { s = '"' + s.replace(/"/g, '""') + '"'; }
    return s;
}

function onExportJsonClick() {
    var rows = [];
    for (var i = 0; i < tableRows.length; i++) {
        rows.push(orderedFields(tableRows[i].fields));
    }
    window.api.saveJSON('data.json', rows).then(function (res) {
        if (res && !res.canceled) {
            showToast('success', 'Saved JSON');
        }
    });
}

function onCopyJsonClick() {
    var rows = [];
    for (var i = 0; i < tableRows.length; i++) {
        rows.push(orderedFields(tableRows[i].fields));
    }
    var s = JSON.stringify(rows, null, 2); // indentation
    navigator.clipboard.writeText(s).then(function () {
        showToast('success', 'JSON copied to clipboard');
    });
}

function buildCsvString() {
    var lines = [];
    for (var i = 0; i < tableRows.length; i++) {
        var ordered = orderedFields(tableRows[i].fields);
        var cells = [];
        for (var j = 0; j < ordered.length; j++) {
            cells.push(csvEscapeCell(ordered[j]));
        }
        lines.push(cells.join(','));
    }
    return lines.join('\n');
}

function onExportCsvClick() {
    var csv = buildCsvString();
    window.api.saveFile('export.csv', csv).then(function (res) {
        if (res && !res.canceled) {
            showToast('success', 'Saved CSV');
        }
    });
}

function onCopyCsvClick() {
    var csv = buildCsvString();
    navigator.clipboard.writeText(csv).then(function () {
        showToast('success', 'CSV copied to clipboard');
    });
}

exportJsonBtn.addEventListener('click', onExportJsonClick);
copyJsonBtn.addEventListener('click', onCopyJsonClick);
exportCsvBtn.addEventListener('click', onExportCsvClick);
copyCsvBtn.addEventListener('click', onCopyCsvClick);
