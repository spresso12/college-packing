"use client";
// One row in the Messages list that you can swipe left to reveal "Delete"
// (like the iPhone's Messages app). Works with a finger, and with a mouse drag.
//   - Swipe left past halfway: it stays open, showing the red Delete button.
//   - Tap the row while it's open: it closes (and doesn't open the chat).
//   - Up/down movement still scrolls the page normally.
import { useRef, useState, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { Ico } from "@/components/icons";
import { hideChat } from "./actions";

const OPEN = 88; // how far the row slides to show the Delete button, in pixels

export function SwipeToDelete({ poolId, children }: { poolId: string; children: ReactNode }) {
  const [x, setX] = useState(0); // 0 = closed, -OPEN = open
  const [dragging, setDragging] = useState(false);
  // Where the finger started, and whether this is a sideways swipe ("h") or a scroll ("v").
  const start = useRef<{ x: number; y: number; base: number; dir: "h" | "v" | null } | null>(null);
  const swiped = useRef(false);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, base: x, dir: null };
    swiped.current = false;
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.dir) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; // not moved enough to tell yet
      s.dir = Math.abs(dx) > Math.abs(dy) ? "h" : "v";
      if (s.dir === "h") {
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
    if (s.dir !== "h") return;
    swiped.current = true;
    setX(Math.max(-OPEN * 1.3, Math.min(0, s.base + dx)));
  }

  function onPointerEnd() {
    const s = start.current;
    start.current = null;
    setDragging(false);
    if (s?.dir === "h") setX((now) => (now < -OPEN / 2 ? -OPEN : 0));
  }

  // A swipe (or a tap while open) shouldn't also open the chat.
  function onClickCapture(e: React.MouseEvent) {
    if (swiped.current || x !== 0) {
      e.preventDefault();
      e.stopPropagation();
      if (!swiped.current) setX(0);
      swiped.current = false;
    }
  }

  return (
    <div className="relative overflow-hidden">
      {/* The red button that the row slides away from */}
      <form action={hideChat} className="absolute inset-y-0 right-0 flex" style={{ width: OPEN }}>
        <input type="hidden" name="poolId" value={poolId} />
        <button
          type="submit"
          onFocus={() => setX(-OPEN)} // keyboard users: tabbing to it opens the row
          onBlur={() => setX(0)}
          className="flex w-full flex-col items-center justify-center gap-1 bg-red-600 text-sm font-semibold text-white"
        >
          <Ico as={Trash2} className="size-5" />
          Delete
        </button>
      </form>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
        style={{ transform: `translateX(${x}px)`, touchAction: "pan-y" }}
        className={`relative select-none bg-white ${dragging ? "" : "transition-transform duration-200"}`}
      >
        {children}
      </div>
    </div>
  );
}
