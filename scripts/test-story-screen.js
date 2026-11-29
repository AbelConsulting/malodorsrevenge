const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

function createGame() {
    const overlay = { hidden: false, style: { display: 'flex' } };
    const events = [];
    const window = {
        _startMenuVisible: true,
        dispatchEvent: (event) => events.push(event)
    };
    const context = vm.createContext({
        window,
        document: { getElementById: () => overlay },
        CustomEvent: class {
            constructor(type, options) {
                this.type = type;
                this.detail = options.detail;
            }
        }
    });
    const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'game.js'), 'utf8');
    vm.runInContext(source + '\nglobalThis.GameForTest = Game;', context);

    const game = Object.create(context.GameForTest.prototype);
    game.state = 'MENU';
    game._storySeen = false;
    return { game, overlay, window, events };
}

test('first start opens the story screen and hides the title overlay', async () => {
    const { game, overlay, window, events } = createGame();

    await game.startGame(0);

    assert.equal(game.state, 'STORY');
    assert.equal(overlay.hidden, true);
    assert.equal(overlay.style.display, 'none');
    assert.equal(window._startMenuVisible, false);
    assert.equal(events.length, 1);
});

test('story screen can return to the title menu', () => {
    const { game, overlay, window, events } = createGame();
    game.state = 'STORY';

    game._returnToMenuFromStory();

    assert.equal(game.state, 'MENU');
    assert.equal(overlay.hidden, false);
    assert.equal(overlay.style.display, '');
    assert.equal(window._startMenuVisible, true);
    assert.equal(events.length, 1);
});

test('story state renders through the dedicated story UI', () => {
    const { game } = createGame();
    let storyRendered = false;
    game.state = 'STORY';
    game.viewWidth = 800;
    game.viewHeight = 600;
    game.ctx = {
        canvas: { width: 800, height: 600 },
        fillRect() {},
        save() {},
        scale() {},
        restore() {}
    };
    game.ui = {
        drawStoryScreen() {
            storyRendered = true;
        }
    };

    game.render();

    assert.equal(storyRendered, true);
});
