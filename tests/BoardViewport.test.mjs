import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "vite";

let server;
let preserveBoardViewport;

before(async () => {
    server = await createServer({ server: { middlewareMode: true, hmr: { server: createHttpServer() } }, appType: "custom" });
    ({ preserveBoardViewport } = await server.ssrLoadModule("/BoardViewport.ts"));
});

after(async () => {
    await server.close();
});

test("preserves board and page scroll positions when a zoomed board is replaced", () => {
    let board = { scrollLeft: 120, scrollTop: 80 };
    const calls = [];
    globalThis.document = { querySelector: () => board };
    globalThis.window = { scrollX: 4, scrollY: 210, scrollTo: (...args) => calls.push(args) };
    try {
        preserveBoardViewport(() => {
            board = { scrollLeft: 0, scrollTop: 0 };
        });
        assert.deepEqual(board, { scrollLeft: 120, scrollTop: 80 });
        assert.deepEqual(calls, [[{ left: 4, top: 210, behavior: "instant" }]]);
    } finally {
        delete globalThis.document;
        delete globalThis.window;
    }
});

test("does not restore scrolling when entering or leaving a zoomed board", () => {
    let board = null;
    const calls = [];
    globalThis.document = { querySelector: () => board };
    globalThis.window = { scrollX: 0, scrollY: 10, scrollTo: (...args) => calls.push(args) };
    try {
        preserveBoardViewport(() => {
            board = { scrollLeft: 0, scrollTop: 0 };
        });
        assert.deepEqual(board, { scrollLeft: 0, scrollTop: 0 });
        preserveBoardViewport(() => {
            board = null;
        });
        assert.deepEqual(calls, []);
    } finally {
        delete globalThis.document;
        delete globalThis.window;
    }
});
