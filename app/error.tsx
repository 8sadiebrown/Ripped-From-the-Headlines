"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="narrow">
      <h1>Something went wrong</h1>
      <p>The page could not be loaded. Your answers stay saved if you already finished.</p>
      <button type="button" className="btn" onClick={reset}>Try again</button>
    </div>
  );
}
