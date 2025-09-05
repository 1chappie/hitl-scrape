var darkBtn = document.getElementById('darkBtn');

function onDarkToggle() {
    var el = document.documentElement;
    var isDark = el.classList.contains('dark');
    if (isDark) { el.classList.remove('dark'); } else { el.classList.add('dark'); }
}

darkBtn.addEventListener('click', onDarkToggle);
