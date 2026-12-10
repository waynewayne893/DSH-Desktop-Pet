/**
 * Multi-agent status aggregation (GOAL-02 F07).
 *
 * Real host payloads (STATIC evidence from the DSH app bundle API catalog):
 *   'agent/status'   { agent, status: 'idle'|'running' }   @mode emit
 *   'agent/error'    { agent, error }
 *   'agent/created'  { agent }
 *   'agent/disposed' { agent }
 *   'approval/request' — permission requests (payload shape not agent-tagged;
 *                        treated as a GLOBAL timed overlay — limitation recorded).
 *
 * Agent identity: payload.agent.id is used as the aggregation key because the
 * host itself addresses agents by id. When an event carries no usable id, the
 * event is folded into the single bucket 'unidentified' — we never fabricate
 * identity fields.
 *
 * Priority (F07): ERROR > WAITING_APPROVAL > WORKING > IDLE / UNAVAILABLE.
 * Error/approval overlays decay after their TTL so a long-past fault does not
 * pin the pet forever.
 *
 * Pure module — unit-tested with node --test.
 */

export const UNIDENTIFIED = 'unidentified';

export function createAgentAggregator({
  clock = () => Date.now(),
  errorTtlMs = 120000,
  approvalTtlMs = 600000,
} = {}) {
  const agents = new Map(); // id -> { status: 'idle'|'running', updatedAt }
  let lastErrorAt = 0;
  let lastApprovalAt = 0;

  function keyOf(agent) {
    if (agent && agent.id !== undefined && agent.id !== null && String(agent.id).length > 0) return String(agent.id);
    return UNIDENTIFIED; // counted, never invented
  }

  return {
    get agentCount() { return agents.size; },
    get agents() { return Object.fromEntries([...agents.entries()].map(([k, v]) => [k, v.status])); },

    onAgentStatus({ agent, status } = {}) {
      if (status !== 'idle' && status !== 'running') return null; // unknown status ignored
      const key = keyOf(agent);
      agents.set(key, { status, updatedAt: clock() });
      return this.aggregate();
    },

    onAgentCreated({ agent } = {}) {
      const key = keyOf(agent);
      if (!agents.has(key)) agents.set(key, { status: 'idle', updatedAt: clock() });
      return this.aggregate();
    },

    onAgentDisposed({ agent } = {}) {
      const key = keyOf(agent);
      agents.delete(key);
      return this.aggregate();
    },

    onAgentError() {
      lastErrorAt = clock();
      return this.aggregate();
    },

    onApprovalRequest() {
      lastApprovalAt = clock();
      return this.aggregate();
    },

    /** Protocol state from the aggregate, with explicit priority rules. */
    aggregate() {
      const now = clock();
      let running = 0;
      let idle = 0;
      for (const a of agents.values()) {
        if (a.status === 'running') running += 1;
        else idle += 1;
      }
      let state;
      let note;
      if (lastErrorAt > 0 && now - lastErrorAt < errorTtlMs) {
        state = 'ERROR';
        note = 'agent/error overlay';
      } else if (lastApprovalAt > 0 && now - lastApprovalAt < approvalTtlMs) {
        state = 'WAITING_APPROVAL';
        note = 'approval/request overlay';
      } else if (running > 0) {
        state = 'WORKING';
        note = `${running}/${running + idle} agent(s) running`;
      } else if (agents.size > 0 && idle > 0) {
        state = 'IDLE';
        note = `${idle} agent(s) idle`;
      } else {
        state = 'UNAVAILABLE';
        note = 'no live agents observed';
      }
      return { state, note, running, idle, total: agents.size };
    },
  };
}
