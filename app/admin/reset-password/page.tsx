import { requireAdmin } from "@/lib/auth/service";
import ResetPasswordForm from "@/components/admin/reset-password-form";
import LoggedInLayout from "@/components/logged-in-layout";

export default async function AdminResetPasswordPage() {
  const admin = await requireAdmin();

  return (
    <LoggedInLayout showBack>
      <div className="mx-auto mt-10 sm:mt-20 max-w-xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Admin: Reset Password</h1>
          <p className="text-xs text-muted-foreground">
            Logged in as {admin.email ?? admin.phone}
          </p>
        </div>

        <ResetPasswordForm />
      </div>
    </LoggedInLayout>
  );
}
