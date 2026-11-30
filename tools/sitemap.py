"""Writes sitemap.xml from the site's pages. Each <lastmod> is the date of the last commit
that touched the page (or today, if the page has changes not committed yet).
Runs with `npm run build` in tools/, or alone:  python3 tools/sitemap.py
"""
import datetime, os, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://felixbenito.com'
# (file, public path, priority, change frequency)
PAGES = [('index.html', '/', '1.0', 'monthly')]
PAGES += [('cases/' + f, '/cases/' + f, '0.9', 'monthly') for f in sorted(os.listdir(os.path.join(ROOT, 'cases'))) if f.endswith('.html')]
PAGES += [('design-notes/index.html', '/design-notes/', '0.8', 'weekly')]
PAGES += [('design-notes/' + f, '/design-notes/' + f, '0.7', 'monthly') for f in sorted(os.listdir(os.path.join(ROOT, 'design-notes'))) if f.endswith('.html') and f != 'index.html']
PAGES += [('accessibility.html', '/accessibility.html', '0.4', 'yearly')]


def lastmod(f):
    dirty = subprocess.run(['git', 'status', '--porcelain', '--', f], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    if dirty:
        return datetime.date.today().isoformat()
    out = subprocess.run(['git', 'log', '-1', '--format=%cs', '--', f], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    return out or datetime.date.today().isoformat()


rows = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
for f, url, pri, freq in PAGES:
    rows += ['  <url>', '    <loc>%s%s</loc>' % (BASE, url), '    <lastmod>%s</lastmod>' % lastmod(f),
             '    <changefreq>%s</changefreq>' % freq, '    <priority>%s</priority>' % pri, '  </url>']
rows.append('</urlset>')
open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf-8').write('\n'.join(rows) + '\n')
print('wrote sitemap.xml with %d pages' % len(PAGES))
