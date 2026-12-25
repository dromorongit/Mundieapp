import { NextResponse } from "next/server";
import { requireAdmin, resetUserPassword, findUserByEmailOrPhone } from "@/lib/auth/service";

export async function POST(req: Request) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Forbidden: admin required" }, { status: 403 });
  }

  let body: { emailOrPhone: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { emailOrPhone } = body;
  if (!emailOrPhone) {
    return NextResponse.json({ error: "Email or phone is required" }, { status: 400 });
  }

  const user = await findUserByEmailOrPhone(emailOrPhone.trim());
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  let result;
  try {
    result = await resetUserPassword(user.id);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Password reset failed" },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      user: {
        id: result.user.id,
        email: result.user.email,
        phone: result.user.phone,
      },
      tempPassword: result.tempPassword,
      message: "Temporary password shown once. User must change it at next login.",
    },
    { status: 200 },
  );
}
