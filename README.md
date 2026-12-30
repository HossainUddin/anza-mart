# ANZA MART — Product Management & Order Memo System

An exclusive, high-performance web application designed for **ANZA MART**, an upscale business operating in **Bangladesh**. Built with a **Deep Midnight Navy (`#0F172A`)** and **Champagne Gold (`#D4AF37`)** luxury minimalist aesthetic, this portal integrates **Google Sheets** as a cloud database and **Google Apps Script** as a serverless REST backend.

---

## 🌟 Key Features

### 1. Executive Dashboard
- **Real-Time KPIs**: Total active products in catalog, total memos generated, gross revenue in Bangladeshi Taka (৳), and net profit analytics.
- **Quick Operations Strip**: 1-click shortcuts for adding products, creating customer memos, registering categories, and syncing sheets.
- **Recent Order Memos**: Interactive table displaying latest orders with status tags and instant print access.

### 2. Product Management
- **Full Catalog Lifecycle**: Add, edit, delete, and live search products with category filter pills.
- **Cloudinary Image Integration**: Direct image URL support with real-time visual previews and responsive aspect ratios.
- **Automated Profit Analytics**: Enter purchase price, packaging costs, and selling price — the system automatically computes net unit profit and profit margin percentage.
- **Stock Tracking**: Automatic stock level badges (In Stock, Low Stock, Out of Stock).

### 3. POS Order Memo Management
- **Unique Memo Numbers**: Auto-generates unique memo identifiers (e.g. `AM-261013-4821`).
- **Bangladeshi Delivery Zone Presets**:
  - **Inside Dhaka**: Configurable default (৳60)
  - **Outside Dhaka**: Configurable default (৳130)
  - Custom delivery charge override option
- **Multi-Product Memo Builder**: Add multiple products, select from searchable catalog, adjust quantities with steppers, and auto-load selling prices.
- **Comprehensive Financial Calculation**: Computes line totals, order subtotal, delivery charges, discounts/advances, and Grand Total Payable.
- **Order Profit Breakdown (Admin Only)**: Analyzes net order profit after deducting product purchase and packaging expenses.
- **Official Printable Customer Invoice**: Generates a branded invoice with ANZA MART header, customer bill-to details, itemized table, and signature line, formatted for A4 or thermal receipt printers.

### 4. Category Management
- Categorize catalog items (e.g. *Luxury Perfumes*, *Leather Goods*, *Accessories*, *Signature Apparel*).
- Dynamic count of active products per category.
- Safe deletion validation (prevents deleting categories that still contain active products).

### 5. Team Management & Role-Based Access Control (RBAC)
- **Role Permissions**:
  - **Administrator (`admin`)**: Full control over products, purchase costs, profit margins, categories, team members, and system settings.
  - **Sales Staff (`staff`)**: Can create customer memos, view selling prices, and print invoices. Purchase prices, packaging expenses, and profit margins are hidden.
- **Password Security**: Passwords are salted and cryptographically hashed with **SHA-256** inside Google Apps Script. Plain text credentials are never saved.

### 6. Cloud Database & Backend
- **Database**: Google Sheets (6 organized sheets: `Products`, `Categories`, `Memos`, `MemoItems`, `TeamMembers`, `Settings`).
- **Backend API**: Google Apps Script web application providing JSON API responses (`doGet` and `doPost`).
- **Zero Lock-In**: Direct access to your raw spreadsheet data at any time from Google Drive.

---

## 🏗️ Technology Stack

| Component | Technology | Rationale |
| :--- | :--- | :--- |
| **Frontend UI** | HTML5, Tailwind CSS v3, Modern ES6+ JavaScript | Modern utility-first architecture, responsive, zero legacy CSS |
| **Styling** | Tailwind CSS v3 (Deep Midnight Navy & Champagne Gold) | Purged, minified production build with custom color palette |
| **Backend API** | Google Apps Script (Web App) | Serverless, free, zero upkeep, native Google Sheets API |
| **Database** | Google Sheets | Accessible anywhere, real-time collaboration, exportable |
| **Image Hosting** | Cloudinary CDN | High-performance media delivery for product photos |
| **Web Hosting** | GitHub Pages | Free, fast, automated HTTPS deployment |

---

## 📁 Project Directory Structure

```text
c:\Users\Hossain uddin\Desktop\Anza Mart\
├── index.html            # Main single-page application layout with Tailwind utilities
├── script.js             # Application state, calculations, API engine & UI renderer
├── src/
│   └── input.css         # Tailwind source entry point & print rules
├── dist/
│   └── output.css        # Minified, purged production Tailwind stylesheet
├── tailwind.config.js    # Custom ANZA MART theme colors, fonts, and shadows
├── package.json          # Build scripts (`npm run build:css`, `npm run watch:css`)
├── backend/
│   └── Code.gs           # Complete Google Apps Script backend code
├── SETUP_GUIDE.md        # Detailed guide for Google Sheets & Apps Script deployment
├── DEPLOYMENT.md         # Step-by-step instructions for GitHub Pages hosting
└── README.md             # Project documentation (this file)
```

---

## 🚀 Quick Start Guide

### 1. Run Locally
Open `index.html` in any modern web browser (Google Chrome, Microsoft Edge, Safari, Firefox). The application runs immediately in demo mode with sample luxury inventory and order records.

### 2. Connect Your Google Sheet
1. Read the comprehensive instructions in [`SETUP_GUIDE.md`](SETUP_GUIDE.md).
2. Create a Google Spreadsheet and paste [`backend/Code.gs`](backend/Code.gs) into Apps Script.
3. Deploy as a Web App with access set to **"Anyone"**.
4. In the website's **Settings** tab, paste the Web App URL and click **Test Connection**.

### 3. Deploy to GitHub Pages
Follow [`DEPLOYMENT.md`](DEPLOYMENT.md) to publish the website on GitHub Pages in under 2 minutes.

---

## 🔒 Security Best Practices
- **No Hardcoded Credentials**: Frontend code contains no API keys or database secrets.
- **Role-Based Redaction**: Product cost figures and profit margins are protected by role checks.
- **Salted SHA-256 Hashing**: Apps Script hashes passwords with unique salts before writing to Google Sheets.

---

## 📞 Support & Customization
Designed specifically for **ANZA MART** business operations in Bangladesh.
Currency: Bangladeshi Taka (**BDT ৳**).
Delivery Zones: **Inside Dhaka** & **Outside Dhaka**.
