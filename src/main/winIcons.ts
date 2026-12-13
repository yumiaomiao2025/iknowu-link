import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface IconExtractRequest {
  id: string;
  candidates: Array<{ path: string; index?: number }>;
}

const PS_SCRIPT = `
param([string]$InputJson)
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Drawing
$code = @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public class DeckWinIcon {
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern uint PrivateExtractIcons(
        string lpszFile, int nIconIndex, int cxIcon, int cyIcon,
        IntPtr[] phicon, uint[] piconid, uint nIcons, uint flags);

    [DllImport("user32.dll")]
    public static extern bool DestroyIcon(IntPtr hIcon);

    private static string BitmapToDataUrl(Bitmap bmp) {
        using (var ms = new MemoryStream()) {
            bmp.Save(ms, ImageFormat.Png);
            return "data:image/png;base64," + Convert.ToBase64String(ms.ToArray());
        }
    }

    public static string ExtractDataUrl(string filePath, int index, int size) {
        if (string.IsNullOrEmpty(filePath) || !File.Exists(filePath)) return null;
        IntPtr[] hIcons = new IntPtr[1];
        uint[] ids = new uint[1];
        uint count = PrivateExtractIcons(filePath, index, size, size, hIcons, ids, 1, 0);
        if (count == 0 || hIcons[0] == IntPtr.Zero) {
            if (index != 0) {
                count = PrivateExtractIcons(filePath, 0, size, size, hIcons, ids, 1, 0);
            }
        }
        if (count > 0 && hIcons[0] != IntPtr.Zero) {
            try {
                using (var ico = Icon.FromHandle(hIcons[0]))
                using (var bmp = new Bitmap(ico.ToBitmap())) {
                    return BitmapToDataUrl(bmp);
                }
            } finally {
                DestroyIcon(hIcons[0]);
            }
        }
        try {
            using (var ico = Icon.ExtractAssociatedIcon(filePath)) {
                if (ico != null) {
                    using (var bmp = new Bitmap(ico.ToBitmap())) {
                        return BitmapToDataUrl(bmp);
                    }
                }
            }
        } catch {}
        return null;
    }
}
"@
Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing

$reqs = Get-Content -LiteralPath $InputJson -Raw -Encoding UTF8 | ConvertFrom-Json
$out = @{}
foreach ($req in $reqs) {
    $found = $null
    foreach ($c in $req.candidates) {
        $p = [Environment]::ExpandEnvironmentVariables([string]$c.path)
        $idx = 0
        if ($null -ne $c.index) { $idx = [int]$c.index }
        $dataUrl = [DeckWinIcon]::ExtractDataUrl($p, $idx, 64)
        if ($dataUrl) {
            $found = $dataUrl
            break
        }
    }
    if ($found) {
        $out[$req.id] = $found
    }
}
$out | ConvertTo-Json -Compress
`;

export function extractWinIconsBatch(
  requests: IconExtractRequest[]
): Promise<Record<string, string>> {
  if (requests.length === 0 || process.platform !== "win32") {
    return Promise.resolve({});
  }

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tmpDir = os.tmpdir();
  const scriptPath = path.join(tmpDir, `iknowu-deck-icons-${stamp}.ps1`);
  const inputPath = path.join(tmpDir, `iknowu-deck-icons-${stamp}.json`);

  fs.writeFileSync(scriptPath, PS_SCRIPT, "utf-8");
  fs.writeFileSync(inputPath, JSON.stringify(requests), "utf-8");

  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        scriptPath,
        "-InputJson",
        inputPath,
      ],
      { maxBuffer: 32 * 1024 * 1024, timeout: 25000, windowsHide: true },
      (_err, stdout) => {
        try {
          fs.unlinkSync(scriptPath);
        } catch {
          // ignore
        }
        try {
          fs.unlinkSync(inputPath);
        } catch {
          // ignore
        }
        try {
          const trimmed = stdout.trim();
          if (!trimmed) {
            resolve({});
            return;
          }
          const parsed = JSON.parse(trimmed) as Record<string, string>;
          resolve(parsed && typeof parsed === "object" ? parsed : {});
        } catch {
          resolve({});
        }
      }
    );
  });
}
