// Seed data for local development and pilot setup.
//
// Service categories: always upserted. The minimum fees below are
// PLACEHOLDERS (in UGX) for development only. They are not validated market rates
// and must be replaced with locally agreed values before a pilot.
//
// Test accounts: created only when SEED_TEST_ACCOUNTS=true and NODE_ENV is
// not "production". All use the password in SEED_TEST_PASSWORD.
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const CATEGORIES = [
  { category: 'PLUMBING', name: 'Plumbing', description: 'Leaks, pipes, taps, drains, toilets and water tanks.', minPrice: 50000 },
  { category: 'ELECTRICAL', name: 'Electrical', description: 'Wiring, sockets, switches, lighting and breakers.', minPrice: 60000 },
  { category: 'CARPENTRY', name: 'Carpentry', description: 'Doors, cabinets, shelves, furniture and frames.', minPrice: 45000 },
  { category: 'PAINTING', name: 'Painting', description: 'Interior and exterior walls, ceilings and touch-ups.', minPrice: 40000 },
  { category: 'APPLIANCE_REPAIR', name: 'Appliance repair', description: 'Fridges, cookers, washing machines and other appliances.', minPrice: 55000 },
  { category: 'HVAC', name: 'Heating and cooling', description: 'Air conditioners, fans, heaters and ventilation.', minPrice: 70000 },
  { category: 'TILING', name: 'Tiling', description: 'Floor and wall tiles, grouting and repairs.', minPrice: 45000 },
  { category: 'TAILORING', name: 'Tailoring', description: 'Alterations, repairs, curtains and made-to-measure clothing.', minPrice: 20000 },
  { category: 'GENERAL', name: 'General', description: 'Small jobs that do not fit another trade.', minPrice: 35000 },
];

async function seedCategories() {
  for (const item of CATEGORIES) {
    await prisma.serviceCategoryConfig.upsert({
      where: { category: item.category },
      // Never overwrite fees an admin has already set.
      update: { name: item.name, description: item.description },
      create: item,
    });
  }
  console.log(`Seeded ${CATEGORIES.length} service categories (placeholder fees, in UGX).`);
}

async function seedTestAccounts() {
  if (process.env.NODE_ENV === 'production' || process.env.SEED_TEST_ACCOUNTS !== 'true') {
    console.log('Skipping test accounts (set SEED_TEST_ACCOUNTS=true outside production to add them).');
    return;
  }
  const password = process.env.SEED_TEST_PASSWORD;
  if (!password || password.length < 8) {
    console.log('Skipping test accounts: set SEED_TEST_PASSWORD (8+ characters).');
    return;
  }
  const hash = await bcrypt.hash(password, 10);
  const accounts = [
    { email: 'customer@example.test', name: 'Test Customer', role: 'CUSTOMER' },
    {
      email: 'handyman@example.test',
      name: 'Test Handyman',
      role: 'HANDYMAN',
      serviceCategories: ['PLUMBING', 'ELECTRICAL', 'GENERAL'],
      bio: 'Development test account.',
      // Kampala city centre, for local testing only.
      latitude: 0.3136,
      longitude: 32.5811,
    },
  ];
  for (const account of accounts) {
    await prisma.user.upsert({
      where: { email: account.email },
      update: {},
      create: { ...account, password: hash },
    });
  }
  console.log('Seeded test accounts: customer@example.test, handyman@example.test');
}

try {
  await seedCategories();
  await seedTestAccounts();
} catch (error) {
  console.error('Seeding failed:', error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
