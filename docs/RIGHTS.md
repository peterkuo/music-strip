# music-strip 素材與授權

起始外殼、Service Worker 雙快取架構、通用翻譯與工具腳本來自本機 `webapp-kit`（TaiOne / MIT License），保留原聲明。產品核心程式（`strip.js`、`audio.js`、`app.js`）、5 首預設短曲與 180/192/512 圖示皆為本次原創撰寫。TaiOne 僅作個人筆名，沿用既有商標查核紀錄。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| `strip.js`（12 音音階、5 首原創模板、位元打包 Base64url 編解碼） | TaiOne / MIT License | 可自由修改與再散布，保留版權聲明 | `LICENSE`、`offline.html`（2026-12-25） |
| `audio.js`（Web Audio 黃銅音梳泛音與木盒脈衝殘響即時合成） | TaiOne / MIT License | 零外部音訊素材，可自由修改與再散布 | `LICENSE`、`offline.html`（2026-12-25） |
| `icons/app-180.png`、`app-192.png`、`app-512.png`（由 `tools/icons.mjs` 程式繪製） | TaiOne / MIT License | 零外部圖庫或字型素材 | `icons/`（2026-12-25） |
| 系統字型與內嵌 SVG 線條圖示 | 裝置系統字型／TaiOne 自繪 SVG | 零執行期外部 CDN | `index.html`、`style.css`（2026-12-25） |

## 歷史版本

首版發布為 `v001 · Beta`，`history/index.json` 為 `[]`。後續發布將自已確認之正式提交封存隔離單檔，並逐版核對授權與儲存鍵隔離。

## 瀏覽統計（2026-12-25）

僅正式站（`https://peterkuo.github.io/music-strip/`）以 GoatCounter 計數端點統計固定路徑 `/music-strip/` 的連線瀏覽，排除 `#s=...` 片段、參數、題字內容、本機預覽與離線單檔。
