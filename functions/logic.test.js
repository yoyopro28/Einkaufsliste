import { test } from "node:test";
import assert from "node:assert/strict";
import { digest, equal, randomToken, tokenFormat, validVerifier, validChallenge, validId, signRequest, readRequest, normalizeItems, entryFor } from "./logic.js";
test("opaque tokens and PKCE", () => {
  const v = randomToken();
  assert.ok(tokenFormat(v)); assert.ok(validVerifier(v));
  assert.ok(validChallenge(digest(v))); assert.ok(equal(v,v)); assert.ok(!equal(v,randomToken()));
});
test("authorization request signature and expiry", () => {
  const p = { exp: 1000, state: "state", challenge: "challenge" };
  const t = signRequest(p,"secret");
  assert.deepEqual(readRequest(t,"secret",999),p);
  assert.throws(() => readRequest(t,"different",999));
  assert.throws(() => readRequest(t,"secret",1000));
});
test("normalize and validate shopping inputs", () => {
  assert.deepEqual(normalizeItems([" Ingwer ","ingwer","  rote   Chili "]),["Ingwer","rote Chili"]);
  assert.throws(() => normalizeItems([" "])); assert.throws(() => normalizeItems(Array(31).fill("a")));
  assert.ok(validId("-abc_123")); assert.ok(!validId("../todos"));
});
test("compatible frontend entry", () => {
  const u = { uid: "u", email: "u@example.com", displayName: "User" };
  const e = entryFor("Ingwer",u,true,0);
  assert.equal(e.uid,"u"); assert.equal(e.text,"Ingwer"); assert.equal(e.createdAt,0); assert.equal(e.done,false);
  assert.ok(!("done" in entryFor("Ingwer",u,false,0)));
});
