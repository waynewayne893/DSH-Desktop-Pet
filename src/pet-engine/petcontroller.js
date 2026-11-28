/**
 * PetController (GOAL-02 F01) — owns the DECOUPLED costume/animation state.
 *
 * GOAL-01 defect fixed here: switching packs used to rebuild the animation
 * machine and hard-reset it to idle, clobbering a just-applied working base or
 * an in-flight transient animation. Now the controller keeps the *desired*
 * animation state (base + transient) in an independent slot and re-applies it
 * to whatever machine/pack is currently loaded, so:
 *   - costume (pack) and animation state are managed independently,
 *   - after any costume switch the correct animation resumes,
 *   - the work costume is held stable for the whole DSH working period,
 *   - waiting/error/success/end transitions are explicit (see TRANSITIONS),
 *   - manual form choice wins immediately; the auto rule re-syncs only on the
 *     next DSH working *edge* (no per-poll flip-flop fighting the user).
 *
 * Pure module (real anim machines from src/shared/anim.js) — integration-tested.
 */
import { createAnimMachine } from '../shared/anim.js';

// DSH protocol state -> { base, working } (F01 explicit transition table).
// ERROR/SUCCESS are transient overlays; waiting is a working-class base.
export const DSH_TRANSITIONS = Object.freeze({
  IDLE: { base: 'idle', working: false, transient: null },
  THINKING: { base: 'working', working: true, transient: null },
  WORKING: { base: 'working', working: true, transient: null },
  TOOL_CALLING: { base: 'working', working: true, transient: null },
  WAITING_APPROVAL: { base: 'waiting', working: true, transient: null },
  SUCCESS: { base: 'idle', working: false, transient: 'review' },
  ERROR: { base: 'idle', working: false, transient: 'error' },
  SLEEPING: { base: 'idle', working: false, transient: null },
  USER_INTERACTION: { base: 'idle', working: false, transient: null },
  UNAVAILABLE: { base: 'idle', working: false, transient: null },
});

export function resolveTransition(state) {
  return DSH_TRANSITIONS[state] ?? { base: 'idle', working: false, transient: null }; // unknown -> safe fallback
}

export function createPetController({ packs, initialPackId, machineFactory = createAnimMachine, log = () => {} } = {}) {
  if (!Array.isArray(packs) || packs.length === 0) throw new Error('packs required');
  const byId = new Map(packs.map((p) => [p.packId, p]));

  let activePackId = byId.has(initialPackId) ? initialPackId : packs[0].packId;
  // desired animation state — independent slot, survives costume switches (F01)
  let animDesire = { base: 'idle', transientKey: null };
  let paused = false;
  let dshWorking = false;      // last auto-rule working flag
  let manualFormId = activePackId; // last explicit user choice
  const workFormPreference = {}; // characterId -> preferred work packId (T1, default: first declared work form)
  let machine = null;

  function buildMachine(pack) {
    const m = machineFactory({ states: pack.manifest.states, layout: pack.layout });
    m.setBase(animDesire.base);
    m.setPaused(paused);
    if (animDesire.transientKey) m.playOnce(animDesire.transientKey);
    return m;
  }

  function switchPack(packId, reason) {
    const pack = byId.get(packId);
    if (!pack) return { switched: false, reason: 'unknown-pack' };
    if (packId === activePackId) return { switched: false, reason: 'already-active' };
    activePackId = packId;
    machine = buildMachine(pack); // re-applies animDesire + paused (F01 fix)
    log.write?.('controller-pack-switch', { packId, reason });
    return { switched: true, pack };
  }

  machine = buildMachine(byId.get(activePackId));

  function applyAnimToMachine() {
    if (!machine) return;
    machine.setBase(animDesire.base);
    if (animDesire.transientKey) machine.playOnce(animDesire.transientKey);
  }

  /**
   * F03: advance the active machine AND keep the desire slot in sync — a
   * finished transient is cleared so a later costume switch cannot replay an
   * already-finished action. Priority (documented rule): a fresh DSH state
   * transition overwrites the desire slot (incl. any local transient in
   * progress); gaze stays a machine-internal base-idle layer; manual actions
   * set the transient desire and are cleared here exactly when playback ends.
   */
  function tick() {
    if (!machine) return null;
    const out = machine.tick();
    if (animDesire.transientKey && !machine.isTransient) {
      animDesire.transientKey = null; // playback finished — never re-triggered by a costume switch
    }
    return out;
  }

  const controller = {
    get activePackId() { return activePackId; },
    get machine() { return machine; },
    get animDesire() { return { ...animDesire }; },
    get dshWorking() { return dshWorking; },
    get paused() { return paused; },
    get manualFormId() { return manualFormId; },

    tick, // F03: single scheduler entry — advances machine + syncs transient residue

    setPaused(p) {
      if (typeof p !== 'boolean') return;
      paused = p;
      machine?.setPaused(paused);
    },

    /** Manual costume switch: honored immediately, machine keeps current animation (F01). */
    setManualForm(packId) {
      manualFormId = packId;
      const res = switchPack(packId, 'manual');
      if (!res.switched) return { ...res, packId: activePackId };
      return { switched: true, packId: activePackId, pack: res.pack };
    },

    /** Local transient action (tray/click): waving/jumping over current base. */
    applyLocalAction(name) {
      animDesire = { base: animDesire.base, transientKey: name };
      machine?.playOnce(name);
      return animDesire;
    },

    /**
     * DSH state input (F01 transition table). Order of operations:
     * 1. resolve transition -> new animDesire (+ working flag)
     * 2. apply animation to the CURRENT machine first
     * 3. then evaluate the costume rule — on working EDGES only, so a manual
     *    choice made mid-work is not fought by every subsequent poll.
     */
    applyDshState(snapshot) {
      const state = snapshot && typeof snapshot.state === 'string' ? snapshot.state : 'UNAVAILABLE';
      const t = resolveTransition(state);
      const workingEdge = t.working !== dshWorking;
      animDesire = { base: t.base, transientKey: t.transient };
      applyAnimToMachine();

      let packSwitch = null;
      if (workingEdge) {
        dshWorking = t.working;
        const desired = controller.resolveAutoForm();
        if (desired && desired !== activePackId) {
          packSwitch = switchPack(desired, `dsh-working-${dshWorking ? 'on' : 'off'}`);
        }
      }
      // ERROR/SUCCESS style overlays must re-arm if a pack switch rebuilt the machine
      if (packSwitch?.switched) applyAnimToMachine();
      return { state, animDesire: { ...animDesire }, packSwitched: packSwitch?.switched === true, packId: activePackId };
    },

    /** Auto costume rule (T1): working-class states use the character's work form
     *  (declared via manifest.character.workForm, preference via setWorkFormPreference),
     *  otherwise the school/default form. Single-form characters: no auto switching. */
    resolveAutoForm() {
      const forms = packs.filter((p) => p.characterId === byId.get(activePackId).characterId);
      const hasSchool = forms.find((p) => p.isWorkForm === false) ?? forms.find((p) => !p.isWorkForm && /school|校服|default/.test(p.packId)) ?? forms.find((p) => !p.isWorkForm);
      // T1: user work-form preference wins; default = first declared work form
      const prefId = workFormPreference[byId.get(activePackId).characterId];
      const hasWork = (prefId && forms.find((p) => p.packId === prefId && p.isWorkForm)) ?? forms.find((p) => p.isWorkForm === true) ?? forms.find((p) => p.isWorkForm !== false && /work|战斗/.test(p.packId));
      if (!hasSchool || !hasWork) return null; // single-form character: no auto switching
      return dshWorking ? hasWork.packId : hasSchool.packId;
    },

    /** T1: user work-form preference per character (persisted by the caller). */
    setWorkFormPreference(packId) {
      const pack = byId.get(packId);
      if (!pack) return false;
      workFormPreference[pack.characterId] = pack.packId;
      return true;
    },
    getWorkFormPreference(characterId) {
      return workFormPreference[characterId] ?? null;
    },
    /** T1: snapshot for persistence (caller merges into settings.workFormPref). */
    exportWorkFormPreference() {
      return { ...workFormPreference };
    },
  };

  return controller;
}
