import { parseArgs } from 'node:util';
import { createPrisma } from '../prisma/client.js';
import { provision, readBrand } from './setup.js';

const { values } = parseArgs({
  options: {
    brand: { type: 'string' },
    name: { type: 'string' },
    email: { type: 'string' },
  },
});
if (!values.brand || !values.name || !values.email || !process.env['DATABASE_URL']) {
  console.error(
    'Usage: DATABASE_URL=... provision --brand <brand.json> --name <manager> --email <manager email>',
  );
  process.exit(1);
}

const prisma = createPrisma(process.env['DATABASE_URL']);
try {
  const brand = await readBrand(values.brand);
  const manager = await provision(prisma, brand, { name: values.name, email: values.email });
  console.log(`${brand.name.en} is ready.`);
  console.log(
    manager
      ? `General manager: ${manager.email}\nTemporary password (shown once): ${manager.temporaryPassword}`
      : 'It already has a general manager, so no account was created.',
  );
} finally {
  await prisma.$disconnect();
}
