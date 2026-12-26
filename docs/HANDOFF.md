# 專案交接（`music-strip`）

> 狀態：已完成 `v002 · Beta`（依 `docs/REVIEW.md` 完成 Top 3 與關鍵 Bug 修繕）

## 目標與使用情境
- 8／12／16 拍極簡打孔紙帶音樂盒，Web Audio 合成清脆黃銅音梳泛音與微弱木盒殘響。
- 編輯端可從 5 首原創安靜模板出發，或在紙帶格點隨手打孔、輸入短題字（≤ 60 字），一鍵壓縮編進 URL hash（`#s=...`）。
- 接收端打開分享連結後直接進入乾淨的接收視角，順時針畫圓滑動側邊黃銅手搖把（或長按／自動轉動），紙帶隨轉速前進並逐拍撥響只寫給他的 15 秒旋律。

## 使用者已確認的偏好、專案例外及原因
- 2026-12-25：總控對話已授權本專案自主完成設計、實作、驗收、本機 Git 提交、GitHub Pages 發布、投遞公開目錄佇列與收尾。
- 裝置優先順序：全裝置可用（行動裝置單手直握優先，桌面並排紙帶與手搖把）。
- R053 分享配置：屬「成果／互動／帶參數分享型」，分享按鈕置於主頁底部。
- 捷徑評估：目前以 `#s=...` 壓縮分享連結與 `#preset=<id>` 直達模板滿足需求，無須額外 Siri 捷徑或雲端 API。
- 多份安裝評估：本機只保留單一創作草稿，無需額外引導多份主畫面安裝。
- 首版標記：`v001 · Beta`。

## 檔案分工、資料保存、版本與快取機制
- 核心程式：`strip.js`（音階、5 首模板、Base64url 位元打包編解碼）、`audio.js`（Web Audio 黃銅音梳合成與生命週期回收）、`app.js`（UI、手搖把物理互動、編輯／接收雙視角、分享與防誤觸清空）。
- 系統外殼：`locales.js`（18 語系完整翻譯）、`site.js`（雙快取 Service Worker 註冊與僅正式站 GoatCounter）、`download.js`（離線單檔下載＋`Ctrl/⌘+S`）、`versions.js`（歷史版本按需讀取）、`sw.js`（`browser` / `manual` 快取隔離）。
- 資料保存：`localStorage` 鍵為 `music-strip.language`、`music-strip.draft`（含 `schemaVersion: 1`）與 `music-strip.prefs`（含 `schemaVersion: 1`），均包 `try/catch` 並僅用 `getItem/setItem/removeItem`；開啟朋友分享連結不會覆寫本機草稿。
- 版本：`version.js` 維持 `const RELEASE = 'v002';`，畫面由 `app.js` 顯示 `v002 · Beta by TaiOne`。

## 單檔離線版產生與驗收、授權和素材來源
- 透過 `node tools/offline.mjs` 產生完全自給自足的 `offline.html`（內嵌 CSS、`version.js`、`locales.js`、`strip.js`、`audio.js`、`app.js` 與 MIT 授權全文，保留 `feedback` 連結白名單，移除線上更新／歷史版本／統計）。
- 素材皆為原創程式繪製或即時合成（詳見 `docs/RIGHTS.md`）。

## 本次更新的通用偏好與範本同步狀態
- 2026-12-25：依最新 `webapp-kit` `AGENTS.md`、`START.md`、`TASTE.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md` 建立；含 R034 分段重點加粗、R042 純文字 `by TaiOne`＋說明底部另開連結、R053 主頁分享、全站意見許願箱白名單連結、雙快取 SW、`--top-gap` 頂端安全留白與 `#language` 防截字寬度下限。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- Local 清單與公開目錄投遞箱狀態：待發布後回填。

## 本機預覽、測試、建置及發布指令
```powershell
node tools/icons.mjs
node tools/offline.mjs
node tools/preview.mjs 4173
node --test tools/verify.mjs
node ..\webapp-kit\tools\stability-lint.mjs music-strip
node ..\webapp-kit\tools\stability-smoke.mjs music-strip
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 預計儲存庫：`https://github.com/peterkuo/music-strip`（public，分支 `main`，Pages 根目錄）
- 預計正式網址：`https://peterkuo.github.io/music-strip/`
- 發布狀態：待 GitHub 建倉節流冷卻結束後執行。

## 如何查核線上版本與本機待發布內容
- 正式站發布後查核 `https://peterkuo.github.io/music-strip/version.js`、`offline.html` 與 GitHub Pages workflow 狀態。

## 統計、搜尋驗證及索引狀態
- GoatCounter 僅於正式站啟用（固定路徑 `/music-strip/`，排除 `#s=...` 片段）；`robots.txt` 與 `sitemap.xml` 已備妥。Search Console 驗證與收錄未查核。

## 已測項目與結果、實機待測項目
- 自動化已測（2026-12-26，`v002 · Beta`）：
  - 依 `docs/REVIEW.md` 完成 Top 3 與關鍵 Bug 修繕：
    1. 修復 `advancePosition` 逆轉回起點漏第 1 拍與結算前跨拍補觸發；`setBeats` 切 8/12/16 拍納入 Undo 快照；接入 `countPunches` 做空紙帶分享提醒（補齊 18 語系 `emptyStripShare`）；修正 `tempoSelect` 隔離與 `state.dirty` 存檔重設；語言切換同步更新未編輯之預設題字。
    2. 資訊架構瘦身與單一視覺焦點：`#tempoSelect` 自 `#helpDialog` 移回 `#composeBar` 與拍數並排；「預覽接收端畫面」收進 `#shareDialog`，主頁底部 `#modeToggleBtn` 僅於接收模式顯示「編輯／自己編」；編輯模式唯一實心強調色留給 `#shareBtn`，接收模式留給 `#holdBtn`；`#toast` 升級 `popover="manual"`（R098 Top Layer）。
    3. 手搖把與紙帶手感升級：`BEATS_PER_REV` 由 `4` 調為 `8`（轉 2 圈聽完 16 拍），手機版 `.crank-panel` 改 `row-reverse` 並放大手搖把至 `136px` 貼合右手拇指熱區，`.preset-row` 改單行橫向滑動省首屏空間，編輯紙帶 `.sprocket-top` 補上 `1, 5, 9, 13` 拍號刻度，並為 192 格紙帶加入 roving `tabindex` 與方向鍵導覽。
  - `node tools/offline.mjs`：已重建 `offline.html`（`v002`）。
  - `node --test tools/verify.mjs`：**19/19 PASS**。
  - `node ../webapp-kit/tools/stability-lint.mjs music-strip`：**PASS（0 error, 0 warn）**。
  - `node ../webapp-kit/tools/stability-smoke.mjs music-strip`：**PASS（5/5 gates）**。
  - 無頭 Edge E2E（桌面 `1280×800`＋手機 `390×844`）：編輯／模板切換／8-12-16 拍／清空兩次確認與復原／產生 `#s=...` 壓縮分享連結／開啟接收端滑動紙帶視角／自動轉動推進拍數／`de` 長字與 `ar` RTL 零水平溢位／`file://` 直接開啟 `offline.html` 皆 **0 error**，並已視覺檢視桌面編輯、手機接收與圖示 PNG 修正 `[hidden]` 覆寫及手機按鈕排版。
- 實機待測：iPhone Safari（靜音鍵影響、加入主畫面圖示名稱、手搖把觸控順暢度）、Android Chrome（安裝與音訊輸出）、多裝置開啟 `#s=...` 接收端播放手感。

## 已知限制與下一步
- 本機 `gh` OAuth Token 目前缺少 `workflow` scope（僅有 `gist`, `read:org`, `repo`），無法直接推送 `.github/workflows/verify.yml`；已暫存於 [docs/verify.yml.example](verify.yml.example) 並於提交內移除 `.github/workflows/`。日後補授 `workflow` scope 後可移回 `.github/workflows/verify.yml`。
- 日後欲從 `Beta` 轉正式版時，須先依 `webapp-kit/docs/PERSONA-QA.md` 執行 5 角色黑盒假人驗貨並補做實機複查。
