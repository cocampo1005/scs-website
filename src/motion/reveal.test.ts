import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOTION } from "./tokens";

type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void;

let fire: Callback;
const observed = new Set<Element>();

class FakeObserver {
  constructor(cb: Callback) {
    fire = cb;
  }
  observe(el: Element) {
    observed.add(el);
  }
  unobserve(el: Element) {
    observed.delete(el);
  }
  disconnect() {}
}

const entry = (target: Element, isIntersecting: boolean, bottom = 100) => ({
  target,
  isIntersecting,
  boundingClientRect: { bottom } as DOMRect,
});

function setReducedMotion(matches: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches }) as unknown as typeof window.matchMedia;
}

// A fresh module per test: the observer is a module-level singleton
const load = () => import("./reveal");

beforeEach(() => {
  vi.resetModules();
  observed.clear();
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  setReducedMotion(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

function grid(count: number) {
  const ul = document.createElement("ul");
  ul.innerHTML = `<span aria-hidden="true"></span>${"<li></li>".repeat(count)}`;
  document.body.append(ul);
  return ul;
}

describe("scroll reveals", () => {
  it("marks each piece of a group, but not its decoration", async () => {
    const { revealGroup } = await load();
    const ul = grid(3);
    revealGroup("drop")(ul);
    const items = [...ul.querySelectorAll("li")];
    expect(items.every((li) => li.dataset.reveal === "drop")).toBe(true);
    expect(ul.querySelector("span")!.dataset.reveal).toBeUndefined();
    expect(observed.size).toBe(3);
  });

  it("staggers pieces that enter together in document order, capped", async () => {
    const { revealGroup } = await load();
    const ul = grid(8);
    revealGroup("drop")(ul);
    const items = [...ul.querySelectorAll("li")];
    fire([...items].reverse().map((li) => entry(li, true)));
    const delays = items.map((li) => li.style.getPropertyValue("--reveal-delay"));
    expect(delays.slice(0, 3)).toEqual(["0ms", `${MOTION.stagger.step}ms`, `${MOTION.stagger.step * 2}ms`]);
    expect(delays[7]).toBe(`${MOTION.stagger.step * MOTION.stagger.maxSteps}ms`);
    expect(items.every((li) => li.dataset.revealed === "")).toBe(true);
    expect(observed.size).toBe(0);
  });

  it("gives a piece that enters alone no delay (stacked cards on a phone)", async () => {
    const { revealGroup } = await load();
    const ul = grid(3);
    revealGroup("drop")(ul);
    const [, second] = [...ul.querySelectorAll("li")];
    fire([entry(second!, true)]);
    expect(second!.style.getPropertyValue("--reveal-delay")).toBe("0ms");
  });

  it("shows pieces already scrolled past at once, without animating them", async () => {
    const { reveal } = await load();
    const el = document.createElement("div");
    document.body.append(el);
    reveal("rise")(el);
    fire([entry(el, false, -20)]);
    expect(el.dataset.reveal).toBeUndefined();
    expect(el.dataset.revealed).toBeUndefined();
  });

  it("hands the element back once it has landed", async () => {
    const { reveal } = await load();
    const el = document.createElement("div");
    document.body.append(el);
    reveal("drop")(el);
    fire([entry(el, true)]);
    el.dispatchEvent(new Event("animationend"));
    expect(el.dataset.reveal).toBeUndefined();
    expect(el.style.getPropertyValue("--reveal-delay")).toBe("");
  });

  it("leaves content untouched under reduced motion", async () => {
    setReducedMotion(true);
    const { revealGroup } = await load();
    const ul = grid(2);
    revealGroup("drop")(ul);
    expect(ul.querySelector("[data-reveal]")).toBeNull();
    expect(observed.size).toBe(0);
  });

  it("keeps ref callbacks stable per variant", async () => {
    const { reveal, revealGroup } = await load();
    expect(reveal("rise")).toBe(reveal("rise"));
    expect(revealGroup("drop")).toBe(revealGroup("drop"));
  });
});

describe("motion tokens", () => {
  it("match the CSS custom properties", () => {
    const css = fs.readFileSync(path.resolve(__dirname, "../styles/motion.css"), "utf8");
    const value = (name: string) => Number(css.match(new RegExp(`${name}:\\s*(\\d+)ms`))?.[1]);
    expect(value("--duration-fast")).toBe(MOTION.duration.fast);
    expect(value("--duration-base")).toBe(MOTION.duration.base);
    expect(value("--duration-reveal")).toBe(MOTION.duration.reveal);
    expect(value("--stagger-step")).toBe(MOTION.stagger.step);
  });
});
