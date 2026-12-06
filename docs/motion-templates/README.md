# Artemis motion template set

Saved 2026-12-06 from Logan's pasted Motion Studies files (designbookmark.com/motion). One file per component, each opens on its own in a browser. They share one token system and one spring engine.

| File | What it is | Used in |
|---|---|---|
| rubber-dock.html | Stretchy pill tab bar that morphs into a card | Deck navigation (`../deck/`) |
| word-roll.html | Last word of a line rolls letter by letter | Thesis hero (deck, portal shell) |
| goo-morph.html | One word melts into the next | Deck method slide |
| scramble-text.html | Monospace line decodes left to right | "Built by Caltech researchers" band |
| prompt-box.html | Growing prompt field, send to stop morph, status line | Design engine (`../design-engine/`) |
| streaming-reply.html | Answer streams in word by word from a Thinking pill | Design engine |
| ai-loading.tsx | Kokonut UI agent run view (React, motion, lucide, shadcn; MIT) | Next.js surfaces. Vanilla port in the design engine |
| otp-code.html | Six-box code entry morphs into a Verified pill | Portal access and welcome gate, when rebuilt |
| parallax-ticket.html | Tilting two-layer ticket with a flip | Saved, not placed yet |

`shared/tokens.css` and `shared/motion.js` are the token block and spring engine pulled out of the files. Springs are "stiffness damping" pairs in the tokens.

Note: the pasted originals carried non-breaking spaces inside the CSS custom properties, which silently voids every token. They are replaced with plain spaces in this set.

Rules we kept: no strokes, no shadows (tokens set both to zero). Artemis teal `#3cc0ad` is the one accent.
