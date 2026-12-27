---
name: station-portrait
description: Mandatory workflow for creating or replacing Chill Window station loading portraits (`src/ui/art/stations/<id>.webp`) by adapting verified real Wikimedia Commons photographs into painterly blue-hour WebP artwork with exact attribution.
---

# Station Portrait (Photo-Backed Painterly Loading Art)

Every station loading portrait (`src/ui/art/stations/<id>.webp`) MUST be a painterly adaptation of a verified real photograph. **Never draw invented flat SVG/vector or cartoon placeholders.**

## 1. Architecture / File Map

| Role | Path |
| --- | --- |
| Portrait images (`1536×1024` VP8 WebP) | `src/ui/art/stations/<id>.webp` |
| Style references (existing painted portraits) | `src/ui/art/stations/portland-me.webp`, `src/ui/art/stations/hastings-ne.webp` |
| Focal-point horizontal framing (`0`–`100`) | `src/ui/art/station-framing.json` |
| Attribution & license credits page | `public/station-photos/index.html` |
| Portrait lookup helper | `src/ui/stationPortraits.ts` |
| Uniqueness, framing, and credit test | `src/__tests__/core/stationScene.test.ts` |
| Asset-class budget check | `scripts/ci/check-asset-classes.mjs` |

## 2. Mandatory 4-Step Workflow

### Step 1: Source a Verified Real Photograph
- Find a verified CC or Public Domain photograph on Wikimedia Commons depicting the actual station building, shelter, or platform. If no active depot exists, use an iconic real yard or town crossing photograph from that stop.
- Record the exact Wikimedia Commons `File:` URL, filename, author credit, and license URL (e.g., CC BY 4.0, CC BY 3.0, CC BY-SA 4.0, CC0, or Public domain).

### Step 2: Adapt into a Painterly Portrait
- Generate the adaptation using `image-generator`, passing an existing portrait such as `src/ui/art/stations/portland-me.webp` or `src/ui/art/stations/hastings-ne.webp` as the style reference alongside the real source photograph.
- Target visual treatment:
  - Misty, rainy, or overcast blue-hour twilight sky.
  - Visible diagonal oil/gouache brushstrokes across sky, roofs, and foliage.
  - Warm amber lamp and window glow reflecting on wet pavement, platforms, and rails.
  - Preserve the real architecture and framing; remove crisp readable signage, logos, modern clutter, and distracting foreground poles.

### Step 3: Encode to `1536×1024` VP8 WebP
- Resize and encode directly into the station portrait slot:

```sh
cwebp -q 82 -resize 1536 1024 <input-image> -o src/ui/art/stations/<id>.webp
```

- Confirm the file is `1536x1024` VP8 WebP (`file src/ui/art/stations/<id>.webp`) and visually inspect the encoded result.
- Ensure `src/ui/art/station-framing.json` has an entry for `<id>` (`0`–`100`, typically `50`).

### Step 4: Add Attribution & Verify
- Add or update `<article id="<id>"><h2><Display Name></h2>...</article>` in `public/station-photos/index.html` using the exact repository format:
  - CC license: `Painted adaptation of <a rel="noreferrer" href="https://commons.wikimedia.org/wiki/File:<Encoded_Filename>"><Filename></a> by <Author>. Source and adaptation under <a rel="noreferrer" href="<License_URL>"><License_Name></a>.`
  - Public domain: `Painted adaptation of <a rel="noreferrer" href="https://commons.wikimedia.org/wiki/File:<Encoded_Filename>"><Filename></a> by <Author>. Public domain photograph.`
  - CC0: `Painted adaptation of <a rel="noreferrer" href="https://commons.wikimedia.org/wiki/File:<Encoded_Filename>"><Filename></a> by <Author>. Source dedicated under <a rel="noreferrer" href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>.`
- Run the portrait test and budget checker to verify uniqueness (SHA-256), framing, credit presence, and leg asset caps.

## 3. Exact Commands / Recipes

```sh
# 1. Encode portrait to 1536x1024 VP8 WebP
cwebp -q 82 -resize 1536 1024 <input-image> -o src/ui/art/stations/<id>.webp
file src/ui/art/stations/<id>.webp

# 2. Verify station portrait uniqueness, framing, and credits
npx vitest run --maxWorkers=1 src/__tests__/core/stationScene.test.ts

# 3. Verify asset-class caps (via check:budgets) and docs/typecheck
npm run typecheck
npm run docs:check
npm run build && npm run check:budgets && npm run check:release
```

## 4. Gotchas / Pitfalls
- **Never commit invented vector/cartoon placeholders** (`~40–80 KB` flat WebP drawings) even temporarily for new stops; wait for a real photo adaptation or use an authentic nearby yard/town photo.
- **Keep exact URL encoding** in Wikimedia Commons `href` attributes while keeping the readable filename inside the `<a>` link text.
- **Check byte budget:** Painterly `1536×1024` WebP files are typically `150–260 KB` (included in leg asset totals by `scripts/ci/check-asset-classes.mjs`). Use `-q 82` rather than lossless/high-bitrate exports.
- **Inspect for stray text or poles:** Generative adaptations sometimes preserve garbled station signage or distracting foreground poles—regenerate or clean them before encoding.

## 5. Open Gaps
- Audit and replace any remaining `Original illustration` placeholders in `public/station-photos/index.html` as real licensed photographs are verified.
