# High Tea — Design Language

The visual identity for High Tea, shared by the rules site (highteagame.com, `site/public/`) and the web game (play.highteagame.com, `src/client/`). The canonical implementation is `site/public/styles.css`; this doc is the portable spec.

**The concept in one line: a playing card on a felt table.**

Dark green felt is the room; ivory card faces are the surfaces you read and touch; gold is the light. The UI should feel like sitting down at a well-kept card table — warm, slightly ceremonial, with a wink. Never sterile, never neon, never "casino app".

---

## Logo

The tea leaf: a spade with leaf veins, gold on felt (`public/favicon.svg`). Use one flat colour on one background, with the veins cut out in the background colour. No gradients, outlines or shadows.

---

## 1. Palette (Classic theme)

Use these as CSS custom properties. Values are exact.

```css
:root {
  /* The room */
  --felt-dark: #071f1a;     /* page background, darkest edge */
  --felt: #0c322a;          /* page background, glow centre */
  --green-ink: #14382f;     /* dark green for text on light surfaces */

  /* The light */
  --accent: #f1c40f;        /* gold — primary accent, brand colour */
  --accent-soft: #e8c766;   /* muted gold, ornaments */
  --accent-pale: #f6e7b2;   /* pale gold, secondary text on felt */
  --accent-deep: #c99f0a;   /* deep gold, borders/keylines on ivory */
  --accent-hot: #f7d54a;    /* light end of button gradient */
  --accent-dark: #d4a90c;   /* dark end of button gradient */

  /* The card */
  --ivory: #faf6ec;         /* card face top */
  --ivory-shade: #efe8d8;   /* card face bottom (subtle vertical gradient) */
  --card-ink: #1e3a32;      /* body text on ivory */
  --card-heading: #14382f;  /* headings/strong on ivory */

  /* The pip */
  --marker: #b03a2e;        /* playing-card red — list markers, small-caps labels */
  --on-accent: #123128;     /* text on gold buttons */
}
```

Roles, strictly:

- **Felt greens** are backgrounds only. Body text never sits directly on `--felt-dark` in long form — use `--accent-pale` at reduced opacity for captions/footers on felt.
- **Gold** is for emphasis, interactive affordance, and ornament. The primary CTA is solid gold gradient. Gold text on felt, never gold text on ivory (use `--accent-deep` for borders on ivory instead).
- **Ivory card faces** are where reading happens. Long text is always dark-green-on-ivory, not light-on-dark.
- **`--marker` red** is a spice, used at small scale only: list markers, section labels, corner pips. Never large fills, never body text.

## 2. Typography

Two faces, loaded from Google Fonts:

```html
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;0,9..144,900;1,9..144,400;1,9..144,900&family=Outfit:wght@300;400;500;700&display=swap" rel="stylesheet">
```

- **Fraunces** (serif, wonky Victorian-revival) — the voice of the brand. Used for: the logotype (900 italic), page titles (900), card-panel headings (900), pull quotes and asides (400 italic). Fallback: Georgia, serif.
- **Outfit** (round geometric sans) — the workhorse. Used for: body text (400), UI labels/buttons (500–700), small-caps section labels (700). Fallback: Inter, Arial, sans-serif.

Rules of thumb:
- Fraunces for anything ceremonial (titles, outcome announcements, "Take a shot"), Outfit for anything functional (buttons, timers, tallies).
- Big Fraunces titles get the **gold gradient text** treatment:

```css
background: linear-gradient(175deg, var(--accent-pale) 10%, var(--accent) 55%, var(--accent-deep) 95%);
-webkit-background-clip: text;
background-clip: text;
color: transparent;
```

- Section labels are Outfit 700, uppercase, `letter-spacing: 0.22em`, ~0.85rem, in `--marker` red.
- Body line-height 1.65. Italic Fraunces for flavour text ("Two players, seven rounds & everyone's a winner.").

## 3. The felt background

The page background is a felt table: a deep radial glow plus a barely-there woven texture.

```css
body {
  background:
    repeating-linear-gradient(45deg, rgba(255,255,255,0.012) 0 2px, transparent 2px 4px),
    repeating-linear-gradient(-45deg, rgba(0,0,0,0.05) 0 2px, transparent 2px 4px),
    radial-gradient(ellipse 120% 80% at 50% -10%, var(--felt) 0%, var(--felt-dark) 78%);
  background-color: var(--felt-dark);
}
```

**Do not add `background-attachment: fixed`** — it wrecks scroll performance and is broken on iOS Safari. (Learned the hard way.)

## 4. The card face (primary surface)

Any panel that holds content — a rules card, a modal, the game summary — is styled as a physical playing card:

```css
.card-face {
  position: relative;
  background: linear-gradient(180deg, var(--ivory) 0%, var(--ivory-shade) 100%);
  color: var(--card-ink);
  border-radius: 22px;              /* 18px on mobile */
  border: 1px solid rgba(20, 56, 47, 0.15);
  box-shadow:
    0 1px 0 rgba(255,255,255,0.25) inset,   /* top sheen */
    0 24px 60px rgba(0,0,0,0.55),           /* table drop */
    0 4px 14px rgba(0,0,0,0.4);             /* contact shadow */
}

/* inner gold keyline, like a card's printed border */
.card-face::before {
  content: "";
  position: absolute;
  inset: 14px;                      /* 10px on mobile */
  border: 1.5px solid rgba(201, 159, 10, 0.45);
  border-radius: 14px;
  pointer-events: none;
}
```

**Corner pips** — the signature flourish. Top-left and bottom-right corners carry a monogram + suit, the bottom one rotated 180° exactly like a real card:

```css
.pip {
  position: absolute;
  font-family: 'Fraunces', Georgia, serif;
  font-weight: 600; font-size: 0.95rem; line-height: 1.15;
  text-align: center; color: var(--card-heading);
}
.pip span { display: block; font-size: 1.05rem; }  /* the suit glyph under the letters */
.pip.tl { top: 22px; left: 26px; }
.pip.br { bottom: 22px; right: 26px; transform: rotate(180deg); }
```

```html
<div class="pip tl">HT<span>♠</span></div>
<div class="pip br">HT<span>♠</span></div>
```

**Retired: corner pips are not used anywhere** — site pages and game alike judged them clutter. The recipe stays documented in case the flourish returns; do not add pips to new surfaces.

## 5. Components

### Header / chrome
Sticky, translucent felt with blur: `background: rgba(7,31,26,0.82); backdrop-filter: blur(12px);` and a 1px bottom border of gold at 25% opacity. Logotype: Fraunces 900 italic gold "High Tea" followed by small `♠ ♥ ♣ ♦` in `--accent-soft`.

### Buttons
- **Primary (gold)** — pill radius (999px), Outfit 700, gold gradient, dark green text, soft gold glow; lifts 1px on hover:

```css
.btn-primary {
  background: linear-gradient(160deg, var(--accent-hot), var(--accent) 55%, var(--accent-dark));
  color: var(--on-accent);
  font-weight: 700;
  border-radius: 999px;
  box-shadow: 0 2px 10px rgba(241,196,15,0.35);
}
.btn-primary:hover { transform: translateY(-1px); box-shadow: 0 4px 16px rgba(241,196,15,0.5); }
```

- **Secondary / nav pill** — transparent with `--accent-pale` text; hover adds a gold 45%-opacity border and 8%-opacity gold fill; active/selected state uses 50% border + 12% fill + full gold text.
- No icons or arrows in button labels. Words only ("Play Online", "Ready", "Done").

### Ornament rows
`♠ ♥ ♣ ♦` as a centred divider, `letter-spacing: 0.9em` (with matching `padding-left` to re-centre), `--accent-soft` at ~85% opacity. Used above titles and in the footer. This is the brand's horizontal rule.

### Callout (note box)
For rule notes and asides, on ivory surfaces:

```css
.callout {
  padding: 14px 20px;
  background: rgba(201,159,10,0.09);
  border: 1px solid rgba(201,159,10,0.35);
  border-left: 4px solid var(--accent-deep);
  border-radius: 10px;
  font-family: 'Fraunces', Georgia, serif;
  font-style: italic;
}
```

### Lists on ivory
Markers (bullets and numbers) in `--marker` red, bold: `li::marker { color: var(--marker); font-weight: 700; }`.

### Section headings on ivory
Small-caps Outfit label in `--marker` red, preceded by an alternating suit glyph (♠ green-ink, ♥ red, ♣ green-ink, ♦ red…), followed by a thin rule fading out: `linear-gradient(90deg, rgba(201,159,10,0.55), transparent)`.

## 6. Mapping to the game UI

How the language lands on the game screens (spec §8):

- **The table area** is the felt — the game is literally the metaphor. Play surface = felt background; no extra panel behind the cards.
- **Playing cards** in hand and on the table are ivory card faces with dark ink, centred rank + suit (cards are too small for corner pips — and pips are retired anyway). Face-down cards: felt-green backs with the gold inner keyline and a centred gold ♠.
- **The house card** stays ringed in the accent colour per spec §8 — that ring is `--accent` gold, and its "HOUSE" label is the small-caps Outfit style in gold on felt.
- **Drink prompts** ("Take a shot") are ceremonial: Fraunces 900, gold gradient text on felt, with the Done button as `.btn-primary`.
- **Tallies, timers, room codes** are functional: Outfit on felt in `--accent-pale`; the room code itself can go Fraunces 900 gold for display.
- **Reveal moment** may use a simple card-flip transition (spec allows a basic one); no other animation flourish is required. Hover/press states: 1px translate + shadow change, 0.2s ease, nothing bouncier.
- **Summary screen** is the one place to be generous: a big ivory card with pips, both tallies, Fraunces heading.

## 7. Voice and restraint

- Copy is dry and warm ("Two players, seven rounds & everyone's a winner." / "Enjoy Responsibly.").
- One signature per surface: pips OR ornament row OR gradient title can share a screen, but don't stack all three on a small component.
- No pure black, no pure white anywhere — everything is felt-green or ivory tinted.
- The red `--marker` never exceeds small-glyph scale.
- Dark-on-light for reading, light-on-dark for chrome. If users will read more than two sentences, put it on ivory.

## 8. Thai Tea theme (for the v2 variant, already specced)

The system is themed by CSS variables; a `body.theme-thai` class swaps to the Thai palette used on the rules site: dark teak felt (`#220d09`/`#3a1710`), Thai-iced-tea orange accent (`#e8973c`, deep `#b56a14`), warm cream card (`#fdf4e3`), mahogany ink (`#45231a`), Uno-red markers (`#c0392b`), and Uno-coloured dots (red `#c0392b`, yellow `#e0a412`, green `#27ae60`, blue `#2980b9`) replacing the suit glyphs. Build against the variables and the Thai skin comes for free.
