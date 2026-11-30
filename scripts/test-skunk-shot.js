const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

function loadPlayer() {
    const context = vm.createContext({ console, Config: { GRAVITY: 1800 }, __err() {} });
    const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'player.js'), 'utf8');
    vm.runInContext(source + '\nglobalThis.Player = Player;', context);
    return context.Player;
}

function makePlayer(Player, shotTypes = ['skunk', 'fireball', 'hookshot', 'bomb']) {
    const sounds = [];
    const player = Object.create(Player.prototype);
    Object.assign(player, {
        x: 100,
        y: 400,
        width: 64,
        height: 64,
        facingRight: true,
        isClimbing: false,
        golfAmmo: 1,
        golfCooldownTimer: 0,
        golfCooldown: 0.5,
        hitStunTimer: 0,
        skunkShotTypes: ['skunk', 'fireball', 'hookshot', 'bomb'],
        golfShotTypes: ['skunk', 'fireball', 'hookshot', 'bomb'],
        selectedSkunkShotIndex: 0,
        availableSkunkShotTypes: shotTypes,
        golfProjectiles: [],
        golfSprays: [],
        skunkShotDuration: 0.32,
        animations: { skunk_shot: { reset() {} } },
        audioManager: { playSound: (name) => sounds.push(name) }
    });
    return { player, sounds };
}

test('Skunk Shot uses its dedicated player sprite sheet', () => {
    const root = path.join(__dirname, '..', 'js');
    const context = vm.createContext({ console, __err() {} });
    for (const name of ['spriteLoader', 'player']) {
        vm.runInContext(fs.readFileSync(path.join(root, `${name}.js`), 'utf8'), context);
    }
    vm.runInContext(`
        spriteLoader.sprites.chip_attack = { width: 256, height: 64 };
        spriteLoader.sprites.chip_skunk_shot = { width: 256, height: 64 };
        globalThis.player = Object.create(Player.prototype);
        player.loadSprites();
        globalThis.loader = spriteLoader;
    `, context);
    assert.equal(context.player.animations.skunk_shot.spriteSheet, context.loader.getSprite('chip_skunk_shot'));
    assert.notEqual(context.player.animations.skunk_shot.spriteSheet, context.player.animations.attack.spriteSheet);
});

test('Skunk Shot fires a short-range spray puff and consumes one charge', () => {
    const Player = loadPlayer();
    const { player, sounds } = makePlayer(Player);

    player.shootSkunkShot();

    assert.equal(player.golfAmmo, 0);
    assert.equal(player.golfProjectiles.length, 1);
    assert.equal(player.golfProjectiles[0].shotType, 'skunk');
    assert.equal(player.golfProjectiles[0].width, 52);
    assert.equal(player.golfProjectiles[0].lifetime, 0.85);
    assert.deepEqual(sounds, ['skunk_shot']);
});

test('Skunk impact creates a larger, lingering green spray cloud', () => {
    const Player = loadPlayer();
    const { player, sounds } = makePlayer(Player);

    player.createSkunkImpact(10, 20, 'skunk');

    assert.equal(player.golfSprays.length, 1);
    assert.equal(player.golfSprays[0].maxRadius, 140);
    assert.equal(player.golfSprays[0].duration, 1.15);
    assert.equal(player.golfSprays[0].particles.length, 38);
    assert.deepEqual(sounds, ['skunk_shot']);
});

test('fireball and bomb variants render with distinct themed silhouettes', () => {
    const Player = loadPlayer();
    const player = makePlayer(Player).player;
    const render = (shotType) => {
        const calls = { curves: 0, lines: 0 };
        const gradient = { addColorStop() {} };
        const ctx = {
            save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, closePath() {},
            moveTo() {}, fill() {}, stroke() {}, arc() {},
            quadraticCurveTo() { calls.curves++; },
            lineTo() { calls.lines++; },
            createRadialGradient() { return gradient; }
        };
        player.golfProjectiles = [{ x: 0, y: 0, width: 28, height: 28, velocityX: 720, velocityY: 0, shotType }];
        player.drawProjectiles(ctx, 0, 0);
        return calls;
    };

    assert.ok(render('fireball').curves > 0);
    assert.ok(render('bomb').lines > 0);
});

test('legacy gold shot identifiers normalize to the Skunk Shot type', () => {
    const Player = loadPlayer();
    const { player } = makePlayer(Player, ['gold', 'fireball']);

    assert.equal(player.getSelectedSkunkShot(), 'skunk');
    player.setAvailableSkunkShotTypes(['gold', 'fireball']);
    assert.deepEqual(Array.from(player.availableSkunkShotTypes), ['skunk', 'fireball']);
    assert.equal(player.selectGolfShot('gold'), true);
    assert.equal(player.getSelectedSkunkShot(), 'skunk');
});
