"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const oauthError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(
    oauthError === "account_not_linked"
      ? "An account with this email already exists. Sign in with email & password first, then verify your email or link Google on your Account page."
      : oauthError
        ? `Sign in failed (${oauthError}).`
        : "",
  );
  const [loading, setLoading] = useState(false);

  async function handleEmailSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    const result = await authClient.signIn.email({
      email,
      password,
    });

    setLoading(false);

    if (result.error) {
      setError(result.error.message ?? "Invalid email or password.");
      return;
    }

    router.push("/account");
    router.refresh();
  }

  async function handleGoogleSignIn() {
    setError("");
    setLoading(true);

    const result = await authClient.signIn.social({
      provider: "google",
      callbackURL: "/account",
      errorCallbackURL: "/sign-in",
    });

    if (result.error) {
      setLoading(false);
      setError(result.error.message ?? "Could not start Google sign in.");
    }
  }

  return (
    <Card className="w-full max-w-md bg-secondary-background">
      <CardHeader>
        <CardTitle className="text-2xl">Sign in</CardTitle>
        <CardDescription>
          Use email and password or continue with Google.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {error ? (
          <div className="rounded-base border-2 border-border bg-background p-3 text-sm text-foreground">
            {error}
          </div>
        ) : null}

        <Button
          type="button"
          variant="neutral"
          className="w-full"
          disabled={loading}
          onClick={handleGoogleSignIn}
        >
          Continue with Google
        </Button>

        <div className="flex items-center gap-3 text-xs uppercase text-foreground/60">
          <span className="h-px flex-1 bg-border/30" />
          <span>or</span>
          <span className="h-px flex-1 bg-border/30" />
        </div>

        <form onSubmit={handleEmailSignIn} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm">
            <span>Email</span>
            <Input
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span>Password</span>
            <Input
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Signing in..." : "Sign in with Email"}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="text-sm text-foreground/80">
        Don&apos;t have an account?{" "}
        <Link href="/sign-up" className="ml-1 font-heading underline">
          Sign up
        </Link>
      </CardFooter>
    </Card>
  );
}
