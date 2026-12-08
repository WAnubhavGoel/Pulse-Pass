"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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

export function SignUpForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleEmailSignUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    const result = await authClient.signUp.email({
      name,
      email,
      password,
    });

    setLoading(false);

    if (result.error) {
      setError(result.error.message ?? "Could not create account.");
      return;
    }

    router.push("/account");
    router.refresh();
  }

  async function handleGoogleSignUp() {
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
        <CardTitle className="text-2xl">Create account</CardTitle>
        <CardDescription>
          Sign up to hold seats and manage your bookings.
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
          onClick={handleGoogleSignUp}
        >
          Continue with Google
        </Button>

        <div className="flex items-center gap-3 text-xs uppercase text-foreground/60">
          <span className="h-px flex-1 bg-border/30" />
          <span>or</span>
          <span className="h-px flex-1 bg-border/30" />
        </div>

        <form onSubmit={handleEmailSignUp} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm">
            <span>Name</span>
            <Input
              type="text"
              required
              autoComplete="name"
              placeholder="Anubhav Goel"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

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
              minLength={8}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Creating account..." : "Create account"}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="text-sm text-foreground/80">
        Already have an account?{" "}
        <Link href="/sign-in" className="ml-1 font-heading underline">
          Sign in
        </Link>
      </CardFooter>
    </Card>
  );
}
