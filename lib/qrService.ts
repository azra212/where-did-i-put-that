// lib/qrService.ts
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { createI18n, defaultLocale, type Locale } from "./i18n";
import { type Location } from "./locationsRepo";

export const QR_SCHEME = "whereisit";
export const LEGACY_QR_SCHEME = "wherezit";
export const QR_VERSION = "v1";

/**
 * Format a location into an app-specific QR code URI.
 * Example: whereisit://location/v1/uuid-1234?name=Attic%20Box%201&scope=personal
 */
export function formatLocationQrUri(location: Location): string {
  const encodedName = encodeURIComponent(location.name);
  return `${QR_SCHEME}://location/${QR_VERSION}/${location.id}?name=${encodedName}&scope=${location.scope}`;
}

export type ParsedQrLocation = {
  isValid: boolean;
  locationId?: string;
  name?: string;
  scope?: "personal" | "household";
  error?: string;
};

/**
 * Safely parse and validate a scanned QR code URI.
 */
export function parseLocationQrUri(scannedText: string): ParsedQrLocation {
  if (!scannedText || typeof scannedText !== "string") {
    return { isValid: false, error: "Empty or invalid QR code" };
  }

  const trimmed = scannedText.trim();

  // Handle direct UUID if someone generated raw ID
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(trimmed)) {
    return {
      isValid: true,
      locationId: trimmed,
      scope: "personal",
    };
  }

  if (!trimmed.startsWith(`${QR_SCHEME}://`) && !trimmed.startsWith(`${LEGACY_QR_SCHEME}://`)) {
    return { isValid: false, error: "Not a valid Where Is It? QR code" };
  }

  try {
    const url = new URL(trimmed);
    // host = location, pathname = /v1/{id}
    const pathParts = url.pathname.replace(/^\//, "").split("/");
    const version = pathParts[0];
    const locationId = pathParts[1] || url.hostname; // handle various URI formats

    if (version !== QR_VERSION && !uuidRegex.test(version)) {
      return { isValid: false, error: `Unsupported QR version: ${version}` };
    }

    const targetId = uuidRegex.test(version) ? version : locationId;
    if (!targetId || !uuidRegex.test(targetId)) {
      return { isValid: false, error: "Missing or malformed location identifier" };
    }

    const name = url.searchParams.get("name") ? decodeURIComponent(url.searchParams.get("name")!) : undefined;
    const scope = (url.searchParams.get("scope") as "personal" | "household") || "personal";

    return {
      isValid: true,
      locationId: targetId,
      name,
      scope,
    };
  } catch (err) {
    // Fallback manual regex parser if URL constructor fails
    const match = trimmed.match(/^(?:whereisit|wherezit):\/\/location\/v1\/([0-9a-f-]+)/i);
    if (match && match[1]) {
      return {
        isValid: true,
        locationId: match[1],
        scope: "personal",
      };
    }
    return { isValid: false, error: "Failed to parse Where Is It? QR code" };
  }
}

type PrintableLabel = {
  locationName: string;
  breadcrumb: string;
  qrPayload: string;
  locale?: Locale;
};

/**
 * Generate an HTML document for printable storage box labels.
 */
export function createLabelHtml(params: PrintableLabel): string {
  const { t, locale } = createI18n(params.locale ?? defaultLocale);
  // Use quickchart / api.qrserver.com or embed standard SVG for crisp vector QR print output
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=4&data=${encodeURIComponent(params.qrPayload)}`;

  return `
    <!DOCTYPE html>
    <html lang="${locale}">
      <head>
        <meta charset="utf-8">
        <title>${t("labelTitle", { name: params.locationName })}</title>
        <style>
          @page {
            size: auto;
            margin: 10mm;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            margin: 0;
            padding: 20px;
            background-color: #ffffff;
            color: #0F172A;
            display: flex;
            justify-content: center;
          }
          .label-card {
            width: 3.5in;
            min-height: 2.2in;
            border: 2px solid #E2E6E4;
            border-radius: 12px;
            padding: 16px;
            box-sizing: border-box;
            background: #ffffff;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
          }
          .header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 1.5px solid #E2E6E4;
            padding-bottom: 8px;
            margin-bottom: 12px;
          }
          .brand-title {
            font-size: 16px;
            font-weight: 800;
            color: #4F8A8B;
            letter-spacing: -0.5px;
          }
          .brand-tagline {
            font-size: 9px;
            color: #64748B;
            font-weight: 500;
          }
          .content {
            display: flex;
            flex-direction: row;
            align-items: center;
            gap: 14px;
          }
          .qr-container {
            flex-shrink: 0;
            width: 100px;
            height: 100px;
            display: flex;
            align-items: center;
            justify-content: center;
          }
          .qr-image {
            width: 100px;
            height: 100px;
            display: block;
          }
          .info {
            flex: 1;
            overflow: hidden;
          }
          .location-name {
            font-size: 18px;
            font-weight: 700;
            color: #0F172A;
            margin: 0 0 6px 0;
            line-height: 1.2;
            word-wrap: break-word;
          }
          .breadcrumb {
            font-size: 11px;
            color: #64748B;
            line-height: 1.3;
            margin: 0 0 8px 0;
            word-wrap: break-word;
          }
          .scan-hint {
            font-size: 9px;
            color: #4F8A8B;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .footer {
            margin-top: 10px;
            text-align: right;
            font-size: 8px;
            color: #94A3B8;
          }
        </style>
      </head>
      <body>
        <div class="label-card">
          <div class="header">
            <span class="brand-title">WHERE IS IT?</span>
            <span class="brand-tagline">${t("tagline")}</span>
          </div>
          <div class="content">
            <div class="qr-container">
              <img class="qr-image" src="${qrImageUrl}" alt="${t("qrLabel")}" />
            </div>
            <div class="info">
              <h2 class="location-name">${params.locationName}</h2>
              ${params.breadcrumb ? `<p class="breadcrumb">${params.breadcrumb}</p>` : ""}
              <span class="scan-hint">${t("scanWithApp")}</span>
            </div>
          </div>
          <div class="footer">
            ${t("labelFooter", { id: params.qrPayload.slice(-8) })}
          </div>
        </div>
      </body>
    </html>
  `;
}

/**
 * Print storage box label directly to a printer.
 */
export async function printStorageLabel(params: PrintableLabel): Promise<void> {
  const html = createLabelHtml(params);
  await Print.printAsync({ html });
}

/**
 * Generate a PDF of the storage box label and open the system Share sheet.
 */
export async function shareStorageLabelPdf(params: PrintableLabel): Promise<void> {
  const html = createLabelHtml(params);
  const { uri } = await Print.printToFileAsync({ html });
  const isAvailable = await Sharing.isAvailableAsync();
  if (isAvailable) {
    await Sharing.shareAsync(uri, {
      UTI: ".pdf",
      mimeType: "application/pdf",
      dialogTitle: createI18n(params.locale ?? defaultLocale).t("shareLabelTitle", { name: params.locationName }),
    });
  }
}
