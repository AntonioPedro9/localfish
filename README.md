# Localfish ♟️🐟

[![Download Latest Release](https://img.shields.io/github/v/release/AntonioPedro9/localfish?label=Download&style=for-the-badge)](https://github.com/AntonioPedro9/localfish/releases/latest)

Desktop application built with Electron for importing, viewing, and reviewing chess games with local **Stockfish** engine analysis.

![Game Review Summary](./docs/screenshots/review-summary.png)

![Move-by-Move Analysis](./docs/screenshots/move-analysis.png)

## Download

Download the latest installer for your operating system from the **[GitHub Releases](https://github.com/AntonioPedro9/localfish/releases/latest)** page:

- **Windows (x64):** `.exe` installer or portable
- **macOS (Apple Silicon & Intel):** `.dmg` / `.zip`
- **Linux (x64):** `.AppImage`

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (version 24 or higher recommended)
- `npm` package manager (or `pnpm` / `yarn`)

### Step by Step

1. **Clone the repository:**

   ```bash
   git clone https://github.com/AntonioPedro9/localfish.git
   cd localfish
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Download the Stockfish binary:**

   ```bash
   npm run download:stockfish
   ```

4. **Start in development mode:**

   ```bash
   npm run dev

   # On Linux distros with AppArmor sandbox restrictions:
   npm run dev -- --noSandbox
   ```

## Core Libraries, Assets, and Licenses

This project integrates foundational libraries and assets from the open-source chess ecosystem:

| Library / Asset                                                                           | Role in the Project                                                                                                                   | Official License                                                                                                                             |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **[Stockfish](https://github.com/official-stockfish/Stockfish)**                          | Chess engine executed locally in a separate process for positional evaluation and calculation of the best tactical lines.             | [GPL-3.0 License](https://github.com/official-stockfish/Stockfish/blob/master/Copying.txt)                                                   |
| **[Chessground](https://github.com/lichess-org/chessground)**                             | Interactive chessboard library developed by Lichess, responsible for the visual interface, smooth animations, and piece movement.     | [GPL-3.0-or-later License](https://github.com/lichess-org/chessground/blob/master/LICENSE)                                                   |
| **[chess.js](https://github.com/jhlywa/chess.js)**                                        | JavaScript library for chess rule validation, legal move generation, check/checkmate/draw detection, and FEN/PGN format manipulation. | [BSD-2-Clause License](https://github.com/jhlywa/chess.js/blob/master/LICENSE)                                                               |
| **[cburnett chess pieces](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces)** | Standard vector chess piece set originally created by Colin M.L. Burnett, used on the board and piece icons.                          | [GPL-2.0-or-later](https://www.gnu.org/licenses/old-licenses/gpl-2.0.html) / [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |

## License

Copyright (C) 2026 Antônio Pedro.

This software is distributed under the **GPL-3.0-or-later** license. See the [LICENSE](./LICENSE) file for the full license text.
