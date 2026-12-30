# ANZA MART - Google Sheets & Apps Script Setup Guide

This guide provides the exact step-by-step instructions to set up your persistent **Google Sheets** database, deploy the **Google Apps Script** backend API, and connect it to your ANZA MART management portal.

---

## Part 1: Setting Up Google Sheets

1. Open your web browser and navigate to [Google Sheets](https://sheets.google.com).
2. Click **Blank spreadsheet** to create a new sheet.
3. Rename the spreadsheet in the top-left corner to:
   ```text
   ANZA MART Database
   ```
4. You do not need to manually create columns or tabs — our backend script will automatically build and format all 6 sheets (`Products`, `Categories`, `Memos`, `MemoItems`, `TeamMembers`, `Settings`) on the first run.

---

## Part 2: Deploying Google Apps Script Backend

1. In your new Google Spreadsheet, click on the top menu:
   **Extensions > Apps Script**.
2. A new tab will open with the Apps Script code editor.
3. In the left panel, you will see a file named `Code.gs`.
4. Delete all existing code in the editor.
5. Open the file `backend/Code.gs` from this project, copy its entire contents, and paste it into the Apps Script editor.
6. Click the **Save** icon (disk icon or `Ctrl + S`).

### Initializing the Database Tables:
7. In the toolbar at the top of the Apps Script editor, locate the function dropdown (next to "Debug").
8. Select the function **`setupDatabase`**.
9. Click **Run**.
10. Google will prompt: **"Authorization required"**.
    - Click **Review permissions**.
    - Choose your Google account.
    - Click **Advanced** (small link at bottom).
    - Click **Go to Untitled project (unsafe)** (this is safe because it is your own script).
    - Click **Allow**.
11. The script will execute and print `Execution completed`.
12. Go back to your Google Sheets tab — you will see all 6 tabs created with golden-on-navy headers and default seed data!

---

## Part 3: Deploying as a Web App (Public API)

To allow your ANZA MART website (hosted on GitHub Pages or locally) to save and read data:

1. In the Apps Script editor, click the blue **Deploy** button in the top right.
2. Select **New deployment**.
3. Next to "Select type", click the gear icon (⚙️) and choose **Web app**.
4. Configure the settings:
   - **Description**: `ANZA MART Production API v1`
   - **Execute as**: `Me (your_email@gmail.com)`
   - **Who has access**: `Anyone` *(Crucial: This allows the frontend website to send requests without requiring users to log into your Google Account)*
5. Click **Deploy**.
6. Copy the **Web App URL**. It will look like:
   ```text
   https://script.google.com/macros/s/AKfycbx.../exec
   ```

---

## Part 4: Connecting the Web App to ANZA MART

1. Open your ANZA MART website (`index.html`).
2. Navigate to the **Settings** tab.
3. Under **Google Apps Script Backend API**, paste your copied Web App URL into the **Apps Script Web App URL** input field.
4. Click **Test Connection**.
5. You will see a toast notification: `Success! Google Sheets backend is connected.`
6. The status pill at the top of the screen will turn green: `🟢 Google Sheets Connected`.
7. Click **Save Settings**.

---

## Part 5: Cloudinary Image Upload Guide

For lightning-fast image loading and CDN delivery of your luxury product photos:

1. Create a free account at [Cloudinary](https://cloudinary.com).
2. Go to your Cloudinary **Media Library**.
3. Upload high-resolution product photos.
4. Click the link/copy icon on any uploaded photo to get the direct URL:
   ```text
   https://res.cloudinary.com/your-cloud-name/image/upload/v1234567890/sample-product.jpg
   ```
5. In ANZA MART, when adding or editing a product, paste this URL into the **Cloudinary Image URL** field.
6. The live image preview will instantly display the photo!

---

## Part 6: Default Accounts & Roles

Once initialized, the database includes two default accounts:

| Role | Email | Password | Permissions |
| :--- | :--- | :--- | :--- |
| **Administrator** | `admin@anzamart.com` | `anza1234` | Full access: View/Edit all products, costs & profit margins, team management, delivery settings. |
| **Sales Staff** | `staff@anzamart.com` | `staff1234` | Memo creation & invoice printing, product catalog view (purchase costs & profit margins hidden). |

> **Security Note:** You can change these passwords or add new team members at any time under the **Team** tab in your admin dashboard. Passwords are cryptographically salted and hashed using **SHA-256** inside Google Apps Script before storage.
