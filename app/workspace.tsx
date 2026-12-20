"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { authInput } from "../lib/forms/commerce";
import { Dialog, DialogTitle, DialogClose, StudioDialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "../components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast, Toaster } from "@/components/ui/toast";
import { useAppearance } from "./theme";
import Link from "next/link";
import { BuyerLink } from "./buyer-link";
import Image from "next/image";
import { PrimaryLinks } from "./primary-links";
import { useState, useRef, useEffect, type CSSProperties } from "react";
import { Slider, SliderLabel, SliderControl, SliderTrack, SliderIndicator, SliderThumb } from "@/components/ui/slider";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PromptInput, PromptInputTextarea, PromptInputSubmit } from "@/components/ai-elements/prompt-input";
import { Suggestion } from "@/components/ai-elements/suggestion";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { z } from "zod";
import { photoFileInput, textPlanInput } from "../lib/forms/studio";
import { Pin as AnimatedPin, animations as pinAnimations } from "@/components/animate-ui/icons/pin";
import { MotionConfig } from "motion/react";
import {
  Sparkles,
  Moon,
  Sun,
  Pin,
  ShoppingBag,
  X,
  ScanLine,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { solve, totalPrice, type Offer, type SetSlot } from "../lib/match";
import { changeLabel, cheapestSet, chipLayout } from "../lib/studio-display";
import { swapOffer, type Decision } from "../lib/set-edits";
import { UserRound } from "lucide-react";
import dynamic from "next/dynamic";
import type { Report } from "../lib/reports";

import { labels as names, type Scene } from "../lib/model";
import { upload, signIn, signOut } from "./actions";

import "./dir-g.css";
import "./studio-g.css";
import { checkTextPreview, editSetInline, editSetText } from "./set-actions";
import { finishLabel, type DeskTarget, type PlanningSlot, type SetCommand } from "../lib/set-intent";
import { ZenMark, ZenCompanion, type ZenState } from "./zen-mark";
import type { Account, Variant } from "../lib/model";

const samplePins = [[15, 64], [49, 60], [85, 62], [55, 75]];

import { attribute, priceFormatter } from "./catalogue/display";
const Overview = dynamic(() => import("./report"));
const Editor = dynamic(() => import("./editor"));
const Bag = dynamic(() => import("./cart"));

export default function Workspace({
  account,
  report,
  ready,
  latest,
  sample,
  requestedOffer,
  openSignIn,
  payment,
  inlineEdits,
  textEdits,
  catalogueQa,
  initialLang,
}: {
  account: Account | null;
  report: Report | null;
  ready: boolean;
  latest: Scene | null;
  sample: SetSlot[];
  requestedOffer?: string;
  openSignIn: boolean;
  inlineEdits: boolean;
  textEdits: boolean;
  catalogueQa: boolean;
  initialLang: 0 | 1;
  payment: "paid" | "unverified" | null;
}) {
  const [slots, setSlots] = useState(sample);
  const [hybrid, setHybrid] = useState(false);
  const [scene, setScene] = useState(latest);
  const [editing, setEditing] = useState(!!latest);
  const [removedLabel, setRemovedLabel] = useState<{ category: Offer["category"]; remaining: number } | null>(null);
  const [activeSlot, setActiveSlot] = useState(0);
  const [previewMarker, setPreviewMarker] = useState<number | null>(null);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const sourceRef = useRef<HTMLDivElement>(null);
  const [sourceSize, setSourceSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const source = sourceRef.current;
    if (!source) return;
    const observer = new ResizeObserver(() => setSourceSize({ width: source.clientWidth, height: source.clientHeight }));
    observer.observe(source);
    return () => observer.disconnect();
  }, [scene]);
  const [busy, setBusy] = useState(false);
  const [matching, setMatching] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [idle, setIdle] = useState(false);
  const [hover, setHover] = useState<ZenState>("idle");
  const [pulse, setPulse] = useState<ZenState>(
    payment === "paid" ? "success" : payment === "unverified" ? "error" : "hop",
  );
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function react(state: ZenState, duration = 650) {
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    setPulse(state);
    pulseTimer.current = setTimeout(() => setPulse("idle"), duration);
  }
  useEffect(() => {
    pulseTimer.current = setTimeout(() => setPulse("idle"), 800);
    return () => {
      if (pulseTimer.current) clearTimeout(pulseTimer.current);
    };
  }, []);
  useEffect(() => {
    const releaseDrag = () => setDragging(false);
    window.addEventListener("pointerup", releaseDrag);
    window.addEventListener("pointercancel", releaseDrag);
    return () => {
      window.removeEventListener("pointerup", releaseDrag);
      window.removeEventListener("pointercancel", releaseDrag);
    };
  }, []);
  const pose = busy ? "reading" : matching ? "loading" : dragging ? "drag" :
    pulse !== "idle" ? pulse : waiting ? "waiting" : hover !== "idle" ? hover : idle ? "sleepy" : "idle";

  const focusMatch = useRef(false);
  useEffect(() => {
    if (editing || !focusMatch.current) return;
    focusMatch.current = false;
    (document.getElementById("offer-" + activeSlot) ??
      document.querySelector<HTMLButtonElement>(".studio-g-set .boardTitle button"))?.focus();
  }, [editing, activeSlot]);
  const [failed, setFailed] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const pendingPhoto = useRef<File | null>(null);
  const [photoReady, setPhotoReady] = useState(false);
  useEffect(() => setPhotoReady(true), []);
  async function readPhoto(file: File) {
    if (!photoFileInput(lang ? "en" : "vi").safeParse(file).success) {
      setFailed(true);
      react("error");
      return;
    }
    setBusy(true);
    setFailed(false);
    const form = new FormData();
    form.set("file", file);
    form.set("language", t("vi", "en"));
    try {
      const result = await upload(form);
      if (result) {
        setRemovedLabel(null);
        setScene(result);
        invalidatePreview();
        setEdited(null);
        setBudgetStatus(null);
        setEditing(true);
        setActiveSlot(0);
        setLabels(true);
      } else {
        setFailed(true);
        react("error");
      }
    } catch {
      setFailed(true);
      react("error");
    } finally {
      setBusy(false);
    }
  }

  const [user, setUser] = useState(account);
  useEffect(() => { setUser(account); }, [account]);
  const studio = useRef<HTMLDivElement>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  useEffect(() => { if (openSignIn) setLoginOpen(true); }, [openSignIn]);
  const accountButton = useRef<HTMLButtonElement>(null);
  const loginInstance = useRef(0);
  const loginTrigger = useRef<HTMLElement | null>(null);
  function openLogin() {
    loginTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setLoginOpen(true);
  }
  const [error, setError] = useState(false);
  const [lang, setLang] = useState<number>(initialLang);
  const credentials = useForm({
    resolver: zodResolver(authInput(lang ? "en" : "vi").pick({ email: true, password: true })),
  });
  function closeLogin() {
    loginInstance.current++;
    setLoginOpen(false);
    pendingPhoto.current = null;
    credentials.reset();
    setError(false);
  }
  const { dark, next, setTheme } = useAppearance();

  const [labels, setLabels] = useState(true);
  const samplePhoto = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLElement>(null);
  const stage = useRef<HTMLElement>(null);
  useEffect(() => {
    const plane = samplePhoto.current;
    const panel = dock.current;
    if (!plane || !panel) return;
    const updateMarkerLimit = () => {
      const distance = panel.getBoundingClientRect().top - plane.getBoundingClientRect().top;
      plane.style.setProperty("--dock-top", distance + "px");
      stage.current?.style.setProperty("--sample-dock-top", distance + "px");
    };
    updateMarkerLimit();
    const observer = new ResizeObserver(updateMarkerLimit);
    if (stage.current) observer.observe(stage.current);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [scene]);
  const [budget, setBudget] = useState(4000000);
  const [pins, setPins] = useState<(Offer | null)[]>(() =>
    sample.map(({ offers }, index) => requestedOffer
      ? offers.find(({ sku }) => sku === requestedOffer) ?? null
      : index === (inlineEdits ? 1 : 0) ? offers[0] ?? null : null),
  );
  const [bag, setBag] = useState<{ items: Variant[] | null } | null>(null);
  const [reasonsOpen, setReasonsOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const savingsTrigger = useRef<HTMLButtonElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [railRange, setRailRange] = useState({ first: 1, last: 0 });
  const [afterLogin, setAfterLogin] = useState<"cart" | "buy" | "photo" | null>(
    null,
  );
  function openBag(buy: boolean) {
    react("hop");
    if (!user) {
      setAfterLogin(buy ? "buy" : "cart");
      openLogin();
      return;
    }
    setBag({
      items: buy ? items.map(({ sku, price }) => ({ sku, price })) : null,
    });
  }
  const t = (vi: string, en: string) => (lang ? en : vi);
  const money = priceFormatter(!!lang);
  type EditState = { slots: SetSlot[]; pins: typeof pins; budget: number; items: Offer[] };
  const [edited, setEdited] = useState<(EditState & { undo: EditState | null }) | null>(null);
  const [preview, setPreview] = useState<{ decision: Decision; previous: Offer[]; next: Offer[]; groups?: SetSlot[]; budget?: number; version: number; quick?: boolean;
    shops?: Record<string, string>; targets?: DeskTarget[]; planningSlots?: PlanningSlot[]; otherCommands?: SetCommand[] } | null>(null);
  const [brief, setBrief] = useState<DeskTarget[]>([]);
  const [trayHeight, setTrayHeight] = useState<number>();
  const requestForm = useForm({
    resolver: zodResolver(z.object({ message: textPlanInput(lang ? "en" : "vi").shape.request })),
    defaultValues: { message: "" },
  });
  const editRequest = requestForm.watch("message");
  const [editBusy, setEditBusy] = useState(false);
  const [editStatus, setEditStatus] = useState("");
  const [planFailed, setPlanFailed] = useState(false);
  const [budgetStatus, setBudgetStatus] = useState<"same" | "updated" | null>(null);
  const editVersion = useRef(0);
  const proposalHeading = useRef<HTMLHeadingElement>(null);
  const applyButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const briefHeading = useRef<HTMLHeadingElement>(null);
  const proposalFocus = useRef<"apply" | "undo" | "heading" | "brief" | null>(null);
  useEffect(() => {
    if (!proposalFocus.current) return;
    const target = proposalFocus.current === "brief" ? briefHeading.current :
      proposalFocus.current === "apply" ? applyButton.current :
      proposalFocus.current === "undo" ? undoButton.current : proposalHeading.current;
    proposalFocus.current = null;
    target?.focus();
  }, [preview, edited, editStatus]);
  const items = edited?.slots === slots && edited.pins === pins && edited.budget === budget
    ? edited.items : solve(slots, pins, budget);

  function readRail() {
    const list = rail.current;
    if (!list) return;
    const { left, right } = list.getBoundingClientRect();
    const visible = Array.from(list.children).flatMap((card, index) => {
      const box = card.getBoundingClientRect();
      return box.left >= left - 1 && box.right <= right + 1 ? [index + 1] : [];
    });
    if (!visible.length) return;
    const first = visible[0], last = visible[visible.length - 1];
    setRailRange((range) => range.first === first && range.last === last ? range : { first, last });
  }

  useEffect(() => {
    const list = rail.current;
    if (!list) return;
    readRail();
    const observer = new ResizeObserver(readRail);
    observer.observe(list);
    return () => observer.disconnect();
  }, [items.length, scene, editing]);

  function pageRail(forward: boolean) {
    const list = rail.current;
    if (!list) return;
    const count = railRange.last - railRange.first + 1;
    const index = forward ? railRange.last : Math.max(0, railRange.first - count - 1);
    const card = list.children[index];
    if (card) list.scrollLeft = card.getBoundingClientRect().left - list.children[0].getBoundingClientRect().left;
  }

  function invalidatePreview() {
    editVersion.current++;
    setPreview(null);
    setPreviewMarker(null);
    setBrief([]);
    setTrayHeight(undefined);
    setEditStatus(editBusy ? t("Đã hủy tìm kiếm vì bộ sản phẩm đã thay đổi. Hãy gửi lại yêu cầu.",
      "Search cancelled because the set changed. Submit your request again.") : "");
    setPlanFailed(false);
  }

  async function requestSwap(slot: number, mode: "cheaper" | "replace", trigger?: HTMLButtonElement) {
    invalidatePreview();
    const version = editVersion.current;
    setEditBusy(true);
    try {
      const result = await editSetInline({
        sceneId: scene?._id ?? null,
        selected: items.map(({ sku }) => sku),
        pinned: items.map((_, i) => Boolean(pins[i])),
        candidates: slots[slot].offers.map(({ sku }) => sku),
        budget,
        slot,
        mode,
      });
      if (version !== editVersion.current) return;
      if (trigger && document.activeElement === trigger) proposalFocus.current = result ? "apply" : "heading";
      if (result) {
        setPreview({ ...result, version, quick: !!trigger });
        setEditStatus(t("zen đã tìm được món thay thế.", "zen found a replacement."));
        react("hop");
      } else {
        setEditStatus(t("Chưa tìm được món thay thế phù hợp.", "No suitable replacement found."));
      }
    } catch {
      if (version === editVersion.current) {
        if (trigger && document.activeElement === trigger) proposalFocus.current = "heading";
        setEditStatus(t("Chưa kiểm tra được số lượng còn lại. Vui lòng thử lại.", "We couldn’t check stock. Please try again."));
      }
    } finally {
      setEditBusy(false);
    }
  }
  const selection = () => ({
    sceneId: scene?._id ?? null,
    selected: items.map(({ sku }) => sku),
    pinned: items.map((_, i) => Boolean(pins[i])),
    budget,
  });

  async function requestTextEdit(revised = false) {
    const revision = revised && preview ? { targets: brief, budget: preview.budget ?? budget,
      otherCommands: preview.otherCommands ?? [] } : undefined;
    if (!revised) {
      const height = dock.current?.offsetHeight;
      invalidatePreview();
      setTrayHeight(height);
    }
    const version = ++editVersion.current;
    setEditBusy(true);
    setPlanFailed(false);
    setEditStatus(t("zen đang tìm sản phẩm. Bạn có thể sửa yêu cầu khi tìm xong.", "zen is searching. Your request is read-only until the search finishes."));
    try {
      const result = await editSetText({
        request: editRequest, language: lang ? "en" : "vi",
        ...selection(),
        candidates: slots.map(({ offers }) => offers.map(({ sku }) => sku)),
      }, revision);
      if (version !== editVersion.current) return;
      if (result?.blocked) {
        const block = result.blocked;
        setPreview(null);
        setTrayHeight(undefined);
        if (block.reason === "budget") {
          setEditStatus(t(`Bộ tìm được vượt ngân sách ${money(block.excess)}. Hãy tăng ngân sách hoặc bỏ ghim một món.`,
            `The set exceeds your budget by ${money(block.excess)}. Raise your budget or unpin an item.`));
        } else {
          const label = items[block.slot - 1] ? names[items[block.slot - 1].category][lang] : t("Bộ sản phẩm", "Your set");
          setEditStatus(block.reason === "finish"
            ? t(`${label} không có màu yêu cầu. Hãy chọn màu khác.`, `No matching finish for ${label}. Choose another colour.`)
            : t(`${label} không đủ hàng theo yêu cầu.`, `Insufficient stock for ${label}.`));
        }
        return;
      }
      if (result?.sizeConflict) {
        const { slot, actual, required, pinned } = result.sizeConflict;
        setPreview(null);
        setTrayHeight(undefined);
        setEditStatus(t(
          `Món ${slot} cần có kích thước ${required}. Kích thước hiện tại: ${actual ?? "chưa rõ"}. ${pinned ? "Bỏ ghim món này" : "Bỏ yêu cầu giữ nguyên món này"} rồi thử lại.`,
          `You requested ${required} for item ${slot}. Its current size is ${actual ?? "unknown"}. ${pinned ? "Unpin this item" : "Remove the request to keep this item"} and try again.`));
        return;
      }
      if (result) {
        setBrief(result.targets);
        setPreviewMarker(null);
        if (result.targets.length) proposalFocus.current = "brief";
        setPreview({ ...result, version });
        setEditStatus(t("zen có gợi ý cho bộ sản phẩm của bạn.", "zen has a suggestion for your set."));
        react("hop");
      } else {
        if (revised && preview) setPreview({ ...preview, version });
        else setTrayHeight(undefined);
        setEditStatus(t("Chưa tìm được phương án phù hợp. Thử đổi từng món một.", "No matching proposal yet. Try changing one item at a time."));
      }
    } catch {
      if (version === editVersion.current) {
        if (revised && preview) setPreview({ ...preview, version });
        else setTrayHeight(undefined);
        setEditStatus(t("zen chưa xử lý được yêu cầu này. Vui lòng thử lại.", "zen couldn’t process this request. Please try again."));
        setPlanFailed(true);
      }
    } finally {
      setEditBusy(false);
    }
  }

  function useSample() {
    setRemovedLabel(null);
    invalidatePreview();
    setEdited(null);
    setBudget(value => Math.min(value, 5000000));
    setBudgetStatus(null);
    window.history.replaceState(null, "", "/?lang=" + t("vi", "en") + "&theme=" + (dark ? "dark" : "light"));
    setScene(null);
    setSlots(sample);
    setPins(sample.map(() => null));
    setLabels(true);
    setEditing(false);
  }

  const briefDirty = !!preview?.targets?.some((target, index) => target.finish !== brief[index]?.finish ||
    target.required !== brief[index]?.required);
  const noDeskChange = !!preview?.targets?.length && preview.budget === budget &&
    preview.next.length === preview.previous.length && preview.next.every((offer, i) => offer.sku === preview.previous[i].sku);
  async function applyEdit() {
    if (!preview || preview.version !== editVersion.current || editBusy || briefDirty || noDeskChange) return;
    if (preview.targets) {
      setEditBusy(true);
      let valid = false;
      try {
        valid = await checkTextPreview({ ...selection(), next: preview.next.map(({ sku, price }) => ({ sku, price })),
          limit: preview.budget ?? budget });
      } catch {
        // A failed stock check cannot authorize the preview.
      } finally {
        setEditBusy(false);
      }
      if (preview.version !== editVersion.current) return;
      if (!valid) {
        invalidatePreview();
        proposalFocus.current = "heading";
        setEditStatus(t("Giá hoặc tồn kho đã thay đổi. Hãy xem đề xuất mới.", "Prices or stock changed. Request a new preview."));
        return;
      }
    }
    const nextSlots = preview.groups ?? slots;
    const nextBudget = preview.budget ?? budget;
    const nextPins = preview.groups ? nextSlots.map((_, i) => pins[i] ? preview.next[i] : null) : pins;
    const undo = { slots, pins, budget, items: preview.previous };
    proposalFocus.current = "undo";
    setSlots(nextSlots);
    setPins(nextPins);
    setBudget(nextBudget);
    setBudgetStatus(null);
    setEdited({ slots: nextSlots, pins: nextPins, budget: nextBudget, items: preview.next, undo });
    setTrayHeight(undefined);
    setPreview(null);
    setPreviewMarker(null);
    react("success", 650);
    setEditStatus("");
  }

  const total = totalPrice(items);
  const minimumSet: Offer[] | null = total > budget ? cheapestSet(slots, pins) : null;
  const minimumTotal = minimumSet ? totalPrice(minimumSet) : null;
  const minimumBudget = minimumTotal === null ? null : Math.max(1000000, Math.ceil(minimumTotal / 50000) * 50000);
  const [pinMotion, setPinMotion] = useState<{ index: number; selection: typeof pins } | null>(null);
  useEffect(() => {
    if (!pinMotion) return;
    // Return to the original Lucide geometry once the one-shot animation settles.
    const duration = pinAnimations.default.group.animate.transition.duration;
    const timer = window.setTimeout(() => setPinMotion(null), duration * 1000);
    return () => window.clearTimeout(timer);
  }, [pinMotion]);
  const toggle = (index: number, railClick = false) => {
    invalidatePreview();
    const nextPins = slots.map((_, i) => (index === i ? (pins[i] ? null : items[i]) : pins[i] ?? null));
    if (edited?.undo && edited.slots === slots && edited.pins === pins && edited.budget === budget) {
      setEdited({ ...edited, pins: nextPins, items: solve(slots, nextPins, budget) });
    }
    if (railClick && nextPins[index] && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPinMotion({ index, selection: nextPins });
    }
    setPins(nextPins);
  };
  const pinText = (i: number) =>
    (pins[i] ? t("Bỏ ghim", "Unpin") : t("Ghim", "Pin")) +
    " " +
    names[slots[i].category][lang];
  const heading = t("Phối góc làm việc", "Desk builder");
  const hint = t(
    "Ghim món bạn thích trước khi chỉnh ngân sách.",
    "Pin your favorites before adjusting the budget.",
  );
  const appliedFrom = edited?.slots === slots && edited.pins === pins && edited.budget === budget
    ? edited.undo?.items : undefined;
  const suggested = inlineEdits && !scene && !preview && !appliedFrom && !editStatus && !pins[0] &&
    swapOffer(items, slots[0]?.offers ?? [], 0, true, budget);
  const compared = preview ?? (suggested ? { previous: items, next: suggested } : null);
  const changed = compared?.next.flatMap((item, index) =>
    item.sku === compared.previous[index]?.sku ? [] : [{ item, previous: compared.previous[index], index }]
  ) ?? [];
  const markerChange = (index: number) => preview && changed.find(change => change.index === index);
  const markerCount = scene?.slots.length ?? samplePins.length;
  const selectedChange = changed.find(change => previewMarker === change.index);
  function showChange(index: number, trigger: HTMLButtonElement) {
    previewTrigger.current = trigger;
    setPreviewMarker(previous => previous === index ? null : index);
    setLabels(true);
    photoRef.current?.scrollIntoView({ block: "nearest" });
  }
  const proposalCue = t("Đề xuất", "Proposed");
  const delta = (item: Offer, previous?: Offer) => {
    const amount = item.price - (previous?.price ?? 0);
    return (amount > 0 ? "+" : amount < 0 ? "−" : "") + money(Math.abs(amount));
  };
  const appliedChanges = appliedFrom ? items.flatMap((item, index) =>
    item.sku === appliedFrom[index]?.sku ? [] : [{ item, previous: appliedFrom[index], index }]) : [];
  const singleSwap = appliedChanges.length === 1 && appliedChanges[0].previous ? appliedChanges[0] : null;
  const appliedSaving = appliedFrom ? totalPrice(appliedFrom) - total : 0;
  const comparison = changed.length > 0 && (
    <ul className="set-edit-changes studio-g-changes" aria-label={t("Món thay đổi", "Changed items")}>
      {changed.map(({ item, previous, index }) => (
        <li key={index}>
          {previous && <>
            <div><img src={previous.image} alt="" loading="lazy" /><span>{changeLabel(previous, item)[0]}</span><span>{money(previous.price)}</span></div>
            <span className="studio-g-swap-arrow" aria-hidden="true">→</span>
          </>}
          <div>{item.image !== previous?.image && <img src={item.image} alt="" loading="lazy" />}<strong>{previous ? changeLabel(previous, item)[1] : item.name}</strong><b>{money(item.price)}</b></div>
          {preview?.quick && index < markerCount && <Button variant="zen" type="button" className="link desk-marker-link"
            aria-pressed={previewMarker === index} onClick={event => showChange(index, event.currentTarget)}>
            {t(`Xem món ${index + 1} trên ảnh`, `Show item ${index + 1} on photo`)}
          </Button>}
          {preview?.targets && (
            <div className="desk-plan-evidence" data-slot={index + 1}>
              <p>{previous ? t(`Đổi ${changeLabel(previous, item)[0]} sang ${changeLabel(previous, item)[1]}`, `Swap ${changeLabel(previous, item)[0]} for ${changeLabel(previous, item)[1]}`) :
                t(`Thêm ${item.name}`, `Add ${item.name}`)}
                {item.evidence?.finish && " · " + finishLabel(item.evidence.finish, lang)}
                {" · "}{previous && item.price > previous.price ? "+" : ""}{money(item.price - (previous?.price ?? 0))}
                {" · "}{t(`Còn ${item.available}`, `${item.available.toLocaleString("en-GB")} in stock`)}
              </p>
              <p className="desk-plan-source">{t("Mã", "SKU")} {item.sku} · {t("Cửa hàng", "Shop")} {preview.shops?.[item.seller] ?? t("Chưa rõ", "Unknown")}
                {item.evidence?.finish && " · " + t("Màu danh mục", "Catalogue finish") + " " + finishLabel(item.evidence.finish, lang)}
              </p>
              <details>
              <summary>{t("Chi tiết MongoDB", "MongoDB details")} · {item.sku}</summary>
              <dl>
                <dt>{t("Mã cửa hàng", "Shop ID")}</dt><dd>{item.seller}</dd>
                <dt>{t("Màu hoặc kiểu mong muốn", "Requested finish")}</dt>
                <dd>{finishLabel(preview.targets?.find(target => target.slot === index + 1)?.finish ?? t("Không chỉ định", "Unspecified"), lang)}</dd>
                <dt>{t("Màu hoặc kiểu của món này", "Catalogue finish")}</dt>
                <dd>{finishLabel(item.evidence?.finish ?? t("Chưa có dữ liệu", "Unavailable"), lang)}</dd>
                <dt>{t("Thông số danh mục", "Catalogue feature")} · {names[item.category][lang]}</dt>
                <dd>{item.evidence?.featureValue ? attribute(lang ? "en" : "vi", item.evidence.feature ?? "", item.evidence.featureValue) : t("Chưa có dữ liệu", "Unavailable")}</dd>
                <dt>{previous ? t("Chênh lệch giá", "Price change") : t("Giá món thêm", "Added item price")}</dt>
                <dd>{previous && item.price > previous.price ? "+" : ""}{money(item.price - (previous?.price ?? 0))}</dd>
                <dt>{t("Tồn kho khi kiểm tra", "Stock at preview")}</dt><dd>{item.available}</dd>
                <dt>{t("Nguồn tìm kiếm", "Retrieval source")}</dt>
                <dd>{item.evidence?.source === "hybrid" ? t("Kết hợp từ khóa và mô tả", "Keyword and text-vector fusion") :
                  item.evidence?.source === "lexical" ? t("Tìm theo từ khóa", "Keyword search") :
                  item.evidence?.source === "backfill" ? t("Tra trực tiếp danh mục", "Direct catalogue lookup") :
                  t("Trong bộ đang phối", "From the current set")}</dd>
                <dt>{t("Hạng từ khóa / vector văn bản", "Keyword / text-vector rank")}</dt>
                <dd>{item.evidence?.words ?? "—"} / {item.evidence?.visual ?? "—"}</dd>
              </dl>
              </details>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
  const proposal = preview && !preview.quick ? preview : null;
  const proposedTotal = proposal ? totalPrice(proposal.next) : 0;
  const proposedBudget = proposal?.budget ?? budget;
  const previewActions = preview && (
    <div className="set-edit-controls">
      <Button variant="zen" type="button" className="buy" ref={applyButton} disabled={editBusy || briefDirty || noDeskChange} onClick={applyEdit}>{t("Áp dụng thay đổi", "Apply change")}</Button>
      <Button variant="zen" type="button" className="link" onClick={() => {
        proposalFocus.current = "heading";
        invalidatePreview();
      }}>{t("Bỏ đề xuất", "Dismiss proposal")}</Button>
    </div>
  );

  const markerLayout = scene && sourceSize.width && sourceSize.height
    ? chipLayout(scene.slots.map(slot => slot.box), sourceSize.width, sourceSize.height) : null;
  const photo = (
    <div className={"photo" + (scene ? " uploaded" : "")} ref={photoRef}>
      {selectedChange && <div className="studio-photo-preview" id="studio-photo-proposal">
        <img src={selectedChange.item.image} alt="" />
        <div role="status">
          <small>{t("Đề xuất trên ảnh tham chiếu", "Proposal on the reference photo")}</small>
          <strong>{selectedChange.index + 1} · {selectedChange.item.name} · {delta(selectedChange.item, selectedChange.previous)}</strong>
        </div>
        <Button variant="zen" type="button" key={selectedChange.index} autoFocus aria-label={t("Đóng xem trước", "Close item preview")} onClick={() => {
          previewTrigger.current?.focus();
          setPreviewMarker(null);
        }}><X size={18} /></Button>
      </div>}
      {scene && (
        <div className="source" ref={sourceRef}>
          <img
            src={"/photos/" + scene._id}
            alt={t("Ảnh bàn làm việc", "Desk photo")}
          />
          {labels && scene.slots.map(({ box }, i) => <span key={`box-${i}`} className="studio-detection-box" aria-hidden="true" style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${(box[2] - box[0]) * 100}%`, height: `${(box[3] - box[1]) * 100}%`, animationDelay: `${i * 80}ms` }} />)}
          {labels &&
            scene.slots.map(({ category, box }, i) => (
              <Button variant="zen" type="button"
                className="tag dir-g-marker"
                key={i}
                data-compact={markerLayout?.[i].compact}
                data-selected={activeSlot === i}
                data-proposed={previewMarker === i}
                data-proposal-cue={!!markerChange(i)}
                aria-pressed={markerChange(i) ? previewMarker === i : undefined}
                aria-label={(i + 1) + " " + names[category][lang] + (markerChange(i) ? " · " + proposalCue + " · " + markerChange(i)?.item.name : "")}
                style={{
                  left: markerLayout?.[i].x ?? (box[0] + box[2]) * sourceSize.width / 2,
                  top: markerLayout?.[i].y ?? (box[1] + box[3]) * sourceSize.height / 2,
                  width: markerLayout?.[i].width,
                  height: markerLayout?.[i].height,
                  minWidth: markerLayout?.[i].width,
                  minHeight: markerLayout?.[i].height,
                }}
                onClick={event => {
                  if (markerChange(i)) return showChange(i, event.currentTarget);
                  setActiveSlot(i);
                  if (!editing) document.getElementById("offer-" + i)?.focus();
                }}
              >
                <Badge variant="inline" className="tag-index">{i + 1}</Badge>{" "}
                <span className="tag-name">{names[category][lang]}</span>
                {markerChange(i) && <Badge variant="inline" className="studio-marker-cue">{proposalCue}<span className="visually-hidden"> · {markerChange(i)?.item.name}</span></Badge>}
              </Button>
            ))}
        </div>
      )}
      <div className="photoTools">
        <span>
          <ScanLine size={16} />
          {scene
            ? t("Ảnh tham chiếu · ", "Reference photo · ") + scene.slots.length + t(" món", " detected")
            : <><span className="studio-reference-label">{t("Ảnh tham chiếu · ", "Reference photo · ")}</span>{t("4 món", "4 items")}</>}
        </span>
        {scene && editing && <a className="studio-review-jump" href="#photo-review"
          onClick={() => document.getElementById("photo-review")?.focus()}>
          {t("Kiểm tra nhãn", "Review labels")}
        </a>}
        <Button variant="zen" type="button"
          className="icon"
          aria-label={
            labels ? t("Ẩn nhãn", "Hide labels") : t("Hiện nhãn", "Show labels")
          }
          onClick={() => setLabels(!labels)}
        >
          {labels ? <Eye size={18} /> : <EyeOff size={18} />}
        </Button>
      </div>
      {!scene && (
        <div className="studio-g-sample-photo" ref={samplePhoto}>
          <img
            className="desk"
            fetchPriority="high"
            src="/desk.webp"
            srcSet="/desk-mobile.webp 840w, /desk.webp 1536w"
            sizes="100vw"
            width={1536}
            height={1024}
            alt={t(
              "Bàn gỗ bên cửa sổ với đèn màu cam, kệ màn hình, tai nghe và bàn phím.",
              "Wooden desk by a window with an orange lamp, monitor shelf, headphones and keyboard.",
            )}
          />
          {labels && samplePins.slice(0, slots.length).map(([x, y], i) => (
            <Button variant="zen" type="button"
              key={i}
              className="tag dir-g-marker"
              style={{ "--marker-x": (x - 50) / 100, "--marker-bottom": (100 - y) / 100 } as CSSProperties}
              aria-label={markerChange(i) ? undefined : (i + 1) + " · " + pinText(i)}
              aria-pressed={markerChange(i) ? previewMarker === i : !!pins[i]}
              data-proposal-cue={!!markerChange(i)}
              data-proposed={previewMarker === i}
              disabled={!items.length && !pins[i]}
              onClick={event => markerChange(i) ? showChange(i, event.currentTarget) : toggle(i)}
            >
              <span>{i + 1}</span>
              {markerChange(i) && <Badge variant="inline" className="studio-marker-cue">{proposalCue}<span className="visually-hidden"> · {markerChange(i)?.item.name}</span></Badge>}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
  const slider = (
    <Slider
      className="budget"
      min={1000000}
      max={scene ? 12000000 : 5000000}
      step={50000}
      largeStep={500000}
      value={budget}
      onValueChange={(value) => {
        if (typeof value !== "number") return;
        invalidatePreview();
        setEdited(null);
        if (inlineEdits || textEdits) {
          const recomposed = solve(slots, pins, value);
          setBudgetStatus(recomposed.length === items.length && recomposed.every((offer, i) => offer.sku === items[i].sku)
            ? "same" : "updated");
        }
        setBudget(value);
        react("drag", 220);
      }}
      onValueCommitted={() => {
        setDragging(false);
      }}
      locale={lang ? "en-GB" : "vi-VN"}
    >
      <div className="split">
        <SliderLabel>{t("Ngân sách", "Budget")}</SliderLabel>
        <strong>{money(budget)}</strong>
      </div>
      <SliderControl className="control" onPointerDown={() => setDragging(true)} onPointerCancel={() => setDragging(false)}>
        <SliderTrack className="track">
          <SliderIndicator className="fill" />
          <SliderThumb className="thumb" aria-label={t("Ngân sách", "Budget")} aria-valuetext={money(budget)} />
        </SliderTrack>
      </SliderControl>
      <div className="split limits">
        <span>{money(1000000)}</span>
        <span>{money(scene ? 12000000 : 5000000)}</span>
      </div>
      {(inlineEdits || textEdits) && items.length > 0 && total <= budget && (
        <p className="studio-budget-feedback">
          <strong>{proposal ? t("Còn lại (hiện tại) ", "Remaining now ") : t("Còn ", "Remaining ")}{money(budget - total)}</strong>
          {budgetStatus && <span>{budgetStatus === "same"
            ? t(" · Đã đổi ngân sách, các món vẫn giữ nguyên", " · Budget changed, set unchanged")
            : t(" · Đã chọn lại các món theo ngân sách mới", " · Set updated for this budget")}</span>}
        </p>
      )}
    </Slider>
  );
  const products = items.map((item, i) => {
    const recentlyChanged = Boolean(appliedFrom && appliedFrom[i]?.sku !== item.sku);
    return (
      <div key={i} data-recently-changed={recentlyChanged} data-proposed={Boolean(preview && preview.next[i]?.sku !== preview.previous[i]?.sku)} className={"product product" + i} data-pinned={!!pins[i]} id={"offer-" + i} tabIndex={scene ? -1 : undefined}>
        <div className="offer">
          <Image src={item.image} alt="" width={44} height={44} />
          <div className="name">
            {(scene || i < samplePins.length) && <span className="match-number">{i + 1}</span>}
            {names[slots[i].category][lang]} {item.name}
            {scene && <small>{t("Gợi ý thay thế", "Suggested replacement")}</small>}
          </div>
          <b>{money(item.price)}</b>
        </div>
        {inlineEdits && !pins[i] && (
          <div className="set-edit-controls">
            <Button variant="zen" type="button" className="link" disabled={editBusy} onClick={() => requestSwap(i, "cheaper")}>
              {t("Tìm món rẻ hơn", "Find a cheaper item")}
            </Button>
            <Button variant="zen" type="button" className="link" disabled={editBusy} onClick={() => requestSwap(i, "replace")} data-secondary>
              {t("Tìm món khác", "Find another item")}
            </Button>
          </div>
        )}
        <Button variant="zen" type="button"
          className="icon pin"
          aria-pressed={!!pins[i]}
          aria-label={pinText(i)}
          disabled={!items.length && !pins[i]}
          onClick={() => toggle(i, true)}
        >
          {pinMotion?.index === i && pinMotion.selection === pins
            ? <AnimatedPin size={17} aria-hidden="true" fill="currentColor" animate />
            : <Pin size={17} fill={pins[i] ? "currentColor" : "none"} />}
        </Button>
      </div>
    );
  });
  const checkout = (
    <div className="checkout dir-g-purchase">
      <div className="total" aria-live="polite">
        <span>{t("Tổng cộng", "Set total")}</span>
        <strong>{money(total)}</strong>
        {items.length > 0 && <Button variant="zen" type="button" className="link studio-g-details-link" onClick={() => setDetailsOpen(true)}>
          {t(`Xem đủ ${items.length} món`, `View selection (${items.length})`)}
        </Button>}
      </div>
      <Button variant="zen" type="button"
        className="buy"
        data-zen-buy-set
        disabled={!items.length || total > budget}
        onClick={() => openBag(true)}
      >
        {!items.length ? (
          t("Chưa có bộ phù hợp", "No matching set")
        ) : total > budget ? (
          t("Vượt ngân sách ", "Over budget by ") + money(total - budget)
        ) : (
          <>
            <ShoppingBag size={19} />
            {t("Thêm cả bộ vào giỏ", "Add set to cart")}
          </>
        )}
      </Button>
      {minimumTotal !== null && <div className="studio-minimum-budget">
        <p>{t(`Bộ rẻ nhất còn hàng có tổng ${money(minimumTotal)}.`, `The cheapest available set totals ${money(minimumTotal)}.`)}</p>
        {minimumBudget !== null && minimumBudget <= (scene ? 12000000 : 5000000) && <Button variant="zen" type="button" className="link" onClick={() => {
          const nextBudget = minimumBudget;
          invalidatePreview(); setBudget(nextBudget);
          setEdited({ slots, pins, budget: nextBudget, items: minimumSet!, undo: null });
          setBudgetStatus(minimumSet!.length === items.length && minimumSet!.every((offer, i) => offer.sku === items[i].sku) ? "same" : "updated");
          studio.current?.querySelector<HTMLElement>('.budget input[type="range"]')?.focus();
        }}>{t(`Đặt ngân sách ${money(minimumBudget)}`, `Set budget to ${money(minimumBudget)}`)}</Button>}
      </div>}
    </div>
  );
  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={studio}
        className={"app b live" + (report ? "" : " dir-g studio-g") + (dark ? " dark" : "")}
        data-theme={report ? undefined : dark ? "dark" : "light"}
        data-studio-assistant={!report && (inlineEdits || textEdits || catalogueQa)}
        lang={t("vi", "en")}
        onPointerOver={(e) => {
          if (e.pointerType !== "mouse") return;
          const target = e.target as Element;
          setHover(
            target.closest(".tag") ? "label" :
            target.closest(".pin") ? "pin" :
            target.closest(".product") ? "product" :
            target.closest("a, .link") ? "link" :
            target.closest("button, .brand") ? "button" : "idle",
          );
        }}
        onPointerLeave={() => setHover("idle")}
        onPointerDown={(e) => {
          if ((e.target as Element).closest("button, .brand")) react("press", 180);
        }}
      >
        <a className="skip" href="#main">
          {t("Đến nội dung chính", "Skip to content")}
        </a>
        <header data-role={user?.role}>
          <div className="nav">
            <div className="brand">
              <ZenMark state={pose} />
              zen
            </div>
            {report ? (
              <strong className="role">
                {report.kind === "admin"
                  ? t("Quản trị", "Admin")
                  : t("Bán hàng", "Seller")}
              </strong>
            ) : null}
            <div className="tools">
              {(!user || user.role === "buyer") && (
                <Button variant="zen" type="button"
                  aria-label={t("Giỏ hàng", "Cart")}
                  className="icon"
                  onClick={() => openBag(false)}
                >
                  <ShoppingBag />
                </Button>
              )}
              <Button variant="zen" type="button"
                ref={accountButton}
                className="icon"
                aria-label={
                  user ? t("Tài khoản", "Account") : t("Đăng nhập", "Sign in")
                }
                onClick={() => {
                  setAfterLogin(null);
                  openLogin();
                }}
              >
                <UserRound />
              </Button>
              {textEdits && !user && !report && (
                <Button variant="zen" type="button" className="studio-g-guest-edit" onClick={() => {
                  setAfterLogin(null);
                  openLogin();
                }} aria-label={t("Đăng nhập để nhờ zen chỉnh bộ sản phẩm", "Sign in to ask zen to adjust your set")}>
                  <Sparkles size={16} />
                </Button>
              )}
              <Button variant="zen" type="button" onClick={() => {
                const url = new URL(window.location.href);
                url.searchParams.set("lang", lang ? "vi" : "en");
                window.history.replaceState(null, "", url);
                setLang(1 - lang);
                react("language");
              }}>{t("EN", "VI")}</Button>
              <Button variant="zen" type="button"
                className="icon theme"
                aria-label={
                  dark
                    ? t("Giao diện sáng", "Light theme")
                    : t("Giao diện tối", "Dark theme")
                }
                onClick={() => {
                  const url = new URL(location.href);
                  url.searchParams.set("theme", next);
                  window.history.replaceState(null, "", url);
                  setTheme(next);
                  react("theme");
                }}
              >
                {dark ? <Sun /> : <Moon />}
              </Button>
            </div>
            {!report && <PrimaryLinks role={user?.role} path="/" catalogue={catalogueQa}
              query={{ lang: lang ? "en" : "vi", theme: dark ? "dark" : "light" }} />}
          </div>
        </header>
        {payment && (
          <div className="payment-note" role="status">
            <ZenMark state={payment === "paid" ? "success" : "error"} />
            {payment === "paid" ? t("Đã thanh toán đơn hàng", "Order paid") :
              t("Chưa xác nhận được thanh toán. Mở giỏ hàng để kiểm tra đơn.", "We couldn’t confirm payment. Check your orders in the cart.")}
          </div>
        )}
        {report ? (
          <Overview report={report} lang={lang} />
        ) : (
          <main className="studio" id="main" ref={stage} data-editing={Boolean(scene && editing)}>
            {photo}
            <div className="intro">
              <h1>{!scene && !lang ? <><span>Phối góc</span>{" "}<span>làm việc</span></> : heading}</h1>
              <div className="studio-g-photo-actions">
              <input
                ref={picker}
                hidden
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={t("Ảnh bàn", "Desk photo")}
                data-zen-photo-ready={photoReady}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file || busy) return;
                  if (user?.role === "buyer") void readPhoto(file);
                  else {
                    pendingPhoto.current = file;
                    setAfterLogin("photo");
                    openLogin();
                  }
                }}
              />
              {!scene && <Badge variant="inline" className="studio-sample-label">{t("Ảnh mẫu", "Sample")}</Badge>}
              <Button variant="zen" type="button" disabled={busy} onClick={() => picker.current?.click()}>
                {busy ? <ZenMark state="reading" /> : <ScanLine />}
                {busy ? t("Đang xem ảnh…", "Checking photo…") : t("Tải ảnh của bạn", "Upload your photo")}
              </Button>
              </div>
              <p className="studio-g-photo-note" aria-live="polite">
                {failed
                  ? t(
                      "Không đọc được ảnh. Thử lại với ảnh bàn làm việc dạng JPG, PNG hoặc WebP, tối đa 5 MB.",
                      "We couldn’t read the photo. Try a JPG, PNG or WebP photo of your desk up to 5 MB.",
                    )
                  : scene && editing
                    ? t(
                        "Kiểm tra nhãn trên ảnh trước khi phối.",
                        "Review the labels before matching.",
                      )
                    : null}
              </p>
              {(busy || matching || editBusy) && <div className="studio-progress" role="status">
                <strong>{t("zen đang xử lý", "zen is working")}</strong>
                {editBusy ? <span>{t("Đang xử lý yêu cầu…", "Processing your request…")}</span> : <ol>
                  <li>{busy ? t("Đang gửi và phân tích ảnh…", "Uploading and analysing your photo…") : t("Đã phân tích ảnh", "Photo analysed")}</li>
                  <li>{matching ? t("Đang xử lý nhãn…", "Processing labels…") : t("Chờ kiểm tra nhãn và phối sản phẩm", "Review labels before matching products")}</li>
                </ol>}
              </div>}
              {scene && (
                <Button variant="zen" type="button"
                  className="link"
                  onClick={useSample}
                >
                  {t("Xem ảnh mẫu", "Use sample photo")}
                </Button>
              )}
            </div>
            <p className="visually-hidden" role="status" aria-atomic="true">
              {removedLabel && (removedLabel.remaining
                ? t(`Đã bỏ nhãn ${names[removedLabel.category][lang]}. Còn ${removedLabel.remaining} nhãn.`,
                    `Removed ${names[removedLabel.category][lang]}. ${removedLabel.remaining} remaining.`)
                : t("Đã bỏ nhãn cuối cùng. Ảnh này không còn nhãn.", "Last label removed. No labels remain on this photo."))}
            </p>
            <div className="board">
              {scene && editing ? (
                <div className="studio-g-review dir-g-proposal" id="photo-review" tabIndex={-1}>
                  <Editor
                    key={scene._id}
                    scene={scene}
                    lang={lang}
                    active={activeSlot}
                    onSelect={setActiveSlot}
                    onLoading={setMatching}
                    onSample={useSample}
                    onError={() => react("error")}
                    onSave={(s, groups, fused, removed) => {
                      setRemovedLabel(removed ? { category: removed, remaining: s.slots.length } : null);
                      invalidatePreview();
                      setEdited(null);
                      setSlots(groups);
                      setPins(groups.map(() => null));
                      setHybrid(fused);
                      focusMatch.current = true;
                      setScene(s);
                      setEditing(false);
                    }}
                  />
                </div>
              ) : (
                <>
                  <section className="studio-g-set dir-g-dock" ref={dock} aria-labelledby="studio-set-title"
                    style={trayHeight ? { "--studio-tray-height": trayHeight + "px" } as CSSProperties : undefined}>
                    <div className="dir-g-dock-top">
                      <div className="studio-g-set-heading">
                        <div className="boardTitle dir-g-panel-head">
                          <h2 id="studio-set-title">{t("Bộ sản phẩm", "Your set")}</h2>
                          {scene && (
                            <Button variant="zen" type="button" className="link" onClick={() => { invalidatePreview(); setEditing(true); }}>
                              {t("Sửa nhãn", "Edit labels")}
                            </Button>
                          )}
                          <span>
                            <Pin size={14} />
                            {pins.filter(Boolean).length} {t("món đã ghim", "pinned")}
                          </span>
                    {railRange.last > 0 && (railRange.first > 1 || railRange.last < items.length) && (
                      <div className="studio-g-rail-nav">
                        <span aria-live="polite">{railRange.first}–{railRange.last} / {items.length}</span>
                        <Button variant="zen" type="button" aria-label={t("Món trước", "Previous items")} disabled={railRange.first <= 1}
                          onClick={() => pageRail(false)}><ChevronLeft /></Button>
                        <Button variant="zen" type="button" aria-label={t("Món tiếp theo", "Next items")} disabled={railRange.last >= items.length}
                          onClick={() => pageRail(true)}><ChevronRight /></Button>
                      </div>
                    )}
                        </div>
                        <p className="studio-g-hint">{hint}</p>
                      </div>
                      {slider}
                    </div>
                    {suggested && <Suggestion variant="zen" ref={savingsTrigger}
                      suggestion={t("Xem phương án tiết kiệm", "Preview savings")}
                      className="link studio-g-review-swap rounded-none" aria-disabled={editBusy} onClick={() => {
                        if (!editBusy && savingsTrigger.current) void requestSwap(0, "cheaper", savingsTrigger.current);
                      }} />}
                    {preview?.quick && compared && (
                      <section className="studio-g-quick-swap" aria-label={t("Phương án tiết kiệm", "Lower-cost option")}>
                        {comparison}
                        <div className="studio-g-quick-summary">
                          <div>
                            <strong>{t("Tiết kiệm ", "Save ")}{money(totalPrice(compared.previous) - totalPrice(compared.next))}</strong>
                            <span>{t("Tổng mới ", "New total ")}{money(totalPrice(compared.next))}</span>
                          </div>
                          {preview?.quick && previewActions}
                        </div>
                      </section>
                    )}
                    {appliedFrom && edited?.undo && (
                      <div className="studio-g-applied">
                        {singleSwap && <img src={singleSwap.item.image} alt="" width={32} height={32} />}
                        <p role="status">
                          {singleSwap
                            ? t(`${singleSwap.index + 1} · Đã đổi ${changeLabel(singleSwap.previous, singleSwap.item)[0]} sang ${changeLabel(singleSwap.previous, singleSwap.item)[1]}`,
                                `${singleSwap.index + 1} · Swapped ${changeLabel(singleSwap.previous, singleSwap.item)[0]} for ${changeLabel(singleSwap.previous, singleSwap.item)[1]}`)
                            : t("Đã cập nhật bộ sản phẩm", "Set updated")}
                          {appliedSaving > 0 && <strong>{t(" · Giảm ", " · Saved ")}{money(appliedSaving)}</strong>}
                        </p>
                        <Button variant="zen" type="button" className="studio-g-undo" ref={undoButton} onClick={() => {
                          const previous = edited.undo;
                          if (!previous) return;
                          proposalFocus.current = "heading";
                          setSlots(previous.slots);
                          setPins(previous.pins);
                          setBudget(previous.budget);
                          setEdited({ ...previous, undo: null });
                          invalidatePreview();
                          toast.add({ type: "success", title: t("Đã hoàn tác.", "Change undone.") });
                        }}>{t("Hoàn tác", "Undo")}</Button>
                      </div>
                    )}
                    <ScrollArea className="studio-rail" viewportProps={{
                      className: "products dir-g-rail", ref: rail, onScroll: readRail,
                      ...{ "data-assistant": inlineEdits },
                    }}>{products}</ScrollArea>
                    {!items.length && (
                      <p className="zen-status"><ZenMark state="empty" />
                        {t("Chưa tìm được bộ phù hợp. Thử đổi ảnh hoặc bỏ ghim một món.", "No matching set yet. Try another photo or unpin an item.")}
                      </p>
                    )}
                    {scene && (
                      <small>
                        {hybrid
                          ? t("Gợi ý dựa trên từ khóa và ý nghĩa của mô tả", "Matched by keywords and meaning")
                          : t("Gợi ý theo từ khóa trong mô tả", "Matched by keywords in the description")}
                      </small>
                    )}
                  </section>
                  {(inlineEdits || textEdits) && (
                    <section className="set-edit-status dir-g-proposal studio-g-assistant" data-empty={!user && !preview && !editStatus && edited?.undo !== null} aria-labelledby="studio-proposal-title">
                      <div className="dir-g-panel-head"><h2 id="studio-proposal-title" ref={proposalHeading} tabIndex={-1}>
                        {t("Đề xuất của zen", "Suggestions from zen")}
                      </h2></div>
                      {proposal && <div className="studio-g-decision">
                        {proposal.targets?.length ? <h3 id="desk-plan-title" ref={briefHeading} tabIndex={-1}>
                          {t("Phối lại góc làm việc", "Desk style plan")}
                        </h3> : null}
                        <dl className="set-edit-ledger" aria-live="polite">
                          <div><dt>{t("Tổng hiện tại", "Current total")}</dt><dd>{money(total)}</dd></div>
                          <div><dt>{t("Tổng đề xuất", "Proposed total")}</dt><dd>{money(proposedTotal)}</dd></div>
                          <div><dt>{t("Còn lại nếu áp dụng", "Remaining if applied")}</dt><dd>{money(proposedBudget - proposedTotal)}</dd></div>
                        </dl>
                        {changed.length > 0 && <ul className="studio-decision-changes">
                          {changed.map(({ item, previous, index }) => {
                            const name = previous ? changeLabel(previous, item).join(" → ") : t(`Thêm ${item.name}`, `Add ${item.name}`);
                            const change = <><span>{index + 1} · {name}</span><b>{delta(item, previous)}</b></>;
                            return <li key={index} data-slot={index + 1}>{index < markerCount
                              ? <Button variant="zen" type="button" aria-label={index + 1 + " · " + name + " " + delta(item, previous) + " · " + t(`Xem món ${index + 1} trên ảnh`, `Show item ${index + 1} on photo`)}
                                  aria-pressed={previewMarker === index} onClick={event => showChange(index, event.currentTarget)}>{change}</Button>
                              : change}</li>;
                          })}
                        </ul>}
                        {previewActions}
                        <Button variant="zen" type="button" className="link studio-reasons" aria-haspopup="dialog"
                          onClick={() => setReasonsOpen(true)}>
                          {t("Các phương án khác", "Other options")} · {proposal.decision.rejections.length}
                        </Button>
                      </div>}
                      <div className="studio-g-assistant-content">
                      {textEdits && !proposal && (user ? (
                        <PromptInput className="set-edit-request" onSubmit={(_, event) => {
                          if (editBusy || !items.length) return;
                          return requestForm.handleSubmit(() => requestTextEdit(), errors => {
                            setEditStatus(errors.message?.message ?? "");
                          })(event);
                        }}>
                          <label htmlFor="set-edit-text">{t("Nhờ zen chỉnh bộ sản phẩm", "Ask zen to adjust your set")}</label>
                          <PromptInputTextarea readOnly={editBusy} rows={2} id="set-edit-text" maxLength={300}
                            placeholder={t("Ví dụ: Thêm cây, tổng dưới 3 triệu đồng", "Example: Add a plant and stay under 3 million VND")}
                            {...requestForm.register("message", { onChange: () => invalidatePreview() })} />
                          <PromptInputSubmit variant="zen" aria-label={undefined} className="buy studio-g-submit-edit"
                            disabled={editBusy || !editRequest.trim() || !items.length}>
                            {editBusy ? <span className="studio-searching">
                              {t("Đang tìm", "Searching")}
                              <span aria-hidden="true"><Shimmer as="span" className="studio-searching">…</Shimmer></span>
                            </span>
                              : t("Xem đề xuất", "Preview edit")}
                          </PromptInputSubmit>
                        </PromptInput>
                      ) : null)}
                      {proposal && !editBusy && !planFailed && !briefDirty && !noDeskChange
                        ? <p className="zen-status" role="status">{t("Bộ hiện tại chưa đổi.", "Current set is unchanged.")}</p>
                        : editStatus && <p className="zen-status" role="status">{editStatus}</p>}
                      {planFailed && <div className="set-edit-controls">
                        <Button variant="zen" type="button" className="link" disabled={editBusy} onClick={() => void requestTextEdit(!!preview)}>
                          {t("Thử lại", "Try again")}
                        </Button>
                        {scene && <Button variant="zen" type="button" className="link" onClick={useSample}>
                          {t("Phối với ảnh mẫu", "Build with the sample photo")}
                        </Button>}
                        {!scene && <small>{t("Bạn vẫn có thể phối các món trong ảnh mẫu ở đây.", "You can still build with the sample photo here.")}</small>}
                      </div>}
                      {preview?.planningSlots && brief.length > 0 && (
                        <details className="desk-plan" key={preview.version}>
                          <summary>{t("Chỉnh yêu cầu phối", "Edit plan constraints")}</summary>
                          <div className="desk-plan-fields">
                          {preview.planningSlots.map(({ pinned, category }, index) => pinned &&
                            <small key={index}>{index + 1} · {names[category][lang]} · {t("Giữ món đã ghim", "Keep pinned item")}</small>)}
                          {brief.map((target, index) => {
                            const slot = preview.planningSlots![target.slot - 1];
                            const matched = preview.next[target.slot - 1]?.evidence?.finish === target.finish;
                            return <div key={target.slot}>
                              <label>{target.slot} · {names[slot.category][lang]}
                                <select value={target.finish ?? ""} disabled={editBusy} onChange={event => {
                                  const finish = event.currentTarget.value || null;
                                  setBrief(brief.map((entry, i) => i === index ? { ...entry, finish, required: !!finish && entry.required } : entry));
                                }}>
                                  <option value="">{t("Giữ nguyên", "Keep current")}</option>
                                  {slot.finishes.map(finish => <option key={finish} value={finish}>{finishLabel(finish, lang)}</option>)}
                                </select>
                              </label>
                              {target.finish && <label className="desk-plan-required">
                                <input type="checkbox" checked={target.required} disabled={editBusy} onChange={event => {
                                  const required = event.currentTarget.checked;
                                  setBrief(brief.map((entry, i) => i === index ? { ...entry, required } : entry));
                                }} />{t("Bắt buộc đúng màu", "Require this finish")}
                              </label>}
                              {!briefDirty && target.finish && !matched && <small>{t("Chưa có món đúng màu hoặc kiểu này trong đề xuất.", "This option doesn’t match your preferred finish.")}</small>}
                            </div>;
                          })}
                          <Button variant="zen" type="button" className="link" disabled={!briefDirty || editBusy} onClick={() => requestTextEdit(true)}>
                            {t("Cập nhật theo lựa chọn", "Update preview")}
                          </Button>
                          </div>
                        </details>
                      )}
                      {proposal && <details className="studio-proposal-details">
                        <summary>{t("Chi tiết từng món", "Item details")}</summary>
                        {comparison}
                      </details>}
                      </div>
                    </section>
                  )}
                  {!proposal && checkout}
                </>
              )}
            </div>
          </main>
        )}
        <Dialog open={loginOpen} onOpenChange={open => { if (!open) closeLogin(); }}>
          <StudioDialogContent container={studio} finalFocus={loginTrigger} className="account-dialog">
          <div className="split">
            <DialogTitle className="studio-dialog-title"><ZenMark state={error ? "blocked" : "idle"} />
              {user ? t("Tài khoản", "Account") : t("Đăng nhập", "Sign in")}
            </DialogTitle>
            <DialogClose render={<Button variant="zen" type="button" className="icon" />} aria-label={t("Đóng", "Close")}>
              <X />
            </DialogClose>
          </div>
          {user ? (
            <>
              <p>{user.email}</p>
              {user.role === "buyer" && <Link className="link" href={{ pathname: "/scenes", query: { lang: t("vi", "en"), theme: dark ? "dark" : "light" } }}>{t("Ảnh của tôi", "My photos")}</Link>}
              {user.role === "buyer" && <BuyerLink className="link" href={{ pathname: "/cart", query: { lang: t("vi", "en"), theme: dark ? "dark" : "light" } }}>{t("Mở giỏ hàng", "Open cart")}</BuyerLink>}
              {user.role === "buyer" && <Link className="link" href={{ pathname: "/orders", query: { lang: t("vi", "en"), theme: dark ? "dark" : "light" } }}>{t("Đơn hàng", "Orders")}</Link>}
              <Button variant="zen" type="button"
                className="buy"
                onClick={async () => {
                  await signOut();
                  location.reload();
                }}
              >
                {t("Đăng xuất", "Sign out")}
              </Button>
            </>
          ) : (
            <form
              onSubmit={credentials.handleSubmit(async (values, event) => {
                const submitter = (event?.nativeEvent as SubmitEvent).submitter;
                const data = new FormData();
                data.set("email", values.email);
                data.set("password", values.password);
                data.set("mode", submitter instanceof HTMLButtonElement ? submitter.value : "login");
                const instance = loginInstance.current;
                const photo = afterLogin === "photo" ? pendingPhoto.current : null;
                const result = await signIn(data);
                if (!result && instance !== loginInstance.current) return;
                setError(!result);
                if (!result) {
                  credentials.setFocus("email");
                  react("blocked");
                }
                if (result) {
                  loginTrigger.current = accountButton.current;
                  setUser(result);
                  if (result.role !== "buyer") location.assign("/?lang=" + t("vi", "en") + "&theme=" + (dark ? "dark" : "light"));
                  else if (instance !== loginInstance.current) {
                    // The cookie was set, but the dismissed dialog no longer owns an action.
                    closeLogin();
                    return;
                  } else if (afterLogin === "cart" || afterLogin === "buy")
                    setBag({
                      items:
                        afterLogin === "buy"
                          ? items.map(({ sku, price }) => ({ sku, price }))
                          : null,
                    });


                  if (result.role === "buyer" && photo) void readPhoto(photo);
                  closeLogin();
                }
              }, () => { setError(true); react("blocked"); })}
            >
              <label>
                Email
                <Input className="h-auto transition-none aria-invalid:ring-0"
                  type="email"
                  autoComplete="username"
                  {...credentials.register("email")}
                  aria-invalid={error || undefined}
                  aria-describedby={error ? "signin-error" : undefined}
                  required
                  maxLength={254}
                />
              </label>
              <label>
                {t("Mật khẩu", "Password")}
                <Input className="h-auto transition-none aria-invalid:ring-0"
                  type="password"
                  autoComplete="current-password"
                  required
                  minLength={10}
                  maxLength={128}
                  {...credentials.register("password")}
                  aria-invalid={error || undefined}
                  aria-describedby={error ? "signin-error" : undefined}
                />
              </label>
              {error && (
                <p id="signin-error" className="form-error" role="alert">
                  {t(
                    "Vui lòng kiểm tra lại email và mật khẩu. Mật khẩu cần từ 10 đến 128 ký tự.",
                    "Please check your email and password. Passwords must be 10–128 characters.",
                  )}
                </p>
              )}
              <Button variant="zen" type="submit" disabled={credentials.formState.isSubmitting} className="buy" name="mode" value="login">
                {t("Đăng nhập", "Sign in")}
              </Button>
              <Button variant="zen" type="submit" disabled={credentials.formState.isSubmitting} name="mode" value="register">
                {t("Tạo tài khoản", "Create account")}
              </Button>
            </form>
          )}
          </StudioDialogContent>
        </Dialog>
        {proposal && <Dialog open={reasonsOpen} onOpenChange={setReasonsOpen}>
          <StudioDialogContent container={studio} className="cart-dialog studio-reasons-dialog">
          <div className="split">
            <DialogTitle className="studio-dialog-title">{t("Các phương án khác", "Other options")} · {proposal.decision.rejections.length}</DialogTitle>
            <DialogClose render={<Button variant="zen" type="button" className="icon" />} aria-label={t("Đóng", "Close")}><X /></DialogClose>
          </div>
          <div className="studio-solver">
            <strong>{proposal.decision.method === "swap"
              ? t("Đổi lần lượt từng món", "Swapped items one at a time")
              : proposal.decision.method === "exact"
                ? t("Đã kiểm tra mọi cách phối trong danh sách rút gọn", "Checked every combination within the shortlist")
                : t("Chọn các món có điểm cao trước, rồi tìm cách giảm chi phí", "Picked high-scoring items first, then looked for savings")}</strong>
            {proposal.decision.combinations !== undefined && <p>
              {proposal.decision.combinations.toLocaleString(lang ? "en-GB" : "vi-VN")}
              {t(" cách phối khi giữ nguyên các món đã chọn. zen kiểm tra từng cách nếu có tối đa 4.096 cách phối.",
                " combinations with your chosen items fixed. For up to 4,096 combinations, zen checks every one.")}
            </p>}
            {proposal.decision.rejections.length > 0 && <>
              <p>{t("Mỗi lần đổi chỉ thay một món. Mỗi lượt tìm hiển thị tối đa ba sản phẩm hết hàng.",
                "Each swap changes one item. Each search shows up to three sold-out products.")}</p>
              <ul>{proposal.decision.rejections.map(({ slot, sku, reason, excess, actual, required }) =>
                <li key={slot + ":" + sku}>
                  <b>{slot} · {names[proposal.next[slot - 1].category][lang]} · {sku}</b>
                  <span>{reason === "stock" ? t("Không đủ hàng", "Not enough in stock")
                    : reason === "budget" ? t("Vượt ngân sách ", "Over budget by ") + money(excess!)
                    : reason === "size" ? (actual ? t("Sai kích thước", "Wrong size") : t("Thiếu kích thước", "Size unavailable")) + " · " + (actual ?? "—") + " / " + required
                    : reason === "finish" ? t("Không đúng màu yêu cầu", "Different from the requested finish")
                    : reason === "price" ? t("Không rẻ hơn", "No price reduction")
                    : t("Đủ hàng và trong ngân sách", "In stock and within budget")}</span>
                </li>)}</ul>
            </>}
          </div>
          </StudioDialogContent>
        </Dialog>}
        <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
          <StudioDialogContent container={studio} className="cart-dialog studio-g-breakdown">
          <div className="split">
            <DialogTitle className="studio-dialog-title">{t(`Bộ sản phẩm · ${items.length} món`, `Your set (${items.length})`)}</DialogTitle>
            <DialogClose render={<Button variant="zen" type="button" className="icon" />} aria-label={t("Đóng", "Close")}><X /></DialogClose>
          </div>
          <ul>
            {items.map((item, index) => <li className="split" key={index}>
              <span>{index + 1}. {item.name}</span><b>{money(item.price * item.qty)}</b>
            </li>)}
          </ul>
          <div className="split"><strong>{t("Tổng cộng", "Total")}</strong><strong>{money(total)}</strong></div>
          </StudioDialogContent>
        </Dialog>
        <Toaster />
        <ZenCompanion state={pose} onIdle={setIdle} dense={!!report} />
        {bag && (
          <Bag
            container={studio}
            lang={lang}
            dark={dark}
            ready={ready}
            items={bag.items}
            currentTotal={total}
            currentCount={items.length}
            canAdd={items.length > 0 && total <= budget}
            addSet={() => openBag(true)}
            close={() => { setBag(null); react("hop"); }}
            onPose={react}
            onPending={setWaiting}
          />
        )}
      </div>
    </MotionConfig>
  );
}
