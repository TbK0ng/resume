"""把本机安装的「霞鹜文楷 / LXGW WenKai」切成站点用的 WOFF2 子集。

为什么不用整包字体：LXGW WenKai Regular 原始 TTF 有 24.7 MB，两个字重就是 50 MB，
放进 GitHub Pages 对首屏是灾难。这里只保留页面真正会用到的字符（外加主题 UI 文案），
通常 300—500 KB；缺字时浏览器会自然回退到系统字体，不会白屏。

用法（一般通过 `npm run fonts` 调用，见 scripts/build-fonts.mjs）：
    python scripts/build-fonts.py [--check]

    --check  只报告字符集变化，不写文件（用来发现"加了新文案但字体没重新切"）

依赖：fonttools、brotli。字体默认从系统字体目录读取：
    字重文件可用环境变量覆盖：LXGW_DIR=C:/Windows/Fonts
"""

from __future__ import annotations

import argparse
import html
import os
import re
import sys
from pathlib import Path

# Windows 控制台默认不是 UTF-8，直接 print 中文会炸
for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

try:
    from fontTools import subset
except ImportError as exc:  # pragma: no cover
    sys.exit(
        f"需要 fonttools 与 brotli（{exc}）：\n"
        "    python -m pip install fonttools brotli\n"
        "（或者用 `npm run fonts`，脚本会自己找一个装好依赖的解释器）"
    )

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / ".vitepress" / "dist"
OUT_DIR = ROOT / "public" / "fonts"

# 主题里写死的中文文案（悬停、搜索框、页脚等），SSR 出来的 HTML 未必都包含
UI_TEXT = """
搜索 搜索框 清除条件 没有找到结果 本页目录 回到顶部 回到简历 上一篇 下一篇
菜单 外观 深色 浅色 首页 这个页面不存在 可能是链接过期了 回简历首页看看 回到首页
复制代码 已复制 在新窗口打开 外部链接 语言 主题 切换
"""

# ASCII 可打印字符 + 常用中文标点 / 符号
ASCII = "".join(chr(c) for c in range(0x20, 0x7F))
PUNCT = "　，。、；：？！…—～·「」『』（）【】《》〈〉〔〕“”‘’／＼｜＋－×÷％＆＃＠＊＝＜＞"

# 字体来源：系统字体目录里的这三个文件（只用 Regular / Medium 与 Mono Regular）
FACES = [
    {
        "src": "LXGWWenKai-Regular.ttf",
        "out": "lxgwwenkai-regular.woff2",
        "family": "LXGW WenKai",
        "weight": "400",
    },
    {
        "src": "LXGWWenKai-Medium.ttf",
        "out": "lxgwwenkai-medium.woff2",
        "family": "LXGW WenKai",
        "weight": "500 700",
    },
    {
        "src": "LXGWWenKaiMono-Regular.ttf",
        "out": "lxgwwenkai-mono-regular.woff2",
        "family": "LXGW WenKai Mono",
        "weight": "400 700",
    },
]


def html_text(path: Path) -> str:
    """去掉脚本/样式/SVG 后的可见文本。"""
    s = path.read_text(encoding="utf-8")
    s = re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>|<svg[\s\S]*?</svg>", " ", s)
    s = re.sub(r"<[^>]+>", " ", s)
    return html.unescape(s)


def collect_chars() -> tuple[set[str], str]:
    chars: set[str] = set(ASCII) | set(PUNCT) | set(UI_TEXT)
    source = []

    if DIST.exists():
        for f in DIST.rglob("*.html"):
            chars |= {c for c in html_text(f) if not c.isspace()}
        source.append(f"{len(list(DIST.rglob('*.html')))} 个构建产物页面")

    # 产物可能还没构建，用 Markdown / 配置源文件兜底
    for pattern in ("*.md", "projects/*.md", ".vitepress/*.mts"):
        for f in ROOT.glob(pattern):
            if f.name == "README.md":
                continue
            chars |= {c for c in f.read_text(encoding="utf-8") if not c.isspace()}
            source.append(str(f.relative_to(ROOT)))

    # 零宽空格之类的控制字符不进子集
    chars = {c for c in chars if c.isprintable() and c not in "\u200b\u200e\u200f"}
    return chars, "、".join(source)


def subset_face(src: Path, out: Path, chars: set[str]) -> tuple[int, int]:
    options = subset.Options()
    options.flavor = "woff2"
    options.desubroutinize = False
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.notdef_outline = True
    options.recalc_bounds = False
    options.drop_tables += ["DSIG"]

    font = subset.load_font(str(src), options)
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text="".join(sorted(chars)))
    subsetter.subset(font)

    out.parent.mkdir(parents=True, exist_ok=True)
    subset.save_font(font, str(out), options)
    font.close()
    return src.stat().st_size, out.stat().st_size


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="只报告，不写文件")
    ap.add_argument("--font-dir", default=os.environ.get("LXGW_DIR", r"C:\Windows\Fonts"))
    args = ap.parse_args()

    font_dir = Path(args.font_dir)
    chars, source = collect_chars()
    print(f"字符集：{len(chars)} 个（来源：{source}）")

    missing = [f"{f['src']}" for f in FACES if not (font_dir / f["src"]).exists()]
    if missing:
        print("缺少字体文件：" + "、".join(missing))
        print(f"请把霞鹜文楷装到系统，或用 LXGW_DIR 指向字体所在目录（当前：{font_dir}）")
        return 1

    if args.check:
        newest = max((OUT_DIR / f["out"]).stat().st_mtime for f in FACES if (OUT_DIR / f["out"]).exists()) if any((OUT_DIR / f["out"]).exists() for f in FACES) else 0
        stale = not newest or newest < max(
            (ROOT / p).stat().st_mtime for p in ("index.md", "projects", ".vitepress")
        )
        print("字体子集需要重新生成。" if stale else "字体子集是最新的。")
        return 1 if stale else 0

    total_before = total_after = 0
    for face in FACES:
        src = font_dir / face["src"]
        out = OUT_DIR / face["out"]
        before, after = subset_face(src, out, chars)
        total_before += before
        total_after += after
        print(f"  {face['out']:<34} {before / 1048576:6.1f} MB → {after / 1024:7.1f} KB")

    ofl = ROOT / "LICENSE-LXGW-WenKai.txt"
    if ofl.exists():
        (OUT_DIR / "OFL.txt").write_text(ofl.read_text(encoding="utf-8"), encoding="utf-8")

    print(f"合计：{total_before / 1048576:.1f} MB → {total_after / 1024:.1f} KB，输出到 {OUT_DIR.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
