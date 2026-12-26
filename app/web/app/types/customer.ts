export interface CustomerBranchSummary {
  id: string;
  code: string;
  name: string;
}

export interface CustomerItem {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  pointsBalance: number;
  isWalkIn: boolean;
  registeredBranchId: string | null;
  registeredBranch?: CustomerBranchSummary | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
