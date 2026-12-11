"use client";
import { HOSTED } from "@/lib/api";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  BookOpen,
  Building2,
  Calculator,
  Check,
  Menu,
  MessageSquare,
  Moon,
  Pencil,
  Plus,
  Settings2,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { MotionConfig } from "motion/react";
import { useWorkspace, WorkspaceProvider } from "@/hooks/use-workspace";
import { HealthProvider, useHealth } from "@/hooks/use-health";
import { Modal } from "@/components/ui/modal";
const links = [
  { href: "/", label: "AI Research Assistant", icon: MessageSquare },
  { href: "/calculator", label: "RCC Slab Calculator", icon: Calculator },
  { href: "/library", label: "Reference Library", icon: BookOpen },
];
function subscribeMobile(callback: () => void) {
  const media = window.matchMedia("(max-width: 767px)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
function Shell({ children }: { children: ReactNode }) {
  const workspace = useWorkspace();
  const pathname = usePathname();
  const router = useRouter();
  const health = useHealth();
  const [mobile, setMobile] = useState(false);
  const [editing, setEditing] = useState<{
    id: string;
    title: string;
    deleting?: boolean;
  } | null>(null);
  const isMobile = useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia("(max-width: 767px)").matches,
    () => false,
  );
  const modalOpen = mobile && isMobile;
  const sidebarRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const goNew = () => {
    workspace.newChat();
    router.push("/");
    setMobile(false);
  };
  useEffect(() => {
    if (!modalOpen) return;
    const sidebar = sidebarRef.current;
    sidebar?.querySelector<HTMLButtonElement>("button")?.focus();
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobile(false);
        requestAnimationFrame(() => menuRef.current?.focus());
      }
      if (e.key === "Tab") {
        const elements = Array.from(
          sidebar?.querySelectorAll<HTMLElement>(
            "button:not([disabled]),a[href],input",
          ) || [],
        ).filter((el) => el.getClientRects().length);
        const first = elements[0],
          last = elements.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handle);
    return () => document.removeEventListener("keydown", handle);
  }, [modalOpen]);
  const title =
    pathname === "/library"
      ? "Reference Library"
      : pathname === "/calculator"
        ? "RCC Slab Calculator"
        : pathname === "/settings"
          ? "Workspace Settings"
          : "Research Assistant";
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {modalOpen && (
        <button
          className="sidebar-scrim"
          tabIndex={-1}
          aria-label="Close navigation"
          onClick={() => {
            setMobile(false);
            requestAnimationFrame(() => menuRef.current?.focus());
          }}
        />
      )}
      <aside
        ref={sidebarRef}
        className={`sidebar ${mobile ? "is-open" : ""}`}
        aria-label="Workspace navigation"
        role={modalOpen ? "dialog" : undefined}
        aria-modal={modalOpen || undefined}
        inert={(isMobile && !mobile) || undefined}
      >
        <div className="brand">
          <span className="brand-mark">
            <Building2 size={24} strokeWidth={1.7} />
          </span>
          <div>
            SMART CIVILIAN<small>ENGINEERING INTELLIGENCE</small>
          </div>
          <button
            className="icon-button mobile-close"
            aria-label="Close navigation"
            onClick={() => {
              setMobile(false);
              requestAnimationFrame(() => menuRef.current?.focus());
            }}
          >
            <X size={20} />
          </button>
        </div>
        <button
          className="new-chat"
          onClick={goNew}
          disabled={!workspace.ready}
        >
          <Plus size={18} />
          New conversation<kbd>⌘ K</kbd>
        </button>
        <p className="nav-label">WORKSPACE</p>
        <nav>
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`nav-link ${pathname === href ? "active" : ""}`}
              onClick={() => setMobile(false)}
              aria-current={pathname === href ? "page" : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="history-heading">
          <p className="nav-label">RECENT CONVERSATIONS</p>
          <span>{workspace.conversations.length}</span>
        </div>
        <div className="history-list">
          {!workspace.conversations.length && (
            <p className="history-empty">
              Your research starts here.
              <br />
              Conversations stay on this browser.
            </p>
          )}
          {workspace.conversations.map((c) => (
            <div
              key={c.id}
              className={`history-item ${workspace.activeId === c.id && pathname === "/" ? "selected" : ""}`}
            >
              <button
                className="history-select"
                onClick={() => {
                  workspace.select(c.id);
                  router.push("/");
                  setMobile(false);
                }}
                title={c.title}
              >
                <MessageSquare size={15} />
                <span>{c.title}</span>
              </button>
              <button
                className="history-action"
                aria-label={`Rename ${c.title}`}
                onClick={() => setEditing({ id: c.id, title: c.title })}
              >
                <Pencil size={13} />
              </button>
              <button
                className="history-action"
                aria-label={`Delete ${c.title}`}
                onClick={() =>
                  setEditing({ id: c.id, title: c.title, deleting: true })
                }
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
        <div className="sidebar-bottom">
          <div className="local-card">
            <ShieldCheck size={18} />
            <div>
              Made for focused research
              <small>Local workspace · No cloud sync</small>
            </div>
          </div>
          <div className="sidebar-controls">
            <Link
              className={`nav-link ${pathname === "/settings" ? "active" : ""}`}
              href="/settings"
              onClick={() => setMobile(false)}
            >
              <Settings2 size={17} />
              Settings
            </Link>
            <button
              className="icon-button"
              aria-label="Toggle color theme"
              title="Toggle color theme"
              onClick={() =>
                workspace.setTheme(
                  document.documentElement.dataset.theme === "dark"
                    ? "light"
                    : "dark",
                )
              }
            >
              <Sun className="sun-icon" size={18} />
              <Moon className="moon-icon" size={18} />
            </button>
          </div>
          <div className="profile">
            <div className="avatar">SC</div>
            <div>
              Personal workspace
              <small>{HOSTED ? "Hosted edition" : "Local edition"}</small>
            </div>
            <Check size={14} />
          </div>
        </div>
      </aside>
      <div className="workspace-main" inert={modalOpen || undefined}>
        <header className="topbar">
          <div className="header-title">
            <button
              ref={menuRef}
              className="icon-button menu-button"
              aria-label="Open navigation"
              aria-expanded={modalOpen}
              onClick={() => setMobile(true)}
            >
              <Menu size={21} />
            </button>
            <span className="breadcrumb">
              Workspace<span>/</span>
            </span>
            <strong>{title}</strong>
          </div>
          <div className="header-actions">
            <Link
              href="/settings"
              className="connection-group"
              title="View service status"
            >
              <span
                className={`connection ${health.calculatorOnline ? "online" : health.checking ? "checking" : "offline"}`}
              >
                <span aria-hidden="true" />
                {health.checking
                  ? "Checking Calculator"
                  : health.calculatorOnline
                    ? "Calculator Online"
                    : "Calculator Offline"}
              </span>
              <span
                className={`connection ${health.chatOnline ? "online" : "checking"}`}
              >
                <span aria-hidden="true" />
                {health.checking
                  ? "Checking AI Chat"
                  : health.chatOnline
                    ? "AI Chat Online"
                    : "AI Chat Unavailable"}
              </span>
            </Link>
            <span className="topbar-divider" />
            <span className="edition">{HOSTED ? "HOSTED" : "LOCAL MVP"}</span>
          </div>
        </header>
        {workspace.storageError && (
          <div className="storage-warning" role="status">
            {workspace.storageError}
          </div>
        )}
        <main
          id="main-content"
          className={pathname === "/" ? "chat-main" : "content-main"}
        >
          {children}
        </main>
      </div>
      {editing && (
        <Modal
          title={
            editing.deleting ? "Delete conversation?" : "Rename conversation"
          }
          onClose={() => setEditing(null)}
        >
          {editing.deleting ? (
            <>
              <p>
                This removes “{editing.title}” from this browser. This cannot be
                undone.
              </p>
              <div className="modal-actions">
                <button
                  className="button secondary"
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
                <button
                  className="button danger"
                  onClick={() => {
                    workspace.remove(editing.id);
                    setEditing(null);
                  }}
                >
                  Delete conversation
                </button>
              </div>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                workspace.rename(editing.id, editing.title);
                setEditing(null);
              }}
            >
              <label className="field-label" htmlFor="conversation-name">
                Conversation name
              </label>
              <input
                id="conversation-name"
                autoFocus
                className="text-input"
                maxLength={100}
                value={editing.title}
                onChange={(e) =>
                  setEditing({ ...editing, title: e.target.value })
                }
              />
              <div className="modal-actions">
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
                <button
                  className="button primary"
                  disabled={!editing.title.trim()}
                >
                  Save name
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
      <Shortcuts newChat={goNew} stop={workspace.stop} />
    </div>
  );
}
function Shortcuts({
  newChat,
  stop,
}: {
  newChat: () => void;
  stop: () => void;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        newChat();
      }
      if (e.key === "Escape") stop();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [newChat, stop]);
  return null;
}
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <HealthProvider>
        <WorkspaceProvider>
          <Shell>{children}</Shell>
        </WorkspaceProvider>
      </HealthProvider>
    </MotionConfig>
  );
}
