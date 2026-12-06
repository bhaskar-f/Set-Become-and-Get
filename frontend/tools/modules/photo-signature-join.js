// Photo and signature in one picture: stacked or side by side, at an exact size and KB range. Runs in this browser.
(() => {
const { T, $, $$, kb, setUrl, loadImage, clearPreview, showImagePreview, dropTarget, offerSave, param, textParam } = window.SetBGetToolKit;
const { fitJpeg, drawInto, whiteCanvas } = window.SetBGetImages;

const state = { photo: null, sign: null, layout: "stack" };
const status = (text) => { $("#joinStatus").textContent = text; };
// Share of the picture given to the photo.
const PHOTO_SHARE = { stack: 0.72, side: 0.5 };

function ready() { $("#joinRun").disabled = !(state.photo && state.sign); }
function resetResult() {
  const link = $("#joinDownload");
  link.hidden = true;
  clearPreview(link);
  status("");
}
function picker(input, key, preview, empty) {
  dropTarget($(input).closest("label"), $(input), async ([file]) => {
    try {
      const { image, url } = await loadImage(file);
      if (state[key]) URL.revokeObjectURL(state[key].url);
      state[key] = { image, url };
      $(preview).src = url;
      $(preview).hidden = false;
      $(empty).hidden = true;
      resetResult();
    } catch {
      status(T("chooseImageHint"));
    }
    ready();
  });
}
picker("#joinPhoto", "photo", "#joinPhotoPreview", "#joinPhotoEmpty");
picker("#joinSign", "sign", "#joinSignPreview", "#joinSignEmpty");
function setLayout(layout) {
  state.layout = layout;
  $$("[data-layout]").forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.layout === layout)));
  resetResult();
}
$$("[data-layout]").forEach((chip) => chip.addEventListener("click", () => setLayout(chip.dataset.layout)));
["#joinW", "#joinH", "#joinMin", "#joinMax"].forEach((id) => $(id).addEventListener("input", resetResult));

$("#joinRun").addEventListener("click", async () => {
  if (!state.photo || !state.sign) return;
  const value = (id, fallback) => Math.max(1, Math.round(Number($(id).value) || fallback));
  const w = Math.min(3000, value("#joinW", 350)), h = Math.min(3000, value("#joinH", 500));
  const min = value("#joinMin", 1), max = Math.max(min, value("#joinMax", 100));
  $("#joinRun").disabled = true;
  try {
    const { canvas, context } = whiteCanvas(w, h);
    const pad = Math.round(Math.min(w, h) * 0.03);
    if (state.layout === "stack") {
      const photoHeight = Math.round(h * PHOTO_SHARE.stack);
      drawInto(context, state.photo.image, 0, 0, w, photoHeight, { fit: "fill", posY: 0.3 });
      drawInto(context, state.sign.image, pad, photoHeight + pad, w - pad * 2, h - photoHeight - pad * 2, { fit: "fit" });
    } else {
      const photoWidth = Math.round(w * PHOTO_SHARE.side);
      drawInto(context, state.photo.image, 0, 0, photoWidth, h, { fit: "fill", posY: 0.3 });
      drawInto(context, state.sign.image, photoWidth + pad, pad, w - photoWidth - pad * 2, h - pad * 2, { fit: "fit" });
    }
    const result = await fitJpeg(canvas, { min, max });
    const link = $("#joinDownload");
    link.href = setUrl("join", result.blob);
    link.download = `setbget-photo-signature-${w}x${h}.jpg`;
    link.hidden = false;
    showImagePreview(link, link.href);
    const size = kb(result.blob.size);
    status(result.fits ? `${T("verdictFits", { min, max })} (${size} KB)` : result.tooBig ? T("verdictBig", { max }) : T("verdictSmall", { min }));
  } catch (error) {
    console.error("Join failed:", error);
    status(T("imageFailed"));
  } finally {
    ready();
  }
});
// ?layout=side&w=&h=&min=&max= from a job page.
{
  const layout = textParam("layout", ["stack", "side"]);
  if (layout) setLayout(layout);
  for (const [key, id, low, high] of [["w", "#joinW", 50, 3000], ["h", "#joinH", 50, 3000], ["min", "#joinMin", 1, 5000], ["max", "#joinMax", 1, 5000]]) {
    const asked = param(key, { min: low, max: high });
    if (asked !== null) $(id).value = Math.round(asked);
  }
}
offerSave($("#joinDownload"), "join", () => "photo");
})();
