import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import InventoryClient from "@/components/modules/inventory/inventory-client";

export default async function InventoryPage() {
  const context = await getAuthContext();
  if (!context) redirect("/login");

  const canManage =
    context.user.role === "ADMIN" || context.user.role === "PENGELOLA";

  return <InventoryClient canManage={canManage} />;
}
