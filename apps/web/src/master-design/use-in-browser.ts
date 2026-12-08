import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {
  // The browser flag never changes.
};

/** True in the browser, false in the server render: WebGL needs the browser. */
export const useInBrowser = () =>
  useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false
  );
