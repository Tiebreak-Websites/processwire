(function ($) {
  "use strict";

  $(document).ready(function () {

    const lang = getLang();

    $.getJSON(`https://sc.example.com/assets/EXAMPLE/${lang}/Websites.json`, function (json) {

      PlexopAPI.setAdvertiser(json["_PAdvertiser"]);
      PlexopAPI.setUnknown(json["_PUnknown"]);
      PlexopAPI.setBdomain(json["_PBDomain"]);
      PlexopAPI.setA(json["_PA"]);
      PlexopAPI.sendVisit();

      json.nxReg_Google = "true";
      json.nxReg_Facebook = "true";
      json.nxReg_VerificationCode = "true";
      json.nxReg_CurrencyField = "true";
      // json.nxReg_PrivacyNoticeCheckbox = "true";

      // window.nxStaticUrl = "https://preg.finansero.com";

      // console.log("Loaded JSON:", json);

      if (window.wpEnv === "dev") {
        json.nxReg_ApiEndpoint = "https://qa-api.plexop.com/ccsprofitqa2";
        PlexopAPI.setA("4");
        console.warn("Using QA End-Point:", json.nxReg_ApiEndpoint);
        console.warn("Using QA Agency:", PlexopAPI.getA());
      }

      legalDataDOM(json);

      window.nxRegSignUp = new nxReg(json);
      nxRegSignUp.initSignUp();
      watchGoogleButton();


    });

  });

  // Verification code: the checkbox enables the field. nxreg.js only toggles `d-none` on the
  // wrapper (from a label click), so the field state follows the checkbox here instead.
  $(document).on("change", "#verification-code-toggle", function () {
    const checked = this.checked;
    const $code = $(".nxreg-sign-up-verification-code");

    $(".nxreg-sign-up-verification-code-wrapper").removeClass("d-none");
    $code.prop({ disabled: !checked, required: checked });

    if (checked) {
      $code.trigger("focus");
    } else {
      $code.val("");
    }
  });

}(jQuery));

/**
 * Get the language from the HTML lang attribute or from the URL query parameter
 */
function getLang() {
  // check if there is lang query param in the URL
  const urlParams = new URLSearchParams(window.location.search);
  const lang = urlParams.get("lang");
  if (lang) {
    document.documentElement.lang = lang;
    return lang;
  }
  return document.documentElement.lang;
}

/**
 * nxreg stretches #googleBtn with scale(6.5) from the centre of a full-size box, while the
 * real Google control sits at the top-left and is only as wide as its own label. The scaled
 * control covers the start of the visible button; a click further along hits the link and
 * does nothing. Size the overlay to that control and scale it until it covers the link.
 */
function alignGoogleButton() {
  const link = document.querySelector(".nxreg-sign-up-google");
  const overlay = document.getElementById("googleBtn");
  if (!link || !overlay) return false;

  const control = overlay.querySelector("iframe, [role='button']");
  if (!control) return false;

  const controlWidth = control.offsetWidth;
  const controlHeight = control.offsetHeight;
  const linkWidth = link.clientWidth;
  const linkHeight = link.clientHeight;
  if (!controlWidth || !controlHeight || !linkWidth || !linkHeight) return false;

  const key = controlWidth + "x" + controlHeight + "@" + linkWidth + "x" + linkHeight;
  if (overlay.dataset.aligned === key) return true;

  const scale = Math.max(linkWidth / controlWidth, linkHeight / controlHeight);

  let wrapper = control.parentElement;
  while (wrapper && wrapper !== overlay) {
    wrapper.style.position = "static";
    wrapper = wrapper.parentElement;
  }
  control.style.position = "absolute";
  control.style.left = "0";
  control.style.top = "0";
  control.style.margin = "0";

  overlay.style.position = "absolute";
  overlay.style.width = controlWidth + "px";
  overlay.style.height = controlHeight + "px";
  overlay.style.margin = "0";
  overlay.style.transformOrigin = "top left";
  overlay.style.left = (linkWidth - controlWidth * scale) / 2 + "px";
  overlay.style.top = (linkHeight - controlHeight * scale) / 2 + "px";
  overlay.style.transform = "scale(" + scale + ")";
  overlay.dataset.aligned = key;
  return true;
}

function watchGoogleButton() {
  const root = document.querySelector(".nxreg");
  if (!root) return;

  const observer = new MutationObserver(alignGoogleButton);
  observer.observe(root, { childList: true, subtree: true, attributes: true });
  window.addEventListener("resize", alignGoogleButton);
  alignGoogleButton();
}

function legalDataDOM(legalData) {
  const disclaimerElements = document.querySelectorAll("[data-lgl]");
  disclaimerElements.forEach((el) => {
    const key = el.getAttribute("data-lgl");
    if (legalData && legalData[key]) {
      el.innerHTML = legalData[key];
    }
  });
}