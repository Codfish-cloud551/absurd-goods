# 部署指南 · 让所有人都能玩

这个项目是**纯静态站点**：没有后端、没有数据库、没有 API key、没有付费服务。
`npm run build` 产出的 `dist/`（**0.92 MB**，zip 后 **0.39 MB**）扔到任何静态托管上就能跑。

已经做好的准备：`vite.config.ts` 里设了 `base: './'`，所以**放在根目录或任何子目录都能正常运行**（已实测 `/absurd/` 子路径无报错）。

---

## 一、先决定一件事：给谁玩？

| 你的情况 | 推荐 |
|---|---|
| 就想先发给朋友试试，今天就要 | **方案 A：临时隧道**（不需要域名、不需要部署，10 分钟） |
| 长期公开、零成本、能忍受国内访问偏慢 | **方案 B：Cloudflare Pages / Netlify**（免费托管） |
| 国内访问要快、要稳定、能接受买域名+备案 | **方案 C：阿里云 OSS / 腾讯云 COS 静态网站** |

> 実话：GitHub Pages 在国内经常打不开，不建议作为主要入口。

---

## 方案 A · 临时隧道（最快，先给朋友看）

你电脑上跑着服务，用隧道把它暴露成一个公网 https 链接。朋友能打开，但**你电脑关了就没了**。

```bash
# 任选其一
npx cloudflared tunnel --url http://127.0.0.1:5173      # 免费、不用注册，给出 https 链接
npx localtunnel --port 5173                             # 备选
```

适合：发朋友圈小范围试水、给客户看初版。不适合长期。

---

## 方案 B · Cloudflare Pages（免费、长期、推荐入门）

**做法一（最省事，不用 Git）**

1. 打开 <https://dash.cloudflare.com> → Workers & Pages → Create → Pages → **Upload assets**
2. 把 `absurd-goods-site.zip` 拖进去（或者拖 `dist` 文件夹）
3. 得到 `https://xxx.pages.dev` 链接 —— 完事

**做法二（连 GitHub，以后改代码自动更新）**

1. 把项目推到 GitHub（**只要源码，不要推 `node_modules` 和 `dist`**）
2. Cloudflare Pages → Connect to Git → 选仓库
3. 构建设置：
   - Framework preset: **Vite**
   - Build command: `npm run build`
   - Build output directory: `dist`
4. 保存，等 1–2 分钟

Netlify 流程几乎一样（可以更简单：<https://app.netlify.com/drop> 直接拖 zip，秒出链接）。

---

## 方案 C · 国内加速（阿里云 OSS / 腾讯云 COS）

国内访问快，但**自定义域名要 ICP 备案**（约 2–4 周）。步骤以阿里云为例：

1. 开通 OSS → 新建 Bucket，地域选离用户近的（华东1/华北2）
2. 上传 `dist` 里的**全部内容**到 Bucket 根目录
3. Bucket 设置：
   - 读写权限：**公共读**
   - 静态页面 → 默认首页：`index.html`
   - 静态页面 → 默认 404 页：`index.html`
4. 绑定自定义域名 + 开 CDN，CDN 缓存规则把 `index.html` 设成不缓存、`/assets/*` 设成长期缓存
5. **注意**：不用自定义域名、直接用 OSS 默认域名访问 HTML 时，某些配置会触发「强制下载」。想要正常在浏览器打开，必须绑已备案的域名。

腾讯云 COS 同理（「静态网站」功能开关 + 默认索引文档 `index.html`）。

---

## 上线前必须确认的 3 件事

**1. 微信里能不能正常玩**

微信内置浏览器支持 WebGL，本项目在微信里可以跑，但有两点注意：

- **声音**：浏览器的自动播放策略要求用户先触碰页面才能出声。项目已经按这个规则做了——第一次点/触之后音频才解锁，不会报错也不会静音失败。
- **链接不可点**：朋友圈正文里的链接**不能直接点**。要么发在聊天/群里，要么让对方长按复制到浏览器打开。想让人「点一下就玩」，最实际的是**发聊天窗口/群**，或者把链接做成二维码图片发朋友圈。

**2. 手机性能够不够**

项目会自适应降低渲染分辨率（`PR_LADDER` 最低到 0.75×）来保帧率。桌面集显实测 41–49 fps。
建议先在**一台真实中低端手机**上打开试一下——iOS Safari 和微信内置浏览器都要试。

**3. 首屏加载**

0.92 MB（gzip 后约 250 KB）。3D 场景是在浏览器里实时生成的，不需要下载模型/贴图，所以**没有额外请求**，首屏很快。

---

## 本地验证线上包（可选）

```bash
cd absurd-goods
npm run build
npx vite preview        # http://127.0.0.1:4173
```

---

## 交付物清单

| 文件 | 用途 |
|---|---|
| `absurd-goods/.shots/absurd-goods-site.zip` | **0.39 MB**，拖拽上传用 |
| `absurd-goods/dist/` | 同一个东西的文件夹形式 |
| `absurd-goods/.shots/absurd-goods-promo-wechat.mp4` | 宣传片（发朋友圈用） |
| `absurd-goods/README.md` | 项目说明与操作方式 |
| `absurd-goods/CONTRACT.md` | 模块边界与设计规范 |
