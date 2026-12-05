import type { SizeGuide } from "../types";

export interface SizeGuidePreset {
  id: string;
  label: string;
  guide: SizeGuide;
}

export const BUILTIN_SIZE_GUIDE_PRESETS: SizeGuidePreset[] = [
  {
    id: "panjabi",
    label: "Panjabi / Kurta",
    guide: {
      enabled: true,
      title: "Panjabi Size Guide (Inches)",
      presetId: "panjabi",
      columns: ["Size", "Chest", "Length", "Shoulder"],
      rows: [
        ["M (38)", "40\"", "40\"", "17.5\""],
        ["L (40)", "42\"", "42\"", "18.5\""],
        ["XL (42)", "44\"", "43\"", "19.5\""],
        ["XXL (44)", "46\"", "44\"", "20.5\""],
      ],
      note: "Regular slim-comfort fit. If unsure between two sizes, pick the larger size.",
    },
  },
  {
    id: "tshirt",
    label: "T-Shirt / Hoodie",
    guide: {
      enabled: true,
      title: "T-Shirt & Hoodie Size Chart (Inches)",
      presetId: "tshirt",
      columns: ["Size", "Chest", "Length", "Sleeve"],
      rows: [
        ["M", "39\"", "27.5\"", "8.0\""],
        ["L", "41\"", "28.5\"", "8.5\""],
        ["XL", "43\"", "29.5\"", "9.0\""],
        ["XXL", "45\"", "30.5\"", "9.5\""],
      ],
      note: "Measurement tolerance ±0.5 inch.",
    },
  },
  {
    id: "shirt",
    label: "Formal / Casual Shirt",
    guide: {
      enabled: true,
      title: "Shirt Measurement Guide (Inches)",
      presetId: "shirt",
      columns: ["Size", "Collar", "Chest", "Length", "Sleeve"],
      rows: [
        ["M (15.5)", "15.5\"", "40\"", "28.5\"", "24.5\""],
        ["L (16)", "16.0\"", "42\"", "29.5\"", "25.0\""],
        ["XL (16.5)", "16.5\"", "44\"", "30.5\"", "25.5\""],
        ["XXL (17)", "17.0\"", "46\"", "31.0\"", "26.0\""],
      ],
      note: "Tailored regular fit.",
    },
  },
  {
    id: "pants",
    label: "Pants / Jeans / Trouser",
    guide: {
      enabled: true,
      title: "Pants & Trouser Size Guide (Inches)",
      presetId: "pants",
      columns: ["Size", "Waist", "Length", "Thigh", "Bottom"],
      rows: [
        ["30", "30\"", "39\"", "22\"", "14\""],
        ["32", "32\"", "40\"", "23\"", "14.5\""],
        ["34", "34\"", "40.5\"", "24\"", "15\""],
        ["36", "36\"", "41\"", "25\"", "15.5\""],
      ],
      note: "Measure flat waist of your favorite pair for best accuracy.",
    },
  },
  {
    id: "shoes",
    label: "Shoes / Footwear",
    guide: {
      enabled: true,
      title: "Footwear Size Conversion (EU / UK / CM)",
      presetId: "shoes",
      columns: ["EU Size", "UK", "US", "Foot Length (cm)"],
      rows: [
        ["40", "6", "7", "25.0 cm"],
        ["41", "7", "8", "25.7 cm"],
        ["42", "8", "9", "26.4 cm"],
        ["43", "9", "10", "27.1 cm"],
        ["44", "10", "11", "27.8 cm"],
      ],
      note: "Stand barefoot against a wall to measure heel-to-toe length.",
    },
  },
  {
    id: "watch",
    label: "Watch / Smartwatch",
    guide: {
      enabled: true,
      title: "Watch Dimensions & Fit Guide",
      presetId: "watch",
      columns: ["Spec", "Measurement"],
      rows: [
        ["Dial Case Diameter", "42 mm"],
        ["Case Thickness", "10.5 mm"],
        ["Strap Width", "22 mm (Quick-Release)"],
        ["Fits Wrist Size", "150 mm – 215 mm"],
        ["Water Resistance", "3 ATM / Splash Proof"],
      ],
      note: "Adjustable strap fits almost all wrist sizes.",
    },
  },
  {
    id: "gadget",
    label: "Gadget / Electronics",
    guide: {
      enabled: true,
      title: "Model / Variant Specifications Guide",
      presetId: "gadget",
      columns: ["Variant", "Key Specs", "Included in Box"],
      rows: [
        ["Standard Edition", "Base memory / standard cable", "Device, USB Cable, Manual"],
        ["Pro Edition", "Upgraded battery + fast charge", "Device, Fast Cable, Carry Pouch"],
      ],
      note: "Select the edition/variant matching your device compatibility.",
    },
  },
  {
    id: "custom",
    label: "Custom / Blank",
    guide: {
      enabled: true,
      title: "Size & Variant Guide",
      presetId: "custom",
      columns: ["Option", "Detail 1", "Detail 2"],
      rows: [
        ["Standard", "—", "—"],
      ],
      note: "",
    },
  },
];

const CUSTOM_PRESET_KEY = "rx_custom_size_presets";

export function loadCustomSizePresets(): SizeGuidePreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESET_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveCustomSizePreset(label: string, guide: SizeGuide): SizeGuidePreset[] {
  const existing = loadCustomSizePresets();
  const id = "custom_" + Date.now();
  const next: SizeGuidePreset[] = [
    ...existing,
    {
      id,
      label: label.trim() || guide.title || "Custom Preset",
      guide: {
        ...guide,
        presetId: id,
        columns: [...guide.columns],
        rows: guide.rows.map((r) => [...r]),
      },
    },
  ];
  try { localStorage.setItem(CUSTOM_PRESET_KEY, JSON.stringify(next)); } catch {}
  return next;
}

export function deleteCustomSizePreset(id: string): SizeGuidePreset[] {
  const next = loadCustomSizePresets().filter((p) => p.id !== id);
  try { localStorage.setItem(CUSTOM_PRESET_KEY, JSON.stringify(next)); } catch {}
  return next;
}
