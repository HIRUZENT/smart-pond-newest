
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import UserEditForm from "./user-edit-form";

export default async function UserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await getAuthContext();

  if (!context) redirect("/login");

  if (context.user.role !== "ADMIN") {
    redirect("/monitoring");
  }

  const { id } = await params;

  return (
    <UserEditForm
      userId={id}
      currentUserId={context.user.id}
    />
  );
}
