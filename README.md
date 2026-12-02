# 傘享政大｜政大雨傘租借系統 Prototype

國立政治大學「系統分析與設計」第五組期末專題。
政大校園共享雨傘租借系統的可操作網頁 Prototype：校內站點、時間計費、跨站歸還。

## 怎麼打開

**方法一：直接開檔案（不需要安裝任何東西）**
在 Finder 中雙擊 `index.html`，用 Chrome 或 Safari 開啟即可。

**方法二：GitHub Pages（課堂展示用）**
1. 把專案推上 GitHub（`kyria1106/SAD_Group5`）。
2. 到 GitHub 專案頁 → Settings → Pages → Source 選「Deploy from a branch」，Branch 選 `main`、資料夾選 `/ (root)` → Save。
3. 約 1 分鐘後，網址為 `https://kyria1106.github.io/SAD_Group5/`。

## 展示帳號

| 身分 | 帳號 | 密碼 |
|---|---|---|
| 學生 | 114306001 | 任意 |
| 教職員 | T10023 | 任意 |
| 訪客 | 手機 0912345678（驗證碼會顯示在畫面上） | — |
| 管理者 | admin | admin |

展示控制面板可以「時間快轉」（測試計費、逾期、遺失）與「重設展示資料」。
資料存在瀏覽器的 localStorage，只存在自己的電腦上；同時開啟 App 與後台兩個分頁，資料會即時連動。

## 資料夾結構

```
index.html          入口首頁
app.html            使用者 App（手機版介面）
admin.html          管理後台（電腦版介面）
css/
  base.css          共用設計規範（顏色、按鈕、卡片）
  app.css           App 樣式
  admin.css         後台樣式
js/
  data.js           模擬資料庫與業務規則（計費、借還、逾期遺失、調度）← 對應 ERD
  ui.js             共用元件（圖示、提示訊息、展示面板、校園地圖）
  app.js            App 各畫面（U-01～U-10）
  admin.js          後台各畫面（A-01～A-08）
docs/
  系統分析與設計_第五組.pdf          期中報告原檔（含組員個資，僅存本機，不上傳 GitHub）
  01_系統規格與設計決策.md           所有成果的共同依據＋AI 補充設計的決策理由
  02_成本效益分析_簡報版.md          成本、收入、損益兩平、敏感度分析（含資料來源）
  03_測試與導入計畫.md               Test & Implementation Plans
  04_期末簡報內容與講稿.md           12/8 簡報架構、講稿、展示流程、Q&A
  05_期末簡報_精簡版.md             15 分鐘口頭報告用的精簡版（13 頁投影片＋現場展示）
  screenshots/                      Prototype 截圖（可直接放進 PPT）
diagrams/
  activity/         Activity Diagrams AD-01～AD-07（.drawio 原始檔＋.png）
  erd/              ERD（.drawio 原始檔＋.png）
  slides/           簡報用精簡圖：借還傘核心流程、核心 ERD（.drawio＋.png）
```

## 修改圖表

用 draw.io（diagrams.net）桌面版或網頁版打開 `.drawio` 檔編輯，再「檔案 → 匯出為 → PNG」。

## 說明

本系統為課堂 Prototype，使用模擬資料，不含真實的資料庫、金流與智慧傘架設備。
