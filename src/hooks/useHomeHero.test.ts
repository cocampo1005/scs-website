import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { heroReducer, initialHeroState, SESSION_KEY, useHomeHero, type HeroAction, type HeroState } from "./useHomeHero";
import { track } from "../analytics";

vi.mock("../analytics", () => ({ track: vi.fn() }));
vi.mock("../three/webgl", () => ({ hasWebGL: () => false }));
const tracked = vi.mocked(track);

afterEach(() => {
  tracked.mockClear();
  sessionStorage.clear();
});

describe("hero analytics", () => {
  const events = () => tracked.mock.calls.map(([name, params]) => [name, params]);

  it("reports the first grab and the solve once per attempt, with how it was solved", () => {
    const { result } = renderHook(() => useHomeHero(false));
    act(() => result.current.handleDragStart());
    act(() => result.current.handleDragStart());
    act(() => result.current.handleSolved());
    act(() => result.current.handleSolved());
    expect(events()).toEqual([
      ["hero_puzzle_started", { interaction_type: "drag" }],
      ["hero_puzzle_completed", { method: "drag" }],
    ]);

    // Replay, then "Place it for me": a completion with method "placed"
    act(() => result.current.replay());
    act(() => result.current.place());
    act(() => result.current.handleSolved());
    expect(events().at(-1)).toEqual(["hero_puzzle_completed", { method: "placed" }]);
    expect(events()).toHaveLength(3);
  });

  it("reports nothing for a solve restored from the session", () => {
    sessionStorage.setItem(SESSION_KEY, "1");
    const { result } = renderHook(() => useHomeHero(false));
    act(() => result.current.handleSolved());
    expect(tracked).not.toHaveBeenCalled();
  });
});

const run = (...actions: HeroAction[]): HeroState => actions.reduce(heroReducer, initialHeroState);

describe("hero state", () => {
  it("plays the circuit on a deliberate solve, then settles into the ambient pulse", () => {
    const solved = run({ type: "place" }, { type: "solved", reducedMotion: false });
    expect(solved).toMatchObject({ solved: true, circuit: "playing" });
    expect(heroReducer(solved, { type: "circuitDone" }).circuit).toBe("ambient");
  });

  it("shows the still circuit under reduced motion, with no ambient animation", () => {
    const solved = run({ type: "solved", reducedMotion: true });
    expect(solved.circuit).toBe("static");
    expect(heroReducer(solved, { type: "circuitDone" })).toBe(solved);
  });

  it("restores a session solve straight into the ambient state, without the sequence", () => {
    const restored = run({ type: "restore", reducedMotion: false }, { type: "solved", reducedMotion: false });
    expect(restored).toMatchObject({ solved: true, restored: true, circuit: "ambient" });
    expect(run({ type: "restore", reducedMotion: true }).circuit).toBe("static");
  });

  it("replays from the start with a fresh scene", () => {
    const replayed = run({ type: "solved", reducedMotion: false }, { type: "circuitDone" }, { type: "replay" });
    expect(replayed).toEqual({ ...initialHeroState, replayKey: 1 });
    expect(heroReducer(replayed, { type: "solved", reducedMotion: false }).circuit).toBe("playing");
  });

  it("ignores a second solve report", () => {
    const once = run({ type: "solved", reducedMotion: false }, { type: "circuitDone" });
    expect(heroReducer(once, { type: "solved", reducedMotion: false })).toBe(once);
  });
});
