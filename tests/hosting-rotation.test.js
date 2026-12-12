"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { getEligibleHosts, selectNextHost } = require("../server/hosting-rotation");

test("the randomized cycle selects each registered member once before restarting", () => {
  const members = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const selectedIds = [];

  for (let turn = 0; turn < members.length; turn += 1) {
    const draw = selectNextHost(members, selectedIds, () => 0);
    assert.equal(draw.startsNewCycle, false);
    selectedIds.push(draw.member.id);
  }

  assert.deepEqual(selectedIds, [1, 2, 3]);
  const nextCycle = selectNextHost(members, selectedIds, () => 0);
  assert.equal(nextCycle.startsNewCycle, true);
  assert.equal(nextCycle.member.id, 1);
});

test("a newly registered member can be selected before the current cycle restarts", () => {
  const members = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const draw = selectNextHost(members, [1, 2], () => 0);

  assert.equal(draw.startsNewCycle, false);
  assert.equal(draw.member.id, 3);
});

test("manual designation is limited to members who have not hosted in the current cycle", () => {
  const members = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const eligible = getEligibleHosts(members, [1, 3]);

  assert.equal(eligible.startsNewCycle, false);
  assert.deepEqual(eligible.members.map((member) => member.id), [2]);
});

test("all members become eligible after the current cycle has completed", () => {
  const members = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const eligible = getEligibleHosts(members, [1, 2, 3]);

  assert.equal(eligible.startsNewCycle, true);
  assert.deepEqual(eligible.members, members);
});
