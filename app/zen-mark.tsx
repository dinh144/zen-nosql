"use client";

import { motion, useReducedMotion } from "motion/react";
import { validateAvatar, type AvatarState, type AvatarStateDefinition, type StateContext } from "open-bot-avatar";
import { useEffect, useRef } from "react";
import lamp from "./angle-lamp.json";
import { createLampMorph } from "./lamp-morph";

const result = validateAvatar(lamp);
if (!result.ok) throw new Error("Invalid Angle Lamp geometry");
const definition = result.value;
const brandColor = "#be553c";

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
  waiting: [1.04, 0.94, 0, 2],
  blocked: [1.03, 0.89, -4, 4],
  hop: [0.97, 1.12, 5, -6],
  theme: [0.78, 1.03, 5, 0],
  language: [1.04, 0.94, -8, 1],
  sleepy: [1.03, 0.81, 1, 6],
} as const;
export type ZenState = "idle" | keyof typeof poses;
const loops = {
  idle: { targets: { scaleY: [1, 1.045, 0.96, 1] }, duration: 4.2 },
  reading: { targets: { skewX: [-5, 7, -5], scaleY: [1.06, 0.93, 1.06] }, duration: 1.8 },
  loading: { targets: { scaleX: [0.93, 1.07, 0.93], scaleY: [1.05, 0.9, 1.05] }, duration: 1.2 },
};

export function ZenMark({ state = "idle" }: { state?: ZenState }) {
  const reduced = useReducedMotion();
  const loop = state in loops ? loops[state as keyof typeof loops] : null;
  const [scaleX, scaleY, skewX, y] = state === "idle" ? [1, 1, 0, 0] : poses[state];
  const rest = { scaleX: 1, scaleY: 1, skewX: 0, y: 0 };
  return (
    <svg className="zen-mark" data-pose={state} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <motion.image
        href="/brand/icon-180.png"
        width={100}
        height={100}
        initial={false}
        animate={reduced ? rest : loop ? { ...rest, ...loop.targets } : { scaleX, scaleY, skewX, y }}
        transition={
          reduced ? { duration: 0 } : loop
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

const nativeStates: Partial<Record<ZenState, AvatarState>> = {
  idle: "idle",
  reading: "thinking",
  loading: "working",
  waiting: "waiting",
  blocked: "blocked",
  success: "done",
};

export function ZenCompanion({ state, onIdle, dense = false }: {
  state: ZenState;
  onIdle: (idle: boolean) => void;
  dense?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const renderer = useRef<HTMLDivElement>(null);
  const layer = useRef<SVGSVGElement>(null);
  const silhouette = useRef<SVGPathElement>(null);
  const face = useRef<SVGGElement>(null);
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
    const narrow = matchMedia("(max-width: 900px)");
    const compact = () => dense || narrow.matches || !fine.matches;
    const size = () => compact() ? 30 : 50;
    let dialog = document.querySelector<HTMLDialogElement>("dialog[open]");
    const corner = () => {
      const box = dialog?.getBoundingClientRect();
      return box
        ? { x: box.right - size() - 9, y: box.bottom - size() - 6 }
        : { x: innerWidth - size() - (compact() ? 4 : 12), y: innerHeight - size() - 10 };
    };
    let target = corner();
    let position = { ...target };
    let velocity = { x: 0, y: 0 };
    let look: { x: number; y: number } | null = null;
    let avatar: import("open-bot-avatar/dom").MountedAvatar | undefined;
    let morph: ReturnType<typeof createLampMorph> = null;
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
      if (reduced.matches) return;
      const stationary = compact() || !!dialog || event.pointerType !== "mouse";
      if (event.type === "pointermove" && stationary) return;
      const at = corner();
      target = stationary ? at : {
        x: innerWidth - size() - 4 - Math.min(15, (innerWidth - event.clientX) * 0.011),
        y: Math.max(4, Math.min(innerHeight - size() - 4, event.clientY + 12)),
      };
      look = {
        x: Math.max(-1, Math.min(1, (event.clientX - target.x - size() / 2) / 160)),
        y: Math.max(-1, Math.min(1, (event.clientY - target.y - size() / 2) / 160)),
      };
      if (asleep) onIdle(false);
      asleep = false;
      clearTimeout(parkTimer);
      parkTimer = setTimeout(park, 12_000);
      requestFrame();
    }

    function modalChanged() {
      dialog = document.querySelector<HTMLDialogElement>("dialog[open]");
      const top = Boolean(dialog);
      if (node.matches(":popover-open")) node.hidePopover();
      if (top) node.showPopover();
      node.dataset.modal = top ? "true" : "false";
      if (top || compact()) position = corner();
      target = corner();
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
        avatar?.update({
          state: nativeStates[next] ?? avatarStates[next as keyof typeof avatarStates],
          mood: next === "success" || next === "language" ? "happy" : "neutral",
        });
        if (!resting) morph?.set(next);
        appliedState = next;
      }
      const nextLook = resting || next === "reading" ? null : look;
      if (nextLook !== appliedLook) {
        avatar?.update({ lookAt: nextLook });
        morph?.look(nextLook);
        appliedLook = nextLook;
      }
      const inMotion =
        Math.abs(position.x - target.x) + Math.abs(position.y - target.y) > 0.1 ||
        Math.abs(velocity.x) + Math.abs(velocity.y) > 0.1;
      if (!resting && inMotion) requestFrame();
      else last = 0;
    }

    function requestFrame() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    async function updateMedia() {
      morph?.destroy();
      morph = null;
      avatar?.destroy();
      avatar = undefined;
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      const { mountAvatar } = await import("open-bot-avatar/dom");
      if (cancelled || avatar) return;
      appliedState = undefined;
      velocity = { x: 0, y: 0 };
      position = corner();
      if (!reduced.matches && silhouette.current && face.current && layer.current && renderer.current)
        morph = createLampMorph(silhouette.current, face.current, layer.current, renderer.current, definition.body.path);
      avatar = mountAvatar(renderer.current!, {
        definition,
        color: brandColor, eyeColor: "#111525", depth: 3, label: "",
        still: reduced.matches, reducedMotion: reduced.matches,
      });
      modalChanged();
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
    window.addEventListener("pointerdown", point, { passive: true });
    const dialogs = new MutationObserver(() => {
      if (dialog !== document.querySelector("dialog[open]")) modalChanged();
    });
    dialogs.observe(node.closest(".live") ?? document.body, {
      subtree: true, childList: true, attributes: true, attributeFilter: ["open"],
    });
    window.addEventListener("blur", park);
    window.addEventListener("keydown", park);
    narrow.addEventListener("change", updateMedia);
    window.addEventListener("resize", modalChanged);
    document.documentElement.addEventListener("pointerleave", park);
    fine.addEventListener("change", updateMedia);
    reduced.addEventListener("change", updateMedia);
    return () => {
      cancelled = true;
      wake.current = undefined;
      clearTimeout(parkTimer);
      cancelAnimationFrame(frame);
      morph?.destroy();
      avatar?.destroy();
      dialogs.disconnect();
      window.removeEventListener("pointermove", point);
      window.removeEventListener("pointerdown", point);
      window.removeEventListener("blur", park);
      window.removeEventListener("keydown", park);
      narrow.removeEventListener("change", updateMedia);
      window.removeEventListener("resize", modalChanged);
      document.documentElement.removeEventListener("pointerleave", park);
      fine.removeEventListener("change", updateMedia);
      reduced.removeEventListener("change", updateMedia);
    };
  }, [dense, onIdle]);
  return (
    <div ref={host} className="zen-companion" popover="manual" role="presentation"
      aria-hidden="true" data-pose={state} data-dense={dense}>
      <div ref={renderer} className="zen-renderer" />
      <svg ref={layer} className="zen-morph" viewBox="0 0 100 100" focusable="false">
        <path ref={silhouette} fill={brandColor} d={definition.body.path} />
        <g ref={face} fill="#111525">
          <rect x="39" y="30" width="5.5" height="15" rx="2.75" />
          <rect x="55.5" y="30" width="5.5" height="15" rx="2.75" />
        </g>
      </svg>
    </div>
  );
}
