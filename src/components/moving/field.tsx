"use client";
// The front page's stacks, made to answer the pointer (ARCHITECTURE.md §13.2).
// Pointing at or focusing a dot lights what it continues and what continues it
// and quiets the rest; pointing at one block of a pile names that version where
// the caption already is, and pressing it opens the dot at that version. The
// drawing is the server's and this only lights it: it wraps nothing, and
// listens on the element it stands in, so the stacks are sent once and without
// script they are all there and each is a link.
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const SHA_LENGTH = 7;

const stackOf = (e: Event) =>
  e.target instanceof Element ? e.target.closest<HTMLElement>(".stack") : null;
const layerOf = (e: Event) =>
  e.target instanceof Element ? e.target.closest<HTMLElement>(".layer") : null;

/** The caption under a dot says which version is pointed at, then says what it did. */
function read(layer: HTMLElement | null, on: boolean) {
  const caption = layer?.closest(".stack")?.querySelector("small");
  if (!(layer && caption)) {
    return;
  }
  if (on) {
    caption.dataset.about ??= caption.textContent ?? "";
    caption.textContent = layer.dataset.tip ?? "";
    caption.classList.add("read");
  } else if (caption.dataset.about !== undefined) {
    caption.textContent = caption.dataset.about;
    caption.classList.remove("read");
  }
}

export function FieldLights({
  kin,
}: {
  /** For each dot, itself and the dots it continues and that continue it. */
  kin: Record<string, string[]>;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const router = useRouter();

  useEffect(() => {
    const root = anchor.current?.parentElement;
    if (!root) {
      return;
    }
    const light = (id: string | undefined) => {
      const set = new Set(id ? (kin[id] ?? [id]) : []);
      root.toggleAttribute("data-pick", id !== undefined);
      for (const stack of root.querySelectorAll<HTMLElement>(".stack")) {
        stack.toggleAttribute("data-rel", set.has(stack.dataset.id ?? ""));
      }
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        light(stackOf(e)?.dataset.id);
        read(layerOf(e), true);
      }
    };
    const out = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        read(layerOf(e), false);
      }
    };
    const press = (e: MouseEvent) => {
      const layer = layerOf(e);
      const stack = layer?.closest<HTMLElement>(".stack");
      if (layer && stack && stack.dataset.elsewhere === undefined) {
        e.preventDefault();
        e.stopPropagation();
        router.push(
          `/${stack.dataset.id}#at-${(layer.dataset.sha ?? "").slice(0, SHA_LENGTH)}`
        );
      }
    };
    const focus = (e: FocusEvent) => light(stackOf(e)?.dataset.id);
    const clear = () => light(undefined);
    root.addEventListener("pointerover", over);
    root.addEventListener("pointerout", out);
    root.addEventListener("pointerleave", clear);
    root.addEventListener("focusin", focus);
    root.addEventListener("focusout", clear);
    // In the capture phase, so that a press on a block is not also a press on the link round it.
    root.addEventListener("click", press, true);
    return () => {
      root.removeEventListener("pointerover", over);
      root.removeEventListener("pointerout", out);
      root.removeEventListener("pointerleave", clear);
      root.removeEventListener("focusin", focus);
      root.removeEventListener("focusout", clear);
      root.removeEventListener("click", press, true);
    };
  }, [kin, router]);

  return <span hidden ref={anchor} />;
}
