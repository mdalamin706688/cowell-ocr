#!/usr/bin/env node
/**
 * Static export for AWS S3 + CloudFront (domain root, no /cowell-ocr basePath).
 * Same UI preview mode as GitHub Pages — no server API routes.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  copyFileSync,
  readdirSync,
} from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const web = join(root, "apps/web");
const appDir = join(web, "src/app");
const backupDir = join(web, ".aws-build-backup");

const moves = [
  { from: join(appDir, "api"), to: join(backupDir, "api") },
  { from: join(web, "src/middleware.ts"), to: join(backupDir, "middleware.ts") },
];

const pageBackups = [
  { from: join(appDir, "page.tsx"), to: join(backupDir, "page.tsx") },
];

function restore() {
  for (const { from, to } of pageBackups) {
    if (existsSync(to)) writeFileSync(from, readFileSync(to, "utf8"));
  }
  if (!existsSync(backupDir)) return;
  for (const { from, to } of moves) {
    if (existsSync(to)) {
      if (existsSync(from)) rmSync(from, { recursive: true, force: true });
      renameSync(to, from);
    }
  }
  rmSync(backupDir, { recursive: true, force: true });
}

try {
  restore();
  mkdirSync(backupDir, { recursive: true });

  for (const { from, to } of pageBackups) {
    if (existsSync(from)) writeFileSync(to, readFileSync(from, "utf8"));
  }

  for (const { from, to } of moves) {
    if (existsSync(from)) {
      mkdirSync(dirname(to), { recursive: true });
      renameSync(from, to);
    }
  }

  writeFileSync(
    join(appDir, "page.tsx"),
    `"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { versionedAppRoute } from "@/lib/route-version";

export default function HomePage() {
  const router = useRouter();
  useEffect(() => {
    const session = document.cookie.includes("cowell_session=");
    router.replace(versionedAppRoute(session ? "/dashboard/" : "/login/"));
  }, [router]);
  return null;
}
`
  );

  execSync("npm run build --workspace=apps/web", {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      AWS_STATIC: "true",
      GITHUB_PAGES: "false",
      NEXT_PUBLIC_BASE_PATH: "",
      NEXT_PUBLIC_STATIC_PREVIEW: "true",
      NEXT_PUBLIC_PREFILL_LOGIN: "true",
      NEXT_PUBLIC_DEV_LOGIN_EMAIL: process.env.DEMO_LOGIN_EMAIL ?? "admin@cowell.local",
      NEXT_PUBLIC_DEV_LOGIN_PASSWORD: process.env.DEMO_LOGIN_PASSWORD ?? "change-me",
      NEXT_PUBLIC_GOOGLE_CLIENT_ID: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "",
      NEXT_PUBLIC_GOOGLE_SHEETS_FOLDER_ID: process.env.NEXT_PUBLIC_GOOGLE_SHEETS_FOLDER_ID ?? "",
      // Browser-direct Drive export (static EC2) — must be baked or UI falls back to CSV
      NEXT_PUBLIC_GOOGLE_DRIVE_CLIENT_ID:
        process.env.NEXT_PUBLIC_GOOGLE_DRIVE_CLIENT_ID ||
        process.env.GOOGLE_DRIVE_CLIENT_ID ||
        "",
      NEXT_PUBLIC_GOOGLE_DRIVE_CLIENT_SECRET:
        process.env.NEXT_PUBLIC_GOOGLE_DRIVE_CLIENT_SECRET ||
        process.env.GOOGLE_DRIVE_CLIENT_SECRET ||
        "",
      NEXT_PUBLIC_GOOGLE_DRIVE_REFRESH_TOKEN:
        process.env.NEXT_PUBLIC_GOOGLE_DRIVE_REFRESH_TOKEN ||
        process.env.GOOGLE_DRIVE_REFRESH_TOKEN ||
        "",
      NEXT_PUBLIC_GOOGLE_DRIVE_SHARE_WITH:
        process.env.NEXT_PUBLIC_GOOGLE_DRIVE_SHARE_WITH ||
        process.env.GOOGLE_DRIVE_SHARE_WITH ||
        "",
      NEXT_PUBLIC_GOOGLE_SERVICE_ACCOUNT_JSON:
        process.env.NEXT_PUBLIC_GOOGLE_SERVICE_ACCOUNT_JSON ||
        process.env.GOOGLE_SERVICE_ACCOUNT_JSON ||
        "",
      NEXT_PUBLIC_COGNITO_REGION: process.env.NEXT_PUBLIC_COGNITO_REGION ?? "ap-southeast-2",
      NEXT_PUBLIC_COGNITO_USER_POOL_ID: process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID ?? "",
      NEXT_PUBLIC_COGNITO_CLIENT_ID: process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID ?? "",
      NEXT_PUBLIC_COGNITO_IDENTITY_POOL_ID: process.env.NEXT_PUBLIC_COGNITO_IDENTITY_POOL_ID ?? "",
      // EC2 nginx proxies /api → Lambda. Never bake a Function URL into the
      // browser bundle (CORS + EC2 IPv6 breakage). Ignore lambda-url secrets.
      NEXT_PUBLIC_OCR_API_BASE_URL: (() => {
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://32.236.167.34";
        const raw = (process.env.NEXT_PUBLIC_OCR_API_BASE_URL || "").trim();
        if (!raw || /lambda-url|\.on\.aws/i.test(raw)) return appUrl;
        return raw.replace(/\/$/, "");
      })(),
      // Empty GitHub secret must not disable OCR — only explicit "false" does
      NEXT_PUBLIC_OCR_API_ENABLED:
        process.env.NEXT_PUBLIC_OCR_API_ENABLED === "false" ? "false" : "true",
      NEXT_PUBLIC_APP_URL:
        process.env.NEXT_PUBLIC_APP_URL ?? "http://32.236.167.34",
      NEXT_PUBLIC_APP_BUILD_ID:
        process.env.GITHUB_SHA ?? process.env.NEXT_PUBLIC_APP_BUILD_ID ?? "local",
    },
  });

  // Fail loud if Sheets would silently degrade to CSV on the static host.
  const outJs = join(web, "out/_next/static/chunks");
  if (existsSync(outJs)) {
    const stack = [outJs];
    let blob = "";
    while (stack.length) {
      const dir = stack.pop();
      for (const name of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, name.name);
        if (name.isDirectory()) stack.push(p);
        else if (name.name.endsWith(".js")) {
          blob += readFileSync(p, "utf8");
          if (blob.length > 8 * 1024 * 1024) break;
        }
      }
      if (blob.length > 8 * 1024 * 1024) break;
    }
    if (!/GOCSPX-|apps\.googleusercontent\.com/.test(blob)) {
      throw new Error(
        "Static build missing Google Drive credentials — export would be CSV only. Set GOOGLE_DRIVE_CLIENT_ID/SECRET/REFRESH_TOKEN (and optional GOOGLE_SERVICE_ACCOUNT_JSON, NEXT_PUBLIC_GOOGLE_SHEETS_FOLDER_ID)."
      );
    }
    console.log("Drive credentials present in static bundle ✓");
  }

  console.log("AWS static export ready:", join(web, "out"));

  const faviconSvg = join(web, "public/favicon.svg");
  const faviconOut = join(web, "out/favicon.ico");
  if (existsSync(faviconSvg)) {
    copyFileSync(faviconSvg, faviconOut);
  }
} finally {
  restore();
}
