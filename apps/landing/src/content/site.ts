import { APP_NAME, APP_URL, FEATURES } from "@/config";

export interface LandingContent {
  nav: {
    links: { label: string; href: string }[];
    signIn: { label: string; href: string };
    createAccount: { label: string; href: string };
  };
  hero: {
    title: string;
    subhead: string;
    ctaPrimary: { label: string; href: string };
    ctaSecondary?: { label: string; href: string };
    microCaption: string;
    video: {
      srcMp4: string;
      srcWebm: string;
      poster: string;
    };
  };
  scrollStack: {
    videos: {
      id: string;
      caption: string;
      srcMp4: string;
      srcWebm: string;
      poster: string;
    }[];
  };
  fullBleed: {
    headline: string;
    cardBody: string;
    video: {
      srcMp4: string;
      srcWebm: string;
      poster: string;
    };
  };
  facts: {
    title: string;
    subtitle: string;
    items: {
      stat: string;
      label: string;
    }[];
  };
  marquee: {
    text: string;
    scatterWords: string[];
    caption: string;
  };
  honestLimits: string[];
  download: {
    headingLines: string[];
    introParagraph: string;
    block1: {
      title: string;
      distribution: string;
      noApkMessage: string;
      installSteps: string[];
      securityNote: string;
    };
    block2: {
      title: string;
      notes: string[];
    };
    pairingSteps: string[];
    formHeading: string;
    businessTypes: string[];
    consentText: string;
    submitText: string;
  };
  footer: {
    columns: {
      title: string;
      links: { label: string; href: string; external?: boolean }[];
    }[];
    copyrightNotice: string;
  };
}

export const contentEn: LandingContent = {
  nav: {
    links: [
      { label: "Features", href: "#features" },
      { label: "How it works", href: "#how-it-works" },
      { label: "Catalogue", href: "/catalogue" },
      { label: "Download", href: "#download" },
    ],
    signIn: {
      label: "Sign in",
      href: `${APP_URL}/login`,
    },
    createAccount: {
      label: "Create account",
      href: `${APP_URL}/signup`,
    },
  },
  hero: {
    title: "TURN ANY SCREEN INTO AN AD SCREEN",
    subhead: "Play videos, images and web pages full-screen, and manage every screen from one central dashboard.",
    ctaPrimary: {
      label: "Get the app",
      href: "#download",
    },
    microCaption: "Illustration with a sample ad.",
    video: {
      srcMp4: "/video/hero_city.mp4",
      srcWebm: "/video/hero_city.webm",
      poster: "/video/hero_city_poster.jpg",
    },
  },
  scrollStack: {
    videos: [
      {
        id: "v1-retail",
        caption: "One standee, one counter, one wall. One screen is enough to start.",
        srcMp4: "/video/v1_retail.mp4",
        srcWebm: "/video/v1_retail.webm",
        poster: "/video/v1_retail_poster.jpg",
      },
      {
        id: "v2-cafe",
        caption: "A tablet on a counter running clean looping media with no player chrome.",
        srcMp4: "/video/v2_cafe.mp4",
        srcWebm: "/video/v2_cafe.webm",
        poster: "/video/v2_cafe_poster.jpg",
      },
      {
        id: "v3-showroom",
        caption: "UPDATE THE PLAYLIST AND THE SCREEN FOLLOWS.",
        srcMp4: "/video/v3_showroom.mp4",
        srcWebm: "/video/v3_showroom.webm",
        poster: "/video/v3_showroom_poster.jpg",
      },
    ],
  },
  fullBleed: {
    headline: "MANAGE ONE SCREEN OR A DOZEN FROM ANY BROWSER",
    cardBody:
      "Log in from your phone, laptop or desktop. Upload photos and video clips, arrange playlists with drag-and-drop, and push changes to every paired screen in seconds.",
    video: {
      srcMp4: "/video/fullbleed_billboard.mp4",
      srcWebm: "/video/fullbleed_billboard.webm",
      poster: "/video/fullbleed_billboard_poster.jpg",
    },
  },
  facts: {
    title: "BUILT FOR REAL SHOP\u2011FLOOR USE",
    subtitle: "Built specifically for unattended retail displays, counters, and showrooms.",
    items: [
      {
        stat: "100%",
        label: "Offline playback for local images & videos",
      },
      {
        stat: "15m",
        label: "Secure pairing code validity window",
      },
      {
        stat: "1-click",
        label: "Immediate remote screen pause & resume",
      },
    ],
  },
  marquee: {
    text: "ANDROID FIRST — WINDOWS AND SMART TV WEB PLAYER — OFFLINE CACHING — REST RESILIENT — PIN PROTECTED — NO UNNECESSARY LICENSING FEES — ",
    scatterWords: [
      "RETAIL",
      "CAFE",
      "SHOWROOM",
      "STANDBY",
      "OFFLINE",
      "KIOSK",
      "PLAYLIST",
      "DIRECT",
    ],
    caption:
      "Straightforward digital signage without recurring player appliance subscriptions.",
  },
  honestLimits: [
    "Full kiosk lock needs a one-time device-owner setup on a reset device. Other devices use a user-confirmed screen pin.",
    "Website and Instagram content needs internet. Images and videos play offline.",
    "Windows PCs are served by the web player in Chrome or Edge. Native Windows and iOS apps are on the roadmap.",
  ],
  download: {
    headingLines: ["GET", "STARTED"],
    introParagraph:
      "Install the Android app on a phone or tablet, or run the web player in Chrome on a PC. Then pair the screen with your dashboard.",
    block1: {
      title: "Android app (APK)",
      distribution: "Distribution: Direct download (not on Google Play)",
      noApkMessage:
        "The first Android build is not published yet. Request a demo and we will contact you.",
      installSteps: [
        "Download the APK on the Android device.",
        "Open it and, when asked, allow installs from this source.",
        "Tap Install.",
        "Open the app and enter the pairing code from your dashboard.",
      ],
      securityNote:
        "Android may show a security prompt for apps installed outside the Play Store.",
    },
    block2: {
      title: "In your browser",
      notes: [
        "The dashboard works in Chrome, Edge and other up-to-date browsers.",
        "The web player runs in Chrome or Edge on Windows, macOS, Linux and Android. Smart TV browsers differ and are not tested.",
        "A browser cannot lock a device. For a locked-down screen use the Android app with device-owner setup, or follow the kiosk setup guide.",
      ],
    },
    pairingSteps: [
      "Sign in and add a device in the dashboard.",
      "Copy the pairing code shown for that device. It expires after 15 minutes and works once.",
      "On the screen, open the Android app or the web player and enter the code.",
      "Assign a campaign to the device. The screen starts playing.",
    ],
    formHeading: "Request a demo",
    businessTypes: [
      "Retail",
      "Café or restaurant",
      "Clinic",
      "Salon",
      "Showroom",
      "Events",
      "Other",
    ],
    consentText: "I agree to be contacted about this request. See the Privacy Policy.",
    submitText: "Send request",
  },
  footer: {
    columns: [
      {
        title: "Site menu",
        links: [
          { label: "Features", href: "#features" },
          { label: "How it works", href: "#how-it-works" },
          { label: "Download", href: "#download" },
        ],
      },
      {
        title: "Product",
        links: [
          ...(FEATURES.signIn
            ? [
                { label: "Sign in", href: `${APP_URL}/login`, external: true },
                { label: "Create account", href: `${APP_URL}/signup`, external: true },
              ]
            : []),
          ...(FEATURES.webPlayer
            ? [{ label: "Web player", href: `${APP_URL}/player`, external: true }]
            : []),
          { label: "Android install guide", href: "#download" },
          { label: "Kiosk setup guide", href: "#features" },
          { label: "Release notes", href: "#download" },
        ],
      },
      {
        title: "Contact",
        links: [
          { label: "Request a demo", href: "#lead-form" },
        ],
      },
      {
        title: "Legal",
        links: [
          { label: "Privacy Policy", href: "/privacy" },
          { label: "Terms of Service", href: "/terms" },
        ],
      },
    ],
    copyrightNotice: `© ${new Date().getFullYear()} ${APP_NAME}. All rights reserved.`,
  },
};

export const content = contentEn;
