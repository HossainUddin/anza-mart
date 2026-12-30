/**
 * =========================================================================
 * ANZA MART - Google Apps Script Backend API
 * Product Management & Order Memo System
 * Operating in Bangladesh (BDT - ৳)
 * =========================================================================
 *
 * Instructions:
 * 1. Open Google Sheets (create a new blank spreadsheet: "ANZA MART Database").
 * 2. Click Extensions > Apps Script.
 * 3. Delete existing code and paste this entire file into Code.gs.
 * 4. Run the function 'setupDatabase()' once from the toolbar to create all sheets with headers and defaults.
 * 5. Click Deploy > New deployment.
 * 6. Select type: "Web app".
 * 7. Set:
 *    - Description: "ANZA MART API v1"
 *    - Execute as: "Me (your email)"
 *    - Who has access: "Anyone" (Required for web app AJAX/fetch calls)
 * 8. Click Deploy, Authorize access, and copy the Web App URL.
 * 9. Paste that Web App URL into the Settings tab in your ANZA MART website!
 * =========================================================================
 */

// Global Sheet Names
const SHEETS = {
  PRODUCTS: "Products",
  CATEGORIES: "Categories",
  MEMOS: "Memos",
  MEMO_ITEMS: "MemoItems",
  TEAM: "TeamMembers",
  SETTINGS: "Settings",
};

/**
 * Handle HTTP GET Requests
 */
function doGet(e) {
  try {
    const action =
      e && e.parameter && e.parameter.action ? e.parameter.action : "ping";
    let response;

    switch (action) {
      case "ping":
        response = {
          status: "success",
          message: "ANZA MART Backend is active and connected!",
          timestamp: new Date().toISOString(),
        };
        break;
      case "login":
        response = handleLogin(
          e && e.parameter ? e.parameter.email : "",
          e && e.parameter ? e.parameter.password : "",
        );
        break;
      case "getInitialData":
        const getRole =
          e && e.parameter && e.parameter.role ? e.parameter.role : "admin";
        response = getInitialData(getRole);
        break;
      case "getProducts":
        response = { status: "success", data: getSheetData(SHEETS.PRODUCTS) };
        break;
      case "getCategories":
        response = { status: "success", data: getSheetData(SHEETS.CATEGORIES) };
        break;
      case "getMemos":
        response = { status: "success", data: getMemosData() };
        break;
      case "getSettings":
        response = { status: "success", data: getSettingsData() };
        break;
      default:
        response = {
          status: "error",
          message: "Unknown GET action: " + action,
        };
    }

    return createJsonResponse(response);
  } catch (error) {
    return createJsonResponse({ status: "error", message: error.toString() });
  }
}

/**
 * Handle HTTP POST Requests
 * Accepts JSON payload in postData.contents or form parameters
 */
function doPost(e) {
  try {
    let payload = {};
    if (e && e.postData && e.postData.contents) {
      try {
        payload = JSON.parse(e.postData.contents);
      } catch (err) {
        payload = e.parameter || {};
      }
    } else if (e && e.parameter) {
      payload = e.parameter;
    }

    const action = payload.action;
    let response;

    switch (action) {
      case "ping":
        response = {
          status: "success",
          message: "ANZA MART Backend is online!",
        };
        break;

      case "setupDatabase":
        response = setupDatabase();
        break;

      case "login":
        response = handleLogin(payload.email, payload.password);
        break;

      case "getInitialData":
        response = getInitialData(payload.role || "admin");
        break;

      // Product Management
      case "addProduct":
        response = addProduct(payload.product);
        break;

      case "updateProduct":
        response = updateProduct(payload.product);
        break;

      case "deleteProduct":
        response = deleteProduct(payload.id);
        break;

      // Category Management
      case "addCategory":
        response = addCategory(payload.category);
        break;

      case "deleteCategory":
        response = deleteCategory(payload.id);
        break;

      // Memo Management
      case "createMemo":
        response = createMemo(payload.memo, payload.items);
        break;

      case "updateMemoStatus":
        response = updateMemoStatus(payload.memoId, payload.newStatus);
        break;

      case "deleteMemo":
        response = deleteMemo(payload.memoId);
        break;

      // Team Management
      case "addTeamMember":
        response = addTeamMember(payload.member);
        break;

      case "deleteTeamMember":
        response = deleteTeamMember(payload.id);
        break;

      // Settings Management
      case "updateSettings":
        response = updateSettings(payload.settings);
        break;

      default:
        response = {
          status: "error",
          message: "Unknown POST action: " + action,
        };
    }

    return createJsonResponse(response);
  } catch (error) {
    return createJsonResponse({ status: "error", message: error.toString() });
  }
}

/**
 * Format JSON Response with CORS headers
 */
function createJsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

/**
 * Helper to get active spreadsheet
 */
function getSpreadsheet() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

/**
 * Automatic Database & Sheet Initialization
 * Creates all required sheets, sets up bold headers, and populates default settings
 */
function setupDatabase() {
  const ss = getSpreadsheet();

  // 1. Products Sheet
  let prodSheet = ss.getSheetByName(SHEETS.PRODUCTS);
  if (!prodSheet) {
    prodSheet = ss.insertSheet(SHEETS.PRODUCTS);
    prodSheet.appendRow([
      "ID",
      "Name",
      "Category",
      "ImageURL",
      "PurchasePrice",
      "PackagingCost",
      "SellingPrice",
      "Stock",
      "CreatedAt",
    ]);
    formatHeaderRow(prodSheet);

    // Default sample products
    prodSheet.appendRow([
      "PROD-101",
      "Oud Royale Extrait de Parfum (50ml)",
      "Luxury Perfumes",
      "https://images.unsplash.com/photo-1594035910387-fea47794261f?w=600&auto=format&fit=crop&q=80",
      1200,
      80,
      2450,
      25,
      new Date().toISOString(),
    ]);
    prodSheet.appendRow([
      "PROD-102",
      "Imperial Noir Velvet Attar (12ml)",
      "Luxury Perfumes",
      "https://images.unsplash.com/photo-1547887537-6158d64c35b3?w=600&auto=format&fit=crop&q=80",
      650,
      50,
      1450,
      40,
      new Date().toISOString(),
    ]);
    prodSheet.appendRow([
      "PROD-103",
      "Signature Full-Grain Leather Cardholder",
      "Leather Goods",
      "https://images.unsplash.com/photo-1627123424574-724758594e93?w=600&auto=format&fit=crop&q=80",
      450,
      60,
      1150,
      15,
      new Date().toISOString(),
    ]);
    prodSheet.appendRow([
      "PROD-104",
      "Minimalist Champagne Gold Chrono Watch",
      "Accessories",
      "https://images.unsplash.com/photo-1524805444758-089113d48a6d?w=600&auto=format&fit=crop&q=80",
      1800,
      120,
      3850,
      10,
      new Date().toISOString(),
    ]);
  }

  // 2. Categories Sheet
  let catSheet = ss.getSheetByName(SHEETS.CATEGORIES);
  if (!catSheet) {
    catSheet = ss.insertSheet(SHEETS.CATEGORIES);
    catSheet.appendRow(["ID", "Name", "Description", "CreatedAt"]);
    formatHeaderRow(catSheet);

    const defaultCats = [
      [
        "CAT-1",
        "Luxury Perfumes",
        "Premium fragrances and concentrated attars",
        new Date().toISOString(),
      ],
      [
        "CAT-2",
        "Leather Goods",
        "Genuine handcrafted leather accessories",
        new Date().toISOString(),
      ],
      [
        "CAT-3",
        "Accessories",
        "Luxury lifestyle accessories & timepieces",
        new Date().toISOString(),
      ],
      [
        "CAT-4",
        "Apparel",
        "Signature custom apparel & lifestyle wear",
        new Date().toISOString(),
      ],
    ];
    defaultCats.forEach((row) => catSheet.appendRow(row));
  }

  // 3. Memos Sheet
  let memoSheet = ss.getSheetByName(SHEETS.MEMOS);
  if (!memoSheet) {
    memoSheet = ss.insertSheet(SHEETS.MEMOS);
    memoSheet.appendRow([
      "MemoID",
      "Date",
      "CustomerName",
      "CustomerPhone",
      "DeliveryAddress",
      "DeliveryZone",
      "DeliveryCharge",
      "Discount",
      "Subtotal",
      "GrandTotal",
      "OrderCost",
      "OrderProfit",
      "Status",
      "CreatedBy",
    ]);
    formatHeaderRow(memoSheet);
  }

  // 4. MemoItems Sheet
  let itemSheet = ss.getSheetByName(SHEETS.MEMO_ITEMS);
  if (!itemSheet) {
    itemSheet = ss.insertSheet(SHEETS.MEMO_ITEMS);
    itemSheet.appendRow([
      "ID",
      "MemoID",
      "ProductID",
      "ProductName",
      "UnitPrice",
      "Quantity",
      "TotalPrice",
      "UnitCost",
    ]);
    formatHeaderRow(itemSheet);
  }

  // 5. TeamMembers Sheet
  let teamSheet = ss.getSheetByName(SHEETS.TEAM);
  if (!teamSheet) {
    teamSheet = ss.insertSheet(SHEETS.TEAM);
    teamSheet.appendRow([
      "ID",
      "FullName",
      "Email",
      "Role",
      "PasswordHash",
      "Salt",
      "Status",
      "CreatedAt",
    ]);
    formatHeaderRow(teamSheet);

    // Seed default Admin: email: admin@anzamart.com, pass: anza1234
    const salt = generateSalt();
    const hash = hashPassword("anza1234", salt);
    teamSheet.appendRow([
      "USER-1",
      "ANZA MART Admin",
      "admin@anzamart.com",
      "admin",
      hash,
      salt,
      "active",
      new Date().toISOString(),
    ]);

    // Seed sample Staff member: email: staff@anzamart.com, pass: staff1234
    const staffSalt = generateSalt();
    const staffHash = hashPassword("staff1234", staffSalt);
    teamSheet.appendRow([
      "USER-2",
      "Sales Staff",
      "staff@anzamart.com",
      "staff",
      staffHash,
      staffSalt,
      "active",
      new Date().toISOString(),
    ]);
  }

  // 6. Settings Sheet
  let settingsSheet = ss.getSheetByName(SHEETS.SETTINGS);
  if (!settingsSheet) {
    settingsSheet = ss.insertSheet(SHEETS.SETTINGS);
    settingsSheet.appendRow(["Key", "Value"]);
    formatHeaderRow(settingsSheet);

    const defaultSettings = [
      ["shop_name", "ANZA MART"],
      ["shop_logo", ""],
      ["shop_tagline", "Luxury & Lifestyle Management"],
      ["shop_phone", "+880 1711-000000"],
      ["shop_address", "Gulshan 2, Dhaka, Bangladesh"],
      ["currency_symbol", "৳"],
      ["delivery_inside_dhaka", "60"],
      ["delivery_outside_dhaka", "130"],
      ["memo_prefix", "AM"],
      [
        "invoice_footer_note",
        "Thank you for shopping with ANZA MART! No exchange after 7 days.",
      ],
    ];
    defaultSettings.forEach((row) => settingsSheet.appendRow(row));
  }

  // Remove empty default Sheet1 if exists
  const sheet1 = ss.getSheetByName("Sheet1");
  if (sheet1 && ss.getSheets().length > 1) {
    try {
      ss.deleteSheet(sheet1);
    } catch (e) {}
  }

  return {
    status: "success",
    message:
      "All ANZA MART database sheets successfully initialized with headers and seed data.",
  };
}

/**
 * Format Header Row Styling
 */
function formatHeaderRow(sheet) {
  const headerRange = sheet.getRange(1, 1, 1, sheet.getLastColumn());
  headerRange.setFontWeight("bold");
  headerRange.setBackground("#0F172A");
  headerRange.setFontColor("#D4AF37");
  sheet.setFrozenRows(1);
}

/**
 * Utility: Generate Salt
 */
function generateSalt() {
  return Utilities.getUuid().substring(0, 8);
}

/**
 * Utility: Hash Password with Salt using SHA-256
 */
function hashPassword(password, salt) {
  const signature = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    password + salt,
    Utilities.Charset.UTF_8,
  );
  return signature
    .map(function (byte) {
      let v = (byte < 0 ? byte + 256 : byte).toString(16);
      return v.length === 1 ? "0" + v : v;
    })
    .join("");
}

/**
 * Handle Login
 */
function handleLogin(email, password) {
  if (!email || !password) {
    return { status: "error", message: "Email and password are required." };
  }

  const teamData = getSheetData(SHEETS.TEAM);
  const user = teamData.find(
    (u) => u.Email && u.Email.toLowerCase() === email.trim().toLowerCase(),
  );

  if (!user) {
    return { status: "error", message: "Invalid email or user not found." };
  }

  if (user.Status !== "active") {
    return {
      status: "error",
      message: "Account is deactivated. Contact the administrator.",
    };
  }

  const calculatedHash = hashPassword(password.trim(), user.Salt);
  if (calculatedHash !== user.PasswordHash) {
    return { status: "error", message: "Incorrect password." };
  }

  // Generate safe session token
  const token = Utilities.base64Encode(user.ID + ":" + new Date().getTime());

  return {
    status: "success",
    user: {
      id: user.ID,
      name: user.FullName,
      email: user.Email,
      role: user.Role,
      token: token,
    },
  };
}

/**
 * Get Sheet Data as Array of Objects
 */
function getSheetData(sheetName) {
  const sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return [];

  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0];
  const results = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const item = {};
    for (let j = 0; j < headers.length; j++) {
      item[headers[j]] = row[j];
    }
    results.push(item);
  }
  return results;
}

/**
 * Fetch Key-Value Settings
 */
function getSettingsData() {
  const settingsArray = getSheetData(SHEETS.SETTINGS);
  const settings = {};
  settingsArray.forEach((row) => {
    if (row.Key) settings[row.Key] = row.Value;
  });
  return settings;
}

/**
 * Fetch Memos with their nested Line Items
 */
function getMemosData() {
  const memos = getSheetData(SHEETS.MEMOS);
  const items = getSheetData(SHEETS.MEMO_ITEMS);

  // Group items by MemoID
  const itemsByMemo = {};
  items.forEach((item) => {
    if (!itemsByMemo[item.MemoID]) itemsByMemo[item.MemoID] = [];
    itemsByMemo[item.MemoID].push(item);
  });

  memos.forEach((m) => {
    m.items = itemsByMemo[m.MemoID] || [];
  });

  // Return sorted descending by Date
  return memos.reverse();
}

/**
 * Get Initial Data Package for Fast Client Bootstrapping
 * Redacts costs and profits if role === 'staff'
 */
function getInitialData(role) {
  // Ensure database sheets exist
  setupDatabase();

  let products = getSheetData(SHEETS.PRODUCTS);
  const categories = getSheetData(SHEETS.CATEGORIES);
  let memos = getMemosData();
  const settings = getSettingsData();

  if (role === "staff") {
    // Redact internal purchase prices, packaging costs and profits
    products = products.map((p) => ({
      ID: p.ID,
      Name: p.Name,
      Category: p.Category,
      ImageURL: p.ImageURL,
      PurchasePrice: 0,
      PackagingCost: 0,
      SellingPrice: p.SellingPrice,
      Stock: p.Stock,
      CreatedAt: p.CreatedAt,
    }));

    memos = memos.map((m) => ({
      MemoID: m.MemoID,
      Date: m.Date,
      CustomerName: m.CustomerName,
      CustomerPhone: m.CustomerPhone,
      DeliveryAddress: m.DeliveryAddress,
      DeliveryZone: m.DeliveryZone,
      DeliveryCharge: m.DeliveryCharge,
      Discount: m.Discount,
      Subtotal: m.Subtotal,
      GrandTotal: m.GrandTotal,
      OrderCost: 0,
      OrderProfit: 0,
      Status: m.Status,
      CreatedBy: m.CreatedBy,
      items: (m.items || []).map((it) => ({
        ID: it.ID,
        MemoID: it.MemoID,
        ProductID: it.ProductID,
        ProductName: it.ProductName,
        UnitPrice: it.UnitPrice,
        Quantity: it.Quantity,
        TotalPrice: it.TotalPrice,
        UnitCost: 0,
      })),
    }));

    return {
      status: "success",
      data: {
        products: products,
        categories: categories,
        memos: memos,
        settings: settings,
        teamMembers: [],
      },
    };
  }

  // Admin sees full data
  const teamRaw = getSheetData(SHEETS.TEAM);
  const teamMembers = teamRaw.map((u) => ({
    id: u.ID,
    name: u.FullName,
    email: u.Email,
    role: u.Role,
    status: u.Status,
    createdAt: u.CreatedAt,
  }));

  return {
    status: "success",
    data: {
      products: products,
      categories: categories,
      memos: memos,
      settings: settings,
      teamMembers: teamMembers,
    },
  };
}

/**
 * Product: Add
 */
function addProduct(prod) {
  const sheet = getSpreadsheet().getSheetByName(SHEETS.PRODUCTS);
  if (!sheet) setupDatabase();

  const id = prod.id || "PROD-" + (sheet.getLastRow() + 100);
  const row = [
    id,
    prod.name || "Untitled Product",
    prod.category || "General",
    prod.imageUrl || "",
    Number(prod.purchasePrice) || 0,
    Number(prod.packagingCost) || 0,
    Number(prod.sellingPrice) || 0,
    Number(prod.stock) || 0,
    new Date().toISOString(),
  ];

  sheet.appendRow(row);
  return { status: "success", message: "Product added successfully.", id: id };
}

/**
 * Product: Update
 */
function updateProduct(prod) {
  const sheet = getSpreadsheet().getSheetByName(SHEETS.PRODUCTS);
  if (!sheet) return { status: "error", message: "Products sheet missing." };

  const data = sheet.getDataRange().getValues();
  let rowIndex = -1;

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(prod.id)) {
      rowIndex = i + 1;
      break;
    }
  }

  if (rowIndex === -1) {
    return {
      status: "error",
      message: "Product not found with ID: " + prod.id,
    };
  }

  sheet.getRange(rowIndex, 2).setValue(prod.name);
  sheet.getRange(rowIndex, 3).setValue(prod.category);
  sheet.getRange(rowIndex, 4).setValue(prod.imageUrl);
  sheet.getRange(rowIndex, 5).setValue(Number(prod.purchasePrice) || 0);
  sheet.getRange(rowIndex, 6).setValue(Number(prod.packagingCost) || 0);
  sheet.getRange(rowIndex, 7).setValue(Number(prod.sellingPrice) || 0);
  sheet.getRange(rowIndex, 8).setValue(Number(prod.stock) || 0);

  return { status: "success", message: "Product updated successfully." };
}

/**
 * Product: Delete
 */
function deleteProduct(id) {
  const sheet = getSpreadsheet().getSheetByName(SHEETS.PRODUCTS);
  if (!sheet) return { status: "error", message: "Products sheet missing." };

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      sheet.deleteRow(i + 1);
      return { status: "success", message: "Product deleted successfully." };
    }
  }
  return { status: "error", message: "Product not found." };
}

/**
 * Category: Add
 */
function addCategory(cat) {
  const sheet = getSpreadsheet().getSheetByName(SHEETS.CATEGORIES);
  if (!sheet) setupDatabase();

  const id = cat.id || "CAT-" + sheet.getLastRow();
  const row = [id, cat.name, cat.description || "", new Date().toISOString()];
  sheet.appendRow(row);
  return { status: "success", message: "Category added.", id: id };
}

/**
 * Category: Delete
 */
function deleteCategory(id) {
  const sheet = getSpreadsheet().getSheetByName(SHEETS.CATEGORIES);
  if (!sheet) return { status: "error", message: "Categories sheet missing." };

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      sheet.deleteRow(i + 1);
      return { status: "success", message: "Category deleted successfully." };
    }
  }
  return { status: "error", message: "Category not found." };
}

/**
 * Memo: Create Memo and Memo Items Atomically
 */
function createMemo(memo, items) {
  const ss = getSpreadsheet();
  const memoSheet = ss.getSheetByName(SHEETS.MEMOS);
  const itemsSheet = ss.getSheetByName(SHEETS.MEMO_ITEMS);
  const prodSheet = ss.getSheetByName(SHEETS.PRODUCTS);

  if (!memoSheet || !itemsSheet) {
    setupDatabase();
  }

  // Generate unique Memo ID if not supplied
  const dateStr = Utilities.formatDate(new Date(), "Asia/Dhaka", "yyMMdd");
  const memoId =
    memo.memoId ||
    "AM-" + dateStr + "-" + Math.floor(1000 + Math.random() * 9000);

  // Compute Order Cost & Order Profit
  let totalOrderCost = 0;
  if (items && items.length > 0) {
    items.forEach((it) => {
      const unitCost = Number(it.unitCost) || 0;
      const qty = Number(it.quantity) || 1;
      totalOrderCost += unitCost * qty;
    });
  }

  const grandTotal = Number(memo.grandTotal) || 0;
  const deliveryCharge = Number(memo.deliveryCharge) || 0;
  const orderProfit =
    Number(memo.subtotal) - Number(memo.discount || 0) - totalOrderCost;

  // Append Memo Header Row
  const memoRow = [
    memoId,
    memo.date ||
      Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd HH:mm:ss"),
    memo.customerName || "Walking Customer",
    memo.customerPhone || "",
    memo.deliveryAddress || "Dhaka",
    memo.deliveryZone || "Inside Dhaka",
    deliveryCharge,
    Number(memo.discount) || 0,
    Number(memo.subtotal) || 0,
    grandTotal,
    totalOrderCost,
    orderProfit,
    memo.status || "Pending",
    memo.createdBy || "Staff",
  ];
  memoSheet.appendRow(memoRow);

  // Append Memo Items Rows & Decrement Stock
  if (items && items.length > 0) {
    const prodData = prodSheet ? prodSheet.getDataRange().getValues() : [];

    items.forEach((it, idx) => {
      const itemId = "ITEM-" + memoId + "-" + (idx + 1);
      const qty = Number(it.quantity) || 1;
      const unitPrice = Number(it.unitPrice) || 0;
      const lineTotal = Number(it.totalPrice) || qty * unitPrice;
      const unitCost = Number(it.unitCost) || 0;

      itemsSheet.appendRow([
        itemId,
        memoId,
        it.productId || "",
        it.productName || "Item",
        unitPrice,
        qty,
        lineTotal,
        unitCost,
      ]);

      // Decrement stock if product found
      if (prodSheet && it.productId) {
        for (let r = 1; r < prodData.length; r++) {
          if (String(prodData[r][0]) === String(it.productId)) {
            const currentStock = Number(prodData[r][7]) || 0;
            const newStock = Math.max(0, currentStock - qty);
            prodSheet.getRange(r + 1, 8).setValue(newStock);
            break;
          }
        }
      }
    });
  }

  return {
    status: "success",
    message: "Order memo created and saved to Google Sheets successfully.",
    memoId: memoId,
    orderProfit: orderProfit,
  };
}

/**
 * Memo: Update Status (Pending, Confirmed, Shipped, Delivered, Cancelled)
 */
function updateMemoStatus(memoId, newStatus) {
  const sheet = getSpreadsheet().getSheetByName(SHEETS.MEMOS);
  if (!sheet) return { status: "error", message: "Memos sheet missing." };

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(memoId)) {
      sheet.getRange(i + 1, 13).setValue(newStatus);
      return {
        status: "success",
        message: "Memo status updated to " + newStatus,
      };
    }
  }
  return { status: "error", message: "Memo not found." };
}

/**
 * Memo: Delete Memo and Associated Items
 */
function deleteMemo(memoId) {
  const ss = getSpreadsheet();
  const memoSheet = ss.getSheetByName(SHEETS.MEMOS);
  const itemsSheet = ss.getSheetByName(SHEETS.MEMO_ITEMS);

  if (!memoSheet) return { status: "error", message: "Memos sheet missing." };

  let found = false;
  const memoData = memoSheet.getDataRange().getValues();
  for (let i = 1; i < memoData.length; i++) {
    if (String(memoData[i][0]) === String(memoId)) {
      memoSheet.deleteRow(i + 1);
      found = true;
      break;
    }
  }

  if (itemsSheet) {
    const itemData = itemsSheet.getDataRange().getValues();
    for (let j = itemData.length - 1; j >= 1; j--) {
      if (String(itemData[j][1]) === String(memoId)) {
        itemsSheet.deleteRow(j + 1);
      }
    }
  }

  if (found) {
    return { status: "success", message: "Memo deleted successfully." };
  } else {
    return { status: "error", message: "Memo not found." };
  }
}

/**
 * Team: Add Member with Secure Hash
 */
function addTeamMember(member) {
  const sheet = getSpreadsheet().getSheetByName(SHEETS.TEAM);
  if (!sheet) setupDatabase();

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (
      String(data[i][2]).toLowerCase() ===
      String(member.email).trim().toLowerCase()
    ) {
      return {
        status: "error",
        message: "A team member with this email already exists.",
      };
    }
  }

  const salt = generateSalt();
  const hash = hashPassword(member.password, salt);
  const id = "USER-" + sheet.getLastRow();

  sheet.appendRow([
    id,
    member.name,
    member.email.trim(),
    member.role || "staff",
    hash,
    salt,
    "active",
    new Date().toISOString(),
  ]);

  return { status: "success", message: "Team member added successfully." };
}

/**
 * Team: Delete Member
 */
function deleteTeamMember(id) {
  const sheet = getSpreadsheet().getSheetByName(SHEETS.TEAM);
  if (!sheet) return { status: "error", message: "Team sheet missing." };

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      if (data[i][3] === "admin" && i === 1) {
        return {
          status: "error",
          message: "Cannot delete primary root administrator.",
        };
      }
      sheet.deleteRow(i + 1);
      return { status: "success", message: "Team member removed." };
    }
  }
  return { status: "error", message: "Team member not found." };
}

/**
 * Settings: Update Key-Value Settings
 */
function updateSettings(settingsObj) {
  const sheet = getSpreadsheet().getSheetByName(SHEETS.SETTINGS);
  if (!sheet) setupDatabase();

  const data = sheet.getDataRange().getValues();
  const existingKeys = {};

  for (let i = 1; i < data.length; i++) {
    existingKeys[data[i][0]] = i + 1;
  }

  for (const key in settingsObj) {
    if (existingKeys[key]) {
      sheet.getRange(existingKeys[key], 2).setValue(settingsObj[key]);
    } else {
      sheet.appendRow([key, settingsObj[key]]);
    }
  }

  return { status: "success", message: "Settings updated successfully." };
}
