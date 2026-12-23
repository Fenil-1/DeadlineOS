import { Nav } from "@/components/layout/nav";
import { signOut } from "@/lib/auth";
import { requireUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  async function logout() {
    "use server";
    await signOut({ redirectTo: "/signin" });
  }
  const signOutButton = (
    <form action={logout}>
      <button className="text-sm text-muted hover:text-ink">Sign out</button>
    </form>
  );

  return (
    <div className="min-h-dvh md:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line bg-surface p-4 md:flex">
        <p className="px-3 py-2 text-lg font-semibold tracking-tight">DeadlineOS</p>
        <div className="mt-4 flex-1">
          <Nav variant="sidebar" />
        </div>
        <div className="space-y-1 border-t border-line px-3 pt-3">
          <p className="truncate text-xs text-muted">{user.email}</p>
          {signOutButton}
        </div>
      </aside>
      <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
        <p className="font-semibold tracking-tight">DeadlineOS</p>
        {signOutButton}
      </div>
      <main className="mx-auto w-full max-w-4xl px-4 pt-6 pb-24 md:px-8 md:py-10">{children}</main>
      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        <Nav variant="bottom" />
      </div>
    </div>
  );
}
