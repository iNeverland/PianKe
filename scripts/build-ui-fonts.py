"""Build PianKe UI from the official Sarasa UI SC unhinted TTFs and the bundled Geist.
Usage: python scripts/build-ui-fonts.py <unpacked Sarasa directory>
Inputs: SarasaUiSC-TTF-Unhinted-1.0.44.7z and LICENSE at the matching tag
https://github.com/be5invis/Sarasa-Gothic/releases/tag/v1.0.44
Requires fonttools==4.69.1 and brotli==1.2.1. Normal app builds use the checked-in fonts.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
import sys
from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
android = root / 'android/app/src/main'
web = root / 'public/fonts'
web.mkdir(parents=True, exist_ok=True)
license_text = (source / 'LICENSE').read_text(encoding='utf8')
geist_license = (android / 'assets/geist-LICENSE.txt').read_text(encoding='utf8')
for target in [android / 'assets', web]:
    (target / 'sarasa-LICENSE.txt').write_text(license_text, encoding='utf8')
(web / 'geist-LICENSE.txt').write_text(geist_license, encoding='utf8')

# Keep CJK punctuation, kana, Extension A, unified ideographs and full-width forms.
cjk = subset.parse_unicodes('U+2E80-30FF,U+3100-31FF,U+3400-9FFF,U+F900-FAFF,U+FE10-FE1F,U+FE30-FE4F,U+FF00-FFEF')
def build(style, weight, tmp):
    han = TTFont(source / f'SarasaUiSC-{style}.ttf', recalcTimestamp=False)
    latin = TTFont(android / 'res/font/geist.ttf', recalcTimestamp=False)
    assert han['head'].unitsPerEm == latin['head'].unitsPerEm
    instantiateVariableFont(latin, {'wght': weight}, inplace=True)
    # Geist supplies kerning and ligatures. Keep the default simplified Chinese glyphs.
    sub = subset.Subsetter(options=subset.Options(layout_features=[]))
    sub.populate(unicodes=cjk)
    sub.subset(han)
    for tag in ('GSUB', 'GPOS', 'GDEF', 'vhea', 'vmtx', 'VORG'):
        if tag in han:
            del han[tag]
    latin.save(tmp / 'latin.ttf')
    han.save(tmp / 'han.ttf')
    # Compose on API 26 cannot express an ordered fallback stack. Merge disjoint
    # Unicode ranges so a single run of editable text uses both typefaces.
    sources = [tmp / 'latin.ttf', tmp / 'han.ttf']
    font = Merger().merge([str(path) for path in sources])
    font.recalcTimestamp = False
    font['head'].modified = max(latin['head'].modified, han['head'].modified)
    font['OS/2'].usWeightClass = weight
    # Clear the regular flag inherited from the variable font on heavier faces.
    font['OS/2'].fsSelection = (font['OS/2'].fsSelection & ~0x60) | {400: 0x40, 600: 0, 700: 0x20}[weight]
    font['head'].macStyle = 1 if weight == 700 else 0
    names = font['name']
    names.names = []
    family = 'PianKe UI'
    full = f'{family} {style}'
    notice = license_text.split('\n\n')[0] + '\n' + geist_license.split('\n')[0]
    for number, text in {0:notice, 1:family, 2:style, 3:full+' 1.0.44', 4:full,
                         5:'Version 1.0', 6:'PianKeUI-'+style,
                         13:'SIL Open Font License, Version 1.1', 14:'https://openfontlicense.org/'}.items():
        names.setName(text,number,3,1,1033)
    # Compare the serialized instances: instancing a variable face can yield
    # fractional control points which TrueType rounds when written.
    for path in sources:
        original = TTFont(path)
        for cp,glyph in original.getBestCmap().items():
            merged = font.getBestCmap()[cp]
            assert font['hmtx'][merged] == original['hmtx'][glyph], hex(cp)
            assert font['glyf'][merged].getCoordinates(font['glyf'])[0] == original['glyf'][glyph].getCoordinates(original['glyf'])[0], hex(cp)
    filename = 'pianke_ui_' + style.lower()
    font.save(android / 'res/font' / (filename + '.ttf'))
    font.flavor = 'woff2'
    font.save(web / (filename + '.woff2'))
    print(style, len(font.getBestCmap()), 'characters', flush=True)

def generate(style, weight):
    with TemporaryDirectory() as directory:
        build(style, weight, Path(directory))

with ThreadPoolExecutor(max_workers=3) as pool:
    jobs = [pool.submit(generate, style, weight)
            for style, weight in [('Regular',400), ('SemiBold',600), ('Bold',700)]]
    for job in jobs:
        job.result()
