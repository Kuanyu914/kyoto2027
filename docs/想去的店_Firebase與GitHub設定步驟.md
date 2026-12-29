# 「想去的店」雲端同步：Firebase + GitHub Pages 設定步驟

目標：網頁放在 GitHub Pages，「想去的店」存在 Firebase，每支 iPhone 用同一個 Google 帳號登入就看到同一份。

> 網站選單名稱可能和這裡寫的略有不同；畫面對不上時截圖給 Claude。

## A. 建 Firebase 專案（約 10 分鐘）

1. 開 https://console.firebase.google.com ，用你的 Google 帳號登入 → 「建立專案」。名稱隨意（例：kyoto2027），Google Analytics 可以關掉。
2. 左側「Build／建構」→ **Firestore Database** →「建立資料庫」→ 位置選 `asia-east1`（台灣）或 `asia-northeast1`（東京）→ 選「正式版模式（production mode）」。
3. 同一頁上方切到「**規則 / Rules**」，整段換成下面這段，把 Gmail 換成你要登入的帳號（多個用逗號隔開），按「發布」：

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /wishlist/{id} {
         allow read, write: if request.auth != null
           && request.auth.token.email in ['你的帳號@gmail.com'];
       }
     }
   }
   ```

   這段的意思：只有清單裡的 Google 帳號能讀寫「想去的店」，其他人就算拿到網址也看不到。

4. 左側 **Authentication** →「開始使用」→「登入方式 / Sign-in method」→ 啟用 **Google** → 選支援信箱 → 儲存。
5. 左上齒輪「專案設定」→ 下方「你的應用程式」→ 點 `</>`（網頁）圖示 → 隨便取名 → 註冊。畫面會出現一段 `const firebaseConfig = { apiKey: ..., ... }`，**把這段複製給 Claude**，或自己貼進 `2027_app_v2.html` 搜尋 `const FIREBASE_CONFIG = null;` 那一行，把 `null` 換成 `{ ... }` 那段。

   這段 config 本來就會出現在公開網頁裡，不算密碼；真正擋人的是第 3 步的規則。

## B. 放上 GitHub Pages

1. 到 https://github.com → 右上「+」→ New repository → 名稱例如 `kyoto2027`。
   - 免費帳號的 Pages 要求 repo 是 **Public**，代表行程內容（航班、飯店名）任何人拿到網址都看得到；「想去的店」不會外流（有規則擋）。
2. 進 repo →「Add file」→「Upload files」→ 拖入 `2027_app_v2.html` → Commit。
3. repo 的「Settings」→ 左側「Pages」→ Source 選「Deploy from a branch」→ Branch 選 `main`、資料夾 `/ (root)` → Save。
4. 等 1–2 分鐘，網址會是：`https://你的帳號.github.io/kyoto2027/2027_app_v2.html`

## C. 讓 Firebase 接受這個網址登入

Firebase → Authentication →「設定 / Settings」→「授權網域 / Authorized domains」→ 新增 `你的帳號.github.io`。

## D. 每支 iPhone

1. Safari 開 B-4 的網址 → 底部「🏮 想去的店」→「Google 登入」。
2. 想加到主畫面：分享 → 加入主畫面。主畫面版和 Safari 的登入是分開的，主畫面版要再登入一次。
3. 沒網路時清單仍看得到（離線快取）；離線新增的店會在恢復網路後自動上傳。

## 目前實際設定（2026-11-24 完成）

- 網址：https://kuanyu914.github.io/kyoto2027/2027_app_v2.html
- GitHub repo：https://github.com/Kuanyu914/kyoto2027 （Public，Pages 從 `main` 的 `/ (root)` 發布）
- Firebase 專案：`kyoto2027-ddaf4`；Firestore 集合 `wishlist`；授權網域已加 `kuanyu914.github.io`

## 之後改網頁

整個專案都在 GitHub repo 裡，不用再手動上傳檔案。修改合併進 `main` 後，網站通常一兩分鐘內更新，Firebase 上的資料不受影響。

- **請 Claude 改**：開 `claude.ai/code` → 選 `Kuanyu914/kyoto2027` → 說要改什麼，並請它改完合併到 `main`。
- **自己改小地方**：在 GitHub 網頁打開檔案 → 按鉛筆圖示修改 → Commit changes。
- **在電腦的資料夾改**：先 `git pull` 抓最新版，改完再 `git add -A`、`git commit`、`git push`。
