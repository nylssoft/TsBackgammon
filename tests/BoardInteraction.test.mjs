import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "vite";

let server;
let resolveBoardGesture;

before(async () => {
    server = await createServer({ server: { middlewareMode: true, hmr: { server: createHttpServer() } }, appType: "custom" });
    ({ resolveBoardGesture } = await server.ssrLoadModule("/BoardInteraction.ts"));
});

after(async () => {
    await server.close();
});

const moves = [{ from: 6, to: 4 }, { from: 6, to: 3 }, { from: 8, to: 6 }, { from: 2, to: -2 }];

test("taps select, cancel, change selection, and move to legal destinations", () => {
    assert.deepEqual(resolveBoardGesture(moves, undefined, 6, 6), { selected: 6 });
    assert.deepEqual(resolveBoardGesture(moves, 6, 6, 6), { selected: undefined });
    assert.deepEqual(resolveBoardGesture(moves, 6, 8, 8), { selected: 8 });
    assert.deepEqual(resolveBoardGesture(moves, 6, 4, 4), { selected: undefined, move: moves[0] });
    assert.deepEqual(resolveBoardGesture(moves, 2, -2, -2), { selected: undefined, move: moves[3] });
});

test("a legal destination takes precedence over selecting an occupied point", () => {
    assert.deepEqual(resolveBoardGesture(moves, 8, 6, 6), { selected: undefined, move: moves[2] });
});

test("invalid taps and drags preserve a useful selection", () => {
    assert.deepEqual(resolveBoardGesture(moves, 6, 9, 9), { selected: 6 });
    assert.deepEqual(resolveBoardGesture(moves, 6, undefined, undefined), { selected: 6 });
    assert.deepEqual(resolveBoardGesture(moves, undefined, 6, 9), { selected: 6 });
    assert.deepEqual(resolveBoardGesture(moves, 6, 9, 4), { selected: 6 });
});

test("dragging a movable checker executes only legal moves", () => {
    assert.deepEqual(resolveBoardGesture(moves, undefined, 6, 3), { selected: undefined, move: moves[1] });
    assert.deepEqual(resolveBoardGesture(moves, 8, 6, 4), { selected: undefined, move: moves[0] });
});
