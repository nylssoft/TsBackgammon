import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let server;
let utils;
let translate;

before(async () => {
    server = await createServer({ server: { middlewareMode: true }, appType: "custom" });
    ({ utils, _T: translate } = await server.ssrLoadModule("/Platform.ts"));
    const values = new Map([["locale", "de-DE"]]);
    const storage = {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
        removeItem: key => values.delete(key),
    };
    globalThis.window = { localStorage: storage, sessionStorage: storage, location: { origin: "http://localhost:8080" } };
    globalThis.document = { documentElement: {} };
});

after(async () => {
    await server.close();
    delete globalThis.window;
    delete globalThis.document;
});

test("loads the saved language and formats translations", async t => {
    const urls = [];
    t.mock.method(globalThis, "fetch", async url => {
        urls.push(url);
        return Response.json(urls.length === 1 ? "/locale/de.json" : { TURN: "Am Zug: {0}" });
    });
    await utils.set_locale();
    assert.deepEqual(urls, ["/api/pwdman/locale/url/de-DE", "http://localhost:8080/locale/de.json"]);
    assert.equal(translate("TURN", "Computer"), "Am Zug: Computer");
    assert.equal(document.documentElement.lang, "de-DE");
});

test("reports API errors to the caller", async t => {
    t.mock.method(globalThis, "fetch", async () => new Response("Unavailable", { status: 503, statusText: "Unavailable" }));
    t.mock.method(console, "error", () => {});
    const message = await new Promise(resolve => utils.fetch_api_call("api/backgammon/model", undefined, () => resolve("unexpected success"), resolve));
    assert.equal(message, "503 Unavailable");
});
