
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";

export default async function HomePage() {
  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  if (context.user.mustChangePassword) {
    redirect("/change-password");
  }

  redirect("/monitoring");
}
