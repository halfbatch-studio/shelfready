// The hosted-version waitlist on the home page: a demand test before anything is built.
// The form posts to /api/waitlist (worker.mjs). It works without JavaScript; with it, it answers in place.
const REPO = "https://github.com/halfbatch-studio/shelfready";

export const HOSTED_CSS = `
.hosted { display: grid; gap: 32px; align-items: start; }
@media (min-width: 900px) { .hosted { grid-template-columns: 1fr 1.1fr; gap: 64px; } }
.hosted .not-yet { font: 650 0.95rem var(--sans); color: var(--kraft-deep); margin: 0 0 10px; }
.hosted ul.does { margin: 0 0 16px; padding-left: 1.1em; color: var(--muted); }
.hosted ul.does li { margin: 0 0 6px; }
.waitlist { background: var(--slip); border-radius: 6px; box-shadow: 0 1px 0 var(--rule), 0 18px 40px -24px rgba(28, 39, 64, 0.45); padding: 22px; min-width: 0; }
.waitlist label, .waitlist legend { display: block; font: 650 0.95rem var(--sans); margin: 0 0 8px; }
.waitlist fieldset { border: 0; padding: 0; margin: 18px 0; }
.waitlist .choices { display: flex; flex-wrap: wrap; gap: 8px; }
.waitlist .choices label { font-weight: 500; margin: 0; display: inline-flex; gap: 6px; align-items: center; border: 1px solid var(--rule); border-radius: 999px; padding: 6px 12px; cursor: pointer; }
.waitlist .choices input:checked + span { font-weight: 700; }
.waitlist .choices label:has(input:checked) { border-color: var(--ink); }
.waitlist input[type=email], .waitlist textarea { width: 100%; box-sizing: border-box; font: 500 1rem var(--sans); color: var(--ink); background: var(--slip); border: 2px solid var(--ink); border-radius: 6px; padding: 10px 12px; }
.waitlist textarea { min-height: 70px; resize: vertical; }
.waitlist .consent { display: flex; gap: 10px; align-items: flex-start; font: 500 0.92rem/1.45 var(--sans); margin: 18px 0; }
.waitlist .consent input { margin-top: 3px; }
.waitlist button { font: 700 1rem var(--sans); color: var(--slip); background: var(--ink); border: 2px solid var(--ink); border-radius: 6px; padding: 12px 20px; cursor: pointer; }
.waitlist button:disabled { opacity: 0.6; cursor: progress; }
.waitlist .fine { font: 500 0.85rem/1.45 var(--sans); color: var(--muted); margin: 14px 0 0; }
.waitlist .hp { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
.waitlist-status { font: 650 1rem var(--sans); margin: 12px 0 0; min-height: 1.4em; }
.waitlist-status.error { color: var(--alarm); }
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
          <p class="intro">It only gets built if enough developers want it. Tell us, and what it would be worth to you.</p>
          <p class="ideas-cta">Something else you'd want, like another store or a new check? <a href="${REPO}/discussions/categories/ideas">Suggest it or vote on GitHub</a>.</p>
        </div>
        <form class="waitlist" id="waitlist" action="/api/waitlist" method="post">
          <label for="wl-email">Email</label>
          <input id="wl-email" name="email" type="email" autocomplete="email" required placeholder="you@example.com">
          <fieldset>
            <legend>What would you pay per app, per month?</legend>
            <div class="choices">
              <label><input type="radio" name="price" value="free-only"><span>Only if free</span></label>
              <label><input type="radio" name="price" value="3"><span>€3</span></label>
              <label><input type="radio" name="price" value="5"><span>€5</span></label>
              <label><input type="radio" name="price" value="10"><span>€10 or more</span></label>
              <label><input type="radio" name="price" value="company"><span>My company would pay</span></label>
            </div>
          </fieldset>
          <label for="wl-note">What would make it worth it? <span style="font-weight:500;color:var(--muted)">(optional)</span></label>
          <textarea id="wl-note" name="note" maxlength="500"></textarea>
          <div class="hp" aria-hidden="true"><label for="wl-website">Leave this empty</label><input id="wl-website" name="website" tabindex="-1" autocomplete="off"></div>
          <label class="consent"><input type="checkbox" name="consent" value="yes" required><span>Email me once when hosted ShelfReady is ready. Nothing else, and you can ask us to delete your address at any time.</span></label>
          <button type="submit">Join the waitlist</button>
          <p class="waitlist-status" id="waitlist-status" role="status" aria-live="polite"></p>
          <p class="fine">We keep your address, price answer and note on Cloudflare until we send that email or drop the idea. <a href="https://halfbatch.studio/privacy/#shelfready">Privacy</a>.</p>
        </form>
      </div>
    </section>`;

export const HOSTED_SCRIPT = `
(() => {
  const form = document.getElementById("waitlist");
  if (!form) return;
  const status = document.getElementById("waitlist-status");
  const say = (t, err) => { status.textContent = t; status.classList.toggle("error", !!err); };
  const q = new URLSearchParams(location.search);
  if (q.has("joined")) say("You're on the list. Thank you.");
  if (q.get("waitlist-error")) say(q.get("waitlist-error"), true);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    say("");
    try {
      const body = Object.fromEntries(new FormData(form));
      const res = await fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "That didn't work. Try again in a minute.");
      form.reset();
      say("You're on the list. Thank you.");
    } catch (err) {
      say(err.message, true);
    } finally {
      button.disabled = false;
    }
  });
})();
`;
