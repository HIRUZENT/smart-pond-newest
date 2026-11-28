
import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/session";



export async function GET() {
  try {
    const context = await getAuthContext();

    if (!context) {
      return NextResponse.json(
        {
          success: false,
          message: "Belum login",
        },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        user: context.user,
      },
    });
  } catch (error) {
    console.error("AUTH_ME_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil informasi pengguna",
      },
      { status: 500 }
    );
  }
}
