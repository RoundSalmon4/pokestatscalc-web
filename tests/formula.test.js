'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const checkboxState = {};
const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    document: {
        addEventListener() {},
        getElementById(id) {
            if (Object.prototype.hasOwnProperty.call(checkboxState, id)) {
                return { checked: checkboxState[id] };
            }
            return null;
        },
        querySelectorAll() {
            return [];
        }
    }
};

vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'pokemon_data.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'translations.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'script.js'), 'utf8'), sandbox);
const pokemonData = vm.runInContext('POKEMON_DATA', sandbox);
const translations = vm.runInContext('UI_TRANSLATIONS', sandbox);

function setChecked(itemId, checked) {
    checkboxState[itemId] = checked;
}

let passed = 0;
function test(name, fn) {
    fn();
    passed++;
    console.log(`PASS ${name}`);
}

test('all translation dictionaries share the same keys and non-empty values', () => {
    const baseKeys = Object.keys(translations.en).sort();
    for (const language of ['fr', 'de', 'es']) {
        assert.deepStrictEqual(Object.keys(translations[language]).sort(), baseKeys, language);
    }
    for (const language of ['en', 'fr', 'de', 'es']) {
        for (const [key, value] of Object.entries(translations[language])) {
            assert.strictEqual(typeof value, 'string', `${language}.${key}`);
            assert.ok(value.length > 0, `${language}.${key} must not be empty`);
        }
    }
});

test('every translation key used by the interface exists', () => {
    const htmlText = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const scriptText = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
    const keys = new Set();
    for (const match of htmlText.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)) keys.add(match[1]);
    for (const match of scriptText.matchAll(/\bt\('([^']+)'/g)) keys.add(match[1]);
    for (const key of keys) {
        assert.ok(Object.prototype.hasOwnProperty.call(translations.en, key), `missing translation key ${key}`);
    }
});

test('Flip Stat Challenge swaps paired stat roles', () => {
    assert.deepStrictEqual(sandbox.applyFlipStat([1, 2, 3, 4, 5, 6]), [6, 5, 4, 3, 2, 1]);
});

test('neutral natures have no stat multiplier', () => {
    const neutralNatures = ['Bashful', 'Docile', 'Hardy', 'Quirky', 'Serious'];
    const stats = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'spd'];
    for (const nature of neutralNatures) {
        for (const stat of stats) {
            assert.strictEqual(sandbox.getNatureMultiplier(nature, stat), 1.0, `${nature} ${stat}`);
        }
    }
});

test('non-neutral natures keep upstream boost and decrease values', () => {
    assert.strictEqual(sandbox.getNatureMultiplier('Adamant', 'atk'), 1.1);
    assert.strictEqual(sandbox.getNatureMultiplier('Adamant', 'spAtk'), 0.9);
    assert.strictEqual(sandbox.getNatureMultiplier('Timid', 'spd'), 1.1);
    assert.strictEqual(sandbox.getNatureMultiplier('Timid', 'atk'), 0.9);
    assert.strictEqual(sandbox.getNatureMultiplier('Modest', 'def'), 1.0);
});

test('generated data includes canEvolve for every species', () => {
    const entries = Object.entries(pokemonData);
    assert.ok(entries.length > 1000);
    for (const [name, pokemon] of entries) {
        assert.strictEqual(typeof pokemon.canEvolve, 'boolean', name);
    }
    assert.strictEqual(pokemonData.Bulbasaur.canEvolve, true);
    assert.strictEqual(pokemonData.Venusaur.canEvolve, false);
    assert.strictEqual(pokemonData.Pikachu.canEvolve, true);
    assert.strictEqual(pokemonData['Partner Pikachu'].canEvolve, true);
    assert.strictEqual(pokemonData['Gigantamax Pikachu'].canEvolve, true);
    assert.strictEqual(pokemonData['Alola Marowak'].canEvolve, false);
});

test('Eviolite eligibility matches species that can evolve', () => {
    for (const name of ['Bulbasaur', 'Ivysaur', 'Pikachu', 'Partner Pikachu', 'Pichu', 'Cubone', 'Clamperl', 'Eevee']) {
        assert.strictEqual(sandbox.canUseEviolite(name), true, `${name} should allow Eviolite`);
    }
    for (const name of [
        'Venusaur',
        'Mega Venusaur',
        'Gigantamax Venusaur',
        'Raichu',
        'Alola Raichu',
        'Vaporeon',
        'Marowak',
        'Alola Marowak',
        'Huntail',
        'Ditto',
        'Gigantamax Pikachu',
        'Gigantamax Eevee'
    ]) {
        assert.strictEqual(sandbox.canUseEviolite(name), false, `${name} should not allow Eviolite`);
    }
});

test('Light Ball applies to Pikachu species forms by species ID', () => {
    setChecked('lightBall', true);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 1, 'Pikachu'), 200);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 3, 'Partner Pikachu'), 200);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 1, 'Cosplay Pikachu'), 200);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 2, 'Pikachu'), 100);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 1, 'Raichu'), 100);
    setChecked('lightBall', false);
});

test('Thick Club applies to Cubone, Marowak, and Alolan Marowak', () => {
    setChecked('thickClub', true);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 1, 'Cubone'), 200);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 1, 'Marowak'), 200);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 1, 'Alola Marowak'), 200);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 3, 'Alola Marowak'), 100);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 1, 'Venusaur'), 100);
    setChecked('thickClub', false);
});

test('Ditto and Clamperl species items target the correct stats', () => {
    setChecked('metalPowder', true);
    setChecked('quickPowder', true);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 2, 'Ditto'), 200);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 5, 'Ditto'), 200);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 1, 'Ditto'), 100);
    setChecked('metalPowder', false);
    setChecked('quickPowder', false);

    setChecked('deepSeaScale', true);
    setChecked('deepSeaTooth', true);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 4, 'Clamperl'), 200);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 3, 'Clamperl'), 200);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(100, 2, 'Clamperl'), 100);
    setChecked('deepSeaScale', false);
    setChecked('deepSeaTooth', false);
});

test('Eviolite applies only to eligible species and caps via final floor', () => {
    setChecked('eviolite', true);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(101, 2, 'Bulbasaur'), 151);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(101, 2, 'Venusaur'), 101);
    assert.strictEqual(sandbox.applyFinalStatMultiplier(101, 1, 'Bulbasaur'), 101);
    setChecked('eviolite', false);
});

test('Macho Brace bonuses apply at 50 stacks only', () => {
    assert.strictEqual(sandbox.applyMachoToStat(100, false, 0), 100);
    assert.strictEqual(sandbox.applyMachoToStat(100, false, 49), 149);
    assert.strictEqual(sandbox.applyMachoToStat(100, false, 50), 157);
    assert.strictEqual(sandbox.applyMachoToStat(100, true, 49), 198);
    assert.strictEqual(sandbox.applyMachoToStat(100, true, 50), 220);
});

test('vitamin formula and IV cap validation match upstream limits', () => {
    assert.deepStrictEqual(sandbox.applyVitaminsToBaseStats([100, 49], [1, 2]), [110, 58]);
    assert.strictEqual(sandbox.isVitaminStackValid(31, 31), true);
    assert.strictEqual(sandbox.isVitaminStackValid(0, 0), true);
    assert.strictEqual(sandbox.isVitaminStackValid(32, 31), false);
    assert.strictEqual(sandbox.isVitaminStackValid(10, 5), false);
    assert.strictEqual(sandbox.isVitaminStackValid(-1, 31), false);
});

test('stack input parser rejects out-of-range and non-integer values', () => {
    assert.strictEqual(sandbox.parseBoundedInteger('50', 0, 50), 50);
    assert.strictEqual(sandbox.parseBoundedInteger('', 0, 50), 0);
    assert.strictEqual(sandbox.parseBoundedInteger('51', 0, 50), null);
    assert.strictEqual(sandbox.parseBoundedInteger('-1', 0, 50), null);
    assert.strictEqual(sandbox.parseBoundedInteger('2.5', 0, 50), null);
    assert.strictEqual(sandbox.parseBoundedInteger('abc', 0, 50), null);
});

test('held item stack inputs clamp to allowed ranges', () => {
    assert.strictEqual(sandbox.parseClampedInteger('999', 0, 50, 0), 50);
    assert.strictEqual(sandbox.parseClampedInteger('-5', 0, 50, 0), 0);
    assert.strictEqual(sandbox.parseClampedInteger('25', 0, 50, 0), 25);
    assert.strictEqual(sandbox.parseClampedInteger('abc', 0, 50, 0), 0);

    const input = { value: '999' };
    sandbox.clampInputValue(input, 0, 50);
    assert.strictEqual(input.value, '50');
    input.value = '-5';
    sandbox.clampInputValue(input, 0, 50);
    assert.strictEqual(input.value, '0');
    input.value = '25';
    sandbox.clampInputValue(input, 0, 50);
    assert.strictEqual(input.value, '25');
    input.value = '';
    sandbox.clampInputValue(input, 0, 50);
    assert.strictEqual(input.value, '');
});

test('IV rounding ambiguity example at level 100', () => {
    const iv7 = sandbox.calculateStatForBase(49, 7, 100, false, 0.9, 0);
    const iv8 = sandbox.calculateStatForBase(49, 8, 100, false, 0.9, 0);
    assert.strictEqual(iv7, 99);
    assert.strictEqual(iv8, 99);
});

console.log(`\n${passed} formula tests passed`);
