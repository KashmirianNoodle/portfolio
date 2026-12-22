import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import * as THREE from "three";
import { useLive } from "./LiveProvider";
import { prefersReducedMotion } from "../../lib/motion";
import { layoutDesign, matchLibrary, totalMs, validateDesign } from "../../lib/design";
import { EXAMPLES, LIBRARY, MIR_STACK } from "../../data/designs";

/*
 * The stack playground. It starts on the system Mir actually runs. Visitors describe any
 * product and an AI system designer (/api/design) returns a backend for it; the scene
 * rebuilds that system and sends a request through it, pausing at each hop for its
 * estimated latency. If the AI is unavailable, the closest pre-built design is used.
 * Requests and AI designs from other visitors arrive over Supabase Realtime in their colour.
 */

const TAP = typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;
const POOL = 48;
const SPEED = 6; // units per second
const STAGGER = 0.16; // seconds between layers when a design builds in
const MY_COLOR = new THREE.Color("#ff5a1f");
const AMBIENT_COLOR = new THREE.Color("#5a5348");
const FAIL_COLOR = new THREE.Color("#ff2d2d");

const DEFAULT = validateDesign(MIR_STACK);
const LIB = Object.fromEntries(LIBRARY.map((d) => [d.id, validateDesign(d)]));

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOutBack = (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
const dwellFor = (ms) => Math.min(1.4, 0.06 + Math.sqrt(ms) / 40); // visual pause, compressed
const fmtMs = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);
const reqId = () => Math.random().toString(16).slice(2, 6);

/* ---------------- 3D ---------------- */

function Packets({ queueRef, pulsesRef, posRef, resetKey }) {
  const meshes = useRef([]);
  const packets = useRef(Array.from({ length: POOL }, () => ({ active: false })));

  // A new design: drop everything in flight.
  useEffect(() => {
    packets.current.forEach((p) => (p.active = false));
  }, [resetKey]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);

    while (queueRef.current.length) {
      const req = queueRef.current.shift();
      const slot = packets.current.find((p) => !p.active);
      if (!slot) break;
      const ids = req.roundTrip ? [...req.ids, ...req.ids.slice(0, -1).reverse()] : req.ids;
      const pts = ids.map((id) => posRef.current[id]);
      if (pts.some((p) => !p)) continue; // packet for a node this design doesn't have
      const dwell = req.roundTrip ? [...req.dwell, ...req.ids.slice(0, -1).map(() => 0.03)] : req.dwell;
      Object.assign(slot, {
        active: true, ids, pts: pts.map((p) => new THREE.Vector3(...p)), dwell, seg: 0, t: 0, wait: dwell[0],
        scale: req.scale, onHop: req.onHop, onDone: req.onDone,
      });
      meshes.current[packets.current.indexOf(slot)].material.color.copy(req.color);
      pulsesRef.current[ids[0]] = 1;
      req.onHop?.(0);
    }

    packets.current.forEach((p, i) => {
      const m = meshes.current[i];
      if (!m) return;
      if (!p.active) {
        m.visible = false;
        return;
      }
      m.visible = true;
      m.scale.setScalar(p.scale);
      if (p.wait > 0) {
        p.wait -= dt;
        m.position.copy(p.pts[p.seg]);
        return;
      }
      if (p.seg >= p.pts.length - 1) {
        p.active = false;
        m.visible = false;
        p.onDone?.();
        return;
      }
      const len = p.pts[p.seg].distanceTo(p.pts[p.seg + 1]) || 0.001;
      p.t += (SPEED * dt) / len;
      if (p.t >= 1) {
        p.seg += 1;
        p.t = 0;
        p.wait = p.dwell[p.seg] ?? 0;
        pulsesRef.current[p.ids[p.seg]] = 1;
        p.onHop?.(p.seg);
        m.position.copy(p.pts[p.seg]);
        return;
      }
      m.position.lerpVectors(p.pts[p.seg], p.pts[p.seg + 1], p.t);
    });
  });

  return (
    <>
      {Array.from({ length: POOL }, (_, i) => (
        <mesh key={i} ref={(el) => (meshes.current[i] = el)} visible={false}>
          <sphereGeometry args={[0.09, 12, 12]} />
          <meshBasicMaterial toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

// Each kind of service gets its own silhouette.
function Shape({ kind }) {
  switch (kind) {
    case "client":
      return <sphereGeometry args={[0.24, 20, 16]} />;
    case "db":
    case "storage":
      return <cylinderGeometry args={[0.22, 0.22, 0.36, 20]} />;
    case "queue":
    case "pubsub":
    case "stream":
      return <boxGeometry args={[0.46, 0.24, 0.24]} />;
    case "cache":
      return <octahedronGeometry args={[0.3, 0]} />;
    case "llm":
      return <dodecahedronGeometry args={[0.29, 0]} />;
    case "external":
      return <torusGeometry args={[0.19, 0.07, 10, 28]} />;
    case "cdn":
    case "gateway":
    case "auth":
      return <tetrahedronGeometry args={[0.34, 0]} />;
    case "realtime":
    case "search":
      return <torusKnotGeometry args={[0.14, 0.05, 48, 8]} />;
    default:
      return <icosahedronGeometry args={[0.28, 0]} />;
  }
}

function ServiceNode({ id, node, pos, delay, flip, pulsesRef, broken, reduced }) {
  const group = useRef();
  const mesh = useRef();
  const mat = useRef();
  const label = useRef();
  const start = useRef(null);
  const compact = useThree((st) => st.size.width < 560);

  useEffect(() => {
    mat.current?.emissive.set(broken ? "#ff2d2d" : "#ff5a1f");
  }, [broken]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    if (start.current === null) start.current = t;
    const k = reduced ? 1 : clamp01((t - start.current - delay) / 0.55);
    const move = 1 - (1 - k) ** 3;
    group.current.position.set(pos[0] * move, pos[1] * move, pos[2] * move);

    const p = pulsesRef.current[id] ?? 0;
    pulsesRef.current[id] = Math.max(0, p - dt * 2.5);
    mesh.current.scale.setScalar(Math.max(0.0001, (k > 0 ? easeOutBack(k) : 0) * (1 + p * 0.45)));
    mesh.current.rotation.y += dt * 0.4;
    mesh.current.rotation.x = Math.sin(t * 0.5 + pos[0]) * 0.3;
    mesh.current.position.x = broken ? Math.sin(t * 38) * 0.03 : 0;
    mat.current.emissiveIntensity = broken ? 0.9 + Math.sin(t * 9) * 0.5 : 0.35 + p * 2.5;
    if (label.current && k < 1.01) label.current.style.opacity = String(k);
  });

  // Phones: one short word per label, alternating above and below so neighbours don't collide.
  const text = compact ? node.label.split(/[\s·/]+/)[0].slice(0, 9) : node.label;
  const labelY = compact && flip ? 0.55 : -0.55;
  return (
    <group ref={group}>
      <mesh ref={mesh}>
        <Shape kind={node.kind} />
        <meshStandardMaterial ref={mat} color="#151310" emissive="#ff5a1f" emissiveIntensity={0.35} flatShading />
      </mesh>
      <Html center position={[0, labelY, 0]} style={{ pointerEvents: "none" }}>
        <span
          ref={label}
          style={{ opacity: reduced ? 1 : 0 }}
          className={`whitespace-nowrap font-mono text-[10px] uppercase tracking-wider ${broken ? "text-[#ff6b6b]" : "text-paper/60"}`}
        >
          {text}
        </span>
      </Html>
    </group>
  );
}

function Edge({ a, b, delay, reduced }) {
  const ref = useRef();
  const start = useRef(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (start.current === null) start.current = t;
    const k = reduced ? 1 : clamp01((t - start.current - delay) / 0.5);
    if (ref.current?.material) ref.current.material.opacity = 0.18 * k;
  });
  return <Line ref={ref} points={[a, b]} color="#ede6d6" lineWidth={1} transparent opacity={reduced ? 0.18 : 0} dashed dashSize={0.15} gapSize={0.1} />;
}

/* Pull the camera back until the whole design fits. */
function FitCamera({ width, height }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const aspect = size.width / size.height;
    camera.position.z = Math.max(9, (width + 2.8) / (2 * tan * aspect), (height + 2.6) / (2 * tan));
    camera.updateProjectionMatrix();
  }, [camera, size, width, height]);
  return null;
}

function Rig({ children }) {
  const group = useRef();
  const { pointer } = useThree();
  useFrame(() => {
    group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, pointer.x * 0.25, 0.05);
    group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, -pointer.y * 0.15, 0.05);
  });
  return <group ref={group}>{children}</group>;
}

/* ---------------- UI ---------------- */

const THINKING = ["reading the brief", "choosing the data stores", "drawing the request path", "estimating latencies", "planning for failure", "pricing it"];

function Thinking() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setI((n) => (n + 1) % THINKING.length), 1100);
    return () => clearInterval(iv);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink/55 backdrop-blur-[2px]">
      <div className="flex items-center gap-3 rounded-full border hairline bg-ink/80 px-4 py-2.5 font-mono text-xs text-paper">
        <span className="h-2 w-2 animate-ping rounded-full bg-signal" />
        {THINKING[i]}…
      </div>
    </div>
  );
}

const SOURCE_LABEL = {
  mine: () => "my real stack",
  ai: (m) => `AI design${m?.model ? ` · ${m.model}` : ""}${m?.scaled ? " · 100×" : ""}`,
  example: () => "pre-built example",
  library: () => "pre-built design",
  remote: (m) => `designed by ${m?.by ?? "a visitor"}`,
};

export default function LiveArchitecture() {
  const { send, subscribe, peers, log: feedLog } = useLive();
  const queueRef = useRef([]);
  const pulsesRef = useRef({});
  const wrapRef = useRef(null);
  const reduced = useMemo(prefersReducedMotion, []);

  const [inView, setInView] = useState(false);
  const [design, setDesign] = useState(DEFAULT);
  const [version, setVersion] = useState(0);
  const [source, setSource] = useState("mine");
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState("idle"); // idle | designing | scaling
  const [notice, setNotice] = useState(null);
  const [prompt, setPrompt] = useState("");
  const [broken, setBroken] = useState(false);
  const [caption, setCaption] = useState(null);
  const [log, setLog] = useState([]);
  const [count, setCount] = useState({ mine: 0, others: 0 });
  const [remote, setRemote] = useState([]);

  const layout = useMemo(() => layoutDesign(design), [design]);
  const posRef = useRef(layout.pos);
  posRef.current = layout.pos;
  const designRef = useRef(design);
  designRef.current = design;
  const brokenRef = useRef(broken);
  brokenRef.current = broken;
  const busy = status !== "idle";

  const nodeById = useMemo(() => Object.fromEntries(design.nodes.map((n) => [n.id, n])), [design]);

  const pushLog = useCallback((entry) => setLog((l) => [entry, ...l].slice(0, 7)), []);

  const fire = useCallback(
    (d, hops, { color = MY_COLOR, who = "you", remote: isRemote = false, async = false, label = "", status: code, track = false, failed = false } = {}) => {
      const roundTrip = !async && d.nodes.find((n) => n.id === hops[0].id)?.kind === "client";
      const ambient = who === "ambient";
      const req = {
        ids: hops.map((h) => h.id),
        dwell: hops.map((h) => dwellFor(h.ms) * (ambient ? 0.4 : 1)),
        roundTrip,
        color,
        scale: ambient ? 0.8 : 1.4,
      };
      if (track) {
        req.onHop = (i) => i < hops.length && setCaption({ label, hop: hops[i], i, n: hops.length, failed, async });
        req.onDone = () => setCaption((c) => (c ? { ...c, done: true, total: totalMs(hops) } : c));
      }
      queueRef.current.push(req);
      if (!ambient) {
        pushLog({ id: reqId(), who, color: `#${color.getHexString()}`, label, code, ms: totalMs(hops), failed });
        setCount((c) => (isRemote ? { ...c, others: c.others + 1 } : { ...c, mine: c.mine + 1 }));
      }
    },
    []
  );

  // Clear the caption a moment after a request finishes.
  useEffect(() => {
    if (!caption?.done) return;
    const t = setTimeout(() => setCaption(null), 2600);
    return () => clearTimeout(t);
  }, [caption]);

  const sendRequest = useCallback(
    (flowIndex) => {
      const d = designRef.current;
      if (brokenRef.current && d.failure?.hops) {
        fire(d, d.failure.hops, { color: FAIL_COLOR, label: d.failure.title, track: true, failed: true, code: "degraded" });
        return;
      }
      const i = flowIndex ?? Math.floor(Math.random() * d.flows.length);
      const f = d.flows[i];
      const code = f.async ? 202 : f.method === "POST" ? 201 : 200;
      fire(d, f.hops, { label: `${f.method} ${f.path}`, async: f.async, track: true, code });
      send("packet", { design: d.id, flow: i });
      feedLog({ type: "packet", name: "you", color: "#ff5a1f", text: `sent ${f.method} ${f.path}` });
    },
    [fire, send, feedLog]
  );

  const applyDesign = useCallback(
    (d, src, m = null) => {
      queueRef.current = [];
      pulsesRef.current = {};
      setDesign(d);
      setSource(src);
      setMeta(m);
      setBroken(false);
      setCaption(null);
      setVersion((v) => v + 1);
      // Once it has built in, send the first request through it.
      const layers = Math.max(0, ...Object.values(layoutDesign(d).layer));
      setTimeout(() => {
        if (designRef.current !== d) return;
        const f = d.flows[0];
        fire(d, f.hops, { label: `${f.method} ${f.path}`, async: f.async, track: true, code: f.async ? 202 : 200 });
      }, reduced ? 200 : (layers * STAGGER + 0.9) * 1000);
    },
    [fire, reduced]
  );

  const callDesigner = async (body) => {
    const res = await fetch("/api/design", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(50000),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, data };
  };

  const designIt = async (text) => {
    const p = text.replace(/\s+/g, " ").trim().slice(0, 140);
    if (p.length < 3 || busy) return;
    setNotice(null);
    const example = EXAMPLES.find(([label]) => label.toLowerCase() === p.toLowerCase());
    if (example) {
      setPrompt(example[0]);
      applyDesign(LIB[example[1]], "example");
      return;
    }
    setStatus("designing");
    try {
      const { ok, data } = await callDesigner({ prompt: p });
      if (data?.refused) {
        setNotice(data.refused);
        return;
      }
      const d = validateDesign(data?.design);
      if (!ok || !d) throw new Error(data?.error || "no design");
      const ai = data.source === "ai";
      applyDesign(d, ai ? "ai" : "library", { model: data.model });
      if (data.notice) setNotice(data.notice);
      if (ai) send("design", { design: d });
    } catch {
      applyDesign(LIB[matchLibrary(p, LIBRARY).id], "library");
      setNotice("Couldn't reach the AI, so this is the closest pre-built design.");
    } finally {
      setStatus("idle");
    }
  };

  const scaleUp = async () => {
    if (busy) return;
    setNotice(null);
    setStatus("scaling");
    try {
      const { ok, data } = await callDesigner({ mode: "scale", base: designRef.current });
      const d = validateDesign(data?.design);
      if (!ok || !d) {
        setNotice(data?.error || "The AI couldn't redesign it just now. Try again in a moment.");
        return;
      }
      applyDesign(d, "ai", { model: data.model, scaled: true });
      send("design", { design: d });
    } catch {
      setNotice("Scaling needs the AI, which isn't reachable right now.");
    } finally {
      setStatus("idle");
    }
  };

  const toggleBreak = () => {
    const next = !broken;
    setBroken(next);
    brokenRef.current = next;
    if (next) sendRequest();
    else setCaption(null);
  };

  // The command palette can fire a request too.
  useEffect(() => {
    const onSend = () => sendRequest();
    window.addEventListener("palette:send-request", onSend);
    return () => window.removeEventListener("palette:send-request", onSend);
  }, [sendRequest]);

  // Requests from other visitors looking at the same design.
  useEffect(
    () =>
      subscribe("packet", (msg) => {
        const d = designRef.current;
        const f = msg.design === d.id ? d.flows[msg.flow] : null;
        if (!f) return;
        fire(d, f.hops, { color: new THREE.Color(msg.color), who: msg.name, remote: true, async: f.async, label: `${f.method} ${f.path}`, code: f.async ? 202 : 200 });
      }),
    [subscribe, fire]
  );

  // AI designs from other visitors: offer them as chips.
  useEffect(
    () =>
      subscribe("design", (msg) => {
        const d = validateDesign(msg.design);
        if (!d) return;
        setRemote((r) => [{ by: String(msg.name ?? "a visitor").slice(0, 24), color: msg.color, design: d }, ...r.filter((x) => x.design.id !== d.id)].slice(0, 3));
        feedLog({ type: "packet", name: msg.name, color: msg.color, text: `designed ${d.title}` });
      }),
    [subscribe, feedLog]
  );

  // Background traffic so the system never looks idle.
  useEffect(() => {
    if (!inView || reduced) return;
    const iv = setInterval(() => {
      const d = designRef.current;
      const hops = brokenRef.current && d.failure?.hops ? d.failure.hops : d.flows[Math.floor(Math.random() * d.flows.length)].hops;
      fire(d, hops, { color: AMBIENT_COLOR, who: "ambient" });
    }, 900);
    return () => clearInterval(iv);
  }, [inView, reduced, fire]);

  // Only render frames while on screen.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.05 });
    if (wrapRef.current) io.observe(wrapRef.current);
    return () => io.disconnect();
  }, []);

  const others = Math.max(0, peers.length - 1);
  const stop = (e) => e.stopPropagation();

  return (
    <section ref={wrapRef} className="relative">
      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <p className="max-w-xl text-dust">
          Describe any product. An AI system designer sketches a backend for it, builds it here, and sends a request through. You start on the
          system I actually run. Latencies and costs are estimates.
        </p>
        <p className="label">
          {count.mine} sent by you · {count.others} from {others > 0 ? `${others} other visitor${others > 1 ? "s" : ""}` : "others"}
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          designIt(prompt);
        }}
        className="mb-3 flex items-center gap-2 rounded-xl border hairline bg-coal p-1.5 transition focus-within:border-signal"
      >
        <span className="pl-3 font-mono text-sm text-signal">❯</span>
        <input
          id="design-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          maxLength={140}
          disabled={busy}
          autoComplete="off"
          aria-label="Describe a product to design"
          placeholder="Describe a product, e.g. a food delivery app"
          className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-[16px] text-paper outline-none placeholder:text-dust/60 md:text-[15px]"
        />
        <button
          disabled={busy || prompt.trim().length < 3}
          className="shrink-0 rounded-lg bg-signal px-4 py-2.5 text-sm font-medium text-ink transition hover:brightness-110 disabled:opacity-40"
        >
          {status === "designing" ? "Designing…" : "Design it"}
        </button>
      </form>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="label mr-1">try</span>
        {EXAMPLES.map(([label]) => (
          <button
            key={label}
            onClick={() => designIt(label)}
            disabled={busy}
            className="rounded-full border hairline px-3 py-1.5 text-paper/80 transition hover:border-signal hover:text-paper disabled:opacity-40"
          >
            {label}
          </button>
        ))}
        {remote.map((r) => (
          <button
            key={r.design.id}
            onClick={() => applyDesign(r.design, "remote", { by: r.by })}
            disabled={busy}
            title={`Designed just now by ${r.by}`}
            className="flex items-center gap-1.5 rounded-full border border-dashed hairline px-3 py-1.5 text-paper/80 transition hover:border-signal disabled:opacity-40"
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: r.color }} />
            {r.by}: {r.design.title}
          </button>
        ))}
      </div>

      {notice && (
        <p role="status" className="mb-4 font-mono text-xs text-[#ffb38f]">
          {notice}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div
          className="relative h-[380px] overflow-hidden rounded-2xl border hairline bg-coal md:h-[460px]"
          onClick={() => !busy && sendRequest()}
          data-cursor="send"
        >
          <Canvas
            frameloop={inView ? "always" : "never"}
            camera={{ position: [0, 0, 9], fov: 50 }}
            dpr={[1, 1.75]}
            gl={{ antialias: true, powerPreference: "high-performance" }}
          >
            <color attach="background" args={["#100f0c"]} />
            <ambientLight intensity={0.3} />
            <pointLight position={[0, 4, 6]} intensity={20} color="#ff5a1f" />
            <FitCamera width={layout.width} height={layout.height} />
            <Rig>
              <group key={`${design.id}-${version}`}>
                {design.edges.map(([a, b]) => (
                  <Edge
                    key={`${a}-${b}`}
                    a={layout.pos[a]}
                    b={layout.pos[b]}
                    delay={Math.max(layout.layer[a], layout.layer[b]) * STAGGER + 0.4}
                    reduced={reduced}
                  />
                ))}
                {design.nodes.map((node) => (
                  <ServiceNode
                    key={node.id}
                    id={node.id}
                    node={node}
                    pos={layout.pos[node.id]}
                    delay={layout.layer[node.id] * STAGGER}
                    flip={layout.layer[node.id] % 2 === 1}
                    pulsesRef={pulsesRef}
                    broken={broken && design.failure?.node === node.id}
                    reduced={reduced}
                  />
                ))}
              </group>
              <Packets queueRef={queueRef} pulsesRef={pulsesRef} posRef={posRef} resetKey={version} />
            </Rig>
            {!reduced && (
              <EffectComposer>
                <Bloom mipmapBlur intensity={1.1} luminanceThreshold={0.2} />
              </EffectComposer>
            )}
          </Canvas>

          <div className="pointer-events-none absolute left-4 right-4 top-4 flex items-start justify-between gap-3">
            <div className="min-w-0 rounded-lg border hairline bg-ink/75 px-3 py-2">
              <p className="truncate text-sm font-medium text-paper">{design.title}</p>
              <p className="truncate font-mono text-[10px] uppercase tracking-wider text-dust">{SOURCE_LABEL[source](meta)}</p>
            </div>
            {source !== "mine" && (
              <button
                onClick={(e) => {
                  stop(e);
                  setNotice(null);
                  applyDesign(DEFAULT, "mine");
                }}
                disabled={busy}
                className="pointer-events-auto shrink-0 rounded-lg border hairline bg-ink/75 px-3 py-2 font-mono text-[11px] text-dust transition hover:border-signal hover:text-paper"
              >
                ↺ my system
              </button>
            )}
          </div>

          <div className="pointer-events-none absolute inset-x-4 bottom-4">
            {caption ? (
              <div className={`rounded-lg border bg-ink/85 px-3 py-2 font-mono text-[11px] ${caption.failed ? "border-[#ff2d2d]/60" : "hairline"}`}>
                <p className="flex justify-between gap-3 text-dust">
                  <span className="truncate">{caption.label}</span>
                  <span className="shrink-0">
                    {caption.done ? (caption.async ? `accepted · work continues in the background` : `done · ${fmtMs(caption.total)} total`) : `${caption.i + 1}/${caption.n}`}
                  </span>
                </p>
                {!caption.done && (
                  <p className="mt-0.5 truncate text-paper">
                    <span className={caption.failed ? "text-[#ff6b6b]" : "text-signal"}>{nodeById[caption.hop.id]?.label}</span>
                    <span className="text-dust"> · {fmtMs(caption.hop.ms)}</span>
                    {caption.hop.note && <span> · {caption.hop.note}</span>}
                  </p>
                )}
              </div>
            ) : (
              <span className="rounded-md border hairline bg-ink/70 px-2 py-1 font-mono text-[10px] text-dust">
                {TAP ? "tap" : "click"} anywhere to send a request
              </span>
            )}
          </div>

          {busy && <Thinking />}
        </div>

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            {design.flows.map((f, i) => (
              <button
                key={`${design.id}-${i}`}
                onClick={() => sendRequest(i)}
                disabled={busy}
                title={f.name}
                className="rounded-lg border hairline bg-coal px-3 py-2 text-left font-mono text-[11px] transition hover:border-signal hover:bg-signal/10 disabled:opacity-40"
              >
                <span className={f.method === "GET" ? "text-live" : "text-signal"}>{f.method}</span>
                <span className="block truncate text-paper/70">{f.path}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {design.failure && (
              <button
                onClick={toggleBreak}
                disabled={busy}
                className={`rounded-lg border px-3 py-2.5 text-left text-[13px] transition disabled:opacity-40 ${
                  broken ? "border-[#ff2d2d]/60 bg-[#ff2d2d]/10 text-paper" : "hairline text-paper/85 hover:border-[#ff2d2d]/60"
                }`}
              >
                {broken ? "Fix it" : "Break something"}
              </button>
            )}
            {!meta?.scaled && (
              <button
                onClick={scaleUp}
                disabled={busy}
                className="rounded-lg border hairline px-3 py-2.5 text-left text-[13px] text-paper/85 transition hover:border-signal disabled:opacity-40"
              >
                {status === "scaling" ? "Scaling…" : "Make it 100× bigger"}
              </button>
            )}
          </div>

          {broken && design.failure && (
            <p className="rounded-lg border border-[#ff2d2d]/40 bg-[#ff2d2d]/5 px-3 py-2 text-[13px] text-paper/85">
              <span className="text-[#ff6b6b]">{design.failure.title}.</span> {design.failure.effect}
            </p>
          )}

          <div className="min-h-[160px] flex-1 rounded-xl border hairline bg-coal p-3 font-mono text-[11px]">
            <p className="mb-2 text-dust">$ tail -f access.log</p>
            {log.length === 0 && <p className="text-dust/60">waiting for requests…</p>}
            <ul className="space-y-1.5">
              {log.map((e) => (
                <li key={e.id} className="flex animate-[fadeIn_.3s_ease-out] gap-2">
                  <span style={{ color: e.color }}>●</span>
                  <span className="w-14 shrink-0 truncate text-dust">{e.who}</span>
                  <span className="truncate text-paper/85" title={e.label}>
                    {e.label}
                  </span>
                  <span className={`ml-auto shrink-0 ${e.failed ? "text-[#ff6b6b]" : "text-dust"}`}>
                    {e.code} · {fmtMs(e.ms)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {design.summary && (
        <div className="mt-4 grid gap-3 md:grid-cols-[1.3fr_1fr_1fr]">
          <div className="rounded-xl border hairline bg-coal p-4">
            <p className="label mb-2">the design</p>
            <p className="text-[15px] text-paper/90">{design.summary}</p>
            {design.tradeoffs.length > 0 && (
              <ul className="mt-3 space-y-1.5 text-[13px] text-paper/75">
                {design.tradeoffs.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="text-signal">→</span>
                    {t}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-xl border hairline bg-coal p-4">
            <p className="label mb-2">rough cost</p>
            <p className="font-serif text-3xl italic leading-tight text-paper">{design.cost || "—"}</p>
          </div>
          <div className="rounded-xl border hairline bg-coal p-4">
            <p className="label mb-2">breaks first at scale</p>
            <p className="text-[15px] text-paper/90">{design.breaksFirst || "—"}</p>
          </div>
        </div>
      )}
    </section>
  );
}
