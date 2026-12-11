"use client";
import { useHealth } from "@/hooks/use-health";
import { HOSTED } from "@/lib/api";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  BookOpen,
  Check,
  Copy,
  Layers3,
  LoaderCircle,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Square,
  UserRound,
} from "lucide-react";
import { useWorkspace } from "@/hooks/use-workspace";
import { omitDistributionFooter } from "@/lib/source-text";
import type { Message } from "@/lib/types";
import { SourceCards } from "@/components/sources/source-cards";
const EMPTY_MESSAGES: Message[] = [];
const suggestions = [
  {
    tag: "REINFORCEMENT",
    title: "Get the fundamentals right",
    question: "Explain minimum reinforcement requirements in RCC slabs.",
    icon: Layers3,
  },
  {
    tag: "SLAB BEHAVIOR",
    title: "One-way or two-way?",
    question: "What is the difference between one-way and two-way slabs?",
    icon: ScanLine,
  },
  {
    tag: "DESIGN CONCEPTS",
    title: "Understand depth & cover",
    question: "Explain effective depth and nominal cover.",
    icon: BookOpen,
  },
  {
    tag: "SERVICEABILITY",
    title: "Explore deflection control",
    question: "What are the deflection control provisions in IS 456?",
    icon: ShieldCheck,
  },
];
function Welcome({
  ask,
  disabled,
  general,
}: {
  general: boolean;
  ask: (text: string) => void;
  disabled: boolean;
}) {
  return (
    <motion.div
      className="welcome"
      initial={{ y: 6 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="welcome-heading">
        <div className="eyebrow">
          <span className="tiny-rule" />
          YOUR CIVIL ENGINEERING RESEARCH WORKSPACE
        </div>
        <h1>
          Build on knowledge.
          <br />
          <span>Design with understanding.</span>
        </h1>
        <p>
          {general
            ? "Ask the general AI assistant about civil engineering concepts."
            : HOSTED ? "Ask about civil engineering concepts." : "Explore civil engineering concepts with evidence from IS 456:2000."}
        </p>
        <Blueprint />
      </div>
      <div className="workspace-facts">
        <span>
          <BookOpen size={16} />
          {general ? "General AI assistant" : HOSTED ? "Hosted chat" : "IS 456:2000 indexed"}
        </span>
        <span>
          <ScanLine size={16} />
          {general || HOSTED ? "No verified references" : "Source-linked passages"}
        </span>
        <span>
          <ShieldCheck size={16} />
          Browser-local history
        </span>
      </div>
      <div className="suggestion-heading">
        <h2>A starting point for your research</h2>
        <span>Choose a question to begin</span>
      </div>
      <div className="suggestion-grid">
        {(general || HOSTED ? suggestions.filter(({ question }) => !question.includes("IS 456")) : suggestions).map(({ tag, title, question, icon: Icon }) => (
          <button
            key={tag}
            className="suggestion-card"
            disabled={disabled}
            onClick={() => ask(question)}
          >
            <span className="suggestion-top">
              <Icon size={20} />
              <Plus size={16} />
            </span>
            <span className="card-tag">{tag}</span>
            <strong>{title}</strong>
            <span className="suggestion-question">{question}</span>
          </button>
        ))}
      </div>
      <button
        className="text-button more-question"
        disabled={disabled}
        onClick={() =>
          ask("Explain slab reinforcement detailing requirements.")
        }
      >
        <Plus size={14} />
        Explore slab reinforcement detailing
      </button>
      <div className="research-note">
        <BookOpen size={19} />
        <p>
          <strong>{general || HOSTED ? "General educational guidance" : "Source-linked responses"}</strong>
          <span>{general || HOSTED
            ? "Gemini generates responses without a reference library or IS 456 verification. Avoid sharing confidential information."
            : "Responses are indexed passages with source references. Review the original provisions before applying them."}</span>
        </p>
        <Link href="/library">View library</Link>
      </div>
    </motion.div>
  );
}
function Blueprint() {
  return (
    <svg
      className="blueprint"
      viewBox="0 0 250 220"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="blueprint-grid"
          width="20"
          height="20"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 20 0 L 0 0 0 20"
            stroke="currentColor"
            strokeOpacity=".13"
            strokeWidth=".7"
          />
        </pattern>
      </defs>
      <rect width="250" height="220" fill="url(#blueprint-grid)" />
      <g stroke="currentColor" strokeWidth="1.2">
        <path
          d="M40 70 133 25 220 68 125 114Z"
          fill="currentColor"
          fillOpacity=".025"
        />
        <path d="m40 70 0 12 85 44 95-46V68M125 114v12M51 88v83l9 5V93M207 87v83l-9 5V92M125 127v80l10-5v-80M60 151l65 34 73-36M60 130l65 34 73-36" />
        <path
          d="m57 62 86 44m-70-52 86 44m-69-52 86 44m-68-53 87 44m-70-52 86 44M56 78l92-46M72 86l93-46M89 94l92-46M106 102l91-46"
          strokeOpacity=".45"
        />
        <path
          d="m30 98 0 83 84 43M31 185l-4-7m-1 5 7-3M210 184l-69 34"
          strokeDasharray="3 4"
          strokeOpacity=".5"
        />
      </g>
    </svg>
  );
}
function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <button
      className="text-button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("copied");
        } catch {
          setState("failed");
        }
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setState("idle"), 2500);
      }}
      aria-label="Copy response"
    >
      {state === "copied" ? <Check size={14} /> : <Copy size={14} />}
      <span role="status">
        {state === "copied"
          ? "Copied"
          : state === "failed"
            ? "Copy unavailable"
            : "Copy response"}
      </span>
    </button>
  );
}
function ChatMessage({
  message,
  retry,
  busy,
}: {
  message: Message;
  retry: () => void;
  busy: boolean;
}) {
  const assistant = message.role === "assistant";
  return (
    <article
      className={`message ${assistant ? "assistant-message" : "user-message"}`}
      aria-label={assistant ? "Assistant response" : "Your question"}
    >
      <div className={`message-avatar ${assistant ? "assistant-avatar" : ""}`}>
        {assistant ? <Layers3 size={18} /> : <UserRound size={18} />}
      </div>
      <div className="message-main">
        <div className="message-heading">
          <strong>{assistant ? "Smart Civilian" : "You"}</strong>
          {assistant && message.status === "complete" && (
            <span className="mode-label">{message.answerMode === "general" ? "General AI assistant" : "Extractive research"}</span>
          )}
        </div>
        {message.status === "failed" || message.status === "stopped" ? (
          <div className="message-error" role="status">
            <strong>
              {message.status === "stopped"
                ? "Generation stopped"
                : "Unable to complete this response"}
            </strong>
            <p>{message.error || "Please retry your question."}</p>
            <button className="text-button" disabled={busy} onClick={retry}>
              <RefreshCw size={14} />
              Retry question
            </button>
          </div>
        ) : (
          <>
            <div
              className="message-content"
              aria-busy={message.status === "streaming"}
            >
              {assistant
                ? omitDistributionFooter(message.content)
                : message.content}
            </div>
            {message.status === "streaming" && (
              <div className="generating" role="status">
                <LoaderCircle className="spin" size={16} />
                {message.content
                  ? "Retrieving source references…"
                  : "Searching indexed passages…"}
              </div>
            )}
            {assistant && message.status === "complete" && (
              <>
                <SourceCards sources={message.sources} />
                <div className="response-footer">
                  <CopyButton text={omitDistributionFooter(message.content)} />
                  <span>
                    Source excerpts · Not a verified structural design
                  </span>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </article>
  );
}
function Composer({
  busy,
  send,
  stop,
  ready,
  general,
}: {
  general: boolean;
  busy: boolean;
  send: (text: string) => void;
  stop: () => void;
  ready: boolean;
}) {
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const submit = () => {
    if (draft.trim() && !busy && ready && draft.length <= 4000) {
      send(draft);
      setDraft("");
      input.current?.focus();
    }
  };
  return (
    <div className="composer-wrap">
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="sr-only" htmlFor="question">
          Ask a civil engineering question
        </label>
        <textarea
          id="question"
          ref={input}
          value={draft}
          maxLength={4000}
          rows={2}
          placeholder={general || HOSTED ? "Ask about a civil engineering concept…" : "Ask about slab design, reinforcement, or IS 456 provisions…"}
          disabled={!ready}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className="composer-bottom">
          <span className="reference-chip">
            <BookOpen size={14} />
            {general ? "General AI assistant" : HOSTED ? "Hosted chat" : "IS 456:2000"}
            <span className="chip-dot" />
          </span>
          <div className="composer-controls">
            <span className="character-count">
              {draft.length ? `${draft.length} / 4,000` : "Enter to send"}
            </span>
            {busy ? (
              <button
                type="button"
                className="send-button stop-button"
                onClick={stop}
              >
                <Square size={15} fill="currentColor" />
                Stop generation
              </button>
            ) : (
              <button
                type="submit"
                className="send-button"
                disabled={!draft.trim() || !ready}
                aria-label="Send question"
              >
                <MessageSquarePlus size={18} />
                <span>Send</span>
              </button>
            )}
          </div>
        </div>
      </form>
      <div className="composer-caption">
        <span>
          Evidence for learning. Not a substitute for professional engineering
          judgment.
        </span>
        <span>Shift + Enter for a new line</span>
      </div>
    </div>
  );
}
export function ChatWorkspace() {
  const workspace = useWorkspace();
  const health = useHealth();
  const { chatDisabled, generalChat } = health;
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const end = useRef<HTMLDivElement>(null);
  const [showJump, setShowJump] = useState(false);
  const messages = workspace.active?.messages || EMPTY_MESSAGES;
  useEffect(() => {
    if (messages.length && follow.current)
      end.current?.scrollIntoView({ block: "end" });
  }, [messages]);
  useEffect(() => {
    follow.current = true;
    if (workspace.activeId) end.current?.scrollIntoView({ block: "end" });
    else scroll.current?.scrollTo({ top: 0 });
  }, [workspace.activeId]);
  return (
    <div className="chat-workspace">
      <div
        className="chat-scroll"
        ref={scroll}
        onScroll={() => {
          const el = scroll.current;
          if (el) {
            follow.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 100;
            setShowJump(!follow.current);
          }
        }}
      >
        {chatDisabled && (
          <div className="conversation">
            <div className="settings-card" role="status">
              <h2>Research chat is unavailable</h2>
              <p>
                The public release runs the deterministic calculator. Research
                chat stays available in the local installation with an
                authorized corpus and Ollama.
              </p>
              <Link href="/calculator" className="button primary mt-4">
                Open RCC slab calculator
              </Link>
            </div>
          </div>
        )}
        {!messages.length && chatDisabled ? null : !messages.length ? (
          <Welcome
            general={generalChat}
            ask={(q) => void workspace.send(q)}
            disabled={!workspace.ready || workspace.busy || chatDisabled}
          />
        ) : (
          <div className="conversation">
            <div className="conversation-title">
              <span>{generalChat ? "GENERAL AI · NO VERIFIED REFERENCES" : "RESEARCH CONVERSATION"}</span>
              <p>{workspace.active?.title}</p>
            </div>
            {messages.map((message, i) => (
              <ChatMessage
                key={message.id}
                message={message}
                busy={workspace.busy || chatDisabled}
                retry={() => {
                  const question = messages
                    .slice(0, i)
                    .findLast((m) => m.role === "user");
                  if (question)
                    void workspace.send(question.content, message.id);
                }}
              />
            ))}
          </div>
        )}
        <div ref={end} />
      </div>
      {showJump && messages.length > 0 && (
        <button
          className="jump-button"
          onClick={() => {
            follow.current = true;
            end.current?.scrollIntoView({ block: "end" });
          }}
        >
          Jump to latest response
        </button>
      )}
      <Composer
        key={workspace.activeId || "new"}
        busy={workspace.busy}
        general={generalChat}
        send={(q) => {
          follow.current = true;
          void workspace.send(q);
        }}
        stop={workspace.stop}
        ready={workspace.ready && !chatDisabled}
      />
    </div>
  );
}
