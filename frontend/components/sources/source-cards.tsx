import { BookOpen, ChevronDown } from "lucide-react";
import type { Source } from "@/lib/types";
export function SourceCards({ sources }: { sources: Source[] }) {
  if (!sources.length) return null;
  return (
    <section className="source-section" aria-label="Retrieved sources">
      <div className="source-heading">
        <BookOpen size={15} />
        <h3>Retrieved sources</h3>
        <span>{sources.length}</span>
      </div>
      <div className="source-grid">
        {sources.map((source, i) => (
          <details
            className="source-card"
            key={`${source.id || i}-${source.page || i}`}
          >
            <summary>
              <span className="source-marker">{source.id || `${i + 1}`}</span>
              <span className="source-summary">
                <strong>{source.source || "Retrieved document"}</strong>
                {source.page !== undefined && (
                  <small>
                    {source.page_kind === "pdf" || !source.page_kind
                      ? "PDF page"
                      : "Page"}{" "}
                    {source.page}
                  </small>
                )}
              </span>
              <ChevronDown size={16} className="chevron" />
            </summary>
            <div className="source-body">
              {source.clause !== null && source.clause !== undefined && (
                <p className="source-clause">Clause {source.clause}</p>
              )}
              {(source.text || source.preview) && (
                <blockquote>{source.text || source.preview}</blockquote>
              )}
              <div className="source-metrics">
                {source.distance !== undefined && (
                  <span>Distance {source.distance.toFixed(4)}</span>
                )}
                {source.score !== undefined && (
                  <span>Retrieval score {source.score.toFixed(4)}</span>
                )}
              </div>
              {(source.distance !== undefined ||
                source.score !== undefined) && (
                <p className="metric-note">
                  Retrieval similarity, not factual confidence.
                </p>
              )}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
