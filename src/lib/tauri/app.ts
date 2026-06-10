import { invokeCommand } from "./invoke";
import type { AppHealth } from "../../types/contracts";

export function getAppHealth(): Promise<AppHealth> {
  return invokeCommand<AppHealth>("app_health");
}
