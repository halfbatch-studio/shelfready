// Names that can't be an app's address: used by us, or likely to be mistaken for us.
export const RESERVED = new Set([
  "abuse", "account", "accounts", "admin", "api", "app", "apps", "assets", "auth", "billing", "blog", "cdn", "check", "customers", "dashboard", "dev", "docs", "email",
  "ftp", "help", "hosted", "legal", "login", "mail", "mcp", "mx", "ns1", "ns2", "pay", "payment", "privacy", "publish", "secure", "security", "shelf", "shelfready",
  "signin", "signup", "smtp", "staging", "static", "status", "support", "test", "webmail", "www",
]);

/** Why a name can't be used, or undefined when it can. */
export function slugProblem(slug) {
  if (!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/.test(slug)) return "Use 2 to 40 lowercase letters, digits or hyphens, starting and ending with a letter or digit.";
  if (slug.startsWith("xn--")) return "Names can't start with xn--.";
  if (RESERVED.has(slug)) return `${slug} is reserved.`;
}
