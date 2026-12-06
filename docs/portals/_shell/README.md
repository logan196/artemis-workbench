# Portal shell motion bands

Default PI-portal sections built on the Motion Studies templates (`../../motion-templates/`).

- `thesis.html`: Word Roll hero band, the Artemis thesis with a rolling noun.
- `caltech.html`: Scramble Text "Built by Caltech researchers" band.
- `shell.css`, `shell.js`, `motion.js`: load once per portal (`motion.js`, then `shell.js`). Tokens are scoped to `.mx`.

New portals inherit both bands: clone the latest portal (zaky) or paste the two fragments in.
Edit rolling words in `data-words`, decode phrases in `data-phrases`.
