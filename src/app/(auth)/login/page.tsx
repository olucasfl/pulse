import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { signIn } from "@/lib/actions";

export default function LoginPage() {
  return <Suspense><AuthForm mode="login" action={signIn} /></Suspense>;
}
