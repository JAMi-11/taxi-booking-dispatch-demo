import { useSyncExternalStore } from "react";

// Asked once: every new canvas context counts against the browser's limit and can drop the 3D room.
let known: boolean | null = null;
const check = () => {
  if (known === null) {
    const gl = document.createElement("canvas").getContext("webgl2");
    known = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return known;
};
const never = () => () => {};

export const useWebgl = () => useSyncExternalStore(never, check, () => true);
