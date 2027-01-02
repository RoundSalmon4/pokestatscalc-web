const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
    .replace(/<script[\s\S]*?<\/script>/g, '');
const dataScript = fs.readFileSync(path.join(root, 'pokemon_data.js'), 'utf8');
const translationsScript = fs.readFileSync(path.join(root, 'translations.js'), 'utf8');
const siteScript = fs.readFileSync(path.join(root, 'script.js'), 'utf8');

const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const STORAGE_KEY = 'pokestatscalc.state.v1';

async function createApp(url = 'https://example.test/', options = {}) {
    const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
    const { window } = dom;
    await new Promise(resolve => {
        if (window.document.readyState === 'complete') resolve();
        else window.addEventListener('load', resolve);
    });
    window.HTMLCanvasElement.prototype.getContext = () => ({
        clearRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
        stroke() {},
        fillText() {}
    });
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {
        value: {
            writeText: async (text) => {
                copied.push(text);
            }
        },
        configurable: true
    });
    if (options.savedState) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(options.savedState));
    }
    window.eval(`${dataScript}\n${translationsScript}\n${siteScript}\ninit();`);
    return { dom, window, document: window.document, copied };
}

let passed = 0;
async function check(name, fn) {
    try {
        await fn();
        passed += 1;
        console.log(`PASS: ${name}`);
    } catch (error) {
        console.error(`FAIL: ${name}`);
        throw error;
    }
}

(async () => {
    await check('initial list render shows capped results and ready status', async () => {
        const app = await createApp();
        const items = app.document.querySelectorAll('#pokemonList .pokemon-option');
        assert.strictEqual(items.length, 100);
        assert.strictEqual(items[0].textContent, 'Bulbasaur');
        assert.strictEqual(app.document.getElementById('status-bar').textContent, 'Ready - Select a Pokémon and enter your stats to calculate IVs');
        app.window.close();
    });

    await check('search filters results and result list supports keyboard navigation', async () => {
        const app = await createApp();
        const search = app.document.getElementById('search');
        const list = app.document.getElementById('pokemonList');
        search.value = 'Pika';
        search.dispatchEvent(new app.window.Event('input', { bubbles: true }));
        const filtered = Array.from(list.querySelectorAll('.pokemon-option'));
        assert.ok(filtered.some(item => item.textContent === 'Pikachu'));

        search.value = '';
        search.dispatchEvent(new app.window.Event('input', { bubbles: true }));
        const items = Array.from(list.querySelectorAll('.pokemon-option'));
        assert.strictEqual(items[0].tabIndex, 0);
        assert.strictEqual(items[1].tabIndex, -1);

        search.focus();
        search.dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        assert.strictEqual(app.document.activeElement, items[0]);

        items[0].dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        assert.strictEqual(app.document.activeElement, items[1]);
        assert.strictEqual(items[1].tabIndex, 0);
        assert.strictEqual(items[0].tabIndex, -1);

        items[1].dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
        assert.strictEqual(app.document.activeElement, items[0]);

        items[0].dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'End', bubbles: true }));
        assert.strictEqual(app.document.activeElement, items[items.length - 1]);

        items[items.length - 1].dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        assert.strictEqual(app.document.activeElement, search);
        app.window.close();
    });

    await check('selection updates URL and Copy Link copies current URL', async () => {
        const app = await createApp();
        const doc = app.document;
        const findItem = name => Array.from(doc.querySelectorAll('#pokemonList .pokemon-option'))
            .find(item => item.textContent === name);
        findItem('Bulbasaur').click();

        let params = new URLSearchParams(app.window.location.search);
        assert.strictEqual(params.get('pokemon'), 'Bulbasaur');
        assert.strictEqual(doc.getElementById('pokemonTitle').textContent, 'Bulbasaur');
        assert.strictEqual(doc.getElementById('status-bar').textContent, 'Selected: Bulbasaur (#1)');
        assert.strictEqual(JSON.parse(app.window.localStorage.getItem(STORAGE_KEY)).pokemon, 'Bulbasaur');

        const nature = doc.getElementById('nature');
        nature.value = 'Timid';
        nature.dispatchEvent(new app.window.Event('change', { bubbles: true }));
        params = new URLSearchParams(app.window.location.search);
        assert.strictEqual(params.get('nature'), 'Timid');
        assert.strictEqual(JSON.parse(app.window.localStorage.getItem(STORAGE_KEY)).nature, 'Timid');

        doc.getElementById('copyLinkBtn').click();
        await wait(20);
        assert.strictEqual(app.copied.length, 1);
        assert.strictEqual(app.copied[0], app.window.location.href);
        assert.strictEqual(doc.getElementById('status-bar').textContent, 'Stats link copied to clipboard');

        doc.getElementById('clearBtn').click();
        assert.strictEqual(app.window.location.search, '');
        assert.strictEqual(doc.getElementById('pokemonTitle').textContent, 'Select Pokémon');
        assert.strictEqual(JSON.parse(app.window.localStorage.getItem(STORAGE_KEY)).pokemon, null);
        assert.strictEqual(doc.getElementById('status-bar').textContent, 'Cleared');
        app.window.close();
    });

    await check('shared URL restores full build state and Max IVs lock', async () => {
        const url = 'https://example.test/?pokemon=Pikachu&level=100&nature=Timid&flipStat=1&oldGateau=1&ivs=31,30,29,28,27,26&stats=1,2,3,4,5,6&vitamins=1,0,1,0,1,0&machoBrace=50&soulDew=10&items=lightBall,eviolite';
        const app = await createApp(url);
        const doc = app.document;
        assert.strictEqual(doc.getElementById('pokemonTitle').textContent, 'Pikachu');
        assert.strictEqual(doc.getElementById('level').value, '100');
        assert.strictEqual(doc.getElementById('nature').value, 'Timid');
        assert.strictEqual(doc.getElementById('flipStat').checked, true);
        assert.strictEqual(doc.getElementById('oldGateau').checked, true);
        assert.deepStrictEqual(['ivhp', 'ivatk', 'ivdef', 'ivspAtk', 'ivspDef', 'ivspd'].map(id => doc.getElementById(id).value), ['31', '30', '29', '28', '27', '26']);
        assert.deepStrictEqual(['hp', 'atk', 'def', 'spAtk', 'spDef', 'spd'].map(id => doc.getElementById(id).value), ['1', '2', '3', '4', '5', '6']);
        assert.deepStrictEqual(['vitHP', 'vitAtk', 'vitDef', 'vitSpAtk', 'vitSpDef', 'vitSpd'].map(id => doc.getElementById(id).value), ['1', '0', '1', '0', '1', '0']);
        assert.strictEqual(doc.getElementById('machoBrace').value, '50');
        assert.strictEqual(doc.getElementById('soulDew').value, '10');
        assert.strictEqual(doc.getElementById('lightBall').checked, true);
        assert.strictEqual(doc.getElementById('eviolite').checked, true);
        assert.ok(doc.querySelector('#pokemonList .pokemon-option.selected'));

        const maxIvApp = await createApp('https://example.test/?pokemon=Pikachu&maxIv=1');
        const maxDoc = maxIvApp.document;
        assert.strictEqual(maxDoc.getElementById('maxIv').checked, true);
        assert.deepStrictEqual(['ivhp', 'ivatk', 'ivdef', 'ivspAtk', 'ivspDef', 'ivspd'].map(id => maxDoc.getElementById(id).value), ['31', '31', '31', '31', '31', '31']);
        assert.strictEqual(maxDoc.getElementById('ivhp').readOnly, true);

        app.window.close();
        maxIvApp.window.close();
    });

    await check('saved state restores inputs on reload', async () => {
        const savedState = {
            version: 1,
            language: 'en',
            pokemon: 'Bulbasaur',
            level: '75',
            nature: 'Modest',
            maxIv: false,
            flipStat: false,
            shuckleJuice: true,
            oldGateau: false,
            ivs: ['31', '31', '31', '31', '31', '31'],
            stats: ['0', '0', '0', '0', '0', '0'],
            vitamins: ['0', '0', '0', '0', '0', '0'],
            machoBrace: '5',
            soulDew: '2',
            items: { eviolite: true }
        };
        const app = await createApp('https://example.test/', { savedState });
        const doc = app.document;
        assert.strictEqual(doc.getElementById('pokemonTitle').textContent, 'Bulbasaur');
        assert.strictEqual(doc.getElementById('level').value, '75');
        assert.strictEqual(doc.getElementById('nature').value, 'Modest');
        assert.strictEqual(doc.getElementById('shuckleJuice').checked, true);
        assert.strictEqual(doc.getElementById('eviolite').checked, true);
        assert.strictEqual(doc.getElementById('machoBrace').value, '5');
        assert.strictEqual(doc.getElementById('soulDew').value, '2');
        assert.strictEqual(doc.getElementById('ivspd').value, '31');
        app.window.close();
    });

    await check('held item stack inputs clamp to maximum allowed values', async () => {
        const app = await createApp('https://example.test/');
        const doc = app.document;
        const macho = doc.getElementById('machoBrace');
        const soul = doc.getElementById('soulDew');

        macho.value = '999';
        macho.dispatchEvent(new app.window.Event('input', { bubbles: true }));
        assert.strictEqual(macho.value, '50');

        soul.value = '99';
        soul.dispatchEvent(new app.window.Event('input', { bubbles: true }));
        assert.strictEqual(soul.value, '10');

        macho.value = '12';
        macho.dispatchEvent(new app.window.Event('input', { bubbles: true }));
        assert.strictEqual(macho.value, '12');

        soul.value = '-3';
        soul.dispatchEvent(new app.window.Event('input', { bubbles: true }));
        assert.strictEqual(soul.value, '0');
        app.window.close();
    });

    await check('shared URL clamps held item stacks to maximum allowed values', async () => {
        const app = await createApp('https://example.test/?pokemon=Pikachu&machoBrace=999&soulDew=99');
        const doc = app.document;
        assert.strictEqual(doc.getElementById('machoBrace').value, '50');
        assert.strictEqual(doc.getElementById('soulDew').value, '10');
        app.window.close();
    });

    await check('calculate buttons populate fields and update shared URL', async () => {
        const app = await createApp('https://example.test/?pokemon=Bulbasaur');
        const doc = app.document;
        doc.getElementById('calculateBtn').click();
        assert.strictEqual(doc.getElementById('status-bar').textContent, 'Stats calculated and populated');
        assert.ok(Number(doc.getElementById('hp').value) > 0);
        let params = new URLSearchParams(app.window.location.search);
        assert.ok(params.get('stats'));
        assert.strictEqual(params.get('pokemon'), 'Bulbasaur');

        doc.getElementById('calculateIvBtn').click();
        assert.strictEqual(doc.getElementById('status-bar').textContent, 'IVs calculated and populated');
        params = new URLSearchParams(app.window.location.search);
        assert.ok(params.get('ivs'));
        app.window.close();
    });

    await check('language selector translates interface and persists choice', async () => {
        const app = await createApp();
        const doc = app.document;
        const languageSelect = doc.getElementById('languageSelect');
        assert.strictEqual(languageSelect.value, 'en');
        assert.strictEqual(doc.querySelector('h1').textContent, 'PokéRogue Stats Calculator');

        languageSelect.value = 'fr';
        languageSelect.dispatchEvent(new app.window.Event('change', { bubbles: true }));
        assert.strictEqual(doc.documentElement.lang, 'fr');
        assert.strictEqual(doc.querySelector('h1').textContent, 'Calculateur de statistiques PokéRogue');
        assert.strictEqual(doc.getElementById('calculateBtn').textContent, 'Calculer les statistiques');
        assert.strictEqual(doc.getElementById('status-bar').textContent, 'Prêt - Sélectionnez un Pokémon et entrez vos statistiques pour calculer les IV');
        assert.strictEqual(JSON.parse(app.window.localStorage.getItem(STORAGE_KEY)).language, 'fr');

        languageSelect.value = 'de';
        languageSelect.dispatchEvent(new app.window.Event('change', { bubbles: true }));
        assert.strictEqual(doc.documentElement.lang, 'de');
        assert.strictEqual(doc.getElementById('calculateBtn').textContent, 'Werte berechnen');
        assert.strictEqual(doc.getElementById('calculateIvBtn').textContent, 'DVs berechnen');
        app.window.close();
    });

    await check('localized saved state restores language and selected status', async () => {
        const savedState = {
            version: 1,
            language: 'es',
            pokemon: 'Charmander',
            level: '50',
            nature: '',
            maxIv: false,
            flipStat: false,
            shuckleJuice: false,
            oldGateau: false,
            ivs: ['15', '15', '15', '15', '15', '15'],
            stats: ['0', '0', '0', '0', '0', '0'],
            vitamins: ['5', '0', '0', '0', '0', '0'],
            machoBrace: '0',
            soulDew: '0',
            items: {}
        };
        const app = await createApp('https://example.test/', { savedState });
        const doc = app.document;
        assert.strictEqual(doc.documentElement.lang, 'es');
        assert.strictEqual(doc.querySelector('h1').textContent, 'Calculadora de estadísticas PokéRogue');
        assert.strictEqual(doc.getElementById('pokemonTitle').textContent, 'Charmander');
        assert.strictEqual(doc.getElementById('status-bar').textContent, 'Seleccionado: Charmander (#4)');
        assert.strictEqual(doc.getElementById('vitHP').value, '5');
        app.window.close();
    });

    console.log(`All ${passed} DOM tests passed.`);
})().catch(error => {
    console.error(error);
    process.exit(1);
});
