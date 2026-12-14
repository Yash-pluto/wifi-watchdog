
import { execFileSync } from "node:child_process";

const CONFIG = {
  adapterName: "WiFi",
  checkInterval: 10_000,
};

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  magenta: "\x1b[35m",
  white: "\x1b[37m",
  gray: "\x1b[90m",
};

type LogLevel = "SYS" | "ONLINE" | "WARN" | "RECOVERY" | "DRIVER" | "ERROR";

const LEVEL_COLORS: Record<LogLevel, string> = {
  SYS: ANSI.cyan,
  ONLINE: ANSI.green,
  WARN: ANSI.yellow,
  RECOVERY: ANSI.yellow,
  DRIVER: ANSI.magenta,
  ERROR: ANSI.red,
};

type WifiState =
  | "connected"
  | "disconnected"
  | "connecting"
  | "radio-off"
  | "adapter-disabled"
  | "service-stopped"
  | "adapter-missing"
  | "driver-error"
  | "unavailable";

interface AdapterInfo {
  Status: string;
  Problem: number;
  WlanService: string;
}

function log(level: LogLevel, message: string): void {
  const timestamp = new Date().toLocaleTimeString();
  const color = LEVEL_COLORS[level];

  console.log(
    `${ANSI.gray}[${timestamp}]${ANSI.reset} ${color}[${level}]${ANSI.reset} ${message}`
  );
}

function banner(): void {
  console.clear();

  console.log(`
${ANSI.cyan}${ANSI.bold}
██╗    ██╗ █████╗ ████████╗ ██████╗██╗  ██╗██████╗  ██████╗  ██████╗
██║    ██║██╔══██╗╚══██╔══╝██╔════╝██║  ██║██╔══██╗██╔═══██╗██╔════╝
██║ █╗ ██║███████║   ██║   ██║     ███████║██║  ██║██║   ██║██║  ███╗
██║███╗██║██╔══██║   ██║   ██║     ██╔══██║██║  ██║██║   ██║██║   ██║
╚███╔███╔╝██║  ██║   ██║   ╚██████╗██║  ██║██████╔╝╚██████╔╝╚██████╔╝
 ╚══╝╚══╝ ╚═╝  ╚═╝   ╚═╝    ╚═════╝╚═╝  ╚═╝╚═════╝  ╚═════╝  ╚═════╝
${ANSI.reset}
${ANSI.white}${ANSI.bold}              NETWORK MONITORING & RECOVERY${ANSI.reset}
${ANSI.gray}       ─────────────────────────────────────────────────────${ANSI.reset}

${ANSI.cyan}       AUTHOR      ${ANSI.white}yash-pluto${ANSI.reset}
${ANSI.cyan}       INTERFACE   ${ANSI.white}${CONFIG.adapterName}${ANSI.reset}
${ANSI.cyan}       INTERVAL    ${ANSI.white}${CONFIG.checkInterval / 1000}s${ANSI.reset}
${ANSI.cyan}       STATUS      ${ANSI.green}INITIALIZING${ANSI.reset}

${ANSI.gray}       PRESS CTRL+C TO TERMINATE${ANSI.reset}
`);
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function powershell(command: string): string {
  return execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      command,
    ],
    { encoding: "utf8", timeout: 20_000 }
  ).trim();
}

function checkAdmin(): void {
  const result = powershell(`
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent();
    $principal = New-Object Security.Principal.WindowsPrincipal($identity);
    $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
  `);

  if (result.toLowerCase() !== "true") {
    throw new Error("Administrator privileges required.");
  }
}

function getWifiState(): WifiState {
  const adapter = `'${CONFIG.adapterName.replace(/'/g, "''")}'`;

  try {
    const raw = powershell(`
      $service = Get-Service -Name WlanSvc -ErrorAction SilentlyContinue;

      $adapter = Get-NetAdapter -Name ${adapter} -ErrorAction SilentlyContinue;

      if (!$adapter) {
        @{
          Status = "Missing";
          Problem = 0;
          WlanService = if ($service) { $service.Status.ToString() } else { "Missing" }
        } | ConvertTo-Json -Compress;
        exit 0;
      }

      $device = Get-PnpDevice -InstanceId $adapter.PnPDeviceID -ErrorAction SilentlyContinue;

      @{
        Status = $adapter.Status.ToString();
        Problem = if ($device) { [int]$device.Problem } else { 0 };
        WlanService = if ($service) { $service.Status.ToString() } else { "Missing" }
      } | ConvertTo-Json -Compress
    `);

    const info = JSON.parse(raw) as AdapterInfo;

    if (info.Status === "Missing") return "adapter-missing";
    if (info.Status === "Disabled") return "adapter-disabled";
    if (info.Problem > 0) return "driver-error";
    if (info.WlanService !== "Running") return "service-stopped";

    const output = execFileSync(
      "netsh.exe",
      ["wlan", "show", "interfaces"],
      { encoding: "utf8", timeout: 10_000 }
    );

    const radio = output.match(
      /Radio status\s*:\s*Hardware\s+(On|Off)\s+Software\s+(On|Off)/i
    );

    if (
      radio &&
      (radio[1].toLowerCase() === "off" ||
        radio[2].toLowerCase() === "off")
    ) {
      return "radio-off";
    }

    if (/^\s*State\s*:\s*connected\s*$/im.test(output)) {
      return "connected";
    }

    if (
      /^\s*State\s*:\s*(connecting|authenticating|associating|discovering|scanning)\s*$/im.test(
        output
      )
    ) {
      return "connecting";
    }

    if (/^\s*State\s*:\s*disconnected\s*$/im.test(output)) {
      return "disconnected";
    }

    return "unavailable";
  } catch {
    return "unavailable";
  }
}

function reportState(state: WifiState): void {
  switch (state) {
    case "connected":
      log("ONLINE", "Wireless connection established.");
      break;

    case "disconnected":
      log("WARN", "Disconnected from wireless network. Awaiting connection.");
      break;

    case "connecting":
      log("SYS", "Wireless connection in progress.");
      break;

    case "radio-off":
      log("WARN", "Wi-Fi radio is switched off. Manual activation required.");
      break;

    case "adapter-disabled":
      log("WARN", "Wireless adapter is disabled in Windows.");
      break;

    case "service-stopped":
      log("ERROR", "WLAN AutoConfig service is not running.");
      break;

    case "adapter-missing":
      log("ERROR", `Wireless adapter "${CONFIG.adapterName}" was not found.`);
      break;

    case "driver-error":
      log("DRIVER", "Wireless device reports a driver or hardware problem.");
      break;

    case "unavailable":
      log("ERROR", "Unable to determine wireless interface state.");
      break;
  }
}

async function watchdog(): Promise<void> {
  if (process.platform !== "win32") {
    throw new Error("Unsupported operating system.");
  }

  checkAdmin();
  banner();

  log("SYS", "Watchdog process initialized.");
  log("SYS", `Monitoring interface: ${CONFIG.adapterName}`);
  log("SYS", `Polling interval: ${CONFIG.checkInterval / 1000}s`);

  let previousState: WifiState | null = null;

  while (true) {
    try {
      const state = getWifiState();

      if (state !== previousState) {
        reportState(state);
        previousState = state;
      } else if (state === "connected") {
        log("ONLINE", "WLAN connection verified | Monitoring...");
      }
    } catch (error: unknown) {
      log(
        "ERROR",
        error instanceof Error ? error.message : String(error)
      );
    }

    await sleep(CONFIG.checkInterval);
  }
}

watchdog().catch((error: unknown) => {
  log(
    "ERROR",
    `Watchdog terminated | ${error instanceof Error ? error.message : String(error)}`
  );

  process.exit(1);
});
