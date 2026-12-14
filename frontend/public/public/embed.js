/*
 * New Here — auto-height for the embedded iframes (ADR-097).
 * Paste once on the host page (WordPress), after the iframes:
 *   <script src="https://<app-host>/public/embed.js" async></script>
 * Each New Here iframe posts its content height; this resizes the matching iframe. Only messages
 * from the iframe's own window and origin are trusted.
 */
(function () {
  if (window.__newhereEmbed) return;
  window.__newhereEmbed = true;
  window.addEventListener("message", function (e) {
    var data = e.data;
    if (!data || data.type !== "newhere:height" || typeof data.height !== "number") return;
    var frames = document.getElementsByTagName("iframe");
    for (var i = 0; i < frames.length; i++) {
      var f = frames[i];
      if (f.contentWindow !== e.source) continue;
      try {
        if (new URL(f.src, location.href).origin !== e.origin) return;
      } catch (_) {
        return;
      }
      f.style.height = Math.ceil(data.height) + "px";
      f.setAttribute("scrolling", "no");
      return;
    }
  });
})();
