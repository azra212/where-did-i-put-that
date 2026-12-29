/** @jest-environment jsdom */
import { act, createElement, useEffect, type ReactNode } from "react";
import { createI18n, type Locale } from "../lib/i18n";
import ScanScreen from "../app/(tabs)/scan";
import { findPersonalLocationByLabelCode, findPersonalLocationByQrId } from "../lib/locationsRepo";

type Root = { render(element: ReactNode): void; unmount(): void };
const { createRoot } = require("react-dom/client") as { createRoot(container: Element): Root };

const id = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const uri = `whereisit://location/v1/${id}`;
const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockRequest = jest.fn();
const mockPermission = jest.fn();
let mockFocused = true;
let mockLocale: Locale = "en";
let mockAppState: (state: string) => void;
let mockEnterCode: (code: string) => void;
type CameraCallbacks = { onBarcodeScanned(event: { data: string }): void; onMountError(): void };
let mockCamera: CameraCallbacks;

jest.mock("react-native", () => ({
  AppState: {
    currentState: "active",
    addEventListener: (_event: string, listener: typeof mockAppState) => {
      mockAppState = listener;
      return { remove: jest.fn() };
    },
  },
  Platform: { OS: "android" },
  Keyboard: { dismiss: jest.fn() },
  Linking: { openSettings: jest.fn() },
  StyleSheet: { create: (styles: unknown) => styles },
  Text: ({ children }: { children: ReactNode }) => createElement("span", {}, children),
  ScrollView: ({ children }: { children: ReactNode }) => createElement("main", {}, children),
  View: ({ children }: { children: ReactNode }) => createElement("div", {}, children),
  Pressable: ({ children, onPress, disabled }: {
    children: ReactNode; onPress: () => void; disabled: boolean;
  }) => createElement("button", { onClick: onPress, disabled }, children),
  TextInput: ({ onChangeText }: { onChangeText: typeof mockEnterCode }) => {
    mockEnterCode = onChangeText;
    return createElement("input", { "aria-label": "Label code" });
  },
}));

jest.mock("@react-navigation/native", () => ({
  useIsFocused: () => mockFocused,
  useFocusEffect: (effect: () => () => void) => {
    useEffect(() => mockFocused ? effect() : undefined, [effect, mockFocused]);
  },
}));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
}));
jest.mock("expo-camera", () => ({
  useCameraPermissions: () => [null, mockRequest, mockPermission],
  CameraView: (props: CameraCallbacks) => {
    mockCamera = props;
    return createElement("div", { "aria-label": "Camera" });
  },
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0 }),
}));
jest.mock("../lib/i18n/provider", () => ({ useI18n: () => createI18n(mockLocale) }));
jest.mock("../hooks/use-color-scheme", () => ({ useColorScheme: () => "light" }));
jest.mock("../lib/locationsRepo", () => ({
  findPersonalLocationByLabelCode: jest.fn(),
  findPersonalLocationByQrId: jest.fn(),
}));

describe("Scan tab entry point", () => {
  let element: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    jest.resetAllMocks();
    mockFocused = true;
    mockLocale = "en";
    mockPermission.mockResolvedValue({ granted: true, canAskAgain: true });
    element = document.createElement("div");
    root = createRoot(element);
    await act(async () => root.render(createElement(ScanScreen)));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
  });

  async function press(label: string) {
    const button = Array.from(element.querySelectorAll("button")).find((candidate) => candidate.textContent === label);
    if (!button || button.disabled) throw new Error(`Expected an enabled ${label} button`);
    await act(async () => button.click());
  }

  it.each([
    ["bs", "Skeniraj ili unesi oznaku", "Pregledaj lokacije"],
    ["de", "Etikett scannen oder eingeben", "Orte durchsuchen"],
  ] as const)("localizes label entry in %s", async (locale, heading, browse) => {
    mockLocale = locale;
    await act(async () => root.render(createElement(ScanScreen)));
    expect(element.textContent).toContain(heading);
    await press(browse);
    expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/locations");
  });

  it("asks only after initiating a scan and opens the location with manual entry after denial", async () => {
    mockPermission.mockResolvedValue({ granted: false, canAskAgain: true });
    mockRequest.mockResolvedValue({ granted: false, canAskAgain: true });
    expect(mockRequest).not.toHaveBeenCalled();

    await press("Scan QR code");
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(element.textContent).toContain("Camera access was denied");

    jest.mocked(findPersonalLocationByLabelCode).mockResolvedValue({ status: "found", id });
    await act(async () => mockEnterCode("3fa8-5f64-5717"));
    await press("Open location");
    expect(findPersonalLocationByLabelCode).toHaveBeenCalledWith("3FA85F645717");
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/location/[id]", params: { id } });
  });

  it("ignores duplicate camera events and pending lookups when leaving the screen", async () => {
    await press("Scan QR code");
    let resolveLookup: (result: { status: "found"; id: string }) => void = () => {};
    jest.mocked(findPersonalLocationByQrId).mockReturnValue(new Promise((resolve) => {
      resolveLookup = resolve;
    }));

    const previousCamera = mockCamera;
    await act(async () => {
      previousCamera.onBarcodeScanned({ data: uri });
      previousCamera.onBarcodeScanned({ data: uri });
    });

    expect(findPersonalLocationByQrId).toHaveBeenCalledTimes(1);
    mockFocused = false;
    await act(async () => root.render(createElement(ScanScreen)));
    await act(async () => resolveLookup({ status: "found", id }));
    expect(mockPush).not.toHaveBeenCalled();

    mockFocused = true;
    await act(async () => root.render(createElement(ScanScreen)));
    await press("Scan QR code");
    jest.mocked(findPersonalLocationByQrId).mockResolvedValue({ status: "found", id });
    await act(async () => mockCamera.onBarcodeScanned({ data: uri }));
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it("stops the camera in the background and offers browse after a camera failure", async () => {
    await press("Scan QR code");
    const previousCamera = mockCamera;
    await act(async () => mockAppState("background"));
    expect(element.querySelector("[aria-label=Camera]")).toBeNull();
    await act(async () => mockAppState("active"));
    await act(async () => previousCamera.onBarcodeScanned({ data: uri }));
    expect(findPersonalLocationByQrId).not.toHaveBeenCalled();

    await press("Scan QR code");
    await act(async () => mockCamera.onMountError());
    expect(element.textContent).toContain("The camera is unavailable");
    await press("Browse locations");
    expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/locations");
  });
});
