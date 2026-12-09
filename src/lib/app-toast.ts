export type AppToastType = "success" | "error" | "warning" | "info";

export type AppToastInput = {
  type?: AppToastType;
  title: string;
  message?: string;
  duration?: number;
};

/** Emit a consistent in-app toast. Call only from client components. */
export function notifyApp(input: AppToastInput) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AppToastInput>("smartpond:toast", {
    detail: { type: "success", duration: 4500, ...input },
  }));
}
