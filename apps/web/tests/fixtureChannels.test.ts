import assert from "node:assert/strict";
import { absChannel, channelRange, fromPercent, toPercent } from "../src/lib/fixtureChannels";
import type { DmxChannel, PatchedFixture } from "../src/types/dmx";

const fixture = { startAddress: 10, start_address: 10 } as PatchedFixture;
const channel = { channel: 3, minVal: 0, maxVal: 200, defaultVal: 0, minValue: 0, maxValue: 200 } as DmxChannel;

assert.equal(absChannel(fixture, channel), 12);
assert.deepEqual(channelRange(channel), { min: 0, max: 200 });
assert.equal(toPercent(100, { min: 0, max: 200 }), 50);
assert.equal(toPercent(5, { min: 5, max: 5 }), 0);
assert.equal(fromPercent(50, { min: 0, max: 200 }), 100);
assert.equal(fromPercent(150, { min: 0, max: 255 }), 255);
assert.equal(fromPercent(-4, { min: 10, max: 20 }), 10);
console.log("fixtureChannels tests OK");
