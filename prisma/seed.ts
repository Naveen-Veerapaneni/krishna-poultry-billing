import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/db/prisma";

async function main() {
  await prisma.systemSetting.upsert({
    where: { id: "DEFAULT" },
    update: {},
    create: { id: "DEFAULT", companyName: "KRISHNA POULTRY FARMS", labourRatePerBird: 0.4 },
  });

  const passwordHash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD!, 12);
  await prisma.user.upsert({
    where: { staffId: process.env.SEED_ADMIN_STAFF_ID! },
    update: {},
    create: {
      staffId: process.env.SEED_ADMIN_STAFF_ID!,
      fullName: process.env.SEED_ADMIN_NAME!,
      role: "ADMIN",
      passwordHash,
      isActive: true,
    },
  });
  console.log("Master Admin seeded successfully.");
}

main().finally(() => prisma.$disconnect());