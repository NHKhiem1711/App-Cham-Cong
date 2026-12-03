const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

export function getVietnamDateParts(now: Date = new Date()): {
  workDate: string;
  month: string;
  timeHHMM: string;
} {
  const vn = new Date(now.getTime() + VIETNAM_OFFSET_MS);
  const year = vn.getUTCFullYear();
  const monthNum = String(vn.getUTCMonth() + 1).padStart(2, "0");
  const dayNum = String(vn.getUTCDate()).padStart(2, "0");
  const hours = String(vn.getUTCHours()).padStart(2, "0");
  const minutes = String(vn.getUTCMinutes()).padStart(2, "0");

  return {
    workDate: `${year}-${monthNum}-${dayNum}`,
    month: `${year}-${monthNum}`,
    timeHHMM: `${hours}:${minutes}`,
  };
}

export function parseHHMMToMinutes(timeHHMM: string): number {
  const [h, m] = timeHHMM.split(":").map(Number);
  return h * 60 + m;
}

export function evaluateCheckInLateness(
  checkInTime: string,
  shiftStartTime: string,
  graceLateMinutes: number
): { statusCode: "X" | "T"; lateMinutes: number } {
  const checkInMin = parseHHMMToMinutes(checkInTime);
  const startMin = parseHHMMToMinutes(shiftStartTime);
  const diff = checkInMin - startMin;

  if (diff > graceLateMinutes) {
    return { statusCode: "T", lateMinutes: diff };
  }
  return { statusCode: "X", lateMinutes: 0 };
}
