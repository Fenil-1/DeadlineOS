import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { signIn } from "@/lib/auth";
import { currentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentUser()) redirect("/dashboard");
  const { error } = await searchParams;

  async function google() {
    "use server";
    await signIn("google", { redirectTo: "/dashboard" });
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <Card className="w-full max-w-sm p-8 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">DeadlineOS</h1>
        <p className="mt-2 text-sm text-muted">Your academic email, in one calm place.</p>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error === "AccessDenied" ? "This Google account is not permitted." : "Sign-in failed. Please try again."}
          </p>
        )}
        <form action={google} className="mt-6">
          <Button type="submit" className="w-full">
            Sign in with Google
          </Button>
        </form>
      </Card>
    </main>
  );
}
