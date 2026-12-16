"use client";

import { useState } from "react";

export type StoryInfo = {
  headline: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  dateLabel?: string;
};

function Summary({ story }: { story: StoryInfo }) {
  return (
    <>
      {story.summary.split("\n").filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      {story.sourceUrl ? (
        <p className="story-source">
          <a href={story.sourceUrl} target="_blank" rel="noreferrer">Read the full article at {story.sourceName || "the source"}</a>
        </p>
      ) : null}
    </>
  );
}

/** Compact sticky header for mobile and tablet: headline plus a tap-to-expand summary. */
export function StoryHeader({ story }: { story: StoryInfo }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="story-sticky">
      <div className="story-sticky-row">
        <p className="story-sticky-headline">{story.headline}</p>
        <button
          type="button"
          className="story-toggle"
          aria-expanded={open}
          aria-controls="story-summary-sheet"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Hide summary" : "Summary"}
        </button>
      </div>
      {open ? (
        <div className="story-sheet" id="story-summary-sheet">
          <Summary story={story} />
        </div>
      ) : null}
    </div>
  );
}

/** Side panel for wide screens. Stays in view while the student answers. */
export function StorySide({ story }: { story: StoryInfo }) {
  return (
    <aside className="story-side" aria-label="Article">
      <div className="story-side-inner card">
        <p className="kicker">{story.dateLabel || "The story"}</p>
        <h2 className="headline">{story.headline}</h2>
        {story.sourceName ? <p className="muted">{story.sourceName}</p> : null}
        <Summary story={story} />
      </div>
    </aside>
  );
}
