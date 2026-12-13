# 推到 GitHub 的完整说明

这个文件夹 **`absurd-goods-github`** 就是可以直接推到 GitHub 的仓库内容。
已经清理干净：没有 `node_modules`、没有 `dist`、没有 100MB 的 ffmpeg、没有截图和录屏垃圾。

- 文件夹：`C:\Users\Lxiny\Documents\deepseek-harness\default-workspace\absurd-goods-github`
- 压缩包：`...\absurd-goods-github.zip`（同目录）
- 大小：2.4 MB（含 3 张截图 + 1 个 1.85MB 演示动图）

---

## 包里有什么

```
absurd-goods-github/
├── .gitignore          ← 已写死排除 node_modules / dist / .env / .shots / *.zip
├── netlify.toml        ← Netlify 自动部署配置（构建命令 + 缓存头 + SPA 回退）
├── README.md           ← GitHub 首页，含演示动图和 6 张图，中英英为主
├── CONTRACT.md         ← 模块边界与设计规范
├── DEPLOY.md           ← 部署长文（含国内托管注意事项）
├── index.html
├── package.json / package-lock.json
├── tsconfig.json / vite.config.ts
├── src/                ← 全部源码（33 个文件）
├── dev/                ← 各模块独立的调试页（可选）
├── tools/              ← CDP 验收脚本 cdp.mjs / accept.sh / film.mjs
└── docs/               ← README 用的图：hero.png detail.png campaign.png preview.gif
```

---

## 方式 A：自己推（最快，5 分钟）

先在 GitHub 网页上 **新建一个空仓库**（不要勾选 Add README / .gitignore / license），
拿到仓库地址，比如 `https://github.com/你的用户名/absurd-goods.git`。

然后在这里打开终端执行：

```bash
cd C:\Users\Lxiny\Documents\deepseek-harness\default-workspace\absurd-goods-github

git init
git add .
git commit -m "ABSURD GOODS(R) — COLLECTION 001"
git branch -M main
git remote add origin https://github.com/你的用户名/absurd-goods.git
git push -u origin main
```

> 如果 push 时要求登录：GitHub 现在不接受账号密码，要用 **Personal Access Token**
> （GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens，
> 勾选该仓库的 Contents: Read and write）。密码栏粘贴 token。
>
> 或者装 GitHub CLI 后 `gh auth login`，再 `gh repo create absurd-goods --public --source=. --push`。

---

## 方式 B：交给 GPT 去做

把 **`absurd-goods-github.zip`** 上传给 GPT（或让它读这个文件夹），然后直接粘这段话：

> 这是一个已经整理好、可直接推送到 GitHub 的静态网站项目（Vite + TypeScript + Three.js）。
> 压缩包解开后根目录就是仓库内容，已经包含 .gitignore 和 netlify.toml。
>
> 请帮我：
> 1. 在 GitHub 上创建一个名为 `absurd-goods` 的公开仓库（不要初始化 README/.gitignore）；
> 2. 把这个目录的**全部内容**推送到 main 分支（不要提交 node_modules、dist、.env）；
> 3. 推送完成后告诉我仓库地址。
>
> 注意：这个项目不需要构建产物入库，Netlify / Cloudflare Pages 会自己跑 `npm run build`。

如果 GPT 支持 GitHub 连接器（GitHub Connector / MCP），它可以直接建仓库并提交；
如果不支持，它会给你一串 git 命令——照着粘贴即可（就是上面方式 A 那些）。

---

## 推完之后的自动部署（推荐，以后改代码不用再手动传）

**Netlify**
1. 打开 https://app.netlify.com → Add new site → Import an existing project
2. 选 GitHub → 选中 `absurd-goods`
3. 什么都不用填——`netlify.toml` 里已经写好了：
   - Build command: `npm run build`
   - Publish directory: `dist`
4. Deploy。以后每次 `git push` 自动重新部署。

**Cloudflare Pages** 同理，构建命令 `npm run build`，输出目录 `dist`。

---

## 几个容易踩的点

| 问题 | 说明 |
|---|---|
| **别把 `node_modules` 传上去** | `.gitignore` 已经排除了。如果之前误传过，仓库会变成几十上百 MB。 |
| **别把 `dist` 传上去** | 构建产物不入库，托管平台会自己构建。 |
| **仓库名建议 `absurd-goods`** | 和项目名一致，`netlify.toml` 不依赖仓库名。 |
| **国内访问** | `netlify.app` 在国内偏慢。要快就得用阿里云 OSS / 腾讯云 COS，但自定义域名需要 ICP 备案。详见 `DEPLOY.md`。 |
| **许可证** | 我没替你加 LICENSE。如果你想开源，在 GitHub 仓库页 Add license（MIT 最宽松）；不想给别人用就不加，默认是「保留所有权利」。 |

---

## 本地验证

推送前想确认这份副本能跑：

```bash
cd absurd-goods-github
npm install
npm run dev        # → http://127.0.0.1:5173
npm run build      # → dist/
```

（我已经在这台机器上完整验证过：`npm install` + `npm run build` 通过，`tsc` 无报错。）
