import { detectCycle, buildBreadcrumb } from "../lib/locationsRepo";

describe("Locations Hierarchy & Cycle Prevention", () => {
  const sampleLocations = [
    { id: "loc-home", name: "Home", parentId: null },
    { id: "loc-attic", name: "Attic", parentId: "loc-home" },
    { id: "loc-cabinet", name: "Cabinet", parentId: "loc-attic" },
    { id: "loc-box", name: "Blue Box", parentId: "loc-cabinet" },
    { id: "loc-garage", name: "Garage", parentId: "loc-home" },
  ];

  test("detectCycle returns false for root locations (null parent)", () => {
    expect(detectCycle("loc-new", null, sampleLocations)).toBe(false);
  });

  test("detectCycle prevents a location from being its own parent", () => {
    expect(detectCycle("loc-attic", "loc-attic", sampleLocations)).toBe(true);
  });

  test("detectCycle detects direct cycle (A -> B -> A)", () => {
    // If loc-home's parent is set to loc-attic (which already has parent loc-home)
    expect(detectCycle("loc-home", "loc-attic", sampleLocations)).toBe(true);
  });

  test("detectCycle detects indirect deep cycle (Home -> Attic -> Cabinet -> Blue Box -> Home)", () => {
    // If loc-home's parent is set to loc-box
    expect(detectCycle("loc-home", "loc-box", sampleLocations)).toBe(true);
    // If loc-attic's parent is set to loc-box
    expect(detectCycle("loc-attic", "loc-box", sampleLocations)).toBe(true);
  });

  test("detectCycle allows moving location to an independent valid branch", () => {
    // Moving Blue Box from Cabinet to Garage
    expect(detectCycle("loc-box", "loc-garage", sampleLocations)).toBe(false);
  });

  test("buildBreadcrumb computes full ancestry path correctly", () => {
    const breadcrumb = buildBreadcrumb("loc-box", sampleLocations);
    expect(breadcrumb).toBe("Home > Attic > Cabinet > Blue Box");
  });

  test("buildBreadcrumb handles top-level root locations", () => {
    const breadcrumb = buildBreadcrumb("loc-home", sampleLocations);
    expect(breadcrumb).toBe("Home");
  });

  test("buildBreadcrumb handles non-existent or orphan locations gracefully", () => {
    const breadcrumb = buildBreadcrumb("loc-unknown", sampleLocations);
    expect(breadcrumb).toBe("");
  });
});
