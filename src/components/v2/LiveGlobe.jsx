import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { useLive } from "../live/LiveProvider";
import { profile } from "../../data/content";
import { prefersReducedMotion } from "../../lib/motion";
import { buildLandDots } from "../../lib/landDots";

const TOUCH = typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;
const R = 2;
const DEG = Math.PI / 180;

export function latLonToVec3(lat, lon, r = R) {
  const phi = (90 - lat) * DEG;
  const theta = (lon + 180) * DEG;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}

function useLandDots() {
  const [positions, setPositions] = useState(null);
  useEffect(() => {
    // Defer one frame so the first paint isn't blocked.
    const id = requestAnimationFrame(() => setPositions(buildLandDots({ radius: R, step: 1.5 })));
    return () => cancelAnimationFrame(id);
  }, []);
  return positions;
}

function Land({ positions }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return g;
  }, [positions]);
  return (
    <points geometry={geo}>
      <pointsMaterial size={0.03} color="#b5ad9c" transparent opacity={0.9} sizeAttenuation />
    </points>
  );
}

function Marker({ lat, lon, color, size = 0.035, pulse = true }) {
  const ring = useRef();
  const pos = useMemo(() => latLonToVec3(lat, lon, R * 1.005), [lat, lon]);
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), pos.clone().normalize()), [pos]);
  useFrame((s) => {
    if (!ring.current || !pulse) return;
    const t = (s.clock.elapsedTime * 0.8) % 1;
    ring.current.scale.setScalar(1 + t * 1.8);
    ring.current.material.opacity = 1 - t;
  });
  return (
    <group position={pos} quaternion={quat}>
      <mesh>
        <circleGeometry args={[size, 20]} />
        <meshBasicMaterial color={color} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {pulse && (
        <mesh ref={ring}>
          <ringGeometry args={[size * 1.2, size * 1.45, 32]} />
          <meshBasicMaterial color={color} transparent toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

function Arc({ from, to, color }) {
  const line = useRef();
  const points = useMemo(() => {
    const a = latLonToVec3(from.lat, from.lon);
    const b = latLonToVec3(to.lat, to.lon);
    const dist = a.distanceTo(b);
    const mid = a.clone().add(b).multiplyScalar(0.5).normalize().multiplyScalar(R + dist * 0.35);
    return new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(48);
  }, [from.lat, from.lon, to.lat, to.lon]);
  useFrame((_, dt) => {
    if (line.current?.material) line.current.material.dashOffset -= dt * 0.6;
  });
  if (from.lat === to.lat && from.lon === to.lon) return null;
  return <Line ref={line} points={points} color={color} lineWidth={1.4} dashed dashSize={0.12} gapSize={0.08} transparent opacity={0.9} />;
}

function Globe({ peers, me }) {
  const land = useLandDots();
  const home = profile.home;
  const startRotation = useMemo(() => -(home.lon + 90) * DEG, [home.lon]);

  return (
    <group rotation={[0.45, startRotation, 0]}>
      {/* Occluder so back-side dots don't show through */}
      <mesh>
        <sphereGeometry args={[R * 0.985, 64, 64]} />
        <meshBasicMaterial color="#0c0b09" />
      </mesh>
      {/* Atmosphere rim */}
      <mesh scale={1.08}>
        <sphereGeometry args={[R, 64, 64]} />
        <meshBasicMaterial color="#ff5a1f" transparent opacity={0.025} side={THREE.BackSide} />
      </mesh>
      {land && <Land positions={land} />}

      <Marker lat={home.lat} lon={home.lon} color="#ff5a1f" size={0.045} />
      {peers.map((p) =>
        typeof p.lat === "number" ? (
          <group key={p.id}>
            <Marker lat={p.lat} lon={p.lon} color={p.color} size={p.id === me?.id ? 0.04 : 0.035} />
            <Arc from={p} to={home} color={p.color} />
          </group>
        ) : null
      )}
    </group>
  );
}

export default function LiveGlobe({ className = "" }) {
  const { peers, me } = useLive();
  const wrap = useRef(null);
  const [inView, setInView] = useState(true);
  const reduced = useMemo(prefersReducedMotion, []);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting));
    if (wrap.current) io.observe(wrap.current);
    return () => io.disconnect();
  }, []);

  // Show myself even before realtime connects.
  const list = peers.length ? peers : me ? [me] : [];

  return (
    <div ref={wrap} className={className} data-cursor="drag">
      {/* On touch screens the globe fills the first screen; dragging it would swallow every
          swipe, so it only auto-rotates there and touches fall through to scroll the page.
          Possible later: let touch users spin it too, with sideways swipes rotating the globe
          and up/down swipes scrolling the page. That means touch-action: pan-y on the canvas,
          OrbitControls rotating on the horizontal axis only (minPolarAngle = maxPolarAngle),
          and checking it doesn't feel sticky on iOS Safari and Android Chrome. */}
      <Canvas
        frameloop={inView ? "always" : "never"}
        camera={{ position: [0, 0, 7.4], fov: 40 }}
        dpr={[1, 1.75]}
        style={TOUCH ? { pointerEvents: "none" } : undefined}
      >
        <Globe peers={list} me={me} />
        <OrbitControls enablePan={false} enableZoom={false} enableRotate={!TOUCH} autoRotate={!reduced} autoRotateSpeed={0.35} rotateSpeed={0.5} />
      </Canvas>
    </div>
  );
}
