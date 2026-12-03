# Popper 官网（赛博朋克版）

纯静态站点，无构建步骤。字体与二维码库均已放在本地，国内可直接访问。

```bash
python3 -m http.server 8765    # http://localhost:8765
```

## 更新下载入口

只改 `assets/config.js`：

- `url` 留空 → 卡片显示「Coming soon」，按钮不可点
- `url` 填上 → 卡片变为可用，自动生成二维码；访客用对应系统的手机打开时，该卡片会被标为「FOR THIS DEVICE」并排在第一位
- `meta` 可填版本号 / 文件大小等

## 文件

- `index.html` — 页面（纯英文）
- `styles.css` / `main.js` — 样式与交互
- `assets/img/app/` — 真实 App 截图（取自 `popper/landing/assets`，其中的余额、盈亏与昵称为示意数据）
- `assets/img/*.webp` — AI 生成的氛围图；原图在 `assets/img/raw/`
- `tools/gen.py` — 生图脚本（OpenRouter，经本机 9900 代理；运行时传入 `OPENROUTER_API_KEY`）

文案以 `popper/landing` 与 `popper/frontend/apps/mobile/PRODUCT.md` 为准：不写未经证实的数据、收益或交易结果；底部保留风险提示。
