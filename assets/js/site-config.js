/* =====================================================================
   SITE CONFIG — the one file you edit for global settings.
   Per-customer business details live in data/tenants.xlsx (one row per
   customer). Values below are only the fallback when a field is blank.
   ===================================================================== */
window.SITE_CONFIG = Object.freeze({
  /* Customer used when the URL has no ?c=... */
  defaultTenant: "demo",

  /* Domains allowed to render the site. A copy saved by a mirroring tool
     or uploaded elsewhere shows a blank "not authorised" screen.
     Use your exact GitHub Pages host and any custom domains.
     For local testing add "localhost" and "127.0.0.1" (remove afterwards). */
  allowedHosts: ["harishprasun.github.io"],
  allowFileProtocol: false,

  /* Data files (relative to the site root) */
  tenantsXlsx: "data/tenants.xlsx",
  tenantsJson: "data/tenants.json",          // fallback if the browser cannot read xlsx
  contentDir: "data/content/",               // published admin edits: <customer>.json
  uploadsDir: "assets/uploads/",             // published admin media: <customer>/...

  /* Free form service (optional). Leave "" to send enquiries via WhatsApp only.
     Example: "https://formspree.io/f/abcdwxyz" (also add the host to the CSP connect-src). */
  formEndpoint: "",

  protection: { disableRightClick: true, disableShortcuts: true, blurOnDevtools: true, frameBusting: true },

  /* Default media allowance per customer (can be overridden per row in tenants.xlsx) */
  quotas: { images: 200, videos: 30, megabytes: 1024 },

  /* Required media sizes. Every image slot has three art-directed crops. */
  media: {
    image: { d: [1600, 1000], t: [1200, 960], m: [720, 960] },
    video: { d: [1920, 1080], t: [1280, 960], m: [720, 1280] },
    maxImageMB: 8, maxVideoMB: 60, maxVideoSeconds: 20
  },

  /* GitHub repo the admin dashboard publishes to (can be changed in the dashboard) */
  github: { owner: "", repo: "", branch: "main" },

  /* Fallback business details (Section 2 of the brief). */
  business: {
    businessName: "[BUSINESS NAME]", tagline: "[TAGLINE]", brandLine: "Interior Studio", designer: "[DESIGNER NAME]",
    phone: "[PHONE]", whatsapp: "[WHATSAPP NUMBER]", email: "[EMAIL]", address: "[FULL ADDRESS]", city: "[CITY]", state: "Tamil Nadu",
    areas: "[SERVICE LOCATIONS]", hours: "Mon – Sat, 10 am – 7 pm", mapQuery: "", mapUrl: "",
    facebook: "", instagram: "", youtube: "", pinterest: "", linkedin: ""
  },

  fonts: ["Oswald", "Poppins", "Playfair Display", "Cormorant Garamond", "Jost", "Marcellus", "DM Serif Display", "Manrope",
          "Inter", "Lora", "Montserrat", "Raleway", "Josefin Sans", "Bodoni Moda", "Outfit", "Urbanist", "Tenor Sans", "Libre Baskerville"]
});
