# Deployment

## AWS EC2 + nginx (static frontend — current)

| Item | Value |
|------|--------|
| Live URL | `http://32.236.167.34` |
| Instance | `i-05c6631959fe38d81` (`cowell-ocr-frontend`) |
| Region | `ap-southeast-2` (Sydney) |
| Account | Fresh Canvas `356468128044` |
| OS / user | Ubuntu / `ubuntu` |
| Web root | `/var/www/cowell-ocr` |
| SG | `launch-wizard-1` (`sg-013b869d18e933e8a`) — SSH 22 + HTTP 80 |
| SSH key | local `~/Downloads/cowell-ocr-ec2.pem` (not in git) |

Redeploy static build:

```bash
export EC2_HOST=32.236.167.34
export EC2_KEY=~/Downloads/cowell-ocr-ec2.pem
export NEXT_PUBLIC_APP_URL=http://32.236.167.34
# Cognito (Fresh Canvas Sydney pool)
export NEXT_PUBLIC_COGNITO_REGION=ap-southeast-2
export NEXT_PUBLIC_COGNITO_USER_POOL_ID=ap-southeast-2_nBS8AFf0j
export NEXT_PUBLIC_COGNITO_CLIENT_ID=6u93vr761pbcg6u00he1hj9vbh
# plus OCR / Sheets NEXT_PUBLIC_* as needed
node scripts/build-aws-static.mjs
./scripts/deploy-ec2.sh
```

After cutover, add this origin everywhere browsers talk to backends:

- Google OAuth **Authorized JavaScript origins**: `http://32.236.167.34`
- sheets-export Lambda `ALLOWED_ORIGINS`: include `http://32.236.167.34`
- OCR: EC2 nginx proxies `/api/` → Sydney Lambda (`infra/nginx-cowell-ocr.conf`).
  Set `NEXT_PUBLIC_OCR_API_BASE_URL=http://32.236.167.34` (same origin) so the
  browser never hits Lambda CORS. Do **not** point the FE at the Lambda URL on HTTP EC2.
- Sheets export (browser-direct): bake `GOOGLE_DRIVE_*`, `GOOGLE_SERVICE_ACCOUNT_JSON`,
  and `NEXT_PUBLIC_GOOGLE_SHEETS_FOLDER_ID` (same shared folder as CloudFront).

### GitHub Actions CI/CD (EC2)

Push to `main` on `JB-Connect-Ltd/cowell-ocr` runs **Deploy EC2 (nginx)** (`.github/workflows/deploy-ec2.yml`).

Required repository secrets:

| Secret | Value |
|--------|--------|
| `EC2_HOST` | `32.236.167.34` |
| `EC2_USER` | `ubuntu` |
| `EC2_SSH_PRIVATE_KEY` | contents of `cowell-ocr-ec2.pem` |
| `NEXT_PUBLIC_APP_URL` | `http://32.236.167.34` |
| `NEXT_PUBLIC_COGNITO_REGION` | `ap-southeast-2` |
| `NEXT_PUBLIC_COGNITO_USER_POOL_ID` | `ap-southeast-2_nBS8AFf0j` |
| `NEXT_PUBLIC_COGNITO_CLIENT_ID` | `6u93vr761pbcg6u00he1hj9vbh` |
| `NEXT_PUBLIC_OCR_API_BASE_URL` | `http://32.236.167.34` (nginx → Sydney Lambda) |
| `GOOGLE_DRIVE_CLIENT_ID` / `SECRET` / `REFRESH_TOKEN` | Same as old CloudFront prod |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Same as old CloudFront prod |
| `NEXT_PUBLIC_GOOGLE_SHEETS_FOLDER_ID` | Shared Drive root folder ID (CloudFront prod) |
| `GOOGLE_DRIVE_SHARE_WITH` | Emails that get writer access on new sheets |
| `NEXT_PUBLIC_OCR_API_ENABLED` | `true` |

Optional (same names as before): Sheets / Drive / Identity Pool / Google client IDs.

Manual redeploy: Actions → **Deploy EC2 (nginx)** → Run workflow.

Legacy **Deploy AWS (S3 + CloudFront)** and **Deploy Production** (Vercel) are `workflow_dispatch` only.

## AWS S3 + CloudFront (static frontend — previous)

Live URL (after deploy): `https://d1xs8fe440jh05.cloudfront.net`

### Required GitHub Actions secrets

| Secret | Example |
|--------|---------|
| `AWS_ACCESS_KEY_ID` | IAM access key |
| `AWS_SECRET_ACCESS_KEY` | IAM secret |
| `AWS_REGION` | `ap-northeast-1` |
| `S3_BUCKET_NAME` | `cowell-ocr-frontend` |
| `CLOUDFRONT_DISTRIBUTION_ID` | `E310HKOK8I8549` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | OAuth Web client ID (unused — export uses the service account) |
| `NEXT_PUBLIC_COGNITO_REGION` | `ap-southeast-2` (EC2) / `ap-northeast-1` (legacy) |
| `NEXT_PUBLIC_COGNITO_USER_POOL_ID` | Cognito User Pool ID (`ap-southeast-2_nBS8AFf0j` on EC2) |
| `NEXT_PUBLIC_COGNITO_CLIENT_ID` | Cognito App Client ID (`6u93vr761pbcg6u00he1hj9vbh` on EC2) |
| `NEXT_PUBLIC_COGNITO_IDENTITY_POOL_ID` | Cognito Identity Pool (user admin; optional for login) |
| `NEXT_PUBLIC_OCR_API_BASE_URL` | `https://….lambda-url.ap-northeast-1.on.aws` |
| `NEXT_PUBLIC_OCR_API_ENABLED` | `true` (live OCR) or `false` (demo fallback) |
| `NEXT_PUBLIC_APP_URL` | `https://d1xs8fe440jh05.cloudfront.net` (optional) |

Push to `main` runs **Deploy AWS (S3 + CloudFront)**.

> Static frontend: Cognito auth and remote Lambda OCR. Sheets export runs via
> the sheets-export Lambda Function URL (`NEXT_PUBLIC_SHEETS_API_BASE_URL`) —
> see `docs/GOOGLE_SHEETS.md`. Without it, export falls back to CSV download.

### CloudFront checklist

1. **Default root object** = `index.html` (Settings → Edit)
2. Cache policy must forward query strings (the app uses `?v=<build-id>` for
   route payload cache busting).
3. HTML, `index.txt`, and other route payloads must honor the origin
   `Cache-Control: no-cache,no-store,must-revalidate`. Only hashed
   `/_next/static/*` assets should use immutable one-year caching.
4. Configure custom error responses for static routes only if they preserve
   the requested directory's `index.html`; do not rewrite missing JS chunks to
   HTML.
5. Google OAuth **Authorized JavaScript origins** add:
   `https://d1xs8fe440jh05.cloudfront.net`

## GitHub Pages (UI preview)

1. Open **Settings → Pages → Build and deployment**
2. Under **Source**, select **GitHub Actions**
3. Use existing `pages.yml` (“Deploy GitHub Pages”)

Live: `https://mdalamin706688.github.io/cowell-ocr/`

## Full production (Vercel / Amplify — real OCR API)

Needed for server-side Gemini OCR. S3 + CloudFront cannot host `/api/ocr`.

See previous Vercel secrets (`GEMINI_API_KEY`, auth, etc.) in `deploy.yml`.

## Local development

```bash
npm install
cp .env.example apps/web/.env.local
npm run dev
```
