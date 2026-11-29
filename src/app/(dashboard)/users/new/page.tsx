
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import UserCreateForm from "./user-create-form";

export default async function NewUserPage() {
  const context = await getAuthContext();

  if (!context) redirect("/login");

  if (context.user.role !== "ADMIN") {
    redirect("/monitoring");
  }

  return <UserCreateForm />;
}
