# TsBackgammon

TsBackgammon is a browser-based Backgammon game migrated from MynaAPIServer. The original JavaScript gameplay runs alongside TypeScript integration code.

## Playing

First choose **Computer game** (no player name or login required) or
**Multiplayer**. Multiplayer opens the existing name/login flow; **Back**
returns to mode selection. Saved multiplayer sessions resume directly.
Roll the dice and select or drag a checker to a highlighted destination;
double-click a checker to bear it off, or select it and tap the bear-off area.
After selecting a checker, all legal destinations are highlighted. Tap the
selected checker to cancel, or another movable checker to change the selection.
If that point is also a legal destination, tapping it makes the move instead.
Use **Zoom board** on a small screen to enlarge the points; swipe to pan the
zoomed board and tap to move. Dragging remains available in the normal view.
Use **Continue** when no moves are available, or **Give up** to resign.
When the computer has no legal move, its notice remains visible for about
three seconds before play continues. Computer move timing is independent of
the screen refresh rate.
The server enforces moves and supplies the computer's move tree.

The UI uses bundled Bootstrap 5 controls and flexible layouts. The board fits
its container and resizes with the screen; input coordinates are mapped to the
canvas so mouse and touch moves remain accurate. Browser panning is enabled
over the zoomed board. Help opens in a native
dialog styled with Bootstrap.
The compact footer displays `Backgammon v<version>` using the version from
`package.json`, with the game-exit button alongside it. Copyright information
is shown in Help.

The shared game requires a running MynaAPIServer. If a name requires authentication,
the game opens TsMynaPortal at `/desktop/?return=backgammon` in the same tab.
After sign-in it returns to `/backgammon/` and joins automatically only if the
signed-in account matches the requested name. A different account produces an
error without joining. The help dialog contains bundled German and English
instructions, selected using the current language.

## Development

Use Node.js 24. Run `npm ci` to install dependencies and `npm start` to start the Vite development server on port 8080. Run MynaAPIServer at `http://localhost:5000`; Vite proxies `/api`, `/locale`, and `/images` to it.

Run `npm test` for integration helper tests, `npm run typecheck` to type-check the TypeScript integration code, and `npm run build` to generate the static site in `dist`. The migrated JavaScript gameplay is not type-checked.

Deploy `dist` with the MynaAPIServer `/api/backgammon` and `/api/pwdman` endpoints and its `/locale` resources available at the same origin.
For portal sign-in, deploy the game at `/backgammon/` and a compatible
TsMynaPortal at `/desktop/` on the same origin (including the port). Local testing
also requires a single origin that proxies both Vite applications; opening them
on separate ports directly does not share the login session.
On startup, Backgammon uses the portal's current language from the same tab and
origin; without it, the existing saved-language and browser-language fallbacks apply.

The **Build TsBackgammon** GitHub Actions workflow can be run manually to build the application and download the `dist` artifact.

## License and third-party notices

Copyright (c) 2026 Niels Stockfleth. Licensed under GPL-3.0-only; see [`LICENSE`](LICENSE) and [third-party notices](docs/third-party-notices.md) for the principal software libraries and build tools used by the project.
