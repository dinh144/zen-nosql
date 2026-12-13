"use client";

import { motion, useReducedMotion } from "motion/react";
import type { AvatarStateDefinition, StateContext } from "open-bot-avatar";
import { useEffect, useRef } from "react";

export const brandColor = "#b95847";
const outline = [
  12, 66, 14, 46, 34, 27, 61, 17, 74, 12, 84, 14, 88, 22, 94, 35, 84, 48, 70, 53,
  60, 57, 64, 65, 58, 74, 50, 85, 32, 88, 19, 81, 13, 77, 11, 72, 12, 66,
];
function path(scaleX = 1, scaleY = 1, lean = 0, lift = 0) {
  const positions = outline.map((n, i) =>
    Math.round(
      (i % 2 ? 50 + (n - 50) * scaleY + lift :
        50 + (n - 50) * scaleX + lean * (50 - outline[i + 1]) / 35) * 10,
    ) / 10,
  );
  let result = "M" + positions.slice(0, 2).join(" ");
  for (let i = 2; i < positions.length; i += 6)
    result += " C" + positions.slice(i, i + 6).join(" ");
  return result + " Z";
}
export const brandPath = path();

const poses = {
  product: [0.94, 1.09, 7, -2],
  pin: [1.09, 0.94, -6, 1],
  label: [0.94, 1.04, 10, 0],
  button: [1.06, 1.02, 4, -1],
  link: [0.92, 1.06, -8, 1],
  press: [1.16, 0.80, 0, 6],
  drag: [1.19, 0.83, 6, 4],
  reading: [0.91, 1.06, -5, 0],
  success: [0.97, 1.09, 1, -8],
  error: [0.91, 0.87, -6, 5],
  empty: [1.05, 0.76, -5, 8],
  loading: [0.93, 1.05, 0, -1],
  hop: [0.97, 1.12, 5, -6],
  theme: [0.78, 1.03, 5, 0],
  language: [1.04, 0.94, -8, 1],
  sleepy: [1.03, 0.81, 1, 6],
} as const;
export type ZenState = "idle" | keyof typeof poses;
const loops = {
  idle: { frames: [brandPath, path(1.035, 1.045, 1), path(1.06, 0.94, -1), brandPath], duration: 4.2 },
  reading: { frames: [path(...poses.reading), path(1.04, 0.93, 8), path(...poses.reading)], duration: 1.8 },
  loading: { frames: [path(...poses.loading), path(1.07, 0.9, -3), path(...poses.loading)], duration: 1.2 },
};

export function ZenMark({ state = "idle" }: { state?: ZenState }) {
  const reduced = useReducedMotion();
  const loop = state in loops ? loops[state as keyof typeof loops] : null;
  const animatedPath = state === "idle" ? brandPath : path(...poses[state]);
  return (
    <svg className="zen-mark" data-pose={state} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <motion.path
        fill="currentColor"
        d={brandPath}
        initial={false}
        animate={{ d: reduced ? brandPath : loop?.frames ?? animatedPath }}
        transition={
          loop && !reduced
            ? { duration: loop.duration, repeat: Infinity, ease: "easeInOut" }
            : { type: "spring", stiffness: 370, damping: 22, mass: 0.65 }
        }
      />
    </svg>
  );
}

function customState(id: keyof typeof poses): AvatarStateDefinition {
  return {
    id,
    pose(ctx: StateContext) {
      if (ctx.reducedMotion) return ctx.base;
      const [sx, sy, lean, lift] = poses[id];
      const age = ctx.stateAge ?? 0;
      const takeoff = Math.sin(Math.PI * Math.min(1, age * 1.7));
      const face = ctx.rest();
      return {
        ...face,
        sx, sy, lift, roll: lean * 1.4,
        ...(id === "reading" && {
          roll: 5 * ctx.wave(1.8), gazeX: ctx.wave(1.8), gazeY: 0.35,
          squintL: 0.28, squintR: 0.28,
        }),
        ...(id === "loading" && { lift: 3 * ctx.wave(1.2), pitch: 0.2 + 0.1 * ctx.wave(1.2) }),
        ...(id === "drag" && { gazeX: 0.65, squintL: 0.18, squintR: 0.18 }),
        ...(id === "error" && { roll: 12 * Math.sin(age * 37) * Math.max(0, 1 - age * 1.8), squintL: 0.5, squintR: 0.5 }),
        ...((id === "empty" || id === "sleepy") && {
          lift: lift + ctx.wave(5), eyes: { arc: 0, slit: 0.95 }, gazeY: 0.6,
        }),
        ...(id === "theme" && { yaw: ctx.base.yaw + Math.PI * 2 * Math.min(1, age / 0.52) }),
        ...(id === "language" && { squintL: 0.94, eyes: { arc: 0.6, slit: 0 } }),
        ...(id === "hop" && { lift: -15 * takeoff, sy: 1 + 0.15 * takeoff }),
        ...(id === "success" && { lift: -23 * takeoff, sy: 1 + 0.24 * takeoff, eyes: { arc: 1, slit: 0 } }),
      };
    },
  };
}
const avatarStates = Object.fromEntries(
  (Object.keys(poses) as (keyof typeof poses)[]).map((state) => [state, customState(state)]),
) as Record<keyof typeof poses, AvatarStateDefinition>;

export function ZenCompanion({ state, onIdle }: { state: ZenState; onIdle: (idle: boolean) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const liveState = useRef(state);
  const wake = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    liveState.current = state;
    wake.current?.();
  }, [state]);

  useEffect(() => {
    const node = host.current!;
    const fine = matchMedia("(pointer: fine)");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const size = 50;
    const corner = () => ({ x: innerWidth - size - 18, y: innerHeight - size - 18 });
    let target = corner();
    let position = { ...target };
    let velocity = { x: 0, y: 0 };
    let look: { x: number; y: number } | null = null;
    let avatar: import("open-bot-avatar/dom").MountedAvatar | undefined;
    let frame = 0;
    let last = 0;
    let parkTimer: ReturnType<typeof setTimeout> | undefined;
    let asleep = false;
    let appliedState: ZenState | undefined;
    let appliedLook: { x: number; y: number } | null = null;
    let cancelled = false;

    function park() {
      target = corner();
      look = null;
      asleep = true;
      onIdle(true);
      requestFrame();
    }

    function point(event: PointerEvent) {
      if (!fine.matches || reduced.matches || event.pointerType !== "mouse") return;
      if ((event.target as Element | null)?.closest("dialog")) {
        park();
        return;
      }
      if (innerWidth <= 900) {
        park();
        return;
      }
      const side = -1;
      const above = event.clientY > innerHeight - 120;
      target = {
        x: innerWidth - size - 4 - Math.min(22, (innerWidth - event.clientX) * 0.014),
        y: Math.max(4, Math.min(innerHeight - size - 4, event.clientY + (above ? -size - 14 : 20))),
      };
      look = { x: -0.8 * side, y: above ? 0.55 : -0.6 };
      if (asleep) onIdle(false);
      asleep = false;
      clearTimeout(parkTimer);
      parkTimer = setTimeout(park, 12_000);
      requestFrame();
    }

    function draw(time: number) {
      frame = 0;
      const dt = Math.min(0.025, last ? (time - last) / 1000 : 1 / 60);
      last = time;
      const resting = reduced.matches;
      if (resting) {
        position = corner();
      } else {
        for (const axis of ["x", "y"] as const) {
          velocity[axis] += ((target[axis] - position[axis]) * 175 - velocity[axis] * 24) * dt;
          position[axis] += velocity[axis] * dt;
        }
      }
      node.style.transform = `translate3d(${position.x.toFixed(2)}px, ${position.y.toFixed(2)}px, 0)`;
      const next = resting ? "idle" : asleep && liveState.current === "idle" ? "sleepy" : liveState.current;
      if (next !== appliedState) {
        avatar?.update({ state: next === "idle" ? "idle" : avatarStates[next] });
        appliedState = next;
      }
      const nextLook = resting || next === "reading" ? null : look;
      if (nextLook !== appliedLook) {
        avatar?.update({ lookAt: nextLook });
        appliedLook = nextLook;
      }
      const inMotion =
        Math.abs(position.x - target.x) + Math.abs(position.y - target.y) > 0.1 ||
        Math.abs(velocity.x) + Math.abs(velocity.y) > 0.1;
      if (fine.matches && !resting && inMotion) requestFrame();
      else last = 0;
    }

    function requestFrame() {
      if (!frame && fine.matches) frame = requestAnimationFrame(draw);
    }

    async function updateMedia() {
      avatar?.destroy();
      avatar = undefined;
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      if (!fine.matches) return;
      const { mountAvatar } = await import("open-bot-avatar/dom");
      if (cancelled || !fine.matches || avatar) return;
      appliedState = undefined;
      velocity = { x: 0, y: 0 };
      position = corner();
      avatar = mountAvatar(node, {
        definition: {
          version: 1, id: "zen-fold", name: "Fold",
          body: { path: brandPath }, eyes: { x: 53, y: 49, spacing: 16, scale: 0.83 },
        },
        color: brandColor, eyeColor: "#111525", depth: 3, label: "",
        still: reduced.matches, reducedMotion: reduced.matches,
      });
      target = corner();
      look = null;
      asleep = false;
      onIdle(false);
      clearTimeout(parkTimer);
      if (!reduced.matches) parkTimer = setTimeout(park, 12_000);
      requestFrame();
    }
    wake.current = requestFrame;
    void updateMedia();
    window.addEventListener("pointermove", point, { passive: true });
    window.addEventListener("blur", park);
    window.addEventListener("keydown", park);
    window.addEventListener("resize", park);
    document.documentElement.addEventListener("pointerleave", park);
    fine.addEventListener("change", updateMedia);
    reduced.addEventListener("change", updateMedia);
    return () => {
      cancelled = true;
      wake.current = undefined;
      clearTimeout(parkTimer);
      cancelAnimationFrame(frame);
      avatar?.destroy();
      window.removeEventListener("pointermove", point);
      window.removeEventListener("blur", park);
      window.removeEventListener("keydown", park);
      window.removeEventListener("resize", park);
      document.documentElement.removeEventListener("pointerleave", park);
      fine.removeEventListener("change", updateMedia);
      reduced.removeEventListener("change", updateMedia);
    };
  }, [onIdle]);
  return <div ref={host} className="zen-companion" aria-hidden="true" data-pose={state} />;
}
