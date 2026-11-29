
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { getAuthContext } from "@/lib/auth/session";
import LoginForm from "./login-form";

async function LoginContent() {
  await connection();

  const context = await getAuthContext();

  if (context) {
    if (context.user.mustChangePassword) {
      redirect("/change-password");
    }

    redirect("/monitoring");
  }

  return <LoginForm />;
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white">
          Memuat halaman login...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
