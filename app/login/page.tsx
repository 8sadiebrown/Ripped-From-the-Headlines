import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/forms";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Log in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "teacher" ? "/teach" : "/today");
  return (
    <div className="narrow">
      <p className="kicker">Account</p>
      <h1>Log in</h1>
      <LoginForm />
      <p>New here? <Link href="/register">Create an account</Link></p>
    </div>
  );
}
