import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import { getVisitorId } from "../../lib/visitorId";
import { profile } from "../../data/content";

const TOPICS = [
  ["job", "A job"],
  ["project", "A project"],
  ["hello", "Just saying hi"],
];
const MAX = 2000;
const field =
  "w-full rounded-xl border hairline bg-ink px-4 py-3 text-[16px] text-paper placeholder:text-dust/60 outline-none transition focus:border-signal";

/*
 * Contact form → POST /api/contact (saved to Supabase, emailed via Resend).
 * `website` is a honeypot people never see; `elapsed` lets the server drop
 * instant bot submissions.
 */
export default function ContactForm() {
  const [form, setForm] = useState({ topic: "", name: "", email: "", message: "", website: "" });
  const [status, setStatus] = useState("idle"); // idle | sending | sent
  const [error, setError] = useState("");
  const mountedAt = useRef(Date.now());
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (status === "sending") return;
    if (!form.topic) return setError("Pick what it's about.");
    setStatus("sending");
    setError("");
    try {
      const r = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, elapsed: Date.now() - mountedAt.current, visitor_id: getVisitorId() }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `Couldn't send (HTTP ${r.status}).`);
      setStatus("sent");
    } catch (err) {
      setStatus("idle");
      setError(err.message === "Failed to fetch" ? "No connection. Try again, or email me." : err.message);
    }
  };

  const reset = () => {
    setForm((f) => ({ ...f, topic: "", message: "" }));
    setStatus("idle");
  };

  return (
    <div className="relative rounded-2xl border hairline bg-coal p-5 md:p-7">
      <AnimatePresence mode="wait" initial={false}>
        {status === "sent" ? (
          <motion.div
            key="sent"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex min-h-[360px] flex-col items-start justify-center"
            role="status"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-live/15 text-live">
              <Check size={22} />
            </span>
            <p className="mt-5 text-3xl font-semibold tracking-tight">
              Sent. <span className="font-serif italic font-normal text-signal">Thanks, {form.name.split(" ")[0]}.</span>
            </p>
            <p className="mt-3 max-w-sm text-dust">
              It's in my inbox. I'll reply to <span className="text-paper">{form.email}</span>, usually within a day.
            </p>
            <button onClick={reset} className="label mt-6 rounded-full border hairline px-4 py-2 transition hover:border-signal hover:text-signal">
              send another
            </button>
          </motion.div>
        ) : (
          <motion.form
            key="form"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={submit}
            aria-label="Contact form"
          >
            <p className="label">
              <span className="text-signal">→</span> send a message
            </p>

            <fieldset className="mt-4">
              <legend className="sr-only">What's it about?</legend>
              <div className="flex flex-wrap gap-2">
                {TOPICS.map(([id, label]) => (
                  <label
                    key={id}
                    className={`cursor-pointer rounded-full border px-4 py-2 text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-signal ${
                      form.topic === id ? "border-signal bg-signal text-ink" : "hairline text-paper/80 hover:border-paper/40"
                    }`}
                  >
                    <input type="radio" name="topic" value={id} checked={form.topic === id} onChange={set("topic")} className="sr-only" />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label>
                <span className="sr-only">Your name</span>
                <input id="contact-name" required maxLength={80} autoComplete="name" placeholder="Your name" value={form.name} onChange={set("name")} className={field} />
              </label>
              <label>
                <span className="sr-only">Your email</span>
                <input type="email" required maxLength={120} autoComplete="email" placeholder="you@company.com" value={form.email} onChange={set("email")} className={field} />
              </label>
            </div>

            <label className="mt-3 block">
              <span className="sr-only">Message</span>
              <textarea
                required
                minLength={10}
                maxLength={MAX}
                rows={5}
                placeholder="What are you building?"
                value={form.message}
                onChange={set("message")}
                className={`${field} resize-y min-h-[130px]`}
              />
            </label>

            {/* Honeypot: hidden from people and screen readers, irresistible to form-filling bots. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Website
                <input tabIndex={-1} autoComplete="off" name="website" value={form.website} onChange={set("website")} />
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className={`font-mono text-xs ${error ? "text-signal" : "text-dust"}`} role={error ? "alert" : undefined}>
                {error || (form.message.length > MAX * 0.8 ? `${form.message.length}/${MAX}` : `goes straight to ${profile.name.split(" ")[0]}'s inbox`)}
              </p>
              <button
                disabled={status === "sending"}
                className="group flex items-center gap-2 rounded-full bg-paper px-6 py-3 font-medium text-ink transition hover:bg-signal disabled:opacity-60"
              >
                {status === "sending" ? "Sending…" : "Send"}
                <ArrowRight size={16} className="transition group-hover:translate-x-0.5" />
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
