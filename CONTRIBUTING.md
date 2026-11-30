# Contributing

Bug reports and small pull requests are welcome. For anything larger, open an issue first.

- `docs/GAME-SPEC.md` decides gameplay. If a change alters the rules, change the spec in the same pull request.
- Keep `src/engine/` pure: no clock, randomness, I/O or Cloudflare imports. Pass time and randomness in.
- Everything a client sees goes through `viewFor`. Before adding a field, ask whether it leaks the other player's secrets.
- Add a test that fails without your change.

Before opening a pull request:

```sh
npm run typecheck && npm test && npm run test:integration && npm run build
```

By contributing you agree that your work is licensed under AGPL-3.0-only, the same as the project.
