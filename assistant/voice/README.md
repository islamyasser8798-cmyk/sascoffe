# SASCOFFE voice pack

Pre-rendered answers for the site assistant.

- `pack.mp3` - all clips concatenated, 24 kHz mono 40 kbps CBR, 0.30 s gap between clips.
- `manifest.json` - `clips` maps a hash of the answer text to `[startSeconds, durationSeconds]`.

To swap in a better voice later: regenerate the clips and the pack with the same filenames, rebuild `manifest.json`, upload both files here. No code change needed.
