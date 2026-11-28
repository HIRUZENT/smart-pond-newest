import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import LoginForm from "./login-form";

export default async function LoginPage() {
  // Login membaca cookie session dan waktu saat request berlangsung.
  await connection();

  const context = await getAuthContext();

  if (context) {
    redirect(
      context.user.mustChangePassword
        ? "/change-password"
        : "/dashboard"
    );
  }

  return <LoginForm />;
}
