const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

class Element extends EventTarget {
    constructor(shot) {
        super();
        this.dataset = shot ? { shot } : {};
        this.attributes = {};
        this.hidden = false;
        this.disabled = false;
        this.textContent = '';
        this.title = '';
    }

    setAttribute(name, value) { this.attributes[name] = value; }
    getAttribute(name) { return this.attributes[name]; }
}

function setup(mobile = false) {
    const root = path.join(__dirname, '..');
    const buttons = ['skunk', 'fireball', 'hookshot', 'bomb'].map(shot => new Element(shot));
    const elements = Object.fromEntries([
        'shot-ability-tray', 'shot-selected', 'shot-ammo', 'shot-unlock-hint',
        'shot-context', 'btn-shot-cycle'
    ].map(id => [id, new Element()]));
    const tray = elements['shot-ability-tray'];
    tray.hidden = true;
    tray.querySelectorAll = () => buttons;
    let nextFrame;
    const window = new EventTarget();
    window.requestAnimationFrame = callback => { nextFrame = callback; };
    const context = vm.createContext({
        window, document: { getElementById: id => elements[id] },
        isMobile: () => mobile,
        triggerKeyEvent: (key, type) => window.game.player.handleInput(key, type === 'keydown')
    });
    for (const name of ['config', 'player']) {
        vm.runInContext(fs.readFileSync(path.join(root, 'js', `${name}.js`), 'utf8'), context);
    }
    vm.runInContext(`
        globalThis.player = Object.create(Player.prototype);
        Object.assign(player, {
            keys: {}, golfAmmo: 2,
            skunkShotTypes: ['skunk', 'fireball', 'hookshot', 'bomb'],
            availableSkunkShotTypes: ['skunk', 'fireball', 'hookshot', 'bomb'],
            selectedSkunkShotIndex: 0
        });
    `, context);
    window.game = { state: 'MENU', gameMode: 'arcade', player: context.player };
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const start = html.indexOf('    function initShotAbilityTray()');
    const end = html.indexOf('    window._startMenuVisible', start);
    assert.ok(start >= 0 && end > start);
    vm.runInContext(html.slice(start, end) + '\ninitShotAbilityTray();', context);
    const frame = () => nextFrame();
    const click = element => element.dispatchEvent(new Event('click'));
    return { window, player: context.player, buttons, elements, frame, click };
}

test('direct selection, keyboard cycling and zero ammo stay synchronized', () => {
    const { window, player, buttons, elements, frame, click } = setup();
    assert.equal(elements['shot-ability-tray'].hidden, true);
    window.game.state = 'PLAYING';
    frame();
    assert.equal(elements['shot-ability-tray'].hidden, false);
    click(buttons[1]);
    assert.equal(player.getSelectedSkunkShot(), 'fireball');
    assert.equal(buttons[1].getAttribute('aria-pressed'), 'true');
    assert.equal(buttons[0].getAttribute('aria-pressed'), 'false');
    assert.equal(elements['shot-context'].textContent, 'Fireball selected, 2 shots.');
    player.handleInput('v', true);
    player.handleInput('v', false);
    frame();
    assert.equal(buttons[2].getAttribute('aria-pressed'), 'true');
    assert.equal(elements['shot-selected'].textContent, 'Hookshot');
    player.skunkAmmo = 0;
    frame();
    assert.equal(elements['shot-ammo'].textContent, '0');
    assert.equal(elements['shot-context'].textContent, 'Hookshot selected, 0 shots.');
    window.game.state = 'PAUSED';
    frame();
    assert.equal(elements['shot-ability-tray'].hidden, true);
    assert.equal(elements['shot-context'].textContent, '');
    click(buttons[3]);
    assert.equal(player.getSelectedSkunkShot(), 'hookshot');
});

test('survival locks explain their unlock pairing and update when unlocked', () => {
    const { window, player, buttons, elements, frame } = setup();
    window.game.state = 'PLAYING';
    window.game.gameMode = 'survival';
    player.setAvailableSkunkShotTypes(['skunk']);
    frame();
    assert.equal(buttons[1].disabled, true);
    assert.equal(buttons[1].getAttribute('aria-label'), 'Fireball, Unlocks at pairing 2');
    assert.match(elements['shot-unlock-hint'].textContent, /Fireball 2.*Hookshot 4.*Bomb 5/);
    player.setAvailableSkunkShotTypes(['skunk', 'fireball']);
    frame();
    assert.equal(buttons[1].disabled, false);
    assert.equal(buttons[1].getAttribute('aria-label'), 'Fireball');
    assert.match(elements['shot-unlock-hint'].textContent, /Hookshot 4.*Bomb 5/);
    assert.doesNotMatch(elements['shot-unlock-hint'].textContent, /Fireball/);
});

test('desktop cycle button works while mobile keeps its existing touch handler', () => {
    for (const mobile of [false, true]) {
        const { window, player, elements, click } = setup(mobile);
        window.game.state = 'PLAYING';
        click(elements['btn-shot-cycle']);
        assert.equal(player.getSelectedSkunkShot(), mobile ? 'skunk' : 'fireball');
    }
});

test('button activation keys do not propagate to gameplay controls', () => {
    const { elements } = setup();
    for (const target of [elements['shot-ability-tray'], elements['btn-shot-cycle']]) {
        for (const type of ['keydown', 'keyup']) {
            for (const [key, stopped] of [[' ', true], ['Enter', true], ['v', false]]) {
                const event = new Event(type);
                event.key = key;
                let propagationStopped = false;
                event.stopPropagation = () => { propagationStopped = true; };
                target.dispatchEvent(event);
                assert.equal(propagationStopped, stopped, `${type} ${key}`);
            }
        }
    }
});
