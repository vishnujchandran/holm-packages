// Regenerate the checked-in public PNG with the repository's existing sharp.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const logo = await readFile(new URL('../../packages/component-library/src/icons/logo/logo.svg', import.meta.url), 'utf8');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#252038"/>
  <g transform="translate(830 228) rotate(-12)">
    <g fill="none" stroke="#9a83c8" stroke-width="5">
      <rect x="25" y="-65" width="360" height="205" rx="16"/>
      <rect y="-32" width="360" height="205" rx="16" fill="#322943"/>
      <rect x="-25" width="360" height="205" rx="16" fill="#47375d"/>
      <path d="m-18 10 159 109q14 10 29 0L327 10"/>
    </g>
  </g>
  <g transform="translate(82 128) scale(2.25)">${logo.replace(/^.*?<svg[^>]*>|<\/svg>\s*$/gs, '')}</g>
  <g font-family="DejaVu Sans, sans-serif" fill="#ffffff">
    <text x="76" y="330" font-size="89" font-weight="bold" letter-spacing="-4">Actual Budget</text>
    <text x="82" y="408" font-size="35" fill="#e4dbef">A personal envelope budgeting app.</text>
  </g>
</svg>`;
await sharp(Buffer.from(svg)).png().toFile(fileURLToPath(new URL('./actual-budget.png', import.meta.url)));
