
import { connection } from "next/server";
import { redirect } from "next/navigation";

import { getAuthContext } from "@/lib/auth/session";
import DashboardShell from "@/components/layout/dashboard-shell";
import PushNotificationManager from
  "@/components/push-notification-manager";
export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Pastikan seluruh proses layout berjalan pada request aktual.
  await connection();

  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  if (context.user.mustChangePassword) {
    redirect("/change-password");
  }

  return (
    <DashboardShell user={context.user}>
      <PushNotificationManager />
      {children}
    </DashboardShell>
  );
}
