const XLSX = require('xlsx');

/**
 * Parse a CSV or Excel buffer into an array of product objects.
 * Supports both .csv and .xlsx automatically (XLSX library handles both).
 *
 * Expected columns (header row, case-insensitive):
 *   name, shopName, price, mrp, weight, stock, category, description, image
 *
 * Extra columns are ignored. Missing optional fields → null.
 *
 * Returns: { products: [...], errors: [...] }
 *  - products: rows that passed validation
 *  - errors:   { row: <number>, error: <string> } for rows that failed
 */
function parseSheet(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  const products = [];
  const errors = [];

  rows.forEach((row, idx) => {
    const rowNum = idx + 2; // +1 for 0-index, +1 for header row

    // Normalize keys to lowercase for case-insensitive headers
    const r = {};
    for (const key of Object.keys(row)) {
      r[key.toLowerCase().trim()] = row[key];
    }

    const name = String(r.name || '').trim();
    const shopName = String(r.shopname || r.shop || '').trim();
    const price = Number(r.price);

    // Required-field validation
    if (!name) {
      errors.push({ row: rowNum, error: 'Missing name' });
      return;
    }
    if (!shopName) {
      errors.push({ row: rowNum, error: 'Missing shopName' });
      return;
    }
    if (isNaN(price) || price < 0) {
      errors.push({ row: rowNum, error: 'Invalid price' });
      return;
    }

    const mrp = r.mrp !== '' && !isNaN(Number(r.mrp)) ? Number(r.mrp) : null;
    if (mrp !== null && mrp < price) {
      errors.push({ row: rowNum, error: 'MRP must be >= price' });
      return;
    }

    products.push({
      name,
      shopName,
      price,
      mrp,
      weight: r.weight ? String(r.weight).trim() : null,
      stock: r.stock !== '' && !isNaN(Number(r.stock)) ? Number(r.stock) : null,
      category: r.category ? String(r.category).trim() : null,
      description: r.description ? String(r.description).trim() : null,
      image: r.image ? String(r.image).trim() : null,
      images: r.image ? [String(r.image).trim()] : [],
    });
  });

  return { products, errors };
}

/**
 * Generate a sample CSV/XLSX template for shop owners to download.
 */
function generateTemplate() {
  const headers = [
    'name',
    'shopName',
    'price',
    'mrp',
    'weight',
    'stock',
    'category',
    'description',
    'image',
  ];
  const sample = [
    {
      name: 'Basmati Rice 1kg',
      shopName: 'Sharma Kirana',
      price: 120,
      mrp: 150,
      weight: '1kg',
      stock: 50,
      category: 'Grocery',
      description: 'Premium long-grain basmati rice',
      image: 'https://example.com/rice.jpg',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sample, { header: headers });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = { parseSheet, generateTemplate };
