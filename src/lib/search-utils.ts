export function matchesUserSearch(
  user: {
    empCode: string;
    fullName: string;
    email?: string | null;
    phone?: string | null;
    department?: string;
    position?: string | null;
  },
  rawSearch: string
): boolean {
  const q = rawSearch.trim().toLocaleLowerCase("vi");
  if (!q) return true;

  const fields = [
    user.empCode,
    user.fullName,
    user.email ?? "",
    user.phone ?? "",
    user.department ?? "",
    user.position ?? "",
  ];
  return fields.some((f) => f.toLocaleLowerCase("vi").includes(q));
}
