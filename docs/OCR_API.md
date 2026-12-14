# Backend OCR API

Live docs (Sydney production): https://7kiffld346j5xnj2vpgblswdzq0dxxqv.lambda-url.ap-southeast-2.on.aws/docs

Legacy Tokyo: https://4gzkbzzubqjzwcx7mf3xcjpb7i0rdssf.lambda-url.ap-northeast-1.on.aws/docs

## Frontend wiring

When `NEXT_PUBLIC_OCR_API_BASE_URL` is set **and** `NEXT_PUBLIC_OCR_API_ENABLED=true`, the FE calls:

`POST {base}/api/ocr` as `multipart/form-data`

| Field | Value |
|-------|--------|
| `survey_files` | one or more files |
| `instructions` | OCR prompt (optional) |

Response snake_case rows are mapped to FE `OcrRow` (camelCase), including `symbol` → `symbol` and `fixture_type` → `fixtureType`.

Usage fields mapped into `OcrResult.usage`:

| API | FE |
|-----|----|
| `processing_time_sec` | `usage.elapsedMs` |
| `estimated_cost_usd` | `usage.costUsd` / `usage.costJpy` |
| `token_usage` | `usage.totalTokens` |

If `NEXT_PUBLIC_OCR_API_ENABLED` is `false`, static FE uses **demo OCR**.

Lambda Function URLs reject request bodies over **~6MB**. Oversized PDFs are rendered to sharp page JPEGs (1600px) and sent in several OCR requests of at most 4 pages. Results are merged. The source PDF is unchanged for Drive 元ファイル.

Auth: when Cognito is configured on the FE, requests send:

`Authorization: Bearer <accessToken>`

(Cognito **access** token from the signed-in session — not the Google Drive token, not the ID token.)

Backend OpenAPI: `/api/ocr` uses `HTTPBearer`. Production requires a valid Cognito Bearer token when Cognito is configured; local BE without Cognito may skip auth.

## Env

```text
NEXT_PUBLIC_OCR_API_BASE_URL=https://7kiffld346j5xnj2vpgblswdzq0dxxqv.lambda-url.ap-southeast-2.on.aws
NEXT_PUBLIC_OCR_API_ENABLED=true
```

Backend CORS must allow the FE origin (e.g. `http://32.236.167.34`). CloudFront alone is not enough for the EC2 host.

**EC2 workaround (preferred):** nginx proxies `/api/` to the Sydney Lambda and the FE uses
`NEXT_PUBLIC_OCR_API_BASE_URL=http://32.236.167.34` (see `infra/nginx-cowell-ocr.conf`).
Same-origin calls skip browser CORS.

Set `NEXT_PUBLIC_OCR_API_ENABLED=false` to force demo data again.
