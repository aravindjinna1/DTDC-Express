export function sortStaffDeterministically(staffList = []) {
  return [...staffList].sort((a, b) => {
    const tA = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (tA !== tB) return tA - tB;
    const emailA = String(a?.email || '').toLowerCase();
    const emailB = String(b?.email || '').toLowerCase();
    if (emailA !== emailB) return emailA.localeCompare(emailB);
    return String(a?._id || '').localeCompare(String(b?._id || ''));
  });
}

export function pickNextRoundRobinStaff(staffList = [], sequenceNumber = 1) {
  const active = sortStaffDeterministically(
    staffList.filter((member) => member && member.role === 'staff' && member.isActive !== false)
  );
  if (active.length === 0) return null;
  const seq = Number.isFinite(Number(sequenceNumber)) ? Math.max(1, Math.floor(Number(sequenceNumber))) : 1;
  const index = (seq - 1) % active.length;
  return active[index];
}
