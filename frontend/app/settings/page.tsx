"use client";
import {
  Check,
  LoaderCircle,
  Monitor,
  Moon,
  RefreshCw,
  Sun,
  Wifi,
  Database,
  Cpu,
  ShieldCheck,
} from "lucide-react";
import { useWorkspace } from "@/hooks/use-workspace";
import { useHealth } from "@/hooks/use-health";
import { API_BASE_URL } from "@/lib/api";
export default function SettingsPage() {
  const workspace = useWorkspace();
  const health = useHealth();
  return (
    <div className="page-container settings-page">
      <div className="page-heading">
        <div className="eyebrow">MAKE YOURSELF AT HOME</div>
        <h1>Workspace settings</h1>
        <p>Your preferences and the services powering your research.</p>
      </div>
      <section className="settings-card">
        <div className="section-title">
          <div>
            <h2>System status</h2>
            <p>Live checks against the backend, refreshed every 30 seconds.</p>
          </div>
          <button
            className="button secondary"
            onClick={() => void health.refresh()}
            disabled={health.loading}
          >
            <RefreshCw size={15} className={health.loading ? "spin" : ""} />
            Refresh status
          </button>
        </div>
        <div
          className={`status-banner ${health.calculatorOnline ? "healthy" : "unhealthy"}`}
          role="status"
        >
          {health.loading ? (
            <LoaderCircle size={20} className="spin" />
          ) : health.calculatorOnline ? (
            <Check size={20} />
          ) : (
            <Wifi size={20} />
          )}
          <div>
            <strong>
              {health.loading
                ? "Checking services…"
                : health.calculatorOnline
                  ? "Calculator Online"
                  : "Calculator Offline"}
            </strong>
            <p>
              {health.error ||
                (health.chatDisabled
                  ? "AI chat is disabled for this deployment. The calculator runs independently."
                  : health.calculatorOnline && !health.chatOnline
                    ? "The calculator is reachable. The AI model or document index is unavailable."
                    : "Readiness checks verify the index and model availability, not answer accuracy.")}
            </p>
          </div>
        </div>
        <div className="service-grid">
          <div>
            <Wifi size={18} />
            <span>Backend</span>
            <strong>
              {health.loading
                ? "Checking"
                : health.data
                  ? "Reachable"
                  : "Unavailable"}
            </strong>
          </div>
          <div>
            <Cpu size={18} />
            <span>AI Chat</span>
            <strong>
              {health.checking
                ? "Checking"
                : health.chatOnline
                  ? "AI Chat Online"
                  : "AI Chat Unavailable"}
            </strong>
          </div>
          <div>
            <Cpu size={18} />
            <span>{health.generalChat ? "AI provider" : "Ollama model"}</span>
            <strong>
              {health.generalChat ? "Gemini" : health.data?.checks.ollama?.model || "Not confirmed"}
            </strong>
          </div>
          <div>
            <Database size={18} />
            <span>Indexed passages</span>
            <strong>
              {health.generalChat ? "No reference library" : health.data?.checks.index?.count?.toLocaleString() || "Not confirmed"}
            </strong>
          </div>
        </div>
        <dl className="settings-list">
          <div>
            <dt>API endpoint</dt>
            <dd>
              <code>{API_BASE_URL}</code>
            </dd>
          </div>
          <div>
            <dt>Answer mode</dt>
            <dd>
              {health.chatDisabled ? (
                "Chat disabled"
              ) : health.generalChat ? (
                "General AI assistant · no verified references"
              ) : (
                <>
                  Extractive{" "}
                  <span className="muted">· exact source passages</span>
                </>
              )}
            </dd>
          </div>
          <div>
            <dt>Endpoint configuration</dt>
            <dd>Set NEXT_PUBLIC_API_BASE_URL, then restart or rebuild.</dd>
          </div>
        </dl>
      </section>
      <section className="settings-card">
        <div className="section-title">
          <div>
            <h2>Appearance</h2>
            <p>Choose a comfortable reading environment.</p>
          </div>
        </div>
        <div className="theme-options">
          {(
            [
              { value: "light", label: "Light", icon: Sun },
              { value: "dark", label: "Dark", icon: Moon },
              { value: "system", label: "System", icon: Monitor },
            ] as const
          ).map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              aria-pressed={workspace.theme === value}
              className={`theme-option ${workspace.theme === value ? "selected" : ""}`}
              onClick={() => workspace.setTheme(value)}
            >
              <Icon size={22} />
              {label}
              {workspace.theme === value && <Check size={15} />}
            </button>
          ))}
        </div>
      </section>
      <section className="settings-card privacy-card">
        <ShieldCheck size={24} />
        <div>
          <h2>Stored on this browser</h2>
          <p>
            Conversation history, source excerpts, and theme preferences are
            saved locally. They are not synchronized across devices. Clearing
            browser site data removes them. Up to 50 recent conversations and
            200 messages per conversation are retained.
          </p>
        </div>
      </section>
    </div>
  );
}
