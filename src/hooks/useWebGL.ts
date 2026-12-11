import { hasWebGL } from "../three/webgl";
import { useIsClient } from "./useIsClient";

let supported: boolean | undefined;

/**
 * Whether the browser can render the 3D scenes. The prerender and hydration
 * assume it can, so the stage's markup is the same on both sides; the browser
 * is then probed once (cached), and a 3D component switches to its fallback
 * if WebGL is missing. Mount the canvas itself only on the client.
 */
export function useWebGL(): boolean {
  const isClient = useIsClient();
  if (!isClient) return true;
  supported ??= hasWebGL();
  return supported;
}
