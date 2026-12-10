import Link from "next/link";
export default function NotFound() {
  return (
    <div className="page-container">
      <div className="settings-card">
        <p className="eyebrow">PAGE NOT FOUND</p>
        <h1>This page is outside the workspace.</h1>
        <p>Return to your research assistant to continue.</p>
        <Link className="button primary" href="/">
          Open research assistant
        </Link>
      </div>
    </div>
  );
}
