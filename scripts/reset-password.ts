/** Sets a new password from the server: npm run reset-password -- someone@example.com */
import { randomToken } from "../src/lib/crypto";
import { prisma } from "../src/lib/prisma";
import bcrypt from "bcryptjs";

const email = process.argv[2]?.trim().toLowerCase();
const agent = email && (await prisma.agent.findUnique({ where: { email } }));
if (!agent) {
  console.error(email ? `No account uses ${email}.` : "Usage: npm run reset-password -- someone@example.com");
  process.exit(1);
}
const password = randomToken(12);
await prisma.agent.update({ where: { id: agent.id }, data: { password: await bcrypt.hash(password, 12) } });
await prisma.session.deleteMany({ where: { agentId: agent.id } });
console.log(`New password for ${email}: ${password}\nChange it under Profile after logging in.`);
await prisma.$disconnect();
