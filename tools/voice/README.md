# The dealer's voice

Every line the dealer can say is recorded once with ElevenLabs and kept in `voice/` as `<id>.mp3`
(Mike, 2026-12-10: "can you apply eleven labs voice to the dealer?"; voice: Bill, picked by ear from five samples).

- **id** = FNV-1a 32-bit hash of the line exactly as written in `tools/game.html` (fill-ins like `{bet}` still in it),
  over JavaScript UTF-16 code units, as 8 lowercase hex digits. See `fnv` in `extract-lines.js`.
- At a 1-deck table the game rewrites "shoe" to "deck" (`noShoe`); those 92 rewritten lines have their own clips,
  hashed from the rewritten text.
- Lines with fill-ins ({bet}, {amt}, {n}, {table}, {min}, {rank}, {wear}, {color}) are spoken in a short version
  without the fill-in (`spoken.json`); the bubble still shows the full line.
- Voice: ElevenLabs "Bill" (pqHfZKP75CvOlQylNhV4), model eleven_v4_turbo, stability 0.5, similarity 0.75, mp3_24000_48.
- **When dealer lines are added or changed**, the new lines have no clip and stay silent until recorded:
  `node tools/voice/extract-lines.js tools/game.html lines.json`, then `node tools/voice/record.js lines.json voice spoken.json`
  (needs ELEVENLABS_API_KEY; the key is on Mike-PC, never in this repo). New fill-in lines need a spoken version in `spoken.json` first.
