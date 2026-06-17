import { useEffect, useRef, useState } from "react";
import { listenProjectDrop } from "../../lib/tauri/projectDrop";

export function useProjectDrop(onDrop: (paths: string[]) => void | Promise<void>) {
  const [active, setActive] = useState(false);
  const onDropRef = useRef(onDrop);

  useEffect(() => {
    onDropRef.current = onDrop;
  }, [onDrop]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;

    void listenProjectDrop((event) => {
      if (event.type === "enter" || event.type === "over") {
        setActive(true);
        return;
      }

      setActive(false);

      if (event.type === "drop" && event.paths.length) {
        void onDropRef.current(event.paths);
      }
    }).then((nextUnlisten) => {
      if (disposed) {
        nextUnlisten?.();
        return;
      }

      unlisten = nextUnlisten;
    }).catch(() => {
      setActive(false);
    });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  return active;
}
