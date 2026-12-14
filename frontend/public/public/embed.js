/*
 * New Here — embedded iframes helper (ADR-097/100).
 * Paste once on the host page (newhere.fr, plain HTML), after the iframes:
 *   <script src="https://<app-host>/public/embed.js" async></script>
 * 1. Language: an iframe whose URL has no `lang=` gets the host page's language (`<html lang>`,
 *    one HTML page per language on the site), so the embed follows the language chosen on the site.
 * 2. Auto-height: each New Here iframe posts its content height; the matching iframe is resized.
 *    Only messages from the iframe's own window and origin are trusted.
 */
(function () {
  if (window.__newhereEmbed) return;
  window.__newhereEmbed = true;
  var scriptOrigin = (function () {
    try {
      return new URL(document.currentScript.src).origin;
    } catch {
      return null;
    }
  })();

  function hostLang() {
    var l = (document.documentElement.lang || "").slice(0, 2).toLowerCase();
    return l === "fr" || l === "en" || l === "es" ? l : null;
  }

  function applyLang() {
    var lang = hostLang();
    if (!lang || !scriptOrigin) return;
    var frames = document.getElementsByTagName("iframe");
    for (var i = 0; i < frames.length; i++) {
      try {
        var url = new URL(frames[i].src, location.href);
        if (url.origin !== scriptOrigin || url.pathname.indexOf("/public/") !== 0) continue;
        if (url.searchParams.has("lang")) continue;
        url.searchParams.set("lang", lang);
        frames[i].src = url.toString();
      } catch {
        // not a valid URL: leave this iframe untouched
      }
    }
  }

  window.addEventListener("message", function (e) {
    var data = e.data;
    if (!data || data.type !== "newhere:height" || typeof data.height !== "number") return;
    var frames = document.getElementsByTagName("iframe");
    for (var i = 0; i < frames.length; i++) {
      var f = frames[i];
      if (f.contentWindow !== e.source) continue;
      try {
        if (new URL(f.src, location.href).origin !== e.origin) return;
      } catch {
        return;
      }
      f.style.height = Math.ceil(data.height) + "px";
      f.setAttribute("scrolling", "no");
      return;
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyLang);
  } else {
    applyLang();
  }
})();
