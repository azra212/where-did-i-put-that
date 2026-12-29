import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { create } from "qrcode";
import {
  createLabelHtml, formatLocationLabelCode, formatLocationQrUri, parseLocationLabelCode, parseLocationQrUri,
  printStorageLabel, shareStorageLabelPdf,
} from "../lib/qrService";

const id = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const uri = `whereisit://location/v1/${id}`;
const location = { id, name: "Ukras <zima> & Grüße \"Box\" '1'" };

it("formats the canonical QR and readable code without location metadata", () => {
  expect(formatLocationQrUri(location)).toBe(uri);
  expect(formatLocationQrUri({ id: id.toUpperCase() })).toBe(uri);
  expect(formatLocationLabelCode(location)).toBe("3FA8-5F64-5717");
});

it.each([
  uri, id.toUpperCase(),
  `whereisit://location/v1/${id}?name=Attic%20Box%25&scope=household`,
  `wherezit://location/v1/${id}?name=Novi%20dom%20%26%20Gr%C3%BC%C3%9Fe&scope=personal`,
  `  WHEREISIT://LOCATION/v1/${id.toUpperCase()}  `,
])("accepts legacy or canonical QR labels (%s)", (text) => {
  expect(parseLocationQrUri(text)).toEqual({ isValid: true, locationId: id });
});

it.each([`whereisit://location/v2/${id}`, `wherezit://location/v99/${id}?scope=personal`])(
  "identifies an unsupported version (%s)",
  (text) => expect(parseLocationQrUri(text)).toEqual({ isValid: false, error: "unsupported" }),
);

it.each([
  "", null, 123, "whereisit://", "whereisit://location/v1/deadbeef",
  `https://example.org/location/v1/${id}`, `whereisit://elsewhere/v1/${id}`,
  `whereisit://user@location/v1/${id}`, `whereisit://location:42/v1/${id}`,
  `whereisit://location/v1//${id}`, `${uri}/`, `${uri}/other`,
  `whereisit://location/v1/x/../${id}`, `whereisit://location/v1/%33${id.slice(1)}`,
  `whereisit://location/${id}`, `${uri}#fragment`, `${uri}?name=%ZZ`, `whereisit://location/v1/\n${id}`,
])("rejects unrelated or malformed payloads (%s)", (text) => {
  expect(parseLocationQrUri(text)).toEqual({ isValid: false, error: "unknown" });
});

it.each(["3FA8-5F64-5717", " 3fa8-5f64-5717 ", "3fa85f645717"])("normalizes short codes (%s)", (text) => {
  expect(parseLocationLabelCode(text)).toBe("3FA85F645717");
});

it.each(["3FA8-5F64", "3FA85F64571G", "3FA85-F64-5717", "3FA8 5F64 5717", uri])(
  "rejects malformed short codes (%s)", (text) => expect(parseLocationLabelCode(text)).toBeNull(),
);

describe("offline print and PDF", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("renders vector modules with a four-module border and escapes a Unicode name", () => {
    const edge = create(uri, { errorCorrectionLevel: "M" }).modules.size + 8;
    const html = createLabelHtml(location);
    expect(html).toContain("Ukras &lt;zima&gt; &amp; Grüße &quot;Box&quot; &#39;1&#39;");
    expect(html).toContain("3FA8-5F64-5717");
    expect(html).toContain(`viewBox="0 0 ${edge} ${edge}"`);
    expect(html).toContain('<path fill="#000" d="M4 4h1v1h-1z');
    expect(html).not.toMatch(/<img|<script|<link|\bsrc=|\burl\(/);
    expect(html).not.toContain(location.name);
  });

  it("uses the same self-contained HTML for printing and sharing", async () => {
    await expect(printStorageLabel(location)).resolves.toBe("opened");
    await expect(shareStorageLabelPdf(location, "Location label")).resolves.toBe("opened");
    const html = createLabelHtml(location);
    expect(Print.printAsync).toHaveBeenCalledWith({ html });
    expect(Print.printToFileAsync).toHaveBeenCalledWith({ html });
    expect(Sharing.shareAsync).toHaveBeenCalledWith("file://mock.pdf", {
      dialogTitle: "Location label", mimeType: "application/pdf", UTI: "com.adobe.pdf",
    });
  });

  it("reports unavailable sharing without creating a PDF", async () => {
    jest.mocked(Sharing.isAvailableAsync).mockResolvedValueOnce(false);
    await expect(shareStorageLabelPdf(location, "Location label")).resolves.toBe("unavailable");
    expect(Print.printToFileAsync).not.toHaveBeenCalled();
  });

  it("treats iOS cancellation separately from native errors", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    jest.mocked(Print.printAsync)
      .mockRejectedValueOnce({ code: "ERR_PRINT_INCOMPLETE" })
      .mockRejectedValueOnce(new Error("Printing failed"));
    await expect(printStorageLabel(location)).resolves.toBe("cancelled");
    await expect(printStorageLabel(location)).rejects.toThrow("Printing failed");
  });
});
