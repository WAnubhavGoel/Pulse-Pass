"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type AccountInfo = {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
  };
  linkedProviders: string[];
};

export function AccountCard() {
  const { data: session, isPending } = authClient.useSession();
  const [accountInfo, setAccountInfo] = useState<AccountInfo | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function refreshAccountInfo() {
    const response = await fetch("/api/me", { credentials: "include" });
    if (!response.ok) {
      return;
    }
    const data = (await response.json()) as AccountInfo;
    setAccountInfo(data);
  }

  useEffect(() => {
    if (!session) {
      return;
    }

    let cancelled = false;

    async function fetchAccountInfo() {
      const response = await fetch("/api/me", { credentials: "include" });
      if (!response.ok || cancelled) {
        return;
      }
      const data = (await response.json()) as AccountInfo;
      if (!cancelled) {
        setAccountInfo(data);
      }
    }

    void fetchAccountInfo();

    return () => {
      cancelled = true;
    };
  }, [session]);

  async function handleLinkGoogle() {
    setError("");
    setStatusMessage("");
    const result = await authClient.linkSocial({
      provider: "google",
      callbackURL: "/account",
      errorCallbackURL: "/account",
    });

    if (result.error) {
      setError(result.error.message ?? "Could not link Google account.");
    }
  }

  async function handleSetPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setStatusMessage("");
    setSaving(true);

    const response = await fetch("/api/me/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ newPassword }),
    });

    const data = await response.json();
    setSaving(false);

    if (!response.ok) {
      setError(data?.error?.message ?? "Could not set password.");
      return;
    }

    setNewPassword("");
    setStatusMessage("Password added. You can now sign in with email and password too.");
    await refreshAccountInfo();
  }

  if (isPending) {
    return (
      <Card className="w-full max-w-lg bg-secondary-background">
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>Loading your session...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!session) {
    return (
      <Card className="w-full max-w-lg bg-secondary-background">
        <CardHeader>
          <CardTitle>Sign in required</CardTitle>
          <CardDescription>
            Sign in to view your account details and linked login methods.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/sign-in" className={buttonVariants()}>
            Go to Sign in
          </Link>
        </CardContent>
      </Card>
    );
  }

  const currentInfo =
    accountInfo?.user.id === session.user.id ? accountInfo : null;
  const user = currentInfo?.user ?? session.user;
  const providers = currentInfo?.linkedProviders ?? [];
  const hasPassword = providers.includes("credential");
  const hasGoogle = providers.includes("google");

  return (
    <Card className="w-full max-w-lg bg-secondary-background">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-2xl">{user.name || "Your Account"}</CardTitle>
          <Badge variant={user.emailVerified ? "default" : "neutral"}>
            {user.emailVerified ? "Email Verified" : "Email Unverified"}
          </Badge>
        </div>
        <CardDescription>{user.email}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {error ? (
          <div className="rounded-base border-2 border-border bg-background p-3 text-sm">
            {error}
          </div>
        ) : null}

        {statusMessage ? (
          <div className="rounded-base border-2 border-border bg-background p-3 text-sm">
            {statusMessage}
          </div>
        ) : null}

        <div className="flex flex-col gap-1 text-sm">
          <span className="text-foreground/70">User ID (shared across login methods)</span>
          <code className="rounded-base border-2 border-border bg-background px-3 py-1.5 font-mono text-xs">
            {user.id}
          </code>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm text-foreground/70">Linked sign-in methods</span>
          <div className="flex flex-wrap gap-2">
            <Badge variant={hasPassword ? "default" : "neutral"}>
              Email &amp; Password: {hasPassword ? "Connected" : "Not set"}
            </Badge>
            <Badge variant={hasGoogle ? "default" : "neutral"}>
              Google: {hasGoogle ? "Connected" : "Not linked"}
            </Badge>
          </div>
        </div>

        {!user.emailVerified ? (
          <p className="rounded-base border-2 border-border bg-background p-3 text-xs leading-relaxed">
            Check the Express server terminal for your email verification link so
            future Google sign-ins auto-link cleanly, or click{" "}
            <strong>Link Google Account</strong> below while signed in.
          </p>
        ) : null}

        {!hasGoogle ? (
          <Button type="button" variant="neutral" onClick={handleLinkGoogle}>
            Link Google Account
          </Button>
        ) : null}

        {!hasPassword ? (
          <form onSubmit={handleSetPassword} className="flex flex-col gap-3 border-t-2 border-border pt-4">
            <span className="text-sm font-heading">Add Email &amp; Password sign-in</span>
            <Input
              type="password"
              required
              minLength={8}
              placeholder="New password (at least 8 characters)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Set Password"}
            </Button>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}
