# AGENTS.md — `music-strip`

- 本專案為獨立純靜態 Web App「手搖紙帶音樂盒（Music Strip）」，資料夾、GitHub 儲存庫與 Pages 路徑一致為 `music-strip`。
- 預設語言與公開 README 為英文；AI 協作、交接與知識文件使用繁體中文（台灣）。
- 共用規範以同層 `../webapp-kit/AGENTS.md`、`../webapp-kit/docs/TASTE.md`、`../webapp-kit/design.md`、`../webapp-kit/languages.md`、`../webapp-kit/legal.md`、`../webapp-kit/publishing.md` 為準；開工前先取寫入鎖 `node ../webapp-kit/tools/lock.mjs acquire music-strip <id> "<summary>"`。

## 產品定位與專案例外
- **核心體驗**：8／12／16 拍極簡打孔紙帶音樂盒，以 Web Audio 合成清脆黃銅音梳泛音與微弱木盒殘響；內建 5 首原創安靜模板（晚安、微雨、散步、晨光、窗邊），支援自由打孔編曲與短題字壓縮編進網址片段（`#s=...`）。
- **雙視角設計**：
  - 編輯模式（Compose）：固定紙帶格點＋移動黃銅指示線，避免打孔時目標移動。
  - 接收端模式（Receive，含 `#s=...` 連結開啟時自動進入）：固定左側黃銅音梳＋紙帶隨手搖把向右向左捲動撥響，不顯示編曲工具列。
- **R053 分享配置**：屬「成果／互動／帶參數分享型」，分享按鈕置於主畫面底部顯眼處（零伺服器上傳，壓縮進 `#s=...`）。
- **防誤觸與隱私**：清空需兩次點擊並提供復原（Undo）；開啟朋友分享的 `#s=...` 連結不會覆寫使用者既有的本機草稿；無背景無聲音訊防休眠；`localStorage` 僅用 `getItem/setItem/removeItem` 並包 `try/catch` 以相容歷史封存隔離。
- **首版標記**：`v001 · Beta`（`version.js` 維持 `const RELEASE = 'v001';`，畫面由 `app.js` 附加 ` · Beta`）。

## 常用指令
```powershell
node tools/icons.mjs                  # 重建 180/192/512 原創 PNG 圖示
node tools/offline.mjs                # 重建單檔離線版 offline.html
node tools/prepare-preview.mjs        # 準備預覽版號並重建 offline.html
node tools/preview.mjs 4173           # 本機預覽
node --test tools/verify.mjs          # 專案靜態與離線驗收測試
node ..\webapp-kit\tools\stability-lint.mjs music-strip
node ..\webapp-kit\tools\stability-smoke.mjs music-strip
```
