import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-[60dvh] flex-col items-center justify-center gap-2 px-4 text-center">
      <p className="font-medium">Page not found</p>
      <Link href="/dashboard" className="text-sm text-accent hover:underline">
        Back to dashboard
      </Link>
    </main>
  );
}
