import { makeAdmin } from "@/lib/auth/service";

async function main() {
  const identifier = process.argv[2];

  if (!identifier) {
    console.error("Usage: npx tsx scripts/make-admin.ts <email-or-phone>");
    process.exit(1);
  }

  try {
    const user = await makeAdmin(identifier.trim());
    if (!user) {
      console.error(`User not found: ${identifier}`);
      process.exit(1);
    }
    console.log(
      `Made user ${user.email ?? user.phone} (id: ${user.id}) an admin.`,
    );
  } catch (error) {
    console.error(
      `Failed to make admin: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
}

main();
