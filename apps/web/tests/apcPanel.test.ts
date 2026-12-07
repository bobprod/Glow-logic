import assert from "node:assert/strict";
import { faderTarget, ccToPercent, ccToMaster, padsInRow, rowLaunchTargets, sceneButtonIndex } from "../src/lib/apcPanel";

const groups = [
  { id: "b", order: 1 },
  { id: "a", order: 0 },
  { id: "c", order: 2 },
];

assert.deepEqual(faderTarget(0, groups), { kind: "group", groupId: "a" });
assert.deepEqual(faderTarget(1, groups), { kind: "group", groupId: "b" });
assert.deepEqual(faderTarget(5, groups), { kind: "none" });
assert.deepEqual(faderTarget(8, groups), { kind: "master" });
assert.deepEqual(faderTarget(-1, groups), { kind: "none" });

assert.equal(ccToPercent(0), 0);
assert.equal(ccToPercent(127), 100);
assert.equal(ccToPercent(200), 100);
assert.equal(ccToMaster(127), 255);
assert.equal(ccToMaster(0), 0);

const pads = [
  { id: 1, page: 0, slot: 0, qlcWidget: 80 },
  { id: 2, page: 0, slot: 7, qlcWidget: 87 },
  { id: 3, page: 0, slot: 8, qlcWidget: 88 },
  { id: 4, page: 1, slot: 0, qlcWidget: 96 },
];
assert.deepEqual(padsInRow(pads, 0).map((p) => p.id), [1, 2]);
assert.deepEqual(padsInRow(pads, 1).map((p) => p.id), [3]);
assert.deepEqual(padsInRow(pads, 2).map((p) => p.id), [4]);
assert.deepEqual(rowLaunchTargets(pads, 0, () => false).map((p) => p.id), [1]);
assert.deepEqual(rowLaunchTargets(pads, 0, (p) => p.id === 2).map((p) => p.id), [2]);
assert.deepEqual(rowLaunchTargets(pads, 7, () => false), []);

assert.equal(sceneButtonIndex(82, 82), 0);
assert.equal(sceneButtonIndex(82, 89), 7);
assert.equal(sceneButtonIndex(82, 90), -1);
console.log("apcPanel tests OK");
