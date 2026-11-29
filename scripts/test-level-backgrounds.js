const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const context = vm.createContext({});
const levelData = fs.readFileSync(path.join(root, 'js', 'levelData.js'), 'utf8');
vm.runInContext(
    `${levelData}\nglobalThis.testLevels = [...LEVEL_CONFIGS, SURVIVAL_ARENA_CONFIG];`,
    context
);

test('every configured level background resolves to a valid panoramic PNG', () => {
    const backgrounds = [...new Set(context.testLevels.map(level => level.background))];
    assert.equal(backgrounds.length, 10);

    for (const background of backgrounds) {
        const isNumbered = /^bg_\d+$/.test(background);
        const base = background.replace(/^bg_/, '');
        const filename = isNumbered ? `${background}.png` : `${base}_bg.png`;
        const assetPath = path.join(root, 'assets', 'sprites', 'backgrounds', filename);
        const png = fs.readFileSync(assetPath);

        assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
        assert.equal(png.readUInt32BE(16), 3072);
        assert.equal(png.readUInt32BE(20), 683);
    }
});
