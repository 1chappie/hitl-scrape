const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs/promises');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
    app.quit();
}
app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
        if (win.isMinimized()) win.restore();
        win.focus();
    }
});

function createWindow() {
    const win = new BrowserWindow({
        width: 1800,
        height: 1100,
        minWidth: 1000,
        minHeight: 700,
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'renderer', 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
            webviewTag: true,
            sandbox: true,
            spellcheck: false
        }
    });


    win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

    win.webContents.setWindowOpenHandler(({ url }) => {
        shell.openExternal(url);
        return { action: 'deny' };
    });

    win.once('ready-to-show', () => win.show());
}

app.whenReady().then(() => {
    if (process.platform === 'win32') {
        app.setAppUserModelId('com.example.magic-scraper');
    }

    createWindow();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});


// Save helpers
ipcMain.handle('save-json', async (event, { defaultName, data }) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const { filePath, canceled } = await dialog.showSaveDialog(win, {
        defaultPath: defaultName || 'data.json',
        filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (canceled || !filePath) return { canceled: true };
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
    return { canceled: false, filePath };
});

ipcMain.handle('save-file', async (event, { defaultName, content }) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const { filePath, canceled } = await dialog.showSaveDialog(win, {
        defaultPath: defaultName || 'export.csv'
    });
    if (canceled || !filePath) return { canceled: true };
    await fs.writeFile(filePath, content, 'utf-8');
    return { canceled: false, filePath };
});

ipcMain.handle('open-external', async (_e, url) => {
    if (typeof url === 'string' && url) await require('electron').shell.openExternal(url);
    return true;
});