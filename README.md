# WiFi Watchdog

Lightweight Windows Wi-Fi monitoring and recovery utility.

![WiFi Watchdog](image.png)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white) ![Windows](https://img.shields.io/badge/Windows-0078D4?style=flat&logo=windows&logoColor=white) ![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=node.js&logoColor=white)

## Why

I wanted a simple way to keep my PC's Wi-Fi connection alive without having to manually troubleshoot network issues whenever the connection drops. WiFi Watchdog runs in the background, monitors connectivity, and attempts to restore the connection automatically.

## Tech stack

- **Language:** TypeScript
- **Runtime:** Node.js
- **Execution:** tsx
- **Network monitoring:** Windows `netsh`
- **Adapter management:** PowerShell `NetAdapter`
- **Driver recovery:** Windows `pnputil`

## Features

- **Continuous monitoring** - checks Wi-Fi connectivity every 10 seconds.
- **Automatic recovery** - disables and re-enables the Wi-Fi adapter when disconnected.
- **Driver restart** - restarts the Wi-Fi device if connectivity isn't restored within the configured timeout.
- **Configurable intervals** - customize monitoring frequency, recovery timeout, and adapter reset delay.
- **Terminal logging** - timestamped logs for connection status and recovery attempts.

## Usage

Run PowerShell as Administrator.

**Install tsx:**

```bash
npm install -g tsx
```

**Start the watchdog:**

```bash
tsx wifi-watchdog.ts
```

The script runs continuously until manually terminated.

## Configuration

Update the `CONFIG` object in `wifi-watchdog.ts`:

```typescript
const CONFIG = {
  adapterName: "WiFi",
  checkInterval: 10_000,
  reconnectWait: 10_000,
  adapterResetDelay: 2_000,
};
```

| Option | Description |
|---|---|
| `adapterName` | Windows network adapter name |
| `checkInterval` | Time between connectivity checks |
| `reconnectWait` | Time before restarting the driver |
| `adapterResetDelay` | Delay between disabling and enabling the adapter |

Find your adapter name using:

```powershell
Get-NetAdapter
```

## Project structure

```text
wifi-watchdog/
├── wifi-watchdog.ts
├── image.png
└── README.md
```

## Requirements

- Windows 10/11
- Node.js
- Administrator privileges

## Notes

- The PC must remain powered on and awake.
- The script monitors Wi-Fi connection status, not actual internet availability.
- Driver restart support depends on Windows and the network device.
- Closing the terminal stops the watchdog.

## License

MIT - do whatever you want with it. A shoutout is appreciated if you use the code.

<div align="center">

**Yash Vardhan**

[Portfolio](https://yash-pluto.vercel.app) · [GitHub](https://github.com/yash-pluto) · [LinkedIn](https://linkedin.com/in/vardhan-yash3105)

</div>