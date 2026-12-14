
/**
 * @Author: yash-pluto
 * @Project: WiFi Watchdog
 * @Description: Automated Wi-Fi monitoring and recovery for Windows.
 *
 * @Run: tsx wifi-watchdog.ts
 * @Requirements: Node.js, tsx, Windows Administrator privileges.
 */

import { execFileSync } from "node:child_process";


const CONFIG = {
  adapterName: "WiFi",
  checkInterval: 10_000,
  reconnectWait: 10_000,
  adapterResetDelay: 2_000,
};


const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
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


let outageStartedAt: number | null = null;
let driverRestarted = false;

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

function isConnected(): boolean {
  const output = execFileSync(
    "netsh.exe",
    ["wlan", "show", "interfaces"],
    { encoding: "utf8", timeout: 10_000 }
  );

  return /^\s*State\s*:\s*connected\s*$/im.test(output);
}



function resetAdapter(): void {
  log("RECOVERY", "Initiating wireless interface reset...");

  const adapter = `'${CONFIG.adapterName.replace(/'/g, "''")}'`;

  powershell(`
    Disable-NetAdapter -Name ${adapter} -Confirm:$false -ErrorAction Stop;
    Start-Sleep -Milliseconds ${CONFIG.adapterResetDelay};
    Enable-NetAdapter -Name ${adapter} -Confirm:$false -ErrorAction Stop;
  `);

  log("RECOVERY", "Wireless interface reinitialized.");
}

function restartDriver(): void {
  log("DRIVER", "Escalating recovery: restarting device driver...");

  const adapter = `'${CONFIG.adapterName.replace(/'/g, "''")}'`;

  const deviceId = powershell(`
    (Get-NetAdapter -Name ${adapter} -ErrorAction Stop).PnPDeviceID
  `);

  if (!deviceId) {
    throw new Error("Unable to retrieve device identifier.");
  }

  execFileSync(
    "pnputil.exe",
    ["/restart-device", deviceId],
    {
      encoding: "utf8",
      timeout: 30_000,
      stdio: "inherit",
    }
  );

  log("DRIVER", "Device driver restart command completed.");
}


async function watchdog(): Promise<void> {
  if (process.platform !== "win32") {
    throw new Error("Unsupported operating system.");
  }

  checkAdmin();
  banner();

  log("SYS", "Watchdog process initialized.");
  log("SYS", "Wireless interface monitoring enabled.");

  while (true) {
    try {
      if (isConnected()) {
        if (outageStartedAt !== null) {
          const downtime = Math.round(
            (Date.now() - outageStartedAt) / 1000
          );

          log("ONLINE", `Connection restored | Downtime: ${downtime}s`);
        } else {
          log("ONLINE", "WLAN connection verified | Monitoring...");
        }

        outageStartedAt = null;
        driverRestarted = false;

      } else {
        const now = Date.now();

        log("WARN", "Wireless connection lost | Recovery required.");

        if (outageStartedAt === null) {
          outageStartedAt = now;
          resetAdapter();

        } else if (
          now - outageStartedAt >= CONFIG.reconnectWait &&
          !driverRestarted
        ) {
          restartDriver();
          driverRestarted = true;

        } else if (driverRestarted) {
          log("WARN", "Driver restarted | Awaiting connection...");
        }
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