---
"kotako": patch
---

`bun run mail-key` makes the key Kotako signs its letters with and keeps its private half in `.dev.vars`, printing only the public half for a post office's roster. Kotako shows that half at `/.well-known/post-office.json`, and the build hands that address to the Worker.
