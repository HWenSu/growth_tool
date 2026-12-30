# 成長 OS（growth_tool）

個人成長與知識行動系統：把計畫、待辦、專注、習慣、學習與筆記放在同一份資料裡。

## 開始使用

需要 Node.js 22 以上。

```bash
npm install
npm run dev      # 開發，瀏覽器開啟 http://localhost:5173
npm test         # 執行測試
npm run build    # 型別檢查並產生正式版本
```

## 部署到 GitHub Pages

`main` 有新內容時，`.github/workflows/deploy.yml` 會自動測試、打包並更新網站。第一次使用前：

1. 免費帳號需要把 repo 改成公開（Settings → General → Danger Zone → Change visibility）
2. Settings → Pages → Source 選「GitHub Actions」

網站只包含程式。使用者的資料存在各自的瀏覽器裡，不會上傳。

## 資料夾

| 位置 | 用途 |
|---|---|
| `src/app` | 版型、路由、主題 |
| `src/app/nav.ts` | 導覽項目，新增頁面從這裡開始 |
| `src/core/types` | 所有資料的格式定義 |
| `src/core/repository` | 資料存取介面與瀏覽器（IndexedDB）實作 |
| `src/core/store` | 畫面使用的資料 store，更換後端時改這裡 |
| `src/core/images` | 圖片壓縮與 IndexedDB 儲存 |
| `src/core/timer` | 蕃茄鐘計時核心 |
| `src/core/sync` | 與 Google 試算表同步 |
| `gas/Code.gs` | 貼到試算表 Apps Script 的同步服務 |
| `src/core/backup` | JSON 匯出、匯入檢查與自動備份 |
| `src/core/services` | 商業規則，例如標籤不可重名 |
| `src/ui` | 共用元件：按鈕、抽屜、標籤、搜尋篩選列、提示 |
| `src/features` | 各功能模組 |
| `src/styles/tokens.css` | 色彩變數，改配色只動這裡 |

## Phase 1 進度

- [x] 1. 專案初始化與設計變數
- [x] 2. 版型與路由
- [x] 3. 資料層
- [x] 4. JSON 備份
- [x] 5. 共用元件
- [x] 6. Quick Capture 與精簡版專案
- [x] 7. 待辦
- [x] 8. 週計畫
- [x] 9. 蕃茄鐘
- [x] 10. 習慣
- [x] 11. 今日頁與收尾

## Phase 5 進度

- [x] 1. 每週規劃引導（`src/features/plan/WeeklySetup.tsx`）
- [x] 2. 月曆（`src/features/calendar`）
- [x] 3. 每日一行（`src/ui/DayLine.tsx`）
- [x] 4. 專案範本（`src/core/services/templates.ts`）
- [x] 5. 待辦批次操作（`src/core/services/taskBatch.ts`）
- [x] 6. 預估與實際時數（`src/core/services/estimates.ts`）
- [x] 7. 作品集案例圖片（`src/core/services/caseImages.ts`）
- [x] 8. 靈感圖庫（`src/core/services/imageIdeas.ts`）
- [x] 9. 貼網址自動帶入標題（`src/core/services/pageTitle.ts`、`gas/Code.gs`）
- [x] 10. 擴大儲存空間，文字資料改存 IndexedDB（`src/core/repository/db.ts`）
- [x] 11. 最近刪除（`src/core/services/trash.ts`）
- [x] 12. 每週自動備份到 Google 雲端硬碟（`gas/Code.gs`，選用）
- [x] 13. 快速跳轉，⌘K／Ctrl+K（`src/app/Jump.tsx`）
- [x] 14. 副業的產品與收入（`src/features/products`）

## Phase 4 進度

- [x] 1. 重複待辦
- [x] 2. 回顧筆記（週、月、年）
- [x] 3. 離線開啟（`src/app/sw.js`，檔案清單在打包時產生）
- [x] 4. 從其他 App 分享進來（Android 用分享選單，iPhone 用捷徑）
- [x] 5. 新增時看懂日期、重複與 #標籤（`src/core/utils/quickParse.ts`）
- [x] 6. 每日重溫
- [x] 7. 標籤相同的內容
- [x] 8. 作品集案例
- [x] 9. 每日摘要 Email（`gas/Code.gs`，選用）
- [x] 10. Google 日曆（`gas/Code.gs`，選用）

## Phase 3 進度

- [x] 1. 金句
- [x] 2. 語言複習
- [x] 3. 年／月總覽（含年目標與月目標）
- [x] 4. 表格筆記

## Phase 2 進度

- [x] 1. 專案看板與里程碑
- [x] 2. 文章
- [x] 3. 閱讀
- [x] 4. 課程
- [x] 5. 問答

## Phase 1.5 進度

- [x] 1. 同步核心：所有資料與圖片在多台裝置間同步
- 匯入既有的 Google Sheets 待辦：已決定不做

設定步驟在程式的「設定 → 同步」。網址與金鑰只存在使用者的裝置，不要寫進程式碼。
修改 `gas/Code.gs` 後，使用者需要重新貼上，並在「管理部署作業」選新版本。
