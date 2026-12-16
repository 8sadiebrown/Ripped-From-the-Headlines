import Link from "next/link";

export default function NotFound() {
  return (
    <div className="narrow">
      <h1>That page is not here</h1>
      <p><Link href="/today">Back to today</Link></p>
    </div>
  );
}
