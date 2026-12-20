import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { signUp } from "@/lib/actions";

export default function SignupPage() {
  return <Suspense><AuthForm mode="signup" action={signUp} /></Suspense>;
}
