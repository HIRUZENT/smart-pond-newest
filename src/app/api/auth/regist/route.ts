import { NextResponse } from "next/server";

// Pendaftaran mandiri dinonaktifkan. Akun dikelola oleh ADMIN
// melalui modul Manajemen Pengguna agar role dan status akun terkontrol.
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      message: "Pendaftaran mandiri dinonaktifkan. Hubungi administrator untuk membuat akun.",
    },
    { status: 403 }
  );
}
