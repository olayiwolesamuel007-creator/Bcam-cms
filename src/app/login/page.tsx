import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { getCurrentUser } from "@/lib/authz";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "member" ? "/checkin" : "/dashboard");

  return (
    <main className="flex min-h-dvh items-center bg-canvas px-4 pb-[max(4rem,env(safe-area-inset-bottom))] pt-[max(4rem,env(safe-area-inset-top))] sm:px-6">
      <div className="mx-auto w-full max-w-sm">
        <Suspense fallback={<div className="h-80" />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
