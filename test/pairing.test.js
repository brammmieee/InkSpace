import test from "node:test";
import assert from "node:assert/strict";
import { privatePeers } from "../server/pairing.js";

test("pairing requires an assigned private IPv4 address and on-link peer", () => {
  const peers = (address, prefix = 24, internal = false) =>
    privatePeers(address, {
      example: [{ address, cidr: `${address}/${prefix}`, internal }],
    });
  assert.equal(privatePeers("10.0.0.1", {}), null);
  assert.equal(peers("0.0.0.0"), null);
  assert.equal(peers("203.0.113.1"), null);
  assert.equal(peers("10.0.0.1", 8), null);
  assert.equal(peers("10.0.0.1", 24, true), null);
  const lan = peers("10.0.0.1", 26);
  assert(lan.check("10.0.0.2"));
  assert(!lan.check("10.0.0.66"));
  assert(!lan.check("203.0.113.1"));
  assert(peers("100.64.0.1").check("100.64.0.2"));
});
