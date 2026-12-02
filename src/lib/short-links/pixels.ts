import type { PixelInput } from "@/lib/short-links/rules";

function js(value: string): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** Official page-view snippets. Ids are already pattern-checked. */
export function pixelMarkup(pixels: PixelInput[], redirectTo: string | null): string {
  const parts: string[] = [];
  const ga = pixels.filter((p) => p.provider === "ga4" || p.provider === "google_ads");
  if (ga.length > 0) {
    const first = ga[0];
    const id = first.provider === "ga4" ? first.pixelId : first.pixelId;
    parts.push(
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}"></script>`,
    );
    const configs = ga.map((p) => `gtag('config', ${js(p.pixelId)});`).join("\n");
    const conversion = ga
      .filter((p) => p.provider === "google_ads" && p.label)
      .map(
        (p) =>
          `gtag('event', 'conversion', { send_to: ${js(`${p.pixelId}/${p.label}`)}${redirectTo ? ", event_callback: window.__ecGo" : ""} });`,
      )
      .join("\n");
    parts.push(`<script>
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
${configs}
${conversion}
</script>`);
  }
  for (const pixel of pixels) {
    if (pixel.provider === "meta") {
      parts.push(`<script>
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init', ${js(pixel.pixelId)});
fbq('track', 'PageView');
</script>
<img height="1" width="1" alt="" src="https://www.facebook.com/tr?id=${encodeURIComponent(pixel.pixelId)}&ev=PageView&noscript=1" />`);
    } else if (pixel.provider === "tiktok") {
      parts.push(`<script>
!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};var n=document.createElement("script");n.type="text/javascript";n.async=!0;n.src=i+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(n,a)};ttq.load(${js(pixel.pixelId)});ttq.page();}(window,document,'ttq');
</script>`);
    } else if (pixel.provider === "linkedin") {
      parts.push(`<script>
_linkedin_partner_id = ${js(pixel.pixelId)};
window._linkedin_data_partner_ids = window._linkedin_data_partner_ids || [];
window._linkedin_data_partner_ids.push(_linkedin_partner_id);
</script>
<script>
(function(l){if(!l){window.lintrk=function(a,b){window.lintrk.q.push([a,b])};window.lintrk.q=[]}var s=document.getElementsByTagName("script")[0];var b=document.createElement("script");b.type="text/javascript";b.async=true;b.src="https://snap.licdn.com/li.lms-analytics/insight.min.js";s.parentNode.insertBefore(b,s);})(window.lintrk);
</script>`);
    } else if (pixel.provider === "x") {
      parts.push(`<script>
!function(e,t,n,s,u,a){e.twq||(s=e.twq=function(){s.exe?s.exe.apply(s,arguments):s.queue.push(arguments);},s.version='1.1',s.queue=[],u=t.createElement(n),u.async=!0,u.src='https://static.ads-twitter.com/uwt.js',a=t.getElementsByTagName(n)[0],a.parentNode.insertBefore(u,a))}(window,document,'script');
twq('config', ${js(pixel.pixelId)});
twq('event', 'tw-pageview', {});
</script>`);
    } else if (pixel.provider === "pinterest") {
      parts.push(`<script>
!function(e){if(!window.pintrk){window.pintrk=function(){window.pintrk.queue.push(Array.prototype.slice.call(arguments))};var n=window.pintrk;n.queue=[],n.version="3.0";var t=document.createElement("script");t.async=!0;t.src=e;var r=document.getElementsByTagName("script")[0];r.parentNode.insertBefore(t,r)}}("https://s.pinimg.com/ct/core.js");
pintrk('load', ${js(pixel.pixelId)});
pintrk('page');
</script>`);
    } else if (pixel.provider === "snapchat") {
      parts.push(`<script>
(function(e,t,n){if(e.snaptr)return;var a=e.snaptr=function(){a.handleRequest?a.handleRequest.apply(a,arguments):a.queue.push(arguments)};a.queue=[];var s='script';var r=t.createElement(s);r.async=!0;r.src=n;var u=t.getElementsByTagName(s)[0];u.parentNode.insertBefore(r,u);})(window,document,'https://sc-static.net/scevent.min.js');
snaptr('init', ${js(pixel.pixelId)});
snaptr('track', 'PAGE_VIEW');
</script>`);
    } else if (pixel.provider === "reddit") {
      parts.push(`<script>
!function(w,d){if(!w.rdt){var p=w.rdt=function(){p.sendEvent?p.sendEvent.apply(p,arguments):p.callQueue.push(arguments)};p.callQueue=[];var t=d.createElement("script");t.src="https://www.redditstatic.com/ads/pixel.js";t.async=!0;var s=d.getElementsByTagName("script")[0];s.parentNode.insertBefore(t,s)}}(window,document);
rdt('init', ${js(pixel.pixelId)});
rdt('track', 'PageVisit');
</script>`);
    }
  }
  if (redirectTo) {
    parts.push(`<script>
(function(){
  var dest = ${js(redirectTo)};
  var gone = false;
  function go(){ if (gone) return; gone = true; location.replace(dest); }
  window.__ecGo = go;
  setTimeout(go, 1500);
})();
</script>`);
  }
  return parts.join("\n");
}
