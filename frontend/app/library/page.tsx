import { HOSTED } from "@/lib/api";
import { BookOpen, Check, FileText, LockKeyhole } from "lucide-react";
export default function Library() {
  if (HOSTED)
    return (
      <div className="page-container">
        <div className="page-heading">
          <h1>Reference library</h1>
          <p>
            Hosted references are listed on individual chat answers when
            available.
          </p>
        </div>
        <section className="settings-card">
          <h2>Reference access</h2>
          <p>
            The hosted app includes no document downloads. Ask a research
            question to see citations from the approved corpus, or check system
            status to see whether chat is available.
          </p>
        </section>
      </div>
    );
  return (
    <div className="page-container">
      <div className="page-heading">
        <div className="eyebrow">YOUR KNOWLEDGE FOUNDATION</div>
        <h1>Reference library</h1>
        <p>A clear view of the documents behind your research.</p>
      </div>
      <div className="library-toolbar">
        <span>
          <BookOpen size={17} />
          Indexed references <strong>1</strong>
        </span>
        <span className="pill">Local collection</span>
      </div>
      <article className="library-card">
        <div className="document-cover">
          <span>BUREAU OF INDIAN STANDARDS</span>
          <strong>
            IS 456<span>: 2000</span>
          </strong>
          <div className="cover-line" />
          <p>
            Plain and Reinforced
            <br />
            Concrete
          </p>
          <small>CODE OF PRACTICE</small>
        </div>
        <div className="document-info">
          <span className="indexed-badge">
            <Check size={14} />
            Currently indexed
          </span>
          <h2>IS 456:2000</h2>
          <p className="document-subtitle">
            Plain and Reinforced Concrete — Code of Practice
          </p>
          <p>
            The reference used by this workspace for questions about RCC slab
            provisions, reinforcement, cover, and serviceability.
          </p>
          <dl className="document-metadata">
            <div>
              <dt>Document format</dt>
              <dd>PDF</dd>
            </div>
            <div>
              <dt>Pages in indexed file</dt>
              <dd>127</dd>
            </div>
            <div>
              <dt>Indexed passages</dt>
              <dd>1,208</dd>
            </div>
          </dl>
          <div className="audit-note">
            <FileText size={16} />
            <span>
              Static reference entry based on the verified project audit. A live
              document-listing API is not available.
            </span>
          </div>
        </div>
      </article>
      <div className="library-note">
        <LockKeyhole size={20} />
        <div>
          <h3>A focused, transparent collection</h3>
          <p>
            Only IS 456:2000 is currently indexed. Additional standards and
            research papers are not included. Document uploads are not available
            in this version.
          </p>
        </div>
      </div>
    </div>
  );
}
