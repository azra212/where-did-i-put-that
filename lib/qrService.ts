import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { create } from "qrcode";
import { Platform } from "react-native";
import { isLocationUuid, LOCATION_UUID_PATTERN } from "./locationLabelId";

const labelUri = new RegExp(
  `^(?:whereisit|wherezit)://location/(v[0-9]+)/(${LOCATION_UUID_PATTERN})(?:\\?(?:[a-z0-9._~!$&'()*+,;=:@/?-]|%[0-9a-f]{2})*)?$`,
  "i",
);

type LabelLocation = { id: string; name: string };

export function formatLocationQrUri({ id }: { id: string }): string {
  if (!isLocationUuid(id)) throw new Error("Invalid location identifier");
  return `whereisit://location/v1/${id.toLowerCase()}`;
}

export function formatLocationLabelCode({ id }: { id: string }): string {
  const prefix = id.replaceAll("-", "").slice(0, 12).toUpperCase();
  return `${prefix.slice(0, 4)}-${prefix.slice(4, 8)}-${prefix.slice(8)}`;
}

export function parseLocationLabelCode(text: string): string | null {
  const code = text.trim();
  if (!/^(?:[0-9a-f]{12}|[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4})$/i.test(code)) return null;
  return code.replaceAll("-", "").toUpperCase();
}

type ParsedQrLocation =
  | { isValid: true; locationId: string }
  | { isValid: false; error: "unknown" | "unsupported" };

export function parseLocationQrUri(scannedText: unknown): ParsedQrLocation {
  const text = typeof scannedText === "string" ? scannedText.trim() : "";
  if (isLocationUuid(text)) return { isValid: true, locationId: text.toLowerCase() };

  // Match the raw URI to avoid normalizing incorrectly formed paths or authorities.
  // Legacy query parameters are accepted as text and never used.
  const match = labelUri.exec(text);
  if (!match) return { isValid: false, error: "unknown" };
  if (match[1].toLowerCase() !== "v1") return { isValid: false, error: "unsupported" };
  return { isValid: true, locationId: match[2].toLowerCase() };
}

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function createLabelHtml(location: LabelLocation): string {
  const { modules } = create(formatLocationQrUri(location), { errorCorrectionLevel: "M" });
  const quietZone = 4;
  const edge = modules.size + 2 * quietZone;
  let path = "";
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (modules.get(row, col)) path += `M${col + quietZone} ${row + quietZone}h1v1h-1z`;
    }
  }

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <title>Where Is It?</title>
    <style>
      @page { margin: 12mm; }
      body { margin: 0; font-family: system-ui, sans-serif; color: #000; background: #fff; }
      .label { display: flex; align-items: center; width: 90mm; max-width: 100%;
        box-sizing: border-box; border: 1px solid #aaa; padding: 3mm; break-inside: avoid; }
      svg { display: block; flex: 0 0 34mm; width: 34mm; height: 34mm; }
      .details { padding-inline-start: 2mm; min-width: 0; }
      h1 { font-size: 14pt; margin: 0 0 2mm; overflow-wrap: anywhere; }
      .code { font: bold 10pt monospace; white-space: nowrap; }
    </style>
  </head>
  <body>
    <div class="label">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${edge} ${edge}" shape-rendering="crispEdges" aria-hidden="true">
        <rect width="${edge}" height="${edge}" fill="#fff"/>
        <path fill="#000" d="${path}"/>
      </svg>
      <div class="details">
        <h1 dir="auto">${escapeHtml(location.name)}</h1>
        <div class="code">${formatLocationLabelCode(location)}</div>
      </div>
    </div>
  </body>
</html>`;
}

export async function printStorageLabel(location: LabelLocation): Promise<"opened" | "cancelled" | "unavailable"> {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return "unavailable";
  try {
    await Print.printAsync({ html: createLabelHtml(location) });
    return "opened";
  } catch (error) {
    if (Platform.OS === "ios" && (error as { code?: string } | null)?.code === "ERR_PRINT_INCOMPLETE") {
      return "cancelled";
    }
    throw error;
  }
}

export async function shareStorageLabelPdf(
  location: LabelLocation,
  dialogTitle: string,
): Promise<"opened" | "unavailable"> {
  if ((Platform.OS !== "android" && Platform.OS !== "ios") || !(await Sharing.isAvailableAsync())) {
    return "unavailable";
  }
  const { uri } = await Print.printToFileAsync({ html: createLabelHtml(location) });
  await Sharing.shareAsync(uri, { UTI: "com.adobe.pdf", mimeType: "application/pdf", dialogTitle });
  return "opened";
}
