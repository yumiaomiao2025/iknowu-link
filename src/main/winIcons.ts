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
    [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItemImageFactory {
        void GetImage([In, MarshalAs(UnmanagedType.Struct)] SIZE size, [In] int flags, out IntPtr phbm);
    }

    [StructLayout(LayoutKind.Sequential)]
    struct SIZE { public int cx; public int cy; }

    [StructLayout(LayoutKind.Sequential)]
    struct BITMAP {
        public int bmType;
        public int bmWidth;
        public int bmHeight;
        public int bmWidthBytes;
        public short bmPlanes;
        public short bmBitsPixel;
        public IntPtr bmBits;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct BITMAPINFOHEADER {
        public uint biSize;
        public int biWidth;
        public int biHeight;
        public ushort biPlanes;
        public ushort biBitCount;
        public uint biCompression;
        public uint biSizeImage;
        public int biXPelsPerMeter;
        public int biYPelsPerMeter;
        public uint biClrUsed;
        public uint biClrImportant;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHCreateItemFromParsingName(
        string pszPath, IntPtr pbc,
        [In, MarshalAs(UnmanagedType.LPStruct)] Guid riid,
        out IShellItemImageFactory ppv);

    [DllImport("gdi32.dll")]
    static extern bool DeleteObject(IntPtr hObject);

    [DllImport("gdi32.dll")]
    static extern int GetObject(IntPtr hgdiobj, int cbBuffer, out BITMAP lpvObject);

    [DllImport("gdi32.dll")]
    static extern IntPtr CreateCompatibleDC(IntPtr hdc);

    [DllImport("gdi32.dll")]
    static extern bool DeleteDC(IntPtr hdc);

    [DllImport("gdi32.dll")]
    static extern int GetDIBits(IntPtr hdc, IntPtr hbm, uint start, uint cLines, byte[] lpvBits, ref BITMAPINFOHEADER lpbmi, uint usage);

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

    private static Bitmap HBitmapToArgbBitmap(IntPtr hbm) {
        BITMAP bm;
        if (GetObject(hbm, Marshal.SizeOf(typeof(BITMAP)), out bm) == 0 || bm.bmWidth <= 0 || bm.bmHeight <= 0) {
            return Image.FromHbitmap(hbm);
        }
        int w = bm.bmWidth;
        int h = Math.Abs(bm.bmHeight);
        var bmi = new BITMAPINFOHEADER {
            biSize = (uint)Marshal.SizeOf(typeof(BITMAPINFOHEADER)),
            biWidth = w,
            biHeight = -h,
            biPlanes = 1,
            biBitCount = 32,
            biCompression = 0
        };
        byte[] pixels = new byte[w * h * 4];
        IntPtr hdc = CreateCompatibleDC(IntPtr.Zero);
        try {
            int res = GetDIBits(hdc, hbm, 0, (uint)h, pixels, ref bmi, 0);
            if (res == 0) return Image.FromHbitmap(hbm);
        } finally {
            DeleteDC(hdc);
        }
        bool hasAlpha = false;
        for (int i = 3; i < pixels.Length; i += 4) {
            if (pixels[i] != 0) { hasAlpha = true; break; }
        }
        if (!hasAlpha) {
            for (int i = 3; i < pixels.Length; i += 4) pixels[i] = 255;
        }
        var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
        var data = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
        try {
            Marshal.Copy(pixels, 0, data.Scan0, pixels.Length);
        } finally {
            bmp.UnlockBits(data);
        }
        return bmp;
    }

    public static string ExtractShellItemDataUrl(string parsingName, int size) {
        try {
            var iid = new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b");
            IShellItemImageFactory factory;
            SHCreateItemFromParsingName(parsingName, IntPtr.Zero, iid, out factory);
            IntPtr hbm;
            factory.GetImage(new SIZE { cx = size, cy = size }, 0x04, out hbm);
            if (hbm == IntPtr.Zero) return null;
            try {
                using (var bmp = HBitmapToArgbBitmap(hbm)) {
                    return BitmapToDataUrl(bmp);
                }
            } finally {
                DeleteObject(hbm);
            }
        } catch {
            return null;
        }
    }

    public static string ExtractDataUrl(string filePath, int index, int size) {
        if (string.IsNullOrEmpty(filePath)) return null;
        if (filePath.StartsWith("shell:", StringComparison.OrdinalIgnoreCase)) {
            return ExtractShellItemDataUrl(filePath, size);
        }
        if (!File.Exists(filePath)) return null;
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
