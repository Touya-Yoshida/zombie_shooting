"""画面で使う文字だけを書体から抜き出す。5.5MB → 数百KB。
文言を変えたら: pip install fonttools brotli && python3 tools/fonts.py
元の書体は SIL Open Font License 1.1 (node_modules/@fontsource/*/LICENSE)。"""
import pathlib, re
from fontTools import subset
from fontTools.ttLib import TTFont
R = pathlib.Path(__file__).resolve().parent.parent
text = (R / 'index.html').read_text() + ''.join(p.read_text() for p in (R / 'src').rglob('*.js'))
kana = ''.join(map(chr, [*range(0x20, 0x7f), *range(0x3041, 0x3097), *range(0x30a0, 0x3100)])) + '　、。「」『』・ー！？…—〜％：（）×－０１２３４５６７８９'
chars = set(re.findall(r'[^\x00-\x1f]', text)) | set(kana)
out = R / 'src/fonts'; out.mkdir(exist_ok=True)
for name, src in {'yuji-boku': 'yuji-boku/files/yuji-boku-japanese-400-normal', 'zen-400': 'zen-kaku-gothic-antique/files/zen-kaku-gothic-antique-japanese-400-normal', 'zen-700': 'zen-kaku-gothic-antique/files/zen-kaku-gothic-antique-japanese-700-normal'}.items():
    f = TTFont(R / f'node_modules/@fontsource/{src}.woff2'); o = subset.Options(flavor='woff2', layout_features=['*'], name_IDs=['*'], notdef_outline=True); s = subset.Subsetter(o); s.populate(unicodes=map(ord, chars)); s.subset(f); f.flavor = 'woff2'; f.save(out / f'{name}.woff2')
    have = set(f.getBestCmap()); miss = [c for c in chars if ord(c) not in have and ord(c) > 0x2fff]; print(name, (out / f'{name}.woff2').stat().st_size // 1024, 'KB', '無い文字:', ''.join(miss))
