const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

function setup() {
    const context = vm.createContext({
        console,
        __err(...args) { throw new Error(args.join(' ')); }
    });
    for (const name of ['config', 'utils', 'spriteLoader', 'levelData', 'enemy', 'enemyManager']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', `${name}.js`), 'utf8'), context);
    }
    vm.runInContext(`
        globalThis.loader = spriteLoader;
        for (const prefix of ['boss', 'boss1', 'boss2', 'basic']) {
            for (const state of ['idle', 'walk', 'attack', 'attack1', 'hurt']) {
                spriteLoader.sprites[prefix + '_' + state] = { width: 512, height: 128 };
            }
        }
        spriteLoader._ready = true;
        globalThis.stage = LEVEL_CONFIGS.find(s => s.id === 'level_2_boss');
        globalThis.manager = new EnemyManager();
        globalThis.boss = manager.spawnBoss(stage.boss, stage);
    `, context);
    return context;
}

test('Municipal boss uses boss1 sheets for all four animations without changing combat', () => {
    const { boss, manager, stage, loader } = setup();
    assert.equal(stage.boss.spritePrefix, 'boss1');
    assert.equal(boss.enemyType, 'BOSS');
    assert.equal(boss.width, 128);
    assert.equal(boss.height, 128);
    for (const state of ['idle', 'walk', 'attack', 'hurt']) {
        assert.equal(boss.animations[state].spriteSheet, loader.getSprite(`boss1_${state}`));
        assert.equal(boss.animations[state].frameCount, 4);
    }
    const context = setup();
    vm.runInContext(`
        globalThis.original = new EnemyManager().spawnBoss({ ...stage.boss, spritePrefix: undefined }, stage);
    `, context);
    for (const key of ['enemyType', 'health', 'maxHealth', 'speed', 'attackDamage', 'attackRange', 'attackWindup', 'attackCooldown', 'x', 'y']) {
        assert.equal(boss[key], context.original[key], key);
    }
    assert.equal(manager.spawnBoss(stage.boss, stage), boss);
    assert.equal(manager.enemies.length, 1);
});

test('Greenskeeper uses boss2 artwork, level three uses original artwork, and basic enemies are unchanged', () => {
    const context = setup();
    vm.runInContext(`
        globalThis.first = new EnemyManager().spawnBoss(LEVEL_CONFIGS.find(s => s.id === 'level_1_boss').boss);
        globalThis.third = new EnemyManager().spawnBoss(LEVEL_CONFIGS.find(s => s.id === 'level_3_boss').boss);
        globalThis.original = new EnemyManager().spawnBoss({
            ...LEVEL_CONFIGS.find(s => s.id === 'level_1_boss').boss,
            spritePrefix: undefined, bossName: undefined
        });
        globalThis.basic = new Enemy(0, 0);
    `, context);
    assert.equal(context.first.bossName, 'THE GREENSKEEPER');
    for (const state of ['idle', 'walk', 'attack', 'hurt']) {
        assert.equal(context.first.animations[state].spriteSheet, context.loader.getSprite(`boss2_${state}`));
    }
    for (const key of ['enemyType', 'health', 'maxHealth', 'speed', 'attackDamage', 'attackRange', 'attackWindup', 'attackCooldown', 'bossAbility', 'x', 'y']) {
        assert.equal(context.first[key], context.original[key], key);
    }
    assert.equal(context.third.animations.idle.spriteSheet, context.loader.getSprite('boss_idle'));
    assert.equal(context.third.animations.walk.spriteSheet, context.loader.getSprite('boss_walk'));
    assert.equal(context.third.animations.attack.spriteSheet, context.loader.getSprite('boss_attack1'));
    assert.equal(context.third.animations.hurt.spriteSheet, context.loader.getSprite('boss_hurt'));
    assert.equal(context.basic.animations.idle.spriteSheet, context.loader.getSprite('basic_idle'));
    context.boss.loadSprites();
    assert.equal(context.boss.animations.attack.spriteSheet, context.loader.getSprite('boss1_attack'));
});

test('Greenskeeper uses available walk art while retaining attack and hurt priority', () => {
    const context = setup();
    vm.runInContext(`
        globalThis.first = new EnemyManager().spawnBoss(LEVEL_CONFIGS.find(s => s.id === 'level_1_boss').boss);
    `, context);
    const first = context.first;
    first.velocityY = -100;
    first.velocityX = 100;
    first.updateAnimation(0.016);
    assert.equal(first.currentAnimation, first.animations.walk);
    first.isAttacking = true;
    first.updateAnimation(0.016);
    assert.equal(first.currentAnimation, first.animations.attack);
    first.hitStunTimer = 0.2;
    first.updateAnimation(0.016);
    assert.equal(first.currentAnimation, first.animations.hurt);
    first.hitStunTimer = 0;
    first.isAttacking = false;
    first.velocityY = 0;
    first.updateAnimation(0.016);
    assert.equal(first.currentAnimation, first.animations.walk);
    first.velocityX = 0;
    first.updateAnimation(0.016);
    assert.equal(first.currentAnimation, first.animations.idle);
    first.loadSprites();
    assert.equal(first.animations.walk.spriteSheet, context.loader.getSprite('boss2_walk'));
});

test('boss2 sheets are preloaded as four 128px frames and packaged byte-for-byte', async () => {
    const { loader } = setup();
    const loaded = new Map();
    loader.loadSprite = async (name, assetPath) => { loaded.set(name, assetPath.split('?')[0]); };
    await loader.loadAllSprites();
    for (const state of ['idle', 'walk', 'attack', 'hurt']) {
        const key = `boss2_${state}`;
        const relative = path.join('assets', 'sprites', 'enemies', `${key}.png`);
        assert.equal(loaded.get(key), `assets/sprites/enemies/${key}.png`);
        assert.equal(loader.expectedFrames[key], 4);
        const animation = loader.createAnimation(key, 4);
        assert.equal(animation.frameWidth, 128);
        assert.equal(animation.frameStride, 128);
        assert.equal(animation.frameOffset, 0);
        const bytes = fs.readFileSync(path.join(__dirname, '..', relative));
        assert.equal(bytes.readUInt32BE(16), 512);
        assert.equal(bytes.readUInt32BE(20), 128);
        assert.deepEqual(fs.readFileSync(path.join(__dirname, '..', 'www', relative)), bytes);
    }
});

test('boss1 uses its renamed artwork with matching frame counts and packaged assets', async () => {
    const { loader: spriteLoader } = setup();
    const loaded = new Map();
    spriteLoader.loadSprite = async (name, assetPath) => { loaded.set(name, assetPath.split('?')[0]); };
    await spriteLoader.loadAllSprites();
    for (const state of ['idle', 'walk', 'attack', 'hurt']) {
        const key = `boss1_${state}`;
        const relative = `assets/sprites/enemies/boss7_${state}.png`;
        assert.equal(loaded.get(key), relative);
        assert.equal(spriteLoader.expectedFrames[key], 4);
        const animation = spriteLoader.createAnimation(key, 4);
        assert.equal(animation.frameWidth, 128);
        assert.equal(animation.frameStride, 128);
        assert.equal(animation.frameOffset, 0);
        const bytes = fs.readFileSync(path.join(__dirname, '..', relative));
        assert.equal(bytes.readUInt32BE(16), 512);
        assert.equal(bytes.readUInt32BE(20), 128);
        assert.deepEqual(fs.readFileSync(path.join(__dirname, '..', 'www', relative)), bytes);
    }
    for (const name of ['enemy', 'enemyManager', 'spriteLoader', 'levelData']) {
        assert.equal(
            fs.readFileSync(path.join(__dirname, '..', 'www', 'js', `${name}.js`), 'utf8'),
            fs.readFileSync(path.join(__dirname, '..', 'js', `${name}.js`), 'utf8')
        );
    }
});

test('all preloaded sprites exist in source and packaged builds', async () => {
    const { loader } = setup();
    const loaded = new Map();
    loader.loadSprite = async (name, assetPath) => { loaded.set(name, assetPath.split('?')[0]); };
    await loader.loadAllSprites();
    assert.equal(loaded.get('chip_idle'), 'assets/sprites/characters/ninja_idle.png');
    assert.equal(loaded.get('chip_skunk_shot'), 'assets/sprites/characters/ninja_skunk_shot.png');
    assert.equal(loaded.get('fly_walk'), 'assets/sprites/enemies/fly_move.png');
    for (let number = 3; number <= 10; number++) {
        for (const state of ['idle', 'walk', 'attack', 'hurt']) {
            const key = `boss${number}_${state}`;
            assert.equal(loaded.get(key), `assets/sprites/enemies/${key}.png`);
            assert.equal(loader.expectedFrames[key], 4);
        }
    }
    for (const [name, asset] of loaded) {
        const source = path.join(__dirname, '..', asset);
        const packaged = path.join(__dirname, '..', 'www', asset);
        assert.ok(fs.existsSync(source), `missing source sprite ${name}: ${asset}`);
        assert.deepEqual(fs.readFileSync(packaged), fs.readFileSync(source), name);
    }
});

test('renamed boss artwork with padded frames is sliced correctly', async () => {
    const { loader } = setup();
    loader.loadSprite = async (name, assetPath) => {
        if (name !== 'boss3_idle') return;
        const bytes = fs.readFileSync(path.join(__dirname, '..', assetPath.split('?')[0]));
        loader.sprites[name] = { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
    };
    await loader.loadAllSprites();
    const animation = loader.createAnimation('boss3_idle', 4);
    assert.equal(animation.frameWidth, 128);
    assert.equal(animation.frameStride, 130);
});
