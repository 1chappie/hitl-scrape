var tooltipEl = document.getElementById('tooltip');

var tipActive = null;

document.addEventListener('mouseover', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.helpIcon') : null; // when mouse over .helpIcon
    if (!t) { return; }

    tipActive = t;

    var text = t.getAttribute('data-tip') || ''; // from html
    tooltipEl.textContent = text;
    tooltipEl.style.display = 'block'; // show
    tooltipEl.setAttribute('aria-hidden', 'false');
});

document.addEventListener('mousemove', function (e) { //follow
    if (!tipActive) { return; }

    var pad = 12;
    var x = e.clientX + pad;
    var y = e.clientY + pad;

    var rect = tooltipEl.getBoundingClientRect();
    var vw = window.innerWidth;
    var vh = window.innerHeight;

    if (x + rect.width > vw - 8) { x = e.clientX - rect.width - pad; } // flip if going over edge
    if (y + rect.height > vh - 8) { y = e.clientY - rect.height - pad; }

    tooltipEl.style.left = String(x) + 'px'; // follow
    tooltipEl.style.top = String(y) + 'px';
});

document.addEventListener('mouseout', function (e) {
    var leavingIcon = e && e.target && e.target.closest ? e.target.closest('.helpIcon') : null;
    var stillOnIcon = e && e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.helpIcon') : null;

    if (leavingIcon && !stillOnIcon) {
        tipActive = null;
        tooltipEl.style.display = 'none';
        tooltipEl.setAttribute('aria-hidden', 'true');
    }
});