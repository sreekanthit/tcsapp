/**
 * The Cubik Spaces Designer – desktop app (Electron).
 *
 * Opens the designer in its own window with the company icon. If the designer
 * runs on this computer and is not started yet, it starts it (the same as
 * "npm start" in the project folder) and stops it again when the window closes.
 * Settings are in app-config.json (written by write-config.cjs).
 *
 * Keys: F5 / Ctrl+R reload, Ctrl+Shift+R clear saved data and reload, F12 developer tools,
 * Ctrl+Shift+L error log. Saved data lives in %APPDATA%\The Cubik Spaces Designer.
 */
const { app, BrowserWindow, Menu, shell, dialog, session } = require('electron');

// Keep saved data in one known folder: %APPDATA%\The Cubik Spaces Designer on Windows.
app.setName('The Cubik Spaces Designer');
app.setPath('userData', require('path').join(app.getPath('appData'), 'The Cubik Spaces Designer'));
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const cfgFile = path.join(__dirname, 'app-config.json');
const cfg = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, 'utf8')) : {};
const port = Number(process.env.PORT || cfg.port || 4000);
const local = !cfg.url;
const url = cfg.url || `http://localhost:${port}`;
const projectDir = process.env.CUBIK_PROJECT_DIR || cfg.projectDir || path.resolve(__dirname, '..');

let server = null;
let win = null;
let splash = null;

function reachable(u) {
  return new Promise((resolve) => {
    const req = http.get(u, { timeout: 1500 }, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

/** Newest change time of the app's source files (after "git pull" they are newer than the build). */
function newestSource() {
  let newest = 0;
  const walk = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else newest = Math.max(newest, fs.statSync(p).mtimeMs);
    }
  };
  walk(path.join(projectDir, 'src'));
  for (const f of ['index.html', 'package.json', 'vite.config.ts']) {
    try {
      newest = Math.max(newest, fs.statSync(path.join(projectDir, f)).mtimeMs);
    } catch {
      /* not there */
    }
  }
  return newest;
}

function startServer() {
  const index = path.join(projectDir, 'dist', 'index.html');
  // The build is used only if it is newer than the code; after an update the app builds again.
  const built = fs.existsSync(index) && fs.statSync(index).mtimeMs >= newestSource();
  // With a built app only the server is needed; otherwise build first ("npm start").
  const args = built ? ['--prefix', 'server', 'start'] : ['start'];
  server = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, {
    cwd: projectDir,
    env: { ...process.env, PORT: String(port) },
    shell: process.platform === 'win32',
    windowsHide: true,
  });
  // Read everything the server prints. Unread output fills the pipe and makes the server
  // stop and wait, so the app would never open. It also goes to server.log for problems.
  const logPath = serverLogFile();
  try {
    fs.writeFileSync(logPath, `[${new Date().toISOString()}] npm ${args.join(' ')} in ${projectDir}\n`);
  } catch {
    /* log is optional */
  }
  const keep = (chunk) => {
    const text = chunk.toString();
    try {
      fs.appendFileSync(logPath, text);
    } catch {
      /* log is optional */
    }
    serverTail.push(...text.split(/\r?\n/).filter((l) => l.trim()));
    if (serverTail.length > 60) serverTail.splice(0, serverTail.length - 60);
  };
  server.stdout?.on('data', keep);
  server.stderr?.on('data', keep);
  server.on('exit', (code) => {
    serverExit = code ?? -1;
    server = null;
  });
}

const serverTail = [];
let serverExit = null;
const serverLogFile = () => path.join(app.getPath('userData'), 'server.log');
/** The last lines the server printed, without colour codes. */
const lastServerLines = (n) => serverTail.slice(-n).map((l) => l.replace(/\x1b\[[0-9;]*m/g, '').slice(0, 160)).join('\n');

function stopServer() {
  if (!server || !server.pid) return;
  try {
    if (process.platform === 'win32') execSync(`taskkill /pid ${server.pid} /t /f`, { stdio: 'ignore' });
    else process.kill(server.pid);
  } catch {
    /* already stopped */
  }
  server = null;
}

async function waitFor(u, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await reachable(u)) return true;
    // The server stopped by itself: no point waiting.
    if (serverExit !== null && !server) return false;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

/** Version of the designer in the project folder (package.json), or '' if unknown. */
function projectVersion() {
  try {
    return JSON.parse(fs.readFileSync(path.join(projectDir, 'package.json'), 'utf8')).version || '';
  } catch {
    return '';
  }
}

/** Log of screen errors, so a blank screen can be explained (Ctrl+Shift+L opens it). */
const logFile = () => path.join(app.getPath('userData'), 'screen-errors.log');
function logLine(text) {
  try {
    fs.appendFileSync(logFile(), `[${new Date().toISOString()}] ${text}\n`);
  } catch {
    /* ignore */
  }
}

/**
 * Removes copies kept from older versions: the browser cache and offline workers every time,
 * and the saved screen settings (sign-in, last tab) when the version changed. The data in the
 * database is never touched.
 */
async function freshStart() {
  const ses = session.defaultSession;
  await ses.clearCache().catch(() => {});
  await ses.clearStorageData({ storages: ['serviceworkers', 'cachestorage', 'shadercache'] }).catch(() => {});
  const marker = path.join(app.getPath('userData'), 'last-version.txt');
  const now = projectVersion();
  let before = '';
  try {
    before = fs.readFileSync(marker, 'utf8').trim();
  } catch {
    /* first start */
  }
  if (now && before !== now) {
    await ses.clearStorageData({ storages: ['localstorage', 'indexdb', 'websql'] }).catch(() => {});
    try {
      fs.writeFileSync(marker, now);
    } catch {
      /* ignore */
    }
    logLine(`version ${before || '(none)'} -> ${now}: cleared saved screen settings`);
  }
}

/** Ctrl+Shift+R: clear everything this window saved and load the app again. */
async function resetAndReload() {
  const ses = session.defaultSession;
  await ses.clearCache().catch(() => {});
  await ses.clearStorageData().catch(() => {});
  logLine('reset by Ctrl+Shift+R');
  if (win) win.loadURL(url);
}

function showSplash() {
  splash = new BrowserWindow({ width: 420, height: 300, frame: false, resizable: false, backgroundColor: '#1c1a17', icon: path.join(__dirname, 'build', 'icon.png') });
  splash.loadFile(path.join(__dirname, 'splash.html'));
}

function openMain() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    title: 'The Cubik Spaces Designer',
    backgroundColor: '#f6f3ee',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
  });
  // Links to other sites open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (!target.startsWith(url)) {
      shell.openExternal(target);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });
  win.once('ready-to-show', () => {
    if (splash) splash.close();
    splash = null;
    win.maximize();
    win.show();
  });
  // Keys: F5 or Ctrl+R reloads (no old copy), Ctrl+Shift+R clears saved data and reloads,
  // F12 or Ctrl+Shift+I shows the developer tools, Ctrl+Shift+L opens the error log.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const ctrl = input.control || input.meta;
    const key = input.key.toLowerCase();
    if (ctrl && input.shift && key === 'r') {
      event.preventDefault();
      void resetAndReload();
    } else if (input.key === 'F5' || (ctrl && key === 'r')) {
      event.preventDefault();
      win.webContents.reloadIgnoringCache();
    } else if (input.key === 'F12' || (ctrl && input.shift && key === 'i')) {
      event.preventDefault();
      win.webContents.toggleDevTools();
    } else if (ctrl && input.shift && key === 'l') {
      event.preventDefault();
      if (!fs.existsSync(logFile())) logLine('log started');
      void shell.openPath(logFile());
    }
  });
  // Write screen errors to the log, and say so if the page could not load at all.
  win.webContents.on('console-message', (_e, level, message, line, source) => {
    if (level >= 3) logLine(`${message} (${source}:${line})`);
  });
  win.webContents.on('render-process-gone', (_e, details) => {
    logLine(`window stopped: ${details.reason}`);
    dialog.showMessageBox(win, { type: 'error', message: 'The designer window stopped.', detail: 'Press OK to load it again.' }).then(() => win.loadURL(url));
  });
  win.webContents.on('did-fail-load', (_e, code, desc, failedUrl, isMain) => {
    if (!isMain) return;
    logLine(`could not load ${failedUrl}: ${desc} (${code})`);
  });
  win.loadURL(url);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    showSplash();
    let up = await reachable(url);
    if (!up && local) {
      if (!fs.existsSync(path.join(projectDir, 'server', 'package.json'))) {
        dialog.showErrorBox('The Cubik Spaces Designer', `The designer project was not found in:\n${projectDir}\n\nOpen app-config.json in the desktop folder and set "projectDir".`);
        app.quit();
        return;
      }
      startServer();
      up = await waitFor(url, 4 * 60 * 1000);
    }
    if (!up) {
      const tail = lastServerLines(12);
      const why = serverExit !== null ? 'The server stopped while starting.' : `The designer did not start at ${url}.`;
      dialog.showErrorBox(
        'The Cubik Spaces Designer',
        `${why}\n\nCheck that the database is running (Docker Desktop or PostgreSQL), then open the app again.` +
          (tail ? `\n\nLast lines from the server:\n${tail}` : '') +
          `\n\nFull log: ${serverLogFile()}`,
      );
      stopServer();
      app.quit();
      return;
    }
    // Never show screens kept from an older version of the app.
    await freshStart();
    openMain();
  });

  app.on('window-all-closed', () => {
    if (!splash) {
      stopServer();
      app.quit();
    }
  });
  app.on('before-quit', stopServer);
}
