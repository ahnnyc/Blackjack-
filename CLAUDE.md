# Vegas Whale: how Mike likes the work done

- **Checks (Mike, 2026-12-05: "yes, run only related checks for small changes"):** for a small change (wording,
  a font, a label, one screen's layout) run only the tests in `tools/` that touch that part of the game. Run the
  full set (every `tools/*-test.js`) for bigger changes: game rules, money, ranks, saving, or anything touching
  several screens. Say which you ran.
- The game is `tools/game.html`; `python3 tools/build.py` makes `index.html`. Bump `VERSION` in `sw.js` on every
  game change. README.md records every decision Mike made, newest first.
- **Crowd sounds (Mike, 2026-12-25: "Make it a rule that you play the sound effects when many cards are played"):** a hand of
  yours with five or more cards always gets the crowd: a cheer if it wins, an "aww" if it loses or busts. Otherwise about
  one hand in 10 in all (Mike, same day): a winning blackjack, a win of three times your usual bet, or a long shot either way. Quietly.
