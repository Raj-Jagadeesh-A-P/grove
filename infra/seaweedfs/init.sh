#!/bin/sh
set -eu

echo "Waiting for SeaweedFS S3 endpoint at ${S3_ENDPOINT}..."
i=0
until aws --endpoint-url "${S3_ENDPOINT}" s3 ls >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -ge 30 ]; then
    echo "Timed out waiting for SeaweedFS S3 gateway" >&2
    exit 1
  fi
  sleep 2
done

if aws --endpoint-url "${S3_ENDPOINT}" s3api head-bucket --bucket "${S3_BUCKET}" >/dev/null 2>&1; then
  echo "Bucket ${S3_BUCKET} already exists"
else
  echo "Creating private bucket ${S3_BUCKET}..."
  aws --endpoint-url "${S3_ENDPOINT}" s3 mb "s3://${S3_BUCKET}"
fi

echo "SeaweedFS initialization complete."
