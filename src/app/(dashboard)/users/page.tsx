
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import UsersClient from "./users-client";

export default async function UsersPage() {
  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  if (context.user.role !== "ADMIN") {
    redirect("/monitoring");
  }

  return <UsersClient />;
}
