-- Split "Plastic reduction" into clearer groups. Items are moved by src/cli/merge-eco-actions.ts (logged in the audit log).
ALTER TYPE "EcoActionGroup" ADD VALUE IF NOT EXISTS 'TAKEAWAY';
ALTER TYPE "EcoActionGroup" ADD VALUE IF NOT EXISTS 'DINING';
ALTER TYPE "EcoActionGroup" ADD VALUE IF NOT EXISTS 'ROOMS';
ALTER TYPE "EcoActionGroup" ADD VALUE IF NOT EXISTS 'PRODUCTS';
