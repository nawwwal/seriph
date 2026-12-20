#!/usr/bin/env bash
#
# Provisions the private font catalog bucket for Seriph.
# Fonts are served via Cloud Functions (Hosting /s, /d, /css2) using the Admin SDK
# with owner authentication or opt-in share token verification.
# Direct bucket reads by allUsers are always blocked.
#
# Usage:
#   ./scripts/setup-catalog.sh [PROJECT_ID] [BUCKET] [LOCATION]
#
set -euo pipefail

PROJECT_ID="${1:-seriph}"
BUCKET="${2:-seriph-fonts}"
LOCATION="${3:-asia-southeast1}"

echo "Project: $PROJECT_ID  Bucket: gs://$BUCKET  Location: $LOCATION (private)"

if gcloud storage buckets describe "gs://$BUCKET" --project="$PROJECT_ID" >/dev/null 2>&1; then
  echo "Bucket already exists; enforcing private access settings."
else
  gcloud storage buckets create "gs://$BUCKET" \
    --project="$PROJECT_ID" \
    --location="$LOCATION" \
    --uniform-bucket-level-access \
    --public-access-prevention
fi

# Enforce uniform bucket-level access and public access prevention so direct
# GCS object URLs can never bypass serveFontHandler authorization.
gcloud storage buckets update "gs://$BUCKET" \
  --project="$PROJECT_ID" \
  --uniform-bucket-level-access \
  --public-access-prevention

# Runtime SA write access (Cloud Functions default compute SA).
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" \
  --project="$PROJECT_ID" \
  --member="serviceAccount:${SA}" \
  --role="roles/storage.objectAdmin"

# Ensure no public objectViewer binding exists on the bucket.
gcloud storage buckets remove-iam-policy-binding "gs://$BUCKET" \
  --project="$PROJECT_ID" \
  --member="allUsers" \
  --role="roles/storage.objectViewer" >/dev/null 2>&1 || true

# Clear wildcard direct-bucket CORS so browsers only fetch through authorized handlers.
gcloud storage buckets update "gs://$BUCKET" --project="$PROJECT_ID" --clear-cors

echo "Done. Private bucket gs://$BUCKET ready (serve via authorized /s, /d, /css2 handlers only)."
