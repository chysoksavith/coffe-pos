-- DropIndex
DROP INDEX "BranchProduct_branchId_idx";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "Product_isActive_categoryId_idx" ON "Product"("isActive", "categoryId");

-- CreateIndex
CREATE INDEX "Product_createdAt_idx" ON "Product"("createdAt");

-- CreateIndex
CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");

-- CreateIndex
CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");


-- Partial unique indexes ensuring at most one default role globally and one default branch per user
CREATE UNIQUE INDEX "Role_isDefault_true_idx" ON "Role"("isDefault") WHERE "isDefault" = true;
CREATE UNIQUE INDEX "UserBranch_userId_isDefault_true_idx" ON "UserBranch"("userId") WHERE "isDefault" = true;
