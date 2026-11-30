<img src="public/favicon.svg" alt="High Tea logo" width="96">

# High Tea

A two-player online table for High Tea, a card game of seven rounds where everyone's a winner. Create a room, share the code, and the app deals, referees and keeps the tally.

**Play:** [play.highteagame.com](https://play.highteagame.com/) · **Rules:** [highteagame.com](https://highteagame.com/)

High Tea is a drinking game. It is for adults of legal drinking age, and it works just as well with tea.

## How it works

- One Cloudflare Worker serves the React app and the API.
- Each room is a Durable Object, the sole authority over its game. It hibernates when idle.
- The rules are a pure TypeScript reducer, with no clock, randomness or I/O inside.
- Players only ever receive their own filtered view, so there is nothing to peek at on the wire.
- No accounts, no database and no tracking. A room disappears when someone leaves, or after ten idle minutes.

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The rules the code implements are in [docs/GAME-SPEC.md](docs/GAME-SPEC.md), and the visual system is in [docs/DESIGN-LANGUAGE.md](docs/DESIGN-LANGUAGE.md).

## Develop

Needs Node 22.12 or newer.

```sh
npm install
npm run dev              # http://localhost:5173; open two browser profiles to play
npm run typecheck
npm test                 # engine, copy and fuzz tests
npm run test:integration # real Worker and Durable Object in workerd
npm run build
```

Two tabs in one profile share `localStorage`, including the saved seat. Use a private window for the second player.

## Deployment

Two Workers are deployed from this repo:

| Worker | Serves | Config | Domain |
|---|---|---|---|
| `high-tea` | game and API | `wrangler.jsonc` | play.highteagame.com |
| `highteagame-site` | rules site (static) | `site/wrangler.jsonc` | highteagame.com |

Both are connected to this repository through Cloudflare Workers Builds, set up in the Cloudflare dashboard (Worker → Settings → Builds). **A push to `main` deploys to production.** GitHub Actions only runs checks; it does not deploy and Workers Builds does not wait for it.

The game builds on any change outside `site/`, `docs/`, `.github/` and Markdown files, and runs the unit and integration tests first. The site builds on changes under `site/`. Other branches do not build. `www.highteagame.com` is redirected to the apex by a Cloudflare Redirect Rule.

### Deploy your own

1. In `wrangler.jsonc`, change or remove `routes`. Without it you get a `workers.dev` URL. Leave `TEST_MODE` empty.
2. Run `npx wrangler login`, then `npm run deploy`.

For the rules site, do the same in `site/wrangler.jsonc` and run `npm run deploy:site`. The header link points at highteagame.com, so change that too, along with the `og:image` URLs in `index.html` and `site/public/*.html`.

## Layout

```
src/engine/     rules: pure reducer and per-player view
src/protocol/   wire types and copy
src/worker/     router and RoomDO
src/client/     React app
test/           unit, fuzz and integration tests
site/           rules site
docs/           spec, architecture, design language
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## Licence

Copyright (C) 2026 Nick Söderholm.

High Tea is free software under the [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`). You may use, change and share it. If you run a modified version for other people over a network, you must offer them its source: point the "Source" links in `src/client/screens/Home.tsx` and `site/public/` at your own repository.

The bundled Fraunces and Outfit fonts are under the [SIL Open Font License](public/fonts/OFL.txt).

Uno is a trademark of Mattel, Inc. This project is not affiliated with or endorsed by Mattel.
