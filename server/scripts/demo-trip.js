// Demo helper: puts a handyman far from a customer on an accepted job and
// simulates the trip through the real trip-sharing API, so the customer's
// tracking map and route line can be seen working.
//
//   node scripts/demo-trip.js --customer john5 --km 8 --minutes 3
//   node scripts/demo-trip.js --cleanup
//
// Everything it creates is marked "demo" and --cleanup removes it again.
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import prisma from '../config/database.js';

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};
const API = arg('api', `http://localhost:${process.env.PORT || 5000}/api`);
const DEMO_EMAIL = 'demo.pro.kato@demo.handyman.test';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function cleanup() {
  const user = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (!user) return console.log('No demo handyman found. Nothing to clean up.');
  const jobs = await prisma.job.findMany({ where: { handymanId: user.id }, select: { id: true } });
  const ids = jobs.map((job) => job.id);
  await prisma.locationUpdate.deleteMany({ where: { jobId: { in: ids } } });
  await prisma.message.deleteMany({ where: { jobId: { in: ids } } });
  await prisma.job.deleteMany({ where: { id: { in: ids } } });
  await prisma.user.delete({ where: { id: user.id } });
  console.log(`Removed the demo handyman and ${ids.length} demo job(s).`);
}

async function call(path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body || {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${path}: ${response.status} ${data.error || ''}`);
  return data;
}

async function main() {
  if (args.includes('--cleanup')) return cleanup();

  const who = arg('customer', 'john5');
  const km = Number(arg('km', '8'));
  const minutes = Number(arg('minutes', '3'));
  const customer = await prisma.user.findFirst({
    where: { role: 'CUSTOMER', OR: [{ email: { startsWith: who, mode: 'insensitive' } }, { name: { equals: who, mode: 'insensitive' } }] },
  });
  if (!customer) throw new Error(`No customer matching "${who}". Pass --customer <email or name>.`);

  const lat = Number(arg('lat', customer.latitude));
  const lng = Number(arg('lng', customer.longitude));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error('That customer has no saved location. Pass --lat and --lng for the job location.');
  }

  // Start point: `km` away to the north-west of the job.
  const start = {
    lat: lat + (km * 0.7071) / 111.32,
    lng: lng - (km * 0.7071) / (111.32 * Math.cos((lat * Math.PI) / 180)),
  };

  await cleanup();
  const password = crypto.randomBytes(9).toString('base64url');
  const handyman = await prisma.user.create({
    data: {
      email: DEMO_EMAIL,
      password: await bcrypt.hash(password, 10),
      name: 'Demo Pro Kato',
      phone: '0700000000',
      role: 'HANDYMAN',
      bio: 'Demo account for trying out trip tracking.',
      serviceCategories: ['PLUMBING', 'GENERAL'],
      isAvailable: true,
      latitude: start.lat,
      longitude: start.lng,
      address: 'Demo start point',
    },
  });
  const job = await prisma.job.create({
    data: {
      customerId: customer.id,
      handymanId: handyman.id,
      description: 'DEMO: Leaking kitchen tap (simulated trip)',
      category: 'PLUMBING',
      status: 'ACCEPTED',
      latitude: lat,
      longitude: lng,
      address: customer.address || 'Demo job location',
      basePrice: 50,
      acceptedAt: new Date(),
    },
  });

  const { token } = await call('/auth/login', null, { email: DEMO_EMAIL, password });
  await call(`/location/job/${job.id}/share/start`, token);
  console.log(`Customer: ${customer.name} (${customer.email})`);
  console.log(`Job:      ${job.id}  ->  open /customer/job/${job.id}`);
  console.log(`Handyman: Demo Pro Kato, starting ${km} km away. Driving for ${minutes} min...`);

  const steps = Math.max(2, Math.round((minutes * 60) / 4));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const wobble = Math.sin(t * Math.PI * 6) * 0.00025 * (1 - t);
    await call(`/location/job/${job.id}/update`, token, {
      latitude: start.lat + (lat - start.lat) * t + wobble,
      longitude: start.lng + (lng - start.lng) * t - wobble,
    });
    if (i % 5 === 0) console.log(`  ${Math.round(t * 100)}% of the way (${(km * (1 - t)).toFixed(1)} km left)`);
    if (i < steps) await sleep(4000);
  }
  console.log('Arrived. Trip sharing stays on until the handyman starts the job or it expires. Run with --cleanup to remove the demo data.');
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
