"""Stage static, anonymous share metadata and the public PNG for an Actual landing."""
import hashlib
import os
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import urlsplit


def stage_share_card(out, source):
    origin = os.environ.get('ACTUAL_PUBLIC_ORIGIN', '').rstrip('/')
    if origin:
        url = urlsplit(origin)
        local = url.hostname in {'127.0.0.1', 'localhost'} or (url.hostname or '').endswith('.localhost')
        if (not re.fullmatch(r'https?://[a-zA-Z0-9.-]+(?::[0-9]+)?', origin)
                or not url.hostname or (url.scheme != 'https' and not local)):
            raise ValueError('ACTUAL_PUBLIC_ORIGIN must be a bare HTTPS origin (HTTP is allowed on loopback)')
    else:
        print('Set ACTUAL_PUBLIC_ORIGIN when staging for publication; using a relative preview image for local development.', file=sys.stderr)
    image = Path(__file__).with_name('actual-budget.png')
    filename = 'actual-budget-' + hashlib.sha256(image.read_bytes()).hexdigest()[:12] + '.png'
    shutil.copyfile(image, out / 'web' / filename)
    url = f'{origin}/{filename}'
    title = 'Actual Budget'
    description = 'A personal envelope budgeting app. Sign in to manage your budget files.'
    alt = 'Actual Budget logo and a stack of budget envelopes.'
    tags = [f'<meta name="description" content="{description}">', '<meta property="og:type" content="website">',
            f'<meta property="og:site_name" content="{title}">', f'<meta property="og:title" content="{title}">',
            f'<meta property="og:description" content="{description}">', f'<meta property="og:image" content="{url}">',
            '<meta property="og:image:type" content="image/png">', '<meta property="og:image:width" content="1200">',
            '<meta property="og:image:height" content="630">', f'<meta property="og:image:alt" content="{alt}">',
            '<meta name="twitter:card" content="summary_large_image">', f'<meta name="twitter:title" content="{title}">',
            f'<meta name="twitter:description" content="{description}">', f'<meta name="twitter:image" content="{url}">',
            f'<meta name="twitter:image:alt" content="{alt}">']
    if origin:
        tags += [f'<meta property="og:url" content="{origin}/">', f'<link rel="canonical" href="{origin}/">']
    html = source.read_text()
    if html.count('</head>') != 1:
        raise ValueError('Expected exactly one landing page head')
    return html.replace('</head>', '\n  '.join(tags) + '\n</head>')
