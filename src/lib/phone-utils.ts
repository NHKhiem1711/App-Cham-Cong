import { prisma } from "@/lib/prisma";

export function normalizeVietnamPhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-().]/g, "");
  let normalized = cleaned;
  if (normalized.startsWith("+84")) {
    normalized = "0" + normalized.slice(3);
  } else if (normalized.startsWith("84") && normalized.length >= 11) {
    normalized = "0" + normalized.slice(2);
  }

  if (!/^0\d{9,10}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export async function generateNextEmpCode(prefix = "NV"): Promise<string> {
  const existing = await prisma.user.findMany({
    where: { empCode: { startsWith: `${prefix}-` } },
    select: { empCode: true },
  });

  let maxNum = 0;
  for (const row of existing) {
    const match = row.empCode.match(new RegExp(`^${prefix}-(\\d+)$`));
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, "0")}`;
}
