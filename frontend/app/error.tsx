"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="page-container">
      <div className="settings-card">
        <h1>Something interrupted this page.</h1>
        <p>
          Your saved conversations remain in this browser. Try loading the page
          again.
        </p>
        <button className="button primary" onClick={reset}>
          Try again
        </button>
      </div>
    </div>
  );
}
