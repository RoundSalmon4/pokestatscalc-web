/**
 * PokéRogue Stats Calculator
 * 
 * Stat calculation formulas verified against PokéRogue source:
 * - src/field/pokemon.ts (calculateStats method)
 * - src/data/nature.ts (getNatureStatMultiplier)
 * - src/modifier/modifier.ts (all stat modifiers)
 */

let selectedPokemon = null;

function initPokemonData() {
    if (typeof POKEMON_DATA !== 'undefined') {
        console.log('Loaded ' + Object.keys(POKEMON_DATA).length + ' Pokemon');
    } else {
        console.error('POKEMON_DATA not found!');
    }
}

const STAT_KEYS = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'spd'];
const STAT_NAMES = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];

const NATURE_MODIFIERS = {
    'Adamant': { increases: 'atk', decreases: 'spAtk' },
    'Bashful': { increases: 'spAtk', decreases: 'spAtk' },
    'Bold': { increases: 'def', decreases: 'atk' },
    'Brave': { increases: 'atk', decreases: 'spd' },
    'Calm': { increases: 'spDef', decreases: 'atk' },
    'Careful': { increases: 'spDef', decreases: 'spAtk' },
    'Docile': { increases: 'def', decreases: 'def' },
    'Gentle': { increases: 'spDef', decreases: 'def' },
    'Hardy': { increases: 'atk', decreases: 'atk' },
    'Hasty': { increases: 'spd', decreases: 'def' },
    'Impish': { increases: 'def', decreases: 'spAtk' },
    'Jolly': { increases: 'spd', decreases: 'spAtk' },
    'Lax': { increases: 'def', decreases: 'spDef' },
    'Lonely': { increases: 'atk', decreases: 'def' },
    'Mild': { increases: 'spAtk', decreases: 'def' },
    'Modest': { increases: 'spAtk', decreases: 'atk' },
    'Naive': { increases: 'spd', decreases: 'spDef' },
    'Naughty': { increases: 'atk', decreases: 'spDef' },
    'Quiet': { increases: 'spAtk', decreases: 'spd' },
    'Quirky': { increases: 'spDef', decreases: 'spDef' },
    'Rash': { increases: 'spAtk', decreases: 'spDef' },
    'Relaxed': { increases: 'def', decreases: 'spd' },
    'Sassy': { increases: 'spDef', decreases: 'spd' },
    'Serious': { increases: 'spd', decreases: 'spd' },
    'Timid': { increases: 'spd', decreases: 'atk' }
};

const MAX_MACHO_BRACE_STACKS = 50;
const MAX_SOUL_DEW_STACKS = 10;
const MAX_VITAMIN_STACKS = 31;

// Species with at least one evolution in pagefaultgames/pokerogue beta at
// commit 809501c5d308e52722dad17b92bf6717225a4360.
const EVOLVABLE_SPECIES_IDS = new Set([
    1, 2, 4, 5, 7, 8, 10, 11, 13, 14, 16, 17, 19, 21, 23, 25,
    27, 29, 30, 32, 33, 35, 37, 39, 41, 42, 43, 44, 46, 48, 50, 52,
    54, 56, 57, 58, 60, 61, 63, 64, 66, 67, 69, 70, 72, 74, 75, 77,
    79, 81, 82, 84, 86, 88, 90, 92, 93, 95, 96, 98, 100, 102, 104, 108,
    109, 111, 112, 113, 114, 116, 117, 118, 120, 123, 125, 126, 129, 133, 137, 138,
    140, 147, 148, 152, 153, 155, 156, 158, 159, 161, 163, 165, 167, 170, 172, 173,
    174, 175, 176, 177, 179, 180, 183, 187, 188, 190, 191, 193, 194, 198, 200, 203,
    204, 206, 207, 209, 215, 216, 217, 218, 220, 221, 223, 228, 231, 233, 234, 236,
    238, 239, 240, 246, 247, 252, 253, 255, 256, 258, 259, 261, 263, 265, 266, 268,
    270, 271, 273, 274, 276, 278, 280, 281, 283, 285, 287, 288, 290, 293, 294, 296,
    298, 299, 300, 304, 305, 307, 309, 315, 316, 318, 320, 322, 325, 328, 329, 331,
    333, 339, 341, 343, 345, 347, 349, 353, 355, 356, 360, 361, 363, 364, 366, 371,
    372, 374, 375, 387, 388, 390, 391, 393, 394, 396, 397, 399, 401, 403, 404, 406,
    408, 410, 412, 415, 418, 420, 422, 425, 427, 431, 433, 434, 436, 438, 439, 440,
    443, 444, 446, 447, 449, 451, 453, 456, 458, 459, 495, 496, 498, 499, 501, 502,
    504, 506, 507, 509, 511, 513, 515, 517, 519, 520, 522, 524, 525, 527, 529, 532,
    533, 535, 536, 540, 541, 543, 544, 546, 548, 551, 552, 554, 557, 559, 562, 564,
    566, 568, 570, 572, 574, 575, 577, 578, 580, 582, 583, 585, 588, 590, 592, 595,
    597, 599, 600, 602, 603, 605, 607, 608, 610, 611, 613, 616, 619, 622, 624, 625,
    627, 629, 633, 634, 636, 650, 651, 653, 654, 656, 657, 659, 661, 662, 664, 665,
    667, 669, 670, 672, 674, 677, 679, 680, 682, 684, 686, 688, 690, 692, 694, 696,
    698, 704, 705, 708, 710, 712, 714, 722, 723, 725, 726, 728, 729, 731, 732, 734,
    736, 737, 739, 742, 744, 747, 749, 751, 753, 755, 757, 759, 761, 762, 767, 769,
    772, 782, 783, 789, 790, 803, 808, 810, 811, 813, 814, 816, 817, 819, 821, 822,
    824, 825, 827, 829, 831, 833, 835, 837, 838, 840, 843, 846, 848, 850, 852, 854,
    856, 857, 859, 860, 868, 872, 878, 884, 885, 886, 891, 906, 907, 909, 910, 912,
    913, 915, 917, 919, 921, 922, 924, 926, 928, 929, 932, 933, 935, 938, 940, 942,
    944, 946, 948, 951, 953, 955, 957, 958, 960, 963, 965, 969, 971, 974, 996, 997,
    999, 1011, 1012, 2019, 2027, 2037, 2050, 2052, 2074, 2075, 2088, 4052, 4077, 4079, 4083, 4122,
    4222, 4263, 4264, 4554, 4562, 6058, 6100, 6211, 6215, 6550, 6570, 6705, 8194
]);

const SPECIES_STAT_ITEMS = {
    lightBall: { ids: new Set([25]), stats: [1, 3], multiplier: 2 },
    thickClub: { ids: new Set([104, 105, 2105]), stats: [1], multiplier: 2 },
    metalPowder: { ids: new Set([132]), stats: [2], multiplier: 2 },
    quickPowder: { ids: new Set([132]), stats: [5], multiplier: 2 },
    deepSeaScale: { ids: new Set([366]), stats: [4], multiplier: 2 },
    deepSeaTooth: { ids: new Set([366]), stats: [3], multiplier: 2 }
};

const SPECIES_ITEM_IDS = Object.keys(SPECIES_STAT_ITEMS);
const HELD_ITEM_IDS = ['eviolite', ...SPECIES_ITEM_IDS];

const VITAMIN_FIELDS = [
    ['vitHP', 'HP Up'],
    ['vitAtk', 'Protein'],
    ['vitDef', 'Iron'],
    ['vitSpAtk', 'Calcium'],
    ['vitSpDef', 'Zinc'],
    ['vitSpd', 'Carbos']
];

function isMaxForm(pokemonName) {
    return /^(Gigantamax|Eternamax) /.test(pokemonName);
}

function canUseEviolite(pokemonName) {
    const pokemon = POKEMON_DATA[pokemonName];
    if (!pokemon || isMaxForm(pokemonName)) return false;
    return EVOLVABLE_SPECIES_IDS.has(pokemon.id);
}

function isSpeciesItemApplicable(itemId, pokemonName) {
    const item = SPECIES_STAT_ITEMS[itemId];
    const pokemon = POKEMON_DATA[pokemonName];
    return !!item && !!pokemon && item.ids.has(pokemon.id);
}

function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function setStatus(msg, isError = false) {
    const statusBar = document.getElementById('status-bar');
    statusBar.textContent = msg;
    statusBar.style.color = isError ? '#ff6b6b' : '#888';
}

function addToLog(text, type = '') {
    const log = document.getElementById('calculationLog');
    if (!log) return;
    
    const line = document.createElement('div');
    line.className = 'terminal-line ' + type;
    log.appendChild(line);
    
    // Parse inline <span class="XXX">content</span> tags safely
    const segments = [];
    let lastIndex = 0;
    const spanRe = /<span\s+class="([^"]+)">([^<]*)<\/span>/g;
    let match;
    while ((match = spanRe.exec(text)) !== null) {
        if (match.index > lastIndex) {
            segments.push({ content: text.substring(lastIndex, match.index) });
        }
        segments.push({ className: match[1], content: match[2] });
        lastIndex = match.index + match[0].length;
    }
    if (lastIndex < text.length) {
        segments.push({ content: text.substring(lastIndex) });
    }
    if (segments.length === 0) {
        segments.push({ content: text });
    }
    
    // Build DOM nodes for each segment
    const nodes = segments.map(seg => {
        if (seg.className) {
            const span = document.createElement('span');
            span.className = seg.className;
            line.appendChild(span);
            return { el: span, content: seg.content };
        } else {
            const node = document.createTextNode('');
            line.appendChild(node);
            return { el: node, content: seg.content };
        }
    });
    
    // Typing effect — write to textContent to avoid HTML injection
    const speed = 3;
    let segIdx = 0;
    let charIdx = 0;
    
    function typeChar() {
        if (segIdx >= nodes.length) {
            log.scrollTop = log.scrollHeight;
            return;
        }
        const seg = nodes[segIdx];
        if (charIdx < seg.content.length) {
            charIdx++;
            seg.el.textContent = seg.content.substring(0, charIdx);
            setTimeout(typeChar, speed);
        } else {
            segIdx++;
            charIdx = 0;
            setTimeout(typeChar, speed);
        }
        log.scrollTop = log.scrollHeight;
    }
    typeChar();
}

function clearLog() {
    const log = document.getElementById('calculationLog');
    if (log) log.innerHTML = '<div class="terminal-line">> Select a Pokémon to begin</div>';
}

function clearHighlights() {
    document.querySelectorAll('.error-highlight').forEach(el => {
        el.classList.remove('error-highlight');
    });
}

function highlightField(fieldId) {
    const field = document.getElementById(fieldId);
    if (field) field.classList.add('error-highlight');
}

function parseBoundedInteger(rawValue, min, max, allowEmptyZero = true) {
    const trimmed = String(rawValue ?? '').trim();
    if (trimmed === '') return allowEmptyZero ? 0 : null;
    const value = Number(trimmed);
    return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function readBoundedInput(id, label, min, max) {
    const el = document.getElementById(id);
    const value = parseBoundedInteger(el?.value, min, max);
    if (value === null) {
        setStatus(`Error: Invalid ${label} (must be ${min}-${max})`, true);
        highlightField(id);
    }
    return value;
}

function readHeldItemStacks() {
    const machoBrace = readBoundedInput('machoBrace', 'Macho Brace stacks', 0, MAX_MACHO_BRACE_STACKS);
    if (machoBrace === null) return null;
    const soulDew = readBoundedInput('soulDew', 'Soul Dew stacks', 0, MAX_SOUL_DEW_STACKS);
    if (soulDew === null) return null;
    return { machoBrace, soulDew };
}

function readVitaminStacks() {
    const values = [];
    for (const [id, label] of VITAMIN_FIELDS) {
        const value = readBoundedInput(id, `${label} vitamins`, 0, MAX_VITAMIN_STACKS);
        if (value === null) return null;
        values.push(value);
    }
    return values;
}

function isVitaminStackValid(vitaminStacks, iv) {
    return Number.isInteger(vitaminStacks) && vitaminStacks >= 0 && vitaminStacks <= iv;
}

function getPokemonList() {
    return Object.keys(POKEMON_DATA).sort((a, b) => (POKEMON_DATA[a].id || 0) - (POKEMON_DATA[b].id || 0));
}

function getFilteredPokemonList(filter) {
    const filterLower = filter.toLowerCase();
    return getPokemonList().filter(name => name.toLowerCase().includes(filterLower)).slice(0, 100);
}

function populatePokemonList(filter = '') {
    const listContainer = document.getElementById('pokemonList');
    listContainer.innerHTML = '';
    const pokemonNames = getFilteredPokemonList(filter);
    pokemonNames.forEach(name => {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'pokemon-option';
        option.setAttribute('role', 'option');
        option.dataset.name = name;
        option.textContent = name;
        const isSelected = selectedPokemon === name;
        option.setAttribute('aria-selected', String(isSelected));
        if (isSelected) option.classList.add('selected');
        option.addEventListener('click', () => selectPokemon(name));
        listContainer.appendChild(option);
    });
}

function updateHeldItemVisibility(pokemonName) {
    const items = [
        { id: 'eviolite', check: canUseEviolite },
        ...SPECIES_ITEM_IDS.map(id => ({ id }))
    ];

    items.forEach(item => {
        const el = document.getElementById(item.id);
        const label = el?.parentElement;
        if (el && label) {
            const visible = item.check
                ? item.check(pokemonName)
                : isSpeciesItemApplicable(item.id, pokemonName);
            label.style.display = visible ? '' : 'none';
            el.disabled = !visible;
            if (!visible) el.checked = false;
        }
    });
}

function selectPokemon(name) {
    const pokemon = POKEMON_DATA[name];
    if (!pokemon) return;
    selectedPokemon = name;
    clearHighlights();
    document.getElementById('pokemonTitle').textContent = name;
    const listContainer = document.getElementById('pokemonList');
    Array.from(listContainer.children).forEach(child => {
        const isSelected = child.dataset.name === name;
        child.classList.toggle('selected', isSelected);
        child.setAttribute('aria-selected', String(isSelected));
    });
    const imgId = pokemon.img || pokemon.id;

    // Update held item visibility based on species
    updateHeldItemVisibility(name);
    updateBaseStatsDisplay();

    // Use DOM APIs for the sprite, no innerHTML risk
    const spriteContainer = document.getElementById('pokemonSprite');
    spriteContainer.innerHTML = '';
    const img = document.createElement('img');
    img.src = `images/${imgId}_0.png`;
    img.alt = name;
    img.onerror = function() { this.style.display = 'none'; this.parentElement.classList.add('no-sprite'); };
    spriteContainer.appendChild(img);

    clearLog();
    addToLog(`> Selected: ${escapeHtml(name)}`, '');
    setStatus(`Selected: ${name} (#${pokemon.id})`);
    // Draw radar after DOM update
    setTimeout(() => drawStatPentagon(null), 0);
}

function updateBaseStatsDisplay() {
    const pokemon = POKEMON_DATA[selectedPokemon];
    if (!pokemon) return;
    
    const flipStat = document.getElementById('flipStat').checked;
    const shuckleJuice = document.getElementById('shuckleJuice').checked;
    const oldGateau = document.getElementById('oldGateau').checked;
    
    let baseStats = [pokemon.hp, pokemon.attack, pokemon.defense, pokemon.spAttack, pokemon.spDefense, pokemon.speed];
    const rawBase = baseStats.slice();
    
    // Apply modifiers
    if (flipStat) baseStats = applyFlipStat(baseStats);
    if (shuckleJuice) baseStats = applyShuckleJuice(baseStats);
    if (oldGateau) baseStats = applyOldGateau(baseStats, rawBase);
    
    const statLabels = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spd'];
    const statValues = baseStats;
    let statsHtml = '<div class="stat-line-container">';
    statLabels.forEach((label, i) => {
        statsHtml += `<div class="stat-line"><span class="stat-label">${escapeHtml(label)}:</span><span class="stat-value">${escapeHtml(statValues[i])}</span></div>`;
    });
    statsHtml += `<div class="total-bst">BST: ${escapeHtml(baseStats.reduce((a, b) => a + b, 0))}</div>`;
    statsHtml += `<div class="type-line">Type: ${escapeHtml(pokemon.type1)}${pokemon.type2 ? '/' + escapeHtml(pokemon.type2) : ''}</div>`;
    statsHtml += '</div>';
    
    document.getElementById('baseStatsDisplay').innerHTML = statsHtml;
}

function applyFlipStat(baseStats) {
    const stats = baseStats.slice();
    const temp = [...stats];
    stats[0] = temp[5]; stats[1] = temp[4]; stats[2] = temp[3];
    stats[3] = temp[2]; stats[4] = temp[1]; stats[5] = temp[0];
    return stats;
}

function applyShuckleJuice(baseStats) {
    // Shuckle Juice: +10 to every base stat except HP, which gains +5 (HP is affected by half)
    const stats = [...baseStats];
    stats[0] += Math.floor(10 / 2);
    for (let i = 1; i < 6; i++) {
        stats[i] += 10;
    }
    return stats;
}

function applyOldGateau(baseStats, rawBase) {
    // Old Gateau: +20 to the lower stat of each pair (HP/Spd, Atk/SpA, Def/SpD),
    // decided against the species' own base stats. Ties favor the second stat.
    const stats = [...baseStats];
    const pairs = [[0, 5], [1, 3], [2, 4]];
    pairs.forEach(([a, b]) => {
        stats[rawBase[a] < rawBase[b] ? a : b] += 20;
    });
    return stats;
}

function applyVitaminsToBaseStats(baseStats, vitamins) {
    return baseStats.map((stat, i) => Math.floor(stat * (1 + (vitamins[i] || 0) * 0.1)));
}

function getNatureMultiplier(natureName, statKey) {
    const nature = NATURE_MODIFIERS[natureName];
    if (!nature || nature.increases === nature.decreases) return 1.0;
    if (nature.increases === statKey) return 1.1;
    if (nature.decreases === statKey) return 0.9;
    return 1.0;
}

function applyMachoToStat(statValue, isHp, machoBraceStacks) {
    // Macho Brace applies to the computed stat (after nature, like calculateStats in the game):
    // +2 HP / +1 other per stack, +10% HP / +5% others at max (50) stacks.
    let value = statValue;
    if (isHp) {
        value += 2 * machoBraceStacks;
        if (machoBraceStacks === MAX_MACHO_BRACE_STACKS) value = Math.floor(value * 1.1);
    } else {
        value += machoBraceStacks;
        if (machoBraceStacks === MAX_MACHO_BRACE_STACKS) value = Math.floor(value * 1.05);
    }
    return value;
}

function applyFinalStatMultiplier(value, statIndex, pokemonName) {
    // Species/evolution stat boosters apply to the final stat (getEffectiveStat in the game).
    let result = value;
    const pokemon = POKEMON_DATA[pokemonName];
    if (pokemon) {
        for (const itemId of SPECIES_ITEM_IDS) {
            const item = SPECIES_STAT_ITEMS[itemId];
            const checked = document.getElementById(itemId)?.checked;
            if (checked && item.ids.has(pokemon.id) && item.stats.includes(statIndex)) {
                result *= item.multiplier;
            }
        }
    }
    if (document.getElementById('eviolite')?.checked && canUseEviolite(pokemonName) && (statIndex === 2 || statIndex === 4)) {
        result = Math.floor(result * 1.5);
    }
    return Math.max(1, result);
}

function applyFinalStatMultipliers(stats, pokemonName) {
    const out = {};
    STAT_KEYS.forEach((key, i) => {
        out[key] = applyFinalStatMultiplier(stats[key], i, pokemonName);
    });
    return out;
}

function calculateStats() {
    clearHighlights();
    
    if (!selectedPokemon) {
        setStatus('Error: Please select a Pokémon', true);
        highlightField('search');
        return null;
    }
    
    const level = parseInt(document.getElementById('level').value);
    if (!level || level < 1 || level > 99999) {
        setStatus('Error: Please enter a valid level (1-99999)', true);
        highlightField('level');
        return null;
    }
    
    const maxIv = document.getElementById('maxIv').checked;
    const flipStat = document.getElementById('flipStat').checked;
    const shuckleJuice = document.getElementById('shuckleJuice').checked;
    const oldGateau = document.getElementById('oldGateau').checked;

    const ivs = STAT_KEYS.map((key, i) => {
        if (maxIv) return 31;
        const elem = document.getElementById(`iv${key}`);
        if (!elem) return null;
        const val = parseInt(elem.value);
        if (isNaN(val) || val < 0 || val > 31) {
            setStatus(`Error: Invalid IV for ${STAT_NAMES[i]} (must be 0-31)`, true);
            highlightField(`iv${key}`);
            return null;
        }
        return val || 0;
    });
    if (ivs.includes(null)) return null;

    const heldStacks = readHeldItemStacks();
    if (!heldStacks) return null;
    const vitamins = readVitaminStacks();
    if (!vitamins) return null;
    for (let i = 0; i < vitamins.length; i++) {
        if (!isVitaminStackValid(vitamins[i], ivs[i])) {
            setStatus(`Error: ${VITAMIN_FIELDS[i][1]} cannot exceed ${STAT_NAMES[i]} IV (${ivs[i]})`, true);
            highlightField(VITAMIN_FIELDS[i][0]);
            return null;
        }
    }

    const pokemon = POKEMON_DATA[selectedPokemon];
    const natureName = document.getElementById('nature').value;
    const { machoBrace, soulDew } = heldStacks;
    
    let baseStats = [pokemon.hp, pokemon.attack, pokemon.defense, pokemon.spAttack, pokemon.spDefense, pokemon.speed];
    const rawBase = baseStats.slice();
    const natureMults = STAT_KEYS.map(key => getNatureMultiplier(natureName, key));
    
    addToLog(`<span class="label">Level:</span> ${escapeHtml(level)} | <span class="label">Nature:</span> ${escapeHtml(natureName || 'Neutral')}`, '');
    
    if (flipStat) baseStats = applyFlipStat(baseStats);
    if (shuckleJuice) baseStats = applyShuckleJuice(baseStats);
    if (oldGateau) baseStats = applyOldGateau(baseStats, rawBase);
    baseStats = applyVitaminsToBaseStats(baseStats, vitamins);
    
    addToLog(`<span class="label">Base+Vit:</span> ${escapeHtml(baseStats.join(' '))}`, '');
    
    const stats = {};
    STAT_KEYS.forEach((key, index) => {
        let natureMult = natureMults[index];
        // Apply Soul Dew (extra nature boost; neutral natures unaffected)
        if (natureMult !== 1.0 && soulDew > 0) {
            const sign = natureMult > 1 ? 1 : -1;
            natureMult += sign * soulDew * 0.1;
        }
        
        const calculated = calculateStatForBase(baseStats[index], ivs[index], level, key === 'hp', natureMult, machoBrace);
        stats[key] = calculated;
        
        addToLog(`  ${key.toUpperCase()}: ${stats[key]}`, 'formula');
    });
    
    const finalStats = applyFinalStatMultipliers(stats, selectedPokemon);
    
    addToLog(`<span class="result">Final: HP=${escapeHtml(finalStats.hp)} Atk=${escapeHtml(finalStats.atk)} Def=${escapeHtml(finalStats.def)} SpA=${escapeHtml(finalStats.spAtk)} SpD=${escapeHtml(finalStats.spDef)} Spd=${escapeHtml(finalStats.spd)}</span>`, 'result');
    
    return finalStats;
}

function calculateStatForBase(base, iv, level, isHp, natureMult, machoBraceStacks) {
    // Mirrors calculateStats() in the PokéRogue source: stat = floor((2*base+iv)*level/100),
    // HP adds level+10, others add +5 then apply nature, then Macho Brace on the result.
    let value = Math.floor((2 * base + iv) * level / 100);
    if (isHp) {
        value += level + 10;
    } else {
        value += 5;
        if (natureMult !== 1.0) {
            value = natureMult > 1 ? Math.ceil(value * natureMult) : Math.floor(value * natureMult);
        }
        value = Math.max(1, value);
    }
    if (machoBraceStacks > 0) value = applyMachoToStat(value, isHp, machoBraceStacks);
    return Math.max(1, value);
}

function populateStats(stats) {
    STAT_KEYS.forEach(key => document.getElementById(key).value = stats[key]);
}

function calculateIVs() {
    clearHighlights();
    
    if (!selectedPokemon) {
        setStatus('Error: Please select a Pokémon', true);
        highlightField('search');
        return null;
    }
    
    const level = parseInt(document.getElementById('level').value);
    if (!level || level < 1 || level > 99999) {
        setStatus('Error: Please enter a valid level (1-99999)', true);
        highlightField('level');
        return null;
    }
    
    const actualStats = STAT_KEYS.map((key, i) => {
        const val = parseInt(document.getElementById(key).value);
        if (isNaN(val) || val < 1) {
            setStatus(`Error: Please enter a valid stat for ${STAT_NAMES[i]}`, true);
            highlightField(key);
            return null;
        }
        return val;
    });
    if (actualStats.includes(null)) return null;
    
    const pokemon = POKEMON_DATA[selectedPokemon];
    const natureName = document.getElementById('nature').value;
    const flipStat = document.getElementById('flipStat').checked;
    const shuckleJuice = document.getElementById('shuckleJuice').checked;
    const oldGateau = document.getElementById('oldGateau').checked;

    const heldStacks = readHeldItemStacks();
    if (!heldStacks) return null;
    const vitamins = readVitaminStacks();
    if (!vitamins) return null;
    const { machoBrace, soulDew } = heldStacks;
    
    let baseStats = [pokemon.hp, pokemon.attack, pokemon.defense, pokemon.spAttack, pokemon.spDefense, pokemon.speed];
    const rawBase = baseStats.slice();
    if (flipStat) baseStats = applyFlipStat(baseStats);
    if (shuckleJuice) baseStats = applyShuckleJuice(baseStats);
    if (oldGateau) baseStats = applyOldGateau(baseStats, rawBase);
    baseStats = applyVitaminsToBaseStats(baseStats, vitamins);
    
    const natureMults = STAT_KEYS.map(key => {
        let mult = getNatureMultiplier(natureName, key);
        if (mult !== 1.0 && soulDew > 0) {
            mult += (mult > 1 ? 1 : -1) * soulDew * 0.1;
        }
        return mult;
    });
    
    const ivs = {};
    const ranges = {};
    const ivRanges = {};
    const ivMatches = {};
    let hasImpossible = false;
    STAT_KEYS.forEach((key, index) => {
        const isHp = key === 'hp';
        const matches = [];
        let minPossible = Infinity;
        let maxPossible = -1;
        for (let iv = vitamins[index]; iv <= 31; iv++) {
            const computed = calculateStatForBase(baseStats[index], iv, level, isHp, natureMults[index], machoBrace);
            const finalStat = applyFinalStatMultiplier(computed, index, selectedPokemon);
            if (finalStat < minPossible) minPossible = finalStat;
            if (finalStat > maxPossible) maxPossible = finalStat;
            if (finalStat === actualStats[index]) matches.push(iv);
        }
        ranges[key] = { min: minPossible, max: maxPossible };
        ivMatches[key] = matches;
        if (matches.length === 0) {
            hasImpossible = true;
        } else {
            ivs[key] = matches[Math.floor((matches.length - 1) / 2)];
            ivRanges[key] = { min: matches[0], max: matches[matches.length - 1] };
        }

        const rangeText = matches.length ? `${matches[0]}${matches.length > 1 ? '-' + matches[matches.length - 1] : ''}` : 'none';
        addToLog(`${key.toUpperCase()}: IV=${rangeText} (base=${baseStats[index]}, possible=${minPossible}-${maxPossible})`, 'formula');
    });

    if (hasImpossible) {
        const impossibleStats = [];
        STAT_KEYS.forEach((key, index) => {
            if (!(key in ivs)) {
                impossibleStats.push(`${STAT_NAMES[index]}: ${actualStats[index]} outside ${ranges[key].min}-${ranges[key].max} - IV cannot be determined`);
            }
        });
        setStatus(`Error: ${impossibleStats.join('. ')}`, true);
        addToLog(`<span class="error">⚠ Impossible: ${escapeHtml(impossibleStats.join('. '))}</span>`, 'result');
        return null;
    }

    addToLog(`<span class="result">IVs: HP=${escapeHtml(ivs.hp)} Atk=${escapeHtml(ivs.atk)} Def=${escapeHtml(ivs.def)} SpA=${escapeHtml(ivs.spAtk)} SpD=${escapeHtml(ivs.spDef)} Spd=${escapeHtml(ivs.spd)}</span>`, 'result');

    const ambiguousKeys = STAT_KEYS.filter(key => ivMatches[key].length > 1);
    if (ambiguousKeys.length) {
        const descriptions = ambiguousKeys.map(key => `${key.toUpperCase()}=${ivRanges[key].min}-${ivRanges[key].max}`);
        addToLog(`<span class="warning">⚠ Ambiguous IVs: ${escapeHtml(descriptions.join(', '))}</span>`, 'result');
    }

    return { ivs, ivRanges };
}

function populateIVs(ivs, ivRanges = {}) {
    STAT_KEYS.forEach(key => {
        const el = document.getElementById(`iv${key}`);
        el.value = ivs[key];
        const range = ivRanges[key];
        if (range && range.min !== range.max) {
            el.classList.add('ambiguous-value');
            el.title = `Possible IV range: ${range.min}-${range.max}`;
        } else {
            el.classList.remove('ambiguous-value');
            el.title = range ? `IV: ${range.min}` : '';
        }
    });
}

function onCalculateStats() {
    clearLog();
    const stats = calculateStats();
    if (stats) {
        populateStats(stats);
        drawStatPentagon(stats);
        STAT_KEYS.forEach(key => document.getElementById(`iv${key}`).classList.remove('default-value'));
        addToLog(`<span class="result">★ Stats populated in boxes above</span>`, 'result');
        setStatus('Stats calculated and populated');
    }
}

function onCalculateIVs() {
    clearLog();
    const result = calculateIVs();
    if (result) {
        populateIVs(result.ivs, result.ivRanges);
        STAT_KEYS.forEach(key => document.getElementById(`iv${key}`).classList.remove('default-value'));
        addToLog(`<span class="result">★ IVs populated in boxes above</span>`, 'result');
        setStatus('IVs calculated and populated');
    }
}

function drawStatPentagon(stats) {
    const canvas = document.getElementById('statPentagon');
    if (!canvas) return;
    
    // Six-axis radar chart directly visualizes IV values (0-31)
    const ivs = STAT_KEYS.map(key => {
        const val = parseInt(document.getElementById(`iv${key}`).value);
        return (isNaN(val) || val < 0) ? 0 : Math.min(31, val);
    });

    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = 65;
    const statNames = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spd'];
    canvas.setAttribute('aria-label', `IV radar chart: ${statNames.map((name, i) => `${name} ${ivs[i]}`).join(', ')}`);

    ctx.clearRect(0, 0, w, h);

    // Draw background outer ring and inner grid rings for IV levels
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const angle = (Math.PI * 2 * i / 6) - Math.PI / 2;
        const x = cx + Math.cos(angle) * maxR;
        const y = cy + Math.sin(angle) * maxR;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#333';
    ctx.fill();
    ctx.strokeStyle = '#555';
    ctx.lineWidth = 1;
    ctx.stroke();
    
    // Draw inner rings for IV levels (every ~6 IVs)
    for (let r = maxR * 0.2; r < maxR; r += maxR * 0.2) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const angle = (Math.PI * 2 * i / 6) - Math.PI / 2;
            const x = cx + Math.cos(angle) * r;
            const y = cy + Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = '#444';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
    
    // Draw IV values as points and connect them
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const angle = (Math.PI * 2 * i / 6) - Math.PI / 2;
        const iv = ivs[i];
        // Map IV 0-31 to radius 0-maxR
        const r = maxR * (iv / 31);
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(78, 205, 196, 0.4)';
    ctx.fill();
    ctx.strokeStyle = '#4ecdc4';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // Draw IV value labels
    ctx.font = '9px Consolas, monospace';
    ctx.fillStyle = '#4ecdc4';
    ctx.textAlign = 'center';
    for (let i = 0; i < 6; i++) {
        const angle = (Math.PI * 2 * i / 6) - Math.PI / 2;
        const labelR = maxR + 12;
        const x = cx + Math.cos(angle) * labelR;
        const y = cy + Math.sin(angle) * labelR;
        ctx.fillText(statNames[i], x, y + 3);
    }
}

function onClear() {
    selectedPokemon = null;
    clearHighlights();
    document.getElementById('pokemonTitle').textContent = 'Select Pokémon';
    document.getElementById('search').value = '';
    document.getElementById('nature').value = '';
    document.getElementById('level').value = 50;
    document.getElementById('soulDew').value = 0;
    document.getElementById('pokemonList').innerHTML = '';
    document.getElementById('baseStatsDisplay').innerHTML = '';
    document.getElementById('pokemonSprite').innerHTML = '';
    STAT_KEYS.forEach(key => {
        document.getElementById(key).value = 0;
        const ivEl = document.getElementById(`iv${key}`);
        ivEl.value = 15;
        ivEl.readOnly = false;
        ivEl.classList.add('default-value');
        ivEl.classList.remove('ambiguous-value');
        ivEl.title = '';
    });
    VITAMIN_FIELDS.forEach(([id]) => {
        document.getElementById(id).value = 0;
    });
    document.getElementById('machoBrace').value = 0;
    HELD_ITEM_IDS.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.checked = false;
    });
    document.getElementById('maxIv').checked = false;
    document.getElementById('flipStat').checked = false;
    document.getElementById('shuckleJuice').checked = false;
    document.getElementById('oldGateau').checked = false;

    HELD_ITEM_IDS.forEach(id => {
        const el = document.getElementById(id);
        const label = el?.parentElement;
        if (label) {
            label.style.display = '';
            el.disabled = true;
        }
    });
    
    clearLog();
    populatePokemonList();
    drawStatPentagon(null);
    setStatus('Cleared');
}

function init() {
    initPokemonData();
    document.getElementById('search').addEventListener('input', (e) => populatePokemonList(e.target.value));
    document.getElementById('calculateBtn').addEventListener('click', onCalculateStats);
    document.getElementById('calculateIvBtn').addEventListener('click', onCalculateIVs);
    document.getElementById('clearBtn').addEventListener('click', onClear);
    
    // Max IVs toggle - lock IV inputs to 31
    document.getElementById('maxIv').addEventListener('change', (e) => {
        const isMax = e.target.checked;
        STAT_KEYS.forEach(key => {
            const el = document.getElementById(`iv${key}`);
            if (el) {
                if (isMax) {
                    el.value = 31;
                    el.readOnly = true;
                    el.classList.remove('default-value');
                    el.classList.remove('ambiguous-value');
                    el.title = 'IV: 31';
                } else {
                    el.readOnly = false;
                    el.title = '';
                }
            }
        });
        if (selectedPokemon) drawStatPentagon(null);
    });
    
    // Live update when Flip Stat, Shuckle Juice, Old Gateau change
    ['flipStat', 'shuckleJuice', 'oldGateau'].forEach(id => {
        document.getElementById(id).addEventListener('change', () => {
            if (selectedPokemon) {
                updateBaseStatsDisplay();
                drawStatPentagon(null);
            }
        });
    });
    
    // Live update when held items change (radar shows IVs)
    [...HELD_ITEM_IDS, 'machoBrace', 'soulDew'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('change', () => {
                if (selectedPokemon) drawStatPentagon(null);
            });
        }
    });

    // Redraw radar when IVs or level change
    ['level', 'nature'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', () => { if (selectedPokemon) drawStatPentagon(null); });
    });
    STAT_KEYS.forEach(key => {
        const el = document.getElementById(`iv${key}`);
        if (el) el.addEventListener('input', () => {
            el.classList.remove('default-value');
            el.classList.remove('ambiguous-value');
            el.title = '';
            if (selectedPokemon) drawStatPentagon(null);
        });
    });

    populatePokemonList();

    HELD_ITEM_IDS.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.disabled = true;
    });
    
    drawStatPentagon(null);
    setStatus('Ready - Select a Pokémon and enter your stats to calculate IVs');
}

document.addEventListener('DOMContentLoaded', init);