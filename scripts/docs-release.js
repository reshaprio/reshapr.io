const fs = require('node:fs');
const path = require('node:path');

const baseline = fs.readFileSync(path.join(__dirname, '../docs-maintenance/product-baseline.md'), 'utf8');

function releasedTag(repository) {
  const prefix = `| \`reshaprio/${repository}\` | `;
  const row = baseline.split('\n').find(line => line.startsWith(prefix));
  const tag = row?.slice(prefix.length).match(/^`(\d+\.\d+\.\d+)` \|/)?.[1];
  if (!tag) throw new Error(`Missing published release for ${repository} in the product baseline`);
  return tag;
}

module.exports = {
  runtime: releasedTag('reshapr'),
  charts: releasedTag('reshapr-helm-charts'),
  controllers: releasedTag('reshapr-controllers'),
};
