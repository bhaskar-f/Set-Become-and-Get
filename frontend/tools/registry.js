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
      slug: "split-pdf", category: "pdf",
      nameKey: "toolSplitPdf", blurbKey: "toolSplitPdfBlurb",
      title: "Split a PDF or take out the pages you need",
      description: "Take pages out of a PDF, or split it into one file per page or per few pages. Free, works offline, and the PDF never leaves your device.",
      keywords: "split pdf extract pages separate pages remove pages from pdf",
      icon: '<path d="M8 6h14l6 6v12H8zM20 24h14l6 6v12H20z"></path>',
    },
    {
      slug: "organize-pdf", category: "pdf",
      nameKey: "toolOrganizePdf", blurbKey: "toolOrganizePdfBlurb",
      title: "Reorder, rotate or delete PDF pages",
      description: "Put the pages of a PDF in the right order, turn sideways pages upright and remove pages you do not need. Free, and nothing is uploaded.",
      keywords: "rotate pdf reorder pages delete pages organize pdf arrange",
      icon: '<rect x="6" y="8" width="14" height="18" rx="2"></rect><rect x="28" y="22" width="14" height="18" rx="2"></rect><path d="M24 12h10l-4-4M24 36H14l4 4"></path>',
    },
    {
      slug: "pdf-to-jpg", category: "pdf",
      nameKey: "toolPdfToJpg", blurbKey: "toolPdfToJpgBlurb",
      title: "PDF to JPG: save PDF pages as pictures",
      description: "Turn each page of a PDF into a JPG or PNG picture, for forms that only accept images. Free, and the PDF is never uploaded.",
      keywords: "pdf to jpg pdf to image pdf to png convert pdf page to photo",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><circle cx="20" cy="22" r="3"></circle><path d="M14 36l8-8 5 5 4-4 5 7"></path>',
    },
    {
      slug: "sign-pdf", category: "pdf",
      nameKey: "toolSignPdf", blurbKey: "toolSignPdfBlurb",
      title: "Sign a PDF with your signature, free and private",
      description: "Draw your signature, use a photo of it or type your name, and place it on any page of a PDF. Free, and your signature stays on your device.",
      keywords: "sign pdf add signature to pdf e sign put signature on pdf",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><path d="M15 34c3-6 5-6 6-2s3 4 5 0 3-3 7 0"></path>',
    },
    {
      slug: "fill-pdf", category: "pdf",
      nameKey: "toolFillPdf", blurbKey: "toolFillPdfBlurb",
      title: "Fill in a PDF form in your browser",
      description: "Type into the boxes of a fillable PDF form, tick its checkboxes and save it, with an option to lock the answers. Free, and nothing is uploaded.",
      keywords: "fill pdf form fillable pdf type on pdf form",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><rect x="15" y="20" width="18" height="6" rx="1"></rect><path d="M15 33h4l2 3 5-6"></path>',
    },
    {
      slug: "edit-pdf", category: "pdf",
      nameKey: "toolEditPdf", blurbKey: "toolEditPdfBlurb",
      title: "Add text, page numbers or a watermark to a PDF",
      description: "Write text anywhere on a PDF page, number the pages or add a watermark, in English, Hindi or Bengali. Free, and the file stays on your device.",
      keywords: "edit pdf add text to pdf page numbers watermark write on pdf",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><path d="M17 22h14M24 22v14"></path>',
    },
    {
      slug: "redact-pdf", category: "pdf",
      nameKey: "toolRedactPdf", blurbKey: "toolRedactPdfBlurb",
      title: "Hide parts of a PDF before you share it",
      description: "Black out your Aadhaar number, phone or address on a PDF. The hidden text is removed from the file, not just covered. Free and private.",
      keywords: "redact pdf hide aadhaar number black out text mask pdf",
      icon: '<path d="M10 6h20l8 8v28H10z"></path><rect x="15" y="19" width="18" height="6" fill="currentColor"></rect><path d="M15 31h18M15 36h10"></path>',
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
