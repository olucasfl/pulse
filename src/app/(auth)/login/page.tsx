import { AuthForm } from "@/components/auth-form";
import { signIn } from "@/lib/actions";

export default function LoginPage() {
  return <AuthForm mode="login" action={signIn} />;
}
