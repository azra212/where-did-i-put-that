describe("Items Search & Filtering Logic", () => {
  const sampleItems = [
    {
      id: "1",
      name: "Christmas Tree Ornaments",
      description: "Glass baubles and vintage stars",
      category: "Holiday",
      tags: ["christmas", "fragile", "decorations"],
      location: "Top shelf",
      locationPath: "Home > Attic > Holiday Box 1",
      isFavorite: true,
      scope: "personal",
    },
    {
      id: "2",
      name: "Spare USB-C Cable",
      description: "Braided nylon 2m fast charging cable",
      category: "Cables",
      tags: ["cables", "usb", "tech"],
      location: "Desk drawer",
      locationPath: "Home > Office > Desk",
      isFavorite: false,
      scope: "personal",
    },
    {
      id: "3",
      name: "Car Tire Pressure Gauge",
      description: "Digital readout with flashlight",
      category: "Tools",
      tags: ["car", "tools", "gauge"],
      location: "Glove compartment",
      locationPath: "Home > Garage",
      isFavorite: true,
      scope: "personal",
    },
  ];

  function filterItems(
    items: typeof sampleItems,
    query: string,
    category: string,
    favoritesOnly: boolean,
  ) {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (favoritesOnly && !item.isFavorite) return false;
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;

      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.location.toLowerCase().includes(q) ||
        item.locationPath.toLowerCase().includes(q)
      );
    });
  }

  test("Returns all items when query is empty and category is All", () => {
    const results = filterItems(sampleItems, "", "All", false);
    expect(results.length).toBe(3);
  });

  test("Filters items by name query", () => {
    const results = filterItems(sampleItems, "Ornaments", "All", false);
    expect(results.length).toBe(1);
    expect(results[0].id).toBe("1");
  });

  test("Filters items across deep location breadcrumb path", () => {
    const results = filterItems(sampleItems, "Attic", "All", false);
    expect(results.length).toBe(1);
    expect(results[0].id).toBe("1");
  });

  test("Filters items across tags", () => {
    const results = filterItems(sampleItems, "tech", "All", false);
    expect(results.length).toBe(1);
    expect(results[0].id).toBe("2");
  });

  test("Filters favorites only", () => {
    const results = filterItems(sampleItems, "", "All", true);
    expect(results.length).toBe(2);
    expect(results.map((r) => r.id)).toEqual(["1", "3"]);
  });

  test("Combines category filter and search query", () => {
    const results = filterItems(sampleItems, "cable", "Cables", false);
    expect(results.length).toBe(1);
    expect(results[0].id).toBe("2");

    const noResults = filterItems(sampleItems, "cable", "Tools", false);
    expect(noResults.length).toBe(0);
  });
});

import { generateDuplicateName } from "@/lib/itemsRepo";

describe("Item Duplication Naming Logic", () => {
  test("Appends (Copy) to a standard item name", () => {
    expect(generateDuplicateName("Winter Jacket")).toBe("Winter Jacket (Copy)");
    expect(generateDuplicateName("Passport")).toBe("Passport (Copy)");
  });

  test("Increments (Copy 2) when cloning an item that is already a copy", () => {
    expect(generateDuplicateName("Winter Jacket (Copy)")).toBe("Winter Jacket (Copy 2)");
  });

  test("Increments numeric suffix for successive copies", () => {
    expect(generateDuplicateName("Winter Jacket (Copy 2)")).toBe("Winter Jacket (Copy 3)");
    expect(generateDuplicateName("Winter Jacket (Copy 9)")).toBe("Winter Jacket (Copy 10)");
  });

  test("Handles names with trailing/leading spaces properly", () => {
    expect(generateDuplicateName("  Ski Goggles  ")).toBe("Ski Goggles (Copy)");
  });
});
