// Saves where the designer project lives, so the installed app can start it.
// Runs before "npm start" and "npm run build" in this folder.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, 'app-config.json');
const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const cfg = {
  // The project folder (the one with src, server and package.json).
  projectDir: old.projectDir || path.resolve(__dirname, '..'),
  // Leave empty to use the designer on this computer (http://localhost:PORT).
  // Put your online address here to open that instead, e.g. "https://designer.example.com".
  url: old.url || '',
  port: old.port || 4000,
};
fs.writeFileSync(file, JSON.stringify(cfg, null, 2));
console.log('Desktop app settings saved in', file);
