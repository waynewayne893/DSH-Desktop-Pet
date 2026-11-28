import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAgentAggregator, UNIDENTIFIED } from '../../src/plugin/src/agents.js';

const A = { id: 'agent-a' };
const B = { id: 'agent-b' };

test('F07 scenario 1: Agent A working, Agent B idle -> WORKING', () => {
  const agg = createAgentAggregator();
  agg.onAgentStatus({ agent: A, status: 'running' });
  agg.onAgentStatus({ agent: B, status: 'idle' });
  const s = agg.aggregate();
  assert.equal(s.state, 'WORKING');
  assert.equal(s.running, 1);
  assert.equal(s.idle, 1);
});

test('F07 scenario 2: both agents working -> WORKING', () => {
  const agg = createAgentAggregator();
  agg.onAgentStatus({ agent: A, status: 'running' });
  agg.onAgentStatus({ agent: B, status: 'running' });
  assert.equal(agg.aggregate().state, 'WORKING');
});

test('F07 scenario 3: A ends while B keeps working -> stays WORKING; both end -> IDLE', () => {
  const agg = createAgentAggregator();
  agg.onAgentStatus({ agent: A, status: 'running' });
  agg.onAgentStatus({ agent: B, status: 'running' });
  agg.onAgentStatus({ agent: A, status: 'idle' });
  assert.equal(agg.aggregate().state, 'WORKING'); // B still running
  agg.onAgentStatus({ agent: B, status: 'idle' });
  const s = agg.aggregate();
  assert.equal(s.state, 'IDLE');
  assert.equal(s.running, 0);
});

test('F07 scenario 4: approval waits and errors take priority (error > approval > working)', () => {
  const agg = createAgentAggregator({ clock: () => 1000 });
  agg.onAgentStatus({ agent: A, status: 'running' });
  agg.onApprovalRequest();
  assert.equal(agg.aggregate().state, 'WAITING_APPROVAL'); // approval overrides working
  agg.onAgentError();
  assert.equal(agg.aggregate().state, 'ERROR'); // error overrides approval
});

test('F07 scenario 5: all agents disposed -> UNAVAILABLE (standby)', () => {
  const agg = createAgentAggregator();
  agg.onAgentCreated({ agent: A });
  agg.onAgentStatus({ agent: A, status: 'running' });
  agg.onAgentDisposed({ agent: A });
  const s = agg.aggregate();
  assert.equal(s.state, 'UNAVAILABLE');
  assert.equal(s.total, 0);
});

test('F07: error/approval overlays decay after their TTL', () => {
  let t = 1000;
  const agg = createAgentAggregator({ clock: () => t, errorTtlMs: 1000, approvalTtlMs: 1000 });
  agg.onAgentStatus({ agent: A, status: 'running' });
  agg.onAgentError();
  assert.equal(agg.aggregate().state, 'ERROR');
  t += 1001; // past the TTL
  assert.equal(agg.aggregate().state, 'WORKING'); // back to the underlying working state
  agg.onApprovalRequest();
  assert.equal(agg.aggregate().state, 'WAITING_APPROVAL');
  t += 1001;
  assert.equal(agg.aggregate().state, 'WORKING');
});

test('F07: events without an agent id fold into one unidentified bucket (no fabricated identity)', () => {
  const agg = createAgentAggregator();
  agg.onAgentStatus({ status: 'running' }); // no agent object at all
  agg.onAgentStatus({ agent: {}, status: 'running' }); // no id field
  const s = agg.aggregate();
  assert.equal(s.state, 'WORKING');
  assert.equal(s.total, 1);
  assert.ok(agg.agents[UNIDENTIFIED]);
});

test('F07: unknown status values are ignored; disposed removes the right agent', () => {
  const agg = createAgentAggregator();
  assert.equal(agg.onAgentStatus({ agent: A, status: 'warp' }), null);
  agg.onAgentStatus({ agent: A, status: 'running' });
  agg.onAgentStatus({ agent: B, status: 'idle' });
  agg.onAgentDisposed({ agent: A });
  const s = agg.aggregate();
  assert.equal(s.total, 1);
  assert.equal(s.state, 'IDLE'); // only B left, idle
  assert.ok(!agg.agents['agent-a']);
});
