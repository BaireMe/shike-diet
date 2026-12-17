# 食刻 · 健身饮食记录

## 项目简介

「食刻」是一款面向减脂、增肌人群的饮食记录应用，采用**本机优先（local-first）**的数据模型：没网也能记录，联网后自动同步到账号。项目同时包含可直接部署的 **Web PWA** 和基于 Capacitor 6 的 **Android App 壳**。

前端使用原生 HTML / CSS / JavaScript，无框架、无打包器依赖；构建脚本把 `src/` 内联为单文件页面，并把自托管的 WorkBuddy Cloud SDK 一起打包进 PWA 与 Android 资源。

## 效果展示

> 以下为应用实际运行界面（演示数据）。

| 首页 · 今日进度 | 「我想吃」AI 分析 |
| :---: | :---: |
| ![首页：今日还能吃多少千卡与营养进度](docs/screenshots/home.png) | ![「我想吃」：鸡胸肉营养估算与推荐建议](docs/screenshots/craving.png) |
| **趋势与打卡** | **我的** |
| ![趋势：体重变化与热量收支](docs/screenshots/trends.png) | ![我的：个人资料、每日目标与数据备份](docs/screenshots/me.png) |

## 主要功能

- **饮食记录**：食物库搜索、常吃套餐一键记录、自定义食物，按日期与餐次（早餐 / 午餐 / 晚餐 / 练后 / 零食）管理，支持编辑与删除。
- **营养进度**：每日热量、蛋白质、碳水化合物、脂肪、添加糖目标与进度条；首次使用通过三步问卷生成个性化方案，之后可随时重新设置目标。
- **AI 估算**
  - 文字描述、餐食照片、自定义食物营养 / 添加糖估算；
  - 首页「我想吃」：输入想吃的食物，AI 估算一份的热量与营养，本机结合当日剩余预算给出「推荐吃 / 可以吃 / 减量分食 / 不建议吃」四档建议，支持切换份量或克数实时重算，可一键记入饮食记录并撤销；
  - 每日 AI 次数限制（`settings.aiDailyLimit`），失败不扣次数。
- **趋势与打卡**：体重、腰围、运动记录，最近 7 天营养趋势、日历打卡与历史回看。
- **账号与同步**：手机号 / 邮箱验证码登录（首次登录自动注册），昵称设置；云端 `diet_state` 按账号保存整份状态，支持离线队列、自动 / 定时同步、revision 冲突重试、会话自动续期与登录过期提示。
- **数据备份**：JSON 导出 / 导入（「我的 → 数据与备份」）。
- **PWA 与 Android 原生能力**：可安装到桌面、Service Worker 离线缓存；Android 端提供本地饮食 / 体重提醒、桌面长按快捷方式、系统返回键处理与通知跳转。登录在 Web / Android WebView 内完成，无需跳转外部浏览器。

## 技术栈

- 前端：原生 HTML、CSS、JavaScript（`src/` 四个脚本 + `shell.html` + `styles.css`）
- 云服务：WorkBuddy Cloud SDK（`vendor/workbuddy-cloud-sdk.js`，锁定版本并自托管，不依赖外部 CDN），用于验证码登录、云端数据库与 LLM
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
├── docs/screenshots/            # README 效果展示截图
├── android/                     # Capacitor Android 工程（原生壳与签名配置）
│   ├── app/build.gradle         # versionCode/versionName、签名读取逻辑
│   ├── app/src/main/            # AndroidManifest、Java 入口、图标、启动屏、快捷方式
│   ├── *.properties.example     # 本机配置示例（复制后填写，真实文件不入库）
│   └── gradlew / gradlew.bat    # Gradle Wrapper
├── index.html                   # 单文件 Web 入口（由 npm run build:web 生成，仓库保留以便直接部署）
├── sw.js                        # PWA Service Worker（缓存版本由构建脚本自动改写）
├── manifest.webmanifest         # PWA 清单
├── capacitor.config.json        # Capacitor 应用配置
├── package.json / package-lock.json
├── .gitignore
└── README.md
```

`node_modules/`、`www/`、`dist/`、Android 构建目录、本机配置与签名密钥等已在 `.gitignore` 中排除。

## 安装与运行

### 环境要求

- Web：Node.js 18+；本地预览可用 Python 3（`python -m http.server`）或任意静态服务器
- Android：JDK 17 或 21、Android SDK（compileSdk / targetSdk 34）、Android SDK Build-Tools
- 可选：Python 3 + Pillow（仅重新生成图标时需要）

### Web 端运行

```bash
# 1. 安装依赖（Web 构建本身无第三方运行时依赖；Android 同步需要 Capacitor 包）
npm install

# 2. 构建单文件页面，并刷新 sw.js 缓存版本
npm run build:web

# 3. 本地静态预览
python -m http.server 8765 --bind 127.0.0.1
# 或：npx serve .
```

打开 <http://127.0.0.1:8765/> 即可使用。本机记录、食物库、问卷、趋势与导出导入离线可用；**登录、云同步和 AI 估算需要联网，并依赖下方 `PUBLIC_CONFIG` 指向的云服务**。生产环境需要部署在 HTTPS 域名下，才能启用 Service Worker 与 PWA 安装。

修改 `src/` 下任意源码后重新执行 `npm run build:web`；**不要直接手改根目录 `index.html`**（它由构建脚本从源码生成）。

### Android App 构建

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

产物路径：`android/app/build/outputs/apk/release/app-release.apk`（未配置签名时为 `app-release-unsigned.apk`）。发新版前在 `android/app/build.gradle` 中递增 `versionCode` / `versionName`。签名与 SDK 路径配置见下方「配置项说明」。

## 使用方法

1. **首次设置**：打开应用后完成三步问卷（性别 / 年龄 / 身高 / 体重 → 活动量 → 目标与节奏），应用会生成每日热量与三大营养素目标。之后可在「我的 → 重新设置目标」修改。
2. **记录饮食**：进入底部「记录」，选择日期与餐次后：
   - 在记录框输入文字（如「两个鸡蛋、一杯豆浆」）点「AI 估算」，或点「拍照 / 相册」识别餐食；
   - 也可直接在食物库搜索并点击食物，按默认份量快速记录，再点条目调整份量或删除；
   - 「自定义食物」可添加常吃的私房菜或包装食品。
3. **我想吃**：在首页「今天还能吃」卡片下方点击「我想吃」，输入想吃的食物并提交 AI 分析。结果页会展示热量、蛋白质、碳水、脂肪的今日影响条形图与建议档位；可切换 `0.5 / 1 / 1.5 / 2 份` 或输入克数实时重算，点「记一笔」按当前份量记入对应餐次并支持撤销。
4. **趋势与打卡**：底部「趋势」可记录体重、腰围与运动，查看体重变化、热量收支和最近 7 天营养趋势；支持切换历史日期回看记录。
5. **登录与同步**：在登录弹层输入手机号或邮箱获取验证码登录（首次登录自动注册）。**新手机号首次验证码注册需要输入有效邀请码**；已注册手机号直接登录，无需邀请码，通过邀请码注册成功的手机号会记为已授权，后续登录跳过邀请码校验。登录后自动合并本机游客记录并同步到云端，多设备使用同一账号即可共享数据。可在「我的」修改昵称、立即同步或退出登录。
6. **数据备份**：「我的 → 数据与备份」支持导出 JSON 备份与导入恢复，导入会与现有数据合并。
7. **安装与提醒**：Web 端可在「我的」点击「安装食刻」安装为 PWA；Android App 支持「我的 → 手机提醒」设置早餐 / 午餐 / 晚餐 / 体重提醒，长按桌面图标可使用「记录饮食」「记录体重」「趋势与打卡」快捷入口。

## 配置项说明

### 云服务配置（`src/app-data.js`）

```js
const PUBLIC_CONFIG = Object.freeze({
  endpoint: 'https://<你的发布域名>',
  shareCode: '<发布页分享码>',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: '<WorkBuddy 云服务 publishableKey>',
});
```

这些是前端使用、会随页面公开下发的客户端标识（不是服务端密钥），用于初始化云服务、验证码登录、数据库与 LLM 调用。Fork 后如果使用自己的 WorkBuddy 云服务，请替换为对应值，并在云服务中准备：

- 数据表 `diet_state`：保存每个账号的一份 JSON 状态（字段包含 `data`、`revision`、`updated_at`、`owner_name`，按登录用户隔离读写权限）；
- 验证码登录（手机号 / 邮箱）与可用的 LLM 模型；
- 发布域名访问所需的 `shareCode`（若平台要求）。

前端不包含服务端密钥；请勿将真实用户的手机号、登录令牌、数据库连接串或服务端密钥提交到仓库。

### 自托管云 SDK

`vendor/workbuddy-cloud-sdk.js` 为固定版本（`0.1.4-dev.7a7e653.202612091055`）的 WorkBuddy Cloud SDK，由 `src/shell.html` 直接引用，并随 `www/` 打入 Android 资源，避免依赖外部 CDN。升级 SDK 时请整体替换该文件，重新构建并回归登录、同步与 AI 流程。

### Android 本机配置与签名

以下文件不入库，可从同目录的 `.example` 复制后填写：

```bash
# Android SDK 路径（Android Studio 也会自动生成）
cp android/local.properties.example android/local.properties

# 可选：指定 Gradle 使用的 JDK 与 JVM 参数
cp android/gradle.properties.example android/gradle.properties

# Release 签名配置（或改用环境变量 SHIKE_STORE_PASSWORD / SHIKE_KEY_PASSWORD）
cp android/keystore.properties.example android/keystore.properties
```

- 签名密钥默认放在 `android/app/shike-release.keystore`（已被忽略）；**请单独离线备份密钥与密码**，丢失后无法覆盖升级已安装的 App。
- `android/app/build.gradle` 从 `android/keystore.properties` 或环境变量读取签名密码，不包含硬编码密码；未提供签名配置时 Release 构建产出未签名 APK。
- 可用 `git status --ignored` 检查本机配置、密钥与构建产物未被纳入版本控制。

### 注册邀请码（`src/app-data.js` 与私有云数据库）

新手机号首次验证码注册需要邀请码；已注册手机号直接登录，无需邀请码。

- **私有版本**（`APP_EDITION = 'private'`）：邀请码校验由云数据库 RPC 完成，前端只调用 `is_phone_authorized`、`validate_invite_code`、`authorize_phone_with_invite`；邀请码保存在云数据库 `invite_codes` 表，已授权手机号保存在 `authorized_phones` 表，表本身不开放直接读写。可在云数据库后台维护邀请码、有效期与使用次数，并在发布前更换默认邀请码。
- **其他版本**（`APP_EDITION` 非 `private`）：不调用云数据库 RPC，仍使用 `src/app-data.js` 的 `INVITE_CODES` 进行本地邀请码校验，互不影响。

邀请码校验位于客户端注册入口，属于应用层门槛；如需严格的服务端注册拦截，需要在认证服务侧补充校验逻辑。

### 本地数据

- 本机状态按账号隔离保存在 `localStorage`：`shike_state_v1_guest`（未登录）与 `shike_state_v1_<uid>`；另有提醒配置 `shike-reminders-v1`、已授权手机号列表 `shike-authorized-phones-v1`、上次会话记录等本机键。
- 可通过「我的 → 数据与备份」导出 JSON 备份，或导入恢复；云端数据通过 `diet_state` 表跨设备同步。

## 常见问题

**1. 没登录可以使用哪些功能？**  
食物库、手动记录、问卷、趋势、体重 / 运动、数据导出导入都可离线使用；登录后才开启云端同步与 AI 估算，首次登录会自动合并本机记录。

**2. 登录后为什么还没看到云端数据？**  
登录成功后应用会立即触发同步，顶部状态显示「同步中 / 已同步」。网络较慢时可稍等或到「我的」点击「立即同步」；同步失败不会丢失本机数据，联网后会自动重试。

**3. AI 估算次数怎么计算？**  
文字、拍照和「我想吃」共用每日次数上限（默认 8 次，可在设置中调整 `aiDailyLimit`）；分析失败或解析失败不扣次数，次日自动重置。

**4. 为什么本地预览无法安装 PWA 或登录异常？**  
Service Worker 与 PWA 安装需要 HTTPS（`localhost` 除外）；登录、云同步和 AI 需要能访问 `PUBLIC_CONFIG.endpoint` 指向的云服务。仅查看本机记录时直接打开本地页面即可。

**5. 修改源码后页面没有变化？**  
请重新运行 `npm run build:web` 生成 `index.html` 并刷新 Service Worker 缓存；不要直接编辑根目录的 `index.html`。若浏览器仍显示旧缓存，可强制刷新或清除站点缓存。

**6. Android 构建提示找不到 SDK / 无法签名？**  
先按「配置项说明 → Android 本机配置与签名」准备 `local.properties`、`gradle.properties` 与签名配置；未配置签名会生成未签名 APK，无法直接覆盖安装已签名的旧版本。

**7. 换设备或清除浏览器数据后记录会丢吗？**  
未登录数据只保存在当前设备浏览器中，清除站点数据会丢失，建议定期导出 JSON 备份；登录并完成同步后，数据保存在云端账号中，可在其他设备登录同一账号恢复。

## 开发提示

- 页面视图与弹层在 `src/app-views.js` / `src/app-actions.js` 中按函数组织；新增功能时可先在 `app-data.js` 补充常量与数据，再接入核心计算、视图与事件。
- 本地状态合并规则集中在 `app-core.js` 的 `mergeStates`；改动同步字段时需同时考虑旧数据兼容与冲突合并。
- `demo/craving-redesign.html` 是「我想吃」分析页改版前的独立设计原型，不参与构建，仅作设计参考。
