import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { AUTH_COOKIE_NAME, verifyToken } from "@/lib/jwt";

export default async function HomePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (token) {
    const session = await verifyToken(token);
    if (session?.role === "ADMIN") {
      redirect("/admin");
    }
    if (session?.role === "EMPLOYEE") {
      redirect("/employee");
    }
  }
  redirect("/login");
}
