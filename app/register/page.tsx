import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/forms";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Create account" };

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "teacher" ? "/teach" : "/today");
  return (
    <div className="narrow">
      <p className="kicker">Account</p>
      <h1>Create an account</h1>
      <p className="lede">Students join a class with a teacher&apos;s code. Studying on your own? Pick &ldquo;I&apos;m on my own&rdquo; and start right away, no code needed.</p>
      <RegisterForm />
      <p>Already registered? <Link href="/login">Log in</Link></p>
    </div>
  );
}
