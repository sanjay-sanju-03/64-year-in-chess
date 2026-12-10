"use client";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Float } from "@react-three/drei";
import { useReducedMotion } from "motion/react";
import { catchError } from "next/error";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ExtrudeGeometry, LatheGeometry, Matrix4, Shape, SphereGeometry, Vector2, Vector3, type Group } from "three";
import { BISHOP_NOTCH, KING_CROSS, KNIGHT_EYE, KNIGHT_HEAD, PROFILES, QUEEN_CORONET, ROOK_BATTLEMENTS, type Pt } from "@/lib/pieces";
import { webglAvailable } from "@/lib/webgl";
import { HeroFallback } from "./hero-fallback";

const C = { cream: "#fff3e2", ink: "#141216", lime: "#d4f54c", coral: "#ff6a55", sun: "#ffc93e", cobalt: "#2456ff", pink: "#ff93cd" };

function Mat({ color }: { color: string }) {
  // Satin lacquer, like turned and polished boxwood or ebony.
  return <meshPhysicalMaterial color={color} roughness={0.38} metalness={0} clearcoat={0.55} clearcoatRoughness={0.3} />;
}

/* Staunton pieces turned from the shared profiles in lib/pieces (millimetres → scene units). */
const MM = 0.0175;
const Y_UP = new Matrix4().makeRotationX(-Math.PI / 2);
const lathe = (pts: Pt[]) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r * MM, y * MM)), 72, Math.PI);
function extrude(outline: Pt[], depthMm: number, bevelMm: number) {
  const shape = new Shape(outline.map(([x, y]) => new Vector2(x * MM, y * MM)));
  const g = new ExtrudeGeometry(shape, { depth: depthMm * MM, bevelEnabled: true, bevelThickness: bevelMm * MM, bevelSize: bevelMm * 0.8 * MM, bevelSegments: 4, curveSegments: 6 });
  return g.translate(0, 0, (-depthMm * MM) / 2);
}
/** Cuts the bishop's notch: a groove pressed into the front of the mitre. */
function carveNotch(g: LatheGeometry) {
  const { from, to, width, depth } = BISHOP_NOTCH;
  const ux = to[0] - from[0], uy = to[1] - from[1], len = Math.hypot(ux, uy);
  const dir = [ux / len, uy / len], nrm = [-dir[1], dir[0]];
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / MM, y = pos.getY(i) / MM, z = pos.getZ(i) / MM;
    if (z < -2) continue;
    const along = (x - from[0]) * dir[0] + (y - from[1]) * dir[1];
    const off = Math.abs((x - from[0]) * nrm[0] + (y - from[1]) * nrm[1]);
    if (along < -1 || along > len + 1 || off > width) continue;
    const r = Math.hypot(x, z);
    if (r < 0.5) continue;
    const k = Math.max(0, r - depth * (1 - off / width)) / r;
    pos.setX(i, x * k * MM);
    pos.setZ(i, z * k * MM);
  }
  g.computeVertexNormals();
  // computeVertexNormals splits the lathe seam (at the back); average it back together.
  const n = g.attributes.normal, rows = PROFILES.b.pts.length, last = 72 * rows;
  for (let j = 0; j < rows; j++) {
    const a = new Vector3().fromBufferAttribute(n, j).add(new Vector3().fromBufferAttribute(n, last + j)).normalize();
    n.setXYZ(j, a.x, a.y, a.z);
    n.setXYZ(last + j, a.x, a.y, a.z);
  }
  return g;
}
function merlon(startDeg: number, spanDeg: number) {
  const { inner, outer, bottom, top } = ROOK_BATTLEMENTS;
  const a0 = (startDeg * Math.PI) / 180, a1 = ((startDeg + spanDeg) * Math.PI) / 180;
  const s = new Shape();
  s.absarc(0, 0, outer * MM, a0, a1, false);
  s.absarc(0, 0, inner * MM, a1, a0, true);
  const g = new ExtrudeGeometry(s, { depth: (top - bottom - 0.5) * MM, bevelEnabled: true, bevelThickness: 0.5 * MM, bevelSize: 0.4 * MM, bevelSegments: 2, curveSegments: 10 });
  return g.applyMatrix4(Y_UP).translate(0, bottom * MM, 0);
}

let cached: ReturnType<typeof buildGeometry> | undefined;
function buildGeometry() {
  return {
    pawn: lathe(PROFILES.p.pts),
    rook: lathe(PROFILES.r.pts),
    merlons: Array.from({ length: ROOK_BATTLEMENTS.count }, (_, i) => merlon(90 + i * (360 / ROOK_BATTLEMENTS.count) - ROOK_BATTLEMENTS.spanDeg / 2, ROOK_BATTLEMENTS.spanDeg)),
    knightFoot: lathe(PROFILES.nFoot.pts),
    knightHead: extrude(KNIGHT_HEAD, 11, 2.4),
    bishop: carveNotch(lathe(PROFILES.b.pts)),
    queen: lathe(PROFILES.q.pts),
    kingBody: lathe(PROFILES.k.pts),
    kingCross: extrude(KING_CROSS, 3.6, 0.7),
    ball: new SphereGeometry(1, 20, 14),
  };
}
const geometry = () => (cached ??= buildGeometry());

function Pawn({ color }: { color: string }) {
  return <mesh geometry={geometry().pawn} castShadow><Mat color={color} /></mesh>;
}
function Rook({ color }: { color: string }) {
  const g = geometry();
  return <group>
    <mesh geometry={g.rook} castShadow><Mat color={color} /></mesh>
    {g.merlons.map((m, i) => <mesh key={i} geometry={m} castShadow><Mat color={color} /></mesh>)}
  </group>;
}
function Knight({ color }: { color: string }) {
  const g = geometry();
  const [ex, ey] = KNIGHT_EYE;
  return <group>
    <mesh geometry={g.knightFoot} castShadow><Mat color={color} /></mesh>
    <mesh geometry={g.knightHead} castShadow><Mat color={color} /></mesh>
    {[1, -1].map((side) => (
      <mesh key={side} geometry={g.ball} position={[ex * MM, ey * MM, side * 7.4 * MM]} scale={[1.7 * MM, 1.3 * MM, 0.8 * MM]}>
        <meshStandardMaterial color={C.ink} roughness={0.3} />
      </mesh>
    ))}
  </group>;
}
function Bishop({ color }: { color: string }) {
  return <mesh geometry={geometry().bishop} castShadow><Mat color={color} /></mesh>;
}
function Queen({ color }: { color: string }) {
  const g = geometry();
  const { count, radius, y, ball } = QUEEN_CORONET;
  return <group>
    <mesh geometry={g.queen} castShadow><Mat color={color} /></mesh>
    {Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      return <mesh key={i} geometry={g.ball} position={[Math.sin(a) * radius * MM, y * MM, Math.cos(a) * radius * MM]} scale={ball * MM} castShadow><Mat color={color} /></mesh>;
    })}
  </group>;
}
function King({ color }: { color: string }) {
  const g = geometry();
  return <group>
    <mesh geometry={g.kingBody} castShadow><Mat color={color} /></mesh>
    <mesh geometry={g.kingCross} castShadow><Mat color={color} /></mesh>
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
    <Floaty still={still}><Hop still={still} position={[1.9, 1.7, 1.2]} rotation={[0.12, 1.25, 0.18]}><Knight color={C.cobalt} /></Hop></Floaty>
    <Floaty still={still} speed={1.1}><Hop still={still} position={[-2.1, 2.0, -1.1]} rotation={[-0.15, 1.1, -0.25]}><Bishop color={C.pink} /></Hop></Floaty>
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
