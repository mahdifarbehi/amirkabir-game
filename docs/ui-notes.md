# UI notes (ui team)

Code: `www/src/ui/*.js`, `www/css/ui.css`, `www/src/audio.js`. Tests (lab box only): `tests/e2e/ui-flow.mjs` (six months by tap), `tests/e2e/battle-flow.mjs` (a real battle by tap, plus months ended by script with and without the map's animation; fails if letters and battle are ever on screen together or the orders do not fit at 800x360).

## Look: the minister's desk (DESIGN.md §6)
- Palette is defined at the top of `ui.css` (overrides `base.css`): bars deep lapis `#142a5c`/`#1f3a7a` with gold hairlines and ivory text; panels cream paper `#f5ecd6` with ink `#2b2118`, lapis titles and an illuminated band (`.illum`); confirm buttons are ink seals (`.seal`); «ماه بعد» is gold. Tones on paper: good `#2f7d4f`, warn `#a8670d`, bad `#9c3b30`; warnings are advice, never red screens.
- Icons are inline SVG line glyphs (`icons.js`), no image files. Font: Vazirmatn (already in `www/fonts`). No display face was added.
- Numbers: `util.n()` groups thousands and then writes Persian digits (the sim's `faNum` converts first, so its separator never appears; told the lead). U+200E/U+200F are stripped by `esc()`.

## Layout
- Top bar: exactly five values (date, treasury+net, grain+net, army, the Shah's trust as a bar). Each opens a breakdown popover.
- Objective chip lives top-left under the bar (the panel lives on the right); tap = why, what is left, one-tap suggestions, «نشانم بده».
- Right panel (bottom sheet in portrait): tabs دربار / شهرها / سپاه / اصلاحات / تنظیمات, or the selected town, army or road. Header is one 44 px line. Building rows are compact (tap a row for details); recruiting is three tiles.
- The panel, letters and battle sheet report the covered area through `app.view.setInsets()`.
- Small landscape (height ≤ 430): bars 44/46 px, nav icon beside label; panel header 40 px, sub-tabs 34 px flush under it, body text 13 px. No section title when the tab already names it. The court «اکنون» tab opens on the objective, its one-sentence reason and its ready actions (main step as seals, «در این میان» works as two small tiles).
- Close town view: one «بازگشت به نقشه» only (panel header when the panel is open, a small floating button when it is closed).
- End screens fit 800x360: title, rank, four facts («آبادانی» first), two buttons; the epilogue scrolls in its own box. The almanac from the menu is full height, at most 92% wide.

## Rules kept everywhere
- A disabled control uses `aria-disabled` + `data-why`; it stays tappable and answers with its reason (toast), and the reason is also written next to it.
- Cost and forecast are shown before any commit: costs on rows and tiles, the forecast sheet before a move, a seal confirm before a reform.
- One-tap remedies: any advice, report or objective suggestion with an `action` gets a seal that does it (`panel.runAction`).
- Android back (`backbutton`) and Escape close the top layer; with nothing open, a confirm offers the menu.

## Flow at month end
banner (≥1.4 s, input locked) → letters (minor lines grouped small; only-minor months just toast) → battles one by one («نقشهٔ نبرد») → decision → end screen. Never two of these on screen at once: a battle never opens over the letters, months ended faster than they can be shown keep only their record (court «گزارش‌ها»), and a refused `endTurn` (battle pending) shows no month. A battle can be put aside (chip); «ماه بعد» stays disabled with the reason until it is fought.
- Letters: title line (advisor glyph and name), one sentence, «بیشتر بخوان» in place, the remedy seal. After a remedy: an «انجام شد» stamp, or the reason under it. The stack is at most 46% of the width in landscape; play-time sheets (decision, forecast) at most 50%.

## Battle sheet
Right side, 46% of the width (bottom sheet in portrait). At 800x360 everything that decides a round fits without scrolling: two one-line forces (name, men by arm, morale bar), one status line (the scout; for 4.5 s after a round, that round), «عقب‌نشینی», the four orders as a 2x2 grid (label, outlook word, what the order beats, read from the sim's own `desc` so it cannot go stale), «به سردار بسپار» in the header. The sim's full order text: long-press an order, or «؟». Intro, full scout line and the round log are below.

## Voice
Text addressed to the Amir is polite plural («بزنید»، «برگزینید»). Buttons that are the Amir's own words keep the short command or first person («بساز»، «فرمان بده»، «خواندم»، «این را برمی‌گزینم»).

## Coach
Five steps (Tehran, bazaar, recruit, next month, move an army) plus an inline hint inside the first letters. Bubble 240 px, ≤ 2 lines of 12.5 px, with an arrow: for a bottom-bar control it hugs the bar right above it (a corner), for a panel control it sits beside the panel at the control's height; never over the bars, «ماه بعد» or its target; × skips a step; the whole coach is switched off in تنظیمات. Progress in `localStorage['amirkabir.coach.v1']`.

## Sound
All WebAudio, synthesized in a Shur-like mode on D; unlocked on the first touch; respects the sound and music settings. Battle: drum on opening, a clash per round, a rising phrase for victory, a quiet falling one for a setback.

## Licences
Vazirmatn: Saber Rastikerdar, SIL OFL 1.1 (`www/fonts/OFL.txt`). Icons and sounds: made for this game.
