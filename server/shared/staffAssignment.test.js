import test from 'node:test';
import assert from 'node:assert/strict';
import { pickNextRoundRobinStaff, sortStaffDeterministically } from './staffAssignment.js';

const baseTime = new Date('2026-01-01T00:00:00.000Z');
const staff = Array.from({ length: 12 }, (_, idx) => ({
  _id: `id-${idx + 1}`,
  name: `Captain ${idx + 1}`,
  email: `captain${String(idx + 1).padStart(2, '0')}.ops@dtdc.demo`,
  role: 'staff',
  isActive: true,
  createdAt: new Date(baseTime.getTime() + idx * 1000),
}));

test('pickNextRoundRobinStaff assigns strictly one after another and wraps around', () => {
  const assigned = [];
  for (let seq = 1; seq <= 14; seq++) {
    assigned.push(pickNextRoundRobinStaff(staff, seq)?.email);
  }
  assert.deepEqual(assigned.slice(0, 12), staff.map((s) => s.email));
  assert.equal(assigned[12], staff[0].email);
  assert.equal(assigned[13], staff[1].email);
});

test('pickNextRoundRobinStaff skips inactive staff and non-staff accounts', () => {
  const mixed = [
    { _id: 'a', email: 'a@dtdc.demo', role: 'admin', isActive: true, createdAt: baseTime },
    { _id: 'b', email: 'b.ops@dtdc.demo', role: 'staff', isActive: false, createdAt: baseTime },
    { _id: 'c', email: 'c.ops@dtdc.demo', role: 'staff', isActive: true, createdAt: baseTime },
    { _id: 'd', email: 'd.ops@dtdc.demo', role: 'staff', isActive: true, createdAt: baseTime },
  ];
  assert.equal(pickNextRoundRobinStaff(mixed, 1)?.email, 'c.ops@dtdc.demo');
  assert.equal(pickNextRoundRobinStaff(mixed, 2)?.email, 'd.ops@dtdc.demo');
  assert.equal(pickNextRoundRobinStaff(mixed, 3)?.email, 'c.ops@dtdc.demo');
});

test('pickNextRoundRobinStaff returns null when no active staff exist', () => {
  assert.equal(pickNextRoundRobinStaff([], 1), null);
  assert.equal(
    pickNextRoundRobinStaff([{ _id: 'x', role: 'staff', isActive: false }], 1),
    null
  );
});

test('sortStaffDeterministically breaks identical timestamp ties consistently by email', () => {
  const tied = [
    { _id: '2', email: 'zara.ops@dtdc.demo', role: 'staff', isActive: true, createdAt: baseTime },
    { _id: '1', email: 'anita.ops@dtdc.demo', role: 'staff', isActive: true, createdAt: baseTime },
  ];
  const sorted = sortStaffDeterministically(tied);
  assert.deepEqual(
    sorted.map((s) => s.email),
    ['anita.ops@dtdc.demo', 'zara.ops@dtdc.demo']
  );
});
