import { ShipmentAssignment, SystemCounter, User } from '../models/index.js';
import { pickNextRoundRobinStaff } from '../shared/staffAssignment.js';

export const ROUND_ROBIN_KEY = 'staff_round_robin';

export async function getNextRoundRobinStaff() {
  const activeStaff = await User.find({ role: 'staff', isActive: true })
    .select('_id name email role isActive createdAt')
    .sort({ createdAt: 1, email: 1, _id: 1 })
    .lean();

  if (activeStaff.length === 0) {
    return null;
  }

  const counter = await SystemCounter.findOneAndUpdate(
    { key: ROUND_ROBIN_KEY },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  ).lean();

  return pickNextRoundRobinStaff(activeStaff, counter.seq);
}

export async function assignNextStaffRoundRobin(shipmentId, assignmentStatus = 'Assigned', assignedAt = new Date()) {
  const staffMember = await getNextRoundRobinStaff();
  if (!staffMember) return null;

  await ShipmentAssignment.findOneAndUpdate(
    { shipmentId },
    {
      $set: {
        staffId: staffMember._id,
        assignedAt,
        assignmentStatus,
      },
    },
    { upsert: true, new: true }
  );

  return staffMember;
}

export async function getRoundRobinCounter() {
  const counter = await SystemCounter.findOne({ key: ROUND_ROBIN_KEY }).lean();
  return Number(counter?.seq || 0);
}

export async function ensureCounterAtLeast(minSeq) {
  const current = await SystemCounter.findOne({ key: ROUND_ROBIN_KEY }).lean();
  if (!current || Number(current.seq || 0) < minSeq) {
    await SystemCounter.findOneAndUpdate(
      { key: ROUND_ROBIN_KEY },
      { $set: { seq: minSeq } },
      { upsert: true }
    );
  }
}
