var toastEl = document.getElementById('toast');
var toastTimer = null;
var toastPersistent = false;

function showToast(type, message, options) {
    if (!options) { options = {}; }
    var persist = !!options.persist;
    toastPersistent = persist;
    toastEl.className = '';
    toastEl.classList.add('t-' + String(type)); // info/ success/ pending 
    toastEl.textContent = String(message);
    toastEl.style.display = 'block'; // show

    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }

    if (!persist) { toastTimer = setTimeout(hideToast, 5000); }
}

function hideToast() {
    if (toastPersistent) { return; }
    toastEl.style.display = 'none';
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
}