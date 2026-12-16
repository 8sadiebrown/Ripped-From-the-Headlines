export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <article className="narrow">
      <p className="kicker">Privacy</p>
      <h1>What this class app stores</h1>
      <p>Ripped From the Headlines stores your name, your email, and a hash of your password. It also stores the answers you submit so your teacher can review them. It does not ask for anything else, and it does not sell student information.</p>
      <p>If you tap “Ask for AI feedback,” the text of your short answer, the question, and the rubric are sent to Google’s Gemini API. That feedback is labeled as AI feedback. Your teacher’s grade is the one that counts.</p>
      <p>The daily job reads public news feeds and may send the article text to Gemini to draft an assignment. Drafts are checked so the summary does not introduce numbers that were not in the article.</p>
      <p>A teacher can archive a class at the end of the year. Archiving keeps the roster and the work; it stops new students from joining with that code.</p>
    </article>
  );
}
