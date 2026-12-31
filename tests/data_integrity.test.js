const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dataPath = path.join(root, 'pokemon_data.js');
const imagesDir = path.join(root, 'images');

const VALID_TYPES = new Set([
    'Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Fighting', 'Poison',
    'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark',
    'Steel', 'Fairy'
]);

const dataText = fs.readFileSync(dataPath, 'utf8');
const data = JSON.parse(dataText.slice(dataText.indexOf('{'), dataText.lastIndexOf('}') + 1));
const names = Object.keys(data);
const errors = [];
const ids = new Set();

assert.ok(names.length > 1000, 'pokemon_data.js should contain more than 1000 entries');

for (const [name, entry] of Object.entries(data)) {
    for (const field of ['id', 'hp', 'attack', 'defense', 'spAttack', 'spDefense', 'speed', 'bst', 'type1', 'type2', 'abilities', 'passive', 'hidden', 'evolution', 'img', 'canEvolve']) {
        if (!(field in entry)) errors.push(`${name}: missing field ${field}`);
    }
    if (!Number.isInteger(entry.id) || entry.id <= 0) errors.push(`${name}: invalid id ${entry.id}`);
    ids.add(entry.id);
    if (!VALID_TYPES.has(entry.type1)) errors.push(`${name}: invalid type1 ${entry.type1}`);
    if (entry.type2 && !VALID_TYPES.has(entry.type2)) errors.push(`${name}: invalid type2 ${entry.type2}`);
    if (entry.type2 && entry.type2 === entry.type1) errors.push(`${name}: duplicate type2 ${entry.type2}`);

    let statSum = 0;
    for (const stat of ['hp', 'attack', 'defense', 'spAttack', 'spDefense', 'speed']) {
        if (!Number.isFinite(entry[stat]) || entry[stat] <= 0) {
            errors.push(`${name}: invalid ${stat} ${entry[stat]}`);
        } else {
            statSum += entry[stat];
        }
    }
    if (!Number.isFinite(entry.bst) || entry.bst !== statSum) {
        errors.push(`${name}: bst ${entry.bst} does not equal stat sum ${statSum}`);
    }
    if (typeof entry.abilities !== 'string' || !entry.abilities.trim()) errors.push(`${name}: missing abilities`);
    if (typeof entry.passive !== 'string' || !entry.passive.trim()) errors.push(`${name}: missing passive`);
    if (typeof entry.hidden !== 'string') errors.push(`${name}: invalid hidden ability field`);
    if (typeof entry.evolution !== 'string') errors.push(`${name}: invalid evolution field`);
    if (typeof entry.canEvolve !== 'boolean') errors.push(`${name}: canEvolve must be boolean`);

    if (typeof entry.img !== 'string' || !/^[A-Za-z0-9_-]+$/.test(entry.img)) {
        errors.push(`${name}: invalid img ${entry.img}`);
    } else if (!fs.existsSync(path.join(imagesDir, `${entry.img}_0.png`))) {
        errors.push(`${name}: missing sprite images/${entry.img}_0.png`);
    }
}

for (const name of ['Bulbasaur', 'Pikachu', 'Venusaur', 'Miraidon']) {
    if (!data[name]) errors.push(`expected species missing: ${name}`);
}
if (data.Bulbasaur && data.Bulbasaur.canEvolve !== true) errors.push('Bulbasaur should have canEvolve true');
if (data.Venusaur && data.Venusaur.canEvolve !== false) errors.push('Venusaur should have canEvolve false');

if (errors.length) {
    console.error('Data integrity failures:');
    for (const error of errors.slice(0, 30)) console.error(`- ${error}`);
    if (errors.length > 30) console.error(`... and ${errors.length - 30} more`);
    process.exit(1);
}

console.log(`PASS: data integrity (${names.length} entries, ${ids.size} ids)`);
