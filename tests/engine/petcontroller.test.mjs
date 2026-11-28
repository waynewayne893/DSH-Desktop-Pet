import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPetController, resolveTransition } from '../../src/pet-engine/petcontroller.js';
import { createAtlasLayout } from '../../src/shared/atlas.js';

// Real manifests' states tables (identical to asuka-school / asuka-work / placeholder)
const STATES = {
  fallback: { row: 0, loop: true },
  idle: { row: 0, loop: true },
  moving: { row: 1, loop: true, flipForLeft: true },
  waving: { row: 3, loop: false, repeat: 3 },
  jumping: { row: 4, loop: false, repeat: 3 },
  error: { row: 5, loop: false, repeat: 3 },
  waiting: { row: 6, loop: true },
  working: { row: 7, loop: true },
  review: { row: 8, loop: false, repeat: 3 },
  gaze: { rows: [9, 10], driver: 'pointer', sectorDegrees: 22.5 },
};
const FRAMES_PER_ROW = [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8];

function packs() {
  return ['asuka-school', 'asuka-work', 'placeholder'].map((packId) => ({
    packId,
    characterId: packId.startsWith('asuka') ? 'asuka' : 'placeholder',
    manifest: { states: STATES },
    layout: createAtlasLayout({ framesPerRow: FRAMES_PER_ROW }),
  }));
}

const SNAP = (state) => ({ protocolVersion: 'dsh-desktop-pet-state/v1', state, source: 'REAL', updatedAt: '2026-11-27T00:00:00Z' });

function controller(initial = 'asuka-school') {
  return createPetController({ packs: packs(), initialPackId: initial });
}

test('F01 init: idle base on school pack, machine bound to pack states', () => {
  const c = controller();
  assert.equal(c.activePackId, 'asuka-school');
  assert.equal(c.machine.currentFrame().state, 'idle');
  assert.equal(c.machine.currentFrame().row, 0);
});

test('F01 DSH WORKING switches to work pack AND machine keeps working base (not idle)', () => {
  const c = controller();
  const r = c.applyDshState(SNAP('WORKING'));
  assert.equal(r.packSwitched, true);
  assert.equal(c.activePackId, 'asuka-work');
  const f = c.machine.currentFrame();
  assert.equal(f.state, 'working');
  assert.equal(f.row, 7);
});

test('F01 manual costume switch mid-work honors user AND preserves working animation', () => {
  const c = controller();
  c.applyDshState(SNAP('WORKING'));
  const r = c.setManualForm('asuka-school');
  assert.equal(r.switched, true);
  assert.equal(c.activePackId, 'asuka-school');
  const f = c.machine.currentFrame();
  assert.equal(f.state, 'working'); // GOAL-01 defect: this was reset to idle
  assert.equal(f.row, 7);
});

test('F01 repeated WORKING polls do not flip the manually chosen form back', () => {
  const c = controller();
  c.applyDshState(SNAP('WORKING'));
  c.setManualForm('asuka-school');
  for (let i = 0; i < 5; i++) {
    const r = c.applyDshState(SNAP('WORKING'));
    assert.equal(r.packSwitched, false, `flip-flop on poll ${i}`);
  }
  assert.equal(c.activePackId, 'asuka-school');
});

test('F01 working edge off restores idle; next working edge re-syncs auto form', () => {
  const c = controller();
  c.applyDshState(SNAP('WORKING')); // -> work pack
  c.setManualForm('asuka-school'); // manual mid-work
  c.applyDshState(SNAP('IDLE')); // edge on->off: idle base, school stays (already manual)
  assert.equal(c.machine.currentFrame().state, 'idle');
  const r = c.applyDshState(SNAP('WORKING')); // edge off->on: auto rule re-syncs to work pack
  assert.equal(r.packSwitched, true);
  assert.equal(c.activePackId, 'asuka-work');
  assert.equal(c.machine.currentFrame().state, 'working');
});

test('F01 ERROR during work: transient error plays, then base returns per transition table', () => {
  const c = controller();
  c.applyDshState(SNAP('WORKING'));
  const r = c.applyDshState(SNAP('ERROR'));
  assert.equal(r.animDesire.transientKey, 'error');
  assert.equal(c.machine.currentFrame().state, 'error');
  assert.equal(c.machine.currentFrame().row, 5);
  assert.equal(c.dshWorking, false); // error clears working class -> form edge back to school
  assert.equal(c.activePackId, 'asuka-school');
});

test('F01 transient survives a costume switch (new machine re-seeds the transient)', () => {
  const c = controller();
  c.applyDshState(SNAP('ERROR')); // transient error on school
  assert.equal(c.machine.isTransient, true);
  const r = c.setManualForm('asuka-work');
  assert.equal(r.switched, true);
  assert.equal(c.machine.isTransient, true, 'transient lost across pack switch');
  assert.equal(c.machine.currentFrame().state, 'error');
});

test('F01 WAITING_APPROVAL: waiting base, working class retained (no form edge)', () => {
  const c = controller();
  c.applyDshState(SNAP('WORKING'));
  const before = c.activePackId;
  const r = c.applyDshState(SNAP('WAITING_APPROVAL'));
  assert.equal(r.packSwitched, false);
  assert.equal(c.machine.currentFrame().state, 'waiting');
  assert.equal(c.machine.currentFrame().row, 6);
  assert.equal(c.dshWorking, true);
  assert.equal(c.activePackId, before);
});

test('F01 SUCCESS: review transient then idle; end restores auto form', () => {
  const c = controller();
  c.applyDshState(SNAP('WORKING'));
  c.applyDshState(SNAP('SUCCESS'));
  assert.equal(c.machine.currentFrame().state, 'review');
  assert.equal(c.machine.currentFrame().row, 8);
  assert.equal(c.dshWorking, false);
  assert.equal(c.activePackId, 'asuka-school'); // end of work -> school restored
});

test('F01 local action overlays current base; subsequent DSH poll keeps base', () => {
  const c = controller();
  c.applyDshState(SNAP('WORKING'));
  c.applyLocalAction('waving');
  assert.equal(c.machine.currentFrame().state, 'waving');
  c.applyDshState(SNAP('WORKING'));
  const f = c.machine.currentFrame();
  assert.ok(['waving', 'working'].includes(f.state)); // waving plays out (12 ticks), base working behind it
});

test('F01 single-form character has no auto form switching', () => {
  const c = createPetController({
    packs: packs().filter((p) => p.packId === 'placeholder'),
    initialPackId: 'placeholder',
  });
  const r = c.applyDshState(SNAP('WORKING'));
  assert.equal(r.packSwitched, false);
  assert.equal(c.activePackId, 'placeholder');
  assert.equal(c.machine.currentFrame().state, 'working');
});

test('F01 pause state persists across costume switches', () => {
  const c = controller();
  c.setPaused(true);
  c.applyDshState(SNAP('WORKING'));
  assert.equal(c.machine.paused, true);
  c.setManualForm('asuka-school');
  assert.equal(c.machine.paused, true);
});

test('F01 unknown pack rejected; unknown DSH state degrades to idle without crash', () => {
  const c = controller();
  const r = c.setManualForm('nope');
  assert.equal(r.switched, false);
  const s = c.applyDshState({ state: 'WARP_DRIVE' });
  assert.equal(s.animDesire.base, 'idle');
  assert.equal(c.machine.currentFrame().state, 'idle');
});

test('F01 transition table covers all ten protocol states', () => {
  for (const s of ['IDLE', 'THINKING', 'WORKING', 'TOOL_CALLING', 'WAITING_APPROVAL', 'SUCCESS', 'ERROR', 'SLEEPING', 'USER_INTERACTION', 'UNAVAILABLE']) {
    const t = resolveTransition(s);
    assert.ok(typeof t.base === 'string' && typeof t.working === 'boolean', s);
  }
  assert.equal(resolveTransition('WARP').base, 'idle');
});

// ---------- GOAL-03 M1 / G02-F03 regressions ----------

test('G02-F03: finished transient clears from the desire slot (no replay on costume switch)', () => {
  const c = controller();
  c.applyLocalAction('waving'); // 4 frames x 3 plays = 12 ticks
  for (let i = 0; i < 12; i++) c.tick();
  assert.equal(c.animDesire.transientKey, null, 'transient must clear when playback ends');
  const r = c.setManualForm('asuka-work');
  assert.equal(r.switched, true);
  assert.equal(c.machine.isTransient, false, 'costume switch must not replay a finished action');
  assert.equal(c.machine.currentFrame().state, 'idle');
});

test('G02-F03: in-progress transient is preserved across costume switch, then cleared at end', () => {
  const c = controller();
  c.applyLocalAction('jumping'); // 5 frames x 3
  c.tick();
  c.setManualForm('asuka-work');
  assert.equal(c.machine.isTransient, true, 'in-flight transient keeps playing after switch');
  assert.equal(c.machine.currentFrame().state, 'jumping');
  for (let i = 0; i < 20; i++) c.tick();
  assert.equal(c.animDesire.transientKey, null);
  assert.equal(c.machine.currentFrame().state, 'idle');
});

test('G02-F03: DSH transition overrides a local transient in progress (documented priority)', () => {
  const c = controller();
  c.applyLocalAction('waving');
  c.applyDshState(SNAP('WORKING'));
  assert.equal(c.animDesire.base, 'working');
  assert.equal(c.animDesire.transientKey, null, 'DSH transition supersedes local transient');
});

test('G02-F03: error transient via DSH also clears when finished', () => {
  const c = controller();
  c.applyDshState(SNAP('ERROR')); // row5 x3 = 24 ticks
  assert.equal(c.animDesire.transientKey, 'error');
  for (let i = 0; i < 24; i++) c.tick();
  assert.equal(c.animDesire.transientKey, null);
  assert.equal(c.machine.currentFrame().state, 'idle');
});

// ---------- GOAL-REI-01 DUAL-PACK-HOTFIX: T1 identity + T2 direction regressions ----------

const REI_STATES = JSON.parse(JSON.stringify(STATES));
REI_STATES.movingLeft = { row: 2, loop: true }; // real left-walk frames (Rei)

function dualPacks() {
  return [
    { packId: 'asuka-school', characterId: 'asuka', characterLabel: '明日香', formLabel: '校服', isWorkForm: false, manifest: { states: STATES }, layout: createAtlasLayout() },
    { packId: 'asuka-work', characterId: 'asuka', characterLabel: '明日香', formLabel: '白色战斗服', isWorkForm: true, manifest: { states: STATES }, layout: createAtlasLayout() },
    { packId: 'rei-school', characterId: 'rei', characterLabel: '绫波丽', formLabel: '校服', isWorkForm: false, manifest: { states: REI_STATES }, layout: createAtlasLayout() },
    { packId: 'rei-white', characterId: 'rei', characterLabel: '绫波丽', formLabel: '白色战斗服', isWorkForm: true, manifest: { states: REI_STATES }, layout: createAtlasLayout() },
    { packId: 'rei-black', characterId: 'rei', characterLabel: '绫波丽', formLabel: '黑色战斗服', isWorkForm: true, manifest: { states: REI_STATES }, layout: createAtlasLayout() },
  ];
}

test('T1: five-form registry — character identity grouping (asuka/rei)', () => {
  const c = createPetController({ packs: dualPacks(), initialPackId: 'asuka-school' });
  assert.equal(c.activePackId, 'asuka-school');
  const seen = new Set();
  for (const id of ['rei-school', 'rei-white', 'rei-black', 'asuka-work']) {
    c.setManualForm(id);
    seen.add(c.activePackId);
  }
  assert.equal(seen.size, 4); // all five forms reachable (four switches)
});

test('T1: Rei work-form preference — default white, user preference black honored', () => {
  const c = createPetController({ packs: dualPacks(), initialPackId: 'rei-school' });
  c.applyDshState(SNAP('WORKING')); // working edge -> auto work form
  assert.equal(c.activePackId, 'rei-white', 'default work form = first declared work form (white)');
  c.applyDshState(SNAP('IDLE'));
  c.setWorkFormPreference('rei-black'); // user prefers black
  c.applyDshState(SNAP('WORKING'));
  assert.equal(c.activePackId, 'rei-black', 'user work-form preference honored');
  c.applyDshState(SNAP('IDLE'));
  assert.equal(c.activePackId, 'rei-school', 'end of work -> school restored');
});

test('T1: working state preserved across cross-character switches (dual)', () => {
  const c = createPetController({ packs: dualPacks(), initialPackId: 'asuka-school' });
  c.applyDshState(SNAP('WORKING'));
  c.setManualForm('rei-school'); // cross-character switch mid-work
  assert.equal(c.machine.currentFrame().state, 'working');
  c.applyDshState(SNAP('WORKING')); // repeat poll must not fight the manual choice
  assert.equal(c.activePackId, 'rei-school');
  assert.equal(c.machine.currentFrame().state, 'working');
});

test('T1: restart restore — controller rebuilt from persisted formId keeps character', () => {
  // simulate restart: fresh controller with the persisted formId
  const c = createPetController({ packs: dualPacks(), initialPackId: 'rei-white' });
  assert.equal(c.activePackId, 'rei-white');
  assert.equal(c.machine.currentFrame().state, 'idle');
});

test('T2: Rei real left-walk frames used on explicit left direction (no mirror)', () => {
  const c = createPetController({ packs: dualPacks(), initialPackId: 'rei-school' });
  c.machine.setBase('moving');
  c.machine.setMoveDirection('left');
  const f = c.machine.currentFrame();
  assert.equal(f.row, 2, 'real left-walk row (movingLeft)');
  assert.equal(f.flip, false, 'real frames need no mirror');
  c.machine.setMoveDirection('right');
  assert.equal(c.machine.currentFrame().row, 1, 'right uses running-right row');
  assert.equal(c.machine.currentFrame().flip, false);
});

test('T2: Asuka (no movingLeft row) mirrors on explicit left', () => {
  const c = controller(); // asuka-only packs (no movingLeft def)
  c.machine.setBase('moving');
  c.machine.setMoveDirection('left');
  const f = c.machine.currentFrame();
  assert.equal(f.flip, true, 'legacy mirror mechanism retained');
  c.machine.setMoveDirection('right');
  assert.equal(c.machine.currentFrame().flip, false);
});

test('T1: single-form Rei (school only) keeps form during work — not a failure', () => {
  const c = createPetController({
    packs: dualPacks().filter((p) => p.packId === 'rei-school'),
    initialPackId: 'rei-school',
  });
  const r = c.applyDshState(SNAP('WORKING'));
  assert.equal(r.packSwitched, false);
  assert.equal(c.activePackId, 'rei-school');
  assert.equal(c.machine.currentFrame().state, 'working'); // work animation plays in current form
});
