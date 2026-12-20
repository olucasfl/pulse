import { AuthForm } from "@/components/auth-form";
import { signUp } from "@/lib/actions";

export default function SignupPage() {
  return <AuthForm mode="signup" action={signUp} />;
}
