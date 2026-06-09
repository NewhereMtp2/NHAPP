import type { Config } from "@react-router/dev/config";

// SPA mode (ADR-001/002): no SSR, self-hosted static build. App lives in src/.
export default {
  appDirectory: "src",
  ssr: false,
} satisfies Config;
