# Vegas Whale: how Mike likes the work done

- **Checks (Mike, 2026-12-05: "yes, run only related checks for small changes"):** for a small change (wording,
  a font, a label, one screen's layout) run only the tests in `tools/` that touch that part of the game. Run the
  full set (every `tools/*-test.js`) for bigger changes: game rules, money, ranks, saving, or anything touching
  several screens. Say which you ran.
- The game is `tools/game.html`; `python3 tools/build.py` makes `index.html`. Bump `VERSION` in `sw.js` on every
  game change. README.md records every decision Mike made, newest first.
- **Crowd sounds (Mike, 2026-12-25: "Make it a rule that you play the sound effects when many cards are played"):** a hand of
  yours with four or more cards (five until 2026-12-27: "Yes, four or more cards for my hands") always gets the crowd: a cheer if it wins, an "aww" if it loses or busts. The dealer's
  cards count from five: an "aww" whenever a dealer with five or more beats you, whatever you had (Mike, 2026-12-27), and when your double gets a poor card (17 or less) and the dealer draws out of a bad hand (a hard 12 to 16) to beat it (Mike, 2026-12-29). About one hand in 5 in all, which Mike was told and chose (it was one in 10). Also: a winning blackjack, a win of three times your usual bet, or a long shot either way. Quietly.
