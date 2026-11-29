import { redirect } from "next/navigation";

import { getAuthContext } from "@/lib/auth/session";

import MonitoringDashboard from "@/components/modules/monitoring-dashboard";

export default async function MonitoringPage() {
  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  if (context.user.mustChangePassword) {
    redirect("/change-password");
  }

  return <MonitoringDashboard />;
}