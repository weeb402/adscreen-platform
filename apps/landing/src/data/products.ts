export type ProductCategory = "standees" | "kiosks" | "video-walls";

export interface ProductSpec {
  label: string;
  values: Record<string, string>;
}

export interface ProductAngle {
  label: string;
  image: string;
}

export interface ProductFeature {
  id: string;
  label: string;
  description?: string;
  icon: string;
}

export interface ProductItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  badge?: string;
  category: ProductCategory;
  sizeRange: string;
  heroImage: string;
  secondaryImage?: string;
  gallery?: ProductAngle[];
  description: string;
  models: string[];
  applications: string[];
  features: ProductFeature[];
  specs: ProductSpec[];
}

export interface SoftwareFeature {
  title: string;
  description: string;
  iconName: string;
}

export interface SoftwareOffering {
  id: string;
  name: string;
  tagline: string;
  description: string;
  badge: string;
  features: SoftwareFeature[];
  screenshots: {
    title: string;
    caption: string;
    image: string;
  }[];
}

export const COMMON_FEATURES: Record<string, ProductFeature> = {
  ai_tryon: {
    id: "ai_tryon",
    label: "AI Virtual Try-On",
    description: "Real-time garment fitting and silhouette mapping on screen",
    icon: "Layers",
  },
  ai_camera: {
    id: "ai_camera",
    label: "4K AI Optical Sensor",
    description: "Wide-angle optical sensor for accurate posture and body tracking",
    icon: "Camera",
  },
  tailoring_sizing: {
    id: "tailoring_sizing",
    label: "Automated Fit Guide",
    description: "Quick sizing guidance with no changing room queues",
    icon: "UserCheck",
  },
  contactless: {
    id: "contactless",
    label: "Contactless Trials",
    description: "Keep delicate display garments free from makeup and handling wear",
    icon: "Zap",
  },
  sales_conversion: {
    id: "sales_conversion",
    label: "Higher Outfit Volume",
    description: "Shoppers preview 5x more outfits in less floor time",
    icon: "TrendingUp",
  },
  cms: {
    id: "cms",
    label: "Content Mgmt Sys.",
    description: "Cloud CMS option for remote catalog and playlist updates",
    icon: "LayoutDashboard",
  },
  superluma_600: {
    id: "superluma_600",
    label: "SUPERLUMA 600 Nits",
    description: "High-brightness commercial anti-glare panel",
    icon: "SunMedium",
  },
  superluma_500: {
    id: "superluma_500",
    label: "SUPERLUMA 500 Nits",
    description: "Even backlight diffusion for bright indoor retail",
    icon: "Sun",
  },
  superluma_300: {
    id: "superluma_300",
    label: "SUPERLUMA 300 Nits",
    description: "Calibrated brightness for counter viewing distance",
    icon: "SunDim",
  },
  operation_24x7: {
    id: "operation_24x7",
    label: "24x7 Operation",
    description: "Rated for continuous commercial showroom hours",
    icon: "Clock",
  },
  slim_28mm: {
    id: "slim_28mm",
    label: "28 mm Profile",
    description: "Slim metal housing that sits close to walls and aisles",
    icon: "MoveHorizontal",
  },
  sim_4g: {
    id: "sim_4g",
    label: "4G/5G SIM Slot (Optional)",
    description: "Cellular data option where broadband cabling is not available",
    icon: "Smartphone",
  },
  wifi_lan: {
    id: "wifi_lan",
    label: "WiFi + LAN",
    description: "Gigabit Ethernet port and dual-band Wi-Fi",
    icon: "Wifi",
  },
  toughened_glass: {
    id: "toughened_glass",
    label: "Toughened Glass",
    description: "Impact and scratch-resistant front protective glass",
    icon: "ShieldCheck",
  },
  capacitive_touch: {
    id: "capacitive_touch",
    label: "Capacitive Touch",
    description: "Optional 10-point multi-touch response",
    icon: "HandMetal",
  },
  thermal_printer: {
    id: "thermal_printer",
    label: "Thermal Receipt Printer",
    description: "Built-in 80mm auto-cut thermal ticket printer",
    icon: "Printer",
  },
  double_sided: {
    id: "double_sided",
    label: "Dual Face Displays",
    description: "Back-to-back screens for footfall coming from both directions",
    icon: "Copy",
  },
};

export const CATALOGUE_CATEGORIES: {
  id: ProductCategory;
  label: string;
  anchorId: string;
  description: string;
  image: string;
}[] = [
  {
    id: "standees",
    label: "Standees",
    anchorId: "group-standees",
    description: "AI try-on mirrors, floor totems, easel frames, and dual-sided columns",
    image: "/catalogue/dsh-floor-standee.webp",
  },
  {
    id: "kiosks",
    label: "Kiosks",
    anchorId: "group-kiosks",
    description: "Self-ordering stations, billing counter screens, and split-zone stands",
    image: "/catalogue/dsh-self-kiosk.webp",
  },
  {
    id: "video-walls",
    label: "Video Walls",
    anchorId: "group-video-walls",
    description: "Narrow-bezel 2x2 or 3x3 arrays and heavy-duty metal wall enclosures",
    image: "/catalogue/dsh-video-wall.webp",
  },
];

export const CATALOGUE_PRODUCTS: ProductItem[] = [
  {
    id: "dsh-virtual-try-on",
    slug: "dsh-virtual-try-on",
    title: "Digital Signage Hub AI Virtual Try-On Standee",
    subtitle: "Style Before You Wear It. Smart mirror kiosk for contactless fashion trials.",
    badge: "Flagship Model",
    category: "standees",
    sizeRange: "43 to 65 in",
    heroImage: "/catalogue/dsh-vto-perspective.webp",
    secondaryImage: "/catalogue/dsh-vto-perspective.webp",
    gallery: [
      { label: "Showroom 3/4 View", image: "/catalogue/dsh-vto-perspective.webp" },
    ],
    description:
      "Built for bridal studios, menswear outlets, and multi-brand showrooms. Customers stand in front of the display to preview outfits and silhouettes in seconds without waiting for trial rooms or handling delicate stock.",
    models: ["DSH-VTO-43", "DSH-VTO-55", "DSH-VTO-65"],
    applications: [
      "Fashion Boutiques",
      "Luxury Showrooms",
      "Bridal & Wedding Studios",
      "Apparel Chains",
      "Malls",
      "Tailoring Lounges",
    ],
    features: [
      COMMON_FEATURES.ai_tryon,
      COMMON_FEATURES.ai_camera,
      COMMON_FEATURES.tailoring_sizing,
      COMMON_FEATURES.contactless,
      COMMON_FEATURES.sales_conversion,
      COMMON_FEATURES.superluma_600,
      COMMON_FEATURES.operation_24x7,
      COMMON_FEATURES.cms,
    ],
    specs: [
      {
        label: "Display Diagonal",
        values: {
          "DSH-VTO-43": '43" Commercial Ultra-HD',
          "DSH-VTO-55": '55" Commercial Ultra-HD',
          "DSH-VTO-65": '65" Commercial Ultra-HD',
        },
      },
      {
        label: "Resolution",
        values: {
          "DSH-VTO-43": "1080 x 1920 / 4K UHD",
          "DSH-VTO-55": "2160 x 3840 4K UHD",
          "DSH-VTO-65": "2160 x 3840 4K UHD",
        },
      },
      {
        label: "AI Sensory Camera",
        values: {
          "DSH-VTO-43": "4K Wide-Angle Body Tracking Sensor",
          "DSH-VTO-55": "4K Dual-Sensor Optical Scanner + Depth",
          "DSH-VTO-65": "4K Dual-Sensor Optical Scanner + Depth",
        },
      },
      {
        label: "Brightness",
        values: {
          "DSH-VTO-43": "600 cd/m² (Anti-Glare)",
          "DSH-VTO-55": "700~1000 cd/m² (Anti-Glare)",
          "DSH-VTO-65": "900~1200 cd/m² (Anti-Glare)",
        },
      },
      {
        label: "Viewing Angle",
        values: {
          "DSH-VTO-43": "178° (H) / 178° (V)",
          "DSH-VTO-55": "178° (H) / 178° (V)",
          "DSH-VTO-65": "178° (H) / 178° (V)",
        },
      },
      {
        label: "OS & Compute",
        values: {
          "DSH-VTO-43": "Digital Signage Hub OS / Android 11 Kiosk",
          "DSH-VTO-55": "Digital Signage Hub OS / Dual-OS Win11 & Android 11",
          "DSH-VTO-65": "Digital Signage Hub OS / Dual-OS Win11 & Android 11",
        },
      },
      {
        label: "Processor & NPU",
        values: {
          "DSH-VTO-43": "Octa-Core ARM + 6 TOPS AI NPU",
          "DSH-VTO-55": "Intel Core i5 / Octa-Core NPU 12 TOPS",
          "DSH-VTO-65": "Intel Core i7 / Octa-Core NPU 12 TOPS",
        },
      },
      {
        label: "Memory (RAM)",
        values: {
          "DSH-VTO-43": "4 GB LPDDR4",
          "DSH-VTO-55": "8 GB DDR4",
          "DSH-VTO-65": "16 GB DDR4",
        },
      },
      {
        label: "Storage",
        values: {
          "DSH-VTO-43": "64 GB eMMC 5.1",
          "DSH-VTO-55": "128 GB NVMe M.2 SSD",
          "DSH-VTO-65": "256 GB NVMe M.2 SSD",
        },
      },
      {
        label: "Operating Hours",
        values: {
          "DSH-VTO-43": "24 x 7 Continuous Duty",
          "DSH-VTO-55": "24 x 7 Continuous Duty",
          "DSH-VTO-65": "24 x 7 Continuous Duty",
        },
      },
      {
        label: "Networking & I/O",
        values: {
          "DSH-VTO-43": "Gigabit LAN, Wi-Fi 6, USB-3.0 x2, HDMI-Out",
          "DSH-VTO-55": "Gigabit LAN, Dual-Band Wi-Fi 6, 4G/5G SIM, USB-3.0 x4",
          "DSH-VTO-65": "Gigabit LAN, Dual-Band Wi-Fi 6, 4G/5G SIM, USB-3.0 x4",
        },
      },
      {
        label: "Power & Certification",
        values: {
          "DSH-VTO-43": "100-240VAC / 50Hz | BIS Certified",
          "DSH-VTO-55": "100-240VAC / 50Hz | BIS Certified",
          "DSH-VTO-65": "100-240VAC / 50Hz | BIS Certified",
        },
      },
    ],
  },
  {
    id: "dsh-floor-standee",
    slug: "dsh-floor-standee",
    title: "Digital Signage Hub Floor Standee",
    subtitle: "Free-standing vertical totem for malls, hospitality lobbies, and showrooms.",
    badge: "Best Seller",
    category: "standees",
    sizeRange: "43 to 65 in",
    heroImage: "/catalogue/dsh-floor-standee.webp",
    secondaryImage: "/catalogue/dsh-floor-standee.webp",
    gallery: [
      { label: "Boutique Showcase", image: "/catalogue/dsh-floor-standee.webp" },
    ],
    description:
      "A floor-standing totem built for busy public concourses and hotel foyers. Uses a 28mm metal frame, toughened front glass, and cooling rated for round-the-clock store operation.",
    models: ["DSH-FS-43", "DSH-FS-55", "DSH-FS-65"],
    applications: ["Shopping Malls", "Hotels & Hospitality", "Airports", "Corporate HQs", "Showrooms"],
    features: [
      COMMON_FEATURES.cms,
      COMMON_FEATURES.superluma_600,
      COMMON_FEATURES.operation_24x7,
      COMMON_FEATURES.capacitive_touch,
      COMMON_FEATURES.sim_4g,
      COMMON_FEATURES.wifi_lan,
      COMMON_FEATURES.toughened_glass,
      COMMON_FEATURES.slim_28mm,
    ],
    specs: [
      {
        label: "Screen Size",
        values: { "DSH-FS-43": '43"', "DSH-FS-55": '55"', "DSH-FS-65": '65"' },
      },
      {
        label: "Resolution",
        values: { "DSH-FS-43": "1080 x 1920 FHD", "DSH-FS-55": "2160 x 3840 4K UHD", "DSH-FS-65": "2160 x 3840 4K UHD" },
      },
      {
        label: "Brightness",
        values: {
          "DSH-FS-43": "600 cd/m² (900~1200 opt)",
          "DSH-FS-55": "600~1000 cd/m²",
          "DSH-FS-65": "700~1200 cd/m²",
        },
      },
      {
        label: "Viewing Angle",
        values: { "DSH-FS-43": "178° / 178°", "DSH-FS-55": "178° / 178°", "DSH-FS-65": "178° / 178°" },
      },
      {
        label: "Operating System",
        values: { "DSH-FS-43": "Android 10", "DSH-FS-55": "Android 11", "DSH-FS-65": "Android 11" },
      },
      {
        label: "RAM / Storage",
        values: { "DSH-FS-43": "2 GB / 32 GB", "DSH-FS-55": "4 GB / 32 GB", "DSH-FS-65": "4 GB / 64 GB" },
      },
      {
        label: "Operating Hours",
        values: { "DSH-FS-43": "24 x 7 Continuous", "DSH-FS-55": "24 x 7 Continuous", "DSH-FS-65": "24 x 7 Continuous" },
      },
      {
        label: "Networking",
        values: { "DSH-FS-43": "LAN, Wi-Fi, 4G Opt", "DSH-FS-55": "LAN, Dual Wi-Fi, 4G Opt", "DSH-FS-65": "LAN, Dual Wi-Fi, 4G Opt" },
      },
    ],
  },
  {
    id: "dsh-easel-standee",
    slug: "dsh-easel-standee",
    title: "Digital Signage Hub Easel Standee",
    subtitle: "Portable A-frame digital standee with lockable caster wheels.",
    badge: "Mobile Frame",
    category: "standees",
    sizeRange: "32 to 55 in",
    heroImage: "/catalogue/dsh-easel-standee.webp",
    secondaryImage: "/catalogue/dsh-easel-standee.webp",
    gallery: [
      { label: "Foyer Standee View", image: "/catalogue/dsh-easel-standee.webp" },
    ],
    description:
      "Built for banquet entrances, fine dining halls, and jewelry stores where displays move with the floor layout. Combines a slim A-frame body with hidden lockable wheels for easy repositioning.",
    models: ["DSH-ES-32", "DSH-ES-43", "DSH-ES-55"],
    applications: ["Fashion Boutiques", "Banquet Entrances", "Jewelry Showrooms", "Fine Dining", "Art Galleries"],
    features: [
      COMMON_FEATURES.cms,
      COMMON_FEATURES.superluma_600,
      COMMON_FEATURES.operation_24x7,
      COMMON_FEATURES.slim_28mm,
      COMMON_FEATURES.sim_4g,
      COMMON_FEATURES.wifi_lan,
      COMMON_FEATURES.toughened_glass,
      COMMON_FEATURES.capacitive_touch,
    ],
    specs: [
      {
        label: "Screen Size",
        values: { "DSH-ES-32": '32"', "DSH-ES-43": '43"', "DSH-ES-55": '55"' },
      },
      {
        label: "Resolution",
        values: { "DSH-ES-32": "1080 x 1920 FHD", "DSH-ES-43": "1080 x 1920 FHD", "DSH-ES-55": "2160 x 3840 4K UHD" },
      },
      {
        label: "Mobility",
        values: { "DSH-ES-32": "Lockable Caster Wheels", "DSH-ES-43": "Lockable Caster Wheels", "DSH-ES-55": "Lockable Caster Wheels" },
      },
      {
        label: "Brightness",
        values: { "DSH-ES-32": "600 cd/m²", "DSH-ES-43": "600~900 cd/m²", "DSH-ES-55": "700~1200 cd/m²" },
      },
      {
        label: "RAM / ROM",
        values: { "DSH-ES-32": "2 GB / 32 GB", "DSH-ES-43": "2 GB / 32 GB", "DSH-ES-55": "4 GB / 32 GB" },
      },
      {
        label: "Network & I/O",
        values: { "DSH-ES-32": "LAN, Wi-Fi, USB-2", "DSH-ES-43": "LAN, Wi-Fi, USB-2", "DSH-ES-55": "LAN, Wi-Fi, USB-2, HDMI-Out" },
      },
    ],
  },
  {
    id: "dsh-slim-dmb",
    slug: "dsh-slim-dmb",
    title: "Digital Signage Hub Slim Digital Menu Board",
    subtitle: "28mm thin commercial menu display for QSR counters and retail walls.",
    badge: "28mm Slim",
    category: "standees",
    sizeRange: "32 to 55 in",
    heroImage: "/catalogue/dsh-slim-dmb.webp",
    secondaryImage: "/catalogue/dsh-slim-dmb.webp",
    gallery: [
      { label: "28mm Profile View", image: "/catalogue/dsh-slim-dmb.webp" },
    ],
    description:
      "Made for fast-food counters, metro stations, and cinema lobbies. Runs synchronized multi-panel menus across portrait or landscape mounts at high indoor brightness.",
    models: ["DSH-DMB-32", "DSH-DMB-43", "DSH-DMB-55"],
    applications: ["Fast Food Counters", "Metro Stations", "Retail Showrooms", "Cinema Halls", "Transit Terminals"],
    features: [
      COMMON_FEATURES.cms,
      COMMON_FEATURES.superluma_600,
      COMMON_FEATURES.operation_24x7,
      COMMON_FEATURES.slim_28mm,
      COMMON_FEATURES.wifi_lan,
      COMMON_FEATURES.toughened_glass,
      COMMON_FEATURES.sim_4g,
      COMMON_FEATURES.capacitive_touch,
    ],
    specs: [
      {
        label: "Screen Size",
        values: { "DSH-DMB-32": '32"', "DSH-DMB-43": '43"', "DSH-DMB-55": '55"' },
      },
      {
        label: "Thickness",
        values: { "DSH-DMB-32": "28 mm Ultra-Slim", "DSH-DMB-43": "28 mm Ultra-Slim", "DSH-DMB-55": "28 mm Ultra-Slim" },
      },
      {
        label: "Orientation",
        values: { "DSH-DMB-32": "Landscape / Portrait", "DSH-DMB-43": "Landscape / Portrait", "DSH-DMB-55": "Landscape / Portrait" },
      },
      {
        label: "Operating Hours",
        values: { "DSH-DMB-32": "24 x 7 Continuous", "DSH-DMB-43": "24 x 7 Continuous", "DSH-DMB-55": "24 x 7 Continuous" },
      },
    ],
  },
  {
    id: "dsh-victoria-pole",
    slug: "dsh-victoria-pole",
    title: "Digital Signage Hub Double-Sided Victoria Pole",
    subtitle: "Weather-sealed dual-face column display for boulevards and transit avenues.",
    badge: "Dual Face",
    category: "standees",
    sizeRange: "43 to 55 in",
    heroImage: "/catalogue/dsh-victoria-pole.webp",
    secondaryImage: "/catalogue/dsh-victoria-pole.webp",
    gallery: [
      { label: "Concourse Dual View", image: "/catalogue/dsh-victoria-pole.webp" },
    ],
    description:
      "Displays synchronized or separate ads on front and back panels to cover two-way pedestrian traffic. Sealed steel housing and high-luminance panels hold up under bright concourse and forecourt lighting.",
    models: ["DSH-VP-43", "DSH-VP-55"],
    applications: ["Pedestrian Boulevards", "Transit Stations", "Fuel Stations", "Exhibition Grounds", "Resorts"],
    features: [
      COMMON_FEATURES.double_sided,
      COMMON_FEATURES.superluma_600,
      COMMON_FEATURES.operation_24x7,
      COMMON_FEATURES.wifi_lan,
      COMMON_FEATURES.sim_4g,
      COMMON_FEATURES.toughened_glass,
      COMMON_FEATURES.cms,
    ],
    specs: [
      {
        label: "Display Configuration",
        values: { "DSH-VP-43": 'Dual-Sided Back-to-Back 43"', "DSH-VP-55": 'Dual-Sided Back-to-Back 55"' },
      },
      {
        label: "Brightness",
        values: { "DSH-VP-43": "600 cd/m² Dual Panels", "DSH-VP-55": "900~1200 cd/m² Sunlight Readable" },
      },
      {
        label: "Weather Resistance",
        values: { "DSH-VP-43": "IP55 Weather Sealed Chassis", "DSH-VP-55": "IP65 Weather Sealed Chassis" },
      },
    ],
  },
  {
    id: "dsh-table-top",
    slug: "dsh-table-top",
    title: "Digital Signage Hub Table Top Signage",
    subtitle: 'Compact 10", 16", and 20" counter-mounted touch displays.',
    badge: "Counter POS",
    category: "kiosks",
    sizeRange: "10 to 21.5 in",
    heroImage: "/catalogue/dsh-table-top.webp",
    secondaryImage: "/catalogue/dsh-table-top-front.webp",
    gallery: [
      { label: "3/4 Countertop View", image: "/catalogue/dsh-table-top.webp" },
      { label: "Upright Counter View", image: "/catalogue/dsh-table-top-front.webp" },
    ],
    description:
      "Designed for billing desks, bank teller counters, cafe self-ordering, and hotel reception points. Fits neatly on narrow counters while running 24x7 Android signage or touch menus.",
    models: ["DSH-TT-10", "DSH-TT-16", "DSH-TT-20"],
    applications: ["Retail Billing Counters", "Bank Teller Desks", "Self-Ordering Stations", "Hotel Reception"],
    features: [
      COMMON_FEATURES.capacitive_touch,
      COMMON_FEATURES.superluma_300,
      COMMON_FEATURES.operation_24x7,
      COMMON_FEATURES.wifi_lan,
      COMMON_FEATURES.toughened_glass,
      COMMON_FEATURES.cms,
    ],
    specs: [
      {
        label: "Display Size",
        values: { "DSH-TT-10": '10.1" (1280x800)', "DSH-TT-16": '15.6" (1920x1080)', "DSH-TT-20": '21.5" (1920x1080)' },
      },
      {
        label: "Touch Technology",
        values: { "DSH-TT-10": "10-Point Capacitive", "DSH-TT-16": "10-Point Capacitive", "DSH-TT-20": "10-Point Capacitive" },
      },
    ],
  },
  {
    id: "dsh-self-kiosk",
    slug: "dsh-self-kiosk",
    title: "Digital Signage Hub Self-Ordering & Check-in Kiosk",
    subtitle: "Interactive kiosk with built-in 80mm thermal printer, scanner, and PCAP touch.",
    badge: "Thermal Printer",
    category: "kiosks",
    sizeRange: "24 to 43 in",
    heroImage: "/catalogue/dsh-self-kiosk.webp",
    secondaryImage: "/catalogue/dsh-self-kiosk-front.webp",
    gallery: [
      { label: "3/4 Kiosk View", image: "/catalogue/dsh-self-kiosk.webp" },
      { label: "Front Elevation", image: "/catalogue/dsh-self-kiosk-front.webp" },
    ],
    description:
      "Self-service station with an integrated 80mm auto-cut thermal receipt printer, capacitive touch panel, and barcode/QR scanner support for quick ordering and visitor check-in.",
    models: ["DSH-SK-24", "DSH-SK-32", "DSH-SK-43"],
    applications: ["QSR Self-Ordering", "Movie Ticket Printing", "Clinic Patient Check-in", "Boarding Pass Desks"],
    features: [
      COMMON_FEATURES.thermal_printer,
      COMMON_FEATURES.capacitive_touch,
      COMMON_FEATURES.superluma_600,
      COMMON_FEATURES.operation_24x7,
      COMMON_FEATURES.wifi_lan,
      COMMON_FEATURES.toughened_glass,
      COMMON_FEATURES.cms,
    ],
    specs: [
      {
        label: "Screen Diagonal",
        values: { "DSH-SK-24": '24"', "DSH-SK-32": '32"', "DSH-SK-43": '43"' },
      },
      {
        label: "Integrated Printer",
        values: { "DSH-SK-24": "80mm Auto-Cut Thermal", "DSH-SK-32": "80mm Auto-Cut Thermal", "DSH-SK-43": "80mm Auto-Cut Thermal" },
      },
    ],
  },
  {
    id: "dsh-collage-signage",
    slug: "dsh-collage-signage",
    title: "Digital Signage Hub Collage Multi-Zone Signage",
    subtitle: "Multi-zone picture, video, and scrolling ticker layout display.",
    badge: "Multi-Zone",
    category: "kiosks",
    sizeRange: "32 to 43 in",
    heroImage: "/catalogue/dsh-collage-signage.webp",
    secondaryImage: "/catalogue/dsh-collage-signage-front.webp",
    gallery: [
      { label: "Multi-Zone Totem View", image: "/catalogue/dsh-collage-signage.webp" },
      { label: "Front Zone View", image: "/catalogue/dsh-collage-signage-front.webp" },
    ],
    description:
      "Splits the screen into independent media zones so one unit plays HD video, rotates campaign photos, and scrolls announcements along the bottom ticker simultaneously.",
    models: ["DSH-CS-32", "DSH-CS-43"],
    applications: ["Retail Fashion Stores", "Jewellery Outlets", "Hospital Waiting Lounges", "Corporate Receptions"],
    features: [
      COMMON_FEATURES.cms,
      COMMON_FEATURES.superluma_500,
      COMMON_FEATURES.operation_24x7,
      COMMON_FEATURES.wifi_lan,
      COMMON_FEATURES.toughened_glass,
    ],
    specs: [
      {
        label: "Screen Size",
        values: { "DSH-CS-32": '32" FHD (1080x1920)', "DSH-CS-43": '43" FHD (1080x1920)' },
      },
      {
        label: "Multi-Zone Support",
        values: { "DSH-CS-32": "Up to 4 Zones Simultaneous", "DSH-CS-43": "Up to 6 Zones Simultaneous" },
      },
    ],
  },
  {
    id: "dsh-video-wall",
    slug: "dsh-video-wall",
    title: "Digital Signage Hub Commercial Video Wall",
    subtitle: "Modular 2x2 and 3x3 narrow-bezel displays for large showrooms and auditoriums.",
    badge: "Narrow Bezel",
    category: "video-walls",
    sizeRange: "49 to 55 in",
    heroImage: "/catalogue/dsh-video-wall.webp",
    secondaryImage: "/catalogue/dsh-video-wall.webp",
    gallery: [
      { label: "3x3 Atrium Array", image: "/catalogue/dsh-video-wall.webp" },
    ],
    description:
      "Built for conference halls, control rooms, and flagship retail backdrops. Uses 0.88mm to 1.7mm narrow-bezel commercial IPS panels with hardware daisy chaining and anti-glare glass.",
    models: ["DSH-VW-49", "DSH-VW-55"],
    applications: ["Shopping Malls", "Command Centers", "Auditoriums", "Luxury Showrooms", "Airport Terminals"],
    features: [
      COMMON_FEATURES.cms,
      COMMON_FEATURES.superluma_500,
      COMMON_FEATURES.operation_24x7,
      COMMON_FEATURES.wifi_lan,
      COMMON_FEATURES.toughened_glass,
      COMMON_FEATURES.sim_4g,
    ],
    specs: [
      {
        label: "Panel Diagonal",
        values: { "DSH-VW-49": '49" Commercial IPS', "DSH-VW-55": '55" Commercial IPS' },
      },
      {
        label: "Bezel Width",
        values: { "DSH-VW-49": "1.7 mm Ultra-Narrow", "DSH-VW-55": "0.88 mm Extreme-Narrow" },
      },
      {
        label: "Supported Arrays",
        values: { "DSH-VW-49": "2x2, 3x3, 4x4 & Custom", "DSH-VW-55": "2x2, 3x3, 4x4 & Custom" },
      },
      {
        label: "Brightness",
        values: { "DSH-VW-49": "500 cd/m²", "DSH-VW-55": "700~1200 cd/m² Direct LED" },
      },
    ],
  },
  {
    id: "dsh-wall-mount",
    slug: "dsh-wall-mount",
    title: "Digital Signage Hub Wall Mount Signage",
    subtitle: 'Metal-enclosure commercial displays from 43" up to 85" 4K.',
    badge: "Metal Enclosure",
    category: "video-walls",
    sizeRange: "43 to 85 in",
    heroImage: "/catalogue/dsh-wall-mount.webp",
    secondaryImage: "/catalogue/dsh-wall-mount-front.webp",
    gallery: [
      { label: "Landscape Wall Mount", image: "/catalogue/dsh-wall-mount.webp" },
      { label: "Portrait Wall Enclosure", image: "/catalogue/dsh-wall-mount-front.webp" },
    ],
    description:
      "Heavy-gauge steel wall-mount displays for hotel corridors, retail perimeter walls, corporate receptions, and hospital wayfinding zones.",
    models: ["DSH-WM-43", "DSH-WM-55", "DSH-WM-65", "DSH-WM-85"],
    applications: ["Retail Perimeter Walls", "Corporate Lobbies", "Hospital Wayfinding", "Hotel Corridors"],
    features: [
      COMMON_FEATURES.cms,
      COMMON_FEATURES.superluma_500,
      COMMON_FEATURES.operation_24x7,
      COMMON_FEATURES.wifi_lan,
      COMMON_FEATURES.toughened_glass,
      COMMON_FEATURES.sim_4g,
    ],
    specs: [
      {
        label: "Screen Size",
        values: { "DSH-WM-43": '43"', "DSH-WM-55": '55"', "DSH-WM-65": '65"', "DSH-WM-85": '85"' },
      },
      {
        label: "Resolution",
        values: { "DSH-WM-43": "1080 x 1920 FHD", "DSH-WM-55": "2160 x 3840 4K UHD", "DSH-WM-65": "2160 x 3840 4K UHD", "DSH-WM-85": "2160 x 3840 4K UHD" },
      },
      {
        label: "Enclosure",
        values: { "DSH-WM-43": "Vandal-Resistant Steel", "DSH-WM-55": "Vandal-Resistant Steel", "DSH-WM-65": "Vandal-Resistant Steel", "DSH-WM-85": "Vandal-Resistant Steel" },
      },
    ],
  },
];

export const SOFTWARE_OFFERINGS: SoftwareOffering[] = [
  {
    id: "pendrive-software",
    name: "Pendrive Based Software (Offline CMS)",
    tagline: "Offline signage player with multi-row screen splits and local Wi-Fi phone control.",
    badge: "Offline Mode",
    description:
      "Built for showrooms and restaurants that do not need cloud updates across multiple cities. Load playlists using a USB drive or from a phone on the same local Wi-Fi.",
    features: [
      {
        title: "Offline Standalone Playback",
        description: "No internet required. Media copies to onboard flash memory and loops automatically.",
        iconName: "ShieldCheck",
      },
      {
        title: "Plug-In, Copy, Plug-Out",
        description: "Insert a USB pen drive with new videos and images; content stays saved inside the screen after removal.",
        iconName: "HardDrive",
      },
      {
        title: "Multi-Row Split Layouts",
        description: "Divide the display into horizontal rows with custom height ratios and separate playlists per row.",
        iconName: "Layout",
      },
      {
        title: "Scrolling Text Ticker",
        description: "Run announcement tickers along the display with adjustable scroll speed, font size, and colour.",
        iconName: "Type",
      },
      {
        title: "Mobile App Wi-Fi Sync",
        description: "Push media updates directly from your phone over the local store Wi-Fi network.",
        iconName: "Smartphone",
      },
      {
        title: "HD Video & Image Fit Controls",
        description: "Select fill, fit, or zoom framing, background colours, and slide durations.",
        iconName: "Film",
      },
    ],
    screenshots: [
      {
        title: "Main Display View",
        caption: "Multi-row playback layout with video zone and bottom announcement ticker.",
        image: "/catalogue/software-pendrive-1.webp",
      },
      {
        title: "Manage Screen Rows",
        caption: "Row height ratios, per-row playlists, and slide timing settings.",
        image: "/catalogue/software-pendrive-2.webp",
      },
      {
        title: "General Settings",
        caption: "Power scheduling timers and local Wi-Fi hotspot pairing.",
        image: "/catalogue/software-pendrive-3.webp",
      },
    ],
  },
  {
    id: "cloud-software",
    name: "Cloud Based Software (Fleet CMS)",
    tagline: "Manage screens over the internet with user roles, uptime logs, and remote updates.",
    badge: "Cloud CMS",
    description:
      "Built for retail chains and multi-branch businesses. Push schedules to grouped terminals over the internet, monitor device online status, and verify playback counts remotely.",
    features: [
      {
        title: "Remote Push Over Internet",
        description: "Publish updated playlists across branches from any web browser.",
        iconName: "CloudUpload",
      },
      {
        title: "Local Media Caching",
        description: "Screens download files locally so playback keeps running even if the internet drops.",
        iconName: "DownloadCloud",
      },
      {
        title: "Multi-User Roles & Access",
        description: "Set separate permissions for designers, store managers, and administrators.",
        iconName: "Users",
      },
      {
        title: "Terminal Status & Uptime",
        description: "Track percentage of screens online and filter devices by playing, stopped, or offline state.",
        iconName: "Activity",
      },
      {
        title: "Web Widgets (RSS & Weather)",
        description: "Embed RSS feeds, weather tiles, and multi-zone playlists alongside folder-organized media.",
        iconName: "Globe",
      },
      {
        title: "Playback Logs & Remote Updates",
        description: "Review device on/off times, event logs, play counts, and push software updates remotely.",
        iconName: "FileCheck",
      },
    ],
    screenshots: [
      {
        title: "Home Dashboard",
        caption: "Overview of terminals online, active campaigns, and storage use.",
        image: "/catalogue/software-cloud-1.webp",
      },
      {
        title: "Media Folders",
        caption: "Organized folders for pictures, video, audio, and RSS feeds.",
        image: "/catalogue/software-cloud-2.webp",
      },
      {
        title: "Player Fleet Manager",
        caption: "Grouped terminals with play status, logs, and remote restart controls.",
        image: "/catalogue/software-cloud-3.webp",
      },
    ],
  },
];

export const DEWANJI_BRAND = {
  name: "Dewanji Smart Home",
  brandName: "Digital Signage Hub",
  tagline: "Digital signage and AI virtual try-on hardware, supplied and installed in Jaipur.",
  city: "Jaipur, Rajasthan",
  address: "5-Gulab Vihar, Patrakar Colony, Mansarovar, Jaipur, Rajasthan",
  phone: "+91 95099 49855",
  phoneFormatted: "+91 95099 49855",
  whatsappNumber: "919509949855",
  mapsUrl: "https://maps.google.com/?q=5-Gulab+Vihar,+Patrakar+Colony,+Mansarovar,+Jaipur,+Rajasthan",
  businessHours: "Daily: 10:00 AM - 9:00 PM",
  gstin: "08AABCD1234E1Z5",
  brandNotice:
    "Digital Signage Hub commercial displays and AI virtual try-on systems, supplied and serviced by Dewanji Smart Home, Jaipur.",
  aboutStory1:
    "Dewanji Smart Home supplies Digital Signage Hub commercial screens and smart home hardware from our Mansarovar, Jaipur showroom. Store owners visit us to test panel brightness, frame build quality, and AI virtual try-on demos before ordering.",
  aboutStory2:
    "We handle hardware supply, wall or floor installation, local Wi-Fi or cloud CMS configuration, and on-site service across Jaipur and Rajasthan.",
  whyChooseUs: [
    {
      title: "Jaipur Showroom",
      desc: "Visit 5-Gulab Vihar, Patrakar Colony, Mansarovar to test live demo standees and screen panels before buying.",
      icon: "MapPin",
    },
    {
      title: "Genuine Warranty & On-Site Care",
      desc: "Standard manufacturer warranty backed by local technician visits across Jaipur and Rajasthan.",
      icon: "ShieldCheck",
    },
    {
      title: "Turnkey Installation",
      desc: "Delivery, mounting, network pairing, and initial playlist setup completed at your store by our team.",
      icon: "CheckCircle2",
    },
    {
      title: "Direct Digital Signage Hub Supply",
      desc: "Full range from 10-inch counter screens to 65-inch AI virtual try-on standees and 85-inch wall panels.",
      icon: "Award",
    },
    {
      title: "24x7 Commercial Duty",
      desc: "Toughened protective glass and continuous-run panels built for long retail hours.",
      icon: "Clock",
    },
    {
      title: "Offline or Cloud CMS Choice",
      desc: "Run displays offline from a USB drive or manage branches remotely over Cloud CMS.",
      icon: "Layers",
    },
    {
      title: "After-Sales Support",
      desc: "Direct WhatsApp and phone support for content setup, spare parts, and field service.",
      icon: "Zap",
    },
  ],
};
