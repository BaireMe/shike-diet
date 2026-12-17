# 食刻 · 健身饮食记录

「食刻」是一款为减脂、增肌人群设计的饮食记录应用，采用**本机优先（local-first）**的数据模型：没网也能记录，联网后自动同步到账号。项目包含可直接部署的 **Web PWA**，以及基于 Capacitor 6 的 **Android App 壳**。

> 前端使用原生 HTML / CSS / JavaScript，无框架、无打包器依赖；构建脚本把 `src/` 内联成单文件页面，并把自托管的 WorkBuddy Cloud SDK 一起打包进 PWA 与 Android 资源。

## 主要功能

- **饮食记录**：食物库搜索、常吃套餐一键记录、自定义食物、按日期与餐次（早餐 / 午餐 / 晚餐 / 练后 / 零食）管理，支持编辑与删除。
- **营养进度**：每日热量、蛋白质、碳水化合物、脂肪、添加糖目标与进度条；首次使用通过三步问卷生成个性化方案，之后可随时重新设置目标。
- **AI 估算**
  - 文字描述、餐食照片、自定义食物营养 / 添加糖估算；
  - 首页「我想吃」：输入想吃的食物，AI 估算一份的热量与营养，本机结合当日剩余预算给出「推荐吃 / 可以吃 / 减量分食 / 不建议吃」四档建议，支持切换份量或克数实时重算，可一键记入饮食记录并撤销；
  - 每日 AI 次数限制（`settings.aiDailyLimit`），失败不扣次数。
- **趋势与打卡**：体重、腰围、运动记录，最近 7 天营养趋势、日历打卡与历史回看。
- **账号与同步**：手机号 / 邮箱验证码登录（首次登录自动注册），昵称设置；云端 `diet_state` 按账号保存整份状态，支持离线队列、进入页面自动/定时同步、revision 冲突重试、会话自动续期与登录过期提示。
- **数据备份**：JSON 导出 / 导入（「我的 → 数据与备份」）。
- **PWA 与 Android 原生能力**：可安装到桌面、Service Worker 离线缓存；Android 端提供本地饮食 / 体重提醒、桌面长按快捷方式、系统返回键处理与通知跳转。登录仅在 Web / Android WebView 内完成，无需跳转外部浏览器。

## 技术栈

- 前端：原生 HTML、CSS、JavaScript（`src/` 四个脚本 + `shell.html` + `styles.css`）
- 云服务：WorkBuddy Cloud SDK（`vendor/workbuddy-cloud-sdk.js`，已锁定版本并自托管，不依赖外部 CDN），用于验证码登录、云端数据库与 LLM
- 离线：`sw.js` Service Worker（`scripts/build.mjs` 自动更新缓存版本号）
- Android：Capacitor 6 + Android Gradle 工程（`android/`）

## 目录结构

```text
how_eat/
├── src/                         # 前端源码
│   ├── shell.html               # 页面骨架与资源引用占位符
│   ├── styles.css               # 全局样式与设计变量
│   ├── app-data.js              # 常量、食物库、图标、公共配置 PUBLIC_CONFIG
│   ├── app-core.js              # 状态模型、存储、合并同步、AI 调用与营养计算
│   ├── app-views.js             # 主页 / 记录 / 趋势 / 我的 / 问卷视图渲染
│   └── app-actions.js           # 交互事件、弹层、登录、同步、导入导出、提醒
├── scripts/
│   ├── build.mjs                # 将 src 内联构建为根目录 index.html 并刷新 sw.js 缓存名
│   ├── build-app.mjs            # 先构建 Web，再复制资源到 www/ 供 Capacitor 使用
│   └── make_icons.py            # 生成 PWA 图标（需要 Python 3 + Pillow）
├── vendor/
│   └── workbuddy-cloud-sdk.js   # 自托管 WorkBuddy Cloud SDK（锁定版本，勿随意替换）
├── icons/                       # PWA 图标（favicon / 192 / 512 / maskable / apple-touch）
├── assets/                      # @capacitor/assets 使用的图标与启动屏源图
├── demo/
│   └── craving-redesign.html    # 「我想吃」分析页独立交互原型（仅供设计参考）
├── android/                     # Capacitor Android 工程（原生壳与签名配置）
│   ├── app/build.gradle         # versionCode/versionName、签名读取逻辑
│   ├── app/src/main/            # AndroidManifest、Java 入口、图标、启动屏、快捷方式
│   ├── *.properties.example     # 本机配置示例（复制后填写，真实文件不入库）
│   └── gradlew / gradlew.bat    # Gradle Wrapper
├── index.html                   # 构建产物：单文件 Web 入口（由 npm run build:web 生成，仓库保留以便直接部署）
├── sw.js                        # PWA Service Worker（缓存版本由构建脚本自动改写）
├── manifest.webmanifest         # PWA 清单
├── capacitor.config.json        # Capacitor 应用配置
├── package.json / package-lock.json
├── .gitignore
└── README.md
```

以下目录/文件由脚本生成或仅限本机使用，已在 `.gitignore` 中排除：`node_modules/`、`www/`、`dist/`、`android/.gradle/`、`android/**/build/`、`android/app/src/main/assets/public/`、`android/local.properties`、`android/gradle.properties`、`android/keystore.properties`、`*.keystore` / `*.jks`、`.workbuddy/`、`.wbapp_*.genie` 等。

## 快速开始（Web）

环境要求：Node.js 18+。

```bash
# 1. 安装依赖（当前 Web 构建无第三方运行时依赖，但 Android 同步需要 Capacitor 包）
npm install

# 2. 构建单文件页面，并刷新 sw.js 缓存版本
npm run build:web

# 3. 本地静态预览
python -m http.server 8765 --bind 127.0.0.1
# 或：npx serve .
```

打开 <http://127.0.0.1:8765/> 即可使用。本机记录、食物库、问卷、趋势与导出导入离线可用；**登录、云同步和 AI 估算需要联网，并依赖下方 `PUBLIC_CONFIG` 指向的云服务**。生产环境需要部署在 HTTPS 域名下，才能启用 Service Worker 与 PWA 安装。

修改 `/src` 下任意源码后，重新执行 `npm run build:web`；**不要直接手改根目录 `index.html`**（它由构建脚本从源码生成）。

## Android App 构建

环境要求：JDK 17 或 21、Android SDK（compileSdk / targetSdk 34）、Android SDK Build-Tools。首次克隆后先按下方「本机配置」准备好 SDK 路径与签名信息。

```bash
npm install
npm run build:app          # 构建 Web 并复制到 www/
npm run sync:android       # npx cap sync android，同步资源与插件
cd android

# Windows
gradlew.bat assembleRelease
# macOS / Linux
./gradlew assembleRelease
```

产物路径：`android/app/build/outputs/apk/release/app-release.apk`（未配置签名时为 `app-release-unsigned.apk`）。发新版前在 `android/app/build.gradle` 中递增 `versionCode` / `versionName`。

### 本机配置与签名

以下文件均不入库，可从同目录的 `.example` 复制后填写：

```bash
# Android SDK 路径（Android Studio 也会自动生成）
cp android/local.properties.example android/local.properties

# 可选：指定 Gradle 使用的 JDK 与 JVM 参数
cp android/gradle.properties.example android/gradle.properties

# Release 签名配置（或改用环境变量 SHIKE_STORE_PASSWORD / SHIKE_KEY_PASSWORD）
cp android/keystore.properties.example android/keystore.properties
```

- 签名密钥文件默认放在 `android/app/shike-release.keystore`（已在 `.gitignore` 中排除）；**请单独离线备份密钥与密码，丢失后将无法覆盖升级已安装的 App**。
- `android/app/build.gradle` 只从 `android/keystore.properties` 或环境变量读取密码，不包含硬编码密码；未提供签名配置时 Release 构建产出未签名 APK。
- 推送代码前可用 `git status --ignored` 检查没有把本机配置、密钥或构建产物加入暂存区。

## 配置说明

### 云服务配置（`src/app-data.js`）

```js
const PUBLIC_CONFIG = Object.freeze({
  endpoint: 'https://<你的发布域名>',
  shareCode: '<发布页分享码>',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: '<WorkBuddy 云服务 publishableKey>',
});
```

这些是前端使用、会随页面公开下发的客户端标识（不是服务端密钥），用于初始化云服务、验证码登录、数据库与 LLM 调用。如果 Fork 后使用自己的 WorkBuddy 云服务，请替换为对应值，并在云服务中准备好：

- 数据表 `diet_state`：保存每个账号的一份 JSON 状态（字段包含 `data`、`revision`、`updated_at`、`owner_name`，按登录用户隔离读写权限）；
- 验证码登录（手机号 / 邮箱）与可用的 LLM 模型；
- 发布域名访问所需的 `shareCode`（若平台要求）。

前端不会写入任何服务端密钥；不要将真实用户的手机号、登录令牌、数据库连接串或服务端密钥放进仓库。

### 自托管云 SDK

`vendor/workbuddy-cloud-sdk.js` 为固定版本（`0.1.4-dev.7a7e653.202612091055`）的 WorkBuddy Cloud SDK，由 `src/shell.html` 直接引用，并随 `www/` 打入 Android 资源，避免依赖外部 CDN。升级 SDK 时请整体替换该文件，重新构建并回归登录、同步与 AI 流程。

### 本地数据

- 本机状态按账号隔离保存在 `localStorage`：`shike_state_v1_guest`（未登录）与 `shike_state_v1_<uid>`；另有提醒配置 `shike-reminders-v1`、上次会话记录等本机键。
- 可通过「我的 → 数据与备份」导出 JSON 备份，或导入恢复；云端数据通过 `diet_state` 表跨设备同步。

## 开发提示

- 页面视图与弹层都在 `src/app-views.js` / `src/app-actions.js` 中按函数组织；新增功能时可先在 `app-data.js` 补充常量与数据，再接入核心计算、视图与事件。
- 本地状态合并规则集中在 `app-core.js` 的 `mergeStates`；改动同步字段时需同时考虑旧数据兼容与冲突合并。
- `demo/craving-redesign.html` 是「我想吃」分析页改版前的独立设计原型，不参与构建，可保留作文档参考，也可以按需删除。

## 仓库整理记录

本次整理时：

- 已清理：`android/.gradle/`、`android/app/build/`、`android/capacitor-cordova-android-plugins/build/` 等 Gradle 缓存/构建输出，以及 `dist/` 中旧版本 APK（仅保留最新本地安装包，不纳入版本控制）。
- 已忽略：依赖、构建产物、签名密钥、本机路径/JDK 配置、WorkBuddy 本地工作区记录、内部应用标记、日志与系统/编辑器文件（完整规则见 `.gitignore`）。
