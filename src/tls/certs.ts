import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { DataPaths } from "../config/paths.js";
import { lanAddresses } from "../process/platform.js";

export interface TlsMaterial {
  key?: Buffer;
  cert?: Buffer;
  pfx?: Buffer;
  passphrase?: string;
}

const PFX_PASSPHRASE = "local-manager";

export function loadTlsMaterial(paths: DataPaths): TlsMaterial | undefined {
  if (fs.existsSync(paths.keyPem) && fs.existsSync(paths.certPem)) {
    return {
      key: fs.readFileSync(paths.keyPem),
      cert: fs.readFileSync(paths.certPem),
    };
  }
  if (fs.existsSync(paths.certPfx)) {
    return {
      pfx: fs.readFileSync(paths.certPfx),
      passphrase: PFX_PASSPHRASE,
    };
  }
  return undefined;
}

export function ensureCertificates(paths: DataPaths): TlsMaterial {
  const existing = loadTlsMaterial(paths);
  if (existing) return existing;
  fs.mkdirSync(paths.tlsDir, { recursive: true });
  const openssl = findOpenSsl();
  if (openssl) {
    generateOpenSslPem(paths, openssl);
  } else if (process.platform === "win32") {
    generateWindowsPfx(paths);
  } else {
    generateOpenSslPem(paths, "openssl");
  }
  const created = loadTlsMaterial(paths);
  if (!created) throw new Error("Failed to generate a local TLS certificate.");
  return created;
}

function sanList(): string[] {
  const names = new Set<string>(["localhost", os.hostname(), "127.0.0.1"]);
  for (const ip of lanAddresses()) names.add(ip);
  return [...names];
}

function findOpenSsl(): string | undefined {
  const candidates = [
    "openssl",
    "C:\\Program Files\\Git\\usr\\bin\\openssl.exe",
    "C:\\Program Files\\OpenSSL-Win64\\bin\\openssl.exe",
  ];
  for (const candidate of candidates) {
    const result = spawnSync(candidate, ["version"], { encoding: "utf8" });
    if (result.status === 0) return candidate;
  }
  return undefined;
}

function generateOpenSslPem(paths: DataPaths, opensslBin = "openssl"): void {
  const san = sanList()
    .map((name) => (/^\d+\.\d+\.\d+\.\d+$/.test(name) ? `IP:${name}` : `DNS:${name}`))
    .join(",");
  const result = spawnSync(
    opensslBin,
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-sha256",
      "-days",
      "3650",
      "-nodes",
      "-keyout",
      paths.keyPem,
      "-out",
      paths.certPem,
      "-subj",
      "/CN=self-hosted-app-manager",
      "-addext",
      `subjectAltName=${san}`,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`OpenSSL certificate generation failed: ${result.stderr || result.stdout}`);
  }
  fs.copyFileSync(paths.certPem, paths.certCer);
}

function generateWindowsPfx(paths: DataPaths): void {
  const dns = sanList().filter((name) => !/^\d+\.\d+\.\d+\.\d+$/.test(name));
  const ips = sanList().filter((name) => /^\d+\.\d+\.\d+\.\d+$/.test(name));
  const dnsArg = dns.map((name) => `'${name.replace(/'/g, "''")}'`).join(",");
  const ipArg = ips.map((ip) => `'${ip}'`).join(",");
  const script = `
$ErrorActionPreference = 'Stop'
$dns = @(${dnsArg})
$ips = @(${ipArg})
$names = @($dns + $ips)
$cert = New-SelfSignedCertificate -Subject 'CN=self-hosted-app-manager' -DnsName $dns -CertStoreLocation 'Cert:\\CurrentUser\\My' -KeyExportPolicy Exportable -KeySpec KeyExchange -HashAlgorithm SHA256 -NotAfter (Get-Date).AddYears(10) -TextExtension @("2.5.29.17={text}DNS=$($dns -join '&DNS=')&IPAddress=$($ips -join '&IPAddress=')")
$pwd = ConvertTo-SecureString -String '${PFX_PASSPHRASE}' -Force -AsPlainText
Export-PfxCertificate -Cert $cert -FilePath '${paths.certPfx.replace(/'/g, "''")}' -Password $pwd | Out-Null
Export-Certificate -Cert $cert -FilePath '${paths.certCer.replace(/'/g, "''")}' | Out-Null
Remove-Item -Path ("Cert:\\CurrentUser\\My\\" + $cert.Thumbprint) -Force
`;
  const result = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script], {
    encoding: "utf8",
  });
  if (result.status !== 0 || !fs.existsSync(paths.certPfx)) {
    const openssl = findOpenSsl();
    if (openssl) {
      generateOpenSslPem(paths, openssl);
      return;
    }
    throw new Error(`Windows certificate generation failed: ${result.stderr || result.stdout}`);
  }
}

export function publicCertPath(paths: DataPaths): string | undefined {
  if (fs.existsSync(paths.certCer)) return paths.certCer;
  if (fs.existsSync(paths.certPem)) return paths.certPem;
  return undefined;
}

export function regenerateCertificates(paths: DataPaths): TlsMaterial {
  for (const file of [paths.certPem, paths.keyPem, paths.certPfx, paths.certCer]) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
  return ensureCertificates(paths);
}

export function tlsDirHint(paths: DataPaths): string {
  return path.resolve(paths.tlsDir);
}
