# Dev Map Lab 專案架構

Dev Map Lab 在 build 階段編譯教材，瀏覽器負責練習與 IndexedDB。會員可選擇把備份送到 Neon。整體模組說明見 [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md)。

## 看你要改哪條路徑

| 任務                       | 從這裡讀                                                                                                                                                                                                                 | 如何確認                                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 新增教材或修改題型         | [教材目錄](../../content/catalog.json) → [loadContent](../../src/content/load.ts) → [單元頁](../../src/app/learn/%5Bslug%5D/page.tsx)。頁面依 lesson ID 產生靜態路由，將教材和題目交給工作區。                           | `bun run content:check` 核對教材約束，再建置確認路由。                                                                                               |
| 修改程式題的回傳或停止條件 | [題目元件](../../src/components/question-panel.tsx) 呼叫 [code-client](../../src/core/code-client.ts)，由 [Worker](../../src/workers/code.worker.ts) 驗證請求後使用 QuickJS 執行。停止、逾時與回應格式均由 client 處理。 | [執行器測試](../../tests/code-runner.test.ts)；介面另驗證中止操作。                                                                                  |
| 修改筆記或會員備份         | [workspace](../../src/storage/workspace.ts) 管理畫面狀態，[database](../../src/storage/database.ts) 依 guest／帳號開啟 Dexie 資料庫。雲端備份另外經 [cloud](../../src/auth/cloud.ts) 驗證 owner 與 revision。            | [儲存測試](../../tests/storage.test.ts)、[會員工作區測試](../../tests/member-workspaces.test.ts)；實際服務另見[會員指南](../../docs/MEMBERSHIP.md)。 |

提交前的完整本機檢查是 `bun run verify`；會員 OTP 寄信與跨裝置還原需在已設定的開發環境驗證。
