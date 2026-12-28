# Foothold

A Safari extension that makes long pages easier to read.

- **Bold beginnings**: the first syllable of each word is bold. One-syllable words are bold to the halfway point, since most everyday words have one syllable and bolding them whole would make nearly everything bold.
- **Line focus**: everything except the lines under your pointer recedes.

Everything runs on your Mac. Foothold makes no network requests and collects nothing.

## Install

You need macOS 14 or later, Safari 17.4 or later, and Xcode (built and tested with Xcode 27).

1. Download and build it. The Foothold app opens when the build finishes.

   ```sh
   git clone https://github.com/kitkatdafu/foothold.git
   cd foothold
   ./build.sh
   ```

2. In Safari, open Settings > Advanced and tick "Show features for web developers".
3. In Settings > Developer, tick "Allow unsigned extensions".
4. In Settings > Extensions, tick Foothold.

Safari forgets step 3 whenever it quits. To avoid that, open `Foothold/Foothold.xcodeproj`
in Xcode, choose your Apple ID team for both targets, and run it from there.

## Shortcuts

- Option-Shift-R: turn Foothold on or off for this page
- Option-Shift-L: turn line focus on or off

## Code

- `extension/engine.js`: finds the first syllable of each word
- `extension/patterns.js`: English hyphenation patterns from TeX, which the engine relies on
- `extension/content.js`: applies that to the page, and undoes it
- `extension/popup.*`: the toolbar popup
- `extension/background.js`: shortcuts, and remembering your choice per tab
- `Foothold/`: the Mac app that carries the extension
- `tools/icons.swift`: draws every icon size
- `tests/`: run with `node --test tests/*.mjs`

## License

MIT. See `LICENSE`. The hyphenation patterns in `extension/patterns.js` are
copyright Gerard D.C. Kuiken and carry their own notice at the top of that file.
