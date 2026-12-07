// The hosted-version poll on the home page: a demand test before anything is built, with no email collected.
// The form posts to /api/poll (worker.mjs). It works without JavaScript; with it, it answers in place.
const REPO = "https://github.com/halfbatch-studio/shelfready";

export const HOSTED_CSS = `
.hosted { display: grid; gap: 32px; align-items: start; }
@media (min-width: 900px) { .hosted { grid-template-columns: 1fr 1.1fr; gap: 64px; } }
.hosted .not-yet { font: 650 0.95rem var(--sans); color: var(--kraft-deep); margin: 0 0 10px; }
.hosted ul.does { margin: 0 0 16px; padding-left: 1.1em; color: var(--muted); }
.hosted ul.does li { margin: 0 0 6px; }
.poll-card { background: var(--slip); border-radius: 6px; box-shadow: 0 1px 0 var(--rule), 0 18px 40px -24px rgba(28, 39, 64, 0.45); padding: 22px; min-width: 0; }
.poll-card label, .poll-card legend { display: block; font: 650 0.95rem var(--sans); margin: 0 0 8px; }
.poll-card fieldset { border: 0; padding: 0; margin: 18px 0; }
.poll-card .choices { display: flex; flex-wrap: wrap; gap: 8px; }
.poll-card .choices label { font-weight: 500; margin: 0; display: inline-flex; gap: 6px; align-items: center; border: 1px solid var(--rule); border-radius: 999px; padding: 6px 12px; cursor: pointer; }
.poll-card .choices input:checked + span { font-weight: 700; }
.poll-card .choices label:has(input:checked) { border-color: var(--ink); }
.poll-card button { font: 700 1rem var(--sans); color: var(--slip); background: var(--ink); border: 2px solid var(--ink); border-radius: 6px; padding: 12px 20px; cursor: pointer; }
.poll-card button:disabled { opacity: 0.6; cursor: progress; }
.poll-card .fine { font: 500 0.85rem/1.45 var(--sans); color: var(--muted); margin: 14px 0 0; }
.poll-card .hp { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
.poll-status-line { font: 650 1rem var(--sans); margin: 12px 0 0; min-height: 1.4em; }
.poll-status-line.error { color: var(--alarm); }
.ideas-cta { font: 500 0.95rem/1.55 var(--sans); color: var(--muted); margin: 20px 0 0; }
`;

export const HOSTED_SECTION = `
    <section class="block" id="hosted">
      <div class="hosted">
        <div>
          <p class="not-yet">Not built yet</p>
          <h2>Hosted ShelfReady</h2>
          <p class="intro">The CLI is free and stays free. A hosted version would do the parts you'd rather not run yourself:</p>
          <ul class="does">
            <li>Your privacy policy, support page and Impressum, hosted on your own domain and kept in step with your app.</li>
            <li>A daily check of your live listing, with an email when something breaks or a rule changes.</li>
            <li>A contact form for your support page, so your email address isn't on the web.</li>
          </ul>
          <p class="intro">It only gets built if enough developers want it. Two quick questions, no email needed.</p>
          <p class="ideas-cta">Want to hear when it ships? <a href="${REPO}">Watch the repo on GitHub</a> (Watch › Custom › Releases). Another idea? <a href="${REPO}/discussions/categories/ideas">Suggest it or vote</a>.</p>
        </div>
        <form class="poll-card" id="poll" action="/api/poll" method="post">
          <fieldset>
            <legend>What would hosted ShelfReady be worth to you, per app, per month?</legend>
            <div class="choices">
              <label><input type="radio" name="price" value="free-only"><span>Only if free</span></label>
              <label><input type="radio" name="price" value="eur3"><span>€3</span></label>
              <label><input type="radio" name="price" value="eur5"><span>€5</span></label>
              <label><input type="radio" name="price" value="eur10"><span>€10 or more</span></label>
              <label><input type="radio" name="price" value="company"><span>My company would pay</span></label>
            </div>
          </fieldset>
          <fieldset>
            <legend>Which store should ShelfReady support next?</legend>
            <div class="choices">
              <label><input type="radio" name="next" value="google-play"><span>Google Play</span></label>
              <label><input type="radio" name="next" value="mac-app-store"><span>Mac App Store</span></label>
              <label><input type="radio" name="next" value="web"><span>Web apps</span></label>
              <label><input type="radio" name="next" value="cross-platform"><span>Flutter / React Native</span></label>
              <label><input type="radio" name="next" value="chrome"><span>Chrome Web Store</span></label>
              <label><input type="radio" name="next" value="nothing"><span>iOS is enough</span></label>
            </div>
          </fieldset>
          <div class="hp" aria-hidden="true"><label for="poll-website">Leave this empty</label><input id="poll-website" name="website" tabindex="-1" autocomplete="off"></div>
          <button type="submit">Send answers</button>
          <p class="poll-status-line" id="poll-status" role="status" aria-live="polite"></p>
          <p class="fine">Only the two options you pick are counted. No email, nothing about you. Also from the terminal: <code>shelf feedback</code>.</p>
        </form>
      </div>
    </section>`;

export const HOSTED_SCRIPT = `
(() => {
  const form = document.getElementById("poll");
  if (!form) return;
  const status = document.getElementById("poll-status");
  const say = (t, err) => { status.textContent = t; status.classList.toggle("error", !!err); };
  const q = new URLSearchParams(location.search);
  if (q.has("answered")) say("Thanks, counted.");
  if (q.get("poll-error")) say(q.get("poll-error"), true);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    say("");
    try {
      const body = Object.fromEntries(new FormData(form));
      const res = await fetch("/api/poll", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "That didn't work. Try again in a minute.");
      form.reset();
      say("Thanks, counted.");
    } catch (err) {
      say(err.message, true);
    } finally {
      button.disabled = false;
    }
  });
})();
`;
