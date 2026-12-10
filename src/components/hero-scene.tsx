"use client";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Float } from "@react-three/drei";
import { useReducedMotion } from "motion/react";
import { catchError } from "next/error";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Group } from "three";
import { webglAvailable } from "@/lib/webgl";
import { HeroFallback } from "./hero-fallback";

const C = { cream: "#fff3e2", ink: "#141216", lime: "#d4f54c", coral: "#ff6a55", sun: "#ffc93e", cobalt: "#2456ff", pink: "#ff93cd" };

function Mat({ color }: { color: string }) {
  return <meshStandardMaterial color={color} roughness={0.55} metalness={0.02} />;
}

/* Geometric pieces built from primitives, matching the 2D set. */
function Pawn({ color }: { color: string }) {
  return <group>
    <mesh position-y={0.06} castShadow><boxGeometry args={[0.7, 0.12, 0.7]} /><Mat color={color} /></mesh>
    <mesh position-y={0.35} castShadow><boxGeometry args={[0.32, 0.46, 0.32]} /><Mat color={color} /></mesh>
    <mesh position-y={0.82} castShadow><sphereGeometry args={[0.3, 48, 32]} /><Mat color={color} /></mesh>
  </group>;
}
function Rook({ color }: { color: string }) {
  return <group>
    <mesh position-y={0.06} castShadow><boxGeometry args={[0.8, 0.12, 0.8]} /><Mat color={color} /></mesh>
    <mesh position-y={0.55} castShadow><boxGeometry args={[0.62, 0.86, 0.62]} /><Mat color={color} /></mesh>
    {[-0.21, 0.21].flatMap((x) => [-0.21, 0.21].map((z) => (
      <mesh key={`${x}${z}`} position={[x, 1.1, z]} castShadow><boxGeometry args={[0.2, 0.24, 0.2]} /><Mat color={color} /></mesh>
    )))}
  </group>;
}
function Knight({ color }: { color: string }) {
  return <group>
    <mesh position-y={0.06} castShadow><boxGeometry args={[0.8, 0.12, 0.8]} /><Mat color={color} /></mesh>
    <mesh position={[-0.12, 0.62, 0]} castShadow><boxGeometry args={[0.38, 1.0, 0.5]} /><Mat color={color} /></mesh>
    <mesh position={[0.12, 1.02, 0]} castShadow><boxGeometry args={[0.86, 0.36, 0.5]} /><Mat color={color} /></mesh>
  </group>;
}
function Bishop({ color }: { color: string }) {
  return <group>
    <mesh position-y={0.06} castShadow><boxGeometry args={[0.8, 0.12, 0.8]} /><Mat color={color} /></mesh>
    <mesh position-y={0.42} castShadow><cylinderGeometry args={[0.14, 0.3, 0.62, 40]} /><Mat color={color} /></mesh>
    <mesh position-y={0.98} rotation-z={Math.PI / 4} castShadow><boxGeometry args={[0.16, 0.74, 0.3]} /><Mat color={color} /></mesh>
    <mesh position-y={0.98} rotation-z={-Math.PI / 4} castShadow><boxGeometry args={[0.16, 0.74, 0.3]} /><Mat color={color} /></mesh>
  </group>;
}
function Queen({ color }: { color: string }) {
  return <group>
    <mesh position-y={0.06} castShadow><boxGeometry args={[0.86, 0.12, 0.86]} /><Mat color={color} /></mesh>
    <mesh position-y={0.55} castShadow><cylinderGeometry args={[0.2, 0.38, 0.88, 48]} /><Mat color={color} /></mesh>
    <mesh position-y={1.26} castShadow><sphereGeometry args={[0.36, 48, 32]} /><Mat color={color} /></mesh>
  </group>;
}
function King({ color }: { color: string }) {
  return <group>
    <mesh position-y={0.06} castShadow><boxGeometry args={[0.9, 0.12, 0.9]} /><Mat color={color} /></mesh>
    <mesh position-y={0.62} castShadow><boxGeometry args={[0.5, 1.0, 0.5]} /><Mat color={color} /></mesh>
    <mesh position-y={1.5} rotation={[Math.PI / 4, 0, Math.PI / 4]} castShadow><boxGeometry args={[0.52, 0.52, 0.52]} /><Mat color={color} /></mesh>
  </group>;
}

const pointer = { over: () => { document.body.style.cursor = "pointer"; }, out: () => { document.body.style.cursor = ""; } };

function Board({ onPlay }: { onPlay: () => void }) {
  const cells = Array.from({ length: 16 }, (_, i) => ({ x: (i % 4) - 1.5, z: Math.floor(i / 4) - 1.5, dark: ((i % 4) + Math.floor(i / 4)) % 2 === 1 }));
  return <group onClick={(e) => { e.stopPropagation(); onPlay(); }} onPointerOver={pointer.over} onPointerOut={pointer.out}>
    <mesh position-y={-0.2} receiveShadow castShadow><boxGeometry args={[4.3, 0.3, 4.3]} /><Mat color={C.ink} /></mesh>
    {cells.map((c, i) => (
      <mesh key={i} position={[c.x, -0.02, c.z]} receiveShadow><boxGeometry args={[0.98, 0.08, 0.98]} /><Mat color={c.dark ? C.lime : C.cream} /></mesh>
    ))}
  </group>;
}

/** Click a piece and it hops and spins. */
function Hop({ children, still, ...rest }: { children: ReactNode; still: boolean; position?: [number, number, number]; rotation?: [number, number, number]; scale?: number }) {
  const g = useRef<Group>(null);
  const t0 = useRef(-1);
  const clock = useThree((s) => s.clock);
  useFrame((state) => {
    const el = g.current;
    if (!el || t0.current < 0) return;
    const t = (state.clock.elapsedTime - t0.current) / 0.8;
    if (t >= 1) { el.position.y = 0; el.rotation.y = 0; el.scale.setScalar(1); t0.current = -1; return; }
    const squash = t < 0.12 ? 1 - Math.sin((t / 0.12) * Math.PI) * 0.18 : 1;
    el.position.y = Math.sin(Math.PI * Math.min(1, t * 1.05)) * 1.2;
    el.rotation.y = (1 - Math.pow(1 - t, 3)) * Math.PI * 2;
    el.scale.set(1 + (1 - squash) * 0.6, squash, 1 + (1 - squash) * 0.6);
  });
  const hop = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (!still && t0.current < 0) t0.current = clock.elapsedTime; };
  return <group {...rest}><group ref={g} onClick={hop} onPointerOver={pointer.over} onPointerOut={pointer.out}>{children}</group></group>;
}

function Floaty({ children, still, speed = 1.4 }: { children: ReactNode; still: boolean; speed?: number }) {
  if (still) return <>{children}</>;
  return <Float speed={speed} rotationIntensity={0.18} floatIntensity={0.5}>{children}</Float>;
}

function Rig({ still, onPlay }: { still: boolean; onPlay: () => void }) {
  const g = useRef<Group>(null);
  useFrame((state) => {
    if (!g.current || still) return;
    g.current.rotation.y += (state.pointer.x * 0.35 - 0.55 - g.current.rotation.y) * 0.05;
    g.current.rotation.x += (-state.pointer.y * 0.12 + 0.05 - g.current.rotation.x) * 0.05;
  });
  return <group ref={g} rotation={[0.05, -0.55, 0]}>
    <Board onPlay={onPlay} />
    <Hop still={still} position={[-0.5, 0.02, -0.5]}><King color={C.coral} /></Hop>
    <Hop still={still} position={[0.5, 0.02, 0.5]}><Queen color={C.sun} /></Hop>
    <Hop still={still} position={[1.5, 0.02, -0.5]}><Rook color={C.cream} /></Hop>
    <Hop still={still} position={[-1.5, 0.02, 0.5]}><Pawn color={C.ink} /></Hop>
    <Floaty still={still}><Hop still={still} position={[1.9, 1.7, 1.2]} rotation={[0.3, 0.6, 0.25]}><Knight color={C.cobalt} /></Hop></Floaty>
    <Floaty still={still} speed={1.1}><Hop still={still} position={[-2.1, 2.0, -1.1]} rotation={[-0.25, 0.4, -0.3]}><Bishop color={C.pink} /></Hop></Floaty>
    <Floaty still={still} speed={1.7}><Hop still={still} position={[0.2, 2.6, -2.2]} rotation={[0.4, 0, 0.5]} scale={0.7}><Pawn color={C.lime} /></Hop></Floaty>
  </group>;
}

/** Static fallback that also tells the intro loader the hero is ready. */
function ReadyFallback() {
  useEffect(() => { window.dispatchEvent(new Event("hero-ready")); }, []);
  return <HeroFallback />;
}

/** If WebGL fails while the scene mounts (e.g. context creation), show the static art instead of crashing the page. */
const SceneBoundary = catchError(function SceneError() {
  return <ReadyFallback />;
});

export default function HeroScene({ onPlay }: { onPlay: () => void }) {
  const [gl] = useState(webglAvailable);
  if (!gl) return <ReadyFallback />;
  return <SceneBoundary><Scene onPlay={onPlay} /></SceneBoundary>;
}

function Scene({ onPlay }: { onPlay: () => void }) {
  const still = useReducedMotion() ?? false;
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.01 });
    io.observe(el);
    return () => { io.disconnect(); pointer.out(); };
  }, []);
  return (
    <div ref={wrap} className="hero-canvas" aria-hidden="true">
      <Canvas
        // three 0.187 removed PCFSoftShadowMap, which R3F's `shadows` default still requests.
        shadows="percentage"
        dpr={[1, 1.6]}
        frameloop={!visible ? "never" : still ? "demand" : "always"}
        camera={{ position: [5.4, 4.6, 6.2], fov: 34 }}
        onCreated={({ camera }) => {
          camera.lookAt(0, 0.7, 0);
          requestAnimationFrame(() => window.dispatchEvent(new Event("hero-ready")));
        }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        fallback={<HeroFallback />}
      >
        <ambientLight intensity={1.1} />
        <directionalLight position={[4, 8, 5]} intensity={2.4} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-5, 3, -2]} intensity={0.8} color="#c9b8ff" />
        <Rig still={still} onPlay={onPlay} />
        <ContactShadows position={[0, -0.36, 0]} opacity={0.45} scale={9} blur={2.4} far={4} />
      </Canvas>
    </div>
  );
}
