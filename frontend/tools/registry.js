/* The list of file tools. Read by build.js (to make one page per tool) and by the browser (hub search,
   "recently used", links between tools). Adding a tool: add an entry here, a panel in tools/panels/,
   a module in tools/modules/ and its text in page-i18n.js.

   BASE is where the tools live. Today that is www.setbget.in/tools; when they move to their own
   subdomain (tools.setbget.in) it becomes "" and every link follows. */
(function (root) {
  const BASE = "/tools";
  const CATEGORIES = [
    { id: "image", nameKey: "catImage" },
    { id: "pdf", nameKey: "catPdf" },
    { id: "other", nameKey: "catOther" },
  ];
  // icon: the inside of a 48 × 48 line drawing.
  const TOOLS = [
    {
      slug: "photo-resize", category: "image", legacyHash: "resize",
      nameKey: "toolPhotoResize", blurbKey: "toolPhotoResizeBlurb",
      title: "Photo and signature resizer for job applications",
      description: "Resize your photo or signature to the exact pixel size and KB range a government job form asks for. Free, and your files never leave your device.",
      keywords: "photo resize signature resize kb ssc photo 20 50 kb",
      icon: '<rect x="8" y="6" width="32" height="36" rx="3"></rect><circle cx="24" cy="20" r="6"></circle><path d="M14 36c2-6 18-6 20 0"></path>',
    },
    {
      slug: "convert-image", category: "image", legacyHash: "convert",
      nameKey: "toolConvertImage", blurbKey: "toolConvertImageBlurb",
      title: "Convert images between JPG, PNG and WEBP",
      description: "Change a picture to JPG, PNG or WEBP in your browser. Free, no sign-up, and the image is never uploaded.",
      keywords: "jpg png webp convert image format",
      icon: '<path d="M8 18h26l-6-6M40 30H14l6 6"></path>',
    },
    {
      slug: "merge-pdf", category: "pdf", legacyHash: "pdf",
      nameKey: "toolMergePdf", blurbKey: "toolMergePdfBlurb",
      title: "Merge PDFs and photos into one PDF",
      description: "Join certificates, marksheets and photos into a single PDF, in the order you choose. Free, and nothing is uploaded.",
      keywords: "merge pdf combine join images to pdf jpg to pdf make one pdf",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><path d="M16 24h16M16 31h16M24 19v17"></path>',
    },
    {
      slug: "compress-pdf", category: "pdf", legacyHash: "compress",
      nameKey: "toolCompressPdf", blurbKey: "toolCompressPdfBlurb",
      title: "Compress a PDF under 100, 200 or 500 KB",
      description: "Make a PDF small enough for an application form's upload limit. Text and links are kept when possible. Free, and the file stays on your device.",
      keywords: "compress pdf reduce size under 200 kb 100 kb 500 kb 1 mb",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><path d="M24 18v14M18 26l6 6 6-6"></path>',
    },
    {
      slug: "age-calculator", category: "other", legacyHash: "age",
      nameKey: "toolAge", blurbKey: "toolAgeBlurb",
      title: "Age calculator for exam cut-off dates",
      description: "Find your exact age in years, months and days on the cut-off date of a recruitment notice, and check it against the age limit.",
      keywords: "age calculator cut off date age limit years months days",
      icon: '<rect x="8" y="10" width="32" height="30" rx="3"></rect><path d="M8 18h32M16 6v8M32 6v8"></path>',
    },
  ];
  const url = (slug) => `${BASE}/${slug ? `${slug}/` : ""}`;
  const api = { BASE, CATEGORIES, TOOLS, url, find: (slug) => TOOLS.find((tool) => tool.slug === slug) || null };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SetBGetToolList = api;
})(typeof window === "undefined" ? globalThis : window);
