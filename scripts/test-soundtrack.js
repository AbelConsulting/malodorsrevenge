const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const musicDir = path.join(root, 'assets', 'audio', 'music');
const levelData = fs.readFileSync(path.join(root, 'js', 'levelData.js'), 'utf8');
const referencedTracks = new Set();
for (const match of levelData.matchAll(/music\s*:\s*\[([^\]]*)\]/g)) {
    for (const track of match[1].matchAll(/['"]([^'"]+)['"]/g)) referencedTracks.add(track[1]);
}
for (const track of ['menu_theme', 'boss_battle']) {
    referencedTracks.add(track);
}

function readWavInfo(data) {
    assert.equal(data.toString('ascii', 0, 4), 'RIFF');
    assert.equal(data.toString('ascii', 8, 12), 'WAVE');
    let format;
    let audio;
    for (let offset = 12; offset + 8 <= data.length;) {
        const id = data.toString('ascii', offset, offset + 4);
        const length = data.readUInt32LE(offset + 4);
        const start = offset + 8;
        assert.ok(start + length <= data.length, `truncated ${id} chunk`);
        if (id === 'fmt ') {
            assert.ok(length >= 16, 'WAV format chunk is too short');
            format = {
                encoding: data.readUInt16LE(start),
                channels: data.readUInt16LE(start + 2),
                sampleRate: data.readUInt32LE(start + 4),
                blockAlign: data.readUInt16LE(start + 12),
                bits: data.readUInt16LE(start + 14)
            };
        } else if (id === 'data') {
            audio = { start, length };
        }
        offset = start + length + (length % 2);
    }
    assert.ok(format, 'WAV format chunk must exist');
    assert.ok(audio, 'WAV data chunk must exist');
    assert.equal(format.encoding, 1, 'expected PCM output');
    assert.ok(format.channels === 1 || format.channels === 2, 'expected mono or stereo output');
    assert.ok(format.sampleRate > 0, 'sample rate must be positive');
    assert.equal(format.bits, 16, 'expected 16-bit PCM');
    assert.equal(format.blockAlign, format.channels * 2, 'invalid PCM frame size');
    assert.ok(audio.length >= format.blockAlign && audio.length % format.blockAlign === 0, 'invalid PCM data length');
    let peak = 0;
    for (let offset = audio.start; offset < audio.start + audio.length; offset += 2) {
        peak = Math.max(peak, Math.abs(data.readInt16LE(offset)));
    }
    const boundaryJumps = Array.from({ length: format.channels }, (_, channel) => {
        const first = data.readInt16LE(audio.start + channel * 2);
        const last = data.readInt16LE(audio.start + audio.length - format.blockAlign + channel * 2);
        return Math.abs(first - last);
    });
    return { duration: audio.length / format.blockAlign / format.sampleRate, peak, boundaryJumps };
}

test('WAV analysis measures frames and loop boundaries independently for each channel', () => {
    const header = Buffer.alloc(12);
    header.write('RIFF', 0);
    header.write('WAVE', 8);
    const fmt = Buffer.alloc(24);
    fmt.write('fmt ', 0);
    fmt.writeUInt32LE(16, 4);
    fmt.writeUInt16LE(1, 8);
    fmt.writeUInt16LE(2, 10);
    fmt.writeUInt32LE(44100, 12);
    fmt.writeUInt32LE(44100 * 4, 16);
    fmt.writeUInt16LE(4, 20);
    fmt.writeUInt16LE(16, 22);
    const extra = Buffer.from([0x4a, 0x55, 0x4e, 0x4b, 5, 0, 0, 0, 0x64, 0x61, 0x74, 0x61, 0, 0]);
    const audio = Buffer.alloc(20);
    audio.write('data', 0);
    audio.writeUInt32LE(12, 4);
    [100, 1000, 300, -4000, 110, 3000].forEach((sample, index) => audio.writeInt16LE(sample, 8 + index * 2));
    const wav = Buffer.concat([header, fmt, extra, audio]);
    wav.writeUInt32LE(wav.length - 8, 4);
    assert.deepEqual(readWavInfo(wav), { duration: 3 / 44100, peak: 4000, boundaryJumps: [10, 2000] });
});

test('all configured music has loop-ready WAV and OGG assets', () => {
    assert.ok(referencedTracks.size >= 9, 'expected campaign, menu, and boss tracks');
    for (const track of referencedTracks) {
        const wav = path.join(musicDir, `${track}.wav`);
        const ogg = path.join(musicDir, `${track}.ogg`);
        assert.ok(fs.existsSync(wav), `missing ${track}.wav`);
        assert.ok(fs.existsSync(ogg), `missing ${track}.ogg`);
        assert.equal(fs.readFileSync(ogg).toString('ascii', 0, 4), 'OggS', `${track}.ogg must be Vorbis container data`);
        const info = readWavInfo(fs.readFileSync(wav));
        assert.ok(info.duration >= 19.8, `${track}.wav is unexpectedly short (${info.duration}s)`);
        assert.ok(info.peak > 1000, `${track}.wav appears silent`);
        for (const [channel, jump] of info.boundaryJumps.entries()) {
            assert.ok(jump < 5000, `${track}.wav channel ${channel + 1} loop boundary may click (${jump})`);
        }
    }
});

test('campaign and survival play music without starting ambient audio', async () => {
    const calls = [];
    const audioManager = {
        musicElements: {},
        async loadMusic(name, file) {
            calls.push(['loadMusic', name, file]);
            this.musicElements[name] = {};
        },
        playMusic(name, loop) { calls.push(['playMusic', name, loop]); },
        loadAmbient() { assert.fail('environmental ambience should not be loaded'); },
        playAmbient() { assert.fail('environmental ambience should not be played'); }
    };
    const context = vm.createContext({
        console,
        LEVEL_CONFIGS: [{ music: ['forest_theme'] }],
        SURVIVAL_ARENA_CONFIG: { music: ['city_theme'] }
    });
    vm.runInContext(fs.readFileSync(path.join(root, 'js', 'game.js'), 'utf8') +
        '\nglobalThis.GameForTest = Game;', context);
    const game = Object.create(context.GameForTest.prototype);
    game.audioManager = audioManager;
    game.currentLevelIndex = 0;
    game.gameMode = 'campaign';
    await game.ensureLevelMusic();
    game.gameMode = 'survival';
    await game.ensureLevelMusic();
    assert.deepEqual(calls, [
        ['loadMusic', 'forest_theme', 'assets/audio/music/forest_theme.wav'],
        ['playMusic', 'forest_theme', true],
        ['loadMusic', 'city_theme', 'assets/audio/music/city_theme.wav'],
        ['playMusic', 'city_theme', true]
    ]);
});
