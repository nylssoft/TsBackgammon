import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "vite";

class Storage {
    values = new Map();
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(key, String(value)); }
    removeItem(key) { this.values.delete(key); }
}

class Element {
    constructor(tag = "div") { this.tagName = tag.toUpperCase(); }
    children = [];
    listeners = {};
    style = {};
    value = "";
    clientWidth = 600;
    className = "";
    classList = {
        toggle: (name, force) => {
            const names = new Set(this.className.split(" ").filter(Boolean));
            if (force) names.add(name);
            else names.delete(name);
            this.className = [...names].join(" ");
        },
    };
    appendChild(child) { child.parentElement = this; this.children.push(child); return child; }
    replaceChildren() { this.children = []; }
    setAttribute(name, value) { this[name] = value; }
    addEventListener(name, handler) { this.listeners[name] = handler; }
    focus() {}
    showModal() { this.open = true; }
    close() { this.open = false; }
    remove() { this.parentElement.children = this.parentElement.children.filter(child => child !== this); }
    setPointerCapture() {}
    getBoundingClientRect() { return { left: 30, top: 40, width: this.width / 2, height: this.height / 2 }; }
    getContext() { return new Proxy({}, { get: () => () => {} }); }
}

const find = (element, predicate) =>
    predicate(element) ? element : element.children.map(child => find(child, predicate)).find(Boolean);

let server, backgammon, utils;
before(async () => {
    server = await createServer({ server: { middlewareMode: true, hmr: { server: createHttpServer() } }, appType: "custom", optimizeDeps: { noDiscovery: true } });
    ({ utils } = await server.ssrLoadModule("/Platform.ts"));
    ({ backgammon } = await server.ssrLoadModule("/Game.js"));
    let url = new URL("http://localhost:8080/backgammon/");
    const location = {
        get href() { return url.href; },
        set href(value) { url = new URL(value, url); },
        get pathname() { return url.pathname; },
        get search() { return url.search; },
    };
    globalThis.window = {
        location, sessionStorage: new Storage(), localStorage: new Storage(),
        history: { replaceState: (_state, _title, value) => { location.href = value; } },
        requestAnimationFrame() {}, matchMedia: () => ({ matches: false }),
        innerWidth: 800, innerHeight: 800,
        scrollX: 0, scrollY: 0,
        scrollTo(x, y) {
            this.scrollX = typeof x === "object" ? x.left : x;
            this.scrollY = typeof x === "object" ? x.top : y;
        },
    };
    globalThis.document = {
        body: new Element(), createElement: tag => new Element(tag),
        getElementById: id => find(document.body, element => element.id === id),
        querySelector: selector => selector === ".backgammon-board-container.is-zoomed"
            ? find(document.body, element => ["backgammon-board-container", "is-zoomed"]
                .every(name => element.className.split(" ").includes(name)))
            : undefined,
    };
    globalThis.Image = class {};
});

after(async () => {
    await server.close();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.Image;
});

test("startup hides login until Multiplayer is chosen, Back returns, and the sample resizes", t => {
    window.sessionStorage.values.clear();
    window.localStorage.values.clear();
    window.location.href = "/backgammon/";
    let locale = "de-DE";
    t.mock.method(utils, "get_locale", () => locale);
    t.mock.method(utils, "fetch_api_call", (url, _init, resolve) => {
        if (url === "api/backgammon/model") resolve({ state: 1, allUsers: [], isBoardFull: false });
        else assert.fail(`Unexpected request: ${url}`);
    });
    backgammon.renderInit();
    const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
    assert.equal(find(document.body, element => element.tagName === "SMALL" && element.className === "text-body-secondary").textContent,
        `HEADER_BACKGAMMON v${version}`);
    assert.equal(find(document.body, element => element.textContent === "TEXT_COPYRIGHT_YEAR COPYRIGHT"), undefined);
    assert.equal(document.getElementById("username-id"), undefined);
    document.getElementById("backgammon-mode-multiplayer").listeners.click();
    assert.ok(document.getElementById("username-id"));
    find(document.body, element => element.textContent === "BUTTON_BACK").listeners.click();
    assert.equal(document.getElementById("username-id"), undefined);
    const sample = document.getElementById("sample-playground-id");
    const oldWidth = sample.width;
    window.innerWidth = 320;
    sample.parentElement.clientWidth = 304;
    backgammon.onResize();
    assert.ok(sample.width <= 304);
    assert.ok(sample.width < oldWidth);
    window.innerWidth = 800;
    find(document.body, element => element["aria-label"] === "BUTTON_HELP").listeners.click();
    const dialog = find(document.body, element => element.tagName === "DIALOG");
    assert.equal(dialog.open, true);
    assert.ok(find(dialog, element => element.textContent === "TEXT_COPYRIGHT_YEAR COPYRIGHT"));
    const helpText = find(dialog, element => element.className === "text-break").innerHTML;
    assert.match(helpText, /Hilfe für Backgammon/);
    assert.match(helpText, /https:\/\/www\.bkgm\.com\/rules\/German\/rules\.html/);
    assert.match(helpText, /Spielbrett vergrößern/);
    dialog.listeners.cancel({ preventDefault() {} });
    assert.equal(find(document.body, element => element.tagName === "DIALOG"), undefined);
    locale = "en-US";
    find(document.body, element => element["aria-label"] === "BUTTON_HELP").listeners.click();
    const englishDialog = find(document.body, element => element.tagName === "DIALOG");
    const englishText = find(englishDialog, element => element.className === "text-break").innerHTML;
    assert.match(englishText, /Backgammon help/);
    assert.match(englishText, /https:\/\/bkgm\.com\/rules\.html/);
    assert.match(englishText, /Zoom board/);
    englishDialog.listeners.keydown({ key: "Escape", preventDefault() {} });
    assert.equal(find(document.body, element => element.tagName === "DIALOG"), undefined);
});

test("a saved multiplayer ticket resumes without mode selection", t => {
    window.sessionStorage.setItem("backgammonticket", "saved-ticket");
    t.mock.method(utils, "fetch_photo", () => {});
    t.mock.method(utils, "fetch_api_call", (url, init, resolve) => {
        assert.equal(url, "api/backgammon/model");
        assert.equal(init.headers.ticket, "saved-ticket");
        resolve({ state: 1, allUsers: [{ name: "Alice" }], currentUser: { name: "Alice" } });
    });
    backgammon.renderInit();
    assert.equal(document.getElementById("backgammon-mode-computer"), undefined);
    assert.ok(find(document.body, element => element.textContent === "INFO_WAIT_FOR_OTHER_PLAYER"));
    window.sessionStorage.values.clear();
    window.localStorage.values.clear();
});

test("registered name redirects, resumes only for its account, and reports failed joins", t => {
    const requestedName = "Alice &+?#";
    let user;
    let loginResult = { state: 1, isAuthenticationRequired: true };
    let loginError;
    let boardFull = false;
    const requests = [];
    t.mock.method(utils, "fetch_photo", () => {});
    t.mock.method(utils, "fetch_api_call", (url, init, resolve, reject) => {
        requests.push({ url, init });
        if (url === "api/pwdman/user") resolve(user);
        else if (url === "api/backgammon/login") {
            if (loginError) reject(loginError);
            else resolve(loginResult);
        } else if (url === "api/backgammon/model") {
            const joined = init.headers.ticket;
            resolve({
                state: 1, isBoardFull: boardFull,
                allUsers: boardFull ? [{ name: "Bob" }, { name: "Other" }] : joined ? [user] : [],
                currentUser: joined ? user : null,
            });
        } else assert.fail(`Unexpected request: ${url}`);
    });
    window.localStorage.setItem("locale", "en");
    backgammon.renderInit();
    document.getElementById("backgammon-mode-multiplayer").listeners.click();
    document.getElementById("username-id").value = ` ${requestedName} `;
    find(document.body, element => element.textContent === "BUTTON_LOGIN").listeners.click();
    assert.equal(window.location.pathname, "/desktop/");
    const params = new URLSearchParams(window.location.search);
    assert.equal(params.get("return"), "backgammon");
    assert.equal(params.get("username"), requestedName);
    assert.equal(window.sessionStorage.getItem("backgammon-portal-login-name"), requestedName);

    const returnFromPortal = (name = "Alice") => {
        window.sessionStorage.setItem("backgammon-portal-login-name", name);
        window.location.href = "/backgammon/?portal-login=1";
        backgammon.renderInit();
        assert.equal(window.location.search, "");
        assert.equal(window.sessionStorage.getItem("backgammon-portal-login-name"), null);
    };
    window.sessionStorage.setItem("pwdman-state", JSON.stringify({ token: "portal-token", requiresPass2: false }));
    user = { name: requestedName.toLowerCase() };
    loginResult = { state: 2, ticket: "game-ticket" };
    returnFromPortal(requestedName);
    const login = requests.filter(request => request.url === "api/backgammon/login").at(-1);
    assert.equal(JSON.parse(login.init.body), requestedName);
    assert.equal(login.init.headers.token, "portal-token");
    assert.equal(window.sessionStorage.getItem("backgammonticket"), "game-ticket");

    window.sessionStorage.removeItem("backgammonticket");
    window.localStorage.setItem("backgammonticket", "other-ticket");
    user = { name: "Bob" };
    boardFull = true;
    const count = requests.filter(request => request.url === "api/backgammon/login").length;
    returnFromPortal();
    assert.equal(requests.filter(request => request.url === "api/backgammon/login").length, count);
    assert.equal(requests.at(-1).init.headers.ticket, undefined);
    assert.match(document.getElementById("login-error-id").textContent, /different account/);

    boardFull = false;
    user = { name: "Alice" };
    loginError = "Board unavailable";
    returnFromPortal();
    assert.equal(document.getElementById("login-error-id").textContent, "Board unavailable");

    loginError = undefined;
    loginResult = { state: 3 };
    returnFromPortal();
    assert.match(document.getElementById("login-error-id").textContent, /Could not join/);

    window.sessionStorage.removeItem("pwdman-state");
    returnFromPortal();
    assert.match(document.getElementById("login-error-id").textContent, /not completed/);
});

test("a failed computer-game request leaves mode selection usable", t => {
    window.sessionStorage.values.clear();
    window.localStorage.values.clear();
    window.location.href = "/backgammon/";
    t.mock.method(console, "error", () => {});
    t.mock.method(utils, "fetch_api_call", (url, _init, resolve, reject) => {
        if (url === "api/backgammon/model") resolve({ state: 1, allUsers: [], isBoardFull: false });
        else if (url === "api/backgammon/computer/model") reject("Computer unavailable");
        else assert.fail(`Unexpected request: ${url}`);
    });
    backgammon.renderInit();
    document.getElementById("backgammon-mode-computer").listeners.click();
    assert.equal(document.getElementById("game-error").textContent, "Computer unavailable");
    document.getElementById("backgammon-mode-multiplayer").listeners.click();
    assert.ok(document.getElementById("username-id"));
});

test("computer play needs no login on a full board and scaled pointer input preserves legal moves", t => {
    window.sessionStorage.values.clear();
    window.localStorage.values.clear();
    window.location.href = "/backgammon/";
    const moves = [];
    let rolls = 0;
    let skips = 0;
    let moveTrees = 0;
    let frame;
    t.mock.method(window, "requestAnimationFrame", callback => { frame = callback; });
    const game = {
        state: 1, allUsers: [], currentUser: { name: "You" }, internalState: "computer-state",
        board: {
            whitePlayer: "You", blackPlayer: "Computer", currentColor: "W",
            gameStarted: true, gameOver: false, currentRollNumbers: [1], remainingRollNumbers: [1],
            moves: [{ from: 11, to: 10 }, { from: 11, to: 9 }, { from: -1, to: 23 }, { from: 0, to: -2 }],
            items: [
                { position: 11, color: "W", count: 1 }, { position: -1, color: "W", count: 1 },
                { position: 0, color: "W", count: 1 },
            ],
        },
    };
    t.mock.method(utils, "fetch_photo", () => {});
    t.mock.method(utils, "fetch_api_call", (url, init, resolve) => {
        if (url === "api/backgammon/model") resolve({
            state: 1, isBoardFull: true, allUsers: [{ name: "Bob" }, { name: "Other" }],
        });
        else if (url === "api/backgammon/computer/model") {
            const request = JSON.parse(init.body);
            if (request.State) {
                resolve(request.CurrentPlayerName === "TEXT_COMPUTER"
                    ? { ...game, currentUser: { name: "Computer" } }
                    : game);
            }
            else {
                assert.deepEqual(request, { CurrentPlayerName: "TEXT_YOU", OpponentPlayerName: "TEXT_COMPUTER" });
                resolve(game);
            }
        }
        else if (url === "api/backgammon/computer/move") {
            const request = JSON.parse(init.body);
            moves.push(request.Move);
            if (request.CurrentPlayerName === "Computer") {
                game.board.currentColor = "W";
                game.board.currentRollNumbers = [];
            }
            resolve(game);
        }
        else if (url === "api/backgammon/computer/movetree") {
            moveTrees++;
            resolve({ ...game, currentUser: { name: "Computer" } });
        }
        else if (url === "api/backgammon/computer/roll") {
            rolls++;
            resolve(game);
        }
        else if (url === "api/backgammon/computer/skip") {
            skips++;
            game.board.currentColor = "W";
            game.board.currentRollNumbers = [];
            resolve(game);
        }
        else assert.fail(`Unexpected request: ${url}`);
    });
    backgammon.renderInit();
    assert.equal(document.getElementById("username-id"), undefined);
    document.getElementById("backgammon-mode-computer").listeners.click();
    const canvas = document.getElementById("playground-id");
    assert.ok(canvas);
    assert.match(document.getElementById("rollbutton").className, /d-none/);
    let highlightedDestinations = 0;
    const context = new Proxy({
        globalAlpha: 1,
        save() {},
        restore() { this.globalAlpha = 1; },
        fill() { if (this.globalAlpha === 0.65) highlightedDestinations++; },
    }, { get: (target, key) => key in target ? target[key] : () => {} });
    canvas.getContext = () => context;

    const pointer = (name, x, bottom = false, extra = {}) => {
        const pw = Math.round((canvas.width - 2) / (14 + 2 / 3));
        const border = Math.floor(pw / 3);
        const y = bottom ? canvas.height - border - 4 : border + 4;
        const rect = canvas.getBoundingClientRect();
        canvas.listeners[name]({
            currentTarget: canvas, isPrimary: true, button: 0, pointerId: 1,
            clientX: rect.left + (border + (x + 0.5) * pw) / 2,
            clientY: rect.top + y / 2, ...extra,
        });
    };
    pointer("pointerdown", 0);
    pointer("pointerup", 0);
    frame();
    assert.equal(highlightedDestinations, 2);
    pointer("pointerdown", 1);
    pointer("pointerup", 1);
    assert.deepEqual(moves.pop(), { from: 11, to: 10 });
    highlightedDestinations = 0;
    frame();
    assert.equal(highlightedDestinations, 0);
    pointer("pointerdown", 0);
    pointer("pointerup", 1);
    assert.deepEqual(moves.pop(), { from: 11, to: 10 });
    pointer("pointerdown", 6);
    pointer("pointerup", 12, true);
    assert.deepEqual(moves.pop(), { from: -1, to: 23 });
    pointer("pointerdown", 12);
    pointer("pointerup", 13);
    assert.deepEqual(moves.pop(), { from: 0, to: -2 });
    window.innerWidth = 320;
    canvas.parentElement.clientWidth = 304;
    backgammon.onResize();
    const normalWidth = canvas.width;
    const zoomButton = find(document.body, element => element.textContent === "Zoom board");
    zoomButton.listeners.click();
    assert.equal(zoomButton["aria-pressed"], "true");
    assert.match(canvas.parentElement.className, /is-zoomed/);
    assert.ok(canvas.width > normalWidth);
    assert.ok(Math.round((canvas.width - 2) / (14 + 2 / 3)) >= 44);
    pointer("pointerdown", 0);
    pointer("pointerup", 0);
    pointer("pointerdown", 5);
    canvas.listeners.pointercancel({ isPrimary: true });
    pointer("pointerdown", 1);
    pointer("pointerup", 1);
    assert.deepEqual(moves.pop(), { from: 11, to: 10 });
    zoomButton.listeners.click();
    assert.equal(zoomButton["aria-pressed"], "false");
    assert.equal(canvas.width, normalWidth);
    window.innerWidth = 800;
    pointer("dblclick", 12);
    assert.deepEqual(moves.pop(), { from: 0, to: -2 });
    pointer("pointerdown", 0);
    canvas.listeners.pointercancel({ isPrimary: true });
    pointer("pointerup", 1);
    pointer("pointerdown", 0, false, { isPrimary: false });
    pointer("pointerup", 1, false, { isPrimary: false });
    assert.equal(moves.length, 0);

    game.currentUser.name = "Computer";
    game.board.currentColor = "B";
    game.board.moves = [{ from: 12, to: 13 }];
    game.board.items = [{ position: 12, color: "B", count: 1 }];
    pointer("pointerdown", 0);
    pointer("pointerup", 1);
    assert.deepEqual(moves.pop(), { from: 12, to: 13 });

    game.currentUser.name = "You";
    game.board.currentColor = "W";
    game.board.currentRollNumbers = [];
    const pw = Math.round((canvas.width - 2) / (14 + 2 / 3));
    const border = Math.floor(pw / 3);
    const radius = Math.floor(pw / 2) - Math.max(2, Math.floor(pw / 8));
    const rect = canvas.getBoundingClientRect();
    canvas.listeners.pointerup({
        currentTarget: canvas, isPrimary: true, button: 0,
        clientX: rect.left + (border + 6.5 * pw) / 2,
        clientY: rect.top + (border + 12 * radius) / 2,
    });
    assert.equal(rolls, 1);

    for (const refreshRate of [60, 120]) {
        game.board.currentColor = "B";
        game.board.currentRollNumbers = [1];
        game.board.moves = [];
        document.getElementById("rollbutton").listeners.click();
        assert.match(document.getElementById("message-id").textContent, /INFO_NO_MOVE_AVAILABLE/);

        const previousSkips = skips;
        frame(0);
        for (let i = 1; i < refreshRate * 3; i++) frame(i * 1000 / refreshRate);
        assert.equal(skips, previousSkips);
        assert.match(document.getElementById("message-id").textContent, /INFO_NO_MOVE_AVAILABLE/);
        frame(3000);
        assert.equal(skips, previousSkips + 1);
        assert.doesNotMatch(document.getElementById("message-id").textContent, /INFO_NO_MOVE_AVAILABLE/);
    }

    game.board.currentColor = "B";
    game.board.currentRollNumbers = [1];
    game.board.moves = [];
    document.getElementById("rollbutton").listeners.click();
    frame(0);
    for (let time = 100; time <= 1000; time += 100) frame(time);
    find(document.body, element => element["aria-label"] === "BUTTON_HELP").listeners.click();
    frame(10000);
    find(document.body, element => element.tagName === "DIALOG").listeners.cancel({ preventDefault() {} });
    frame(11000);
    for (let time = 11100; time < 13000; time += 100) frame(time);
    assert.equal(skips, 2);
    frame(13000);
    assert.equal(skips, 3);

    find(document.body, element => element.textContent === "Zoom board").listeners.click();
    const initialZoomedBoard = document.getElementById("playground-id").parentElement;
    initialZoomedBoard.scrollLeft = 120;
    initialZoomedBoard.scrollTop = 80;
    window.scrollTo(0, 200);
    const timings = [];
    for (const refreshRate of [60, 120]) {
        game.board.currentColor = "B";
        game.board.currentRollNumbers = [1];
        game.board.moves = [{ from: 12, to: 13 }];
        game.board.items = [{ position: 12, color: "B", count: 1 }];
        game.board.moveTree = [{ from: 12, to: 13, childNodes: [], hitPropability: 0 }];
        moves.length = 0;
        const previousTrees = moveTrees;
        document.getElementById("rollbutton").listeners.click();
        frame(0);
        let actionTime;
        let moveTime;
        for (let i = 1; i <= refreshRate * 5; i++) {
            const time = i * 1000 / refreshRate;
            frame(time);
            if (moveTrees > previousTrees && actionTime === undefined) actionTime = time;
            if (moves.length > 0) {
                moveTime = time;
                break;
            }
        }
        assert.deepEqual(moves, [{ from: 12, to: 13 }]);
        const zoomedBoard = document.getElementById("playground-id").parentElement;
        assert.notEqual(zoomedBoard, initialZoomedBoard);
        assert.equal(zoomedBoard.scrollLeft, 120);
        assert.equal(zoomedBoard.scrollTop, 80);
        assert.equal(window.scrollY, 200);
        assert.ok(actionTime >= 830 && actionTime <= 850, `action delay: ${actionTime}ms`);
        assert.ok(moveTime > actionTime + 300, `move completed at ${moveTime}ms`);
        timings.push({ actionTime, moveTime });
    }
    assert.ok(Math.abs(timings[0].actionTime - timings[1].actionTime) <= 17);
    assert.ok(Math.abs(timings[0].moveTime - timings[1].moveTime) <= 34);

    let zoomedBoard = document.getElementById("playground-id").parentElement;
    zoomedBoard.scrollLeft = 120;
    zoomedBoard.scrollTop = 80;
    window.scrollTo(0, 200);
    find(document.body, element => element.value === "EndGame").listeners.click();
    zoomedBoard = document.getElementById("playground-id").parentElement;
    assert.equal(zoomedBoard.scrollLeft, 120);
    assert.equal(zoomedBoard.scrollTop, 80);
    assert.equal(window.scrollY, 200);
    find(document.body, element => element.value === "EndGameNo").listeners.click();
    zoomedBoard = document.getElementById("playground-id").parentElement;
    assert.equal(zoomedBoard.scrollLeft, 120);
    assert.equal(zoomedBoard.scrollTop, 80);
    find(document.body, element => element.textContent === "Zoom board").listeners.click();
});
