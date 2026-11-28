
import { NextResponse } from "next/server";
import { getAuthContext } from "./session";

export type AppRole = "ADMIN" | "PENGELOLA";

export async function authorizeApi(
  allowedRoles?: readonly AppRole[]
) {
  const context = await getAuthContext();

  if (!context) {
    return {
      ok: false as const,
      response: NextResponse.json(
        {
          success: false,
          message: "Unauthorized. Silakan login terlebih dahulu.",
        },
        { status: 401 }
      ),
    };
  }

  if (
    allowedRoles &&
    !allowedRoles.includes(context.user.role as AppRole)
  ) {
    return {
      ok: false as const,
      response: NextResponse.json(
        {
          success: false,
          message: "Anda tidak memiliki akses untuk fitur ini.",
        },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true as const,
    context,
  };
}
