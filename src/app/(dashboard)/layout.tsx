import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import DashboardShell from "@/components/layout/dashboard-shell";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Seluruh dashboard bergantung pada cookie session dan validasi waktu.
  // connection() membuat bagian ini dievaluasi pada request, bukan prerender.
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
      {children}
    </DashboardShell>
  );
}
