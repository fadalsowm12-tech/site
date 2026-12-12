"use strict";

function getEligibleHosts(members, drawnMemberIds) {
  const drawn = new Set(drawnMemberIds.map(String));
  let candidates = members.filter((member) => !drawn.has(String(member.id)));
  const startsNewCycle = candidates.length === 0;
  if (startsNewCycle) candidates = members;
  return { members: candidates, startsNewCycle };
}

function selectNextHost(members, drawnMemberIds, random = Math.random) {
  const { members: candidates, startsNewCycle } = getEligibleHosts(members, drawnMemberIds);
  if (!candidates.length) return { member: null, startsNewCycle };

  const index = Math.floor(random() * candidates.length);
  return { member: candidates[index], startsNewCycle };
}

module.exports = { getEligibleHosts, selectNextHost };
