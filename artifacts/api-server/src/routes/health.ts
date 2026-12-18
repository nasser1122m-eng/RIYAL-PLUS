import { Router, type IRouter } from "express";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { HealthCheckResponse } from "@workspace/api-zod";

const router: IRouter = Router();

// How long this process has been up, and the longest the server was stuck since the last check. Added on
// 19 Dec 2026 to see from outside why the first page after a wake-up was slow; no visitor data in it.
const stuck = monitorEventLoopDelay({ resolution: 20 });
stuck.enable();

router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  const stuckMs = Math.round(stuck.max / 1e6);
  stuck.reset();
  res.json({ ...data, uptimeSec: Math.round(process.uptime()), stuckMs });
});

export default router;
