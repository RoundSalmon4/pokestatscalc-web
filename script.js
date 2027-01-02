/**
 * PokéRogue Stats Calculator
 * 
 * Stat calculation formulas verified against PokéRogue source:
 * - src/field/pokemon.ts (calculateStats method)
 * - src/data/nature.ts (getNatureStatMultiplier)
 * - src/modifier/modifier.ts (all stat modifiers)
 */

const STATE_STORAGE_KEY = 'pokestatscalc.state.v1';
const SUPPORTED_LANGUAGES = ['en', 'fr', 'de', 'es'];
const DEFAULT_LEVEL = 50;
const DEFAULT_IV = 15;
const MAX_RESULT_ITEMS = 100;

let selectedPokemon = null;
let selectedLanguage = 'en';
let stateSyncTimer = null;

function t(key, vars = {}) {
    const dictionaries = typeof UI_TRANSLATIONS !== 'undefined' ? UI_TRANSLATIONS : {};
    const languageDict = dictionaries[selectedLanguage] || dictionaries.en || {};
    let text = Object.prototype.hasOwnProperty.call(languageDict, key)
        ? languageDict[key]
        : (dictionaries.en && Object.prototype.hasOwnProperty.call(dictionaries.en, key) ? dictionaries.en[key] : key);
    for (const [name, value] of Object.entries(vars)) {
        text = text.split(`{${name}}`).join(String(value));
    }
    return text;
}

function initPokemonData() {
    if (typeof POKEMON_DATA !== 'undefined') {
        console.log('Loaded ' + Object.keys(POKEMON_DATA).length + ' Pokemon');
    } else {
        console.error('POKEMON_DATA not found!');
    }
}

const STAT_KEYS = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'spd'];
const STAT_NAMES = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
const STAT_TRANSLATION_KEYS = {
    hp: 'stat.hp',
    atk: 'stat.atk',
    def: 'stat.def',
    spAtk: 'stat.spAtk',
    spDef: 'stat.spDef',
    spd: 'stat.spd'
};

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

const HELD_ITEM_STACK_LIMITS = {
    machoBrace: { min: 0, max: MAX_MACHO_BRACE_STACKS },
    soulDew: { min: 0, max: MAX_SOUL_DEW_STACKS }
};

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
    ['vitHP', 'vitamin.hpUp'],
    ['vitAtk', 'vitamin.protein'],
    ['vitDef', 'vitamin.iron'],
    ['vitSpAtk', 'vitamin.calcium'],
    ['vitSpDef', 'vitamin.zinc'],
    ['vitSpd', 'vitamin.carbos']
];

function statLabel(statKey) {
    return t(STAT_TRANSLATION_KEYS[statKey] || statKey);
}

function isMaxForm(pokemonName) {
    return /^(Gigantamax|Eternamax) /.test(pokemonName);
}

function canUseEviolite(pokemonName) {
    const pokemon = POKEMON_DATA[pokemonName];
    if (!pokemon || isMaxForm(pokemonName)) return false;
    return pokemon.canEvolve === true;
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
    if (!statusBar) return;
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
    
    // Typing effect, write to textContent to avoid HTML injection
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
    if (log) log.innerHTML = `<div class="terminal-line">${escapeHtml(t('log.initial'))}</div>`;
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

function parseClampedInteger(rawValue, min, max, fallback = 0) {
    const trimmed = String(rawValue ?? '').trim();
    if (trimmed === '') return fallback;
    const value = Number(trimmed);
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.trunc(value)));
}

function clampInputValue(input, min, max) {
    if (!input) return;
    const raw = String(input.value).trim();
    if (raw === '') return;
    const value = Number(raw);
    if (!Number.isFinite(value)) return;
    if (value > max) input.value = String(max);
    else if (value < min) input.value = String(min);
}

function parseBoundedList(values, min, max, length) {
    let parts;
    if (Array.isArray(values)) parts = values.map(value => String(value));
    else if (typeof values === 'string') parts = values.split(',');
    else return null;
    if (parts.length !== length) return null;
    const result = [];
    for (const part of parts) {
        const value = parseBoundedInteger(part, min, max, false);
        if (value === null) return null;
        result.push(value);
    }
    return result;
}

function readBoundedInput(id, label, min, max) {
    const el = document.getElementById(id);
    const value = parseBoundedInteger(el?.value, min, max);
    if (value === null) {
        setStatus(t('status.invalidInput', { label, min, max }), true);
        highlightField(id);
    }
    return value;
}

function readHeldItemStacks() {
    for (const [id, limits] of Object.entries(HELD_ITEM_STACK_LIMITS)) {
        clampInputValue(document.getElementById(id), limits.min, limits.max);
    }
    const machoBrace = readBoundedInput('machoBrace', t('input.machoBraceStacks'), 0, MAX_MACHO_BRACE_STACKS);
    if (machoBrace === null) return null;
    const soulDew = readBoundedInput('soulDew', t('input.soulDewStacks'), 0, MAX_SOUL_DEW_STACKS);
    if (soulDew === null) return null;
    return { machoBrace, soulDew };
}

function readVitaminStacks() {
    const values = [];
    for (const [id, labelKey] of VITAMIN_FIELDS) {
        const label = t('input.vitaminStacks', { label: t(labelKey) });
        const value = readBoundedInput(id, label, 0, MAX_VITAMIN_STACKS);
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
    return getPokemonList().filter(name => name.toLowerCase().includes(filterLower)).slice(0, MAX_RESULT_ITEMS);
}

function populatePokemonList(filter = '') {
    const listContainer = document.getElementById('pokemonList');
    listContainer.innerHTML = '';
    const pokemonNames = getFilteredPokemonList(filter);
    let activeIndex = pokemonNames.indexOf(selectedPokemon);
    if (activeIndex < 0) activeIndex = 0;
    pokemonNames.forEach((name, index) => {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'pokemon-option';
        option.setAttribute('role', 'option');
        option.dataset.name = name;
        option.textContent = name;
        option.tabIndex = index === activeIndex ? 0 : -1;
        const isSelected = selectedPokemon === name;
        option.setAttribute('aria-selected', String(isSelected));
        if (isSelected) option.classList.add('selected');
        option.addEventListener('click', () => selectPokemon(name));
        listContainer.appendChild(option);
    });
}

function handleListKeydown(e) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape'].includes(e.key)) return;
    const list = e.currentTarget;
    const items = Array.from(list.querySelectorAll('.pokemon-option'));
    if (!items.length) return;
    let index = items.indexOf(document.activeElement);
    if (e.key === 'Escape') {
        e.preventDefault();
        const search = document.getElementById('search');
        if (search) search.focus();
        return;
    }
    if (e.key === 'ArrowDown') {
        e.preventDefault();
        index = index < 0 ? 0 : Math.min(index + 1, items.length - 1);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        index = index < 0 ? 0 : Math.max(index - 1, 0);
    } else if (e.key === 'Home') {
        e.preventDefault();
        index = 0;
    } else if (e.key === 'End') {
        e.preventDefault();
        index = items.length - 1;
    }
    items.forEach((item, i) => {
        item.tabIndex = i === index ? 0 : -1;
    });
    items[index].focus();
}

function handleSearchKeydown(e) {
    if (e.key === 'ArrowDown') {
        const first = document.querySelector('#pokemonList .pokemon-option');
        if (first) {
            e.preventDefault();
            first.focus();
        }
    } else if (e.key === 'Escape' && e.currentTarget.value) {
        e.preventDefault();
        e.currentTarget.value = '';
        populatePokemonList('');
    }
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

function selectPokemon(name, options = {}) {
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

    if (!options.silent) {
        clearLog();
        addToLog(t('log.selected', { name }), '');
        setStatus(t('status.selected', { name, id: pokemon.id }));
    }
    // Draw radar after DOM update
    setTimeout(() => drawStatPentagon(null), 0);
    if (!options.skipStateSync) syncStateNow();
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
    
    const statLabels = STAT_KEYS.map(statLabel);
    const statValues = baseStats;
    let statsHtml = '<div class="stat-line-container">';
    statLabels.forEach((label, i) => {
        statsHtml += `<div class="stat-line"><span class="stat-label">${escapeHtml(label)}:</span><span class="stat-value">${escapeHtml(statValues[i])}</span></div>`;
    });
    statsHtml += `<div class="total-bst">${escapeHtml(t('base.bst'))}: ${escapeHtml(baseStats.reduce((a, b) => a + b, 0))}</div>`;
    statsHtml += `<div class="type-line">${escapeHtml(t('base.type'))}: ${escapeHtml(pokemon.type1)}${pokemon.type2 ? '/' + escapeHtml(pokemon.type2) : ''}</div>`;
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
        setStatus(t('status.errorSelectPokemon'), true);
        highlightField('search');
        return null;
    }
    
    const level = parseInt(document.getElementById('level').value);
    if (!level || level < 1 || level > 99999) {
        setStatus(t('status.invalidLevel'), true);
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
            setStatus(t('status.invalidIv', { stat: statLabel(key) }), true);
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
            setStatus(t('status.vitaminExceedsIv', {
                vitamin: t(VITAMIN_FIELDS[i][1]),
                stat: statLabel(STAT_KEYS[i]),
                iv: ivs[i]
            }), true);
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
    
    addToLog(`<span class="label">${escapeHtml(t('log.level'))}</span> ${escapeHtml(level)} | <span class="label">${escapeHtml(t('log.nature'))}</span> ${escapeHtml(natureName || t('common.neutral'))}`, '');
    
    if (flipStat) baseStats = applyFlipStat(baseStats);
    if (shuckleJuice) baseStats = applyShuckleJuice(baseStats);
    if (oldGateau) baseStats = applyOldGateau(baseStats, rawBase);
    baseStats = applyVitaminsToBaseStats(baseStats, vitamins);
    
    addToLog(`<span class="label">${escapeHtml(t('log.baseVit'))}</span> ${escapeHtml(baseStats.join(' '))}`, '');
    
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
        
        addToLog(`  ${statLabel(key)}: ${stats[key]}`, 'formula');
    });
    
    const finalStats = applyFinalStatMultipliers(stats, selectedPokemon);
    
    const finalText = STAT_KEYS.map(key => `${statLabel(key)}=${finalStats[key]}`).join(' ');
    addToLog(`<span class="result">${escapeHtml(t('log.final'))} ${escapeHtml(finalText)}</span>`, 'result');
    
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
        setStatus(t('status.errorSelectPokemon'), true);
        highlightField('search');
        return null;
    }
    
    const level = parseInt(document.getElementById('level').value);
    if (!level || level < 1 || level > 99999) {
        setStatus(t('status.invalidLevel'), true);
        highlightField('level');
        return null;
    }
    
    const actualStats = STAT_KEYS.map((key, i) => {
        const val = parseInt(document.getElementById(key).value);
        if (isNaN(val) || val < 1) {
            setStatus(t('status.invalidStat', { stat: statLabel(key) }), true);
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

        const rangeText = matches.length
            ? `${matches[0]}${matches.length > 1 ? '-' + matches[matches.length - 1] : ''}`
            : t('log.none');
        addToLog('  ' + t('log.ivLine', {
            stat: statLabel(key),
            range: rangeText,
            base: baseStats[index],
            min: minPossible,
            max: maxPossible
        }), 'formula');
    });

    if (hasImpossible) {
        const impossibleStats = [];
        STAT_KEYS.forEach((key, index) => {
            if (!(key in ivs)) {
                impossibleStats.push(t('status.impossibleDetail', {
                    stat: statLabel(key),
                    value: actualStats[index],
                    min: ranges[key].min,
                    max: ranges[key].max
                }));
            }
        });
        setStatus(t('status.impossible', { details: impossibleStats.join('. ') }), true);
        addToLog(`<span class="error">${escapeHtml(t('log.impossible', { details: impossibleStats.join('. ') }))}</span>`, 'result');
        return null;
    }

    const ivsText = STAT_KEYS.map(key => `${statLabel(key)}=${ivs[key]}`).join(' ');
    addToLog(`<span class="result">${escapeHtml(t('log.ivsLabel'))} ${escapeHtml(ivsText)}</span>`, 'result');

    const ambiguousKeys = STAT_KEYS.filter(key => ivMatches[key].length > 1);
    if (ambiguousKeys.length) {
        const descriptions = ambiguousKeys.map(key => `${statLabel(key)}=${ivRanges[key].min}-${ivRanges[key].max}`);
        addToLog(`<span class="warning">${escapeHtml(t('log.ambiguous', { details: descriptions.join(', ') }))}</span>`, 'result');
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
            el.title = t('aria.ivPossibleRange', { min: range.min, max: range.max });
        } else {
            el.classList.remove('ambiguous-value');
            el.title = range ? t('aria.ivTitle', { value: range.min }) : '';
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
        addToLog(`<span class="result">${escapeHtml(t('log.statsPopulated'))}</span>`, 'result');
        setStatus(t('status.statsCalculated'));
        syncStateNow();
    }
}

function onCalculateIVs() {
    clearLog();
    const result = calculateIVs();
    if (result) {
        populateIVs(result.ivs, result.ivRanges);
        STAT_KEYS.forEach(key => document.getElementById(`iv${key}`).classList.remove('default-value'));
        addToLog(`<span class="result">${escapeHtml(t('log.ivsPopulated'))}</span>`, 'result');
        setStatus(t('status.ivsCalculated'));
        syncStateNow();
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
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = 65;
    const statNames = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spd'];
    canvas.setAttribute('aria-label', t('aria.ivRadar', {
        values: statNames.map((name, i) => `${name} ${ivs[i]}`).join(', ')
    }));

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

function getDefaultState() {
    return {
        version: 1,
        language: selectedLanguage,
        pokemon: null,
        level: String(DEFAULT_LEVEL),
        nature: '',
        maxIv: false,
        flipStat: false,
        shuckleJuice: false,
        oldGateau: false,
        ivs: STAT_KEYS.map(() => String(DEFAULT_IV)),
        stats: STAT_KEYS.map(() => '0'),
        vitamins: VITAMIN_FIELDS.map(() => '0'),
        machoBrace: '0',
        soulDew: '0',
        items: Object.fromEntries(HELD_ITEM_IDS.map(id => [id, false]))
    };
}

function collectState() {
    const getValue = (id, fallback = '') => {
        const el = document.getElementById(id);
        return el ? el.value : fallback;
    };
    const items = {};
    HELD_ITEM_IDS.forEach(id => {
        items[id] = document.getElementById(id)?.checked ?? false;
    });
    return {
        version: 1,
        language: selectedLanguage,
        pokemon: selectedPokemon,
        level: getValue('level', String(DEFAULT_LEVEL)),
        nature: getValue('nature', ''),
        maxIv: document.getElementById('maxIv')?.checked ?? false,
        flipStat: document.getElementById('flipStat')?.checked ?? false,
        shuckleJuice: document.getElementById('shuckleJuice')?.checked ?? false,
        oldGateau: document.getElementById('oldGateau')?.checked ?? false,
        ivs: STAT_KEYS.map(key => getValue(`iv${key}`, String(DEFAULT_IV))),
        stats: STAT_KEYS.map(key => getValue(key, '0')),
        vitamins: VITAMIN_FIELDS.map(([id]) => getValue(id, '0')),
        machoBrace: getValue('machoBrace', '0'),
        soulDew: getValue('soulDew', '0'),
        items
    };
}

function buildUrlParams(state) {
    const params = new URLSearchParams();
    if (state.pokemon && POKEMON_DATA[state.pokemon]) {
        params.set('pokemon', state.pokemon);
    }
    const level = parseBoundedInteger(state.level, 1, 99999, false);
    if (level !== null && level !== DEFAULT_LEVEL) params.set('level', String(level));
    if (state.nature && NATURE_MODIFIERS[state.nature]) params.set('nature', state.nature);
    if (state.maxIv) params.set('maxIv', '1');
    if (state.flipStat) params.set('flipStat', '1');
    if (state.shuckleJuice) params.set('shuckleJuice', '1');
    if (state.oldGateau) params.set('oldGateau', '1');
    if (!state.maxIv) {
        const ivs = parseBoundedList(state.ivs, 0, 31, STAT_KEYS.length);
        if (ivs && ivs.some(value => value !== DEFAULT_IV)) params.set('ivs', ivs.join(','));
    }
    const stats = parseBoundedList(state.stats, 0, 9999999, STAT_KEYS.length);
    if (stats && stats.some(value => value !== 0)) params.set('stats', stats.join(','));
    const vitamins = parseBoundedList(state.vitamins, 0, MAX_VITAMIN_STACKS, VITAMIN_FIELDS.length);
    if (vitamins && vitamins.some(value => value !== 0)) params.set('vitamins', vitamins.join(','));
    const machoBrace = parseBoundedInteger(state.machoBrace, 0, MAX_MACHO_BRACE_STACKS, true);
    if (machoBrace) params.set('machoBrace', String(machoBrace));
    const soulDew = parseBoundedInteger(state.soulDew, 0, MAX_SOUL_DEW_STACKS, true);
    if (soulDew) params.set('soulDew', String(soulDew));
    const activeItems = HELD_ITEM_IDS.filter(id => state.items && state.items[id]);
    if (activeItems.length) params.set('items', activeItems.join(','));
    return params;
}

function readUrlState() {
    let params;
    try {
        params = new URLSearchParams(window.location.search);
    } catch (error) {
        return null;
    }
    const keys = [
        'pokemon', 'level', 'nature', 'maxIv', 'flipStat', 'shuckleJuice', 'oldGateau',
        'ivs', 'stats', 'vitamins', 'machoBrace', 'soulDew', 'items'
    ];
    if (!keys.some(key => params.has(key))) return null;
    const state = {};
    if (params.has('pokemon')) state.pokemon = params.get('pokemon');
    if (params.has('level')) state.level = params.get('level');
    if (params.has('nature')) state.nature = params.get('nature');
    for (const key of ['maxIv', 'flipStat', 'shuckleJuice', 'oldGateau']) {
        if (params.has(key)) state[key] = params.get(key) === '1';
    }
    for (const [key, length] of [['ivs', STAT_KEYS.length], ['stats', STAT_KEYS.length], ['vitamins', VITAMIN_FIELDS.length]]) {
        if (!params.has(key)) continue;
        const parts = params.get(key).split(',');
        if (parts.length === length) state[key] = parts;
    }
    if (params.has('machoBrace')) state.machoBrace = params.get('machoBrace');
    if (params.has('soulDew')) state.soulDew = params.get('soulDew');
    if (params.has('items')) {
        const ids = params.get('items').split(',').map(id => id.trim());
        const items = {};
        HELD_ITEM_IDS.forEach(id => { items[id] = ids.includes(id); });
        state.items = items;
    }
    return state;
}

function readSavedState() {
    try {
        const raw = localStorage.getItem(STATE_STORAGE_KEY);
        if (!raw) return null;
        const saved = JSON.parse(raw);
        if (!saved || typeof saved !== 'object') return null;
        return saved;
    } catch (error) {
        return null;
    }
}

function saveState() {
    try {
        localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(collectState()));
    } catch (error) {
        // Ignore storage failures such as private mode or file:// restrictions.
    }
}

function updateUrlFromState() {
    try {
        if (!window.history || !window.history.replaceState) return;
        const params = buildUrlParams(collectState());
        const query = params.toString();
        const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
        window.history.replaceState(null, '', url);
    } catch (error) {
        // Ignore history failures in restricted contexts such as file://.
    }
}

function syncStateNow(options = {}) {
    if (stateSyncTimer) {
        clearTimeout(stateSyncTimer);
        stateSyncTimer = null;
    }
    saveState();
    if (options.updateUrl !== false) updateUrlFromState();
}

function scheduleStateSync() {
    if (stateSyncTimer) clearTimeout(stateSyncTimer);
    stateSyncTimer = setTimeout(() => {
        stateSyncTimer = null;
        syncStateNow();
    }, 120);
}

function handleStateEvent(event) {
    if (!event.target || event.target.id === 'search') return;
    if (event.type === 'input') scheduleStateSync();
    else syncStateNow();
}

async function copyShareLink() {
    syncStateNow();
    try {
        await navigator.clipboard.writeText(window.location.href);
        setStatus(t('status.linkCopied'));
    } catch (error) {
        setStatus(t('status.linkCopyFallback'));
    }
}

function applyMaxIvState(isMax) {
    const checkbox = document.getElementById('maxIv');
    if (checkbox) checkbox.checked = !!isMax;
    STAT_KEYS.forEach(key => {
        const el = document.getElementById(`iv${key}`);
        if (!el) return;
        if (isMax) {
            el.value = 31;
            el.readOnly = true;
            el.classList.remove('default-value');
            el.classList.remove('ambiguous-value');
            el.title = t('aria.ivTitle', { value: 31 });
        } else {
            el.readOnly = false;
            el.title = '';
        }
    });
}

function applyState(state) {
    const defaults = getDefaultState();
    const merged = {
        ...defaults,
        ...state,
        items: { ...defaults.items, ...(state && state.items ? state.items : {}) }
    };

    const levelEl = document.getElementById('level');
    const level = parseBoundedInteger(merged.level, 1, 99999, false);
    if (levelEl) levelEl.value = level === null ? DEFAULT_LEVEL : level;

    const natureEl = document.getElementById('nature');
    if (natureEl) natureEl.value = NATURE_MODIFIERS[merged.nature] ? merged.nature : '';

    for (const id of ['flipStat', 'shuckleJuice', 'oldGateau']) {
        const el = document.getElementById(id);
        if (el) el.checked = !!merged[id];
    }

    const ivs = parseBoundedList(merged.ivs, 0, 31, STAT_KEYS.length) || defaults.ivs.map(Number);
    STAT_KEYS.forEach((key, index) => {
        const el = document.getElementById(`iv${key}`);
        if (!el) return;
        el.value = ivs[index];
        el.readOnly = false;
        el.classList.toggle('default-value', !merged.maxIv && ivs[index] === DEFAULT_IV);
        el.classList.remove('ambiguous-value');
        el.title = '';
    });

    const stats = parseBoundedList(merged.stats, 0, 9999999, STAT_KEYS.length) || defaults.stats.map(Number);
    STAT_KEYS.forEach((key, index) => {
        const el = document.getElementById(key);
        if (el) el.value = stats[index];
    });

    const vitamins = parseBoundedList(merged.vitamins, 0, MAX_VITAMIN_STACKS, VITAMIN_FIELDS.length)
        || defaults.vitamins.map(Number);
    VITAMIN_FIELDS.forEach(([id], index) => {
        const el = document.getElementById(id);
        if (el) el.value = vitamins[index];
    });

    const machoEl = document.getElementById('machoBrace');
    if (machoEl) {
        machoEl.value = parseClampedInteger(merged.machoBrace, 0, MAX_MACHO_BRACE_STACKS, 0);
    }
    const soulEl = document.getElementById('soulDew');
    if (soulEl) {
        soulEl.value = parseClampedInteger(merged.soulDew, 0, MAX_SOUL_DEW_STACKS, 0);
    }

    applyMaxIvState(!!merged.maxIv);

    HELD_ITEM_IDS.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.checked = false;
    });

    if (merged.pokemon && POKEMON_DATA[merged.pokemon]) {
        selectPokemon(merged.pokemon, { silent: true, skipStateSync: true });
    } else {
        selectedPokemon = null;
        const title = document.getElementById('pokemonTitle');
        if (title) title.textContent = t('panel.selectPokemon');
        const base = document.getElementById('baseStatsDisplay');
        if (base) {
            base.innerHTML = `<div style="color:#888;padding:10px;">${escapeHtml(t('panel.selectPokemon'))}</div>`;
        }
        const sprite = document.getElementById('pokemonSprite');
        if (sprite) sprite.innerHTML = '';
        const list = document.getElementById('pokemonList');
        if (list) list.innerHTML = '';
        HELD_ITEM_IDS.forEach(id => {
            const el = document.getElementById(id);
            const label = el?.parentElement;
            if (label) label.style.display = '';
            if (el) el.disabled = true;
        });
    }

    HELD_ITEM_IDS.forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.disabled) el.checked = !!merged.items[id];
    });

    if (selectedPokemon) drawStatPentagon(null);
}

function applyTranslations() {
    document.documentElement.lang = selectedLanguage;
    document.title = t('app.title');
    document.querySelectorAll('[data-i18n]').forEach(el => {
        el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        el.placeholder = t(el.dataset.i18nPlaceholder);
    });
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
        el.title = t(el.dataset.i18nTitle);
    });
    document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
        el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
    });
    const languageSelect = document.getElementById('languageSelect');
    if (languageSelect) languageSelect.value = selectedLanguage;
    const title = document.getElementById('pokemonTitle');
    if (title) title.textContent = selectedPokemon || t('panel.selectPokemon');
    if (selectedPokemon) {
        updateBaseStatsDisplay();
    } else {
        const base = document.getElementById('baseStatsDisplay');
        if (base) {
            base.innerHTML = `<div style="color:#888;padding:10px;">${escapeHtml(t('panel.selectPokemon'))}</div>`;
        }
    }
    clearLog();
    if (selectedPokemon && POKEMON_DATA[selectedPokemon]) {
        setStatus(t('status.selected', { name: selectedPokemon, id: POKEMON_DATA[selectedPokemon].id }));
    } else {
        setStatus(t('status.ready'));
    }
    drawStatPentagon(null);
}

function onClear() {
    selectedPokemon = null;
    clearHighlights();
    document.getElementById('pokemonTitle').textContent = t('panel.selectPokemon');
    document.getElementById('search').value = '';
    document.getElementById('nature').value = '';
    document.getElementById('level').value = DEFAULT_LEVEL;
    document.getElementById('soulDew').value = 0;
    document.getElementById('pokemonList').innerHTML = '';
    document.getElementById('baseStatsDisplay').innerHTML = '';
    document.getElementById('pokemonSprite').innerHTML = '';
    STAT_KEYS.forEach(key => {
        document.getElementById(key).value = 0;
        const ivEl = document.getElementById(`iv${key}`);
        ivEl.value = DEFAULT_IV;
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
    setStatus(t('status.cleared'));
    syncStateNow();
}

function init() {
    initPokemonData();

    const saved = readSavedState();
    if (saved && SUPPORTED_LANGUAGES.includes(saved.language)) {
        selectedLanguage = saved.language;
    }
    const urlState = readUrlState();
    if (urlState) {
        applyState(urlState);
    } else if (saved) {
        applyState(saved);
    }

    applyTranslations();

    document.getElementById('search').addEventListener('input', (e) => populatePokemonList(e.target.value));
    document.getElementById('search').addEventListener('keydown', handleSearchKeydown);
    document.getElementById('pokemonList').addEventListener('keydown', handleListKeydown);
    document.getElementById('calculateBtn').addEventListener('click', onCalculateStats);
    document.getElementById('calculateIvBtn').addEventListener('click', onCalculateIVs);
    document.getElementById('clearBtn').addEventListener('click', onClear);
    document.getElementById('copyLinkBtn').addEventListener('click', copyShareLink);

    const languageSelect = document.getElementById('languageSelect');
    if (languageSelect) {
        languageSelect.addEventListener('change', (e) => {
            selectedLanguage = SUPPORTED_LANGUAGES.includes(e.target.value) ? e.target.value : 'en';
            applyTranslations();
            syncStateNow();
        });
    }

    // Max IVs toggle, lock IV inputs to 31
    document.getElementById('maxIv').addEventListener('change', (e) => {
        applyMaxIvState(e.target.checked);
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
    HELD_ITEM_IDS.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('change', () => {
                if (selectedPokemon) drawStatPentagon(null);
            });
        }
    });
    Object.entries(HELD_ITEM_STACK_LIMITS).forEach(([id, limits]) => {
        const el = document.getElementById(id);
        if (!el) return;
        const clampAndRedraw = () => {
            clampInputValue(el, limits.min, limits.max);
            if (selectedPokemon) drawStatPentagon(null);
        };
        el.addEventListener('input', clampAndRedraw);
        el.addEventListener('change', clampAndRedraw);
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

    const container = document.querySelector('.container');
    if (container) {
        container.addEventListener('input', handleStateEvent);
        container.addEventListener('change', handleStateEvent);
    }

    populatePokemonList();

    if (!selectedPokemon) {
        HELD_ITEM_IDS.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.disabled = true;
        });
    }
    
    drawStatPentagon(null);
    if (!selectedPokemon) setStatus(t('status.ready'));
}

document.addEventListener('DOMContentLoaded', init);
