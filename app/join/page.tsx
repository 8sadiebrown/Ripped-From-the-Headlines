import { redirect } from "next/navigation";
import { JoinForm } from "@/components/forms";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Join a class" };

export default async function JoinPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "student") redirect("/teach");
  return (
    <div className="narrow">
      <p className="kicker">Class</p>
      <h1>Join with a code</h1>
      <p className="lede">Ask your teacher for the class code. You can be in more than one class.</p>
      <JoinForm />
    </div>
  );
}
