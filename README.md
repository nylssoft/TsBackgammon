# TsBackgammon

TsBackgammon is a browser-based Backgammon game migrated from MynaAPIServer. The original JavaScript gameplay runs alongside TypeScript integration code.

## Playing

Choose **Computer game**, or enter a name to join the shared multiplayer game. Roll the dice and select or drag a checker to a highlighted destination; double-click a checker to bear it off. Use **Continue** when no moves are available, or **Give up** to resign. The server enforces moves and supplies the computer's move tree.

The shared game requires a running MynaAPIServer. Names requiring authentication need an existing portal session; this standalone client does not redirect to the portal to sign in. The help button uses the server's localized instructions.

## Development

Use Node.js 24. Run `npm ci` to install dependencies and `npm start` to start the Vite development server on port 8080. Run MynaAPIServer at `http://localhost:5000`; Vite proxies `/api`, `/locale`, and `/images` to it.

Run `npm test` for integration helper tests, `npm run typecheck` to type-check the TypeScript integration code, and `npm run build` to generate the static site in `dist`. The migrated JavaScript gameplay is not type-checked.

Deploy `dist` with the MynaAPIServer `/api/backgammon` and `/api/pwdman` endpoints and its `/locale` resources available at the same origin.

The **Build TsBackgammon** GitHub Actions workflow can be run manually to build the application and download the `dist` artifact.

## License and third-party notices

Copyright (c) 2026 Niels Stockfleth. Licensed under GPL-3.0-only; see [`LICENSE`](LICENSE) and [third-party notices](docs/third-party-notices.md) for the principal software libraries and build tools used by the project.
