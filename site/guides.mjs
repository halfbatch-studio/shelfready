// Guides: one page per question developers search for when they're stuck on the way to the App Store.
// Each answers the question first, then says what ShelfReady checks. Facts are sourced at the bottom of each page.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DECODER_CSS, DECODER_SCRIPT, DECODER_SECTION, decoderData } from "./itms-decoder.mjs";

const UPDATED = "8 December 2026";
const REPO = "https://github.com/halfbatch-studio/shelfready";
const NOT_ADVICE = `<p class="note">This is general information, not legal advice. For a business decision, ask a lawyer or your IHK.</p>`;

export const GUIDES = [
  {
    slug: "itms-91053-missing-api-declaration",
    title: "ITMS-91053: Missing API declaration, and how to fix it",
    h1: "ITMS-91053: Missing API declaration",
    description:
      "What Apple's ITMS-91053 email means, which file it's about, the five required reason API categories and their common reason codes, and how to fix it in your privacy manifest.",
    lede: "You uploaded a build and got an email saying your code “references one or more APIs that require reasons”. Your app, or an SDK inside it, uses an API Apple wants a reason for, and the privacy manifest doesn't give one. Paste the email below to see exactly what to fix.",
    body: `
<section class="block">
  <h2>What the email means</h2>
  <p>The email reads like this, once per category it found:</p>
  <pre><code>ITMS-91053: Missing API declaration - Your app's code in the "MyApp" file
references one or more APIs that require reasons, including the following
API categories: NSPrivacyAccessedAPICategoryUserDefaults.</code></pre>
  <p>Apple calls these <em>required reason APIs</em>: ordinary APIs that could also be used to fingerprint a device. Since 1 May 2024, App Store Connect doesn't accept apps that use them without a reason in their privacy manifest (<code>PrivacyInfo.xcprivacy</code>).</p>
  <p>Look at the file name in quotes. If it's your app's name, the fix goes in your app's manifest. If it's a framework (<code>FirebaseCore</code>, <code>Alamofire</code> and so on), the SDK's own manifest is missing or incomplete: update the SDK first. Apple's rule is that each SDK reports its own use, and your app's manifest can't cover for it.</p>
</section>
<!--decoder-->
<section class="block">
  <h2>The five categories</h2>
  <table class="kb plain">
    <thead><tr><th scope="col">Category in the email</th><th scope="col">Typical APIs</th><th scope="col">Most common reason</th></tr></thead>
    <tbody>
      <tr><th scope="row"><code>…UserDefaults</code></th><td><code>UserDefaults</code>, <code>@AppStorage</code></td><td><code>CA92.1</code>: read and write data only your app can access</td></tr>
      <tr><th scope="row"><code>…FileTimestamp</code></th><td>file creation and modification dates, <code>stat</code></td><td><code>C617.1</code>: timestamps of files inside your app's container</td></tr>
      <tr><th scope="row"><code>…SystemBootTime</code></th><td><code>systemUptime</code>, <code>mach_absolute_time</code></td><td><code>35F9.1</code>: measure time between events in the app</td></tr>
      <tr><th scope="row"><code>…DiskSpace</code></th><td><code>volumeAvailableCapacity…</code>, <code>statfs</code></td><td><code>E174.1</code>: check there's room before writing files</td></tr>
      <tr><th scope="row"><code>…ActiveKeyboards</code></th><td><code>activeInputModes</code></td><td>Rare; only custom keyboards and text apps</td></tr>
    </tbody>
  </table>
  <p>Pick the reason that matches what your code actually does: Apple's documentation lists every approved reason and its exact wording, and you may only use the API for the reasons you declare.</p>
</section>

<section class="block">
  <h2>The fix</h2>
  <ol class="g-steps">
    <li>In Xcode, add a privacy manifest if you don't have one: File › New › File, “App Privacy”. It must be called <code>PrivacyInfo.xcprivacy</code> and belong to the app target. Extensions need their own.</li>
    <li>Under <em>Privacy Accessed API Types</em>, add one entry per category from the email, with the reason code that fits.</li>
    <li>If the email named an SDK, update it to a version that ships a manifest. Most popular SDKs added one in 2024.</li>
    <li>Upload a new build. If anything is still missing, Apple emails you again with the remaining categories.</li>
  </ol>
  <p>The entry for <code>UserDefaults</code> looks like this in the file's source:</p>
  <pre><code>&lt;key&gt;NSPrivacyAccessedAPITypes&lt;/key&gt;
&lt;array&gt;
  &lt;dict&gt;
    &lt;key&gt;NSPrivacyAccessedAPIType&lt;/key&gt;
    &lt;string&gt;NSPrivacyAccessedAPICategoryUserDefaults&lt;/string&gt;
    &lt;key&gt;NSPrivacyAccessedAPITypeReasons&lt;/key&gt;
    &lt;array&gt;&lt;string&gt;CA92.1&lt;/string&gt;&lt;/array&gt;
  &lt;/dict&gt;
&lt;/array&gt;</code></pre>
</section>

<section class="block">
  <h2>Check before you upload</h2>
  <p><code>npx -y shelfready check</code> in your app's repo fails when a target has no privacy manifest, or when a manifest lists a category without a reason code. It also reads the SDKs you depend on and tells you what each one declares, so your App Privacy answers and privacy policy stay in step. It doesn't yet scan your Swift code for the APIs themselves: Apple's email is still the final word on which categories you use.</p>
</section>`,
    sources: [
      ["Describing use of required reason API (Apple)", "https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api"],
      ["Privacy manifest files (Apple)", "https://developer.apple.com/documentation/bundleresources/privacy-manifest-files"],
      ["Apple privacy manifest: required reason codes (.NET MAUI docs)", "https://learn.microsoft.com/dotnet/maui/ios/privacy-manifest"],
    ],
  },
  {
    slug: "app-store-trader-status-eu",
    title: "App Store trader status in the EU: do you need it, and what gets published",
    h1: "EU trader status on the App Store",
    description:
      "Who counts as a trader under the Digital Services Act, what Apple publishes on your App Store page (address, phone, email), how verification works, and what happens if you say you're not a trader.",
    lede: "Since 2024, App Store Connect asks every developer whether they're a “trader” under the EU's Digital Services Act. Say yes, and your address, phone number and email appear on your app's page in all 27 EU countries.",
    body: `
<section class="block">
  <h2>Are you a trader?</h2>
  <p>A trader is anyone acting “for purposes relating to their trade, business, craft or profession”. Apple lists the signs to weigh:</p>
  <ul class="g-steps">
    <li>The app makes money: it's paid, has in-app purchases or subscriptions, or shows ads.</li>
    <li>You advertise or promote products or services to consumers.</li>
    <li>You're registered for VAT.</li>
    <li>You build the app as part of your business or profession.</li>
  </ul>
  <p>A hobbyist with a free app and no intention of making money from it is probably not a trader. A sole trader or company selling an app is. Somewhere in between (a free app that promotes your consulting, say) is a judgement call.</p>
</section>

<section class="block">
  <h2>What Apple publishes</h2>
  <table class="kb plain">
    <thead><tr><th scope="col">You're enrolled as</th><th scope="col">Shown on your EU product pages</th></tr></thead>
    <tbody>
      <tr><th scope="row">Individual</th><td>Address or P.O. box, phone number, email address</td></tr>
      <tr><th scope="row">Organization</th><td>The address from your D-U-N-S number, phone number, email address</td></tr>
    </tbody>
  </table>
  <p>Apple verifies the email and phone with codes, and asks for a current document showing your business name and address. A P.O. box or another alternate address is allowed, but you need a document linking you to it, such as a receipt or bill.</p>
  <p>If you'd rather not publish your home address, use a P.O. box or a business address service. For German developers, keep in mind the Impressum is a separate requirement and needs an address where you can be served documents, which a P.O. box isn't. See <a href="/guides/impressum-ios-app/">the Impressum guide</a>.</p>
</section>

<section class="block">
  <h2>If you say you're not a trader</h2>
  <p>You don't enter any contact details. Instead, EU customers are told that consumer protection rights don't apply to their contracts with you. Choose this only if it's true: it's a legal statement, not a privacy setting.</p>
</section>

<section class="block">
  <h2>Deadlines</h2>
  <p>Trader status has been required to submit updates since 16 October 2024. On 17 February 2025, Apple removed apps without it from the EU App Store until their status was provided and verified. New apps can't be submitted without it.</p>
</section>

<section class="block">
  <h2>Check your listing</h2>
  <p>Paste your App Store link into <a href="/check/">the listing check</a> to see what EU customers see: whether trader details are shown, and whether your support, privacy and Impressum links work. In your repo, <code>shelf checklist</code> includes trader status and, for German traders, the details your pages need.</p>
</section>
${NOT_ADVICE}`,
    sources: [
      ["Manage EU Digital Services Act compliance information (App Store Connect Help)", "https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-compliance-information"],
      ["New requirement for app updates in the European Union (Apple)", "https://developer.apple.com/news?id=yfacfeal"],
      ["Upcoming requirements for app distribution in the EU (Apple)", "https://developer.apple.com/news/?id=a0nevv65"],
    ],
  },
  {
    slug: "impressum-ios-app",
    title: "Impressum for an iOS app: when you need one and what goes in it",
    h1: "Impressum for an iOS app",
    description:
      "When a German developer needs an Impressum for an app (§ 5 DDG), what it must contain, where to put it in the App Store listing and inside the app, and how it differs from EU trader status.",
    lede: "If you offer an app from Germany as a business, it needs an Impressum, just like a website. Missing ones get Abmahnungen (cease-and-desist letters with fees), and app stores are a known target.",
    body: `
<section class="block">
  <h2>Do you need one?</h2>
  <p>The duty comes from § 5 of the Digitale-Dienste-Gesetz (DDG), which replaced the Telemediengesetz (TMG) in 2024. It applies to digital services offered <em>geschäftsmäßig</em>: on a regular basis, usually for money. Apps count as digital services.</p>
  <ul class="g-steps">
    <li><strong>Paid app, in-app purchases or ads:</strong> yes.</li>
    <li><strong>Free app that promotes your business:</strong> very likely yes.</li>
    <li><strong>Free app made purely for private purposes:</strong> no.</li>
  </ul>
  <p>If you've declared yourself a trader in App Store Connect, assume you need an Impressum too.</p>
</section>

<section class="block">
  <h2>What goes in it</h2>
  <ul class="g-steps">
    <li>Your full name (or company name and legal form, plus who represents it).</li>
    <li>An address where you can be served legal documents (<em>ladungsfähige Anschrift</em>). A P.O. box isn't enough here, unlike for Apple's trader details.</li>
    <li>An email address, plus a second quick way to reach you, such as a phone number.</li>
    <li>Register and number, if you're in one (Handelsregister and so on).</li>
    <li>Your VAT ID (USt-IdNr.), if you have one.</li>
    <li>For regulated professions or editorial content, additional details.</li>
  </ul>
  <p>Don't want your home address in it? Some services rent you an address that accepts legal mail for you. Check that their power of attorney covers formal service of documents (<em>förmliche Zustellung</em>) before you rely on one.</p>
</section>

<section class="block">
  <h2>Where it has to be</h2>
  <p>It must be easy to recognise, directly reachable and always available. In practice that means a link labelled “Impressum” (or “Anbieterkennzeichnung”), at most two taps away:</p>
  <ul class="g-steps">
    <li><strong>In the App Store listing:</strong> on the page your Support URL or Marketing URL points to, or one clearly labelled link away from it.</li>
    <li><strong>Inside the app:</strong> a row in Settings or the About screen that opens it.</li>
  </ul>
</section>

<section class="block">
  <h2>Check yours</h2>
  <p><a href="/check/">The listing check</a> follows your listing's support and website links, and the Contact, About and Legal pages they link to, looking for an Impressum. In your repo, <code>shelf pages</code> generates one from <code>shelfready.yaml</code>, and <code>shelf pages --swiftui</code> gives you a <code>LegalView</code> to show it inside the app.</p>
</section>
${NOT_ADVICE}`,
    sources: [
      ["App-Impressum hinterlegen (eRecht24)", "https://www.e-recht24.de/impressum/10176-app-impressum.html"],
      ["Fehlendes Impressum in App Stores wird abgemahnt (eRecht24)", "https://www.e-recht24.de/news/abmahnung/10176-app-stores-fehlendes-impressum-wird-jetzt-abgemahnt.html"],
      ["Impressumspflicht für Unternehmen, § 5 DDG (IHK Dresden)", "https://www.ihk.de/dresden/hauptnavigation/recht-steuern/merkblaetter-von-a-bis-z/impressum--6697212"],
    ],
  },
  {
    slug: "privacy-manifest-vs-app-privacy",
    title: "Privacy manifest vs App Privacy details: what's the difference?",
    h1: "Privacy manifest vs App Privacy",
    description:
      "The privacy manifest (PrivacyInfo.xcprivacy) ships inside your app; the App Privacy details (the “nutrition label”) are answers you type into App Store Connect. How they relate and how to keep them in step.",
    lede: "They describe the same thing, what data your app collects and why, but they live in different places, and Apple doesn't copy one into the other. You have to keep both right.",
    body: `
<section class="block">
  <h2>Side by side</h2>
  <table class="kb plain">
    <thead><tr><th scope="col"></th><th scope="col">Privacy manifest</th><th scope="col">App Privacy details</th></tr></thead>
    <tbody>
      <tr><th scope="row">What it is</th><td><code>PrivacyInfo.xcprivacy</code>, a file in your app and in each SDK</td><td>Answers in App Store Connect › App Privacy</td></tr>
      <tr><th scope="row">Who sees it</th><td>Apple, at upload and review</td><td>Everyone, on your App Store page</td></tr>
      <tr><th scope="row">What it covers</th><td>Collected data, tracking domains, required reason APIs</td><td>Collected data, whether it's linked to the user, whether it's used for tracking</td></tr>
      <tr><th scope="row">How it changes</th><td>With a new build</td><td>Any time, without a new build</td></tr>
    </tbody>
  </table>
  <p>The data types and purposes use the same names in both, so a manifest maps cleanly onto the App Privacy questions.</p>
</section>

<section class="block">
  <h2>App Store Connect doesn't fill it in for you</h2>
  <p>Adding or updating a manifest doesn't change your App Privacy answers. You enter them yourself, and they must include what your SDKs collect, not just your own code. Xcode can combine all the manifests in an archive into a privacy report (in the Organizer, right-click an archive › Generate Privacy Report), which is a good starting point for the answers.</p>
</section>

<section class="block">
  <h2>Keep them in step</h2>
  <p>The usual mistake is adding an SDK, say an analytics or crash reporter, and forgetting to update the App Privacy answers and the privacy policy. Nothing stops you uploading.</p>
  <p><code>npx -y shelfready store</code> reads your app's and SDKs' manifests and writes the App Privacy answers as a file fastlane can upload. <code>shelf check --ci</code> fails the build when a new SDK or data type shows up that your privacy policy and answers don't cover yet. <a href="/sdks/">The SDK pages</a> show what common SDKs declare.</p>
</section>`,
    sources: [
      ["App privacy details on the App Store (Apple)", "https://developer.apple.com/support/app-privacy-on-the-app-store"],
      ["Get started with privacy manifests, WWDC23 (Apple)", "https://developer.apple.com/videos/play/wwdc2023/10060/"],
      ["Privacy manifest files (Apple)", "https://developer.apple.com/documentation/bundleresources/privacy-manifest-files"],
    ],
  },
];

export const GUIDES_CSS = DECODER_CSS + `
.guide { max-width: 46em; }
.guide .block h2 { margin-top: 0; }
.guide pre { background: color-mix(in srgb, var(--kraft) 14%, transparent); border-radius: 8px; padding: 14px 16px; overflow-x: auto; font-size: 0.86rem; line-height: 1.55; }
.guide pre code { background: none; padding: 0; font-size: 1em; line-height: inherit; }
.guide .g-steps { padding-left: 1.2em; }
.guide .g-steps li { margin: 0 0 8px; }
.kb.plain td::before { content: none !important; }
@media (max-width: 640px) { .kb.plain td { grid-column: 1 / -1; color: var(--ink) !important; } }
.guide-sources { font: 500 0.92rem/1.55 var(--sans); color: var(--muted); }
.guide-sources ul { padding-left: 1.1em; }
.guide-list { list-style: none; padding: 0; margin: 24px 0; max-width: 46em; }
.guide-list li { padding: 18px 0; border-bottom: 1px solid var(--rule); }
.guide-list a { font: 650 1.1rem var(--sans); }
.guide-list p { margin: 6px 0 0; color: var(--muted); }
`;

export function writeGuides({ dist, kb, css, esc, header, footer, siteURL }) {
  const page = ({ title, description, canonical, main, jsonld }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · ShelfReady</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${siteURL}${canonical}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${siteURL}${canonical}">
<meta property="og:type" content="article">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ""}
<style>${css}</style>
</head>
<body>
<div class="wrap">
${header}
${main}
${footer}
</div>
</body>
</html>
`;
  const paths = [];
  for (const g of GUIDES) {
    const path = `/guides/${g.slug}/`;
    const main = `<main class="sdk guide">
  <p class="crumb"><a href="/guides/">Guides</a></p>
  <h1 class="sdk-title">${esc(g.h1)}</h1>
  <p class="lede">${esc(g.lede)}</p>
  <p class="basis">Updated ${UPDATED}.</p>
${g.body.replace("<!--decoder-->", g.slug.startsWith("itms-") ? DECODER_SECTION : "")}
  <section class="block guide-sources">
    <h2>Sources</h2>
    <ul>${g.sources.map(([t, u]) => `<li><a href="${esc(u)}">${esc(t)}</a></li>`).join("")}</ul>
    <p>Something wrong or out of date? <a href="${REPO}/issues/new?template=wrong-result.yml&amp;title=${encodeURIComponent(`Guide: ${g.h1}`)}">Tell us</a>.</p>
  </section>
</main>`;
    const script = g.slug.startsWith("itms-")
      ? `<script type="application/json" id="itms-data">${JSON.stringify(decoderData(kb)).replace(/</g, "\\u003c")}</script>\n<script>${DECODER_SCRIPT}</script>`
      : "";
    const jsonld = { "@context": "https://schema.org", "@type": "TechArticle", headline: g.title, description: g.description, dateModified: "2026-12-08", author: { "@type": "Organization", name: "ShelfReady", url: siteURL }, mainEntityOfPage: `${siteURL}${path}` };
    mkdirSync(join(dist, "guides", g.slug), { recursive: true });
    writeFileSync(join(dist, "guides", g.slug, "index.html"), page({ title: g.title, description: g.description, canonical: path, main: main + script, jsonld }));
    paths.push(path);
  }
  const list = GUIDES.map((g) => `<li><a href="/guides/${g.slug}/">${esc(g.h1)}</a><p>${esc(g.description)}</p></li>`).join("\n");
  writeFileSync(
    join(dist, "guides", "index.html"),
    page({
      title: "Guides: getting an iOS app through App Store review in the EU",
      description: "Short answers to the questions that block iOS releases: ITMS-91053, privacy manifests, App Privacy answers, EU trader status and the Impressum.",
      canonical: "/guides/",
      main: `<main class="sdk">
  <h1 class="sdk-title">Guides</h1>
  <p class="lede">Short answers to the things that stop an iOS release, especially for developers in the EU.</p>
  <ul class="guide-list">${list}</ul>
</main>`,
    }),
  );
  return ["/guides/", ...paths];
}
