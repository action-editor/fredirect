// node workers/link-proxy/test.mjs
import assert from "node:assert/strict";
import { route } from "./src/index.js";
const fwd = "fwd.fredirect.com";
assert.deepEqual(route(new URL("https://me.fredirect.com/sale"), fwd), { linkHost: "me.fredirect.com", path: "/sale", prefix: "" });
assert.deepEqual(route(new URL("https://fwd.fredirect.com/go.Example.com/sale"), fwd), { linkHost: "go.example.com", path: "/sale", prefix: "/go.example.com" });
assert.deepEqual(route(new URL("https://fwd.fredirect.com/go.example.com"), fwd), { linkHost: "go.example.com", path: "/", prefix: "/go.example.com" });
assert.deepEqual(route(new URL("https://fwd.fredirect.com/api/x"), fwd), { linkHost: fwd, path: "/api/x", prefix: "" });
console.log("link-proxy route ok");
