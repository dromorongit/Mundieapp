import { redirect } from "next/navigation";
import { getSessionTokenFromRequest } from "@/lib/auth/service";
import Composer from "@/components/composer";
import LoggedInLayout from "@/components/logged-in-layout";

export default async function ComposePage() {
  const token = await getSessionTokenFromRequest();
  if (!token) {
    redirect("/auth/login");
  }

  return (
    <LoggedInLayout showBack>
      <div className="mx-auto mt-10 sm:mt-20 max-w-sm px-4 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-semibold tracking-tight mb-2">
          New post
        </h1>
        <p className="mb-6 text-sm text-muted-foreground">
          Share something from your world.
        </p>
        <Composer />
      </div>
    </LoggedInLayout>
  );
}
