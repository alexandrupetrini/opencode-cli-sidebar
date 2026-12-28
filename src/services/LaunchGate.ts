import type { StartupGateOutcome } from "./StartupCoordinator";

/**
 * Optional startup coordination and readiness checks before a terminal is spawned.
 */
export interface LaunchGate {
  /** Gate the shared v2 service start; absent means no coordination. */
  beforeStart?(): Promise<StartupGateOutcome>;
  /**
   * Runs before every spawn, including restarts and instance switches.
   *
   * Must never throw or block longer than its own budget; launch always continues.
   */
  beforeSpawn?(): Promise<void>;
}
