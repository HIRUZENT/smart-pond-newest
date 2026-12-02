import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import SettingsForm from "./settings-form";

export default async function SettingsPage() {
  const context = await getAuthContext();

  if (!context) redirect("/login");
  if (context.user.mustChangePassword) redirect("/change-password");

  return (
    <SettingsForm
      user={{
        name: context.user.name,
        email: context.user.email,
        phone: context.user.phone,
        role: context.user.role,
      }}
    />
  );
}
