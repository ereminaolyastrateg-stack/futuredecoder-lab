# Собирает английскую версию игры «Мой проект 2036»: 2036/en.html из 2036/index.html.
# Переводы лежат в en.json (русский текст -> английский). Запуск: python3 2036/build_en.py
# Если в index.html появился новый русский текст, скрипт перечислит, чего не хватает в en.json.
# Перевод, который начинается с «⌫», съедает пробел перед собой (для «${y} году» -> «${y}»).
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, OUT, DICT = (os.path.join(HERE, f) for f in ('index.html', 'en.html', 'en.json'))
SEG = re.compile(r"[^'\"`<>{}$\n]*[А-Яа-яЁё][^'\"`<>{}$\n]*")
KEEP = re.compile(r'^\s*(ЦС|ЦЗ|ДС|ДЗ|любой)\s*$|^[a-z0-9-]+-(ЦС|ЦЗ|ДС|ДЗ)$')
REDIRECT = ("<script>if(new URLSearchParams(location.search).get('lang')==='en')"
            "location.replace('en.html'+location.search+location.hash)</script>")

# правки кода, которые нужны только английской версии (до перевода строк)
CODE = [
    (r'<html lang="ru">', '<html lang="en">'),
    (re.escape(REDIRECT) + r'\n?', ''),
    (r'<script src="/botbar\.js"', '<script src="/lang.js"></script>\n<script src="/botbar.js"'),
    (r"const lc=s=>s\[0\]\.toLowerCase\(\)\+s\.slice\(1\);",
     "const lc=s=>/^[A-Z]{2}/.test(s)?s:s[0].toLowerCase()+s.slice(1);"),
    (r"'откроется через '\+n\+' '\+\(n%10===1[^;]*?'дней'\)", "'opens in '+n+' days'"),
    (r"const ppl=n\+' '\+\(n%10===1[^;]*?;", "const ppl=n+' more '+(n===1?'person':'people');"),
    (r"'Так видишь не только ты: ещё '\+ppl\+\(own\?' собрали свой проект в сфере «'\+k\+'»':' выбрали эту же мечту'\)",
     "'You\\'re not the only one: '+ppl+(own?' built their own project on «'+k+'»':' chose this same dream')"),
    (r"location\.href\.split\(/\[\?#\]/\)\[0\]\+'\?f='", "'https://lab.futuredecoder.org/2036/?lang=en&f='"),
    (r"const url='https://lab\.futuredecoder\.org/2036/'", "const url='https://lab.futuredecoder.org/2036/?lang=en'"),
    (r'href="/" target', 'href="/en/" target'),
    (r'href="https://lab\.futuredecoder\.org/" target', 'href="https://lab.futuredecoder.org/en/" target'),
]


def main():
    s = open(SRC).read()
    if REDIRECT not in s:  # русская страница отправляет англоязычных на en.html
        s2 = s.replace('<head>\n', '<head>\n' + REDIRECT + '\n', 1)
        open(SRC, 'w').write(s2)
        s = s2
    tr = json.load(open(DICT))
    for pat, rep in CODE:
        s, n = re.subn(pat, lambda m: rep, s)
        if pat != re.escape(REDIRECT) + r'\n?' and n == 0:
            print('не нашлось место в коде:', pat[:70])
    missing = []

    def sub(m):
        seg = m.group(0)
        core = seg.strip()
        if KEEP.match(core) or core.startswith(('//', '/*', '*')):
            return seg
        if core not in tr:
            missing.append(core)
            return seg
        en = tr[core].replace("'", '’')  # прямой апостроф сломал бы строки в JS
        i = seg.index(core)
        pre, post = seg[:i], seg[i + len(core):]
        if en.startswith('⌫'):
            en, pre = en[1:], ''
        return pre + en + post

    lines = s.split('\n')
    out = []
    for ln in lines:
        if ln.lstrip().startswith('//'):
            out.append(ln)
            continue
        out.append(SEG.sub(sub, ln))
    s = '\n'.join(out)
    if missing:
        print('нет перевода для %d строк:' % len(missing))
        for x in dict.fromkeys(missing):
            print('  ', x[:120])
        sys.exit(1)
    open(OUT, 'w').write(s)
    print('en.html собран')


if __name__ == '__main__':
    main()
