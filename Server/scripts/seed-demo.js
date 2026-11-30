import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import Category from '../models/Category.js';
import User from '../models/User.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import ReturnRequest from '../models/ReturnRequest.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const categoryData = [
  ['home-living', 'Home & Living', 'Sample category for homeware and textiles.'],
  ['lighting', 'Lighting', 'Sample category for ambient and task lighting.'],
  ['kitchen', 'Kitchen', 'Sample category for kitchen and dining goods.'],
  ['fashion', 'Fashion', 'Sample category for apparel and accessories.'],
  ['stationery', 'Stationery', 'Sample category for paper goods and desk essentials.'],
  ['wellness', 'Wellness', 'Sample category for home fragrance and self care.'],
];

const vendorsData = [
  { name: 'Demo Loom House', email: 'loom-house@sample.apnabazaar.test', storeName: 'Loom House', phone: '9000000101', description: 'Sample seller for handwoven textiles.' },
  { name: 'Demo Casa Form', email: 'casa-form@sample.apnabazaar.test', storeName: 'Casa Form', phone: '9000000102', description: 'Sample seller for lighting and kitchenware.' },
  { name: 'Demo Terra Studio', email: 'terra-studio@sample.apnabazaar.test', storeName: 'Terra Studio', phone: '9000000103', description: 'Sample seller for handmade ceramics and natural goods.' },
];

const customerNames = ['Aarav Mehta', 'Priya Sharma', 'Ishaan Kapoor', 'Diya Nair', 'Kabir Rao', 'Anaya Iyer', 'Vivaan Das', 'Mira Joshi'];

const productData = [
  { slug: 'sample-woven-cushion', name: 'Sample Woven Cushion Cover', category: 'home-living', vendor: 0, sku: 'SAMPLE-HOME-001', price: 2499, compareAtPrice: 3199, stock: 18, attributes: { Material: 'Cotton', Color: 'Terracotta' } },
  { slug: 'sample-linen-throw', name: 'Sample Linen Throw Blanket', category: 'home-living', vendor: 0, sku: 'SAMPLE-HOME-002', price: 3999, stock: 7, attributes: { Material: 'Linen', Color: 'Sage' } },
  { slug: 'sample-brass-table-lamp', name: 'Sample Brass Table Lamp', category: 'lighting', vendor: 1, sku: 'SAMPLE-LIGHT-001', price: 4599, compareAtPrice: 5299, stock: 12, attributes: { Material: 'Brass', Finish: 'Antique' } },
  { slug: 'sample-ceramic-wall-lamp', name: 'Sample Ceramic Wall Lamp', category: 'lighting', vendor: 1, sku: 'SAMPLE-LIGHT-002', price: 2999, stock: 2, attributes: { Material: 'Ceramic', Color: 'Ivory' } },
  { slug: 'sample-terracotta-planter', name: 'Sample Terracotta Planter', category: 'home-living', vendor: 2, sku: 'SAMPLE-HOME-003', price: 1299, stock: 24, attributes: { Material: 'Terracotta', Size: 'Medium' } },
  { slug: 'sample-hand-thrown-mug', name: 'Sample Hand-thrown Mug', category: 'kitchen', vendor: 2, sku: 'SAMPLE-KITCHEN-001', price: 699, stock: 4, attributes: { Material: 'Stoneware', Color: 'Sand' } },
  { slug: 'sample-cotton-kurta', name: 'Sample Everyday Cotton Kurta', category: 'fashion', vendor: 0, sku: 'SAMPLE-FASHION-001', price: 1899, stock: 15, attributes: { Material: 'Cotton', Fit: 'Regular' } },
  { slug: 'sample-blockprint-scarf', name: 'Sample Block-print Scarf', category: 'fashion', vendor: 0, sku: 'SAMPLE-FASHION-002', price: 899, stock: 0, attributes: { Material: 'Cotton', Pattern: 'Block print' } },
  { slug: 'sample-spice-box', name: 'Sample Brass Masala Box', category: 'kitchen', vendor: 1, sku: 'SAMPLE-KITCHEN-002', price: 1599, stock: 10, attributes: { Material: 'Brass', Compartments: 7 } },
  { slug: 'sample-serving-board', name: 'Sample Teak Serving Board', category: 'kitchen', vendor: 2, sku: 'SAMPLE-KITCHEN-003', price: 2499, stock: 5, attributes: { Material: 'Teak', Finish: 'Natural oil' } },
  { slug: 'sample-journal-set', name: 'Sample Recycled Paper Journal Set', category: 'stationery', vendor: 1, sku: 'SAMPLE-PAPER-001', price: 599, stock: 31, attributes: { Material: 'Recycled paper', Pack: 'Set of 3' } },
  { slug: 'sample-candle-set', name: 'Sample Cedar & Citrus Candle Set', category: 'wellness', vendor: 2, sku: 'SAMPLE-WELL-001', price: 999, stock: 9, attributes: { Wax: 'Soy', Fragrance: 'Cedar and citrus' } },
];

try {
  await mongoose.connect(process.env.MONGODB_URI);
  try { await Order.collection.dropIndex('customer_1_idempotencyKey_1'); }
  catch (error) { if (error.code !== 27 && error.codeName !== 'IndexNotFound') throw error; }
  await Order.createIndexes();
  const categories = {};
  for (const [slug, name, description] of categoryData) {
    categories[`sample-${slug}`] = await Category.findOneAndUpdate({ slug: `sample-${slug}` }, { $set: { name, slug: `sample-${slug}`, description, status: 'active' } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  }

  const demoPasswordHash = await bcrypt.hash(randomBytes(24).toString('hex'), 10);
  const vendors = [];
  for (const vendor of vendorsData) {
    vendors.push(await User.findOneAndUpdate({ email: vendor.email }, { $setOnInsert: { name: vendor.name, email: vendor.email, role: 'vendor', status: 'active', passwordHash: demoPasswordHash, vendorProfile: { storeName: vendor.storeName, phone: vendor.phone, description: vendor.description } } }, { upsert: true, new: true, setDefaultsOnInsert: true }));
  }

  const customers = [];
  for (let i = 0; i < customerNames.length; i++) {
    const email = `customer-${i + 1}@sample.apnabazaar.test`;
    customers.push(await User.findOneAndUpdate({ email }, { $setOnInsert: { name: `Demo ${customerNames[i]}`, email, role: 'customer', status: 'active', passwordHash: demoPasswordHash } }, { upsert: true, new: true, setDefaultsOnInsert: true }));
  }

  const products = [];
  for (const item of productData) {
    const { category, vendor, ...values } = item;
    products.push(await Product.findOneAndUpdate({ slug: values.slug }, { $set: { ...values, category: categories[`sample-${category}`]._id, vendor: vendors[vendor]._id, status: 'active', images: [] } }, { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }));
  }

  const orderPlans = [
    { status: 'delivered', customer: 0, productIndexes: [0, 4] },
    { status: 'delivered', customer: 1, productIndexes: [2] },
    { status: 'delivered', customer: 2, productIndexes: [5, 10] },
    { status: 'delivered', customer: 3, productIndexes: [6, 11] },
    { status: 'delivered', customer: 4, productIndexes: [8] },
    { status: 'shipped', customer: 5, productIndexes: [1, 9] },
    { status: 'processing', customer: 6, productIndexes: [3] },
    { status: 'confirmed', customer: 7, productIndexes: [7] },
    { status: 'cancelled', customer: 0, productIndexes: [10, 4] },
  ];

  const orders = [];
  for (let index = 0; index < orderPlans.length; index++) {
    const plan = orderPlans[index];
    const items = plan.productIndexes.map((productIndex, line) => {
      const product = products[productIndex], quantity = 1 + ((index + line) % 2);
      return { _id: new mongoose.Types.ObjectId(), product: product._id, vendor: product.vendor, name: product.name, sku: product.sku, quantity, unitPrice: product.price, lineTotal: product.price * quantity };
    });
    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
    const vendorGroups = new Map();
    for (const item of items) {
      const vendorId = item.vendor.toString();
      if (!vendorGroups.has(vendorId)) vendorGroups.set(vendorId, { vendor: item.vendor, status: plan.status, itemIds: [] });
      vendorGroups.get(vendorId).itemIds.push(item._id);
    }
    const timeline = [{ status: 'confirmed', note: 'Sample order placed', actor: null, at: new Date(Date.now() - (index + 3) * 86400000) }];
    if (plan.status !== 'confirmed') timeline.push({ status: plan.status, note: `Sample order ${plan.status}`, actor: null, at: new Date(Date.now() - (index + 1) * 86400000) });
    orders.push(await Order.findOneAndUpdate({ orderNo: `SAMPLE-AB-${String(index + 1).padStart(4, '0')}` }, { $setOnInsert: {
      orderNo: `SAMPLE-AB-${String(index + 1).padStart(4, '0')}`, customer: customers[plan.customer]._id, items, vendorOrders: [...vendorGroups.values()],
      address: { name: `Demo ${customerNames[plan.customer]}`, phone: `9000001${String(plan.customer + 1).padStart(3, '0')}`, line1: `${20 + index} Sample Market Road`, city: ['Jaipur', 'Bengaluru', 'Pune', 'Kochi'][index % 4], state: ['Rajasthan', 'Karnataka', 'Maharashtra', 'Kerala'][index % 4], postalCode: `5600${String(index).padStart(2, '0')}`, country: 'India' },
      subtotal, shipping: 0, total: subtotal, paymentMethod: 'cod', paymentStatus: plan.status === 'delivered' ? 'paid' : 'pending', status: plan.status, timeline,
    } }, { upsert: true, new: true, setDefaultsOnInsert: true }));
  }

  const deliveredOrder = orders[0];
  await ReturnRequest.findOneAndUpdate({ order: deliveredOrder._id, customer: deliveredOrder.customer }, { $setOnInsert: {
    order: deliveredOrder._id, customer: deliveredOrder.customer, items: [{ orderItem: deliveredOrder.items[0]._id, product: deliveredOrder.items[0].product, name: deliveredOrder.items[0].name, quantity: 1 }],
    reason: 'quality_issue', details: 'Sample return request for dashboard preview.', status: 'requested', timeline: [{ status: 'requested', note: 'Sample return request', actor: deliveredOrder.customer }],
  } }, { upsert: true, new: true, setDefaultsOnInsert: true });

  const counts = await Promise.all([Category.countDocuments(), User.countDocuments({ role: 'vendor' }), User.countDocuments({ role: 'customer' }), Product.countDocuments(), Order.countDocuments(), ReturnRequest.countDocuments()]);
  console.log(`Demo sample data is ready: ${counts[0]} categories, ${counts[1]} vendors, ${counts[2]} customers, ${counts[3]} products, ${counts[4]} orders, ${counts[5]} return requests.`);
} catch (error) {
  console.error(`Could not seed demo data: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
