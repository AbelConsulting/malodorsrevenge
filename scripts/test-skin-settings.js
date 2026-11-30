const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const characterDir = path.join(root, 'assets', 'sprites', 'characters');

class Element extends EventTarget {
    constructor() {
        super();
        this.textContent = '';
    }
}

function setup(storage = new Map()) {
    const elements = Object.fromEntries(
        ['skin-select', 'skin-preview', 'skin-status'].map(id => [id, new Element()])
    );
    const select = elements['skin-select'];
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const markup = html.match(/<select id="skin-select"[^>]*>([\s\S]*?)<\/select>/)[1];
    select.options = Array.from(markup.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g),
        match => ({ value: match[1], textContent: match[2] }));
    select.selectedIndex = 0;
    Object.defineProperty(select, 'value', {
        get() { return this.options[this.selectedIndex]?.value || ''; },
        set(value) { this.selectedIndex = this.options.findIndex(option => option.value === value); }
    });
    const previews = [];
    elements['skin-preview'].width = 96;
    elements['skin-preview'].height = 96;
    elements['skin-preview'].getContext = () => ({
        clearRect() {}, save() {}, restore() {}, translate() {}, scale() {},
        drawImage(sheet) { previews.push(sheet.name); }
    });
    const state = { failWrites: false };
    const context = vm.createContext({
        console: { warn() {} },
        document: { getElementById: id => elements[id] },
        localStorage: {
            getItem: key => storage.get(key) || null,
            setItem(key, value) {
                if (state.failWrites) throw new Error('storage unavailable');
                storage.set(key, String(value));
            }
        }
    });
    context.window = context;
    for (const file of ['spriteLoader.js', 'skinManager.js', 'player.js']) {
        vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), context);
    }
    vm.runInContext('globalThis.loader = spriteLoader; globalThis.PlayerForTest = Player;', context);
    for (const file of fs.readdirSync(characterDir).filter(name => /^ninja\d?_.+\.png$/.test(name))) {
        const bytes = fs.readFileSync(path.join(characterDir, file));
        const key = file.slice(0, -4);
        context.loader.sprites[key] = { name: key, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
    }
    for (const action of ['idle', 'walk', 'jump', 'attack', 'skunk_shot', 'hurt', 'death']) {
        context.loader.sprites[`chip_${action}`] = context.loader.sprites[`ninja_${action}`];
    }
    context.loader.sprites.chip_climb = context.loader.sprites.ninja_jump;
    context.loader.sprites.chip_kick = context.loader.sprites.ninja_attack;
    context.loader._ready = true;
    vm.runInContext(fs.readFileSync(path.join(root, 'js', 'skinSettings.js'), 'utf8'), context);
    return {
        context, elements, previews, state, storage,
        choose(value) { select.value = value; select.dispatchEvent(new Event('change')); }
    };
}

test('all six skins are available, previewed, and retained on reload without a purchase', () => {
    const ui = setup();
    assert.deepEqual(ui.elements['skin-select'].options.map(option => option.value),
        ['ninja1', 'ninja2', 'ninja3', 'ninja4', 'ninja5', 'ninja6']);
    for (let number = 1; number <= 6; number++) {
        const variant = `ninja${number}`;
        const expected = number === 1 ? 'ninja_idle' : `${variant}_idle`;
        ui.choose(variant);
        assert.equal(ui.context.SkinManager.getSkinVariant(), variant);
        assert.equal(ui.previews.at(-1), expected);
        assert.equal(ui.elements['skin-status'].textContent, `Ninja ${number} selected.`);
        const reloaded = setup(ui.storage);
        assert.equal(reloaded.elements['skin-select'].value, variant);
        assert.equal(reloaded.previews.at(-1), expected);
    }
});

test('selecting each skin updates all player animations and preserves the current action', () => {
    const ui = setup();
    const player = Object.create(ui.context.PlayerForTest.prototype);
    Object.assign(player, { animationState: 'walk', onGround: true, velocityX: 30 });
    player.loadSprites();
    for (let number = 1; number <= 6; number++) {
        const variant = `ninja${number}`;
        ui.choose(variant);
        player.updateAnimation(0);
        assert.equal(player.currentAnimation, player.animations.walk);
        for (const action of ['idle', 'walk', 'jump', 'climb', 'attack', 'skunk_shot', 'kick', 'hurt', 'death']) {
            const sprite = ui.context.loader.getPlayerSpriteName(variant, action);
            assert.equal(player.animations[action].spriteSheet, ui.context.loader.getSprite(sprite), `${variant} ${action}`);
            assert.ok(player.animations[action].spriteSheet, `${variant} ${action} has no artwork`);
            assert.equal(player.animations[action].frameCount, action === 'hurt' && number === 1 ? 2 : 4);
        }
    }
    assert.equal(ui.context.loader.getPlayerSpriteName('ninja5', 'walk'), 'ninja5_run');
    assert.equal(ui.context.loader.getPlayerSpriteName('ninja6', 'walk'), 'ninja6_idle');
    assert.equal(ui.context.loader.getPlayerSpriteName('ninja5', 'death'), 'ninja5_hurt');
    assert.equal(ui.context.loader.getPlayerSpriteName('ninja6', 'death'), 'ninja6_hurt');
});

test('settings report persistence failures and restore the previous selection', () => {
    const ui = setup();
    ui.state.failWrites = true;
    ui.choose('ninja3');
    assert.equal(ui.elements['skin-status'].textContent, 'Could not save your skin selection.');
    assert.equal(ui.context.SkinManager.getSkinVariant(), 'ninja1');
    assert.equal(ui.elements['skin-select'].value, 'ninja1');
});

test('skin selector keeps activation and arrow keys from reaching gameplay', () => {
    const ui = setup();
    for (const type of ['keydown', 'keyup']) {
        for (const key of ['ArrowUp', 'ArrowDown', ' ', 'Enter']) {
            const event = new Event(type);
            event.key = key;
            let stopped = false;
            event.stopPropagation = () => { stopped = true; };
            ui.elements['skin-select'].dispatchEvent(event);
            assert.equal(stopped, true);
        }
    }
});
