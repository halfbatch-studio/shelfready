#!/usr/bin/env node
// Manage app addresses during the beta, from your own machine (uses your wrangler login).
//   npm run app -- invite kipple      create kipple.shelfready.dev and print its token, once
//   npm run app -- rotate kipple      replace a lost or leaked token
//   npm run app -- suspend kipple     take the pages offline, keep everything
//   npm run app -- resume kipple
//   npm run app -- remove kipple      delete the pages and every version for good; the address stays reserved
//   npm run app -- list
// Add --local to work on the local database that `npm run dev` uses.
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { slugProblem } from "../slugs.mjs";

const args = process.argv.slice(2);
const where = args.includes("--local") ? ["--local", "--env=local"] : ["--remote", "--env="];
const [action, slug] = args.filter((a) => a !== "--local");
const die = (message) => {
  console.error(message);
  process.exit(1);
};

/** Slugs and hashes are the only values put into SQL, and both are checked to be plain [a-z0-9-]. */
function sql(command) {
  const r = spawnSync("npx", ["wrangler", "d1", "execute", "shelfready-pages", ...where, "--json", "--command", command], {
    cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  });
  if (r.status !== 0) die(/UNIQUE/.test(r.stdout + r.stderr) ? `${slug} is already taken. To replace its token: npm run app -- rotate ${slug}` : r.stderr || r.stdout);
  return JSON.parse(r.stdout.slice(r.stdout.indexOf("["))).at(-1).results;
}

const newToken = () => {
  const token = `shelf_${randomBytes(24).toString("base64url")}`;
  return { token, hash: createHash("sha256").update(token).digest("hex") };
};
const address = where[0] === "--local" ? `http://${slug}.localhost:8787/` : `https://${slug}.shelfready.dev/`;
const show = (token) => console.log(`${address}\n\nToken, shown only once:\n  ${token}\n\nThe developer sets it as SHELFREADY_TOKEN and runs: shelf publish --hosted`);
const changed = (rows) => rows.length || die(`No active or suspended app called ${slug}.`);

if (action === "list") {
  console.table(sql("SELECT a.slug, a.status, a.current_version AS version, v.app_name AS app, v.published_at AS published FROM apps a LEFT JOIN versions v ON v.slug = a.slug AND v.version = a.current_version ORDER BY a.created_at"));
} else if (["invite", "rotate", "suspend", "resume", "remove"].includes(action)) {
  const problem = slug ? slugProblem(slug) : "Give the app's name, for example: npm run app -- invite kipple";
  if (problem) die(problem);
  if (action === "invite") {
    const { token, hash } = newToken();
    sql(`INSERT INTO apps (slug, token_hash) VALUES ('${slug}', '${hash}')`);
    show(token);
  } else if (action === "rotate") {
    const { token, hash } = newToken();
    changed(sql(`UPDATE apps SET token_hash = '${hash}' WHERE slug = '${slug}' AND status != 'removed' RETURNING slug`));
    show(token);
  } else if (action === "remove") {
    changed(sql(`SELECT slug FROM apps WHERE slug = '${slug}' AND status != 'removed'`));
    sql(`DELETE FROM pages WHERE slug = '${slug}'; DELETE FROM versions WHERE slug = '${slug}'; UPDATE apps SET status = 'removed', token_hash = NULL, current_version = 0 WHERE slug = '${slug}'`);
    console.log(`${slug}: pages and versions deleted.`);
  } else {
    changed(sql(`UPDATE apps SET status = '${action === "suspend" ? "suspended" : "active"}' WHERE slug = '${slug}' AND status != 'removed' RETURNING slug`));
    console.log(`${slug}: ${action === "suspend" ? "offline" : "online again"}.`);
  }
} else die("Use: npm run app -- invite|rotate|suspend|resume|remove <name>, or list");
