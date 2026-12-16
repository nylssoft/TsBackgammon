import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "vite";

class Storage {
    values = new Map();
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(key, String(value)); }
    removeItem(key) { this.values.delete(key); }
}

class Element {
    children = [];
    listeners = {};
    style = {};
    value = "";
    appendChild(child) { this.children.push(child); return child; }
    replaceChildren() { this.children = []; }
    setAttribute(name, value) { this[name] = value; }
    addEventListener(name, handler) { this.listeners[name] = handler; }
    focus() {}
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
    };
    globalThis.document = {
        body: new Element(), createElement: () => new Element(),
        getElementById: id => find(document.body, element => element.id === id),
    };
    globalThis.Image = class {};
});

after(async () => {
    await server.close();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.Image;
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
