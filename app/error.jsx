"use client";

// DESIGN.md:74: a render that throws lands here, not on the framework's page — fixed copy, no stack
// trace (FR-74). Client component because an error boundary must be one.
export default function Error({ reset }) {
  return (
    <div className="app-page">
      <main id="main" className="wrap page-main">
        <div className="empty">
          <h1>Something went wrong. Try again.</h1>
          <button className="btn btn-primary" type="button" onClick={() => reset()}>
            Try again
          </button>
        </div>
      </main>
    </div>
  );
}
