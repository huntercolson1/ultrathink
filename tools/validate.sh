#!/bin/sh

set -eu

echo "Running site validation..."
npm test

echo "Building Jekyll site..."
npm run build
npm run lint:html
npm run check:site

echo "Validation complete."
