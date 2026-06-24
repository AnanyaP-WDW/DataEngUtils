import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";

const SHORTCUT = "CommandOrControl+Shift+D";

export function useGlobalShortcut(onTrigger: () => void) {
  useEffect(() => {
    let disposed = false;

    void (async () => {
      const { register, unregister } = await import(
        "@tauri-apps/plugin-global-shortcut"
      );

      if (disposed) return;

      await register(SHORTCUT, async () => {
        const window = getCurrentWindow();
        await window.show();
        await window.setFocus();
        onTrigger();
      });

      if (disposed) {
        await unregister(SHORTCUT);
      }
    })();

    return () => {
      disposed = true;
      void import("@tauri-apps/plugin-global-shortcut").then(({ unregister }) =>
        unregister(SHORTCUT),
      );
    };
  }, [onTrigger]);
}
