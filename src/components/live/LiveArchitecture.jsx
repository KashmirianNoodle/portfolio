import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import * as THREE from "three";
import { useLive } from "./LiveProvider";
import { prefersReducedMotion } from "../../lib/motion";

/*
 * A playable model of the kind of serverless stack I build.
 * Click to send a request; packets travel through the services.
 * Requests fired by other visitors arrive over Supabase Realtime and show in their color.
 * The traffic and latencies are simulated: no real API is called.
 */

// Touch screens: say "tap", not "click".
const TAP = typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;
const NODES = {
  client: { pos: [-5, 0, 0], label: "Client", short: "Client" },
  gateway: { pos: [-3, 0, 0], label: "API Gateway", short: "APIGW" },
  lambda: { pos: [-0.8, 0, 0], label: "Lambda · Express", short: "Lambda" },
  redis: { pos: [1.6, 1.7, 0.4], label: "Redis", short: "Redis" },
  postgres: { pos: [2, 0.2, -0.4], label: "PostgreSQL", short: "PG" },
  bedrock: { pos: [4.2, 1.5, 0], label: "Bedrock LLM", short: "LLM" },
  sns: { pos: [1.2, -1.6, 0.3], label: "SNS", short: "SNS" },
  sqs: { pos: [3.2, -1.9, 0], label: "SQS", short: "SQS" },
  worker: { pos: [5.1, -1.2, -0.2], label: "Notify Lambda", short: "Notify" },
};

const EDGES = [
  ["client", "gateway"],
  ["gateway", "lambda"],
  ["lambda", "redis"],
  ["lambda", "postgres"],
  ["postgres", "bedrock"],
  ["lambda", "sns"],
  ["sns", "sqs"],
  ["sqs", "worker"],
];

export const ROUTES = [
  { key: "cache", method: "GET", path: "/v1/patients/:id", hops: ["client", "gateway", "lambda", "redis"], roundTrip: true, latency: [4, 12], status: 200 },
  { key: "db", method: "GET", path: "/v1/visits", hops: ["client", "gateway", "lambda", "postgres"], roundTrip: true, latency: [24, 70], status: 200 },
  { key: "llm", method: "POST", path: "/v1/notes/generate", hops: ["client", "gateway", "lambda", "postgres", "bedrock"], roundTrip: true, latency: [900, 2400], status: 201 },
  { key: "notify", method: "POST", path: "/v1/reminders", hops: ["client", "gateway", "lambda", "sns", "sqs", "worker"], roundTrip: false, latency: [18, 40], status: 202 },
];

const POOL = 48;
const SPEED = 6; // units per second
const MY_COLOR = new THREE.Color("#ff5a1f");
const AMBIENT_COLOR = new THREE.Color("#5a5348");

function buildPath(route) {
  const fwd = route.hops.map((h) => new THREE.Vector3(...NODES[h].pos));
  const pts = route.roundTrip ? [...fwd, ...fwd.slice(0, -1).reverse()] : fwd;
  const lens = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = pts[i].distanceTo(pts[i + 1]);
    lens.push(l);
    total += l;
  }
  return { pts, lens, total };
}

function Packets({ queueRef, pulsesRef }) {
  const meshes = useRef([]);
  const packets = useRef(Array.from({ length: POOL }, () => ({ active: false })));
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    // Spawn queued packets
    while (queueRef.current.length) {
      const req = queueRef.current.shift();
      const slot = packets.current.find((p) => !p.active);
      if (!slot) break;
      Object.assign(slot, { active: true, dist: 0, ...buildPath(req.route), color: req.color, hops: req.route.hops, scale: req.scale ?? 1 });
      const m = meshes.current[packets.current.indexOf(slot)];
      m.material.color.copy(req.color);
    }

    packets.current.forEach((p, i) => {
      const m = meshes.current[i];
      if (!m) return;
      if (!p.active) {
        m.visible = false;
        return;
      }
      const prevSeg = segAt(p, p.dist);
      p.dist += SPEED * dt;
      if (p.dist >= p.total) {
        p.active = false;
        m.visible = false;
        pulse(pulsesRef, p.pts[p.pts.length - 1]);
        return;
      }
      const seg = segAt(p, p.dist);
      if (seg.index !== prevSeg.index) pulse(pulsesRef, p.pts[seg.index]);
      tmp.copy(p.pts[seg.index]).lerp(p.pts[seg.index + 1], seg.t);
      m.position.copy(tmp);
      m.scale.setScalar(p.scale);
      m.visible = true;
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

function segAt(p, dist) {
  let d = dist;
  for (let i = 0; i < p.lens.length; i++) {
    if (d <= p.lens[i]) return { index: i, t: d / p.lens[i] };
    d -= p.lens[i];
  }
  return { index: p.lens.length - 1, t: 1 };
}

function pulse(pulsesRef, point) {
  for (const [key, n] of Object.entries(NODES)) {
    if (point.x === n.pos[0] && point.y === n.pos[1]) {
      pulsesRef.current[key] = 1;
      return;
    }
  }
}

function ServiceNode({ id, node, pulsesRef }) {
  const ref = useRef();
  const mat = useRef();
  const compact = useThree((st) => st.size.width < 560);
  useFrame((state, dt) => {
    const p = pulsesRef.current[id] ?? 0;
    pulsesRef.current[id] = Math.max(0, p - dt * 2.5);
    const s = 1 + p * 0.45;
    ref.current.scale.setScalar(s);
    ref.current.rotation.y += dt * 0.4;
    ref.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.5 + node.pos[0]) * 0.3;
    mat.current.emissiveIntensity = 0.35 + p * 2.5;
  });
  return (
    <group position={node.pos}>
      <mesh ref={ref}>
        <icosahedronGeometry args={[0.28, 0]} />
        <meshStandardMaterial ref={mat} color="#151310" emissive="#ff5a1f" emissiveIntensity={0.35} flatShading />
      </mesh>
      <Html center position={[0, -0.55, 0]} style={{ pointerEvents: "none" }}>
        <span className="whitespace-nowrap text-[10px] uppercase tracking-wider text-paper/60 font-mono">{compact ? node.short : node.label}</span>
      </Html>
    </group>
  );
}

/* Pull the camera back on narrow screens so the whole stack (~12 units wide) fits. */
function FitCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / size.height;
    const visiblePerUnitZ = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect;
    camera.position.z = Math.max(9, 12.5 / visiblePerUnitZ);
    camera.updateProjectionMatrix();
  }, [camera, size]);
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

const rand = ([a, b]) => Math.round(a + Math.random() * (b - a));
const reqId = () => Math.random().toString(16).slice(2, 6);

export default function LiveArchitecture() {
  const { send, subscribe, peers, log: feedLog } = useLive();
  const queueRef = useRef([]);
  const pulsesRef = useRef({});
  const wrapRef = useRef(null);
  const [inView, setInView] = useState(false);
  const [log, setLog] = useState([]);
  const [count, setCount] = useState({ mine: 0, others: 0 });
  const reduced = useMemo(prefersReducedMotion, []);

  const pushLog = useCallback((entry) => setLog((l) => [entry, ...l].slice(0, 7)), []);

  const fire = useCallback(
    (route, { color = MY_COLOR, who = "you", remote = false } = {}) => {
      queueRef.current.push({ route, color, scale: remote || who === "you" ? 1.4 : 0.8 });
      if (who !== "ambient") {
        pushLog({ id: reqId(), who, color: `#${color.getHexString()}`, route, latency: rand(route.latency) });
        setCount((c) => (remote ? { ...c, others: c.others + 1 } : { ...c, mine: c.mine + 1 }));
      }
    },
    [pushLog]
  );

  const sendRequest = (key) => {
    const route = key ? ROUTES.find((r) => r.key === key) : ROUTES[Math.floor(Math.random() * ROUTES.length)];
    fire(route);
    send("packet", { route: route.key });
    feedLog({ type: "packet", name: "you", color: "#ff5a1f", text: `sent ${route.method} ${route.path}` });
  };

  // The command palette can fire a request too.
  const sendRef = useRef(sendRequest);
  sendRef.current = sendRequest;
  useEffect(() => {
    const onSend = () => sendRef.current();
    window.addEventListener("palette:send-request", onSend);
    return () => window.removeEventListener("palette:send-request", onSend);
  }, []);

  // Requests from other visitors
  useEffect(
    () =>
      subscribe("packet", (msg) => {
        const route = ROUTES.find((r) => r.key === msg.route);
        if (!route) return;
        fire(route, { color: new THREE.Color(msg.color), who: msg.name, remote: true });
        feedLog({ type: "packet", name: msg.name, color: msg.color, text: `sent ${route.method} ${route.path}` });
      }),
    [subscribe, fire, feedLog]
  );

  // Background traffic so the system never looks idle
  useEffect(() => {
    if (!inView || reduced) return;
    const iv = setInterval(() => {
      fire(ROUTES[Math.floor(Math.random() * ROUTES.length)], { color: AMBIENT_COLOR, who: "ambient" });
    }, 900);
    return () => clearInterval(iv);
  }, [inView, reduced, fire]);

  // Only render frames while on screen
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.05 });
    if (wrapRef.current) io.observe(wrapRef.current);
    return () => io.disconnect();
  }, []);

  const edgePoints = useMemo(() => EDGES.map(([a, b]) => [NODES[a].pos, NODES[b].pos]), []);
  const others = Math.max(0, peers.length - 1);

  return (
    <section ref={wrapRef} className="relative">
      <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <p className="max-w-xl text-dust">
          A model of the serverless architecture I build (traffic and latencies are simulated). {TAP ? "Tap" : "Click"} the scene or pick an endpoint.
          When other visitors fire requests, they arrive here in their own color, in real time.
        </p>
        <p className="label">
          {count.mine} sent by you · {count.others} from {others > 0 ? `${others} other visitor${others > 1 ? "s" : ""}` : "others"}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div
          className="relative h-[380px] md:h-[440px] rounded-2xl border hairline bg-coal overflow-hidden"
          onClick={() => sendRequest()}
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
            <FitCamera />
            <Rig>
              {edgePoints.map((pts, i) => (
                <Line key={i} points={pts} color="#ede6d6" lineWidth={1} transparent opacity={0.18} dashed dashSize={0.15} gapSize={0.1} />
              ))}
              {Object.entries(NODES).map(([id, node]) => (
                <ServiceNode key={id} id={id} node={node} pulsesRef={pulsesRef} />
              ))}
              <Packets queueRef={queueRef} pulsesRef={pulsesRef} />
            </Rig>
            {!reduced && (
              <EffectComposer>
                <Bloom mipmapBlur intensity={1.1} luminanceThreshold={0.2} />
              </EffectComposer>
            )}
          </Canvas>

          <div className="pointer-events-none absolute left-4 top-4 rounded-md border hairline bg-ink/70 px-2 py-1 text-[10px] text-dust font-mono">
            {TAP ? "tap" : "click"} anywhere to send a request
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            {ROUTES.map((r) => (
              <button
                key={r.key}
                onClick={() => sendRequest(r.key)}
                className="rounded-lg border hairline bg-coal px-3 py-2 text-left text-[11px] hover:border-signal hover:bg-signal/10 transition font-mono"
              >
                <span className={r.method === "GET" ? "text-live" : "text-signal"}>{r.method}</span>
                <span className="block truncate text-paper/70" title={r.path}>{r.path}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 rounded-xl border hairline bg-coal p-3 text-[11px] font-mono min-h-[180px]">
            <p className="mb-2 text-dust">$ tail -f access.log</p>
            {log.length === 0 && <p className="text-dust/60">waiting for requests…</p>}
            <ul className="space-y-1.5">
              {log.map((e) => (
                <li key={e.id} className="flex gap-2 animate-[fadeIn_.3s_ease-out]">
                  <span style={{ color: e.color }}>●</span>
                  <span className="text-dust w-14 shrink-0 truncate">{e.who}</span>
                  <span className="truncate text-paper/85">
                    {e.route.method} {e.route.path}
                  </span>
                  <span className="ml-auto shrink-0 text-dust">
                    {e.route.status} · {e.latency}ms
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
