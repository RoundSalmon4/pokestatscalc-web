# PokéRogue Stats Calculator

A web-based calculator for calculating Pokémon stats and Individual Values (IVs) in PokéRogue endless mode.

## Features

- **Stat Calculation**: Calculate final stats from IVs, level, nature, vitamins, and held items
- **IV Calculation**: Reverse-engineer IVs from actual stats and show the possible IV range whenever rounding makes multiple IVs produce the same stat
- **Endless Mode Support**: Supports levels from 1 to 99,999
- **Stat Modifiers**:
  - Flip Stat Challenge (swaps HP with Speed, Attack with Sp. Def, and Defense with Sp. Atk)
  - Shuckle Juice (+5 HP, +10 to other base stats)
  - Old Gateau (+20 to the lower stat of each pair: HP/Spd, Atk/SpA, Def/SpD)
  - Vitamins (+10% per vitamin, max 31, applied to base stats)
  - Held items applied to the final stat (Eviolite, Light Ball, Thick Club, etc.)
  - Macho Brace and Soul Dew support
- **IV Radar**: Visual representation of IV distribution
- **Impossible Stat Detection**: Validates that entered stats are within possible ranges
- **Shareable Builds**: State is saved locally and encoded in the URL, with a Copy Link button
- **Keyboard Search Navigation**: Arrow keys, Home/End, and Escape work in the Pokémon result list
- **Localization**: Interface available in English, French, German, and Spanish. Pokémon and item names remain English.
- **Cross-links**: Open the selected Pokémon directly in the [Fusion Calculator](https://www.roundsalmon4.com/fusioncalc-web/)

## Getting Started

### Running Locally

Open `index.html` directly in a browser.

### Deploying

Changes pushed to `main` are served on GitHub Pages (the site builds from the `main` branch root). Data auto-updates are also committed to `main` by the `update-data.yml` workflow.

### Tests

Install dependencies and run the formula, data integrity, and DOM tests with:

```sh
npm ci
npm test
```

The same suite runs in CI on pull requests and pushes to `main`, and before the data update workflow commits refreshed data.

## Tech Stack

- Vanilla JavaScript
- CSS
- HTML

## Data Sources

Pokémon stat, type, ability, evolution-line, and sprite data is generated once by the [Fusion Calculator](https://github.com/RoundSalmon4/fusioncalc-web) update workflow from [PokeRogue-Dex](https://github.com/Sandstormer/PokeRogue-Dex), then mirrored into this repository by GitHub Actions. The exact PokeRogue-Dex commit used is recorded in `data_version.txt`, and generated data files carry provenance headers.

Evolution eligibility metadata (`canEvolve`) is generated from [pagefaultgames/pokerogue](https://github.com/pagefaultgames/pokerogue) (`beta`) during the fusion calculator data sync.

## Attributions

Pokémon and Pokémon character names are trademarks of Nintendo, Creatures Inc., and GAME FREAK inc. Pokémon sprites and artwork remain the property of their original creators. This is an unofficial fan project and is not affiliated with, endorsed by, or connected to Nintendo, Creatures Inc., or GAME FREAK inc.

Pokémon game data and sprite images are generated from [Sandstormer/PokeRogue-Dex](https://github.com/Sandstormer/PokeRogue-Dex) (AGPL-3.0) by the [Fusion Calculator](https://github.com/RoundSalmon4/fusioncalc-web) workflow and mirrored here. PokeRogue-Dex derives them from [pagefaultgames/pokerogue](https://github.com/pagefaultgames/pokerogue). PokéRogue source code is licensed under AGPL-3.0-only; its documentation and assets are licensed under CC-BY-NC-SA-4.0 unless otherwise noted upstream. Asset rights remain with their original creators. Upstream sprite and artwork credits are maintained in the [PokéRogue CREDITS.md](https://github.com/pagefaultgames/pokerogue/blob/beta/CREDITS.md).

This project's own code is released under the MIT License. The bundled third-party data and sprites remain under their upstream licenses. See [NOTICE](NOTICE) for the full attribution summary and the [LICENSES](LICENSES) directory for the upstream license texts.

## License

MIT
