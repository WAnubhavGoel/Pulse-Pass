"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button, buttonVariants } from "@/components/ui/button";

export function AuthNav() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  async function handleSignOut() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  if (isPending) {
    return (
      <span className="inline-flex h-9 w-20 items-center justify-center rounded-base border-2 border-border bg-secondary-background text-xs text-foreground/60">
        ...
      </span>
    );
  }

  if (!session) {
    return (
      <Link href="/sign-in" className={buttonVariants({ size: "sm" })}>
        Sign in
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link
        href="/account"
        className={buttonVariants({ variant: "neutral", size: "sm" })}
      >
        {session.user.name || session.user.email}
      </Link>
      <Button type="button" size="sm" onClick={handleSignOut}>
        Sign out
      </Button>
    </div>
  );
}
