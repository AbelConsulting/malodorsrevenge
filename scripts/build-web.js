const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const webDir = path.join(rootDir, 'www');
const entries = ['index.html', 'assets', 'js'];

function copyRecursive(source, destination) {
  const stat = fs.statSync(source);

  if (stat.isDirectory()) {
    fs.mkdirSync(destination, { recursive: true });
    for (const entry of fs.readdirSync(source)) {
      if (entry === 'android' || entry === 'node_modules' || entry === 'www' || entry === '.git' || entry === 'store-listing') continue;
      copyRecursive(path.join(source, entry), path.join(destination, entry));
    }
    return;
  }

  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

for (const entry of entries) {
  const source = path.join(rootDir, entry);
  if (!fs.existsSync(source)) {
    throw new Error(`Missing required web build input: ${entry}`);
  }
}

fs.rmSync(webDir, { recursive: true, force: true });
fs.mkdirSync(webDir, { recursive: true });

for (const entry of entries) {
  copyRecursive(path.join(rootDir, entry), path.join(webDir, entry));
}
