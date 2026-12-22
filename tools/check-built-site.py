"""Check local links, fragments, and assets in the generated Jekyll site."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
import re

root = Path('_site').resolve()
origin = 'https://huntercolson.dev'
errors = []


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = set()
        self.refs = []
        self.path = path
        self.feed(path.read_text())

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if attrs.get('id'):
            if attrs['id'] in self.ids:
                errors.append(f'{self.path}: duplicate id {attrs["id"]}')
            self.ids.add(attrs['id'])
        if attrs.get('property') == 'og:image':
            self.refs.append(attrs['content'])
        for key in ('href', 'src', 'poster'):
            if attrs.get(key):
                self.refs.append(attrs[key])


pages = {path: Page(path) for path in root.rglob('*.html')}
assert pages, 'Build the site before checking it.'
checked = 0


def check(source, ref):
    global checked
    url = urlsplit(urljoin(origin + '/' + str(source.relative_to(root)), ref))
    if url.netloc != 'huntercolson.dev' or url.scheme not in ('http', 'https'):
        return
    target = root / unquote(url.path).lstrip('/')
    if target.is_dir():
        target /= 'index.html'
    checked += 1
    if not target.is_file():
        errors.append(f'{source.relative_to(root)}: missing {ref}')
    elif url.fragment and target in pages and unquote(url.fragment) not in pages[target].ids:
        errors.append(f'{source.relative_to(root)}: missing fragment {ref}')


for path, page in pages.items():
    for ref in page.refs:
        check(path, ref)
for path in root.glob('css/*.css'):
    for ref in re.findall(r'url\([\s\'"]*([^\)\'"\s]+)', path.read_text()):
        check(path, ref)
for path in root.glob('js/**/*.js'):
    for ref in re.findall(r'(?:from\s+|import\(\s*|new window\.URL\(\s*)[\'"]([^\'"]+)', path.read_text()):
        check(path, ref)
if errors:
    raise SystemExit('\n'.join(errors))
print(f'Checked {len(pages)} pages and {checked} local references: all passed.')
