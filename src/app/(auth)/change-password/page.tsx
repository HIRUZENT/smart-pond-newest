
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import ChangePasswordForm from "./change-password-form";

export default async function ChangePasswordPage() {
  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  return (
    <ChangePasswordForm
      userName={context.user.name}
      mustChangePassword={context.user.mustChangePassword}
    />
  );
}
