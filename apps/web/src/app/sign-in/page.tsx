import { Suspense } from "react";
import { SignInForm } from "@/components/sign-in-form";

export default function SignInPage() {
  return (
    <div className="mx-auto flex max-w-5xl justify-center px-4 py-16 sm:px-6">
      <Suspense fallback={null}>
        <SignInForm />
      </Suspense>
    </div>
  );
}
