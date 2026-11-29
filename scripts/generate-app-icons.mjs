import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconDir = path.join(root, 'assets', 'icons');
const resourceDir = path.join(root, 'android', 'app', 'src', 'main', 'res');

for (const name of ['icon-72x72.png', 'icon-96x96.png', 'icon-144x144.png', 'icon-192x192.png', 'maskable-512x512.png']) {
    try {
        await fs.access(path.join(iconDir, name));
    } catch (error) {
        throw new Error(`Missing generated Skunked 2 icon: ${name}`, { cause: error });
    }
}

for (const [density, iconName] of [
    ['mdpi', 'icon-72x72.png'],
    ['hdpi', 'icon-72x72.png'],
    ['xhdpi', 'icon-96x96.png'],
    ['xxhdpi', 'icon-144x144.png'],
    ['xxxhdpi', 'icon-192x192.png']
]) {
    const directory = path.join(resourceDir, `mipmap-${density}`);
    await fs.mkdir(directory, { recursive: true });
    const iconPath = path.join(iconDir, iconName);
    await fs.copyFile(iconPath, path.join(directory, 'ic_launcher.png'));
    await fs.copyFile(iconPath, path.join(directory, 'ic_launcher_round.png'));
    await fs.copyFile(
        path.join(iconDir, 'maskable-512x512.png'),
        path.join(directory, 'ic_launcher_foreground.png')
    );
}

console.log('Synchronized Skunked 2 launcher icons to Android resources.');
