const ANSI_RE = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const URL_RE = /https?:\/\/(?:\[[0-9a-fA-F:.]+\]|[A-Za-z0-9.-]+)(?::\d{1,5})?(?:\/[^\s"'<>`]*)?/g;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const WILDCARD_HOSTS = new Set(["0.0.0.0", "[::]"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isLocalHost(hostname: string): boolean {
  return WILDCARD_HOSTS.has(hostname) || LOOPBACK_HOSTS.has(hostname);
}

function looksLikeAppUrl(url: URL): boolean {
  return Boolean(url.port) || isLocalHost(url.hostname) || IPV4_RE.test(url.hostname) || url.hostname.startsWith("[");
}

function candidates(text: string): URL[] {
  const found: URL[] = [];
  for (const match of text.match(URL_RE) || []) {
    try {
      const url = new URL(match.replace(/[.,;:)\]]+$/, ""));
      if (looksLikeAppUrl(url)) found.push(url);
    } catch {
      continue;
    }
  }
  return found;
}

export function detectSiteUrl(logs: string): string | undefined {
  const text = logs.replace(ANSI_RE, "");
  const lastStart = text.lastIndexOf("] start ");
  const scopes = lastStart > 0 ? [text.slice(lastStart), text] : [text];
  for (const scope of scopes) {
    const urls = candidates(scope);
    if (!urls.length) continue;
    const local = urls.find((url) => isLocalHost(url.hostname));
    return (local || urls[0]).href;
  }
  return undefined;
}

export function resolveSiteUrl(siteUrl: string, browsingHost?: string): string {
  const url = new URL(siteUrl);
  let host = "";
  try {
    host = browsingHost ? new URL(`http://${browsingHost}`).hostname : "";
  } catch {
    host = "";
  }
  if (WILDCARD_HOSTS.has(url.hostname)) {
    url.hostname = host && !WILDCARD_HOSTS.has(host) ? host : "localhost";
  } else if (LOOPBACK_HOSTS.has(url.hostname) && host && !isLocalHost(host)) {
    url.hostname = host;
  }
  return url.href;
}
